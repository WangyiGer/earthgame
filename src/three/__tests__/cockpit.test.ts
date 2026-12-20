import { describe, expect, it } from 'vitest'
import { COCKPIT_HOLD, cockpitEnterResumes, cockpitOwnsState } from '../rocket/cockpit'

describe('cockpitEnterResumes（§BJ 回舱延续判定）', () => {
  it('仅 EVA_WALK → ROCKET_COCKPIT 延续（F 出舱后 F 回舱）', () => {
    expect(cockpitEnterResumes('ROCKET_COCKPIT', 'EVA_WALK')).toBe(true)
  })

  it('首次移交（飞行段过来）不延续', () => {
    expect(cockpitEnterResumes('ROCKET_COCKPIT', 'ROCKET_FLIGHT')).toBe(false)
    expect(cockpitEnterResumes('ROCKET_COCKPIT', 'ROCKET_BOARDING')).toBe(false)
    expect(cockpitEnterResumes('ROCKET_COCKPIT', 'SCENE_TRANSITION')).toBe(false)
    expect(cockpitEnterResumes('ROCKET_COCKPIT', null)).toBe(false)
  })

  it('非座舱目标态一律不延续（含 APPROACH 段的 EVA 往返）', () => {
    expect(cockpitEnterResumes('ROCKET_APPROACH', 'EVA_WALK')).toBe(false)
    expect(cockpitEnterResumes('EVA_WALK', 'ROCKET_COCKPIT')).toBe(false)
    expect(cockpitEnterResumes('FPS_ACTIVE', 'EVA_WALK')).toBe(false)
    expect(cockpitEnterResumes('ROCKET_DOCKING', 'EVA_WALK')).toBe(false)
    expect(cockpitEnterResumes('', 'EVA_WALK')).toBe(false)
  })

  it('停留上限仍为 12 s（延续只影响是否归零，不改上限）', () => {
    expect(COCKPIT_HOLD).toBe(12)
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