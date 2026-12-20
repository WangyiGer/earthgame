import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import ArkUpgrade from './ArkUpgrade'
import ApproachEarth from './ApproachEarth'
import NavigatorStationModel from '../models/NavigatorStationModel'
import { useGame } from '../../store/useStore'
import { COCKPIT_MOUNT, cockpitFrame } from './cockpit'
import { approach, approachSnapshot, metersToUnits, stepApproach } from './approach'
import { approachAlign, makeApproachAlign } from './approachAlign'
import { dockingSway, makeDockingSway } from './dockingSway'
import { GlowRing, BlinkDot, RisingSparks } from '../models/Greebles'

/**
 * 交会目标：领航员号空间站（阶段 D · D2 / 阶段 P 站外精修）
 * ================================================================
 * 位置完全由 `approach.range` 决定，而不是播一段"空间站飞过来"的动画：
 *   站心 = 座椅位置 + 座椅前向 × (船头长度 + range/10 + 站半径)
 * 于是"距离读数"和"窗外看到的大小"共用同一个数 —— 这才是能被 e2e 断言的倒数。
 *
 * 挂在二级组（`stage2`）下，因此随箭体的姿态一起走；座舱段滚转已经归零，
 * 对接时空间站不会跟着船一起转（否则读作"空间站在自转"）。
 *
 * 坐标系（阶段 P 重写，务必按这条理解）：
 *   seatPos / seatQuat 来自 cockpitFrame()，是 **stage2 局部空间**；
 *   本组是 stage2 的子节点，所以 g.position 也是局部坐标。
 *   阶段 P 之前用 `g.lookAt(aim)` —— Object3D.lookAt 把参数当**世界坐标**，
 *   真实飞行里 stage2 有 ~90° 姿态，导致环面被转成侧立（12 km 外只见一条斜线）。
 *   现在改用局部空间的 Matrix4.lookAt(seatPos, g.position, up)：+Z 正对飞船、
 *   环面竖直、上方向与飞船舱顶对齐（地球在画面下方）。
 *
 * 单位：模型组内部按 V3_MODEL_SCALE 归一化，外层只负责摆位。
 */

/**
 * §193 官方大型空间站：领航员空间站模型/SM_NavigatorStation.glb（1 模型单位 = 1 米）。
 * §199 贴图升级：gltf-transform 2048 webp 重加工（源贴图 6MB PNG 全分辨率保留），
 * 9.2MB → 552KB——主装甲细节分辨率翻倍，电影观感对齐。
 * §201 尺度口径（用户提供电影设定）：方舟国际空间站直径 **10.5 km**——
 * MODEL_TO_UNITS = 1050 / 301.61 ≈ 3.4813（主环外径 301.61 模型单位 → 1050 游戏单位），
 * 对接塔伸出站心 62.15 × 3.4813 ≈ 216 单位（2.16 km，塔/站径比例 0.206 保持）。
 * 对接港细节（导引灯环/夹爪/接触特效）保持飞船尺度（105 m 级火箭可对接）。
 */
const GLB_URL = '/models/SM_NavigatorStation.glb'
const MODEL_TO_UNITS = 3.4813
/** §257：站体贴图各向异性上限。195 张 512² 按 8× 建采样器 ≈ 6s，4× 实测 0.37s。 */
const ANISO_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'] as const
const ANISO_CAP = 4
/** 主环外径（游戏单位） */
const STATION_RING_DIAMETER = 301.61 * MODEL_TO_UNITS
/** 对接面（塔顶）到站心的沿轴距离（游戏单位）；§201 DockingCamera 构图基准同用 */
export const DOCK_FACE_Z = 62.15 * MODEL_TO_UNITS
/** 座椅到船头的距离（世界单位）：座舱座椅在二级箱体中部，前面还有约 4 单位箭体 */
const NOSE_UNITS = 4.2

/**
 * WP-2（G2）v3 程序化精模接入对接链：
 *   NavigatorStationModel 原生主环中心线半径 3.12（model space），
 *   按旧 GLB 主环世界半径（STATION_RING_DIAMETER/2）等比换算；
 *   环面 XY、脊柱沿 Z，与对接组 +Z 朝船口径一致，不另加旋转。
 * 回滚：URL 带 `?stationLegacy=1` 时退回旧 GLB（useGLTF 缓存与兜底链路保留）。
 */
