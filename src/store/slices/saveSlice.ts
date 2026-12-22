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
        stress, dust, morale, moraleChoice, moraleChoiceDay, dispatch,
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
          stress, dust, morale, moraleChoice, moraleChoiceDay, dispatch,
        },
        { savedAt, mode },
      )
      // §286 / §CJ：停转前检查点——一次战役只锚一次（CH.4→5 跨越瞬间由 advance 触发本函数写入；
      // 读档回到 CH.5 中段且尚无检查点时，由下一次自动存档补锚）。
      // 旧口径每次自动存档都刷新，最后一份检查点=停转前 ≤5s 的状态（步骤已记账 / 推力正在爬坡），
      // 「回到停转前」后 1 tick 内再次停转→坏结局，死循环（§CJ-1 实测）。锚在 CH.5 起点才真正
      // 「还能补方舟」：整章时间重新给到玩家，且已锚定的检查点不再被后续存档覆盖。
      if (
        envelope &&
        mode === 'campaign' &&
        chapter === 5 &&
        !milestones.stoppedRotation &&
        !milestones.badEnding &&
        !saveRepo.hasPrestop()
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
      // §CJ：读到 CH.5 之前的进度 = 玩家回到了更早的时间线，上一条时间线的停转前检查点已作废
      // （保留会让 hasPrestop 拦住新检查点、或「回到停转前」跳到旧时间线）；CH.5/6 与坏结局档保留。
      if (base.chapter < 5) saveRepo.clearPrestop()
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