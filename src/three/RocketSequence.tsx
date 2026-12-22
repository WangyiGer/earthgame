/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
import { useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { LUNA_ROCKET_POS, rocketLiftAt } from './lunarLaunch'
import { heightAt } from './terrainMath'
import {
  BOARD_DURATION,
  FLIGHT_DURATION,
  TRANSITION_HOLD,
  launchClock,
} from './rocketTimeline'
import { SEP_CLEAR, SEP_IGNITE, SEP_PREP, sepShake } from './rocket/separation'
import { COCKPIT_MOUNT, cockpitReady } from './rocket/cockpit'
import { resetApproach } from './rocket/approach'
import { RETURN_HANDOFF_OFFSET } from './rocket/returnDescent'

const tmpInter = new THREE.Vector3()
const tmpPos = new THREE.Vector3()
const tmpTarget = new THREE.Vector3()
const tmpQuat = new THREE.Quaternion()
const tmpWide = new THREE.Vector3()
const tmpWideQuat = new THREE.Quaternion()
const tmpSeat = new THREE.Vector3()
const tmpStage2 = new THREE.Vector3()
const tmpAxis = new THREE.Vector3()
const tmpBodyQuat = new THREE.Quaternion()
const lookMatrix = new THREE.Matrix4()
const rollQuat = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)

/**
 * 级间段侧位机位偏移。
 * 距离必须按"整箭纵向 10.5 单位 ÷ 2·tan(fov/2)"反推：
 * fov 58° 下 11 单位的视高只有 12.2 单位，箭体正好顶满画幅 → 整流罩与逃逸塔被切边。
 * 16 单位视高 17.8 单位，箭体占画幅约 60%，上下都留出余量。
 */
const SIDE_OFFSET = new THREE.Vector3(13.8, -0.2, 8.2)
/**
 * 倒车视角机位偏移。
 * 原方案把机位挂在"二级喷口正下方"，但真空尾焰是朝下喷的：
 * 机位一旦低于喷口，那团尾焰就横在镜头与一级之间，画面被紫色喇叭糊住。
 * 改为"侧后上方跟拍坠落的一级"——两级间隙、一级反推、二级喷口同时入画，
 * 且尾焰朝画面外喷，不会挡住主体。
 */
const CHASE_OFFSET = new THREE.Vector3(14.5, 6.2, 8.5)

/**
 * 相机朝向：必须用 Matrix4.lookAt（-Z 指向目标）。
 * 直接 Object3D.lookAt 对普通对象是 +Z 朝目标，复制给相机会正好反 180°。
 */
function lookQuaternion(eye: THREE.Vector3, target: THREE.Vector3, out: THREE.Quaternion, roll = 0): THREE.Quaternion {
  lookMatrix.lookAt(eye, target, UP)
  out.setFromRotationMatrix(lookMatrix)
  if (roll !== 0) {
    rollQuat.setFromAxisAngle(Z_AXIS, roll)
    out.multiply(rollQuat)
  }
  return out
}

/**
 * §CK FLIGHT → COCKPIT 移交（返航）：把相机放到返航舞台座椅（`CockpitMount`）前上方
 * `RETURN_HANDOFF_OFFSET` 处、朝向 = 座椅朝向。下一帧 `CockpitView.enter()` 走
 * `seat.attach(camera)`（保持世界变换 → 画面不跳），再用 1.25 s 把这段偏移收敛到落座。
 * 找不到座椅节点（舞台未挂载）就什么都不做，相机停在 FLIGHT 末帧，白闪后仍由座舱接管。
 */
function handoffToReturnCockpit(camera: THREE.Camera, scene: THREE.Scene): void {
  const mount = scene.getObjectByName(COCKPIT_MOUNT)
  if (!mount) return
  mount.getWorldPosition(tmpSeat)
  mount.getWorldQuaternion(tmpQuat)
  tmpPos
    .set(RETURN_HANDOFF_OFFSET[0], RETURN_HANDOFF_OFFSET[1], RETURN_HANDOFF_OFFSET[2])
    .applyQuaternion(tmpQuat)
    .add(tmpSeat)
  camera.position.copy(tmpPos)
  camera.quaternion.copy(tmpQuat)
}

