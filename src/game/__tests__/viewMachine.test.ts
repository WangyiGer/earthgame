import { describe, expect, it } from 'vitest'
import type { GameFlowState, View } from '../viewTypes'
import {
  allowsCameraToggle,
  canEnterWalk,
  deriveInputOwner,
  enterSeatPatch,
  enterWalkPatch,
  exitSeatPatch,
  exitWalkPatch,
  finishCameraTransitionPatch,
  inRocketSequence,
  leavePortPatch,
  setViewPatch,
  transitionView,
  walkProbeActive,
  VIEW_EVENT_TYPES,
  type ViewMachinePatch,
  type ViewMachineState,
} from '../viewMachine'

function makeState(over: Partial<ViewMachineState> = {}): ViewMachineState {
  return {
    view: 'game',
    planet: 'luna',
    playerMode: true,
    gameState: 'FPS_ACTIVE',
    cameraMode: 'ORBIT',
    cameraTransitionTo: null,
    orbitControlsEnabled: true,
    preSeatMode: null,
    preWalkPose: null,
    pointerLockDegraded: false,
    playerPrompt: null,
    buildDefId: null,
    buildGhost: null,
    selectedUid: null,
    rocketRoute: null,
    arrivalPending: false,
    ...over,
  }
}

/** 把补丁作用到状态上（模拟 store 的 set(patch)） */
function apply(s: ViewMachineState, patch: ViewMachinePatch | null): ViewMachineState {
  if (!patch) return s
  return { ...s, ...(patch as Partial<ViewMachineState>) }
}

describe('viewMachine · setView', () => {
  it('切到 game：拿回第一人称，gameState 落回 FPS_ACTIVE', () => {
    const p = setViewPatch(makeState({ gameState: 'PAUSED' }), 'game')
    expect(p.playerMode).toBe(true)
    expect(p.gameState).toBe('FPS_ACTIVE')
  })

  it('切到 station：playerMode=true 且 gameState=FPS_ACTIVE', () => {
    const p = setViewPatch(makeState({ gameState: 'CINEMATIC' }), 'station')
    expect(p.playerMode).toBe(true)
    expect(p.gameState).toBe('FPS_ACTIVE')
  })

  it.each<View>(['port', 'polar'])('切到 %s：playerMode=false，gameState=FPS_ACTIVE', (v) => {
    const p = setViewPatch(makeState({ gameState: 'MACRO' }), v)
    expect(p.playerMode).toBe(false)
    expect(p.gameState).toBe('FPS_ACTIVE')
  })

  it.each<View>(['showroom', 'nasa', 'gallery'])('观察视图 %s：不重置 gameState，playerMode=false', (v) => {
    const p = setViewPatch(makeState({ gameState: 'MACRO' }), v)
    expect(p.playerMode).toBe(false)
    expect('gameState' in p).toBe(false)
  })

  it('切视图会清掉提示 / 未完成登舰序列', () => {
    const p = setViewPatch(
      makeState({ playerPrompt: '按 E 进入', rocketRoute: 'luna-station', arrivalPending: true }),
      'game',
    )
    expect(p.playerPrompt).toBeNull()
    expect(p.rocketRoute).toBeNull()
    expect(p.arrivalPending).toBe(false)
  })
})

describe('viewMachine · enterWalk', () => {
  it('月面 ORBIT → TRANSITION(WALK) 并关闭轨道控制', () => {
    const p = enterWalkPatch(makeState())
    expect(p).toMatchObject({
      cameraMode: 'TRANSITION',
      cameraTransitionTo: 'WALK',
      orbitControlsEnabled: false,
      pointerLockDegraded: false,
    })
  })

  it('进入行走时清空建造会话（buildDefId / buildGhost / selectedUid）', () => {
    const p = enterWalkPatch(makeState({ buildDefId: 'solar', buildGhost: { gx: 1 }, selectedUid: 'f1' }))
    expect(p?.buildDefId).toBeNull()
    expect(p?.buildGhost).toBeNull()
    expect(p?.selectedUid).toBeNull()
  })

  it('FPS_BUILD 下进入行走会退回 FPS_ACTIVE', () => {
    const p = enterWalkPatch(makeState({ gameState: 'FPS_BUILD' }))
    expect(p?.gameState).toBe('FPS_ACTIVE')
  })

  it('非建造态保持原 gameState', () => {
    const p = enterWalkPatch(makeState({ gameState: 'PAUSED' }))
    expect('gameState' in (p ?? {})).toBe(false)
  })

  it.each(['WALK', 'TRANSITION'] as const)('cameraMode=%s 时拒绝进入行走', (mode) => {
    expect(enterWalkPatch(makeState({ cameraMode: mode }))).toBeNull()
  })

  it('地球（非港区）拒绝进入行走——地球只有轨道视角', () => {
    expect(enterWalkPatch(makeState({ planet: 'earth', view: 'game' }))).toBeNull()
    expect(canEnterWalk(makeState({ planet: 'earth', view: 'game' }))).toBe(false)
  })

  it('地球港区（view=port）是独立 1:1 场景，允许进入行走', () => {
    expect(enterWalkPatch(makeState({ planet: 'earth', view: 'port' }))).not.toBeNull()
    expect(canEnterWalk(makeState({ planet: 'earth', view: 'port' }))).toBe(true)
  })

  it('建模展示馆（view=gallery）是纯观察视图，拒绝进入行走（含月面 planet=luna）', () => {
    expect(enterWalkPatch(makeState({ planet: 'luna', view: 'gallery' }))).toBeNull()
    expect(canEnterWalk(makeState({ planet: 'luna', view: 'gallery' }))).toBe(false)
  })
})

