/**
 * 存档生命周期切片：save / reset / startNewGame / continueGame / retryPreStop / backToTitle
 * 读写全部走持久化层 saveRepo（v3 信封 + 旧档迁移），不再直接碰 localStorage。
 */
import { LOG_LIMIT } from '../../game/constants'
import type { GameState } from '../../game/types'
import { decodeSave, saveRepo, type SavePayload } from '../../persistence'
import { buildState, clearPendingOfflineReport, freshInitial, loadInitialChecked } from '../initial'
import type { GameActions, GetState, SetState } from './contracts'
import { sessionResetPatch } from './sessionReset'

type SaveActions = Pick<
  GameActions,
  'save' | 'reset' | 'startNewGame' | 'continueGame' | 'loadSlot' | 'retryPreStop' | 'backToTitle'
>

/** 阶段 CY：save 与 retryPreStop 成功落盘共用的白名单字段提取，保证两处主档载荷逐字段一致 */
function extractSavePayload(s: GameState): SavePayload {
  const {
    facilities, resources, capacities, day, phases, uidSeq, speed, planet, chapter, thrust, escort,
    eventsEnabled, log, stats, mode, missions, milestones, activeEvents, eventWarnings,
    nextEventDay, shipments, shipBuffer, earthSpin,
    techTree, rocketCargo, arrivalSettled, buildQueue, buildSeq, starSystem,
    stress, dust, morale, moraleChoice, moraleChoiceDay, dispatch, lastImpactCycle,
  } = s
  return {
    facilities, resources, capacities, day, phases, uidSeq, speed, planet, chapter, thrust, escort,
    eventsEnabled, log: log.slice(0, LOG_LIMIT), stats, mode, missions, milestones, activeEvents,
    eventWarnings, nextEventDay, shipments, shipBuffer, earthSpin,
    techTree, rocketCargo, arrivalSettled, buildQueue, buildSeq, starSystem,
    stress, dust, morale, moraleChoice, moraleChoiceDay, dispatch, lastImpactCycle,
  }
}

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
        const payload = extractSavePayload(s)
        // T1-06：未显式指定槽位时跟随当前会话 activeSlot，使 5s 自动存档写入所选槽。
        // activeSlot=0 保持旧语义（写默认键 earthgame-save-v2），e2e-save 全量兼容。
        const effectiveSlot = slot ?? get().activeSlot ?? 0
        const serialized = JSON.stringify(payload)
        if (ifChanged && lastWrittenPayload.get(effectiveSlot) === serialized) {
          return true
        }
        // 注意：saveRepo.write 之前不得插入任何 await，保证 Web localStorage.setItem 在 save() 调用栈内同步落盘。
        const envelope = await saveRepo.write(effectiveSlot, payload, { savedAt: Date.now(), mode: payload.mode })
        if (!envelope) return false
        lastWrittenPayload.set(effectiveSlot, serialized)
        // §286 / §CJ：停转前检查点——每条槽位时间线只锚一次（CH.4→5 跨越瞬间由 advance 触发本函数写入；
        // 读档回到 CH.5 中段且本槽尚无检查点时，由下一次自动存档补锚）。
        if (
          payload.mode === 'campaign' &&
          payload.chapter === 5 &&
          !payload.milestones?.stoppedRotation &&
          !payload.milestones?.badEnding &&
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
      // 阶段 CY：删除同样纳入串行写队列，排在已进入慢写的旧 save 之后执行，杜绝「先删后被迟到慢写复活」
      void enqueueWrite(() => saveRepo.remove(slot ?? 0))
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
      // 阶段 CW/CY：开新局会清空本槽停转检查点并最终覆盖主档——所有入口先做 .prev 安全备份兜底。
      // 阶段 CY：纳入同一串行写队列，保证 .prev 备份一定在紧随的新局自动/手动 save 写主档之前完成读取原档，
      // 消除慢文件 IO 下「先写新档、后备份到新档导致原档撤销点丢失」的 TOCTOU（同步 set 开局契约不变）。
      void enqueueWrite(async () => {
        await saveRepo.backupBeforeOverwrite(activeSlot)
        await saveRepo.clearPrestop(activeSlot)
      })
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
      if (get().started) return false
      const gen = (loadGeneration += 1)
      const target = slot ?? 0
      activeLoadCount += 1
      try {
        // 写队列屏障：让已在排队的写入先落盘，后续写入在 activeLoadCount>0 期间一律被拒
        await enqueueWrite(async () => undefined)
        // 阶段 CX：严格区分「真读到有效档」与「loadInitial 回退 fresh 新档」——
        // 空槽/损坏档/读取失败绝不 started=true 开新局、绝不 clearPrestop 删检查点，5s 后自然也不会覆盖原档。
        const { state: base, loaded } = await loadInitialChecked(target)
        if (!loaded) return false
        // 读档期间玩家已开局 / 已返回标题 / 已发起更新的读档：本次迟到结果直接作废
        if (gen !== loadGeneration || get().started) return false
        // §CJ：读到 CH.5 之前的进度 = 玩家回到了更早的时间线，本槽上一条时间线的停转前检查点已作废（不动其他槽）
        if (base.chapter < 5) await saveRepo.clearPrestop(target)
        if (gen !== loadGeneration || get().started) return false
        lastWrittenPayload.delete(target)
        const hasOfflineReport = !!base.offlineReport
        // 阶段 CW：坏结局主档载入即同步锁 speed=0，不依赖 BadEndScene 挂载后的 useEffect 补设（消除中间窗口时钟推进）
        set({
          ...base,
          ...sessionResetPatch(),
          activeSlot: target,
          started: true,
          speed: hasOfflineReport || base.milestones?.badEnding ? 0 : 1,
          view: 'game',
          playerMode: true,
          // 离线报告由 OfflineReportOverlay 独立渲染与让位输入（base.offlineReport 由上面展开保留，不被重置）
        })
        return true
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
        // 1) 写队列屏障（先于读盘）：排在后面的写入被 activeLoadCount>0 拦截，排在前面的慢写入全部落盘后再读
        await enqueueWrite(async () => undefined)
        if (gen !== loadGeneration) return false
        // 2) 单次读取目标槽信封并直接复用（消除旧逻辑 probe 一次、loadInitial 再读一次的 TOCTOU 竞态与 IO 浪费）
        const decoded = await saveRepo.read(slot)
        if (gen !== loadGeneration) return false
        if (!decoded || !decoded.payload) return false
        const { state: base, loaded } = await loadInitialChecked(slot, { decoded })
        if (gen !== loadGeneration) return false
        if (!loaded || !Array.isArray(base.facilities)) return false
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
          speed: hasOfflineReport || base.milestones?.badEnding ? 0 : 1,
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

    retryPreStop: async (targetSlotArg?: number) => {
      if (typeof window === 'undefined') return false
      if (
        targetSlotArg !== undefined &&
        (!Number.isInteger(targetSlotArg) || targetSlotArg < 0 || targetSlotArg > 3)
      ) {
        return false
      }
      // 阶段 CV：终局屏期间 started 仍为 true（标题屏自救调用时 started 为 false），统一纳入写锁与队列屏障，
      // 防止 restorePrestop 写回检查点后、loadInitial 读回前被 5s 自动存档用坏结局内存回冲。
      const gen = (loadGeneration += 1)
      activeLoadCount += 1
      try {
        const currentSlot = targetSlotArg ?? get().activeSlot ?? 0
        // 先等已在排队的慢写入落盘，之后的新写入均被 activeLoadCount>0 拦截
        await enqueueWrite(async () => undefined)
        if (gen !== loadGeneration) return false
        // 优先恢复目标槽检查点；不传参（游戏内终局屏）且本槽无检查点、非槽 0 时回退 legacy / 槽 0 全局检查点（保留既有契约）。
        // 阶段 CW：显式传入 targetSlotArg（标题屏自救栏）时严格只恢复该指定槽，不跨槽回退污染另一局时间线。
        // 阶段 CY：此处以 writeBack:false 只读检查点、不写主档；必须等内存恢复成功且代际未失效后才统一落盘。
        let restored = await saveRepo.restorePrestop(currentSlot, { writeBack: false })
        if (gen !== loadGeneration) return false
        if (!restored && currentSlot !== 0 && targetSlotArg === undefined) {
          restored = await saveRepo.restorePrestop(undefined, { writeBack: false })
        }
        if (gen !== loadGeneration) return false
        if (!restored) return false
        const slot = restored.slot
        // 复用已校验的 prestop 原始字符串解码，避免二次读盘 TOCTOU；skipOffline=true 精确回到快照天数与资源。
        const decodedPrestop = decodeSave(restored.raw, slot)
        if (!decodedPrestop) return false
        const { state: base, loaded } = await loadInitialChecked(slot, { skipOffline: true, decoded: decodedPrestop })
        if (gen !== loadGeneration) return false
        if (!loaded || !base.facilities.length) return false
        // 阶段 CY：全部成功条件满足后才写回正式主档，且信封 savedAt 刷新为当前时间（不沿用 prestop 数小时前的旧 savedAt），
        // 防止玩家恢复后未等 5s 自动存档就回标题再进，导致 prestop 快照被离线结算二次暗推数百游戏天。
        // 写锁 activeLoadCount>0 仍持有，外部自动存档不会插队；恢复途中失败或代际取消全程零主档写入。
        await saveRepo.write(slot, extractSavePayload({ ...base, started: true, speed: 1, offlineReport: null }), {
          savedAt: Date.now(),
          mode: base.mode,
        })
        lastWrittenPayload.delete(slot)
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