const V3_NATIVE_RING_R = 3.12
const V3_MODEL_SCALE = STATION_RING_DIAMETER / 2 / V3_NATIVE_RING_R
const USE_V3_MODEL = !(
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).has('stationLegacy')
)
/**
 * 阶段 P：方舟化加装与新主环的径向分层（单位：游戏单位，1 = 10 m）
 *   v3 内环 2.18 → 367 ｜ 方舟居住舱环 9.2×S → 342（326–358）正好嵌在内环里侧
 *   板阵圈 12.1 / 13.3 ×S → 450 / 494 ｜ v3 主环 493–573 ｜ 方舟外挂舱 573–584 ｜ 天线 →714
 */
const ARK_SCALE = MODEL_TO_UNITS * 10 * 1.068
/** 环缘导航信标半径：贴住新主环外缘（3.44 模型单位 × V3_MODEL_SCALE ≈ 579），不埋进环体 */
const NAV_BEACON_R = STATION_RING_DIAMETER / 2 + 56
/** 站体缓慢自转（rad/s）：电影里领航员号是转着的巨环，也给 12 km 远景一点生命感 */
const STATION_SPIN = 0.028
/**
 * §BG 港区补光强度（candela 口径，decay 1.8）。
 * 旧值 14：点光离舱门盘（白装甲）只有 1.8 单位，把门盘照成一片没有细节的亮白 ——
 * 实测交会末段（range≈105 m，be-rocket-2/618）门盘中心 r=28px 区域：亮度均值 231.6、
 * 标准差 2.2（几乎是平涂），舱门刻度与目标灯环全被吃掉。收到 4 后同一区域 227.3 / 11.4：
 * 门盘结构、青蓝目标灯环、4 瓣 / 导引灯都读得出来，锁紧环与逼近的船头仍被照亮
 * （位置不动、构图不变；对接段侧位机位的港面细节同步变清楚，见 bg-approach-1/dk-02）。
 */
const PORT_LIGHT = 4

/**
 * §199 材质手感调优：电影级金属机械感（太阳硬光下高光过渡 + 局部反射环境）。
 * 仅对无 metallicRoughnessMap 的材质生效（烘焙贴图本身就是权威，标量只会当乘数把贴图压暗）。
 * NAV_ArmorCeramic（主体装甲，四贴图全套）不改标量，靠 2048 贴图 + 法线 + envMap 出质感。
 */
const MAT_TUNE: Record<string, { roughness: number; metalness: number }> = {
  NAV_DarkMetal: { roughness: 0.35, metalness: 0.85 },
  NAV_AccentOrange: { roughness: 0.5, metalness: 0.3 },
  NAV_Radiator: { roughness: 0.42, metalness: 0.6 },
  NAV_SolarArray: { roughness: 0.28, metalness: 0.75 },
  NAV_ThrusterNozzle: { roughness: 0.4, metalness: 0.9 },
}

