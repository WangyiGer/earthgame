import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { saveRepo, type SaveMeta } from '../persistence'
import { useGame } from '../store/useStore'
import { Icon } from './icons'
import {
  SAVE_MANAGER_SLOTS,
  exportFileNameForSlot,
  exportResultFeedback,
  formatRelativeAgo,
  formatSaveSummary,
  formatSaveTimestamp,
  importResultFeedback,
  inspectImportCandidate,
  loadResultFeedback,
  normalizeDay,
  rollbackResultFeedback,
  saveResultFeedback,
  slotDisplayName,
  type PanelMessage,
} from './saveManagerHelpers'

const INITIAL_METAS: SaveMeta[] = SAVE_MANAGER_SLOTS.map((slot) => ({ exists: false, slot }))
const INITIAL_PREV: Record<number, boolean> = { 0: false, 1: false, 2: false, 3: false }

type ConfirmState =
  | { kind: 'overwrite-save'; slot: number; meta: SaveMeta }
  | {
      kind: 'import'
      slot: number
      text: string
      day: number
      chapter: number
      isCurrentSlot: boolean
      meta: SaveMeta
      allowWriteOnly: boolean
    }

/**
 * 多槽位存档管理面板：槽 0..3 元信息浏览、保存到指定槽、导出 JSON、从 JSON 导入指定槽、游戏内载入指定槽。
 * 阶段 CU 数据安全闭环：
 *  - 空槽保存 / 非当前空槽导入保持一键直写；覆盖已有档或导入到当前槽弹出二次确认（防误覆盖）；
 *  - 确认覆盖/导入写入前自动备份 `.prev`，提供「撤销上次覆盖」一键回滚；
 *  - 新增「载入」走 store.loadSlot：导入到当前槽确认后自动 loadSlot，彻底杜绝 5s 自动存档用旧内存回冲刚导入的新档；
 *  - 确认弹层带 data-modal-confirm="1"，ESC 由 CameraModeLayer capture 优先只关本确认框，不误关外层设置面板。
 * 存档读写统一走 saveRepo（Web 同步 localStorage / Tauri 文件仓库对上层透明），全 Tailwind 全息样式。
 */
