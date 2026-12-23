/**
 * SaveManagerPanel 纯辅助函数：文案格式化、导出文件名与导入前校验。
 * 不访问 DOM / localStorage / React 状态，可在 Node 单测与浏览器两侧直接复用。
 */
import { MAX_SAVE_IMPORT_LENGTH, decodeSave, sanitizeSavePayload, type ImportResult, type SaveMeta } from '../persistence'
import type { GameMode } from '../game/types'

/** 存档管理面板固定覆盖的槽位范围（与 StartScreen 一致：内部 0..3，界面另标第 1..4 槽） */
export const SAVE_MANAGER_SLOTS: readonly number[] = [0, 1, 2, 3]

/** 与 StartScreen 的槽位命名口径一致：0 → AUTO（默认自动存档），1..3 → SLOT 1..3 */
export function slotDisplayName(slot: number): string {
  return slot === 0 ? 'AUTO' : `SLOT ${slot}`
}

/** 归一化天数：非有限数 / 小于 1 一律回到 1，向下取整 */
export function normalizeDay(day?: number): number {
  return typeof day === 'number' && Number.isFinite(day) ? Math.max(1, Math.floor(day)) : 1
}

export function formatModeText(mode?: GameMode): string {
  return mode === 'sandbox' ? '沙盒 (sandbox)' : '战役 (campaign)'
}

/** 格式化保存时间戳（YYYY-MM-DD HH:mm，本地时区）；缺失或非法返回「未知时间」 */
export function formatSaveTimestamp(savedAt?: number): string {
  if (typeof savedAt !== 'number' || !Number.isFinite(savedAt) || savedAt <= 0) return '未知时间'
  const d = new Date(savedAt)
  if (Number.isNaN(d.getTime())) return '未知时间'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 相对时间文案（与 StartScreen「2 小时前」口径一致）；无时间返回空串 */
export function formatRelativeAgo(savedAt?: number, now = Date.now()): string {
  if (typeof savedAt !== 'number' || !Number.isFinite(savedAt) || savedAt <= 0) return ''
  const sec = Math.max(0, (now - savedAt) / 1000)
  if (sec < 90) return '刚刚'
  if (sec < 3600) return `${Math.max(1, Math.round(sec / 60))} 分钟前`
  if (sec < 86400) return `${Math.round(sec / 3600)} 小时前`
  return `${Math.round(sec / 86400)} 天前`
}

/** 单槽元信息摘要：空槽 → 「空槽位」；否则 CH.x · DAY n · 模式 */
export function formatSaveSummary(meta: SaveMeta): string {
  if (!meta.exists) return '空槽位'
  return `CH.${meta.chapter ?? 1} · DAY ${normalizeDay(meta.day)} · ${formatModeText(meta.mode)}`
}

/** 导出文件名：如 earthgame-slot2-day33.json（使用内部槽位号 0..3） */
export function exportFileNameForSlot(slot: number, meta?: Pick<SaveMeta, 'day'>): string {
  return `earthgame-slot${slot}-day${normalizeDay(meta?.day)}.json`
}

export type ImportTextValidation = { ok: true } | { ok: false; error: string }

/** 导入前纯校验：空文本 / 超长 / JSON 语法 / 顶层非对象；错误文案统一包含 error 原因 */
export function validateImportText(text: string): ImportTextValidation {
  if (!text || !text.trim()) {
    return { ok: false, error: '导入失败（error: 文件内容为空）' }
  }
  if (text.length > MAX_SAVE_IMPORT_LENGTH) {
    return { ok: false, error: '导入失败（error: 存档文件过大，上限 5 MB）' }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (err) {
    const detail = err instanceof Error ? err.message : '非法 JSON'
    return { ok: false, error: `导入失败（error: JSON 格式不合法，${detail}）` }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '导入失败（error: 存档 JSON 顶层必须是对象）' }
  }
  return { ok: true }
}

export interface PanelMessage {
  ok: boolean
  text: string
}

export function importResultFeedback(result: ImportResult, targetSlot: number): PanelMessage {
  if (result.ok) {
    return {
      ok: true,
      text: `导入成功：存档已写入槽位 ${targetSlot}（${slotDisplayName(targetSlot)}，第 ${targetSlot + 1} 槽）`,
    }
  }
  return { ok: false, text: `导入失败（error: ${result.error ?? '未知原因'}）` }
}

export function saveResultFeedback(slot: number, ok: boolean): PanelMessage {
  if (ok) {
    return { ok: true, text: `保存成功：已写入槽位 ${slot}（${slotDisplayName(slot)}，第 ${slot + 1} 槽）` }
  }
  return { ok: false, text: `保存失败（error: 槽位 ${slot} 写入存储失败或当前环境不可用）` }
}

export function exportResultFeedback(slot: number, ok: boolean, reason?: string): PanelMessage {
  if (ok) return { ok: true, text: `导出成功：槽位 ${slot} 存档 JSON 已开始下载` }
  return { ok: false, text: `导出失败（error: ${reason ?? '无法导出该槽位存档'}）` }
}

/** 阶段 CU：游戏内载入指定槽结果反馈 */
export function loadResultFeedback(slot: number, ok: boolean): PanelMessage {
  if (ok) return { ok: true, text: `载入成功：已读取槽位 ${slot}（${slotDisplayName(slot)}，第 ${slot + 1} 槽）并开始游玩` }
  return { ok: false, text: `载入失败（error: 槽位 ${slot} 无存档或存档数据损坏）` }
}

/** 阶段 CU：撤销上次覆盖（从 .prev 备份还原）结果反馈 */
export function rollbackResultFeedback(slot: number, ok: boolean): PanelMessage {
  if (ok) return { ok: true, text: `已撤销覆盖：槽位 ${slot}（${slotDisplayName(slot)}）已恢复为上次覆盖前的存档` }
  return { ok: false, text: `撤销失败（error: 槽位 ${slot} 无可用的覆盖前备份或备份已损坏）` }
}

export type ImportCandidateInfo =
  | { ok: true; day: number; chapter: number; mode: GameMode }
  | { ok: false; error: string }

/** 阶段 CU：在弹确认框之前深度预检导入文件（语法 + 核心字段 + 白名单清洗），返回展示给玩家的进度摘要 */
export function inspectImportCandidate(text: string): ImportCandidateInfo {
  const basic = validateImportText(text)
  if (!basic.ok) return basic
  try {
    const decoded = decodeSave(text, 0)
    if (!decoded || !sanitizeSavePayload(decoded.payload)) {
      return { ok: false, error: '导入失败（error: 存档缺少有效设施/资源字段或包含非法数值）' }
    }
    const clean = sanitizeSavePayload(decoded.payload)!
    const p = clean as { day?: number; chapter?: number }
    return {
      ok: true,
      day: normalizeDay(p.day),
      chapter: typeof p.chapter === 'number' && Number.isFinite(p.chapter) && p.chapter >= 1 ? Math.floor(p.chapter) : 1,
      mode: decoded.mode,
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : '解析异常'
    return { ok: false, error: `导入失败（error: ${reason}）` }
  }
}
