import { describe, expect, it } from 'vitest'
import {
  COCKPIT_HOLD,
  cockpitEnterResumes,
  cockpitKeyHints,
  cockpitOwnsState,
  evaCanExitCabin,
  evaReturnState,
} from '../rocket/cockpit'

describe('cockpitEnterResumes（§BJ 回舱延续判定）', () => {
  it('EVA_WALK → ROCKET_COCKPIT 延续（F 出舱后 F 回舱）', () => {
    expect(cockpitEnterResumes('ROCKET_COCKPIT', 'EVA_WALK')).toBe(true)
  })

  it('§BK EVA_WALK → ROCKET_APPROACH 也延续（交会段共用座舱相机，回来保留视线）', () => {
    expect(cockpitEnterResumes('ROCKET_APPROACH', 'EVA_WALK')).toBe(true)
  })

  it('首次移交（飞行段过来）不延续', () => {
    expect(cockpitEnterResumes('ROCKET_COCKPIT', 'ROCKET_FLIGHT')).toBe(false)
    expect(cockpitEnterResumes('ROCKET_COCKPIT', 'ROCKET_BOARDING')).toBe(false)
    expect(cockpitEnterResumes('ROCKET_COCKPIT', 'SCENE_TRANSITION')).toBe(false)
    expect(cockpitEnterResumes('ROCKET_COCKPIT', null)).toBe(false)
    expect(cockpitEnterResumes('ROCKET_APPROACH', 'ROCKET_COCKPIT')).toBe(false)
  })

  it('非座舱相机态一律不延续（EVA 本身 / EVA 出发态 / 其余）', () => {
    expect(cockpitEnterResumes('EVA_WALK', 'ROCKET_COCKPIT')).toBe(false)
    expect(cockpitEnterResumes('FPS_ACTIVE', 'EVA_WALK')).toBe(false)
    expect(cockpitEnterResumes('ROCKET_DOCKING', 'EVA_WALK')).toBe(false)
    expect(cockpitEnterResumes('', 'EVA_WALK')).toBe(false)
  })

  it('停留上限仍为 12 s（延续只影响是否归零，不改上限）', () => {
    expect(COCKPIT_HOLD).toBe(12)
  })
})

describe('evaCanExitCabin / evaReturnState（§BK EVA 状态口径）', () => {
  it('F 出舱只在座舱停留段允许；交会段 / 对接 / 换景 / 常规状态一律不允许', () => {
    expect(evaCanExitCabin('ROCKET_COCKPIT')).toBe(true)
    for (const gs of ['ROCKET_APPROACH', 'ROCKET_DOCKING', 'SCENE_TRANSITION', 'ROCKET_FLIGHT', 'EVA_WALK', 'FPS_ACTIVE', '']) {
      expect(evaCanExitCabin(gs)).toBe(false)
    }
  })

  it('回舱目标态：交会已启动 → 回交会段（不重置交会）；未启动 → 回座舱段', () => {
    expect(evaReturnState(true)).toBe('ROCKET_APPROACH')
    expect(evaReturnState(false)).toBe('ROCKET_COCKPIT')
  })

  it('正常往返（座舱段出舱）闭环：回座舱段，且回来后的 enter() 延续（不重置计时/视线）', () => {
    expect(evaCanExitCabin('ROCKET_COCKPIT')).toBe(true)
    const back = evaReturnState(false)
    expect(back).toBe('ROCKET_COCKPIT')
    expect(cockpitEnterResumes(back, 'EVA_WALK')).toBe(true)
  })

  it('兜底往返（交会已启动时处于 EVA_WALK）：回交会段且 enter() 延续，不会落回座舱段触发 endCockpit 重置', () => {
    const back = evaReturnState(true)
    expect(back).toBe('ROCKET_APPROACH')
    expect(cockpitEnterResumes(back, 'EVA_WALK')).toBe(true)
  })
})

describe('cockpitKeyHints（§BL 座舱段键位提示）', () => {
  it('COCKPIT 且落座完成：F 出舱行走 + E 跳过等待 · 直接交会', () => {
    expect(cockpitKeyHints('ROCKET_COCKPIT', false, true)).toEqual([
      { key: 'F', label: '出舱行走' },
      { key: 'E', label: '跳过等待 · 直接交会' },
    ])
  })

  it('落座过渡中（blending）不显示', () => {
    expect(cockpitKeyHints('ROCKET_COCKPIT', true, true)).toEqual([])
  })

  it('交会 / 对接 / 其余状态不显示', () => {
    for (const gs of ['ROCKET_APPROACH', 'ROCKET_DOCKING', 'ROCKET_FLIGHT', 'ROCKET_BOARDING', 'SCENE_TRANSITION', 'EVA_WALK', 'FPS_ACTIVE']) {
      expect(cockpitKeyHints(gs, false, true)).toEqual([])
    }
  })

  it('ENABLE_EVA 关闭时只剩 E 提示', () => {
    expect(cockpitKeyHints('ROCKET_COCKPIT', false, false)).toEqual([{ key: 'E', label: '跳过等待 · 直接交会' }])
  })
})

describe('cockpitKeyHints returning（§CK 返航键位提示）', () => {
  it('返航座舱段：不显示 F（站内不挂 EvaView，F 无对应行为），E 指向直接进场', () => {
    expect(cockpitKeyHints('ROCKET_COCKPIT', false, true, true)).toEqual([{ key: 'E', label: '跳过等待 · 直接进场' }])
  })

  it('返航落座过渡中 / 非座舱段仍为空；默认 returning=false 与去程口径逐项相同', () => {
    expect(cockpitKeyHints('ROCKET_COCKPIT', true, true, true)).toEqual([])
    expect(cockpitKeyHints('ROCKET_APPROACH', false, true, true)).toEqual([])
    expect(cockpitKeyHints('ROCKET_COCKPIT', false, true)).toEqual([
      { key: 'F', label: '出舱行走' },
      { key: 'E', label: '跳过等待 · 直接交会' },
    ])
  })
})

describe('cockpitOwnsState（座舱相机归属）', () => {
  it('座舱段与交会段共用座舱相机', () => {
    expect(cockpitOwnsState('ROCKET_COCKPIT')).toBe(true)
    expect(cockpitOwnsState('ROCKET_APPROACH')).toBe(true)
  })

  it('其余状态（含 EVA_WALK / DOCKING / FLIGHT）不归座舱相机', () => {
    for (const gs of ['ROCKET_BOARDING', 'ROCKET_FLIGHT', 'EVA_WALK', 'ROCKET_DOCKING', 'SCENE_TRANSITION', 'FPS_ACTIVE', 'PAUSED']) {
      expect(cockpitOwnsState(gs)).toBe(false)
    }
  })
})