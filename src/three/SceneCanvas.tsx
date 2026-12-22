import { type ReactNode, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { MapControls, OrbitControls, useProgress } from '@react-three/drei'
import PostFX from './PostFX'
import StationPrewarm from './StationPrewarm'
import CompileWindow from './boot/CompileWindow'
import CameraModeController from './CameraModeController'
import ScaleProbe from './ScaleProbe'
import PlayerBody from './PlayerBody'
import { useGame } from '../store/useStore'
import { beginScenePointer, cancelScenePointer, endScenePointer } from './sceneGesture'
import { bumpFrame, getBootTrace, markFirstFrame, markFirstMesh } from './boot/bootTrace'
import { lastPortBeatAt } from './portReady'
import AimInfoProbe from './AimInfoProbe'

/**
 * 渲染信息累积器：关闭 three 的每遍自动清零，改为每帧最先清零一次，
 * 让 EffectComposer 多 pass 的 Draw Call 全部计入当帧（性能审计探针用）。
 */
function InfoAccumulator() {
  const gl = useThree((s) => s.gl)
  /**
   * §259：three 默认 checkShaderErrors=true，每建一个 program 都会调
   * getProgramInfoLog/getShaderInfoLog —— 这两步会**同步等驱动把 shader 链完**，
   * 把「异步链接」变成主线程里 200–400ms 的硬等（CDP 采样里 getProgramInfoLog
   * 单帧占 572ms）。生产包不需要逐条日志，关掉后链接与后续绘制重叠。
   * DEV 保留，方便看真实编译错误。
   */
  useEffect(() => {
    if (!import.meta.env.DEV) gl.debug.checkShaderErrors = false
  }, [gl])
  useFrame(() => {
    gl.info.reset()
  }, -1000)
  return null
}

/**
 * P1-12 进局空窗探针：Canvas 首个 useFrame 写 firstFrameAt；场景树出现第一个
 * Mesh 写 firstMeshAt；frames 累计帧数。仅在玩家已点开始（clickAt 非空）后记录，
 * 避免展厅/空间站等直达视图污染进局时序。DEV-only 数据落 window.__bootTrace。
 */
function BootFrameProbe() {
  const scene = useThree((s) => s.scene)
  const frameFired = useRef(false)
  const meshFired = useRef(false)
  useFrame(() => {
    if (getBootTrace().clickAt == null) {
      // 回到标题屏后探针痕迹已清零，本会话的首帧/ref 标记一并复位，下一轮进局重新计时
      frameFired.current = false
      meshFired.current = false
      return
    }
    bumpFrame()
    if (!frameFired.current) {
      frameFired.current = true
      markFirstFrame()
    }
    if (!meshFired.current) {
      let found = false
      scene.traverse((o) => {
        if (!found && o.type === 'Mesh') found = true
      })
      if (found) {
        meshFired.current = true
        markFirstMesh()
      }
    }
  })
  return null
}

/**
 * DEV-only 自由相机钩子（C5 远景验收，2026-11-07）
 * ----------------------------------------------------------------
 * ORBIT 分支的 <OrbitControls> 没有 makeDefault，外部拿不到 controls 实例；
 * 单纯把 enabled 关掉后它仍会每帧用内部 spherical 重算位姿，页面脚本直接改
 * camera.position / lookAt 会被下一帧覆盖，所以之前拍不出远景。
 * 这里用 priority=0 的 useFrame，在渲染前最后一刻覆盖相机位姿
 * （drei OrbitControls 的 update 在 priority=-1，先于本钩子执行）→ 稳定接管。
 * 生产构建 import.meta.env.DEV=false，整块摇树移除，玩家侧零开销。
 *
 * 用法（验收脚本）：
 *   window.__c5FreeCam([0, 200, 120], [0, 0, 0], 50)  // 200m 高空俯瞰全基地
 *   window.__c5FreeCam([-30, 2, 70], [-52, 40, 22], 42) // 贴地仰视土星五号
 *   window.__c5FreeCamOff()                              // 交还控制权
 */
function DevFreeCamera() {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const rig = useRef<{ pos: [number, number, number]; look: [number, number, number] } | null>(null)

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as {
      __c5FreeCam?: (pos: [number, number, number], look: [number, number, number], fov?: number) => void
      __c5FreeCamOff?: () => void
    }
    w.__c5FreeCam = (pos, look, fov = 50) => {
      // 默认相机挂在带平移+旋转的 player Group 下（局部坐标），
      // lookAt 的父级补偿在近垂直俯视时会退化，导致朝向完全跑偏。
      // 验收期临时把相机 attach 到 scene：position / quaternion 直接就是世界值。
      // DEV-only，浏览器会话结束即还原，玩家侧零影响。
      if (camera.parent !== scene) scene.attach(camera)
      rig.current = { pos, look }
      const cam = camera as THREE.PerspectiveCamera
      cam.fov = fov
      cam.updateProjectionMatrix()
    }
    w.__c5FreeCamOff = () => { rig.current = null }
    return () => {
      delete w.__c5FreeCam
      delete w.__c5FreeCamOff
    }
  }, [camera, scene])

  useFrame(() => {
    if (!import.meta.env.DEV || !rig.current) return
    const { pos, look } = rig.current
    camera.position.set(pos[0], pos[1], pos[2])
    camera.lookAt(look[0], look[1], look[2])
    camera.updateMatrixWorld(true)
    ;(window as unknown as Record<string, unknown>).__c5CamState = {
      local: camera.position.toArray().map((v) => +v.toFixed(1)),
      world: camera.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(1)),
      parent: camera.parent?.name || camera.parent?.type || 'none',
    }
  })
  return null
}