describe('viewMachine · exitWalk', () => {
  it('WALK → TRANSITION(ORBIT) 且关闭轨道控制直到过渡结束', () => {
    const p = exitWalkPatch(makeState({ cameraMode: 'WALK' }))
    expect(p).toEqual({
      cameraMode: 'TRANSITION',
      cameraTransitionTo: 'ORBIT',
      orbitControlsEnabled: false,
    })
  })

  it.each(['ORBIT', 'TRANSITION'] as const)('cameraMode=%s 时退出行走是空操作', (mode) => {
    expect(exitWalkPatch(makeState({ cameraMode: mode }))).toBeNull()
  })
})

describe('viewMachine · 过场期拒绝 enterWalk / exitWalk（§BO）', () => {
  const SEQ: GameFlowState[] = [
    'ROCKET_BOARDING',
    'ROCKET_FLIGHT',
    'ROCKET_COCKPIT',
    'EVA_WALK',
    'ROCKET_APPROACH',
    'ROCKET_DOCKING',
    'SCENE_TRANSITION',
  ]

  it.each(SEQ)('%s：ORBIT 下 enterWalk 被拒绝（镜头归导演）', (gs) => {
    expect(enterWalkPatch(makeState({ gameState: gs, cameraMode: 'ORBIT' }))).toBeNull()
  })

  it.each(SEQ)('%s：WALK 下 exitWalk 被拒绝（不摘 walk-mode / 不打进 TRANSITION→ORBIT）', (gs) => {
    expect(exitWalkPatch(makeState({ gameState: gs, cameraMode: 'WALK' }))).toBeNull()
  })

  it('过场外的 WALK 仍可正常退出（到站后 / 月面行走不受影响）', () => {
    expect(exitWalkPatch(makeState({ cameraMode: 'WALK', gameState: 'FPS_ACTIVE' }))).toEqual({
      cameraMode: 'TRANSITION',
      cameraTransitionTo: 'ORBIT',
      orbitControlsEnabled: false,
    })
  })

  it('过场外的 ORBIT 仍可正常进入行走（V 键 / 进入行走按钮不受影响）', () => {
    expect(enterWalkPatch(makeState({ cameraMode: 'ORBIT', gameState: 'FPS_ACTIVE' }))).not.toBeNull()
    expect(enterWalkPatch(makeState({ cameraMode: 'ORBIT', gameState: 'PAUSED' }))).not.toBeNull()
  })

  it('transitionView 派发同样受守卫约束（exitWalk / enterWalk 返回 null）', () => {
    const s = makeState({ cameraMode: 'WALK', gameState: 'ROCKET_COCKPIT' })
    expect(transitionView(s, { type: 'exitWalk' })).toBeNull()
    expect(
      transitionView(makeState({ cameraMode: 'ORBIT', gameState: 'ROCKET_FLIGHT' }), { type: 'enterWalk' }),
    ).toBeNull()
  })
})

describe('viewMachine · leavePortToEarthOrbit', () => {
  it('直接收回地球轨道的一致态（不依赖 600ms 过渡）', () => {
    const p = leavePortPatch()
    expect(p).toMatchObject({
      view: 'game',
      planet: 'earth',
      playerMode: true,
      gameState: 'FPS_ACTIVE',
      cameraMode: 'ORBIT',
      cameraTransitionTo: null,
      orbitControlsEnabled: true,
      preWalkPose: null,
      pointerLockDegraded: false,
      playerPrompt: null,
      buildDefId: null,
      selectedUid: null,
      rocketRoute: null,
      arrivalPending: false,
    })
  })
})