/** 空间站/地球登舰运镜：先贴近气闸，再向舷窗外的地球推进。 */
export const SHUTTLE_BOARD_POS = new THREE.Vector3(3.02, 0.3, 0.06)
export const SHUTTLE_BOARD_LOOK = new THREE.Vector3(3.45, 0.26, 0)
export const SHUTTLE_FLIGHT_POS = new THREE.Vector3(-5.2, 1.5, -1.7)
export const SHUTTLE_FLIGHT_LOOK = new THREE.Vector3(-14, 2.2, -6)

type Phase = 0 | 1 | 2 | 3 | 4

interface RocketSequenceProps {
  /** 可升空载具根节点；提供后相机在发射场外侧跟随其高度外撤，不再读模型内挂载点 */
  vessel?: React.RefObject<THREE.Group | null>
  /** rocket：跟随实体火箭；shuttle：舱内固定运镜（空间站） */
  style?: 'rocket' | 'shuttle'
}

/**
 * ROCKET_BOARDING → ROCKET_FLIGHT →（ROCKET_COCKPIT）→ SCENE_TRANSITION 的相机导演。
 * ---------------------------------------------------------------
 * · 登舰：相机从玩家 Group 摘下（scene.attach 保持世界变换），
 *   1.5s 内用 smoothstep 插值位置 + 四元数 slerp 撤到发射场外侧的第三视角观看点。
 * · 飞行：机位随箭体高度向后/向外撤退，箭体与发射台同框；分离后按二级真实高度取角平分线。
 * · 移交：高度/时间命中判据后切 ROCKET_COCKPIT，相机交给 CockpitView
 *   （本组件立刻停手，绝不和座舱抢 camera.position）。
 * · 过渡：置 SCENE_TRANSITION，0.6s 后 commitArrival 切场景；
 *   遮罩由 UI 层负责，3D 侧在遮罩下停止驱动相机。
 * · §CK 返航（station-luna）：FLIGHT 结束不直切白幕 —— 移交返航舞台的座舱
 *   （CockpitView / 进近状态机 / 舱外着陆机位，详见 rocket/ReturnStage.tsx），
 *   对接完成后同样由 ReturnStage 置 SCENE_TRANSITION，本组件 phase 4 收尾。
 */
