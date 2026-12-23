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
  normalizeDay,
  saveResultFeedback,
  slotDisplayName,
  validateImportText,
  type PanelMessage,
} from './saveManagerHelpers'

const INITIAL_METAS: SaveMeta[] = SAVE_MANAGER_SLOTS.map((slot) => ({ exists: false, slot }))

/**
 * 多槽位存档管理面板：槽 0..3 元信息浏览、保存到指定槽、导出 JSON、从 JSON 导入指定槽。
 * 存档读写统一走 saveRepo（Web 同步 localStorage / Tauri 文件仓库对上层透明），全 Tailwind 全息样式。
 */
export default function SaveManagerPanel() {
  const activeSlot = useGame((s) => s.activeSlot)
  const [metas, setMetas] = useState<SaveMeta[]>(INITIAL_METAS)
  const [targetSlot, setTargetSlot] = useState(0)
  const [message, setMessage] = useState<PanelMessage | null>(null)
  const [exportingSlot, setExportingSlot] = useState<number | null>(null)
  const mountedRef = useRef(true)

  const refreshMetas = useCallback(async () => {
    const list = await Promise.all(SAVE_MANAGER_SLOTS.map((slot) => saveRepo.readMeta(slot)))
    if (!mountedRef.current) return
    setMetas(SAVE_MANAGER_SLOTS.map((slot, i) => ({ ...list[i], slot })))
  }, [])

  useEffect(() => {
    mountedRef.current = true
    void refreshMetas()
    return () => {
      mountedRef.current = false
    }
  }, [refreshMetas])

  const handleSave = (slot: number) => {
    void useGame
      .getState()
      .save(slot)
      .then(async (ok) => {
        if (!mountedRef.current) return
        setMessage(saveResultFeedback(slot, ok))
        await refreshMetas()
      })
      .catch(async () => {
        if (!mountedRef.current) return
        setMessage(saveResultFeedback(slot, false))
        await refreshMetas()
      })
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
        const check = validateImportText(text)
        if (!check.ok) {
          if (mountedRef.current) setMessage({ ok: false, text: check.error })
          return
        }
        const result = await saveRepo.importSlot(text, targetSlot)
        if (!mountedRef.current) return
        setMessage(importResultFeedback(result, targetSlot))
        await refreshMetas()
      } catch (err) {
        if (!mountedRef.current) return
        const reason = err instanceof Error ? err.message : '读取文件失败'
        setMessage({ ok: false, text: `导入失败（error: ${reason}）` })
      } finally {
        // 清空 value 以便再次选择同一个文件也能触发 onChange
        input.value = ''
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

              <div className="mt-1.5 flex items-center justify-between gap-2">
                <div className="min-w-0 truncate text-[11px] leading-5 text-ink-muted" title={meta.exists ? `${formatSaveSummary(meta)} · ${formatSaveTimestamp(meta.savedAt)}` : '空槽位'}>
                  {meta.exists ? (
                    <>
                      <span>{meta.mode === 'sandbox' ? '沙盒' : '战役'}</span>
                      <span className="mx-1 text-ink-faint">·</span>
                      <span className="font-mono-num">{stamp}</span>
                      {meta.savedAt ? <span className="ml-1 text-ink-faint">（{formatRelativeAgo(meta.savedAt)}）</span> : null}
                    </>
                  ) : (
                    <span className="text-ink-faint">可手动保存或导入 JSON 建档</span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    data-testid={`save-slot-save-${slot}`}
                    onClick={() => handleSave(slot)}
                    title={`将当前进行中的对局保存到第 ${slot + 1} 槽（覆盖该槽已有存档）`}
                    className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border px-2 py-1 text-[11px] leading-none transition-colors ${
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
                    disabled={!meta.exists || exportingSlot !== null}
                    onClick={() => handleExport(slot, meta)}
                    title={meta.exists ? `导出为 ${exportFileNameForSlot(slot, meta)}` : '空槽位不可导出'}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-line bg-surface-2/60 px-2 py-1 text-[11px] leading-none text-ink transition-colors hover:border-accent/50 hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Icon name="arrow-up-right" className="h-3 w-3 shrink-0" />
                    <span>导出</span>
                  </button>
                </div>
              </div>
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