describe('viewMachine · 座舱进出', () => {
  it('enterSeat 记录当前模式（不改其他字段）', () => {
    const p = enterSeatPatch(makeState({ cameraMode: 'WALK' }))
    expect(p).toEqual({ preSeatMode: 'WALK' })
  })

  it('已在座舱时 enterSeat 是空操作', () => {
    expect(enterSeatPatch(makeState({ preSeatMode: 'ORBIT' }))).toBeNull()
  })

  it('exitSeat 恢复到进舱前的 WALK 模式，轨道控制保持关闭', () => {
    const p = exitSeatPatch(makeState({ preSeatMode: 'WALK', cameraMode: 'ORBIT' }))
    expect(p).toEqual({
      preSeatMode: null,
      cameraMode: 'WALK',
      cameraTransitionTo: null,
      orbitControlsEnabled: false,
    })
  })

  it('exitSeat 的 preSeatMode 是 TRANSITION 时兜底回 ORBIT 并启用轨道控制', () => {
    const p = exitSeatPatch(makeState({ preSeatMode: 'TRANSITION' }))
    expect(p?.cameraMode).toBe('ORBIT')
    expect(p?.orbitControlsEnabled).toBe(true)
  })

  it('未进舱时 exitSeat 是空操作', () => {
    expect(exitSeatPatch(makeState())).toBeNull()
  })
})

describe('viewMachine · finishCameraTransition', () => {
  it('TRANSITION→WALK 落位 WALK', () => {
    const p = finishCameraTransitionPatch(
      makeState({ cameraMode: 'TRANSITION', cameraTransitionTo: 'WALK', orbitControlsEnabled: false }),
    )
    expect(p).toEqual({ cameraMode: 'WALK', cameraTransitionTo: null })
  })

  it('TRANSITION→ORBIT 落位 ORBIT 并重新启用轨道控制', () => {
    const p = finishCameraTransitionPatch(
      makeState({ cameraMode: 'TRANSITION', cameraTransitionTo: 'ORBIT', orbitControlsEnabled: false }),
    )
    expect(p).toEqual({ cameraMode: 'ORBIT', cameraTransitionTo: null, orbitControlsEnabled: true })
  })

  it.each(['ORBIT', 'WALK'] as const)('非 TRANSITION（%s）时是空操作', (mode) => {
    expect(finishCameraTransitionPatch(makeState({ cameraMode: mode }))).toBeNull()
  })
})

describe('viewMachine · 全流程与派发', () => {
  it('ORBIT → enterWalk → finish → exitWalk → finish 回到 ORBIT 且恢复轨道控制', () => {
    let s = makeState()
    s = apply(s, transitionView(s, { type: 'enterWalk' }))
    expect(s.cameraMode).toBe('TRANSITION')
    s = apply(s, transitionView(s, { type: 'finishCameraTransition' }))
    expect(s.cameraMode).toBe('WALK')
    s = apply(s, transitionView(s, { type: 'exitWalk' }))
    expect(s.cameraMode).toBe('TRANSITION')
    expect(s.cameraTransitionTo).toBe('ORBIT')
    s = apply(s, transitionView(s, { type: 'finishCameraTransition' }))
    expect(s.cameraMode).toBe('ORBIT')
    expect(s.orbitControlsEnabled).toBe(true)
  })

  it('transitionView 能派发全部 7 种事件', () => {
    expect(VIEW_EVENT_TYPES).toHaveLength(7)
    const s = makeState()
    expect(transitionView(s, { type: 'setView', view: 'station' })!.view).toBe('station')
    expect(transitionView(s, { type: 'leavePortToEarthOrbit' })!.cameraMode).toBe('ORBIT')
    expect(transitionView(s, { type: 'enterWalk' })!.cameraMode).toBe('TRANSITION')
    expect(transitionView(makeState({ cameraMode: 'WALK' }), { type: 'exitWalk' })!.cameraTransitionTo).toBe('ORBIT')
    expect(transitionView(s, { type: 'enterSeat' })!.preSeatMode).toBe('ORBIT')
    expect(
      transitionView(makeState({ preSeatMode: 'WALK' }), { type: 'exitSeat' })!.cameraMode,
    ).toBe('WALK')
    expect(
      transitionView(makeState({ cameraMode: 'TRANSITION', cameraTransitionTo: 'WALK' }), {
        type: 'finishCameraTransition',
      })!.cameraMode,
    ).toBe('WALK')
  })

  it('allowsCameraToggle：极地、港区与建模展示馆不提供 ORBIT↔WALK 切换', () => {
    expect(allowsCameraToggle('polar')).toBe(false)
    expect(allowsCameraToggle('port')).toBe(false)
    expect(allowsCameraToggle('gallery')).toBe(false)
    for (const v of ['game', 'station', 'showroom', 'nasa'] as const) {
      expect(allowsCameraToggle(v)).toBe(true)
    }
  })
})

