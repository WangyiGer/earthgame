/**
 * 世界/经济切片：tick 推进、建造、维修、科技、事件等「玩法层」action。
 * 逻辑仍委托给纯函数 src/game/*（引擎、建造队列、科技、士气、抉择），各 action 保持原签名。
 */
import {
  cancelBuildTask as cancelBuildTaskPure,
  toggleBuildTaskPause as toggleBuildTaskPausePure,
} from '../../game/buildQueue'
import { choiceRadio } from '../../game/choices'
import {
  procure as procurePure,
  rushBuildTask as rushBuildTaskPure,
} from '../../game/dispatch'
import {
  demolishFacility as engineDemolish,
  placeFacility as enginePlace,
  repairFacility as engineRepair,
  scheduleRepair as engineScheduleRepair,
  tick as engineTick,
  upgradeFacility as engineUpgrade,
} from '../../game/engine'
import { canChooseMorale, moraleBranchEffect, MORALE_MAX } from '../../game/pressure'
import { applyTechUnlock, canUnlockTech } from '../../game/tech'
import { writeFxQuality, writeLabelsEnabled } from '../../persistence/prefs'
import { isCameraCinematic, type Cinematic } from '../../game/viewTypes'
import type { GameActions, GetState, SetState, StoreState } from './contracts'

type WorldActions = Pick<
  GameActions,
  | 'setPlanet'
  | 'setSpeed'
  | 'setBuildDef'
  | 'select'
  | 'advance'
  | 'place'
  | 'upgrade'
  | 'demolish'
  | 'repair'
  | 'scheduleRepair'
  | 'sweepDust'
  | 'spendResources'
  | 'procure'
  | 'rushTask'
  | 'chooseMorale'
  | 'toggleEvents'
  | 'toggleLabels'
  | 'makeChoice'
  | 'setDoorOpen'
  | 'setFxQuality'
  | 'setHoloPanelOpen'
  | 'focusCamera'
  | 'setBuildGhost'
  | 'unlockTech'
  | 'dismissOfflineReport'
  | 'cancelBuildTask'
  | 'toggleBuildTaskPause'
>