/**
 * §166 Hero Shot「月面抬头见地球」相机 rig（AAA 报告 §8 唯一镜头要求）。
 * ----------------------------------------------------------------
 * 仿 DevFreeCamera 范式：useFrame 默认优先级 0，在 OrbitControls(-1) 之后覆盖位姿。
 * 仅当 cinematic.kind==='heroEarth' 时激活；置 cinematicCamera=true 让 OrbitControls
 * 让位（enabled={!cinematicCamera&&…}），演出结束（kind 变化）释放旗标并交还相机。
 * 不触碰 M1 CameraMode / 600ms 过渡 / pose 快照（ORBIT 下 CameraModeController 不写相机）。
 * 机位：贴地 y≈1.5 仰视 EarthSky 地球 [18,22,-78]，地球落于上半幅，前景月壤提供尺度参照。
 */
const HERO_POS = new THREE.Vector3(0, 1.5, 26)
// 注视点低于地球，使地球悬于上半幅、前景月壤入画（"抬头见地球悬在黑色天幕"构图）
const HERO_LOOK = new THREE.Vector3(18, 6, -78)
const HERO_MOVE_S = 2.2 // 抬头运镜时长（真实时间，帧率无关）
function HeroShotRig() {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const cinematic = useGame((s) => s.cinematic)
  const active = cinematic?.kind === 'heroEarth'
  const from = useRef<{ pos: THREE.Vector3; fov: number } | null>(null)
  const origParent = useRef<THREE.Object3D | null>(null)
  useEffect(() => {
    const st = useGame.getState()
    if (active) {
      st.setCinematicCamera(true)
      document.body.classList.add('hero-shot')
      // 相机默认挂在带平移的玩家 Group 下（局部坐标），attach 到 scene 使位姿=世界值
      origParent.current = camera.parent
      if (camera.parent !== scene) scene.attach(camera)
      from.current = { pos: camera.position.clone(), fov: (camera as THREE.PerspectiveCamera).fov }
    } else {
      from.current = null
      document.body.classList.remove('hero-shot')
      if (origParent.current && camera.parent === scene) origParent.current.attach(camera)
      origParent.current = null
      if (st.cinematicCamera) st.setCinematicCamera(false)
    }
  }, [active, camera, scene])
  useFrame(() => {
    if (!active || !cinematic || !from.current) return
    // 用真实时间 smoothstep，低帧率下也按时到位（不依赖每帧 delta 累积）
    const t = Math.min(1, (Date.now() - cinematic.startedAt) / 1000 / HERO_MOVE_S)
    const e = t * t * (3 - 2 * t)
    camera.position.lerpVectors(from.current.pos, HERO_POS, e)
    camera.lookAt(HERO_LOOK)
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = THREE.MathUtils.lerp(from.current.fov, 55, e)
    cam.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    if (import.meta.env.DEV) {
      ;(window as unknown as Record<string, unknown>).__hero = {
        e: +e.toFixed(3),
        y: +camera.position.y.toFixed(2),
        parent: camera.parent?.type ?? 'none',
      }
    }
  })
  return null
}