export default function SaveManagerPanel() {
  const activeSlot = useGame((s) => s.activeSlot)
  const [metas, setMetas] = useState<SaveMeta[]>(INITIAL_METAS)
  const [hasPrev, setHasPrev] = useState<Record<number, boolean>>(INITIAL_PREV)
  const [targetSlot, setTargetSlot] = useState(0)
  const [message, setMessage] = useState<PanelMessage | null>(null)
  const [exportingSlot, setExportingSlot] = useState<number | null>(null)
  const [confirmBox, setConfirmBox] = useState<ConfirmState | null>(null)
  const [busy, setBusy] = useState(false)
  const mountedRef = useRef(true)
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null)

  const refreshMetas = useCallback(async () => {
    const list = await Promise.all(SAVE_MANAGER_SLOTS.map((slot) => saveRepo.readMeta(slot)))
    const prevList = await Promise.all(SAVE_MANAGER_SLOTS.map((slot) => saveRepo.hasPreviousBackup(slot)))
    if (!mountedRef.current) return
    setMetas(SAVE_MANAGER_SLOTS.map((slot, i) => ({ ...list[i], slot })))
    const nextPrev: Record<number, boolean> = {}
    SAVE_MANAGER_SLOTS.forEach((slot, i) => {
      nextPrev[slot] = prevList[i]
    })
    setHasPrev(nextPrev)
  }, [])

  useEffect(() => {
    mountedRef.current = true
    void refreshMetas()
    return () => {
      mountedRef.current = false
    }
  }, [refreshMetas])

  // 确认框弹出时焦点落到安全的「取消」按钮（防误按回车直接覆盖），关闭后释放焦点
  useEffect(() => {
    if (confirmBox) cancelBtnRef.current?.focus()
  }, [confirmBox])

  const doSaveToSlot = async (slot: number, withBackup: boolean) => {
    setBusy(true)
    try {
      if (withBackup) await saveRepo.backupBeforeOverwrite(slot)
      const ok = await useGame.getState().save(slot)
      if (!mountedRef.current) return
      setConfirmBox(null)
      setMessage(
        ok && withBackup
          ? { ok: true, text: `已覆盖保存到槽位 ${slot}（${slotDisplayName(slot)}），覆盖前原档已自动备份可撤销` }
          : saveResultFeedback(slot, ok),
      )
      await refreshMetas()
    } catch {
      if (mountedRef.current) {
        setConfirmBox(null)
        setMessage(saveResultFeedback(slot, false))
      }
    } finally {
      if (mountedRef.current) setBusy(false)
    }
  }

  const handleSave = (slot: number, meta: SaveMeta) => {
    if (busy || exportingSlot !== null) return
    if (!meta.exists) {
      void doSaveToSlot(slot, false)
    } else {
      setConfirmBox({ kind: 'overwrite-save', slot, meta })
    }
  }

  const doImport = async (text: string, slot: number, mode: 'write-only' | 'import-and-load') => {
    setBusy(true)
    try {
      await saveRepo.backupBeforeOverwrite(slot)
      const result = await saveRepo.importSlot(text, slot)
      if (!mountedRef.current) return
      if (!result.ok) {
        setConfirmBox(null)
        setMessage(importResultFeedback(result, slot))
        await refreshMetas()
        return
      }
      if (mode === 'write-only') {
        setConfirmBox(null)
        setMessage(importResultFeedback(result, slot))
        await refreshMetas()
        return
      }
      // 导入并立即载入：先关确认框与设置面板，让玩家直接回到新进度实景（loadSlot 内部 set settingsOpen=false）
      setConfirmBox(null)
      setMessage({ ok: true, text: `导入成功并已切换到槽位 ${slot}（${slotDisplayName(slot)}），正在载入新进度…` })
      await refreshMetas()
      const loaded = await useGame.getState().loadSlot(slot)
      if (mountedRef.current) {
        setMessage(
          loaded
            ? { ok: true, text: `导入并载入成功：槽位 ${slot}（${slotDisplayName(slot)}）已作为当前进度开始游玩` }
            : { ok: false, text: '导入已写入目标槽，但自动载入未完成（请手动点该槽「载入」按钮）' },
        )
      }
    } catch (err) {
      if (mountedRef.current) {
        setConfirmBox(null)
        const reason = err instanceof Error ? err.message : '导入或载入异常'
        setMessage({ ok: false, text: `导入失败（error: ${reason}）` })
        await refreshMetas()
      }
    } finally {
      if (mountedRef.current) setBusy(false)
    }
  }

  const handleExport = (slot: number, meta: SaveMeta) => {
    if (!meta.exists || exportingSlot !== null) return
    setExportingSlot(slot)
    void saveRepo
      .exportSlot(slot)
      .then((json) => {
        if (!mountedRef.current) return
        if (!json) {
          setMessage(exportResultFeedback(slot, false, '槽位无存档或存档数据损坏'))
          return
        }
        try {
          const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
          const url = URL.createObjectURL(blob)
          const anchor = document.createElement('a')
          anchor.href = url
          anchor.download = exportFileNameForSlot(slot, meta)
          anchor.className = 'hidden'
          document.body.appendChild(anchor)
          anchor.click()
          anchor.remove()
          window.setTimeout(() => URL.revokeObjectURL(url), 2000)
          setMessage(exportResultFeedback(slot, true))
        } catch (err) {
          const reason = err instanceof Error ? err.message : '浏览器下载接口不可用'
          setMessage(exportResultFeedback(slot, false, reason))
        }
      })
      .catch(() => {
        if (mountedRef.current) setMessage(exportResultFeedback(slot, false, '读取存档异常'))
      })
      .finally(() => {
        if (mountedRef.current) setExportingSlot(null)
      })
  }

  const handleImportChange = (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget
    const file = input.files?.[0]
    if (!file) return
    void (async () => {
      try {
        const text = await file.text()
        const info = inspectImportCandidate(text)
        if (!mountedRef.current) return
        if (!info.ok) {
          // 保持原校验失败错误格式（含 error: 原因），不弹确认框、不动目标槽原档
          setMessage({ ok: false, text: info.error })
          return
        }
        const targetMeta = metas.find((m) => m.slot === targetSlot) ?? { exists: false, slot: targetSlot }
        const isCurrentSlot = targetSlot === activeSlot
        // 覆盖已有存档 或 导入目标就是当前会话槽：必须二次确认（同槽导入若不立即载入会被自动存档回冲）
        if (isCurrentSlot || targetMeta.exists) {
          setConfirmBox({
            kind: 'import',
            slot: targetSlot,
            text,
            day: info.day,
            chapter: info.chapter,
            isCurrentSlot,
            meta: targetMeta,
            allowWriteOnly: !isCurrentSlot,
          })
          return
        }
        // 空槽且非当前槽：保持 CT 既有一键直写体验（绝不触发自动回冲，玩家可点该槽「载入」随时游玩）
        await doImport(text, targetSlot, 'write-only')
      } catch (err) {
        if (!mountedRef.current) return
        const reason = err instanceof Error ? err.message : '读取文件失败'
        setMessage({ ok: false, text: `导入失败（error: ${reason}）` })
      } finally {
        input.value = ''
      }
    })()
  }

  const handleLoad = (slot: number, meta: SaveMeta) => {
    if (!meta.exists || busy) return
    setBusy(true)
    void useGame
      .getState()
      .loadSlot(slot)
      .then(async (ok) => {
        if (!mountedRef.current) return
        setConfirmBox(null)
        setMessage(loadResultFeedback(slot, ok))
        await refreshMetas()
      })
      .catch(async () => {
        if (!mountedRef.current) return
        setMessage(loadResultFeedback(slot, false))
      })
      .finally(() => {
        if (mountedRef.current) setBusy(false)
      })
  }

  const handleUndo = (slot: number) => {
    if (busy || !hasPrev[slot]) return
    setBusy(true)
    void (async () => {
      try {
        const ok = await saveRepo.restorePrevious(slot)
        if (!mountedRef.current) return
        await refreshMetas()
        if (ok && slot === activeSlot) {
          // 撤销的正是当前正在玩的槽：立即把内存也切回恢复的原档，保持画面与磁盘一致
          const loaded = await useGame.getState().loadSlot(slot)
          if (mountedRef.current) setMessage(rollbackResultFeedback(slot, loaded))
        } else if (mountedRef.current) {
          setMessage(rollbackResultFeedback(slot, ok))
        }
      } finally {
        if (mountedRef.current) setBusy(false)
      }
    })()
  }

  return (
    <section data-testid="save-manager-panel" aria-label="存档管理" className="text-ink">
      <header className="flex items-center justify-between gap-2 border-b border-line/70 pb-2">
        <h2 className="whitespace-nowrap text-sm font-bold tracking-[0.16em] text-accent">存档管理</h2>
        <span className="shrink-0 whitespace-nowrap text-[11px] text-ink-faint">
          当前会话：<span className="text-accent">{slotDisplayName(activeSlot)}</span> · 第 {activeSlot + 1} 槽
        </span>
      </header>

      {confirmBox && (
        <div
          data-testid="save-confirm-box"
          data-modal-confirm="1"
          role="alertdialog"
          aria-modal="true"
          aria-label="存档操作确认"
          className="mt-2.5 rounded border border-amber-400/50 bg-amber-500/10 p-2.5"
          onKeyDown={(e) => {
            // 轻量焦点圈定：Tab 只在确认框内部可交互按钮间循环，不落到背后卡片按钮上
            if (e.key !== 'Tab') return
            const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])'))
            if (buttons.length === 0) return
            const idx = buttons.indexOf(document.activeElement as HTMLButtonElement)
            const next = e.shiftKey
              ? (idx <= 0 ? buttons.length - 1 : idx - 1)
              : (idx === buttons.length - 1 ? 0 : idx + 1)
            e.preventDefault()
            buttons[next].focus()
          }}
        >
          {confirmBox.kind === 'overwrite-save' ? (
            <>
              <div className="text-xs font-bold text-amber-200">确认覆盖 {slotDisplayName(confirmBox.slot)}？</div>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                目标槽现有存档：{formatSaveSummary(confirmBox.meta)}。继续将用当前进行中的对局替换它，覆盖前原档会自动备份。
              </p>
            </>
          ) : (
            <>
              <div className="text-xs font-bold text-amber-200">
                {confirmBox.meta.exists ? `导入将覆盖 ${slotDisplayName(confirmBox.slot)}，确认继续？` : `导入存档到当前槽 ${slotDisplayName(confirmBox.slot)}？`}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                导入文件进度：CH.{confirmBox.chapter} · 第 {confirmBox.day} 天
                {confirmBox.meta.exists ? `；原槽为 ${formatSaveSummary(confirmBox.meta)}` : ''}。覆盖前会自动备份原档。
              </p>
              {confirmBox.isCurrentSlot && (
                <p className="mt-1 text-[11px] leading-relaxed text-accent">
                  目标为当前游玩槽：导入后将立即载入新进度，避免当前旧对局被自动存档写回冲掉新档。
                </p>
              )}
            </>
          )}

          <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
            <button
              ref={cancelBtnRef}
              type="button"
              data-testid="save-confirm-cancel"
              disabled={busy}
              onClick={() => setConfirmBox(null)}
              className="inline-flex shrink-0 items-center whitespace-nowrap rounded border border-line bg-surface-2/70 px-2 py-1.5 text-[11px] leading-none text-ink hover:border-accent/50 disabled:opacity-40"
            >
              取消
            </button>
            {confirmBox.kind === 'import' && confirmBox.allowWriteOnly && (
              <button
                type="button"
                data-testid="save-confirm-write-only"
                disabled={busy}
                onClick={() => void doImport(confirmBox.text, confirmBox.slot, 'write-only')}
                className="inline-flex shrink-0 items-center whitespace-nowrap rounded border border-line bg-surface-2/80 px-2 py-1.5 text-[11px] leading-none text-ink hover:border-accent/50 disabled:opacity-40"
              >
                仅写入该槽
              </button>
            )}
            <button
              type="button"
              data-testid="save-confirm-ok"
              disabled={busy}
              onClick={() => {
                if (confirmBox.kind === 'overwrite-save') void doSaveToSlot(confirmBox.slot, true)
                else void doImport(confirmBox.text, confirmBox.slot, 'import-and-load')
              }}
              className="inline-flex shrink-0 items-center whitespace-nowrap rounded border border-accent/60 bg-accent/20 px-2 py-1.5 text-[11px] font-bold leading-none text-accent hover:bg-accent/30 disabled:opacity-40"
            >
              {confirmBox.kind === 'overwrite-save'
                ? '确认覆盖'
                : confirmBox.allowWriteOnly
                  ? '导入并游玩'
                  : '导入并载入'}
            </button>
          </div>
        </div>
      )}

      <div className="mt-2.5 space-y-2">
        {metas.map((meta) => {
          const slot = meta.slot ?? 0
          const isCurrent = activeSlot === slot
          const stamp = meta.savedAt ? formatSaveTimestamp(meta.savedAt).slice(5) : ''
          return (
            <div
              key={slot}
              data-testid={`save-slot-card-${slot}`}
              data-exists={meta.exists ? '1' : '0'}
              data-has-prev={hasPrev[slot] ? '1' : '0'}
              className={`rounded border px-2.5 py-2 transition-colors ${
                isCurrent ? 'border-accent/60 bg-accent/8' : 'border-line/80 bg-bg/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className={`shrink-0 whitespace-nowrap text-xs font-bold tracking-[0.1em] ${isCurrent ? 'text-accent' : 'text-ink'}`}>
                    {slotDisplayName(slot)}
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-[11px] text-ink-faint">
                    {slot === 0 ? '自动槽' : `手动槽 ${slot}`}
                  </span>
                  {isCurrent && (
                    <span className="shrink-0 whitespace-nowrap rounded-sm border border-accent/40 bg-accent/10 px-1 py-0.5 text-[10px] leading-none text-accent">
                      当前槽
                    </span>
                  )}
                </div>
                <span className="shrink-0 whitespace-nowrap font-mono-num text-[11px] text-ink-dim">
                  {meta.exists ? `CH.${meta.chapter ?? 1} · 第 ${normalizeDay(meta.day)} 天` : '空槽位'}
                </span>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-1.5">
                <div className="min-w-0 truncate text-[11px] leading-5 text-ink-muted" title={meta.exists ? `${formatSaveSummary(meta)} · ${formatSaveTimestamp(meta.savedAt)}` : '空槽位'}>
                  {meta.exists ? (
                    <>
                      <span>{meta.mode === 'sandbox' ? '沙盒' : '战役'}</span>
                      <span className="mx-1 text-ink-faint">·</span>
                      <span className="font-mono-num">{stamp}</span>
                      {meta.savedAt ? <span className="ml-1 text-ink-faint">（{formatRelativeAgo(meta.savedAt)}）</span> : null}
                    </>
                  ) : (
                    <span className="text-ink-faint">可手动保存或导入建档</span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    data-testid={`save-slot-save-${slot}`}
                    disabled={busy}
                    onClick={() => handleSave(slot, meta)}
                    title={`将当前进行中的对局保存到第 ${slot + 1} 槽${meta.exists ? '（需确认并自动备份原档）' : ''}`}
                    className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border px-1.5 py-1 text-[11px] leading-none transition-colors disabled:opacity-40 ${
                      isCurrent
                        ? 'border-accent/60 bg-accent/15 text-accent hover:bg-accent/25'
                        : 'border-line bg-surface-2/60 text-ink hover:border-accent/50 hover:text-accent'
                    }`}
                  >
                    <Icon name="save" className="h-3 w-3 shrink-0" />
                    <span>保存</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`save-slot-export-${slot}`}
                    disabled={!meta.exists || exportingSlot !== null || busy}
                    onClick={() => handleExport(slot, meta)}
                    title={meta.exists ? `导出为 ${exportFileNameForSlot(slot, meta)}` : '空槽位不可导出'}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-line bg-surface-2/60 px-1.5 py-1 text-[11px] leading-none text-ink transition-colors hover:border-accent/50 hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Icon name="arrow-up-right" className="h-3 w-3 shrink-0" />
                    <span>导出</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`save-slot-load-${slot}`}
                    disabled={!meta.exists || busy}
                    onClick={() => handleLoad(slot, meta)}
                    title={meta.exists ? `读取第 ${slot + 1} 槽存档并立即开始游玩` : '空槽位不可载入'}
                    className="inline-flex shrink-0 items-center whitespace-nowrap rounded border border-accent/40 bg-accent/8 px-1.5 py-1 text-[11px] leading-none text-accent transition-colors hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span>载入</span>
                  </button>
                </div>
              </div>

              {hasPrev[slot] && (
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px] leading-none text-ink-faint">
                  <span className="shrink-0">已有覆盖前安全备份</span>
                  <button
                    type="button"
                    data-testid={`save-slot-undo-${slot}`}
                    disabled={busy}
                    onClick={() => handleUndo(slot)}
                    className="shrink-0 whitespace-nowrap rounded border border-line/80 px-1.5 py-0.5 text-[11px] leading-none text-ink-muted hover:border-accent/50 hover:text-accent disabled:opacity-40"
                  >
                    撤销上次覆盖
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="mt-3 border-t border-line/70 pt-2.5">
        <div className="text-[11px] tracking-[0.15em] text-ink-muted">从 JSON 文件导入存档</div>
        <div className="mt-2 flex items-center gap-2">
          <label htmlFor="save-import-target" className="shrink-0 whitespace-nowrap text-[11px] text-ink-dim">
            目标槽位
          </label>
          <select
            id="save-import-target"
            data-testid="save-import-target"
            value={String(targetSlot)}
            onChange={(e) => setTargetSlot(Number(e.target.value))}
            className="h-7 min-w-0 flex-1 rounded border border-line bg-surface px-2 text-[11px] text-ink focus:border-accent focus:outline-none"
          >
            {SAVE_MANAGER_SLOTS.map((slot) => (
              <option key={slot} value={String(slot)}>
                第 {slot + 1} 槽 · {slotDisplayName(slot)}（{slot === 0 ? '自动槽' : `手动槽 ${slot}`}）
              </option>
            ))}
          </select>
        </div>
        <input
          type="file"
          accept=".json,application/json"
          data-testid="save-import-file"
          aria-label="选择要导入的存档 JSON 文件"
          onChange={handleImportChange}
          className="mt-2 block w-full max-w-full text-[11px] text-ink-dim file:mr-2 file:h-7 file:cursor-pointer file:rounded file:border file:border-accent/40 file:bg-accent/10 file:px-2.5 file:text-[11px] file:text-accent hover:file:bg-accent/20"
        />
      </div>

      <div
        data-testid="save-manager-message"
        data-ok={message ? (message.ok ? 'true' : 'false') : 'true'}
        role="status"
        aria-live="polite"
        className={`mt-2.5 min-h-7 rounded border px-2.5 py-1.5 text-[11px] leading-relaxed ${
          message
            ? message.ok
              ? 'border-accent/40 bg-accent/8 text-accent'
              : 'border-red-400/40 bg-red-500/10 text-red-300'
            : 'hidden'
        }`}
      >
        {message ? message.text : ''}
      </div>
    </section>
  )
}
