import { describe, expect, it } from 'vitest'
import { MAX_SAVE_IMPORT_LENGTH } from '../../persistence'
import {
  SAVE_MANAGER_SLOTS,
  exportFileNameForSlot,
  exportResultFeedback,
  formatModeText,
  formatRelativeAgo,
  formatSaveSummary,
  formatSaveTimestamp,
  importResultFeedback,
  normalizeDay,
  saveResultFeedback,
  slotDisplayName,
  validateImportText,
} from '../saveManagerHelpers'

describe('saveManagerHelpers 纯函数', () => {
  it('槽位命名与 StartScreen 口径一致：0 → AUTO，1..3 → SLOT 1..3', () => {
    expect(SAVE_MANAGER_SLOTS).toEqual([0, 1, 2, 3])
    expect(slotDisplayName(0)).toBe('AUTO')
    expect(slotDisplayName(1)).toBe('SLOT 1')
    expect(slotDisplayName(3)).toBe('SLOT 3')
  })

  it('normalizeDay：非有限 / 负数 / 小数安全归一', () => {
    expect(normalizeDay(33.8)).toBe(33)
    expect(normalizeDay(0)).toBe(1)
    expect(normalizeDay(-5)).toBe(1)
    expect(normalizeDay(undefined)).toBe(1)
    expect(normalizeDay(Number.NaN)).toBe(1)
  })

  it('formatModeText 与 formatSaveSummary：空槽提示「空槽位」，有档含章节/天数/模式', () => {
    expect(formatModeText('sandbox')).toBe('沙盒 (sandbox)')
    expect(formatModeText('campaign')).toBe('战役 (campaign)')
    expect(formatModeText(undefined)).toBe('战役 (campaign)')
    expect(formatSaveSummary({ exists: false, slot: 2 })).toBe('空槽位')
    expect(formatSaveSummary({ exists: true, chapter: 4, day: 33.5, mode: 'sandbox' })).toBe(
      'CH.4 · DAY 33 · 沙盒 (sandbox)',
    )
  })

  it('formatSaveTimestamp：缺失/非法/0 返回「未知时间」，有效时间戳格式为 YYYY-MM-DD HH:mm', () => {
    expect(formatSaveTimestamp(undefined)).toBe('未知时间')
    expect(formatSaveTimestamp(0)).toBe('未知时间')
    expect(formatSaveTimestamp(-100)).toBe('未知时间')
    expect(formatSaveTimestamp(Number.NaN)).toBe('未知时间')
    expect(formatSaveTimestamp(new Date(2026, 11, 24, 9, 5).getTime())).toBe('2026-12-24 09:05')
  })

  it('formatRelativeAgo：刚刚 / 分钟 / 小时 / 天，未来时间按刚刚处理', () => {
    const now = 1_000_000_000
    expect(formatRelativeAgo(undefined, now)).toBe('')
    expect(formatRelativeAgo(now + 10_000, now)).toBe('刚刚')
    expect(formatRelativeAgo(now - 30_000, now)).toBe('刚刚')
    expect(formatRelativeAgo(now - 120_000, now)).toBe('2 分钟前')
    expect(formatRelativeAgo(now - 3 * 3600_000, now)).toBe('3 小时前')
    expect(formatRelativeAgo(now - 2 * 86400_000, now)).toBe('2 天前')
  })

  it('exportFileNameForSlot：示例格式 earthgame-slot2-day33.json，day 缺失回退 day1', () => {
    expect(exportFileNameForSlot(2, { day: 33 })).toBe('earthgame-slot2-day33.json')
    expect(exportFileNameForSlot(0, { day: 1 })).toBe('earthgame-slot0-day1.json')
    expect(exportFileNameForSlot(3)).toBe('earthgame-slot3-day1.json')
  })

  it('validateImportText：空文本 / 超长 / 坏 JSON / 非对象顶层拒绝并带 error 原因，合法对象通过', () => {
    for (const bad of ['', '   \n ', ' '.repeat(MAX_SAVE_IMPORT_LENGTH + 1), '{broken', 'null', '[]', '"hello"', '123']) {
      const res = validateImportText(bad)
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.error).toContain('error')
    }
    expect(validateImportText('{"schemaVersion":3,"payload":{"facilities":[]}}')).toEqual({ ok: true })
  })

  it('反馈消息构造函数：成功与失败文案语义清晰且失败含 error 原因', () => {
    expect(saveResultFeedback(2, true)).toMatchObject({ ok: true })
    expect(saveResultFeedback(2, true).text).toContain('2')
    expect(saveResultFeedback(1, false)).toMatchObject({ ok: false })
    expect(saveResultFeedback(1, false).text).toContain('error')

    expect(importResultFeedback({ ok: true, slot: 3 }, 3)).toMatchObject({ ok: true })
    const failImport = importResultFeedback({ ok: false, error: '存档数据无法解析' }, 3)
    expect(failImport.ok).toBe(false)
    expect(failImport.text).toContain('error')
    expect(failImport.text).toContain('存档数据无法解析')

    expect(exportResultFeedback(0, true).ok).toBe(true)
    const failExport = exportResultFeedback(1, false, '空槽')
    expect(failExport.ok).toBe(false)
    expect(failExport.text).toContain('空槽')
  })
})