/**
 * 地球抵达运镜「深空推近」
 * ----------------------------------------------------------------
 * 每次切到地球宏观视图（SceneCanvas 以 key="earth" 重新挂载）时播放一次：
 * 相机从深空远景（长焦 fov 34）平滑推近到默认俯瞰机位 (0,8.8,30.5) / fov 50，
 * 让万机喷流地球在画面里由小变大"迎面而来"（地球占屏约 52%，构图上移 HUD 下方）。
 * 期间借 cinematicCamera 旗标让 OrbitControls / FocusCameraRig 停手；播完自动交还并恢复 fov=50。
 * 只在 started && ORBIT && 非第一人称 && 无电影演出时触发。
 */
const EARTH_ARRIVE_FROM = new THREE.Vector3(12, 30, 88)
const EARTH_ARRIVE_TO = new THREE.Vector3(0, 8.8, 30.5)
const EARTH_ARRIVE_LOOK = new THREE.Vector3(0, 1.25, 0)
const EARTH_ARRIVE_SECONDS = 3.2
const EARTH_ARRIVE_FOV_FROM = 34
const EARTH_ARRIVE_FOV_TO = 50
function EarthArrivalRig({ enabled }: { enabled: boolean }) {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const played = useRef(false)
  const done = useRef(false)
  const owned = useRef(false)
  const startAt = useRef(0)
  const alive = useRef(enabled)
  alive.current = enabled

  // 归还相机所有权：只在确实由本 rig 拉起 cinematicCamera 且无别的电影演出接管时才清
  const release = () => {
    if (!owned.current) return
    owned.current = false
    const s = useGame.getState()
    if (s.cinematicCamera && !s.cinematic) s.setCinematicCamera(false)
  }

  useEffect(() => {
    if (!enabled || played.current || done.current) return
    const st = useGame.getState()
    // 别的电影演出正在接管相机：让位，不抢
    if (st.cinematicCamera || st.cinematic) return
    played.current = true
    done.current = false
    owned.current = true
    startAt.current = performance.now()
    st.setCinematicCamera(true)
    if (camera.parent !== scene) scene.attach(camera)
    camera.position.copy(EARTH_ARRIVE_FROM)
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = EARTH_ARRIVE_FOV_FROM
    cam.updateProjectionMatrix()
    camera.lookAt(EARTH_ARRIVE_LOOK)
    return () => {
      // StrictMode 双挂载时允许重播；未播完就卸载/条件失效则归还相机
      played.current = false
      release()
    }
  }, [enabled, camera, scene])

  useFrame(() => {
    if (!played.current || done.current) return
    if (!alive.current) {
      done.current = true
      release()
      return
    }
    const t = Math.min(1, (performance.now() - startAt.current) / 1000 / EARTH_ARRIVE_SECONDS)
    // easeInOutCubic：起步缓、中段快、收尾稳
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    camera.position.lerpVectors(EARTH_ARRIVE_FROM, EARTH_ARRIVE_TO, e)
    camera.lookAt(EARTH_ARRIVE_LOOK)
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = THREE.MathUtils.lerp(EARTH_ARRIVE_FOV_FROM, EARTH_ARRIVE_FOV_TO, e)
    cam.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    if (t >= 1) {
      done.current = true
      release()
    }
  })
  return null
}