describe('deriveInputOwner', () => {
  const base = {
    gameState: 'FPS_ACTIVE' as GameFlowState,
    moonFlight: false,
    elevatorRide: false,
    travel: null,
    systemOpen: false,
    offlineReport: null,
    cameraMode: 'ORBIT' as const,
  }

  it('系统菜单打开 → none', () => {
    expect(deriveInputOwner({ ...base, systemOpen: true })).toBe('none')
  })

  it('离线报告弹窗 → none', () => {
    expect(deriveInputOwner({ ...base, offlineReport: { gains: {} } })).toBe('none')
  })

  it.each(['ROCKET_COCKPIT', 'ROCKET_APPROACH'] as const)('%s → cockpit', (gs) => {
    expect(deriveInputOwner({ ...base, gameState: gs })).toBe('cockpit')
  })

  it('EVA_WALK → eva，且优先于 TRANSITION', () => {
    expect(deriveInputOwner({ ...base, gameState: 'EVA_WALK', cameraMode: 'TRANSITION' })).toBe('eva')
  })

  it.each([
    'ROCKET_BOARDING',
    'ROCKET_FLIGHT',
    'ROCKET_DOCKING',
    'SCENE_TRANSITION',
    'CINEMATIC',
  ] as const)('%s → cinematic', (gs) => {
    expect(deriveInputOwner({ ...base, gameState: gs })).toBe('cinematic')
  })

  it('cameraMode=TRANSITION → none；WALK → walk', () => {
    expect(deriveInputOwner({ ...base, cameraMode: 'TRANSITION' })).toBe('none')
    expect(deriveInputOwner({ ...base, cameraMode: 'WALK' })).toBe('walk')
  })

  it('moonFlight → ship；elevatorRide / travel → cinematic', () => {
    expect(deriveInputOwner({ ...base, moonFlight: true })).toBe('ship')
    expect(deriveInputOwner({ ...base, elevatorRide: true })).toBe('cinematic')
    expect(deriveInputOwner({ ...base, travel: 'luna-station' })).toBe('cinematic')
  })

  it('PAUSED → none；默认 → player', () => {
    expect(deriveInputOwner({ ...base, gameState: 'PAUSED' })).toBe('none')
    expect(deriveInputOwner(base)).toBe('player')
  })
})

describe('inRocketSequence（§BI 过场序列判定）', () => {
  const ALL: GameFlowState[] = [
    'FPS_ACTIVE',
    'PAUSED',
    'FPS_BUILD',
    'MACRO',
    'ROCKET_BOARDING',
    'ROCKET_FLIGHT',
    'ROCKET_COCKPIT',
    'EVA_WALK',
    'ROCKET_APPROACH',
    'ROCKET_DOCKING',
    'SCENE_TRANSITION',
    'CINEMATIC',
  ]
  const IN = new Set<GameFlowState>([
    'ROCKET_BOARDING',
    'ROCKET_FLIGHT',
    'ROCKET_COCKPIT',
    'EVA_WALK',
    'ROCKET_APPROACH',
    'ROCKET_DOCKING',
    'SCENE_TRANSITION',
  ])

  it('7 个过场状态为 true，其余 5 个为 false（穷举全部枚举值）', () => {
    const truthy = ALL.filter((gs) => inRocketSequence(gs))
    expect(new Set(truthy)).toEqual(IN)
    expect(truthy).toHaveLength(7)
    for (const gs of ALL) {
      expect(inRocketSequence(gs)).toBe(IN.has(gs))
    }
  })

  it('CINEMATIC（通用演出）不在此列：仍走各自原有逻辑', () => {
    expect(inRocketSequence('CINEMATIC')).toBe(false)
  })
})

describe('walkProbeActive（§BM 过场期暂停 WALK 交互探测）', () => {
  it('WALK + 非过场状态 → true（月面 / 站内正常探测）', () => {
    expect(walkProbeActive('WALK', 'FPS_ACTIVE')).toBe(true)
    expect(walkProbeActive('WALK', 'PAUSED')).toBe(true)
    expect(walkProbeActive('WALK', 'FPS_BUILD')).toBe(true)
    expect(walkProbeActive('WALK', 'CINEMATIC')).toBe(true)
  })

  it('WALK + 火箭过场 7 态 → false（相机不跟玩家，探测纯空转）', () => {
    const IN: GameFlowState[] = [
      'ROCKET_BOARDING',
      'ROCKET_FLIGHT',
      'ROCKET_COCKPIT',
      'EVA_WALK',
      'ROCKET_APPROACH',
      'ROCKET_DOCKING',
      'SCENE_TRANSITION',
    ]
    for (const gs of IN) expect(walkProbeActive('WALK', gs)).toBe(false)
  })

  it('非 WALK 一律 false（ORBIT / TRANSITION，与旧版 cameraMode !== WALK 口径一致）', () => {
    expect(walkProbeActive('ORBIT', 'FPS_ACTIVE')).toBe(false)
    expect(walkProbeActive('TRANSITION', 'FPS_ACTIVE')).toBe(false)
    expect(walkProbeActive('ORBIT', 'ROCKET_APPROACH')).toBe(false)
  })
})