export function createWorldSlice(set: SetState, get: GetState): WorldActions {
  return {
    /**
     * §248 修复「换星后俯瞰视角整屏全黑」：
     * preWalkPose 是**上一颗星球**的相机局部姿态（相机挂在 player Group 下，
     * 月面与地球港区的局部坐标系完全不同）。换星时不清掉它，
     * CameraModeController 回到 ORBIT 会把这份异世界姿态写回相机，
     * 相机被埋进地球球体/港区几何里 → 玩家看到一整屏黑。
     * 换星必然作废跨世界的相机快照，这里连同选择态一起清。
     */
    setPlanet: (p) =>
      set({ planet: p, buildDefId: null, selectedUid: null, playerPrompt: null, preWalkPose: null }),
    setSpeed: (s) => set({ speed: s }),
    setBuildDef: (id) => set((s) => ({ buildDefId: s.buildDefId === id ? null : id })),
    select: (uid) => set({ selectedUid: uid }),

    advance: (dtDays) => {
      // §CJ-2：战役 CH.4→CH.5 跨越的同一 tick 立刻落一次存档 → save() 把这份「CH.5 起点」写成
      // 停转前检查点（不依赖 5s 自动存档恰好落在 CH.5 开头；不再逐次刷新）。
      let enteredCh5 = false
      set((s) => {
        if (!s.started) return {}
        const result = engineTick(s, dtDays)
        const patch: Partial<StoreState> = {
          ...result.state,
        }
        if (s.mode === 'campaign' && s.chapter === 4 && result.state.chapter === 5) enteredCh5 = true
        if (result.cinematics.length) {
          const items: Cinematic[] = result.cinematics.map((c) => ({
            kind: c.kind,
            chapter: c.chapter,
            startedAt: Date.now(),
          }))
          const merged = [...(s.cinematic ? [s.cinematic] : []), ...s.cinematicQueue, ...items]
          patch.cinematic = merged[0] ?? null
          patch.cinematicQueue = merged.slice(1)
          // 没有正在播放的演出时，非章节类演出立刻接管相机与输入。
          if (!s.cinematic && merged[0] && isCameraCinematic(merged[0].kind)) {
            patch.cinematicPhase = 0
            patch.cinematicReturn = s.gameState
            patch.gameState = 'CINEMATIC'
            patch.systemOpen = false
          patch.settingsOpen = false
            patch.buildDefId = null
            patch.selectedUid = null
          }
        }
        return patch
      })
      if (enteredCh5) void get().save()
    },

    place: (defId, gx, gy) => set((s) => enginePlace(s, defId, gx, gy)),
    upgrade: (uid) => set((s) => engineUpgrade(s, uid)),
    demolish: (uid) => set((s) => engineDemolish(s, uid)),
    repair: (uid) => set((s) => engineRepair(s, uid)),
    scheduleRepair: (uid) => set((s) => engineScheduleRepair(s, uid)),
    sweepDust: () =>
      set((s) =>
        (s.resources.alloy ?? 0) >= 20
          ? { dust: 0, resources: { ...s.resources, alloy: s.resources.alloy - 20 } }
          : {},
      ),
    // §302 通用一次性扣费：资源不足不改状态、返回 false；成功则扣减并返回 true
    spendResources: (cost) => {
      const r = get().resources
      const credits = cost.credits ?? 0
      const alloy = cost.alloy ?? 0
      const components = cost.components ?? 0
      if (r.credits < credits || r.alloy < alloy || r.components < components) return false
      set({
        resources: {
          ...r,
          credits: r.credits - credits,
          alloy: r.alloy - alloy,
          components: r.components - components,
        },
      })
      return true
    },
    // 下一阶段 · 后勤调度：采购（每章配额 + 仓储余量封顶）与赶工（付费推进工时）
    procure: (key, batches = 1) => {
      const { state, result } = procurePure(get(), key, batches)
      if (result.ok) set(state)
      return result
    },
    rushTask: (taskId) => {
      const { state, result } = rushBuildTaskPure(get(), taskId)
      if (result.ok) set(state)
      return result
    },
    // §180 M1-C 人事分支：加班/撤离/牺牲。原为整局一次性，改为每个昼夜周期（28 天）可再抉择
    chooseMorale: (c) =>
      set((s) => {
        if (!canChooseMorale(s)) return {}
        const e = moraleBranchEffect(c)
        return {
          moraleChoice: c,
          moraleChoiceDay: s.day,
          morale: Math.max(0, Math.min(MORALE_MAX, (s.morale ?? MORALE_MAX) + e.morale)),
          resources: {
            ...s.resources,
            crew: Math.max(0, s.resources.crew + e.crew),
            credits: s.resources.credits + e.credits,
          },
        }
      }),

    toggleEvents: () => set((s) => ({ eventsEnabled: !s.eventsEnabled })),
    toggleLabels: () => {
      const next = !get().labelsEnabled
      writeLabelsEnabled(next)
      set({ labelsEnabled: next })
    },

    // §174 两难选择：仅首次有效（永久后果），并触发电台牺牲反应
    makeChoice: (c) =>
      set((s) => {
        if (s.milestones.choice) return {}
        return {
          milestones: { ...s.milestones, choice: c },
          radio: choiceRadio(c),
        }
      }),

    setDoorOpen: (id, open) => set((s) => ({ doors: { ...s.doors, [id]: open } })),
    setFxQuality: (q) => {
      writeFxQuality(q)
      set({ fxQuality: q })
    },
    setHoloPanelOpen: (open) => set({ holoPanelOpen: open }),
    focusCamera: (target) =>
      set((s) => ({
        cameraTarget: target,
        cameraFocusRevision: s.cameraFocusRevision + 1,
      })),
    setBuildGhost: (buildGhost) => set({ buildGhost }),

    unlockTech: (id) => {
      const result = canUnlockTech(get(), id)
      if (result.ok) set((s) => applyTechUnlock(s, id))
      return result
    },

    dismissOfflineReport: () => set({ offlineReport: null, speed: 1 }),

    cancelBuildTask: (taskId) => {
      const { state, result } = cancelBuildTaskPure(get(), taskId)
      if (result.ok) set(state)
      return result
    },

    toggleBuildTaskPause: (taskId) => {
      const { state, result } = toggleBuildTaskPausePure(get(), taskId)
      if (result.ok) set(state)
      return result
    },
  }
}