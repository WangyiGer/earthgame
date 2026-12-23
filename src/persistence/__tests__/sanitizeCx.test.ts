import { describe, expect, it } from 'vitest'
import { LOG_LIMIT } from '../../game/constants'
import { tick } from '../../game/engine'
import type { SavePayload } from '../schema'
import type { DecodedSave } from '../schema'
import { sanitizeSavePayload } from '../sanitize'
import { restoreGameState } from '../restore'
import { freshInitial } from '../../store/initial'

/**
 * 阶段 CX：存档清洗与恢复深层纯净性加固。
 * 目标：根治嵌套字段（phases/missions/milestones/techTree/stats/数组元素）只查顶层类型导致的
 * 主线程死循环（phases=Infinity）、字符串真值假里程碑、读档丢 dust、漏存 lastImpactCycle、
 * 畸形队列/在途货舱/事件导致崩溃或永久卡死。
 */

function mkDecoded(payload: unknown, savedAt: number | null = null): DecodedSave {
  return {
    payload: payload as SavePayload,
    savedAt,
    schemaVersion: 3,
    source: 'envelope',
    slot: 0,
    mode: 'campaign',
    migrated: false,
  }
}

const basePayload = (): Record<string, unknown> => ({
  facilities: freshInitial().facilities,
  resources: { ...freshInitial().resources },
})

