import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { COCKPIT_MOUNT, cockpitFrame } from './rocket/cockpit'
import { DOCK_FACE_Z } from './rocket/ApproachTarget'
import { approach } from './rocket/approach'

/**
 * 对接机位（阶段 D · D2）
 * ================================================================
 * 进 DOCKING 时把相机从舱内座椅挪到舱外：**仍然用 attach**，不用每帧同步坐标。
 * 但这次的目标机位不是固定节点，而是"飞船与空间站之间的侧上方"，
 * 所以每帧按两边的真实世界坐标重算，再用阻尼靠过去。
 *
 * 两段式路径（这是唯一需要"演"的地方）：
 *   ① 沿座舱前向从舷窗穿出去 —— 舱壁是 BackSide 圆柱，直接横穿会看到自己穿墙；
 *      舷窗是前方 68° 的开口，沿前向出舱在几何上就是"从窗户飞出去"。
 *   ② 再摆到侧上方，回头看飞船与站体贴合。
 * 两段用不同相位的 smoothstep，避免"先斜着穿墙再摆回来"。
 *
 * 整个 7 秒里飞船是不动的（位移在 MECO 已冻结），所以"贴合"由站体向飞船靠近完成，
 * 和 `approach.range` 是同一条曲线 —— 机位看到的距离与 HUD 上的读数永远一致。
 *
 * §BF 侧位运镜重排：旧版机位挂在 mid（船与港面的中点）上 —— mid 随 range 收拢每帧
 * 后退，机位跟着退，闭合位移被完全抵消（BE 实拍 700→890 同构图，侧位 5 秒像静帧）。
 * 现在机位锚在**船体系**里（相对 shipPos 的 side / lift / along 三个偏移），随对接
 * 进度 p 缓慢推近，同时把视线重心从船滑向港面：港面迎面靠上来、船在画面里变大，
 * 7 秒收拢在画面上"看得见"。起拍值 = 旧版切入构图（BB/BD 已验收的首帧），不改。
 */

/** 出舱段占过渡时长的比例（相位 0 → 0.55） */
const EXIT_PHASE = 0.55
/** 转场到侧位机位的起始相位（0.30 之后开始转头） */
const SWING_START = 0.3
/** 机位过渡总时长（秒） */
const BLEND = 1.9
/**
 * 侧位机位偏移（世界单位）。
 * 这三条是按"两个主体都要入画"反推的：
 *   飞船长 10 单位、站体直径 9 单位，两者在对接时相距约 8 单位。
 *   机位若只往侧向拉（原方案 7.6），视线到飞船的夹角 atan(7.6/7.5)=45°，
 *   已经超过 52° 竖 fov 的 40° 半 hfov —— 飞船正好被切出左边缘（实测如此）。
 *   改成"侧向收一点、沿轴退一点"：夹角降到 ~30°，前后两个主体都完整。
 */
// 取景距离按两个主体的包络反推：箭体约 10 单位、站体直径 9 单位，
// 侧位总距离约 20 单位，给 58° FOV 留足左右安全边距。
// §BF：这组数现在是**切入首帧**（p=0）的起拍值；落点（p=1）见 *_TO。
const SIDE_FROM = 16
const LIFT_FROM = 8
/** 相对船、沿接近轴的偏移（负 = 机位在船后方；旧版 = mid − BACK = L/2 − 10，起拍 L=14.2 → −2.9） */
const ALONG_FROM = -2.9
/** 落点：侧向/抬高/后退都收小 → 船与港面在画面里同步变大（船 ×1.30、港面 ×1.56） */
const SIDE_TO = 12.4
const LIFT_TO = 6.2
const ALONG_TO = -1.4
/** 视线权重（0=船，1=港面）：起拍沿用旧版 mid→ship 30%（等价 0.35），落点滑向港面 */
const AIM_FROM = 0.35
const AIM_TO = 0.6

const UP = new THREE.Vector3(0, 1, 0)

interface Props {
  stage2Ref: React.RefObject<THREE.Group | null>
  /** 空间站根节点（ApproachTarget 的 group） */
  stationRef: React.RefObject<THREE.Group | null>
}

