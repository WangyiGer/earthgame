/**
 * 会话切片：视图 / 相机模式 / 过场 / 地月航线 / 登舰流程等「看哪儿、演什么」的 action。
 * 相机与视图转移一律走纯函数状态机 src/game/viewMachine.ts（transitionView），
 * 这里只负责「取当前状态 → 要补丁 → set」，不再手写字段级规则。
 */
import {
  LOG_LIMIT,
  LUNA_CARGO_ALLOY_CREDITS,
  LUNA_CARGO_COMPONENTS_CREDITS,
  LUNA_CARGO_PER_TECH_POINT,
  RETURN_LAUNCH_COST,
  ROCKET_CARGO_EARTH_CAP,
  ROCKET_CARGO_HE3_CAP,
  ROCKET_LAUNCH_COST,
  STATION_HE3_CREDITS,
  STATION_HE3_PER_TECH_POINT,
} from '../../game/constants'
import { getLaunchCostMultiplier } from '../../game/tech'
import { isCameraCinematic } from '../../game/viewTypes'
import type { PlanetId } from '../../game/types'
import { transitionView } from '../../game/viewMachine'
import type { GameActions, GetState, SetState } from './contracts'

type SessionActions = Pick<
  GameActions,
  | 'setView'
  | 'setSystemOpen'
  | 'setSettingsOpen'
  | 'setGameState'
  | 'startCinematic'
  | 'endCinematic'
  | 'setCinematicPhase'
  | 'setCinematicCamera'
  | 'continueSandbox'
  | 'startElevatorRide'
  | 'endElevatorRide'
  | 'startMoonFlight'
  | 'endMoonFlight'
  | 'setPlayerMode'
  | 'setPlayerPrompt'
  | 'startTravel'
  | 'endTravel'
  | 'startRocket'
  | 'commitArrival'
  | 'releaseArrival'
  | 'enterWalk'
  | 'exitWalk'
  | 'leavePortToEarthOrbit'
  | 'enterSeat'
  | 'exitSeat'
  | 'finishCameraTransition'
  | 'setCameraPoseSnapshot'
  | 'setPointerLockDegraded'
  | 'setBootWarm'
>