describe('阶段 CX · sanitizeSavePayload 嵌套数值与枚举收敛', () => {
  it('phases 拒绝 Infinity（JSON 1e999）/字符串/越界，避免 tick while(ph>=1) 主线程死循环；合法相位原样保留', () => {
    const dirty = sanitizeSavePayload({
      ...basePayload(),
      phases: { luna: JSON.parse('1e999'), earth: 'abc' },
    })!
    expect(dirty).not.toBeNull()
    if (dirty.phases) {
      expect(Number.isFinite(dirty.phases.luna)).toBe(true)
      expect(Number.isFinite(dirty.phases.earth)).toBe(true)
    }
    const { state } = restoreGameState(mkDecoded(dirty), freshInitial())
    expect(Number.isFinite(state.phases.luna)).toBe(true)
    expect(Number.isFinite(state.phases.earth)).toBe(true)
    expect(state.phases.luna).toBeGreaterThanOrEqual(0)
    expect(state.phases.luna).toBeLessThanOrEqual(1)
    // 归一后的 state 推进 tick 正常完成、天数有限（未修复时 phases.luna=Infinity 若进入 tick 会死循环）
    const next = tick(state, 0.25)
    expect(Number.isFinite(next.state.day)).toBe(true)
    expect(Number.isFinite(next.state.phases.luna)).toBe(true)

    const clean = sanitizeSavePayload({ ...basePayload(), phases: { luna: 0.45, earth: 0.7 } })!
    expect(clean.phases).toEqual({ luna: 0.45, earth: 0.7 })

    // 单变量隔离攻击：另一侧给合法值，确保 luna 与 earth 各自的有限数防线独立被验证（防变异体靠另一侧挡住）
    const singleVarBad = [
      { luna: JSON.parse('1e999'), earth: 0.3 },
      { luna: 0.2, earth: JSON.parse('1e999') },
      { luna: -0.5, earth: 0.3 },
      { luna: 1.5, earth: 0.3 },
      { luna: '0.4', earth: 0.3 },
      { luna: NaN, earth: 0.3 },
    ]
    for (const ph of singleVarBad) {
      const one = sanitizeSavePayload({ ...basePayload(), phases: ph })!
      expect(one.phases).toBeUndefined()
      const s = restoreGameState(mkDecoded(one), freshInitial()).state
      expect(Number.isFinite(s.phases.luna)).toBe(true)
      expect(Number.isFinite(s.phases.earth)).toBe(true)
      expect(s.phases.luna).toBeGreaterThanOrEqual(0)
      expect(s.phases.luna).toBeLessThanOrEqual(1)
      expect(s.phases.earth).toBeGreaterThanOrEqual(0)
      expect(s.phases.earth).toBeLessThanOrEqual(1)
    }
  })

  it('dust 合法值（0~1）读档不再丢失；越界/Infinity/null 不写入并回退健康基线 0', () => {
    const clean = sanitizeSavePayload({ ...basePayload(), dust: 0.65 })!
    expect(clean.dust).toBe(0.65)
    const { state } = restoreGameState(mkDecoded(clean), freshInitial())
    expect(state.dust).toBe(0.65)

    for (const bad of [JSON.parse('1e999'), -0.2, 2, '0.5', null, undefined]) {
      const c = sanitizeSavePayload({ ...basePayload(), dust: bad })!
      expect(c.dust).toBeUndefined()
      const restored = restoreGameState(mkDecoded(c), freshInitial()).state
      expect(restored.dust ?? 0).toBe(0)
    }
  })

  it('lastImpactCycle 进入白名单并保留合法非负整数（微陨石周期去重不再读档丢失），拒绝负数/Infinity/非数', () => {
    const clean = sanitizeSavePayload({ ...basePayload(), lastImpactCycle: 3 })!
    expect(clean.lastImpactCycle).toBe(3)
    expect(restoreGameState(mkDecoded(clean), freshInitial()).state.lastImpactCycle).toBe(3)
    for (const bad of [-1, JSON.parse('1e999'), '2', 1.5]) {
      expect(sanitizeSavePayload({ ...basePayload(), lastImpactCycle: bad })!.lastImpactCycle).toBeUndefined()
    }
  })

  it('既有契约不回退：day 保持 CU 锁定取整口径，非存档 UI 键与原型污染键仍被剥离', () => {
    const c = sanitizeSavePayload({
      ...basePayload(),
      day: 88.7,
      settingsOpen: true,
      cinematic: { kind: 'departure' },
      __proto__: { polluted: true },
    })!
    expect(c.day).toBe(88)
    expect('settingsOpen' in c).toBe(false)
    expect('cinematic' in c).toBe(false)
    expect((c as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('missions 收敛为合法字符串数组 done / 数字数组 emergencyGranted，杜绝 {} 导致 done 为 undefined 崩溃', () => {
    const bad1 = sanitizeSavePayload({ ...basePayload(), missions: {} })!
    expect(Array.isArray(bad1.missions?.done)).toBe(true)
    expect(Array.isArray(bad1.missions?.emergencyGranted)).toBe(true)

    const bad2 = sanitizeSavePayload({
      ...basePayload(),
      missions: { done: ['c1', null, 123, 'c2'], emergencyGranted: [1, 'x', JSON.parse('1e999'), 3], emergencyDay: 'bad' },
    })!
    expect(bad2.missions?.done).toEqual(['c1', 'c2'])
    expect(bad2.missions?.emergencyGranted).toEqual([1, 3])
    expect(bad2.missions?.emergencyDay).toBeUndefined()

    const restored = restoreGameState(mkDecoded(bad2), freshInitial()).state
    expect(restored.missions.done.includes('c1')).toBe(true)
    expect(restored.missions.done.includes('c2')).toBe(true)

    const nonObj = sanitizeSavePayload({ ...basePayload(), missions: 'broken' })!
    expect(nonObj.missions).toBeUndefined()
  })

  it('milestones 严格布尔收敛：字符串 "false"/"yes" 绝不污染成假坏结局或假停转，choice 枚举收敛', () => {
    const c = sanitizeSavePayload({
      ...basePayload(),
      milestones: {
        badEnding: 'false',
        stoppedRotation: 'yes',
        firstIgnition: 1,
        departed: true,
        arrived: false,
        choice: 'destroy-all',
        departureWarned: true,
      },
    })!
    const m = c.milestones as Record<string, unknown> | undefined
    expect(m?.badEnding).toBeUndefined()
    expect(m?.stoppedRotation).toBeUndefined()
    expect(m?.firstIgnition).toBeUndefined()
    expect(m?.departed).toBe(true)
    expect(m?.arrived).toBe(false)
    expect(m?.departureWarned).toBe(true)
    expect(m?.choice === undefined || m?.choice === null).toBe(true)

    const { state } = restoreGameState(mkDecoded(c), freshInitial())
    expect(state.milestones.badEnding ?? false).toBe(false)
    expect(state.milestones.stoppedRotation).toBe(false)
    expect(state.milestones.departed).toBe(true)

    const ok = sanitizeSavePayload({ ...basePayload(), milestones: { badEnding: false, choice: 'save-city' } })!
    expect(ok.milestones?.choice).toBe('save-city')
  })

  it('techTree 收敛 unlockedTechs 为非空字符串去重数组、points 为有限非负数；stats 数值化', () => {
    const bad = sanitizeSavePayload({
      ...basePayload(),
      techTree: { unlockedTechs: 123, points: JSON.parse('1e999') },
      stats: { he3Shipped: 'lots', builtCount: JSON.parse('1e999'), travelCount: 12 },
    })!
    expect(bad.techTree).toBeUndefined() // 整体非合法结构时不写入，由 base.techTree 兜底
    expect(bad.stats?.travelCount).toBe(12)
    expect(bad.stats?.he3Shipped).toBeUndefined()
    expect(bad.stats?.builtCount).toBeUndefined()
    const restored = restoreGameState(mkDecoded(bad), freshInitial()).state
    expect(Array.isArray(restored.techTree.unlockedTechs)).toBe(true)
    expect(Number.isFinite(restored.techTree.points)).toBe(true)
    expect(typeof restored.stats.he3Shipped).toBe('number')
    expect(restored.stats.travelCount).toBe(12)

    const partial = sanitizeSavePayload({
      ...basePayload(),
      techTree: { unlockedTechs: ['orbital_ring', 'orbital_ring', 123, 'efficient_launch'], points: 5 },
    })!
    expect(partial.techTree?.unlockedTechs).toEqual(['orbital_ring', 'efficient_launch'])
    expect(partial.techTree?.points).toBe(5)
  })

  it('starSystem / morale / moraleChoice / moraleChoiceDay / stress / rocketCargo 精确收敛到类型安全域', () => {
    const c = sanitizeSavePayload({
      ...basePayload(),
      starSystem: 'alpha-centauri-junk',
      morale: null,
      moraleChoice: 'nuke-base',
      moraleChoiceDay: -5,
      stress: { luna: 'abc', earth: JSON.parse('1e999') },
      rocketCargo: 'heavy',
    })!
    expect(c.starSystem).toBeUndefined()
    expect(c.morale).toBeUndefined() // null 不写入 out 覆盖 base，读档回退满士气 100
    expect(c.moraleChoice).toBeUndefined()
    expect(c.moraleChoiceDay).toBeUndefined()
    expect(c.stress).toEqual({ luna: 0, earth: 0 }) // 脏数值在已知对象结构内补齐 0，绝不保留 NaN/Infinity
    expect(c.rocketCargo).toBeUndefined() // 非合法三元组不写入，读档回退 null

    const s = restoreGameState(mkDecoded(c), freshInitial()).state
    expect(s.starSystem).toBe('sol')
    expect(s.morale).toBe(100)
    expect(s.stress).toEqual({ luna: 0, earth: 0 })

    const badStressNull = sanitizeSavePayload({ ...basePayload(), stress: null })!
    expect(badStressNull.stress).toBeUndefined()

    const ok = sanitizeSavePayload({
      ...basePayload(),
      starSystem: 'proxima',
      morale: 66,
      moraleChoice: 'overtime',
      moraleChoiceDay: 14.5,
      stress: { luna: 2, earth: 1 },
      rocketCargo: { he3: 10, components: 4, alloy: 8 },
    })!
    expect(ok.starSystem).toBe('proxima')
    expect(ok.morale).toBe(66)
    expect(ok.moraleChoice).toBe('overtime')
    expect(ok.moraleChoiceDay).toBe(14.5)
    expect(ok.stress).toEqual({ luna: 2, earth: 1 })
    expect(ok.rocketCargo).toEqual({ he3: 10, components: 4, alloy: 8 })
  })
})

describe('阶段 CX · sanitizeSavePayload 数组元素级清洗与 restoreGameState 实体防野', () => {
  it('facilities：结构层补齐有限数值/枚举默认值并去重 uid；restoreGameState 剔除未注册野 defId 使 tick 安全', () => {
    const base = freshInitial()
    const validFac = base.facilities[0] // 真实存在的月面/地球建筑
    const rawFac = [
      null,
      'not-object',
      {
        uid: 'u-ok',
        defId: validFac.defId,
        planet: 'mars', // 非法星球字段由建筑表权威 planet 纠正
        gx: 2,
        gy: -3,
        level: 99, // 非法等级收敛到 1|2|3
        phase: JSON.parse('1e999'), // Infinity 收敛为有限数
        active: 'yes',
      },
      { uid: 'u-ok', defId: validFac.defId, gx: 5, gy: 5 }, // 重复 uid 去重
      { uid: '', defId: validFac.defId, gx: 0, gy: 0 }, // 空 uid 剔除
      { uid: 123, defId: validFac.defId, gx: 0, gy: 0 }, // 非字符串 uid 剔除
      { uid: 'u-wild', defId: 'no_such_building_cx', planet: 'luna', gx: 0, gy: 0, level: 1, phase: 1 }, // 野建筑在 restore 层剔除
      { uid: 'u-nan-pos', defId: validFac.defId, gx: JSON.parse('1e999'), gy: 0 }, // 坐标 Infinity 无法安全渲染→剔除
    ]
    const c = sanitizeSavePayload({ ...basePayload(), facilities: rawFac })!
    // sanitize 层：保留结构健全项（含 u-ok 与 u-wild，uid 已去重）
    expect(c.facilities).toHaveLength(2)
    const okFac = c.facilities![0]!
    expect(okFac.uid).toBe('u-ok')
    expect(Number.isFinite(okFac.gx)).toBe(true)
    expect(Number.isFinite(okFac.gy)).toBe(true)
    expect(Number.isFinite(okFac.phase)).toBe(true)
    expect([1, 2, 3]).toContain(okFac.level)
    expect(okFac.planet === 'luna' || okFac.planet === 'earth').toBe(true)
    expect(typeof okFac.active).toBe('boolean')

    const { state } = restoreGameState(mkDecoded(c), base)
    expect(state.facilities).toHaveLength(1)
    expect(state.facilities[0]!.uid).toBe('u-ok')
    // 关键：进入 tick 绝不因野建筑/Infinity 相位抛错
    const after = tick(state, 0.25).state
    expect(Number.isFinite(after.day)).toBe(true)
  })

  it('buildQueue：剔除卡死队列的畸形任务，补齐 spent 防取消/推进时 TypeError，保留正常建造/升级任务', () => {
    const base = freshInitial()
    const fac = base.facilities[0]!
    const goodTask = {
      id: 'b-good',
      facilityUid: fac.uid,
      planet: fac.planet,
      actionType: 'build',
      targetLevel: null,
      workDone: 1,
      workRequired: 10,
      workersRequired: 2,
      status: 'queued',
      spent: { credits: 10, alloy: 20, components: 5 },
      queuedDay: 3,
    }
    const c = sanitizeSavePayload({
      ...basePayload(),
      buildQueue: [
        goodTask,
        null,
        { ...goodTask, id: 'b-inf', workRequired: JSON.parse('1e999') }, // 永远干不完的幽灵任务
        { ...goodTask, id: 'b-nan', workDone: 'abc' }, // NaN 进度
        { ...goodTask, id: 'b-act', actionType: 'hack' }, // 未知动作会被当升级白送
        { ...goodTask, id: 'b-no-spent', spent: undefined }, // 缺 spent 曾导致 task.spent.credits TypeError
        { ...goodTask, id: 'b-good' }, // 重复 id 去重
      ],
    })!
    expect(c.buildQueue).toHaveLength(2)
    expect(c.buildQueue![0]).toMatchObject(goodTask) // 正常任务字段原样无损保留
    const repaired = c.buildQueue![1]!
    expect(repaired.id).toBe('b-no-spent')
    expect(Number.isFinite(repaired.spent.credits)).toBe(true)
    expect(Number.isFinite(repaired.spent.alloy)).toBe(true)
    expect(Number.isFinite(repaired.spent.components)).toBe(true)

    // 补齐后的任务放进真实 tick 推进不抛错
    const { state } = restoreGameState(mkDecoded(c), base)
    expect(() => tick(state, 0.2)).not.toThrow()
  })

  it('activeEvents / eventWarnings：保留全部合法事件（含 meta），剔除 null 与 endDay/atDay 非有限的永不平息事件', () => {
    const c = sanitizeSavePayload({
      ...basePayload(),
      activeEvents: [
        { id: 'solar_storm', startDay: 12, endDay: 15, meta: { targetUid: 'f1', meteorClass: 'medium' } },
        { id: 'micrometeor', startDay: 10, endDay: 10.2 }, // 自定义/历史 id 只要是合法有限区间就不误杀
        null,
        { id: 'never_end', startDay: 1, endDay: JSON.parse('1e999') }, // Infinity 到期日永不平息
        { id: 'str_end', startDay: 1, endDay: 'abc' },
        { id: 'rev', startDay: 20, endDay: 10 }, // endDay < startDay 倒置异常
        { startDay: 1, endDay: 3 }, // 缺 id
      ],
      eventWarnings: [
        { id: 'meteor', atDay: 14.5, meta: { meteorClass: 'large', targetUid: 'f2', extra: 'drop-me' } },
        { id: 'nan_warn', atDay: 'abc' },
        null,
      ],
    })!
    expect(c.activeEvents).toEqual([
      { id: 'solar_storm', startDay: 12, endDay: 15, meta: { meteorClass: 'medium', targetUid: 'f1' } },
      { id: 'micrometeor', startDay: 10, endDay: 10.2 },
    ])
    expect(c.eventWarnings).toEqual([
      { id: 'meteor', atDay: 14.5, meta: { meteorClass: 'large', targetUid: 'f2' } },
    ])
  })

  it('shipments：剔除 null 与负 amount/Infinity 到货日（曾使离线 tickShipping 抛错并回退新档毁档），正常货舱不受影响', () => {
    const c = sanitizeSavePayload({
      ...basePayload(),
      shipments: [
        { id: 'sh-1', amount: 6.5, departDay: 10, arriveDay: 13 },
        null,
        { id: 'sh-neg', amount: -50, departDay: 10, arriveDay: 13 }, // 负货款到货倒扣资源
        { id: 'sh-inf', amount: 5, departDay: 10, arriveDay: JSON.parse('1e999') }, // 永远不到达
        { id: 'sh-str', amount: '6', departDay: 10, arriveDay: 13 }, // 字符串 amount 会在 .toFixed(1) 处崩溃
      ],
    })!
    expect(c.shipments).toEqual([{ id: 'sh-1', amount: 6.5, departDay: 10, arriveDay: 13 }])
    const { state } = restoreGameState(mkDecoded({ ...c }, ), freshInitial(), Date.now())
    expect(() => tick({ ...state, day: 20 }, 0.5)).not.toThrow() // 到点结算调用 s.amount.toFixed(1) 安全
  })

  it('log：剔除 null/非对象/无 text 条目，收敛 level 与时间，并截断到 LOG_LIMIT 防内存/DOM 洪水', () => {
    const flood = Array.from({ length: 200 }, (_, i) => ({ t: 10 + i, text: `日志 ${i}`, level: 'info' }))
    const c = sanitizeSavePayload({
      ...basePayload(),
      log: [null, 123, 'raw-string', { text: '有效文本' }, { t: 'x', text: '文本二', level: 'hack' }, ...flood],
    })!
    expect(c.log).toHaveLength(LOG_LIMIT)
    expect(c.log![0]!.text).toBe('有效文本')
    expect(Number.isFinite(c.log![0]!.t)).toBe(true)
    expect(c.log![1]).toEqual({ t: expect.any(Number), text: '文本二', level: 'info' })
    for (const entry of c.log!) {
      expect(typeof entry.text).toBe('string')
      expect(Number.isFinite(entry.t)).toBe(true)
      expect(['info', 'warn', 'event']).toContain(entry.level)
    }
  })
})