/** Canvas 外的加载提示（普通 DOM，避免 drei Html/Loader 的 portal 卸载竞争） */
function LoadingOverlay() {
  const { active } = useProgress()
  const playerMode = useGame((s) => s.playerMode)
  const elevatorRide = useGame((s) => s.elevatorRide)
  const view = useGame((s) => s.view)
  const planet = useGame((s) => s.planet)
  /**
   * §254 港区空窗：playerMode 已 true、但 1:1 岛体还没稳定出帧（贴图 suspend 会
   * 先挂后卸再挂，实测 3.5s → 4.2s 卸 → 10.7s 稳），这 6 秒里场景只剩深色兜底球。
   * 旧逻辑只要 playerMode 就隐藏提示，玩家看到的是「没有提示的深蓝屏」。
   * 判据用岛体的渲染心跳（500ms 无帧即视为不在画面上），比 effect 挂载标记稳。
   * 乘梯过场仍由专属 HUD 接管，不叠加居中字样。
   */
  // 地球地表空间已删除：地球永远只走轨道视角，不再等待港区渲染心跳。
  const inPort = false
  const [portAlive, setPortAlive] = useState(false)
  useEffect(() => {
    if (!inPort) {
      setPortAlive(false)
      return
    }
    /**
     * §259：岛体首编是 500–1100ms 的主线程长任务。旧逻辑「500ms 内有心跳就收遮罩」
     * 实测在 157–260ms 就把字收掉了，玩家随后看到 0.4–1s 的假死画面（遮罩没了、
     * 帧也不动）。改成按时间戳算「连续出帧时长」：
     * - 断了 >600ms：重新盖遮罩，连续计时清零；
     * - 连续出帧 ≥900ms：才收遮罩（期间任何一次断流都会把它按回去）。
     * 定时器在长任务里本身也会停摆，所以必须用「上拍时间 - 上次心跳」而不是拍数。
     */
    let steadySince = 0
    const tick = () => {
      const now = performance.now()
      const gap = now - lastPortBeatAt()
      if (gap > 600) {
        steadySince = 0
        setPortAlive(false)
        return
      }
      if (!steadySince) steadySince = now
      setPortAlive(now - steadySince >= 900)
    }
    tick()
    const timer = window.setInterval(tick, 150)
    return () => window.clearInterval(timer)
  }, [inPort])
  const portPending = inPort && !portAlive
  if (elevatorRide) return null
  // 地球只保留纯行星场景：地球本体首帧由换景白幕/场景探针接管，
  // 不再让 useProgress 的常驻挂起把「LOADING EARTH LINK」压在轨道视角上。
  if (planet === 'earth') return null
  // 旧行为：非第一人称时的全局加载提示；港区空窗单独用 portPending 兜。
  if (!portPending && (!active || playerMode)) return null
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
      <div
        className="text-accent text-xs tracking-[0.5em] whitespace-nowrap"
        style={{ textShadow: '0 0 10px #35e0ff' }}
      >
        {view === 'polar' ? 'LOADING AURORA OUTPOST…' : 'LOADING EARTH LINK…'}
      </div>
    </div>
  )
}

interface SceneCanvasProps {
  cameraPosition: [number, number, number]
  target: [number, number, number]
  minDistance: number
  maxDistance: number
  /** 经营指挥视角：右键平移 / 中键旋转 / 滚轮缩放，左键留给建造与选择 */
  mapStyle?: boolean
  /** 远裁剪面；月面外圈地形 2.4km + 天球地球 4.8km，需要 6000 */
  far?: number
  /**
   * 非 mapStyle 的 OrbitControls 是否允许接收输入（默认 true）。
   * 阶段 AG：建模展示馆「特写巡检」期间由 GalleryFocusRig 接管相机，传 false 让 OrbitControls 停手。
   */
  orbitEnabled?: boolean
  /**
   * 非 mapStyle 的 OrbitControls 是否注册为 R3F 默认 controls（makeDefault，默认 false）。
   * 阶段 AG：展示馆需要从渲染树内拿到 OrbitControls 实例（退出特写后同步 target / 清理阻尼再交还）。
   */
  orbitDefault?: boolean
  children: ReactNode
}

interface MapControlsLike {
  target: THREE.Vector3
  enabled: boolean
  enablePan: boolean
  enableRotate: boolean
  screenSpacePanning: boolean
  mouseButtons: { LEFT: unknown; MIDDLE: unknown; RIGHT: unknown }
  update: () => void
  dispose: () => void
}