interface Props {
  /** 二级组：座椅坐标系所在的局部空间 */
  stage2Ref: React.RefObject<THREE.Group | null>
  /** 站体根节点：DockingCamera 需要读它的世界坐标摆机位 */
  groupRef: React.RefObject<THREE.Group | null>
}
export default function ApproachTarget({ stage2Ref, groupRef }: Props) {
  const seatPos = useMemo(() => new THREE.Vector3(), [])
  const seatQuat = useMemo(() => new THREE.Quaternion(), [])
  const fwd = useMemo(() => new THREE.Vector3(), [])
  const right = useMemo(() => new THREE.Vector3(), [])
  const up = useMemo(() => new THREE.Vector3(), [])
  const lookM = useMemo(() => new THREE.Matrix4(), [])
  /** §BF 对接微调姿：复用对象（每帧写，不分配） */
  const sway = useMemo(() => makeDockingSway(), [])
  /** §BG 交会对准机动：复用对象（每帧写，不分配） */
  const align = useMemo(() => makeApproachAlign(), [])
  const swayEuler = useMemo(() => new THREE.Euler(), [])
  const swayQ = useMemo(() => new THREE.Quaternion(), [])
  const framed = useRef(false)
  /** §257：站体首次可见时把贴图各向异性压到 4×（只做一次） */
  const anisoCapped = useRef(false)
  const beacon = useRef<THREE.MeshStandardMaterial>(null)
  /** 阶段 P：v3 站体自转（外圈巨环绕轴缓转） */
  const spinRef = useRef<THREE.Group>(null)
  /** 阶段 P：站体主光 target（局部空间原点，跟着站体一起走） */
  const keyTarget = useMemo(() => new THREE.Object3D(), [])
  const rimTarget = useMemo(() => new THREE.Object3D(), [])
  /** §BB 常驻灯组（站体组外、永远在灯表里；每帧跟随站体变换，隐藏时只把强度清零） */
  const lightRigRef = useRef<THREE.Group>(null)
  const keyLightRef = useRef<THREE.DirectionalLight>(null)
  const rimLightRef = useRef<THREE.DirectionalLight>(null)
  const portLightRef = useRef<THREE.PointLight>(null)
  // §151 对接演出：捕获夹爪 ×3 + 接触闪光
  const claws = useRef<(THREE.Group | null)[]>([])
  const contactFx = useRef<THREE.Group>(null)
  const { scene } = useGLTF(GLB_URL)
  const gl = useThree((s) => s.gl)
  /** 本组克隆后的标准材质清单（供 envMap effect 逐个挂反射环境） */
  const tunedMats = useRef<THREE.MeshStandardMaterial[]>([])

  // 玩法线复用同几何的无内嵌贴图版本；高保真 PBR 版用于展示间。
  const model = useMemo(() => {
    tunedMats.current = [] // StrictMode 双渲染防重复累积
    const cloned = skeletonClone(scene)
    const wrap = new THREE.Group()
    wrap.scale.setScalar(MODEL_TO_UNITS)
    // 官方模型：主环在 XZ 平面、对接塔沿 +Y；rotation.x = +90° 把塔指向 +Z（正对飞船），环面转入 XY
    wrap.add(cloned)
    cloned.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = false
      mesh.receiveShadow = true
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      mats.forEach((m, i) => {
        const c = m.clone() as THREE.MeshStandardMaterial
        c.name = m.name
        if (c.name.includes('Beacon') || c.name.includes('Window')) c.toneMapped = false
        if (c.name.includes('Beacon')) beacon.current = c
        // §199 贴图增强：烘焙法线加深（板缝/装甲凹凸在 2048 贴图下读得出）+ 反射环境适度
        if (c.normalMap) c.normalScale.set(1.25, 1.25)
        c.envMapIntensity = 0.85
        /**
         * §257：站体 195 张贴图若带 8× 各向异性，座舱首帧要为每个采样器建一次
         * 各向异性过滤状态，实测 7.0s；压到 4× 后同一帧 0.37s，画质差在远景几乎看不出。
         */
        for (const key of ANISO_KEYS) {
          const tex = (c as unknown as Record<string, THREE.Texture | null>)[key]
          if (tex && tex.isTexture && tex.anisotropy > ANISO_CAP) tex.anisotropy = ANISO_CAP
        }
        const tune = MAT_TUNE[c.name]
        if (tune && !c.metalnessMap) {
          c.roughness = tune.roughness
          c.metalness = tune.metalness
        }
        if (c instanceof THREE.MeshStandardMaterial) tunedMats.current.push(c)
        if (Array.isArray(mesh.material)) mesh.material[i] = c
        else mesh.material = c
      })
    })
    return wrap
  }, [scene])

  // §199 站体反射环境：局部 RoomEnvironment（同 LunaRocket 模式，不污染全局场景）——
  // 金属件在太阳硬光之外多一层柔和高光流动，摆脱「白模/塑料」感的关键。
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const envScene = new RoomEnvironment()
    const env = pmrem.fromScene(envScene, 0.04).texture
    for (const m of tunedMats.current) {
      m.envMap = env
      m.needsUpdate = true
    }
    // 阶段 P：v3 程序化站体 + 对接港 + 夹爪（除 ArkUpgrade 自己管的那部分）同样挂环境反射：
    // 巨型纯色装甲盒没有环境高光会读成"灰塑料"。
    const g = groupRef.current
    const extra = new Set<THREE.MeshStandardMaterial>()
    if (g) {
      g.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh) return
        // ArkUpgrade 子树自带 env（0.22）—— 不抢它的材质
        let p: THREE.Object3D | null = mesh
        while (p && p !== g) {
          if (p.name === 'ark-upgrade') return
          p = p.parent
        }
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial && !tunedMats.current.includes(m) && !extra.has(m)) {
            extra.add(m)
            m.envMap = env
            m.envMapIntensity = 0.38
            m.needsUpdate = true
          }
        }
      })
    }
    pmrem.dispose()
    return () => {
      for (const m of tunedMats.current) m.envMap = null
      for (const m of extra) m.envMap = null
      env.dispose()
      ;(envScene as unknown as { dispose?: () => void }).dispose?.()
    }
  }, [gl, groupRef])

  useFrame((state, delta) => {
    const g = groupRef.current
    if (!g) return
    const gs = useGame.getState().gameState
    // §BH：座舱滑行段（ROCKET_COCKPIT）也要保持站体可见（渲染但被外圈月面完全遮住）——
    // 外圈月面修好以后，站体（站心在座椅前下方 1420 单位、比月面低 1.2 km）整环埋在月面以下，
    // 画面里看不到「半埋的环」；留它可见是为了让 195 张贴图 / 着色器在 12 s 滑行里先上传编译完，
    // 否则它们全压到 APPROACH 首帧（实测 bh-stall：APPROACH 前 3 s 多出 2 次 0.4 s 级卡顿，
    // BG 基线只有 2 次 ~0.29 s）。白闪转场后 APPROACH 以地球轨道 12 km 交会姿态出场。
    const visible = gs === 'ROCKET_COCKPIT' || gs === 'ROCKET_APPROACH' || gs === 'ROCKET_DOCKING'
    // §BH：滑行段只"预热渲染"不点灯 —— 站体两盏平行光在 three 里是全局照亮，COCKPIT 段开着会把
    // 外圈月面整体提亮 0.62+0.22 冲成灰白（bh-probe-11 实测环形山对比被冲掉）；灯仍只在交会/对接段亮。
    const lit = gs === 'ROCKET_APPROACH' || gs === 'ROCKET_DOCKING'
    // §257 曾试过「灯常驻、只切网格」来避免灯数变化：实测站体网格被其它系统重新点亮，
    // 分离帧反而把 195 张贴图提前拖上来（6.5s）。回退整组 visible，灯数变化留给座舱预热承担。
    // §BB：灯已搬到组外的常驻灯组（lightRig），组隐藏不再改变灯数 —— 这里只切网格 + 灯强度。
    const syncRig = () => {
      const rig = lightRigRef.current
      if (rig) {
        rig.position.copy(g.position)
        rig.quaternion.copy(g.quaternion)
      }
      if (keyLightRef.current) keyLightRef.current.intensity = 0.62
      if (rimLightRef.current) rimLightRef.current.intensity = 0.22
      if (portLightRef.current) portLightRef.current.intensity = PORT_LIGHT
    }
    const muteRig = () => {
      if (keyLightRef.current) keyLightRef.current.intensity = 0
      if (rimLightRef.current) rimLightRef.current.intensity = 0
      if (portLightRef.current) portLightRef.current.intensity = 0
    }
    if (!visible) {
      g.visible = false
      muteRig()
      return
    }
    g.visible = true
    // 阶段 P：巨环缓转（只在可见时累加，12 km 外给远景一点生命感；对接港在组内不转）
    if (spinRef.current) spinRef.current.rotation.z = state.clock.elapsedTime * STATION_SPIN
    // §257：各向异性在别处（模型增强链）可能被重新抬回 8×，而 195 张 512² 贴图按 8× 建
    // 采样器要 6s+。站体首次可见的这一帧、在 gl.render 之前再压一次，确保首传用 4×。
    if (!anisoCapped.current) {
      anisoCapped.current = true
      g.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh) return
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const m of mats) {
          for (const key of ANISO_KEYS) {
            const tex = (m as unknown as Record<string, THREE.Texture | null>)?.[key]
            if (tex && tex.isTexture && tex.anisotropy > 4) tex.anisotropy = 4
          }
        }
      })
    }

    const dt = Math.min(delta, 0.25)
    // 交会仿真的唯一推进点：每帧只在这里 step 一次
    if (gs === 'ROCKET_APPROACH' || gs === 'ROCKET_DOCKING') stepApproach(dt)

    // §193 全自动对接：approach 进入 docking 段时自动推进 gameState，
    // 触发锁定音（SoundBridge）/ DockingCamera 外侧机位 / HUD 对接进度（原由按 E 触发）
    if (gs === 'ROCKET_APPROACH' && approach.mode === 'docking') {
      useGame.getState().setGameState('ROCKET_DOCKING')
    }

    const stage2 = stage2Ref.current
    if (!stage2) return
    if (!framed.current) {
      cockpitFrame(stage2, stage2.getObjectByName(COCKPIT_MOUNT) ?? null, seatPos, seatQuat)
      framed.current = true
    }
    // 座椅坐标系的三轴（stage2 局部）：前向 = -Z
    fwd.set(0, 0, -1).applyQuaternion(seatQuat)
    right.set(1, 0, 0).applyQuaternion(seatQuat)
    up.set(0, 1, 0).applyQuaternion(seatQuat)

    const dist = NOSE_UNITS + metersToUnits(approach.range) + DOCK_FACE_Z
    g.position.copy(seatPos).addScaledVector(fwd, dist)
    // 复飞时把站甩到舷窗右上方：只改距离不改横向，读作"原地缩小"而不是"擦肩而过"
    g.position.addScaledVector(right, approach.lateral).addScaledVector(up, approach.lateral * 0.55)
    // §BG 交会对准机动：closing/transfer 段把站心按「对数距离衰减的角偏移」偏到右上方，
    // 随距离合拢滑入准星（tan(θ)×视线距离 = 保持该角度的横向偏移）；range ≤ DOCK_RANGE
    // 时 approachAlign 严格返回 0 → 对接段起拍构图与 BF 完全一致，不用改 lookAt 口径。
    const aligning = approach.mode === 'closing' || approach.mode === 'transfer'
    if (aligning) {
      const al = approachAlign(approach.range, approach.t, align)
      if (al.yaw !== 0 || al.pitch !== 0) {
        g.position.addScaledVector(right, Math.tan(al.yaw) * dist).addScaledVector(up, Math.tan(al.pitch) * dist)
      }
    }
    // 站面 +Z 朝向飞船、环面竖直、上方向对齐舱顶（全在 stage2 局部空间里算，避免 lookAt 混用世界坐标）
    lookM.lookAt(seatPos, g.position, up)
    g.quaternion.setFromRotationMatrix(lookM)
    // §BF 对接段 RCS 微调姿：站体是二级组的子节点（与船刚性），「船相对港面微调」只能
    // 把同样的相对位移反向叠到港面上（港面微微漂移/侧倾，两端严格归零，见 dockingSway.ts）。
    // 纯加性小扰动：不碰 approach 状态、不碰可见性/灯表，也不会在 p=1 接触帧留下偏差。
    if (approach.mode === 'docking' || approach.mode === 'docked') {
      const sw = dockingSway(approach.progress, approach.t, sway)
      if (sw.dx !== 0 || sw.dy !== 0 || sw.rx !== 0 || sw.ry !== 0 || sw.rz !== 0) {
        g.position.addScaledVector(right, sw.dx).addScaledVector(up, sw.dy)
        swayEuler.set(sw.rx, sw.ry, sw.rz)
        swayQ.setFromEuler(swayEuler)
        g.quaternion.multiply(swayQ)
      }
    }
    // 站体变换已更新 → 常驻灯组同步（位置/朝向与旧版挂在组内时完全一致）；滑行段只同步不点灯
    syncRig()
    if (!lit) muteRig()

    // 对接环信标（旧 GLB 回滚链路）：进入窗口转绿并加速闪烁
    if (beacon.current) {
      const snap = approachSnapshot()
      const t = state.clock.elapsedTime
      const hot = snap.mode === 'docking' ? 1 : snap.canDock ? 0.5 + 0.5 * Math.sin(t * 9) : 0.5 + 0.5 * Math.sin(t * 2.2)
      beacon.current.color.set(snap.canDock || snap.mode === 'docking' ? '#7cffb2' : '#ffb066')
      beacon.current.emissiveIntensity = 1.2 + hot * 3.2
    }

    // §151 捕获夹爪：随 HARD MATE 进度从对接环外缘收拢到锁紧半径（站体局部 XY 面，贴住对接舱门）
    const snap = approachSnapshot()
    const p = snap.mode === 'docking' || snap.mode === 'docked' ? snap.progress : 0
    const clawR = 0.44 - 0.16 * p
    claws.current.forEach((c, i) => {
      if (!c) return
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6
      c.position.set(Math.cos(a) * clawR, Math.sin(a) * clawR, DOCK_FACE_Z + 0.1)
      c.rotation.z = a
    })
    // 接触闪光/火花：硬对接末段（progress≥0.9）才可见
    if (contactFx.current) contactFx.current.visible = p >= 0.9

    if (import.meta.env.DEV) {
      ;(window as unknown as { __approach?: unknown }).__approach = approachSnapshot()
      // §BG 验收探针：交会已持续秒数（极限环抖动的相位源）
      ;(window as unknown as { __approachT?: number }).__approachT = +approach.t.toFixed(3)
      // §BG 验收探针：对准角偏移（rad）；非 closing/transfer 段为 null
      ;(window as unknown as { __approachAlign?: unknown }).__approachAlign = aligning
        ? {
            yaw: +align.yaw.toFixed(5),
            pitch: +align.pitch.toFixed(5),
            yawMain: +align.yawMain.toFixed(5),
            pitchMain: +align.pitchMain.toFixed(5),
          }
        : null
    }
  })

  return (
    <>
      {/* §201 地球弧形背景：白幕转场后已在地球轨道（挂 stage2 直系，不随站体 lookAt 旋转） */}
      <ApproachEarth />
      {/* §BB 站体专属光照（局部空间灯）：搬出站体组挂到常驻灯组，灯数恒定（4→6 平行不再抖）。
          每帧 useFrame 同步 lightRig 的位置/朝向 = 站体组；站体隐藏时只把强度清零。
          key：前方偏右上来的冷白主光；rim：下方/侧后的蓝色地球反照。均不投影。 */}
      <group ref={lightRigRef} name="approach-light-rig">
        <primitive object={keyTarget} position={[0, 0, 0]} />
        <primitive object={rimTarget} position={[0, 0, 0]} />
        <directionalLight ref={keyLightRef} position={[260, 520, 900]} target={keyTarget} intensity={0} color="#eef4ff" />
        <directionalLight ref={rimLightRef} position={[-620, -300, 420]} target={rimTarget} intensity={0} color="#6f9fd0" />
        {/* 港区补光：照亮锁紧环与逼近的船头（candela 口径，别再加到几千） */}
        <pointLight ref={portLightRef} position={[0, 0, DOCK_FACE_Z + 1.8]} intensity={0} distance={30} decay={1.8} color="#d8e6ff" />
      </group>
      <group ref={groupRef} name="approachStation" visible={false}>
      <Suspense fallback={null}>
        {USE_V3_MODEL ? (
          /* WP-2 v3 精模主链（阶段 P v4：主环模块化 + 对接塔分层 + 舷窗灯带 + 缓转） */
          <group ref={spinRef} name="approach-station-v3" scale={V3_MODEL_SCALE}>
            {/* compact 简化层：对接链远景/近景合批用实例化盒，避开高细分倒角盒的三角峰值 */}
            <NavigatorStationModel compact />
          </group>
        ) : (
          /* 旧 GLB 兜底（?stationLegacy=1 回滚）：贴图 PBR 版，材质分级见上方 model useMemo */
          <primitive object={model} />
        )}
      </Suspense>
      {/* §200 方舟化加装：THE ARK ISS 原型（多层环/辐条/板阵/挂舱），与站体同空间随动；
          阶段 P：scale 1.068 → 外挂舱贴住新主环外缘（3.44 模型单位 ≈ 573），板阵圈落进环内侧空带 */}
      <ArkUpgrade scale={ARK_SCALE} />
      {/* §193 对接港结构（阶段 P 移入站体组并改回飞船尺度：原 r14 / 6×5 块 / 5000 坎德拉点光
          是按旧 GLB 尺寸拍的，套在 22 m 对接口上会像一堵墙；现在是与 105 m 飞船匹配的锁紧环，
          套住尖塔端口的舱门盘，进入 100 m 窗口时在舷窗正中清晰可读） */}
      <group name="dock-port-structure" position={[0, 0, DOCK_FACE_Z]}>
        {/* 锁紧环（r1.4 ≈ 14 m 半径） */}
        <mesh position={[0, 0, 0.16]} raycast={() => null}>
          <torusGeometry args={[1.4, 0.075, 8, 48]} />
          <meshStandardMaterial color="#5a6572" metalness={0.66} roughness={0.4} />
        </mesh>
        {/* 8 块锁紧座：沿环均布，朝船头方向微微探出 */}
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const a = (i / 8) * Math.PI * 2
          return (
            <mesh key={i} position={[Math.cos(a) * 1.46, Math.sin(a) * 1.46, 0.06]} rotation={[0, 0, a]} raycast={() => null}>
              <boxGeometry args={[0.36, 0.3, 0.52]} />
              <meshStandardMaterial color={i % 2 ? '#2f3944' : '#9aa5b2'} metalness={0.62} roughness={0.4} />
            </mesh>
          )
        })}
        {/* 8 根辐向联系梁：锁紧环 r1.4 → 端口法兰 r2.4 外沿 */}
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8
          return (
            <mesh key={`s${i}`} position={[Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0.1]} rotation={[0, 0, a]} raycast={() => null}>
              <boxGeometry args={[0.5, 0.07, 0.1]} />
              <meshStandardMaterial color="#39424c" metalness={0.62} roughness={0.42} />
            </mesh>
          )
        })}
        {/* 4 根液压作动筒：锁紧环背面 → 端口法兰面 */}
        {[0, 1, 2, 3].map((i) => {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4
          return (
            <mesh key={i} position={[Math.cos(a) * 1.72, Math.sin(a) * 1.72, 0.08]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
              <cylinderGeometry args={[0.055, 0.055, 0.42, 8]} />
              <meshStandardMaterial color="#6a757f" metalness={0.66} roughness={0.4} />
            </mesh>
          )
        })}
        {/* 港区补光已上移到 approach-light-rig（常驻灯表，强度随站体显隐） */}
        {[0, 1, 2, 3].map((i) => {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 8
          return <BlinkDot key={i} position={[Math.cos(a) * 1.46, Math.sin(a) * 1.46, 0.42]} color="#ffb066" size={0.18} speed={1.6 + i * 0.2} />
        })}
      </group>
      {/* §193 对接港导引灯环（双圈，位于塔顶对接面，环面朝向飞船） */}
      <group name="dock-port-lights" position={[0, 0, DOCK_FACE_Z + 0.06]}>
        <GlowRing radius={0.3} tube={0.02} color="#7fe9ff" tilt={0} opacity={0.5} />
        <GlowRing radius={0.42} tube={0.015} color="#7cffb2" tilt={0} opacity={0.35} />
      </group>
      {/* §151 捕获夹爪 ×3：随 progress 收拢（useFrame 驱动位置；阶段 P 放大 1.8× 以便侧机位可读） */}
      {[0, 1, 2].map((i) => (
        <group key={i} name={`dock-claw-${i}`} ref={(el) => { claws.current[i] = el }}>
          <mesh raycast={() => null}>
            <boxGeometry args={[0.4, 0.14, 0.18]} />
            <meshStandardMaterial color="#5a6a7c" metalness={0.8} roughness={0.35} />
          </mesh>
          <mesh position={[0.2, 0, 0.09]} raycast={() => null}>
            <boxGeometry args={[0.1, 0.2, 0.08]} />
            <meshStandardMaterial color="#ffb545" metalness={0.6} roughness={0.4} emissive="#ffb545" emissiveIntensity={0.5} />
          </mesh>
        </group>
      ))}
      {/* §151 接触闪光/火花：硬对接末段可见（Points 单 draw call，命名在本体便于断言） */}
      <group ref={contactFx} visible={false}>
        <RisingSparks name="dock-contact-fx" count={40} radius={0.5} height={0.9} color="#cfeeff" speed={2.2} origin={[0, 0, DOCK_FACE_Z]} />
        <GlowRing radius={0.4} tube={0.04} color="#e8f6ff" tilt={0} opacity={0.8} />
      </group>
      {/* §151 环缘导航信标 ×4（左红右绿，航空惯例；贴新主环外缘分布——
          §201 10.5km 站体：光球 60m / 环外缘外探 560m，巨构导航信标尺度） */}
      {[0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        return (
          <group key={i} name={`approach-nav-${i}`}>
            <BlinkDot position={[Math.cos(a) * NAV_BEACON_R, Math.sin(a) * NAV_BEACON_R, 24]} color={i % 2 === 0 ? '#ff3b30' : '#7cffb2'} size={6} speed={2.0 + i * 0.3} />
          </group>
        )
      })}
    </group>
    </>
  )
}