export default function DockingCamera({ stage2Ref, stationRef }: Props) {
  const { camera, scene } = useThree()
  const seatPos = useMemo(() => new THREE.Vector3(), [])
  const seatQuat = useMemo(() => new THREE.Quaternion(), [])
  const fromPos = useMemo(() => new THREE.Vector3(), [])
  const fromQuat = useMemo(() => new THREE.Quaternion(), [])
  const exitPos = useMemo(() => new THREE.Vector3(), [])
  const targetPos = useMemo(() => new THREE.Vector3(), [])
  const shipPos = useMemo(() => new THREE.Vector3(), [])
  const stationPos = useMemo(() => new THREE.Vector3(), [])
  const axis = useMemo(() => new THREE.Vector3(), [])
  const side = useMemo(() => new THREE.Vector3(), [])
  const aim = useMemo(() => new THREE.Vector3(), [])
  const tmpQ = useMemo(() => new THREE.Quaternion(), [])
  const tmpM = useMemo(() => new THREE.Matrix4(), [])
  const fwd = useMemo(() => new THREE.Vector3(), [])
  const tmpV = useMemo(() => new THREE.Vector3(), [])

  const active = useRef(false)
  const blend = useRef(0)
  const prevFov = useRef<number | null>(null)
  const done = useRef(false)

  useEffect(() => {
    return () => {
      active.current = false
      done.current = false
    }
  }, [])

  useFrame((_, delta) => {
    const gs = useGame.getState().gameState

    if (gs === 'ROCKET_DOCKING' && !active.current) {
      const stage2 = stage2Ref.current
      camera.getWorldPosition(fromPos)
      camera.getWorldQuaternion(fromQuat)
      // 先算好"舷窗外"的落点：沿座椅前向 5 单位，正好穿过舷窗开口
      if (stage2) {
        cockpitFrame(stage2, stage2.getObjectByName(COCKPIT_MOUNT) ?? null, seatPos, seatQuat)
        fwd.set(0, 0, -1).applyQuaternion(seatQuat)
        exitPos.copy(seatPos).addScaledVector(fwd, 5.0)
        stage2.localToWorld(exitPos)
      } else {
        exitPos.copy(fromPos)
      }
      scene.attach(camera)
      blend.current = 0
      done.current = false
      active.current = true
      prevFov.current = camera instanceof THREE.PerspectiveCamera ? camera.fov : null
      return
    }

    if (gs !== 'ROCKET_DOCKING' && active.current) {
      active.current = false
      if (!done.current && prevFov.current !== null && camera instanceof THREE.PerspectiveCamera) {
        camera.fov = prevFov.current
        camera.updateProjectionMatrix()
      }
      return
    }
    if (!active.current) return

    const dt = Math.min(delta, 0.25)
    blend.current = Math.min(1, blend.current + dt / BLEND)
    const k = blend.current
    const tA = THREE.MathUtils.smoothstep(Math.min(1, k / EXIT_PHASE), 0, 1)
    const tB = THREE.MathUtils.smoothstep(Math.min(1, Math.max(0, (k - SWING_START) / (1 - SWING_START))), 0, 1)
    // §BF 运镜进度：与 HUD 的 HARD MATE 同一条 p（approach.progress，0→1 共 7 秒）
    const p = THREE.MathUtils.clamp(approach.progress, 0, 1)
    const pe = THREE.MathUtils.smoothstep(p, 0, 1)
    const sideD = THREE.MathUtils.lerp(SIDE_FROM, SIDE_TO, pe)
    const liftD = THREE.MathUtils.lerp(LIFT_FROM, LIFT_TO, pe)
    const alongD = THREE.MathUtils.lerp(ALONG_FROM, ALONG_TO, pe)
    const aimT = THREE.MathUtils.lerp(AIM_FROM, AIM_TO, pe)

    // 目标机位：以船为锚的侧上方（每帧重算——港面在收拢，视线随之迁移）
    const stage2 = stage2Ref.current
    const station = stationRef.current
    if (stage2 && station) {
      stage2.updateWorldMatrix(true, false)
      const mount = stage2.getObjectByName(COCKPIT_MOUNT)
      if (mount) mount.getWorldPosition(shipPos)
      else stage2.getWorldPosition(shipPos)
      station.getWorldPosition(stationPos)
      axis.subVectors(stationPos, shipPos)
      if (axis.lengthSq() < 1e-6) axis.set(0, 0, -1)
      axis.normalize()
      // §201 10.5km 站体：演出构图用塔顶对接面（站心 2.2km 外不可入画）——
      // 飞船与港面同框，飞船不再缩成画面角落的小点
      const dockFace = tmpV.copy(stationPos).addScaledVector(axis, -DOCK_FACE_Z)
      side.crossVectors(axis, UP)
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
      side.normalize()
      // 视线落点：起拍偏船（把飞船往画面中心拉一点），随 p 滑向港面（把港面拉回画面中心）
      aim.copy(shipPos).lerp(dockFace, aimT)
      targetPos
        .copy(shipPos)
        .addScaledVector(side, sideD)
        .addScaledVector(UP, liftD)
        .addScaledVector(axis, alongD)
      tmpM.lookAt(targetPos, aim, UP)
      tmpQ.setFromRotationMatrix(tmpM)
    } else {
      targetPos.copy(fromPos)
      tmpQ.copy(fromQuat)
    }

    // 位置：先出舱，再摆到侧位
    camera.position.copy(fromPos).lerp(exitPos, tA)
    camera.position.lerp(targetPos, tB)
    // 姿态：出舱阶段保持原视线（不甩头），后半段才转向飞船
    camera.quaternion.copy(fromQuat).slerp(tmpQ, tB)

    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = THREE.MathUtils.damp(camera.fov, 58, 4, dt)
      camera.updateProjectionMatrix()
    }

    if (approach.mode === 'docked' && !done.current) {
      done.current = true
      useGame.getState().setGameState('SCENE_TRANSITION')
    }
  })

  return null
}