export function createSessionSlice(set: SetState, get: GetState): SessionActions {
  return {
    setView: (v) => {
      const patch = transitionView(get(), { type: 'setView', view: v })
      if (patch) set(patch)
    },

    startCinematic: (kind, chapter) =>
      set((s) => {
        const takeover = isCameraCinematic(kind)
        return {
          cinematic: { kind, chapter, startedAt: Date.now() },
          cinematicQueue: [],
          cinematicPhase: 0,
          cinematicReturn: takeover
            ? s.gameState === 'CINEMATIC'
              ? s.cinematicReturn
              : s.gameState
            : s.gameState,
          gameState: takeover ? 'CINEMATIC' : s.gameState,
          cinematicCamera: false,
          systemOpen: false,
          settingsOpen: false,
          buildDefId: null,
          buildGhost: null,
          selectedUid: null,
        }
      }),

    endCinematic: () =>
      set((s) => {
        const [next, ...rest] = s.cinematicQueue
        const takeover = next ? isCameraCinematic(next.kind) : false
        return {
          cinematic: next ?? null,
          cinematicQueue: rest,
          cinematicPhase: 0,
          // 队列里还有接管类演出：保持 CINEMATIC；否则回到进入演出前的状态。
          gameState: next
            ? takeover
              ? 'CINEMATIC'
              : s.gameState
            : s.cinematicReturn,
          // cinematicCamera 由相机导演在归位动画结束后释放，这里不抢。
        }
      }),

    setCinematicPhase: (index) => {
      if (get().cinematicPhase !== index) set({ cinematicPhase: index })
    },

    setCinematicCamera: (on) => {
      if (get().cinematicCamera !== on) set({ cinematicCamera: on })
    },

    continueSandbox: () =>
      set((s) => ({
        // 启航结局后继续沙盒：地球坐标迁到比邻星系，解锁星际殖民建筑
        starSystem: s.milestones.departed ? 'proxima' : s.starSystem,
        mode: 'sandbox',
        eventsEnabled: false,
        activeEvents: [],
        eventWarnings: [],
        started: true,
        speed: 1,
        playerMode: true,
        cinematic: null,
        cinematicQueue: [],
        cinematicPhase: 0,
        cinematicCamera: false,
        cinematicReturn: 'FPS_ACTIVE',
        systemOpen: false,
        settingsOpen: false,
        view: 'game',
      })),

    setSystemOpen: (open) => set({ systemOpen: open }),
    setSettingsOpen: (open) => set({ settingsOpen: open }),

    startElevatorRide: () =>
      set({ elevatorRide: true, selectedUid: null, buildDefId: null, playerPrompt: null }),
    startMoonFlight: () =>
      set({ moonFlight: true, selectedUid: null, buildDefId: null, playerPrompt: null }),
    endMoonFlight: () => set({ moonFlight: false }),
    endElevatorRide: () => set({ elevatorRide: false }),
    setPlayerMode: (enabled) =>
      set({ playerMode: enabled, playerPrompt: null, buildDefId: null, selectedUid: null }),
    setPlayerPrompt: (prompt) => set((s) => (s.playerPrompt === prompt ? s : { playerPrompt: prompt })),
    startTravel: (route) => {
      // 地球地表空间已删除：站内 Earth 电梯路线不再接受任何入口触发。
      if (route === 'station-earth') return
      set({ travel: route, playerMode: true, playerPrompt: null, buildDefId: null, selectedUid: null })
    },
    endTravel: () => set({ travel: null, playerPrompt: null }),
    setGameState: (gameState) => set({ gameState }),

    // ---- M1 相机模式状态机：所有转移规则在 src/game/viewMachine.ts，这里只派发 ----
    enterWalk: () => {
      const patch = transitionView(get(), { type: 'enterWalk' })
      if (patch) set(patch)
    },
    exitWalk: () => {
      const patch = transitionView(get(), { type: 'exitWalk' })
      if (patch) set(patch)
    },
    /**
     * §306 港区只有玩家视角：离开港区（返回按钮 / 升降梯 E）一律直接回地球轨道，
     * 不再经过港区轨道（上帝）视角。港区 SceneCanvas 与地球分支在 App 里是两棵
     * 独立的树，切 view 时整块卸载重建，新 Canvas 的 cameraPosition=[0,15,46]
     * 会重新给到标准地球轨道机位；这里只负责把 store 收回一致状态，不依赖
     * 600ms 过渡插值（否则在入港过渡中途离开会把 cameraMode 留在 WALK）。
     */
    leavePortToEarthOrbit: () => {
      const patch = transitionView(get(), { type: 'leavePortToEarthOrbit' })
      if (patch) set(patch)
    },
    /** 被动钩子：只记录 mode，不碰 gameState / 不重复请求指针锁（§0.1 裁决） */
    enterSeat: () => {
      const patch = transitionView(get(), { type: 'enterSeat' })
      if (patch) set(patch)
    },
    exitSeat: () => {
      const patch = transitionView(get(), { type: 'exitSeat' })
      if (patch) set(patch)
    },
    finishCameraTransition: () => {
      const patch = transitionView(get(), { type: 'finishCameraTransition' })
      if (patch) set(patch)
    },
    setCameraPoseSnapshot: (pose) => set({ preWalkPose: pose }),
    setPointerLockDegraded: (v) => set({ pointerLockDegraded: v }),
    setBootWarm: (v) => set({ bootWarm: v }),

    /**
     * 登舰发射（阶段 D · D1：装货扣费）
     * ----------------------------------------------------------------
     * 判据顺序很重要：**先查货、再切状态**。
     * 一旦先 `set({ gameState: 'ROCKET_BOARDING' })` 再回头判定不足，
     * 过场遮罩已经开始推、指针锁已释放，玩家会被卡在一个"半登舰"的状态里。
     *
     * 拒绝分支必须显式把 gameState 写回 FPS_ACTIVE：
     * PlayerController 的 E 键处理只在 FPS_ACTIVE 下生效，写错就再也按不出第二次登舰。
     */
    startRocket: (route) => {
      const s = get()
      const multiplier = getLaunchCostMultiplier(s.techTree)
      // 返航（回月球）成本比去程贵 40%：双向物流必须有真实的代价差。
      const toLuna = route === 'earth-luna' || route === 'station-luna'
      const base = toLuna ? RETURN_LAUNCH_COST : ROCKET_LAUNCH_COST
      // ceil 避免任何乘法误差导致小数库存；当前有效倍率只有 1 与 0.75。
      const cost = {
        components: Math.ceil(base.components * multiplier),
        alloy: Math.ceil(base.alloy * multiplier),
      }
      const lackComponents = Math.max(0, cost.components - Math.floor(s.resources.components))
      const lackAlloy = Math.max(0, cost.alloy - Math.floor(s.resources.alloy))

      if (lackComponents > 0 || lackAlloy > 0) {
        set({
          gameState: 'FPS_ACTIVE',
          playerPrompt: `装货不足：缺 ${lackComponents} 部件 / ${lackAlloy} 合金`,
          log: [
            {
              t: s.day,
              text: `发射取消：装货不足（缺 ${lackComponents} 部件 / ${lackAlloy} 合金）`,
              level: 'warn' as const,
            },
            ...s.log,
          ].slice(0, LOG_LIMIT),
        })
        return false
      }

      // 装货（发射成本扣完后的余量才进舱）：
      //   月 → 站：装氦-3；  地球/站 → 月球：装合金 + 组件。
      const cargoHe3 =
        route === 'luna-station' ? Math.min(ROCKET_CARGO_HE3_CAP, Math.floor(s.resources.he3)) : 0
      const cargoAlloy = toLuna
        ? Math.min(ROCKET_CARGO_EARTH_CAP, Math.max(0, Math.floor(s.resources.alloy - cost.alloy)))
        : 0
      const cargoComp = toLuna
        ? Math.min(ROCKET_CARGO_EARTH_CAP, Math.max(0, Math.floor(s.resources.components - cost.components)))
        : 0
      const cargoLine =
        cargoHe3 > 0
          ? `；货舱氦-3 ${cargoHe3}t`
          : cargoAlloy > 0 || cargoComp > 0
            ? `；货舱合金 ${cargoAlloy}t / 组件 ${cargoComp}`
            : ''

      set({
        resources: {
          ...s.resources,
          components: s.resources.components - cost.components - cargoComp,
          alloy: s.resources.alloy - cost.alloy - cargoAlloy,
          he3: Math.max(0, s.resources.he3 - cargoHe3),
        },
        rocketCargo:
          route === 'luna-station'
            ? { he3: cargoHe3, components: cost.components, alloy: cost.alloy }
            : toLuna
              ? { he3: 0, alloy: cargoAlloy, components: cargoComp }
              : null,
        arrivalSettled: false,
        log: [
          {
            t: s.day,
            text: `发射成本：部件 −${cost.components}，合金 −${cost.alloy}${cargoLine}`,
            level: 'info' as const,
          },
          ...s.log,
        ].slice(0, LOG_LIMIT),
        rocketRoute: route,
        rocketStartedAt: typeof performance !== 'undefined' ? performance.now() : Date.now(),
        gameState: 'ROCKET_BOARDING',
        arrivalPending: false,
        playerMode: true,
        // 登舰即结束建造会话，避免过场后残留 ghost / 蓝图。
        buildGhost: null,
        buildDefId: null,
        selectedUid: null,
        playerPrompt: null,
        travel: null,
      })
      return true
    },

    commitArrival: (route) => {
      const toStation = route === 'luna-station'
      const toLuna = route === 'earth-luna' || route === 'station-luna'
      set((s) => {
        const firstArrival = !s.arrivalSettled
        let resources = s.resources
        let techTree = s.techTree
        let log = s.log
        let rocketCargo = s.rocketCargo
        // G2：物流航次 = 首次到站结算次数（幂等：重放/刷新路径不重复计数）
        const stats = firstArrival
          ? { ...s.stats, travelCount: (s.stats.travelCount ?? 0) + 1 }
          : s.stats

        // 到站结算只跑一次：重复切换/刷新/重放路径不会重复领奖。
        if (toStation && firstArrival) {
          const cargoHe3 = Math.floor(rocketCargo?.he3 ?? 0)
          if (cargoHe3 > 0) {
            const creditsGain = cargoHe3 * STATION_HE3_CREDITS
            const techGain = Math.floor(cargoHe3 / STATION_HE3_PER_TECH_POINT)
            resources = { ...s.resources, credits: s.resources.credits + creditsGain }
            techTree = { ...s.techTree, points: s.techTree.points + techGain }
            log = [
              {
                t: s.day,
                text: `空间站卸货：氦-3 ${cargoHe3}t → 拨款 +${creditsGain}，科技点 +${techGain}`,
                level: 'event' as const,
              },
              ...s.log,
            ].slice(0, LOG_LIMIT)
          }
          rocketCargo = null
        } else if (toLuna && firstArrival) {
          // 返航卸货：地球特产（合金/组件）在月球换成拨款与科技点，形成双向物流。
          const cargoAlloy = Math.floor(rocketCargo?.alloy ?? 0)
          const cargoComp = Math.floor(rocketCargo?.components ?? 0)
          const creditsGain =
            cargoAlloy * LUNA_CARGO_ALLOY_CREDITS + cargoComp * LUNA_CARGO_COMPONENTS_CREDITS
          const techGain = Math.floor((cargoAlloy + cargoComp) / LUNA_CARGO_PER_TECH_POINT)
          if (creditsGain > 0 || techGain > 0) {
            resources = { ...s.resources, credits: s.resources.credits + creditsGain }
            techTree = { ...s.techTree, points: s.techTree.points + techGain }
            log = [
              {
                t: s.day,
                text: `月球卸货：合金 ${cargoAlloy}t / 组件 ${cargoComp} → 拨款 +${creditsGain}，科技点 +${techGain}`,
                level: 'event' as const,
              },
              ...s.log,
            ].slice(0, LOG_LIMIT)
          }
          rocketCargo = null
        }

        return {
          resources,
          techTree,
          log,
          stats,
          rocketCargo,
          arrivalSettled: true,
          rocketRoute: route,
          arrivalPending: true,
          // 停在 SCENE_TRANSITION：遮罩保持全白，直到目标场景安全点校验完成。
          gameState: 'SCENE_TRANSITION',
          playerMode: true,
          travel: null,
          buildGhost: null,
          buildDefId: null,
          selectedUid: null,
          playerPrompt: null,
          view: toStation ? ('station' as const) : ('game' as const),
          ...(toStation ? {} : { planet: (toLuna ? 'luna' : 'earth') as PlanetId }),
        }
      })
    },

    releaseArrival: () => set({ arrivalPending: false, rocketRoute: null, gameState: 'FPS_ACTIVE' }),
  }
}