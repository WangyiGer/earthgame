/**
 * 存档生命周期切片：save / reset / startNewGame / continueGame / retryPreStop / backToTitle
 * 读写全部走持久化层 saveRepo（v3 信封 + 旧档迁移），不再直接碰 localStorage。
 */
import { LOG_LIMIT } from '../../game/constants'
import { saveRepo } from '../../persistence'
import { buildState, clearPendingOfflineReport, freshInitial, loadInitial } from '../initial'
import type { GameActions, GetState, SetState } from './contracts'

type SaveActions = Pick<
  GameActions,
  'save' | 'reset' | 'startNewGame' | 'continueGame' | 'retryPreStop' | 'backToTitle'
>

export function createSaveSlice(set: SetState, get: GetState): SaveActions {
  return {
    save: (slot?: number) => {
      if (typeof window === 'undefined') return
      const s = get()
      if (!s.started) return
      const {
        facilities, resources, capacities, day, phases, uidSeq, speed, planet, chapter, thrust, escort,
        eventsEnabled, log, stats, mode, missions, milestones, activeEvents, eventWarnings,
        nextEventDay, shipments, shipBuffer, earthSpin,
        techTree, rocketCargo, arrivalSettled, buildQueue, buildSeq, starSystem,
        stress, dust, morale, moraleChoice,
      } = s
      // T1-06：未显式指定槽位时跟随当前会话 activeSlot，使 5s 自动存档写入所选槽。
      // activeSlot=0 保持旧语义（写默认键 earthgame-save-v2），e2e-save 全量兼容。
      const effectiveSlot = slot ?? get().activeSlot ?? 0
      const savedAt = Date.now()
      const envelope = saveRepo.write(
        effectiveSlot,
        {
          facilities, resources, capacities, day, phases, uidSeq, speed, planet, chapter, thrust, escort,
          eventsEnabled, log: log.slice(0, LOG_LIMIT), stats, mode, missions, milestones, activeEvents,
          eventWarnings, nextEventDay, shipments, shipBuffer, earthSpin,
          techTree, rocketCargo, arrivalSettled, buildQueue, buildSeq, starSystem,
          stress, dust, morale, moraleChoice,
        },
        { savedAt, mode },
      )
      // §286：CH.5 停转前持续刷新检查点。停转一旦发生就不可逆，坏结局必须能回到窗口前；
      // 条件里排除 stoppedRotation/badEnding，确保检查点永远停在「还能补方舟」的时间线。
      if (
        envelope &&
        mode === 'campaign' &&
        chapter === 5 &&
        !milestones.stoppedRotation &&
        !milestones.badEnding
      ) {
        saveRepo.writePrestop(effectiveSlot, envelope)
      }
    },

    reset: (slot?: number) => {
      saveRepo.remove(slot ?? 0)
      const fresh = freshInitial()
      set({
        ...fresh,
        view: 'game',
        cinematic: null,
        cinematicQueue: [],
        systemOpen: false,
        playerMode: false,
        gameState: 'FPS_ACTIVE',
        rocketRoute: null,
        arrivalPending: false,
        offlineReport: null,
      })
    },

    startNewGame: (mode, slot) => {
      const fresh = buildState(mode, true)
      const activeSlot = slot ?? 0
      saveRepo.clearPrestop()
      set({
        ...fresh,
        activeSlot,
        speed: 1,
        view: 'game',
        playerMode: true,
        playerPrompt: null,
        systemOpen: false,
        gameState: 'FPS_ACTIVE',
        buildGhost: null,
        rocketRoute: null,
        arrivalPending: false,
        cameraTarget: [0, 0, 0],
        fxQuality: 'high',
        cameraFocusRevision: 0,
        // 开局直接落地第一人称；章节目标由 CenterHud 常驻显示，不用全屏过场挡住操作。
        cinematic: null,
        cinematicQueue: [],
        offlineReport: null,
      })
    },

    continueGame: (slot?: number) => {
      if (get().started) return
      const base = loadInitial(slot)
      const hasOfflineReport = !!base.offlineReport
      set({
        ...base,
        activeSlot: slot ?? 0,
        started: true,
        speed: hasOfflineReport ? 0 : 1,
        view: 'game',
        playerMode: true,
        gameState: 'FPS_ACTIVE',
        // systemOpen 是 boolean，用归一化后的标志而非对象本身
        systemOpen: hasOfflineReport,
        cinematic: null,
        cinematicQueue: [],
        rocketRoute: null,
        arrivalPending: false,
      })
    },

    retryPreStop: () => {
      if (typeof window === 'undefined') return false
      try {
        const restored = saveRepo.restorePrestop()
        if (!restored) return false
        const slot = restored.slot
        // 检查点已写回当前槽位：走既有 loadInitial 迁移/离线结算，避免复制一套反序列化逻辑。
        const base = loadInitial(slot)
        if (!base.facilities.length) return false
        clearPendingOfflineReport()
        set({
          ...base,
          started: true,
          activeSlot: slot,
          speed: 1,
          view: 'game',
          playerMode: true,
          playerPrompt: null,
          systemOpen: false,
          gameState: 'FPS_ACTIVE',
          buildDefId: null,
          selectedUid: null,
          cameraTarget: [0, 0, 0],
          cinematic: null,
          cinematicQueue: [],
          cinematicPhase: 0,
          cinematicCamera: false,
          rocketRoute: null,
          arrivalPending: false,
          offlineReport: null,
        })
        return true
      } catch {
        return false
      }
    },

    backToTitle: () =>
      set({
        started: false,
        activeSlot: 0,
        speed: 0,
        cinematic: null,
        cinematicQueue: [],
        cinematicPhase: 0,
        cinematicCamera: false,
        cinematicReturn: 'FPS_ACTIVE',
        systemOpen: false,
        view: 'game',
        playerMode: false,
        gameState: 'FPS_ACTIVE',
        rocketRoute: null,
        arrivalPending: false,
      }),
  }
}