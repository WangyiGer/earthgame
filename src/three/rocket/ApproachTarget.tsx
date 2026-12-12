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
import { GlowRing, BlinkDot, RisingSparks } from '../models/Greebles'

/**
 * 交会目标：领航员号空间站（阶段 D · D2）
 * ================================================================
 * 位置完全由 `approach.range` 决定，而不是播一段"空间站飞过来"的动画：
 *   站心 = 座椅位置 + 座椅前向 × (船头长度 + range/10 + 站半径)
 * 于是"距离读数"和"窗外看到的大小"共用同一个数 —— 这才是能被 e2e 断言的倒数。
 *
 * 挂在二级组（`stage2`）下，因此随箭体的姿态一起走；座舱段滚转已经归零，
 * 对接时空间站不会跟着船一起转（否则读作"空间站在自转"）。
 *
 * 模型来自 `电影还原工坊/blender/build_navigator_v3.py`：
 *   300 m 主环、副环、长脊柱、开放桁架与真实舱室；玩法线使用同几何的
 *   无内嵌贴图 GLB，按材质合并为 14 个网格，控制 draw call 与显存峰值。
 *
 * 单位：模型组内部按 STATION_SIZE 归一化，外层只负责摆位。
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
  const aim = useMemo(() => new THREE.Vector3(), [])
  const framed = useRef(false)
  /** §257：站体首次可见时把贴图各向异性压到 4×（只做一次） */
  const anisoCapped = useRef(false)
  const beacon = useRef<THREE.MeshStandardMaterial>(null)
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
    pmrem.dispose()
    return () => {
      for (const m of tunedMats.current) m.envMap = null
      env.dispose()
      ;(envScene as unknown as { dispose?: () => void }).dispose?.()
    }
  }, [gl])

  useFrame((state, delta) => {
    const g = groupRef.current
    if (!g) return
    const gs = useGame.getState().gameState
    const visible = gs === 'ROCKET_COCKPIT' || gs === 'ROCKET_APPROACH' || gs === 'ROCKET_DOCKING'
    // §257 曾试过「灯常驻、只切网格」来避免灯数变化：实测站体网格被其它系统重新点亮，
    // 分离帧反而把 195 张贴图提前拖上来（6.5s）。回退整组 visible，灯数变化留给座舱预热承担。
    if (!visible) {
      g.visible = false
      return
    }
    g.visible = true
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
    // 座椅坐标系的三轴（局部）：前向 = -Z
    fwd.set(0, 0, -1).applyQuaternion(seatQuat)
    right.set(1, 0, 0).applyQuaternion(seatQuat)
    up.set(0, 1, 0).applyQuaternion(seatQuat)

    const dist = NOSE_UNITS + metersToUnits(approach.range) + DOCK_FACE_Z
    g.position.copy(seatPos).addScaledVector(fwd, dist)
    // 复飞时把站甩到舷窗右上方：只改距离不改横向，读作"原地缩小"而不是"擦肩而过"
    g.position.addScaledVector(right, approach.lateral).addScaledVector(up, approach.lateral * 0.55)
    // 站面 +Z 朝向飞船（Object3D.lookAt 是 +Z 朝目标，和 Matrix4.lookAt 相反）
    aim.copy(g.position).addScaledVector(fwd, -1)
    g.lookAt(aim)

    // 对接环信标：进入窗口转绿并加速闪烁
    if (beacon.current) {
      const snap = approachSnapshot()
      const t = state.clock.elapsedTime
      const hot = snap.mode === 'docking' ? 1 : snap.canDock ? 0.5 + 0.5 * Math.sin(t * 9) : 0.5 + 0.5 * Math.sin(t * 2.2)
      beacon.current.color.set(snap.canDock || snap.mode === 'docking' ? '#7cffb2' : '#ffb066')
      beacon.current.emissiveIntensity = 1.2 + hot * 3.2
    }

    // §193 捕获夹爪：随 HARD MATE 进度从对接环外缘收拢到锁紧半径（g 局部 XY 面，
    // 塔顶对接环外缘半径 = 5.28m/2 × 0.1 = 0.264 单位）
    const snap = approachSnapshot()
    const p = snap.mode === 'docking' || snap.mode === 'docked' ? snap.progress : 0
    const clawR = 0.36 - 0.1 * p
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
    }
  })

  return (
    <>
      {/* §201 对接港结构：10.5km 巨构的飞船级港口（塔顶 DOCK_FACE_Z 平面）——
          22m 对接视角的近景：280m 平台环 + 下垂支柱 + 面板 + 港区补光 + 暖橙标识灯 */}
      <group name="dock-port-structure" position={[0, 0, DOCK_FACE_Z]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
          <torusGeometry args={[14, 0.6, 8, 64]} />
          <meshStandardMaterial color="#3e4854" metalness={0.6} roughness={0.45} />
        </mesh>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const a = (i / 8) * Math.PI * 2
          return (
            <mesh key={i} position={[Math.cos(a) * 14, Math.sin(a) * 14, -0.6]} rotation={[0, 0, a + Math.PI / 2]} raycast={() => null}>
              <boxGeometry args={[6, 5, 1.2]} />
              <meshStandardMaterial color={i % 2 ? '#2e3742' : '#8892a0'} metalness={0.6} roughness={0.45} />
            </mesh>
          )
        })}
        {[0, 1, 2, 3].map((i) => {
          const a = (i / 4) * Math.PI * 2
          return (
            <mesh key={i} position={[Math.cos(a) * 14, Math.sin(a) * 14, -4]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
              <cylinderGeometry args={[0.4, 0.4, 8, 6]} />
              <meshStandardMaterial color="#59636e" metalness={0.6} roughness={0.45} />
            </mesh>
          )
        })}
        {/* 物理光照口径：照亮 30-100 单位外的港区结构需要数千坎德拉 */}
        <pointLight position={[0, 0, -6]} intensity={5000} distance={200} decay={1.8} color="#e8f2ff" />
        {[0, 1, 2, 3].map((i) => {
          const a = (i / 4) * Math.PI * 2
          return <BlinkDot key={i} position={[Math.cos(a) * 14, Math.sin(a) * 14, 0.8]} color="#ffb066" size={0.5} speed={1.6 + i * 0.2} />
        })}
      </group>
      {/* §201 地球弧形背景：白幕转场后已在地球轨道（挂 stage2 直系，不随站体 lookAt 旋转） */}
      <ApproachEarth />
      <group ref={groupRef} name="approachStation" visible={false}>
      <Suspense fallback={null}>
        {USE_V3_MODEL ? (
          /* WP-2 v3 精模主链（48 段主环 + 内环 + 辐条 + 中央舱 + 脊柱 + 太阳翼 + 发动机 + 对接瓣） */
          <group name="approach-station-v3" scale={V3_MODEL_SCALE}>
            {/* compact 简化层：对接链远景/近景合批用普通盒，避开高细分倒角盒的三角峰值 */}
            <NavigatorStationModel compact />
          </group>
        ) : (
          /* 旧 GLB 兜底（?stationLegacy=1 回滚）：贴图 PBR 版，材质分级见上方 model useMemo */
          <primitive object={model} />
        )}
      </Suspense>
      {/* §200 方舟化加装：THE ARK ISS 原型（多层环/辐条/板阵/挂舱），与站体同空间随动；
          §201 scale = MODEL_TO_UNITS×10：基准半径 15.08×34.813 = 525 = 新站体半径 */}
      <ArkUpgrade scale={MODEL_TO_UNITS * 10} />
      {/* §193 对接港导引灯环（双圈，位于塔顶对接面，环面朝向飞船） */}
      <group name="dock-port-lights" position={[0, 0, DOCK_FACE_Z]}>
        <GlowRing radius={0.3} tube={0.02} color="#7fe9ff" tilt={0} opacity={0.5} />
        <GlowRing radius={0.42} tube={0.015} color="#7cffb2" tilt={0} opacity={0.35} />
      </group>
      {/* §151 捕获夹爪 ×3：随 progress 收拢（useFrame 驱动位置） */}
      {[0, 1, 2].map((i) => (
        <group key={i} name={`dock-claw-${i}`} ref={(el) => { claws.current[i] = el }}>
          <mesh raycast={() => null}>
            <boxGeometry args={[0.22, 0.08, 0.1]} />
            <meshStandardMaterial color="#5a6a7c" metalness={0.8} roughness={0.35} />
          </mesh>
          <mesh position={[0.11, 0, 0.05]} raycast={() => null}>
            <boxGeometry args={[0.06, 0.12, 0.05]} />
            <meshStandardMaterial color="#ffb545" metalness={0.6} roughness={0.4} emissive="#ffb545" emissiveIntensity={0.4} />
          </mesh>
        </group>
      ))}
      {/* §151 接触闪光/火花：硬对接末段可见（Points 单 draw call，命名在本体便于断言） */}
      <group ref={contactFx} visible={false}>
        <RisingSparks name="dock-contact-fx" count={40} radius={0.5} height={0.9} color="#cfeeff" speed={2.2} origin={[0, 0, DOCK_FACE_Z]} />
        <GlowRing radius={0.4} tube={0.04} color="#e8f6ff" tilt={0} opacity={0.8} />
      </group>
      {/* §151 环缘导航信标 ×4（左红右绿，航空惯例；沿主环外缘分布——
          §201 10.5km 站体：光球 60m / 环外缘外探 240m，巨构导航信标尺度） */}
      {[0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        const r = STATION_RING_DIAMETER / 2 - 24
        return (
          <group key={i} name={`approach-nav-${i}`}>
            <BlinkDot position={[Math.cos(a) * r, Math.sin(a) * r, 24]} color={i % 2 === 0 ? '#ff3b30' : '#7cffb2'} size={6} speed={2.0 + i * 0.3} />
          </group>
        )
      })}
    </group>
    </>
  )
}