/** MapControls 鼠标映射：左键禁用（防与建造点击冲突），右键平移，中键旋转。 */
function MapInputConfig() {
  const controls = useThree((s) => s.controls) as MapControlsLike | null
  useEffect(() => {
    if (!controls) return
    controls.mouseButtons.LEFT = null
    controls.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE
    controls.mouseButtons.RIGHT = THREE.MOUSE.PAN
    controls.enablePan = true
    controls.enableRotate = true
    controls.screenSpacePanning = true
    ;(window as unknown as { __r3controls?: MapControlsLike }).__r3controls = controls
    return () => {
      delete (window as unknown as { __r3controls?: MapControlsLike }).__r3controls
      // MapControls 组件自身的 effect cleanup 会调用 controls.dispose() 并解绑 DOM，
      // 这里不重复 dispose，避免 StrictMode 的 effect 重放导致监听器失效。
    }
  }, [controls])
  return null
}

/**
 * 点击建筑后的聚焦动画：保持当前观察距离，把 controls.target 与相机同步阻尼到
 * store.cameraTarget，视觉上就是镜头平滑飞向目标。聚焦期间暂禁用输入，避免抢控制权。
 */
function FocusCameraRig({ enabled }: { enabled: boolean }) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as MapControlsLike | null
  const target = useGame((s) => s.cameraTarget)
  const revision = useGame((s) => s.cameraFocusRevision)
  const lastRevision = useRef(revision)
  const animating = useRef(false)
  const desired = useRef(new THREE.Vector3(...target))

  useFrame((_, delta) => {
    if (!enabled) {
      lastRevision.current = revision
      animating.current = false
      return
    }
    if (!controls) return
    if (revision !== lastRevision.current) {
      lastRevision.current = revision
      desired.current.set(target[0], target[1], target[2])
      animating.current = true
      controls.enabled = false
    }
    if (!animating.current) return
    const step = 1 - Math.exp(-6.5 * Math.min(delta, 0.05))
    const current = controls.target
    const nextX = THREE.MathUtils.lerp(current.x, desired.current.x, step)
    const nextY = THREE.MathUtils.lerp(current.y, desired.current.y, step)
    const nextZ = THREE.MathUtils.lerp(current.z, desired.current.z, step)
    const move = new THREE.Vector3(nextX - current.x, nextY - current.y, nextZ - current.z)
    camera.position.add(move)
    current.set(nextX, nextY, nextZ)
    controls.update()
    if (Math.abs(nextX - desired.current.x) + Math.abs(nextY - desired.current.y) + Math.abs(nextZ - desired.current.z) < 0.01) {
      animating.current = false
      controls.enabled = true
    }
  })
  return null
}

/** 捕获画布鼠标手势，区分点击与拖拽（R3F onClick 前由场景处理器调用守卫）。 */
function SceneGestureInput() {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const canvas = gl.domElement
    const onDown = (e: PointerEvent) => beginScenePointer(e.clientX, e.clientY, e.button)
    const onUp = (e: PointerEvent) => endScenePointer(e.clientX, e.clientY)
    const onCancel = () => cancelScenePointer()
    canvas.addEventListener('pointerdown', onDown)
    // capture 阶段先于 R3F 的 pointerup→click 派发，保证拖拽判定先生效。
    window.addEventListener('pointerup', onUp, true)
    window.addEventListener('pointercancel', onCancel, true)
    return () => {
      canvas.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp, true)
      window.removeEventListener('pointercancel', onCancel, true)
    }
  }, [gl])
  return null
}

/** R3F 画布外壳：深空底 + 轨道控制器（限制不翻到地下） */
/**
 * §248 俯瞰相机必须活在世界坐标系里
 * ----------------------------------------------------------------
 * 第一人称期间相机被 add 到 player Group 下（局部坐标）。退出行走 / 换星之后，
 * 如果没人把它挂回 scene 根，OrbitControls 仍然按「camera.position 就是世界坐标」
 * 解算球面机位，实际却写在 player Group 的局部系里 —— 地球场景表现为
 * 相机停在港区落地眼高 (世界 ≈(-2.5,1.9,7.8)，地球半径 8)，整屏埋在球体里全黑。
 * 这里守住一条不变量：只要不是第一人称 / 演出接管，相机就挂在 scene 根。
 * attach 保留世界位姿，不会让玩家看到跳变；随后 OrbitControls 的 minDistance
 * 会把它推到球体之外，恢复正常俯瞰。
 */
