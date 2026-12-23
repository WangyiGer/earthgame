import { describe, expect, it } from 'vitest'
import {
  inspectImportCandidate,
  loadResultFeedback,
  rollbackResultFeedback,
} from '../saveManagerHelpers'

describe('阶段 CU · SaveManagerPanel 辅助纯函数', () => {
  it('inspectImportCandidate 预检合法信封与裸 JSON 并返回进度摘要', () => {
    const r1 = inspectImportCandidate(JSON.stringify({ facilities: [], resources: { he3: 10 }, day: 33, chapter: 2 }))
    expect(r1).toEqual({ ok: true, day: 33, chapter: 2, mode: 'campaign' })
  })

  it('inspectImportCandidate 拒绝空文件、语法错误、缺核心字段及全 Infinity 资源', () => {
    expect(inspectImportCandidate('').ok).toBe(false)
    expect(inspectImportCandidate('{"a":').ok).toBe(false)
    expect(inspectImportCandidate('{"hello":"world"}').ok).toBe(false)
    expect(inspectImportCandidate('{"facilities":[],"resources":{"credits":1e999}}').ok).toBe(false)
  })

  it('载入与撤销覆盖反馈文案携带槽位名且 data-ok 语义明确', () => {
    expect(loadResultFeedback(2, true)).toEqual({ ok: true, text: expect.stringContaining('SLOT 2') })
    expect(loadResultFeedback(2, false).ok).toBe(false)
    expect(rollbackResultFeedback(0, true)).toEqual({ ok: true, text: expect.stringContaining('AUTO') })
    expect(rollbackResultFeedback(0, false).ok).toBe(false)
  })
})
