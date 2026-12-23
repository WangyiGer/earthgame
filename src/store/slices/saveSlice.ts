/**
 * 存档生命周期切片：save / reset / startNewGame / continueGame / retryPreStop / backToTitle
 * 读写全部走持久化层 saveRepo（v3 信封 + 旧档迁移），不再直接碰 localStorage。
 */
import { LOG_LIMIT } from '../../game/constants'
import { saveRepo, type SavePayload } from '../../persistence'
import { buildState, clearPendingOfflineReport, freshInitial, loadInitial } from '../initial'
import type { GameActions, GetState, SetState } from './contracts'
import { sessionResetPatch } from './sessionReset'

type SaveActions = Pick<
  GameActions,
  'save' | 'reset' | 'startNewGame' | 'continueGame' | 'loadSlot' | 'retryPreStop' | 'backToTitle'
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

  // ifChanged 自动存档去重缓存：key=生效槽位，value=上次成功写入的 payload 序列化 JSON（不含 savedAt）。
  const lastWrittenPayload = new Map<number, string>()
  // 阶段 CU：读档进行计数（loadSlot/continueGame/retryPreStop 期间禁止一切 save 写入，防 5s 自动存档用旧内存回冲正在读取/恢复的槽位）
  let activeLoadCount = 0
  // 阶段 CV：读档代际令牌——任何新开局/读档/重置/返回标题都会递增；
  // 异步读档返回时若代际已变，说明已有更新的意图接管，迟到结果直接作废，绝不覆盖新局或拉回已离开的对局。
  let loadGeneration = 0

  return {
    save: (slot?: number, opts?: { ifChanged?: boolean }): Promise<boolean> => {
      if (typeof window === 'undefined') return Promise.resolve(false)
      const ifChanged = opts?.ifChanged === true
      return enqueueWrite(async () => {
        const s = get()
        if (!s.started || activeLoadCount > 0) return false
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
        const payload: SavePayload = {
          facilities, resources, capacities, day, phases, uidSeq, speed, planet, chapter, thrust, escort,
          eventsEnabled, log: log.slice(0, LOG_LIMIT), stats, mode, missions, milestones, activeEvents,
          eventWarnings, nextEventDay, shipments, shipBuffer, earthSpin,
          techTree, rocketCargo, arrivalSettled, buildQueue, buildSeq, starSystem,
          stress, dust, morale, moraleChoice, moraleChoiceDay, dispatch,
        }
        const serialized = JSON.stringify(payload)
        if (ifChanged && lastWrittenPayload.get(effectiveSlot) === serialized) {
          return true
        }
        // 注意：saveRepo.write 之前不得插入任何 await，保证 Web localStorage.setItem 在 save() 调用栈内同步落盘。
        const envelope = await saveRepo.write(effectiveSlot, payload, { savedAt: Date.now(), mode })
        if (!envelope) return false
        lastWrittenPayload.set(effectiveSlot, serialized)
        // §286 / §CJ：停转前检查点——每条槽位时间线只锚一次（CH.4→5 跨越瞬间由 advance 触发本函数写入；
        // 读档回到 CH.5 中段且本槽尚无检查点时，由下一次自动存档补锚）。
        if (
          mode === 'campaign' &&
          chapter === 5 &&
          !milestones.stoppedRotation &&
          !milestones.badEnding &&
          !(await saveRepo.hasPrestop(effectiveSlot))
        ) {
          await saveRepo.writePrestop(effectiveSlot, envelope)
        }
        return true
      }).catch(() => false)
    },

    reset: (slot?: number) => {
      loadGeneration += 1
      lastWrittenPayload.delete(slot ?? 0)
      void saveRepo.remove(slot ?? 0)
      const fresh = freshInitial()
      set({
        ...fresh,
        ...sessionResetPatch(),
        view: 'game',
        playerMode: false,
        offlineReport: null,
      })
    },

    startNewGame: (mode, slot) => {
      loadGeneration += 1
      const fresh = buildState(mode, true)
      const activeSlot = slot ?? 0
      lastWrittenPayload.delete(activeSlot)
      void saveRepo.clearPrestop(activeSlot)
      set({
        ...fresh,
        ...sessionResetPatch(),
        activeSlot,
        speed: 1,
        view: 'game',
        playerMode: true,
        fxQuality: get().fxQuality,
        cameraFocusRevision: 0,
        // 开局直接落地第一人称；章节目标由 CenterHud 常驻显示，不用全屏过场挡住操作。
        offlineReport: null,
      })
    },

    continueGame: async (slot?: number) => {
      if (get().started) return
      const gen = (loadGeneration += 1)
      const target = slot ?? 0
      activeLoadCount += 1
      try {
        // 写队列屏障：让已在排队的写入先落盘，后续写入在 activeLoadCount>0 期间一律被拒
        await enqueueWrite(async () => undefined)
        const base = await loadInitial(target)
        // 读档期间玩家已开局 / 已返回标题 / 已发起更新的读档：本次迟到结果直接作废
        if (gen !== loadGeneration || get().started) return
        // §CJ：读到 CH.5 之前的进度 = 玩家回到了更早的时间线，本槽上一条时间线的停转前检查点已作废（不动其他槽）
        if (base.chapter < 5) await saveRepo.clearPrestop(target)
        if (gen !== loadGeneration || get().started) return
        lastWrittenPayload.delete(target)
        const hasOfflineReport = !!base.offlineReport
        set({
          ...base,
          ...sessionResetPatch(),
          activeSlot: target,
          started: true,
          speed: hasOfflineReport ? 0 : 1,
          view: 'game',
          playerMode: true,
          // 离线报告由 OfflineReportOverlay 独立渲染与让位输入（base.offlineReport 由上面展开保留，不被重置）
        })
      } finally {
        activeLoadCount = Math.max(0, activeLoadCount - 1)
      }
    },

    loadSlot: async (slot: number): Promise<boolean> => {
      if (typeof window === 'undefined') return false
      if (!Number.isInteger(slot) || slot < 0 || slot > 3) return false
      const gen = (loadGeneration += 1)
      activeLoadCount += 1
      try {
        // 1) 先探明目标槽确有有效存档：loadInitial 对空槽会回退 fresh 新档，绝不能因此误把空槽载入成新局覆盖当前进度
        const probe = await saveRepo.read(slot)
        if (gen !== loadGeneration) return false
        if (!probe || !probe.payload) return false
        // 2) 写队列屏障：排在后面的写入会被 activeLoadCount>0 拦截，排在前面的慢写入先全部落盘完毕再读
        await enqueueWrite(async () => undefined)
        const base = await loadInitial(slot)
        if (gen !== loadGeneration) return false
        if (!Array.isArray(base.facilities)) return false
        // §CJ 与 continueGame 对齐：读到 CH.5 之前的进度视为回到更早时间线，仅作废本槽停转检查点
        if (base.chapter < 5) await saveRepo.clearPrestop(slot)
        if (gen !== loadGeneration) return false
        lastWrittenPayload.delete(slot)
        const hasOfflineReport = !!base.offlineReport
        set({
          ...base,
          ...sessionResetPatch(),
          started: true,
          activeSlot: slot,
          speed: hasOfflineReport ? 0 : 1,
          view: 'game',
          playerMode: true,
          fxQuality: get().fxQuality,
        })
        return true
      } catch {
        return false
      } finally {
        activeLoadCount = Math.max(0, activeLoadCount - 1)
      }
    },

    retryPreStop: async () => {
      if (typeof window === 'undefined') return false
      // 阶段 CV：终局屏期间 started 仍为 true，必须纳入写锁与队列屏障，
      // 防止 restorePrestop 写回检查点后、loadInitial 读回前被 5s 自动存档用坏结局内存回冲。
      const gen = (loadGeneration += 1)
      activeLoadCount += 1
      try {
        const currentSlot = get().activeSlot ?? 0
        // 先等已在排队的慢写入落盘，之后的新写入均被 activeLoadCount>0 拦截
        await enqueueWrite(async () => undefined)
        if (gen !== loadGeneration) return false
        // 优先恢复当前槽检查点；本槽无检查点且非槽 0 时回退 legacy / 槽 0 全局检查点（兼容旧档与坏结局回滚脚本）
        let restored = await saveRepo.restorePrestop(currentSlot)
        if (gen !== loadGeneration) return false
        if (!restored && currentSlot !== 0) {
          restored = await saveRepo.restorePrestop()
        }
        if (gen !== loadGeneration) return false
        if (!restored) return false
        const slot = restored.slot
        lastWrittenPayload.delete(slot)
        // 检查点已写回当前槽位：走既有 loadInitial 迁移/离线结算，避免复制一套反序列化逻辑。
        const base = await loadInitial(slot)
        if (gen !== loadGeneration) return false
        if (!base.facilities.length) return false
        clearPendingOfflineReport()
        set({
          ...base,
          ...sessionResetPatch(),
          started: true,
          activeSlot: slot,
          speed: 1,
          view: 'game',
          playerMode: true,
          offlineReport: null,
        })
        return true
      } catch {
        return false
      } finally {
        activeLoadCount = Math.max(0, activeLoadCount - 1)
      }
    },

    backToTitle: () => {
      loadGeneration += 1
      set({
        ...sessionResetPatch(),
        started: false,
        activeSlot: 0,
        speed: 0,
        view: 'game',
        playerMode: false,
        offlineReport: null,
      })
    },
  }
}