function OrbitCameraRoot({ enabled }: { enabled: boolean }) {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  // 用 useFrame 而不是 useEffect：第一人称控制器即使在 playerMode=false 之后
  // 仍可能有帧把相机 add 回 player Group，只在状态跳变时挂一次会被下一帧覆盖。
  useFrame(() => {
    if (!enabled) return
    if (camera.parent && camera.parent !== scene) scene.attach(camera)
  })
  return null
}

export default function SceneCanvas({ cameraPosition, target, minDistance, maxDistance, mapStyle = false, far = 1200, orbitEnabled = true, orbitDefault = false, children }: SceneCanvasProps) {
  const playerMode = useGame((s) => s.playerMode)
  const planet = useGame((s) => s.planet)
  const view = useGame((s) => s.view)
  /** 标题屏是不透明片头（自带 CSS 地球/星空），背后的 3D 场景不可见：
      仅「game 视图 + 未开局」停帧，档案/极地/空间站等独立视图仍要正常渲染。 */
  const started = useGame((s) => s.started)
  const cameraMode = useGame((s) => s.cameraMode)
  const gameState = useGame((s) => s.gameState)
  const cameraTarget = useGame((s) => s.cameraTarget)
  /** 演出接管相机期间必须让 Orbit/MapControls 停手，否则两边每帧互写位姿 */
  const cinematicCamera = useGame((s) => s.cinematicCamera)
  /** M1：WALK / TRANSITION 期间同源禁用 OrbitControls，并供 DEV 探针断言 */
  const orbitControlsEnabled = useGame((s) => s.orbitControlsEnabled)
  const macro = gameState === 'MACRO'
  /**
   * 出图模式（URL 带 `?capture`）：开启 `preserveDrawingBuffer`。
   * 不开的话，`page.screenshot()` 在重场景下会抓到**空帧** —— 画面整片白，
   * 而 HUD（DOM）依然清晰，非常像"场景过曝"，实际是合成器没拿到 canvas 那一帧。
   * 只给出图会话开：它会让浏览器每帧多一次拷贝，玩家侧不需要付这个代价。
   */
  const captureMode =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('capture')
  /**
   * 阶段 AJ：建模展示馆「拍照模式」需要随时把当前 WebGL 帧导出为 PNG（canvas.toBlob）。
   * 因此 gallery 视图恒开 preserveDrawingBuffer（仅此视图；其余场景仍只在 ?capture 出图会话开启）。
   */
  const preserveDrawingBuffer = captureMode || view === 'gallery'
  // A2 画质分档：dpr 上限随档位走（high 1.5 / medium·auto 1.25 / low 1.0）
  const fxQuality = useGame((s) => s.fxQuality)
  const dprBase: [number, number] =
    fxQuality === 'low' ? [0.75, 1] : fxQuality === 'high' ? [1, 1.5] : [1, 1.25]
  /**
   * §CF 画面质量：高画质档给三条 multisampling=0 的宏观管线（月面 / 地球轨道 / 极地）加 1.25× 线性超采样（SSAA）：
   *   dpr = min(devicePixelRatio × 1.25, 2)。1706×1067 CSS @ 1.5× 屏：原生 2559×1600 → 超采样 3198×2000 渲染、
   *   由浏览器下采样回 2559×1600 —— 给没有 MSAA 的管线补等效 1.56× 像素采样，在 SMAA 之后再收一档阶梯与细杆闪烁。
   *   站内 / 展示馆 / 港区原本走 4× MSAA，且站内 2560×1600 实测已 ~50fps，保持原 dpr 不加采样。
   *   R3F 的 dpr 只会把 devicePixelRatio 夹到 [min,max] 而不会乘系数，所以这里直接算成数值 dpr 传入。
   */
  const ssaaView = view === 'polar' || (view === 'game' && (planet === 'luna' || planet === 'earth'))
  const ssaaDpr =
    fxQuality === 'high' && ssaaView && typeof window !== 'undefined'
      ? Math.min((window.devicePixelRatio || 1) * 1.25, 2)
      : 0
  /** §254 升空段降采样：离塔后是速度镜头，把 dpr 压到 1 换 1.5× 填充率（BOARDING 不动）。 */
  const flightCloak =
    gameState === 'ROCKET_FLIGHT' ||
    gameState === 'ROCKET_COCKPIT' ||
    gameState === 'ROCKET_APPROACH' ||
    gameState === 'ROCKET_DOCKING' ||
    gameState === 'SCENE_TRANSITION'
  const dpr: number | [number, number] = flightCloak ? [1, 1] : ssaaDpr > 0 ? ssaaDpr : dprBase
  /**
   * §BE 到站预热窗口：坐火箭去空间站时，交会段切入（被交会白闪盖住）→ 对接段 → 换景白幕，
   * 由 `<StationPrewarm/>` 在游离场景里把站内 ~39 个着色器程序异步编完；
   * 到站 `FPS_ACTIVE`（releaseArrival 清 rocketRoute）才卸载 —— 真实站内材质此时已持引用。
   */
  const prewarmStation = useGame(
    (s) =>
      s.rocketRoute === 'luna-station' &&
      (s.gameState === 'ROCKET_APPROACH' || s.gameState === 'ROCKET_DOCKING' || s.gameState === 'SCENE_TRANSITION'),
  )
  return (
    <div className="absolute inset-0 z-0">
      <Canvas
        // far 默认 1200：座舱段 500m 高空俯视，远景月面盘铺到 1100 才不被裁圆
        camera={{ position: cameraPosition, fov: 50, near: 0.02, far }}
        frameloop={view === 'game' && !started ? 'never' : 'always'}
        dpr={dpr}
        shadows="percentage"
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer }}
        onCreated={({ gl, camera, scene }) => {
          gl.toneMappingExposure = 1.18
          gl.info.autoReset = false
          // 地球专属补光层（EarthSky 的 layer 1）
          camera.layers.enable(1)
          // 调试钩子（截图/性能脚本读取）：只在 dev 构建里挂载，生产包内整块被摇掉
          {
            // §202b release 也挂载（桌面诊断需要；只读引用零开销）
            ;(window as unknown as { __r3scene: THREE.Scene }).__r3scene = scene
            ;(window as unknown as { __r3camera: THREE.Camera }).__r3camera = camera
            // §255 诊断：着色器/贴图取证需要读 renderer.properties（只读引用）
            ;(window as unknown as { __r3gl: THREE.WebGLRenderer }).__r3gl = gl
            ;(window as unknown as { __THREE: typeof THREE }).__THREE = THREE
            // 性能审计探针：Draw Call / 三角形 / 几何与贴图数（截图脚本读取）
            ;(window as unknown as { __r3info?: () => { calls: number; triangles: number; geometries: number; textures: number } }).__r3info = () => ({
              calls: gl.info.render.calls,
              triangles: gl.info.render.triangles,
              geometries: gl.info.memory.geometries,
              textures: gl.info.memory.textures,
            })
            // 调试用：把世界坐标投影到屏幕像素（视口 1600x900）
            ;(window as unknown as { __project: (x: number, y: number, z: number) => { x: number; y: number } }).__project = (x, y, z) => {
              const v = new THREE.Vector3(x, y, z).project(camera)
              return { x: Math.round((v.x * 0.5 + 0.5) * 1600), y: Math.round((-v.y * 0.5 + 0.5) * 900) }
            }
          }
        }}
      >
        <color attach="background" args={['#03050a']} />
        {children}
        {/* 电影级后期（仅游戏视图：Bloom/GodRays/冷色调/扫描线，见 PostFX.tsx） */}
        <PostFX />
        {/* §BE 到站预热门户（游离场景，不进宿主场景图；仅坐火箭去空间站的交会/对接/换景期挂载） */}
        {prewarmStation ? <StationPrewarm /> : null}
        {/* §BE-2 换景白幕编译窗口：整屏白幕期关掉同步着色器错误检查（见 CompileWindow.tsx） */}
        <CompileWindow active={gameState === 'SCENE_TRANSITION'} />
        <CameraModeController />
        {/* 只在**地球宏观俯瞰**这一种组合下守不变量（缺陷也只在这里出现）：
            必须同时 gameState==='ORBIT' —— 港区第一人称在 cameraMode='ORBIT' 下
            也会跑（earthWalkFallback），只看 cameraMode 会误伤玩家相机所有权。 */}
        <OrbitCameraRoot
          enabled={
            !playerMode && !cinematicCamera && cameraMode === 'ORBIT' &&
            gameState !== 'FPS_ACTIVE' && gameState !== 'FPS_BUILD' &&
            view === 'game' && planet === 'earth'
          }
        />
        {/* §196 B2 尺度契约探针：window.__angleProbe（URL ?scaleProbe 时附加实时读数叠加层） */}
        <ScaleProbe />
        {/* D / B2：玩家身体（月面 1:1 WALK 时的第一人称全身感知，自带 Suspense）。
            条件挂载：ORBIT / 宏观视角不加载 1.28MB 人形，也不跑每帧位姿更新。 */}
        {/* §202c 地球港区 1:1 同样显示宇航服身体（walkMode 仅覆盖月面/站内） */}
        {/* §259：不再等 WALK 才挂载——月面按 V 前本体不在场景里，宇航服与细节件的
            8 个 program 只能等首次入画现编，实测 TRANSITION 定格 553+446ms。
            改为进局即挂载（隐藏态 useFrame 首行就 return），让 PlayerBody 在空闲期预热。 */}
        {playerMode ? <PlayerBody /> : null}
        <InfoAccumulator />
        {/* 准星信息探测：步行态每 120ms 找准星所指建筑，写 store.aimInfo（只读相机，不接管输入） */}
        <AimInfoProbe />
        <BootFrameProbe />
        {/* DEV-only：远景验收用的自由相机钩子，生产构建摇树移除 */}
        <DevFreeCamera />
        {/* §166 Hero Shot：月面抬头见地球（经 cinematicCamera 旗标互斥） */}
        <HeroShotRig />
        {/* 地球抵达运镜：切到地球宏观视图时深空推近一次 */}
        <EarthArrivalRig
          enabled={
            planet === 'earth' && started && view === 'game' && gameState !== 'CINEMATIC' && gameState !== 'SCENE_TRANSITION'
          }
        />
        <SceneGestureInput />
        {macro ? (
          <>
            <MapControls
              makeDefault
              enabled={!cinematicCamera && orbitControlsEnabled}
              target={cameraTarget}
              enablePan
              enableRotate
              enableDamping
              dampingFactor={0.08}
              minDistance={minDistance}
              maxDistance={maxDistance}
              minPolarAngle={0.15}
              maxPolarAngle={1.38}
              screenSpacePanning
            />
            <MapInputConfig />
          </>
        ) : !playerMode ? (
          mapStyle ? (
            <>
              <MapControls
                makeDefault
                enabled={!cinematicCamera && orbitControlsEnabled}
                target={target}
                enablePan
                enableRotate
                enableDamping
                dampingFactor={0.08}
                minDistance={minDistance}
                maxDistance={maxDistance}
                minPolarAngle={0.15}
                maxPolarAngle={1.46}
                screenSpacePanning
              />
              <MapInputConfig />
            </>
          ) : (
            <OrbitControls
              makeDefault={orbitDefault}
              enabled={orbitEnabled && !cinematicCamera && orbitControlsEnabled}
              target={target}
              enablePan={false}
              enableDamping
              dampingFactor={0.08}
              minDistance={minDistance}
              maxDistance={maxDistance}
              maxPolarAngle={1.46}
            />
          )
        ) : null}
        <FocusCameraRig enabled={mapStyle && !playerMode && !macro && !cinematicCamera} />
      </Canvas>
      <LoadingOverlay />
    </div>
  )
}
