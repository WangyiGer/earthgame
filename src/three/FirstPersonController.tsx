import { useCallback, useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { BUILDING_MAP } from '../game/constants'
import { stationAllows, STATION_AIRLOCK, STATION_AIRLOCK_ID } from '../game/stationLayout'
import { airlockPassable, stationPlayer, arrivalBlend } from './stationRuntime'
import { walkPlayer } from './walkPlayerRuntime'
import { collisionRegistry } from './collisionRegistry'
import { GRID, gridToWorld, heightAt, baseHeightAt, worldToGrid } from './terrainMath'
import {
  getGroundHeight,
  groundHeightFor,
  WALK_EYE,
  WALK_BASE_SPEED,
  WALK_GRAVITY,
  WALK_PITCH_CLAMP,
  WALK_SPRINT,
  WALK_CROUCH,
  WALK_SLOW,
} from './camera/groundHeight'
import { registerWalkEntry } from './camera/walkTransition'
import { digBodyBlockedAt, digCeilingLimitY, setWalkProbeY } from './digTerrain'
import { DIG_SITE_BOUNDS } from './digSite'
import { walkTmpEnabled } from './boot/perfFlags'
import { audioSpatialBus } from '../lib/audioSpatialBus'
import { playSound } from '../audio/sound'
import type { WalkEntryPose } from './camera/walkTransition'
import { EARTH_R, lonLatToPos, posToGrid, sinkY } from './earthMath'
import { LUNA_PLAYER_SPAWN, LUNA_ROCKET_BOARD } from './lunarLaunch'
import { PORT_NAV } from '../game/portNav'
import {
  PORT_CONSTRUCTION_SITES,
  canAffordPortSite,
  portSiteCostText,
  type PortModuleId,
} from '../game/portConstruction'
import { portLaunchBus } from '../lib/portLaunchBus'
import { portConstructionBus } from '../lib/portConstructionBus'
import { walkPoseBus } from '../lib/walkPoseBus'

export type PlayerArea = 'luna' | 'earth' | 'station' | 'port'
/** 'none'：只开门不出发的互动（H1 站内气闸门）；'holotable'：打开全息台面板；'port-*'：港区互动 */
type InteractionAction = 'luna-station' | 'earth-station' | 'station-earth' | 'station-luna' | 'none' | 'holotable' | 'port-launch' | 'port-exit' | 'port-build'

interface InteractionSpec {
  id: string
  position: [number, number, number]
  range: number
  closedLabel: string
  openLabel: string
  action: InteractionAction
}

const ANCHOR_LON = Math.PI * 0.6
const ANCHOR_LAT = 0.02
const EYE = WALK_EYE

/**
 * M3：进入 WALK 时 configurePlayer 的复位初值，同时也是镜头插值的目标。
 * 必须单一来源 —— 若插值终点与 WALK 首帧写入值不一致，600ms 结束会再跳一下。
 * H1 站内出生面向 -X 八角走廊（对接舱 → 气闸门 → 中央控制室）。
 */
function initialPlayerState(area: PlayerArea) {
  if (area === 'luna') return { x: LUNA_PLAYER_SPAWN[0], z: LUNA_PLAYER_SPAWN[2], yaw: -0.3, pitch: 0 }
  if (area === 'earth') return { x: 0, z: 1.75, yaw: 0, pitch: -0.04 }
  // §306 港区出生视角：站在主大道东侧（6,16），朝南偏东看向发射工位 —— 画面前景是
  // 林荫大道与草坪灯，中景是 E-01 气闸楼、穹顶舱与远处 30m 高的火箭/发射塔，进港第一眼
  // 就能看到「火箭 + 塔架 + UEG 港区」的地标构图（旧出生点 (0,2.4) 正对气闸白墙占满全屏）。
  if (area === 'port') return { x: 6, z: 16, yaw: -0.148, pitch: 0.02 }
  // §245 站内出生点后撤到 x=2.4：原来 1.55 距气闸门只有 0.93 单位（≈3 m），
  // 落地即是半屏橙色门板；后撤后整扇门 + 门楣铭牌 + 阀轮进画面，有了「到站」的空间感。
  return { x: 2.4, z: 0.35, yaw: 1.5, pitch: -0.02 }
}

export const EARTH_ELEVATOR_DOOR: [number, number, number] = [0, 0, 0.62]
export const STATION_EARTH_DOOR: [number, number, number] = [3.45, 0, 0]
export const STATION_LUNA_DOOR: [number, number, number] = [-14.72, 0, 0]

const INTERACTIONS: Record<PlayerArea, InteractionSpec[]> = {
  luna: [{
    id: 'luna-shuttle', position: LUNA_ROCKET_BOARD, range: 2.5,
    closedLabel: '打开登月火箭舱门', openLabel: '登舰 · 乘坐火箭前往空间站', action: 'luna-station',
  }],
  earth: [{
    id: 'earth-elevator', position: EARTH_ELEVATOR_DOOR, range: 0.85,
    closedLabel: '开启太空电梯气闸', openLabel: '进入轿厢 · 前往空间站', action: 'earth-station',
  }],
  /**
   * 港区：1:1 米制，互动点坐标与 `game/portNav.ts` 同口径。
   * 发射工位按 E 直接播 20 s 发射时序；升降梯按 E 回地球轨道视角（§306 港区只有玩家视角）。
   * 三处都不走"先开门、再出发"的 door 前置（岛内没有门动画）。
   */
  port: [
    {
      id: 'port-launch', position: [PORT_NAV.launchPad.x, 0, PORT_NAV.launchPad.z],
      range: PORT_NAV.launchPad.range,
      closedLabel: '发射控制台 · 启动发射时序', openLabel: '发射时序进行中', action: 'port-launch',
    },
    {
      id: 'port-exit', position: [PORT_NAV.elevator.x, 0, PORT_NAV.elevator.z],
      range: PORT_NAV.elevator.range,
      closedLabel: '乘坐升降梯 · 返回轨道', openLabel: '返回轨道', action: 'port-exit',
    },
    /* 北侧巨构基座三件套：走近基座按 E 安装；已安装时提示改为“已就绪” */
    ...PORT_CONSTRUCTION_SITES.map((site): InteractionSpec => ({
      id: `port-build-${site.id}`,
      position: [site.x, 0, site.z],
      range: 7.0,
      closedLabel: `安装 ${site.label}`,
      openLabel: `${site.label} · 已就绪`,
      action: 'port-build',
    })),
  ],
  station: [
    {
      id: 'station-luna', position: STATION_LUNA_DOOR, range: 1.15,
      closedLabel: '开启月球飞船舱门', openLabel: '登船 · 前往月球基地', action: 'station-luna',
    },
    {
      /** H1 走廊气闸门：E 开/关（双叶旋转）；碰撞放行需动画进度 ≥80%（见 stationRuntime） */
      id: STATION_AIRLOCK_ID, position: [STATION_AIRLOCK.x, 0, 0], range: STATION_AIRLOCK.range,
      closedLabel: '开启气闸门', openLabel: '关闭气闸门', action: 'none',
    },
    {
      /** H2 全息台：E 打开轨道管理面板 */
      id: 'station-holotable', position: [-16.3, 0.26, 0], range: 2.0,
      closedLabel: '访问全息台', openLabel: '关闭全息台', action: 'holotable',
    },
  ],
}

/**
 * 月面实体设施的碰撞，避免玩家直接穿过建筑。
 *
 * 2026-11-07 巨物化改造：原先用「max(size)×GRID/2 + 0.45」的**圆**，
 * 设施放大后这条公式会退化成隐形墙 —— 20×4m 的电磁质量加速器
 * 会被算成 r=20.45m 的大圆，把整条通道吞掉。
 * 现改为按 `def.size` 的**轴对齐矩形**（设施在网格上不旋转），
 * 与 `BuildGhost` 的占格判定同口径，玩家可以贴着 20m 长轨道侧面走过去。
 */
const PLAYER_BODY = 0.45

function blockedAt(
  area: PlayerArea,
  x: number,
  z: number,
  footY?: number,
  moveX = 0,
  moveZ = 0,
): boolean {
  if (area === 'port') {
    // 港区：建筑碰撞由 EarthPortIsland 注册进 collisionRegistry（OBB/圆足迹）；
    // 岛外是海，用半径 84 的软边界拦住，避免走出海堤后悬空。
    if (Math.hypot(x, z) > 84) return true
    return collisionRegistry.blockedAt(x, z, PLAYER_BODY)
  }
  if (area !== 'luna') return false
  // B-plan：SDF 隧道壁/未挖穿实体挡人。只在“地表以下”启用，
  // 地表行走仍交给原来的设施碰撞，避免 0.5 m 体素把陡坡误判成墙。
  const underground = footY !== undefined && footY < baseHeightAt(x, z) - 0.6
  if (underground) {
    // Below grade, the SDF is the only solid world. Surface footprints
    // (gantry / facilities / GLB colliders) are above the player and must not
    // block a tunnel that happens to pass under them.
    if (digBodyBlockedAt(x, z, footY!, moveX, moveZ)) return true
    // 测试块边缘：chunk 外部没有 SDF 侧壁，若玩家在“地表以下”跨越边界，
    // 会直接掉回 heightfield（看起来像穿墙升上地面）。把边界当作岩壁封住，
    // 只拦地下越界，地表正常走出去不受影响。
    const b = DIG_SITE_BOUNDS
    return x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1
  }
  // N-15：外部/装饰 GLB 经 ModelWrapper 自动注册的圆足迹/OBB（含玩家身体余量）
  if (collisionRegistry.blockedAt(x, z, PLAYER_BODY)) return true
  // 登月火箭：箭体半径 1.45m（与 e2e-m2 B4 的硬断言同口径；火箭仍为 10.5m 高，
  // 在 80m 土星五号 / 40m 龙门架旁边作「登月器」层级，不强行拉到同量级）
  if (Math.hypot(x - 8, z - 9.5) < 1.45) return true
  for (const f of useGame.getState().facilities) {
    if (f.planet !== 'luna') continue
    const def = BUILDING_MAP[f.defId]
    if (!def) continue
    const [wx, wz] = gridToWorld(f.gx, f.gy)
    const hw = (def.size[0] * GRID) / 2 + PLAYER_BODY
    const hd = (def.size[1] * GRID) / 2 + PLAYER_BODY
    if (Math.abs(x - wx) < hw && Math.abs(z - wz) < hd) return true
  }
  return false
}

/** 第一人称控制器：月面/地球球面基地/空间站共用。 */
export default function FirstPersonController({
  area,
  rootRef,
  walkOnly = false,
}: {
  area: PlayerArea
  rootRef?: React.RefObject<THREE.Group | null>
  /** 月面实例：只在 WALK 下活跃，ORBIT 下不碰相机（主架构线的 PlayerController 所有权不动） */
  walkOnly?: boolean
}) {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)
  const playerMode = useGame((s) => s.playerMode)
  const cameraMode = useGame((s) => s.cameraMode)
  const walkMode = cameraMode === 'WALK'
  const gameState = useGame((s) => s.gameState)
  const travel = useGame((s) => s.travel)
  const elevatorRide = useGame((s) => s.elevatorRide)
  const moonFlight = useGame((s) => s.moonFlight)
  /**
   * 火箭演出期间相机归 RocketSequence / CockpitView / DockingCamera 所有。
   * cameraMode 在登舰后仍是 WALK（保留 preSeatMode），若只看 cameraMode，
   * WALK 实例会继续逐帧把相机写回月面，登舰镜头看起来「完全没有启动」。
   */
  const flightOwnsCamera =
    gameState === 'ROCKET_BOARDING' ||
    gameState === 'ROCKET_FLIGHT' ||
    gameState === 'ROCKET_COCKPIT' ||
    gameState === 'ROCKET_APPROACH' ||
    gameState === 'ROCKET_DOCKING' ||
    gameState === 'EVA_WALK' ||
    gameState === 'SCENE_TRANSITION'
  /**
   * M2：WALK 由本控制器独占移动。空间站实例保留既有 playerMode 链路；
   * 月面新增的 walkOnly 实例只在 WALK 下活跃，避免两套控制器每帧互写相机。
   */
  // M3：TRANSITION 期间相机由 CameraModeController 的插值独占。站内实例在
  // playerMode=true 时本就 active，若不排除过渡期会每帧把相机拉回 FPS 机位，
  // 覆盖插值写入；TRANSITION 下 inputOwner='none'，本就不该接受移动输入。
  const active =
    (walkOnly ? walkMode : (playerMode || walkMode) && cameraMode !== 'TRANSITION') &&
    !travel && !elevatorRide && !moonFlight && !flightOwnsCamera
  const local = useRef(new THREE.Vector3())
  const yaw = useRef(0)
  const pitch = useRef(0)
  /** T5-04：空间音频 listener 位姿采样用复用向量，避免每帧 new 造成 GC */
  const spatialPos = useRef(new THREE.Vector3())
  const spatialDir = useRef(new THREE.Vector3())
  const spatialQuat = useRef(new THREE.Quaternion())
  const spatialUp = useRef(new THREE.Vector3())
  /** P01 帧复用临时对象；`?walkTmp=0` 时 useFrame 走旧的逐帧 new 路径（逐字等价回滚） */
  const tmpEuler = useRef(new THREE.Euler())
  const tmpLookQ = useRef(new THREE.Quaternion())
  const tmpRootQ = useRef(new THREE.Quaternion())
  const tmpVecA = useRef(new THREE.Vector3())
  const tmpVecB = useRef(new THREE.Vector3())
  const tmpCamPos = useRef(new THREE.Vector3())
  const tmpInteract = useRef(new THREE.Vector3())
  const headlamp = useRef<THREE.SpotLight | null>(null)
  const tmpInteractFwd = useRef(new THREE.Vector3())
  const airY = useRef(0)
  const velY = useRef(0)
  const grounded = useRef(true)
  /** §203 落地缓冲：落地时置 1，随时间衰减；eye 减去 sin(landDip·π)×幅度 的下沉量 */
  const landDip = useRef(0)
  const crouched = useRef(false)
  const keys = useRef(new Set<string>())
  const nearest = useRef<InteractionSpec | null>(null)
  /** T5-04：最近交互点的世界坐标（由 useFrame 换算后写入），供按 E 交互音作音源 */
  const nearestWorld = useRef<[number, number, number] | null>(null)
  /** 登舰被拒时的短时提示：useFrame 每帧重算交互提示，必须让它短暂压过 [E] 文案 */
  const notice = useRef<{ text: string; until: number } | null>(null)
  const wasPlayer = useRef(false)
  const raycaster = useRef(new THREE.Raycaster())

  const anchorFrame = useCallback(() => {
    const anchor = new THREE.Vector3(...lonLatToPos(ANCHOR_LON, ANCHOR_LAT, EARTH_R))
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), anchor.clone().normalize())
    return { anchor, q }
  }, [])

  const configurePlayer = useCallback((keepFov: boolean) => {
    const init = initialPlayerState(area)
    local.current.set(init.x, 0, init.z)
    yaw.current = init.yaw
    pitch.current = init.pitch
    airY.current = 0
    velY.current = 0
    grounded.current = true
    landDip.current = 0
    crouched.current = false
    // WALK 是叠加在既有视角体系上的标签，不改主架构线相机的 FOV，退出时也就无需恢复
    if (!keepFov && camera instanceof THREE.PerspectiveCamera) {
      camera.fov = 65
      camera.updateProjectionMatrix()
    }
  }, [area, camera])

  const restoreOrbit = useCallback(() => {
    // FOV 所有权：月面/地球的第一人称相机由主架构线（PlayerController，FPS 70）
    // 管理，这里再写 50 就是抢所有权 —— 退出 WALK 后 FOV 落在 50 还是 70，
    // 取决于两个 effect 的跑序（e2e-m2 B5 因此约 1/3 概率红；玩家侧表现为
    // 进出 WALK 时视野忽然变窄）。WALK 本来就「不改主架构线相机 FOV」
    // （见 configurePlayer 注释），退出自然无需恢复。
    // 站内（station）没有 PlayerController，FOV 归本控制器，仍需恢复初始 50。
    if (area === 'station' && camera instanceof THREE.PerspectiveCamera) {
      camera.fov = 50
      camera.updateProjectionMatrix()
    }
    if (area === 'luna') {
      camera.position.set(0, 7.5, 27)
      camera.lookAt(0, 3, -8)
    } else if (area === 'earth') {
      camera.position.set(0, 15, 46)
      camera.lookAt(0, 0, 0)
    } else if (area === 'port') {
      // 与 App.tsx 里 view='port' 的 SceneCanvas 机位保持一致
      camera.position.set(64, 30, 64)
      camera.lookAt(6, 2, -34)
    } else {
      camera.position.set(4.3, 0.26, 0)
      camera.lookAt(0, 0.3, 0)
    }
  }, [area, camera])

  /**
   * M3：第一人称入口位姿（相机局部坐标系），供 CameraModeController 在
   * TRANSITION 期间作为插值终点。算法与下方 useFrame 中 WALK 首帧写入 camera
   * 的分支逐行一致；地球无本控制器实例，返回 null 让 Controller 退化为不插值。
   */
  const computeEntryPose = useCallback((): WalkEntryPose | null => {
    if (area === 'earth') return null
    const init = initialPlayerState(area)
    const target = new THREE.Vector3(init.x, groundHeightFor(area, init.x, init.z) + WALK_EYE[area], init.z)
    const lookQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(init.pitch, init.yaw, 0, 'YXZ'))
    const parent = camera.parent
    if (parent && parent !== scene) {
      // 月面相机挂在 player Group 下：目标点换算成父节点局部坐标，
      // 朝向消掉父旋转（与 useFrame 的 WALK 分支保持同一套变换）。
      parent.updateWorldMatrix(true, false)
      parent.worldToLocal(target)
      lookQ.premultiply(parent.getWorldQuaternion(new THREE.Quaternion()).invert())
    }
    return {
      position: [target.x, target.y, target.z],
      quaternion: [lookQ.x, lookQ.y, lookQ.z, lookQ.w],
    }
  }, [area, camera, scene])

  // M3：把本场景入口位姿注册给 CameraModeController；场景卸载时自动注销
  useEffect(() => registerWalkEntry(computeEntryPose), [computeEntryPose])

  useEffect(() => {
    if (active) configurePlayer(walkMode)
    if (!playerMode && wasPlayer.current) restoreOrbit()
    wasPlayer.current = playerMode
  }, [active, playerMode, walkMode, configurePlayer, restoreOrbit])

  useEffect(() => {
    if (!active) return
    const canvas = gl.domElement

    const placeAtCrosshair = () => {
      const state = useGame.getState()
      if (!state.buildDefId) return
      // 港区不支持建造（岛屿地面是一整块 build-ground-port，没有设施网格）
      if (area === 'port') return
      const groundName = area === 'luna' ? 'build-ground-luna' : area === 'earth' ? 'build-ground-earth' : null
      if (!groundName) return
      const ground = scene.getObjectByName(groundName)
      if (area === 'earth') {
        const root = rootRef?.current
        if (!root) return
        // 优先真实地表射线；地表贴图尚未挂载时用解析球面求交兜底，
        // 保证"看不见加载中的地球"也不会让建造点击静默失败。
        let localPoint: THREE.Vector3 | null = null
        if (ground) {
          raycaster.current.setFromCamera(new THREE.Vector2(0, 0), camera)
          raycaster.current.far = 8
          const hit = raycaster.current.intersectObject(ground, true)[0]
          if (hit) localPoint = root.worldToLocal(hit.point.clone())
        }
        if (!localPoint) {
          const origin = root.worldToLocal(camera.position.clone())
          const dir = camera.getWorldDirection(new THREE.Vector3())
          dir.applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()).invert())
          const b = 2 * origin.dot(dir)
          const c = origin.lengthSq() - EARTH_R * EARTH_R
          const disc = b * b - 4 * c
          if (disc < 0) return
          const t = (-b - Math.sqrt(disc)) / 2
          if (t <= 0) return
          localPoint = origin.addScaledVector(dir, t)
        }
        const g = posToGrid(localPoint.x, localPoint.y, localPoint.z)
        state.place(state.buildDefId, g.gx, g.gy)
        return
      }
      if (!ground) return
      raycaster.current.setFromCamera(new THREE.Vector2(0, 0), camera)
      raycaster.current.far = 30
      const hit = raycaster.current.intersectObject(ground, true)[0]
      if (!hit) return
      const g = worldToGrid(hit.point.x, hit.point.z)
      state.place(state.buildDefId, g.gx, g.gy)
    }

    const debug = window as unknown as {
      __playerSetView?: (yaw: number, pitch: number) => void
      __playerTeleport?: (x: number, z: number) => void
      __playerPlaceAtCrosshair?: () => void
      /** M2 e2e：把玩家放到指定世界坐标，用于贴地 / 碰撞断言 */
      __walkTeleport?: (x: number, z: number) => void
      __blockedProbe?: (
        x: number,
        z: number,
        footY?: number,
        moveX?: number,
        moveZ?: number,
      ) => Record<string, unknown>
    }
    debug.__playerSetView = (nextYaw, nextPitch) => {
      yaw.current = nextYaw
      pitch.current = THREE.MathUtils.clamp(nextPitch, -WALK_PITCH_CLAMP, WALK_PITCH_CLAMP)
    }
    debug.__playerTeleport = (x, z) => {
      local.current.x = x
      local.current.z = z
    }
    debug.__walkTeleport = (x, z) => {
      local.current.x = x
      local.current.z = z
      keys.current.clear()
    }
    if (import.meta.env.DEV) {
      debug.__blockedProbe = (x, z, footY, moveX = 0, moveZ = 0) => {
        const underground = footY !== undefined && footY < baseHeightAt(x, z) - 0.6
        const b = DIG_SITE_BOUNDS
        const st = useGame.getState()
        let nearestFacility: { id: string; dist: number } | null = null
        for (const f of st.facilities) {
          if (f.planet !== 'luna') continue
          const def = BUILDING_MAP[f.defId]
          if (!def) continue
          const [wx, wz] = gridToWorld(f.gx, f.gy)
          const hw = (def.size[0] * GRID) / 2 + PLAYER_BODY
          const hd = (def.size[1] * GRID) / 2 + PLAYER_BODY
          if (Math.abs(x - wx) < hw && Math.abs(z - wz) < hd) {
            nearestFacility = { id: f.defId, dist: Math.hypot(x - wx, z - wz) }
          }
        }
        return {
          h: baseHeightAt(x, z),
          top: heightAt(x, z),
          underground,
          sdf: footY !== undefined && underground && digBodyBlockedAt(x, z, footY),
          sdfMove: footY !== undefined && underground && digBodyBlockedAt(x, z, footY, moveX, moveZ),
          boundary: underground && (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1),
          registry: collisionRegistry.blockedAt(x, z, PLAYER_BODY),
          rocket: Math.hypot(x - 8, z - 9.5) < 1.45,
          facility: nearestFacility,
        }
      }
    }
    debug.__playerPlaceAtCrosshair = placeAtCrosshair

    const onPointerDown = (e: PointerEvent) => {
      if (!active || e.target !== canvas) return
      if (document.pointerLockElement !== canvas) {
        canvas.requestPointerLock()
        return
      }
      if (e.button === 0) placeAtCrosshair()
    }
    const onMouseMove = (e: MouseEvent) => {
      if (!active || document.pointerLockElement !== canvas) return
      yaw.current -= e.movementX * 0.0022
      pitch.current = THREE.MathUtils.clamp(pitch.current - e.movementY * 0.002, -WALK_PITCH_CLAMP, WALK_PITCH_CLAMP)
    }
    /**
     * §306：指针锁拿到后清掉降级提示。港区视图现在进入即 WALK（没有点击手势，
     * 首次 requestPointerLock 可能被浏览器拒绝而置 degraded），玩家点一下画面
     * 重新锁定后应当恢复正常提示，而不是一直挂着「点击画面锁定鼠标视角」。
     */
    const onLockChange = () => {
      if (document.pointerLockElement === canvas && useGame.getState().pointerLockDegraded) {
        useGame.getState().setPointerLockDegraded(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (!active) return
      keys.current.add(e.code)
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault()
      }
      if (e.code === 'Space' && !e.repeat && grounded.current) {
        // §203：站内 0.9（配重力 3.3，滞空 ≈0.55s，升高 ≈半人高）；月面保持大跳
        velY.current = area === 'luna' ? 5.2 : area === 'station' ? 0.9 : 1.35
        grounded.current = false
      }
      if (e.code === 'KeyC') crouched.current = true
      if ((e.code !== 'KeyF' && e.code !== 'KeyE') || e.repeat || !nearest.current) return
      // PH6-AUD-01 · P0-1 接线：WALK 按 E/F 交互的即时听觉反馈。
      // 复用既有 world 总线 SoundId（最短冷却/最短时长，最不易被 cooldown 拦），
      // 不新增音频资产、不改 SOUND_SPECS 增益、不改 SPATIAL / BUS_LEVEL / MASTER_LEVEL。
      // 走 playSound 单一入口并带 { position }：音源用最近交互点自身的世界坐标
      // （useFrame 已换算好存入 nearestWorld），而非 WalkInteractProbe 的射线命中锚点 ——
      // 实测登舰点正前方 far=3 内无可交互根（hits=0），射线锚点恒为 null，
      // 若依赖它自动空间化会退回 2D，T5-04 空间音频基建在玩法内仍不可闻。
      // 用事件自身坐标（草案 §1.5「音源选取」建议）让 world 总线 + WALK 无条件空间化。
      // 音色/情绪仅为接线占位，须真人试听后由用户裁决，本轮只接线、不调参（§3.2 / §5.A）。
      const src = nearestWorld.current
      if (src) playSound('intercept', { position: src })
      else playSound('intercept')
      const spec = nearest.current
      const state = useGame.getState()
      // 港区：不走 door 前置，按其语义直接执行
      if (spec.action === 'port-build') {
        const id = spec.id.slice('port-build-'.length) as PortModuleId
        const site = PORT_CONSTRUCTION_SITES.find((s) => s.id === id)
        if (!site) return
        if (portConstructionBus.isBuilt(id)) {
          notice.current = { text: `${site.label} 已就绪`, until: performance.now() + 2200 }
          return
        }
        // §302 施工费用：资源不足时只提示、不安装、不扣费
        if (!canAffordPortSite(state.resources, site)) {
          notice.current = {
            text: `资源不足：${site.label} 需要 ${portSiteCostText(site)}`,
            until: performance.now() + 3000,
          }
          return
        }
        const installed = portConstructionBus.build(id)
        if (!installed) {
          notice.current = { text: `${site.label} 已就绪`, until: performance.now() + 2200 }
          return
        }
        state.spendResources(site.cost)
        if (portConstructionBus.allBuilt) {
          notice.current = { text: '巨构基座三件套完成 · 主梁已通电', until: performance.now() + 3600 }
        } else {
          notice.current = { text: `已安装 ${site.label}`, until: performance.now() + 2200 }
        }
        return
      }
      if (spec.action === 'port-launch') {
        if (!portLaunchBus.active) portLaunchBus.start()
        return
      }
      if (spec.action === 'port-exit') {
        // §306 港区只有玩家视角：升降梯按 E 直接回地球轨道视角（不再退回港区俯瞰机位）
        document.exitPointerLock()
        state.leavePortToEarthOrbit()
        return
      }
      // 全息台：直接 toggle 面板，不走 door 流程
      if (spec.action === 'holotable') {
        // WALK 下按 E：面板是模态（指针锁定下无法操作）且被 data-walk-hide 隐藏，
        // 直接 toggle 会变成「死交互 + 隐形残留态」。改为退回上帝视角再开面板，
        // 与 M3 P13b「退出 WALK 后面板恢复可见」语义一致。
        if (state.cameraMode === 'WALK') {
          document.exitPointerLock()
          state.setHoloPanelOpen(true)
          state.exitWalk()
          return
        }
        state.setHoloPanelOpen(!state.holoPanelOpen)
        return
      }
      if (!state.doors[spec.id]) {
        state.setDoorOpen(spec.id, true)
        return
      }
      // 站内气闸门：再次按 E 关门。若玩家仍站在门框内，AirlockDoor 会强制打断
      // 关门并同步 store（防夹），因此这里只管发出关门意图。
      if (spec.action === 'none') {
        state.setDoorOpen(spec.id, false)
        return
      }
      // T2-29 关键顺序：先切状态、后退出指针锁（与 M2「先切状态再解锁」教训同源）。
      // 旧顺序先退锁：pointerlockchange 到达时 gameState 还是 FPS_ACTIVE →
      // PlayerController 看门狗立即 PAUSED → 登舰/乘梯全部卡死。
      if (spec.action === 'luna-station') {
        // 月面 WALK 登舰走真实火箭链（ROCKET_BOARDING → RocketSequence → 对接 → 空间站）
        const accepted = state.startRocket('luna-station')
        if (!accepted) {
          // 与 PlayerController 同一条拒绝纪律：装货不足时保持指针锁与 WALK，
          // 否则 pointerlockchange 会把 FPS_ACTIVE 误判成玩家主动暂停。
          // startRocket 的提示会被下一帧交互提示覆盖，这里保留 2.5s 作为可见反馈。
          const reason = useGame.getState().playerPrompt
          if (reason) notice.current = { text: reason, until: performance.now() + 2500 }
          return
        }
        // 先切状态、后解锁，onUnlock 看到的是 ROCKET_BOARDING。
        document.exitPointerLock()
        return
      }
      if (spec.action === 'earth-station') {
        state.startElevatorRide()
        document.exitPointerLock()
        return
      }
      if (spec.action === 'station-luna') {
        state.startTravel('station-luna')
        document.exitPointerLock()
        return
      }
      document.exitPointerLock()
      if (spec.action === 'station-earth') state.startTravel('station-earth')
      else {
        state.setPlanet('earth')
        state.startMoonFlight()
        state.setView('game')
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      keys.current.delete(e.code)
      if (e.code === 'KeyC') crouched.current = false
    }
    const onBlur = () => {
      keys.current.clear()
      crouched.current = false
    }
    canvas.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('pointerlockchange', onLockChange)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('pointerlockchange', onLockChange)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      delete debug.__playerSetView
      delete debug.__playerTeleport
      delete debug.__playerPlaceAtCrosshair
      delete debug.__walkTeleport
      delete debug.__blockedProbe
      setWalkProbeY(null)
      keys.current.clear()
    }
  }, [active, playerMode, area, camera, scene, gl, rootRef])

  // B-plan cave light: mount once with the camera, never on WALK activation.
  // Adding a new light later changes the scene's light count and forces every
  // material to recompile — that froze the first walk frame for ~12s in headless.
  useEffect(() => {
    const lamp = new THREE.SpotLight('#d8ecff', 0, 30, Math.PI / 4.4, 0.75, 0.9)
    lamp.position.set(0, 0, -0.05)
    lamp.target.position.set(0, 0, -1)
    lamp.castShadow = false
    camera.add(lamp)
    camera.add(lamp.target)
    headlamp.current = lamp
    return () => {
      camera.remove(lamp.target)
      camera.remove(lamp)
      lamp.dispose()
      headlamp.current = null
    }
  }, [camera])

  useEffect(() => () => {
    useGame.getState().setPlayerPrompt(null)
  }, [])

  // 月面 WALK 实例在登舰演出开始时失活：清掉走动键与残留交互提示，
  // 避免镜头交给 RocketSequence 后 HUD 还显示「按 E 登舰」。
  useEffect(() => {
    if (!walkOnly || active) return
    keys.current.clear()
    nearest.current = null
    useGame.getState().setPlayerPrompt(null)
  }, [walkOnly, active])

  useFrame((state, delta) => {
    if (!active) {
      if (headlamp.current) headlamp.current.intensity = 0
      // T5-04：离开 WALK / 过场接管期间关闭空间化，回到 2D 播放
      if (audioSpatialBus.isActive()) audioSpatialBus.clearListener()
      walkPoseBus.publish(null)
      if (import.meta.env.DEV) {
        // M3：M1/M2 的「TRANSITION 期间按 W 零位移」断言改读玩家 local，
        // 因为 M3 起相机在过渡期会按插值曲线移动（原判据基于相机静止）。
        ;(window as unknown as { __walk?: Record<string, unknown> }).__walk = {
          active: false,
          local: [Number(local.current.x.toFixed(3)), Number(local.current.z.toFixed(3))],
        }
      }
      return
    }
    // 每帧上报站内坐标（含站立不动），供气闸门「玩家在门框内 → 打断关门」判据使用
    if (area === 'station') {
      stationPlayer.x = local.current.x
      stationPlayer.z = local.current.z
      stationPlayer.area = 'station'
    }
    // T2-15：广播玩家位姿（月面小地图读；低频读者，写与 stationPlayer 同口径）
    walkPlayer.x = local.current.x
    walkPlayer.z = local.current.z
    walkPlayer.yaw = yaw.current
    walkPlayer.area = area
    const dt = Math.min(delta, 0.05)
    const k = keys.current
    const forward = Number(k.has('KeyW') || k.has('ArrowUp')) - Number(k.has('KeyS') || k.has('ArrowDown'))
    const strafe = Number(k.has('KeyD') || k.has('ArrowRight')) - Number(k.has('KeyA') || k.has('ArrowLeft'))
    const moving = forward !== 0 || strafe !== 0
    const sprint = k.has('ShiftLeft') || k.has('ShiftRight')
    const walk = k.has('ControlLeft') || k.has('ControlRight')
    const crouch = crouched.current
    // Previous-frame foot height, used only for the SDF body test. The camera
    // is still at last frame's eye position here, before the new pose is written.
    const footY = area === 'luna'
      ? camera.getWorldPosition(tmpCamPos.current).y - (EYE[area] + airY.current)
      : undefined
    if (moving) {
      const base = WALK_BASE_SPEED[area]
      const speed = base * (sprint ? WALK_SPRINT : 1) * (crouch ? WALK_CROUCH : walk ? WALK_SLOW : 1)
      const norm = Math.hypot(forward, strafe) || 1
      const f = forward / norm
      const s = strafe / norm
      const dx = (-Math.sin(yaw.current) * f + Math.cos(yaw.current) * s) * speed * dt
      const dz = (-Math.cos(yaw.current) * f - Math.sin(yaw.current) * s) * speed * dt
      if (area === 'station') {
        // H1 站内复合区域（对接舱∪八角走廊∪控制室）：分轴试探 —— 先 X 再 Z，
        // 撞墙只撤销该轴位移，贴着墙角斜走时另一轴仍能前进，即标准「滑墙」。
        // 气闸门横断带在门未开（store doors[id]=false）或动画进度 <80% 时仍是墙，
        // 双重保险防止穿模（store 为单一事实来源，airlock 进度为动画联动）。
        // G3 P1：在区域判定之外，叠加 OBB 感知的 collisionRegistry 判定，使站内
        // 旋转后的模型（如舱内设备）也能正确挡人，而不再被大圆框糊住。
        const doorOpen = useGame.getState().doors[STATION_AIRLOCK_ID] === true
        const passable = doorOpen ? airlockPassable() : false
        const solidAt = (tx: number, tz: number): boolean =>
          !stationAllows(tx, tz, passable) || collisionRegistry.blockedAt(tx, tz, PLAYER_BODY)
        if (!solidAt(local.current.x + dx, local.current.z)) local.current.x += dx
        if (!solidAt(local.current.x, local.current.z + dz)) local.current.z += dz
      } else {
        // 分轴碰撞：擦墙时仍可沿另一轴滑动，符合 PC 射击游戏移动手感。
        if (!blockedAt(area, local.current.x + dx, local.current.z, footY, dx, 0)) local.current.x += dx
        if (!blockedAt(area, local.current.x, local.current.z + dz, footY, 0, dz)) local.current.z += dz
      }
    }
    if (area === 'luna') {
      // T2-15 去空气墙：±104 全局钳制移除 —— 行走地面在 ±106 外平滑混入远景平原
      //（terrainMath.walkGroundLuna），玩家可一直走出去看地平线；障碍仍由设施碰撞挡。
    } else if (area === 'earth') {
      local.current.x = THREE.MathUtils.clamp(local.current.x, -2.8, 2.8)
      local.current.z = THREE.MathUtils.clamp(local.current.z, -2.8, 2.8)
    } else if (area === 'port') {
      // 岛外是海：超过 82 m 直接钳回海堤内侧（碰撞已挡，这里防高速/传送越界）
      const r = Math.hypot(local.current.x, local.current.z)
      if (r > 82) {
        local.current.x *= 82 / r
        local.current.z *= 82 / r
      }
    }
    // station：无全局 clamp，可行走域由 stationAllows 分轴约束（见上方移动段）

    // 跳跃重力：不同星球不同重力感；落地后回 0，并触发落地缓冲下压。
    if (!grounded.current || airY.current > 0) {
      const gravity = WALK_GRAVITY[area]
      velY.current -= gravity * dt
      airY.current += velY.current * dt
      if (airY.current <= 0) {
        airY.current = 0
        grounded.current = true
        // §203 落地缓冲：触地瞬间的下沉量随落地速度增大（限幅）
        landDip.current = THREE.MathUtils.clamp(Math.abs(velY.current) * 1.6, 0.4, 1)
        velY.current = 0
      }
    }
    // B-plan ceilings: in a tunnel/cave the SDF roof must stop a jump before the
    // eye pokes through it. Surface jumps are unaffected (no ceiling -> null).
    if (area === 'luna' && airY.current > 0) {
      const baseY = groundHeightFor(area, local.current.x, local.current.z)
      const limit = digCeilingLimitY(local.current.x, local.current.z, baseY + airY.current)
      if (limit !== null) {
        const maxAir = Math.max(0, limit - baseY)
        if (airY.current > maxAir) {
          airY.current = maxAir
          if (velY.current > 0) velY.current = 0
        }
      }
    }
    if (landDip.current > 0) landDip.current = Math.max(0, landDip.current - dt * 4)

    const crouchDrop = crouch ? (area === 'luna' ? 0.62 : area === 'earth' ? 0.075 : 0.09) : 0
    const bobAmt = area === 'luna' ? 0.035 : area === 'earth' ? 0.004 : 0.006
    const bob = moving && grounded.current ? Math.sin(state.clock.elapsedTime * (sprint ? 12 : 8.5)) * bobAmt : 0
    // §203 落地下沉：sin 包络（0→峰→0，~0.25s），幅度按区域尺度不同
    const dip = Math.sin(Math.min(1, landDip.current) * Math.PI) * (area === 'luna' ? 0.05 : area === 'station' ? 0.014 : 0.006)
    const eye = EYE[area] - crouchDrop + airY.current + bob - dip
    let lookQ: THREE.Quaternion
    if (walkTmpEnabled) {
      tmpEuler.current.set(pitch.current, yaw.current, 0, 'YXZ')
      lookQ = tmpLookQ.current.setFromEuler(tmpEuler.current)
    } else {
      lookQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch.current, yaw.current, 0, 'YXZ'))
    }
    // 乘梯到站的 1.2s lerp 期间，相机由 StationArrivalBlend 独占写入；
    // 若这里照常写 FPS 原点，过渡机位会被每帧拉回，lerp 完全失效。
    if (!arrivalBlend.active) {
      if (area === 'earth') {
        const root = rootRef?.current
        if (!root) return
        const { anchor, q } = anchorFrame()
        const r = Math.hypot(local.current.x, local.current.z)
        const p = walkTmpEnabled
          ? tmpVecA.current.set(local.current.x, eye + sinkY(r), local.current.z).applyQuaternion(q).add(anchor)
          : new THREE.Vector3(local.current.x, eye + sinkY(r), local.current.z).applyQuaternion(q).add(anchor)
        root.localToWorld(p)
        camera.position.copy(p)
        const rootQ = walkTmpEnabled
          ? root.getWorldQuaternion(tmpRootQ.current)
          : root.getWorldQuaternion(new THREE.Quaternion())
        camera.quaternion.copy(rootQ.multiply(q).multiply(lookQ))
      } else {
        const x = local.current.x
        const z = local.current.z
        // Arm the SDF floor probe with the previous eye height. On the surface
        // this resolves to the same top height; inside a tunnel it resolves to
        // the tunnel floor instead of its roof.
        setWalkProbeY(
          area === 'luna' ? camera.getWorldPosition(tmpCamPos.current).y : null,
        )
        const groundY = groundHeightFor(area, x, z)
        const target = walkTmpEnabled
          ? tmpVecB.current.set(x, groundY + eye, z)
          : new THREE.Vector3(x, groundY + eye, z)
        const parent = camera.parent
        if (parent && parent !== scene) {
          // M2：月面相机仍挂在 PlayerController 的 player Group 下（主架构线所有权不动）。
          // 把世界目标点换算成父节点局部坐标再写入，避免局部/世界坐标系错位；
          // 朝向同样要消掉父节点旋转，否则鼠标 yaw 会叠加一个初始偏角。
          parent.updateWorldMatrix(true, false)
          parent.worldToLocal(target)
          const parentQ = walkTmpEnabled
            ? parent.getWorldQuaternion(tmpRootQ.current)
            : parent.getWorldQuaternion(new THREE.Quaternion())
          camera.quaternion.copy(parentQ.invert().multiply(lookQ))
        } else {
          camera.quaternion.copy(lookQ)
        }
        camera.position.copy(target)
        if (headlamp.current) {
          if (area === 'luna') {
            const eyeY = camera.getWorldPosition(tmpCamPos.current).y
            headlamp.current.intensity = eyeY < baseHeightAt(x, z) - 1.2 ? 5.2 : 0
          } else {
            headlamp.current.intensity = 0
          }
        }
      }
    }

    let closest: InteractionSpec | null = null
    let closestDistance = Infinity
    let facingCandidate: InteractionSpec | null = null
    let facingDistance = Infinity
    // 相机可能挂在 player Group 下：交互距离一律用世界坐标比较
    const camPos = camera.parent && camera.parent !== scene
      ? (walkTmpEnabled ? camera.getWorldPosition(tmpCamPos.current) : camera.getWorldPosition(new THREE.Vector3()))
      : camera.position
    // §245 视线优先：到站厅里电梯在背后、气闸在正前方时，原来会提示「背后的电梯」——
    // 玩家按 E 直接被送回地球。这里给「在视野锥内（约 ±70°）的交互」更高优先级，
    // 只有在视野内没有候选时才退回最近距离。
    const fwd = camera.getWorldDirection(tmpInteractFwd.current)
    for (const spec of INTERACTIONS[area]) {
      const p = walkTmpEnabled ? tmpInteract.current.set(...spec.position) : new THREE.Vector3(...spec.position)
      if (area === 'luna') p.y = getGroundHeight(p.x, p.z) + 1
      else if (area === 'station') p.y = EYE.station
      else if (area === 'port') p.y = EYE.port
      else {
        const root = rootRef?.current
        if (!root) continue
        const { anchor, q } = anchorFrame()
        p.applyQuaternion(q).add(anchor)
        root.localToWorld(p)
      }
      const d = camPos.distanceTo(p)
      if (d >= spec.range) continue
      const dot = d > 1e-4
        ? fwd.x * ((p.x - camPos.x) / d) + fwd.y * ((p.y - camPos.y) / d) + fwd.z * ((p.z - camPos.z) / d)
        : 1
      if (dot > 0.34 && d < facingDistance) {
        facingCandidate = spec
        facingDistance = d
      }
      if (d < closestDistance) {
        closest = spec
        closestDistance = d
      }
    }
    if (facingCandidate) {
      closest = facingCandidate
      const w = facingCandidate.position
      nearestWorld.current = [w[0], w[1], w[2]]
    } else if (!closest) {
      nearestWorld.current = null
    }
    // 世界坐标锚点（音源用）按最终选中的 spec 重算，避免「选中 A、音源在 B」
    if (closest) {
      const p = tmpInteract.current.set(...closest.position)
      if (area === 'station') p.y = EYE.station
      else if (area === 'luna') p.y = getGroundHeight(p.x, p.z) + 1
      else if (area === 'port') p.y = EYE.port
      else {
        const root = rootRef?.current
        if (root) {
          const { anchor, q } = anchorFrame()
          p.applyQuaternion(q).add(anchor)
          root.localToWorld(p)
        }
      }
      nearestWorld.current = [p.x, p.y, p.z]
    }
    nearest.current = closest
    const activeNotice =
      notice.current && notice.current.until > performance.now() ? notice.current.text : null
    let prompt: string | null = activeNotice
    if (!prompt && closest) {
      const ready = closest.id.startsWith('port-build-')
        ? portConstructionBus.isBuilt(closest.id.slice('port-build-'.length) as PortModuleId)
        : useGame.getState().doors[closest.id]
      prompt = `[E] ${ready ? closest.openLabel : closest.closedLabel}`
    }
    useGame.getState().setPlayerPrompt(prompt)
    if (walkTmpEnabled) {
      // P01：生产包不写探针窗口变量；仅 DEV 构建保留（e2e / 诊断脚本读取）
      if (import.meta.env.DEV) {
        const debug = window as unknown as { __playerPosition?: number[]; __playerNearest?: string | null }
        debug.__playerPosition = camera.getWorldPosition(tmpCamPos.current).toArray().map((n) => Number(n.toFixed(3)))
        debug.__playerNearest = closest?.id ?? null
      }
    } else {
      const debug = window as unknown as { __playerPosition?: number[]; __playerNearest?: string | null }
      debug.__playerPosition = camera.getWorldPosition(new THREE.Vector3()).toArray().map((n) => Number(n.toFixed(3)))
      debug.__playerNearest = closest?.id ?? null
    }

    // M2 DEV 探针：e2e 只读它，不做 DOM hack；生产构建由摇树移除
    if (import.meta.env.DEV) {
      const st = useGame.getState()
      const ground = groundHeightFor(area, local.current.x, local.current.z)
      ;(window as unknown as { __walk?: Record<string, unknown> }).__walk = {
        active: true,
        area,
        walkOnly,
        mode: st.cameraMode,
        owner: st.inputOwner,
        local: [Number(local.current.x.toFixed(3)), Number(local.current.z.toFixed(3))],
        world: camera.getWorldPosition(new THREE.Vector3()).toArray().map((n) => Number(n.toFixed(3))),
        ground: Number(ground.toFixed(4)),
        eye: Number(eye.toFixed(4)),
        expectedY: Number((ground + eye).toFixed(4)),
        fov: camera instanceof THREE.PerspectiveCamera ? camera.fov : null,
        yaw: Number(yaw.current.toFixed(4)),
        pitch: Number(pitch.current.toFixed(4)),
        blocked: blockedAt(area, local.current.x, local.current.z, ground),
      }
    }

    // ---- T5-04 空间音频：WALK 每帧只读发布 listener 位姿 ----
    // 不写场景对象、不进 zustand（相机位姿每帧变，进 store 会触发整棵 UI 重渲染）；
    // 音频层在播放瞬间才把这份位姿同步给 AudioContext.listener。
    if (useGame.getState().cameraMode === 'WALK') {
      const pos = camera.getWorldPosition(spatialPos.current)
      const dir = camera.getWorldDirection(spatialDir.current)
      const quat = camera.getWorldQuaternion(spatialQuat.current)
      const up = spatialUp.current.set(0, 1, 0).applyQuaternion(quat)
      audioSpatialBus.publishListener({
        active: true,
        position: [pos.x, pos.y, pos.z],
        forward: [dir.x, dir.y, dir.z],
        up: [up.x, up.y, up.z],
      })
      // §261 港区方位 HUD 的位姿源：世界 XZ + 水平朝向（Y 轴分量丢弃）
      walkPoseBus.publish({ x: pos.x, z: pos.z, forwardX: dir.x, forwardZ: dir.z })
    } else if (audioSpatialBus.isActive()) {
      audioSpatialBus.clearListener()
    }
  })

  return null
}