export default function RocketSequence({ vessel, style = 'rocket' }: RocketSequenceProps) {
  const { camera, scene } = useThree()
  const t0 = useRef<number | null>(null)
  const phase = useRef<Phase>(0)
  const committed = useRef(false)
  const transitionAt = useRef(0)
  const startPos = useRef(new THREE.Vector3())
  const startQuat = useRef(new THREE.Quaternion())

  useLayoutEffect(() => {
    return () => {
      launchClock.t0 = null
      launchClock.cut = null
    }
  }, [])

  useFrame((state, delta) => {
    const game = useGame.getState()

    // 1) 检测登舰起点：接管相机，记录过渡起始姿态
    if (game.gameState === 'ROCKET_BOARDING' && phase.current === 0) {
      phase.current = 1
      committed.current = false
      t0.current = state.clock.elapsedTime
      launchClock.t0 = t0.current
      launchClock.cut = null
      // §BK 新一趟飞行从干净的交会状态机开始（上一趟对接完残留在 'docked'）
      resetApproach()
      camera.getWorldPosition(startPos.current)
      camera.getWorldQuaternion(startQuat.current)
      // attach 保留世界变换：视觉上没有任何跳变，之后才由插值拉到挂载点。
      scene.attach(camera)
      if (document.pointerLockElement) document.exitPointerLock()
    }

    if (phase.current === 0 || t0.current === null) return

    const el = state.clock.elapsedTime - t0.current
    // 低帧率下把 dt 夹到 0.05 会让阻尼永远追不上：目标每帧跳 2-3 单位，
    // 相机却按 0.05 秒收敛，画面里就是相机一直落后于火箭。夹到 0.25 兼容 4fps 取帧。
    const dt = Math.min(delta, 0.25)
    // §BB：真卡顿（单帧 >0.45s，如首编/换景）时这一帧的 `el` 已经跨过 1-2 个
    // 运镜段，阻尼系数必须给到 1 直接落位，否则相机会在之后的十几帧里
    // 追着已经跑远的箭体"慢慢滑"，读作镜头与火箭脱节。
    const stall = delta > 0.45
    const kOf = (rate: number) => (stall ? 1 : Math.min(0.9, 1 - Math.exp(-rate * dt)))

    // 2) 状态推进（每个状态只写一次）
    if (phase.current === 1 && el >= BOARD_DURATION) {
      phase.current = 2
      game.setGameState('ROCKET_FLIGHT')
    } else if (phase.current === 2 && style === 'shuttle' && el >= BOARD_DURATION + FLIGHT_DURATION) {
      if (game.rocketRoute === 'station-luna') {
        // §CK 返航（站内月港 → 月面基地）：与月面去程同构 —— FLIGHT 结束后移交座舱，
        // 由 ReturnStage 的 CockpitView 接管（座舱 12 s → 进近 → 舱外着陆机位 → 白幕）。
        // 其余 shuttle 路线（earth-luna 等没有月面着陆舞台）保持 FLIGHT → 白幕直切。
        phase.current = 4
        handoffToReturnCockpit(camera, scene)
        game.setGameState('ROCKET_COCKPIT')
      } else {
        phase.current = 3
        transitionAt.current = el
        game.setGameState('SCENE_TRANSITION')
      }
    } else if (phase.current === 4 && game.gameState === 'SCENE_TRANSITION') {
      // 座舱 / 交会 / 对接都已走完（由 DockingCamera 收尾）：进白场换景。
      // 注意判据只能是 SCENE_TRANSITION —— 若写成"不等于 ROCKET_COCKPIT"，
      // 移交到 APPROACH 的那一帧就会被误判成"座舱结束"，相机被提前挂起。
      phase.current = 3
      transitionAt.current = el
    } else if (
      phase.current === 3 &&
      !committed.current &&
      el >= transitionAt.current + TRANSITION_HOLD
    ) {
      committed.current = true
      game.commitArrival(game.rocketRoute ?? 'luna-station')
      return
    }

    // 遮罩已完全盖住画面：冻结机位，等 React 换场景。
    if (phase.current === 3) return
    // 座舱段：相机父节点是舱内座椅，本组件一律不再写 camera
    if (phase.current === 4) return

    /** 视场角：整体收敛用阻尼，分离瞬间靠 sepShake 叠一个"瞬间拉宽"的过冲 */
    const setFov = (target: number, lambda = 8) => {
      if (!(camera instanceof THREE.PerspectiveCamera)) return
      camera.fov = stall ? target : THREE.MathUtils.damp(camera.fov, target, lambda, dt)
      camera.updateProjectionMatrix()
    }

    const boardP = THREE.MathUtils.clamp(el / BOARD_DURATION, 0, 1)
    const ease = THREE.MathUtils.smoothstep(boardP, 0, 1)

    if (style === 'shuttle') {
      if (boardP < 1) {
        camera.position.copy(startPos.current).lerp(SHUTTLE_BOARD_POS, ease)
        lookQuaternion(camera.position, SHUTTLE_BOARD_LOOK, tmpQuat)
        camera.quaternion.copy(startQuat.current).slerp(tmpQuat, ease)
      } else {
        const fp = THREE.MathUtils.clamp((el - BOARD_DURATION) / FLIGHT_DURATION, 0, 1)
        const fe = THREE.MathUtils.smoothstep(fp, 0, 1)
        camera.position.copy(SHUTTLE_BOARD_POS).lerp(SHUTTLE_FLIGHT_POS, fe)
        lookQuaternion(camera.position, SHUTTLE_FLIGHT_LOOK, tmpQuat, (Math.random() - 0.5) * 0.008)
        camera.quaternion.copy(tmpQuat)
      }
      setFov(58, 6)
      return
    }

    // 3) 火箭：第三视角宽景。机位不再挂进模型内部，而是留在发射场外侧，
    //    随高度向后/向外撤退，让"箭体上升 + 发射台缩小"同时留在画面里。
    const rocket = vessel?.current ?? null
    const interNode = rocket?.getObjectByName('interstage') ?? null
    const [bx, by, bz] = LUNA_ROCKET_POS
    if (interNode) interNode.getWorldPosition(tmpInter)
    else tmpInter.set(bx, by + 4.86, bz)

    const ft = el - BOARD_DURATION
    const lift = rocketLiftAt(ft)
    const shake = sepShake(ft)

    // 宽景机位：水平距离随高度线性外撤、垂直只缓慢抬升。
    // 这样火箭越飞越高、发射台越缩越小，两个主体始终同框；
    // 如果像旧机位那样贴在箭体上，背景只会剩天空，读不出"离地"。
    const stage2Marker = rocket?.getObjectByName('rl2_marker') ?? null
    if (stage2Marker) stage2Marker.getWorldPosition(tmpStage2)
    else tmpStage2.set(bx, by + 0.1 + lift + 6.0, bz)

    const h = 14.0 + lift * 1.2
    const camX = bx + h * 0.72
    const camZ = bz + h * 0.72
    const camY = Math.max(by + 3.2 + lift * 0.24, heightAt(camX, camZ) + 2.6)
    tmpWide.set(camX, camY, camZ)

    // 视线取"发射台"和"二级箭体"在画面里的角平分线：
    // 分离后二级被 `stage2Boost` 额外抬高，如果还按一级弹道取目标，
    // 二级会从画面上沿飞出去（实测 ft≈8.8 时 bbox 已到 -172px）。
    // §BD 俯仰程序后箭体带下程水平位移：瞄准点沿「发射台 → 二级」水平方向
    // 取 0.75（无位移时退化为台位竖直线，与原逻辑逐像素一致），机位仍钉在发射场。
    const aimX = bx + (tmpStage2.x - bx) * 0.75
    const aimZ = bz + (tmpStage2.z - bz) * 0.75
    const horiz = Math.max(1, Math.hypot(camX - aimX, camZ - aimZ))
    const aPad = Math.atan2(by - camY, horiz)
    const aShip = Math.atan2(tmpStage2.y - camY, horiz)
    // §BB 升空宽景（ft<SEP_PREP）：视线从角平分线改为「偏向箭体 0.75」——
    // 实拍 014/047 里箭头顶部被上遮幅切掉（也压在 LUNA ASCENT 标题上）。
    // 偏向箭体后整箭（含整流罩尖）落在标题下方，发射台落在下沿；焦段下限 56→58。
    const lookY = camY + Math.tan(aPad * 0.25 + aShip * 0.75) * horiz
    tmpTarget.set(aimX, lookY, aimZ)
    lookQuaternion(tmpWide, tmpTarget, tmpWideQuat, (Math.random() - 0.5) * 0.002)

    if (boardP < 1) {
      // 登舰过渡：从玩家第一人称机位平滑撤到发射场外侧的观看点。
      camera.position.copy(startPos.current).lerp(tmpWide, ease)
      camera.quaternion.copy(startQuat.current).slerp(tmpWideQuat, ease)
      setFov(56, 6)
      return
    }

    // ---- 控制权移交 ----
    // 判据命中这一帧把相机挪到舱外入口近处（不是直接瞬移到座椅），
    // 下一帧 CockpitView 的 1.25s 落座过渡只飞最后两米；UI 层同时闪一层白，
    // 把"远景切舱内"的硬切藏掉。`cut` 钉在当刻，位移转入滑行。
    if (cockpitReady(lift, ft)) {
      launchClock.cut = ft
      phase.current = 4
      const seat = rocket?.getObjectByName('CockpitMount') ?? null
      if (seat) {
        seat.getWorldPosition(tmpSeat)
        camera.position.set(tmpSeat.x + 1.8, tmpSeat.y + 0.9, tmpSeat.z + 2.2)
        lookQuaternion(camera.position, tmpSeat, tmpQuat)
        camera.quaternion.copy(tmpQuat)
      }
      game.setGameState('ROCKET_COCKPIT')
      return
    }

    // ---- 四段运镜 ----
    // §BD 箭体纵轴（世界系）：有了俯仰程序，箭体不再沿世界 +Y ——
    // 分离追拍与回拉跟拍的瞄准点上抬方向必须沿**箭体轴**，
    // 否则箭体绕着世界 UP 算出来的中心线一侧甩出画外。
    if (rocket) rocket.getWorldQuaternion(tmpBodyQuat)
    else tmpBodyQuat.identity()
    tmpAxis.copy(UP).applyQuaternion(tmpBodyQuat)

    // ① 宽景升空（点火 → T-2）：低机位、远距离，箭体与发射台同框。
    // ② 级间段侧位（T-2 → T+0.5）：切近，交代分离结构。
    // ③ 倒车视角（T+0.5 → 分离清空）：看一级熄火、翻滚着坠回月面。
    // ④ 宽景回拉（分离清空后）：镜头退回外侧，继续看着二级把月面甩远。
    if (ft < SEP_PREP) {
      const k = kOf(6.5)
      camera.position.lerp(tmpWide, k)
      camera.quaternion.slerp(tmpWideQuat, k)
      setFov(Math.min(86, Math.max(58, Math.abs(aShip - aPad) * 57.3 + 16)), 5)
    } else if (ft < SEP_IGNITE) {
      tmpPos.copy(tmpInter).add(SIDE_OFFSET)
      lookQuaternion(tmpPos, tmpInter, tmpQuat)
      // 切换机位的前 0.9s 用更软的阻尼滑过去，避免从宽景"瞬移"到侧面
      const k = kOf(ft < SEP_PREP + 0.9 ? 3.0 : 8.0)
      camera.position.lerp(tmpPos, k)
      camera.quaternion.slerp(tmpQuat, k)
      setFov(58 + 2.2 * shake, 10)
    } else if (ft < SEP_CLEAR + 0.35) {
      // 跟拍坠落的一级：锚点取一级的级间段而不是二级喷口，
      // 这样间隙从 0 拉到 15 单位的过程中，一级始终稳在画面中心，二级从上方退出去。
      tmpPos.copy(tmpInter).add(CHASE_OFFSET)
      tmpTarget.copy(tmpInter).addScaledVector(tmpAxis, 3.2)
      lookQuaternion(tmpPos, tmpTarget, tmpQuat)
      const k = kOf(ft < SEP_CLEAR ? 12 : 9)
      camera.position.lerp(tmpPos, k)
      camera.quaternion.slerp(tmpQuat, k)
      setFov(62 + 2.2 * shake, 10)
    } else {
      // §BB ④ 回拉跟拍（重做）：旧版退回"发射台+二级同框"的大宽景 —— 实测箭体只剩
      // ~50px、贴在 HUD 标题下方，基地大而火箭小，主次失衡。
      // 现在改成真实发射直播的"跟踪机位"：机位挂在二级侧后下方随高度一起升，
      // 视线钉死箭体（贴中心），月面与发射台自然沉到画幅下方/出画 = 把月面甩远。
      // 机位过渡仍走阻尼（0.6s 甩镜接住二级），不是硬切；焦段收到 44° 让箭体读得出细节。
      const since = Math.max(0, ft - (SEP_CLEAR + 0.35))
      const D = 30 + Math.min(8, since * 2.2)
      // §BD 俯仰后箭体不再竖直：BB 的偏移 (0.70, −0.34, 0.70) 是相对**竖直箭体**的
      // 「侧后下方」机位，必须乘箭体四元数再落到世界系 —— 否则倾斜 50° 后这个
      // 偏移几乎与箭轴共线（夹在轴后 43°），整段二级被透视压成一个小点
      // （实拍 bd-rocket-1 §④ 箭体屏幕投影长度只剩竖直时的 69%）。
      // 乘四元数后偏移恒 ⟂ 箭轴、沿轴分量仍 −0.34D：与 BB 竖直态完全同构。
      tmpPos.set(0.7, -0.34, 0.7).multiplyScalar(D).applyQuaternion(tmpBodyQuat).add(tmpStage2)
      // tmpStage2 锚点是二级尾部（喷口/级间），箭体向上还要再长 ~5 单位。
      // 瞄准点上抬 2.6：整段二级（含整流罩）落到画面中心偏下，避开顶部 HUD 标题。
      // §BD 俯仰后"上方"= 箭体纵轴 tmpAxis（不随姿态转的话箭体会斜甩出画）。
      tmpTarget.copy(tmpStage2).addScaledVector(tmpAxis, 2.6)
      lookQuaternion(tmpPos, tmpTarget, tmpQuat, (Math.random() - 0.5) * 0.002)
      const k = kOf(4.6)
      camera.position.lerp(tmpPos, k)
      camera.quaternion.slerp(tmpQuat, k)
      setFov(44, 3)
    }

    // 引擎持续微震 + 分离震屏：高频、低幅、只加在位置上（不改姿态，避免晕）
    // 点火后的 0.9s 再加一小段“冲击衰减”，让 HOLD-DOWN 到 LIFTOFF 的推力变化有体感；
    // 幅度仍压在 0.05 单位内，避免宽景机位被抖成手持。
    const ignitionKick = ft >= 0 && ft < 0.9 ? 0.035 * (1 - ft / 0.9) : 0
    const amp = (ft < SEP_PREP ? 0.012 + Math.min(0.022, ft * 0.005) : 0.018) + shake * 0.06 + ignitionKick
    camera.position.x += (Math.random() - 0.5) * amp
    camera.position.y += (Math.random() - 0.5) * amp * 1.5
    camera.position.z += (Math.random() - 0.5) * amp
  })

  return null
}
