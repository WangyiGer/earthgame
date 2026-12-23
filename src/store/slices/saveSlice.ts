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
  // 串行化写档链：异步文件存储下避免慢写入乱序覆盖新档；空闲时立即执行 job（Web localStorage 仍在 save() 调用栈内落盘）。
  let writeTail: Promise<void> | null = null
  const enqueueWrite = <T>(job: () => Promise<T>): Promise<T> => {
    const run = writeTail ? writeTail.then(job, job) : job()
    const tracked = run.then(
      () => undefined,
      () => undefined,
    )
    writeTail = tracked
    void tracked.then(() => {
      if (writeTail === tracked) writeTail = null
    })
    return run
  }

  return {
    save: (slot?: number) => {
      if (typeof window === 'undefined') return Promise.resolve()
      return enqueueWrite(async () => {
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
        const envelope = await saveRepo.write(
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
        if (
          envelope &&
          mode === 'campaign' &&
          chapter === 5 &&
          !milestones.stoppedRotation &&
          !milestones.badEnding &&
          !(await saveRepo.hasPrestop())
        ) {
          await saveRepo.writePrestop(effectiveSlot, envelope)
        }
      })
    },

    reset: (slot?: number) => {
      void saveRepo.remove(slot ?? 0)
      const fresh = freshInitial()
      set({
        ...fresh,
        view: 'game',
        cinematic: null,
        cinematicQueue: [],
        systemOpen: false,
        settingsOpen: false,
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
      void saveRepo.clearPrestop()
      set({
        ...fresh,
        activeSlot,
        speed: 1,
        view: 'game',
        playerMode: true,
        playerPrompt: null,
        systemOpen: false,
        settingsOpen: false,
        gameState: 'FPS_ACTIVE',
        buildGhost: null,
        rocketRoute: null,
        arrivalPending: false,
        cameraTarget: [0, 0, 0],
        fxQuality: get().fxQuality,
        cameraFocusRevision: 0,
        // 开局直接落地第一人称；章节目标由 CenterHud 常驻显示，不用全屏过场挡住操作。
        cinematic: null,
        cinematicQueue: [],
        offlineReport: null,
      })
    },

    continueGame: async (slot?: number) => {
      if (get().started) return
      const base = await loadInitial(slot)
      // 读档期间玩家已开局则不覆盖新局
      if (get().started) return
      // §CJ：读到 CH.5 之前的进度 = 玩家回到了更早的时间线，上一条时间线的停转前检查点已作废
      if (base.chapter < 5) await saveRepo.clearPrestop()
      const hasOfflineReport = !!base.offlineReport
      set({
        ...base,
        activeSlot: slot ?? 0,
        started: true,
        speed: hasOfflineReport ? 0 : 1,
        view: 'game',
        playerMode: true,
        gameState: 'FPS_ACTIVE',
        // 离线报告由 OfflineReportOverlay 独立渲染与让位输入，不再误开 systemOpen（否则背后会叠开科技树/系统面板）
        systemOpen: false,
        settingsOpen: false,
        cinematic: null,
        cinematicQueue: [],
        rocketRoute: null,
        arrivalPending: false,
      })
    },

    retryPreStop: async () => {
      if (typeof window === 'undefined') return false
      try {
        const restored = await saveRepo.restorePrestop()
        if (!restored) return false
        const slot = restored.slot
        // 检查点已写回当前槽位：走既有 loadInitial 迁移/离线结算，避免复制一套反序列化逻辑。
        const base = await loadInitial(slot)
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
          settingsOpen: false,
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
        settingsOpen: false,
        view: 'game',
        playerMode: false,
        gameState: 'FPS_ACTIVE',
        rocketRoute: null,
        arrivalPending: false,
      }),
  }
}