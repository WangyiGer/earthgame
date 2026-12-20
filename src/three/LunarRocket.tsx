import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF, useTexture } from '@react-three/drei'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { useGame } from '../store/useStore'
import { LUNA_ROCKET_POS, ignitionRamp, rocketLiftAt } from './lunarLaunch'
import { BOARD_DURATION, launchClock, liftTime } from './rocketTimeline'
import { SEP_FIRE, stage1Drop, stage2Boost } from './rocket/separation'
import { PITCH_AXIS, PITCH_DIR, downrangeAt, pitchAt } from './rocket/pitchOver'
import { advanceCoast, coastAt, coastClock, resetCoast } from './rocket/coast'
import RocketSequence from './RocketSequence'
import CockpitView from './CockpitView'
import EvaView from './EvaView'
import CockpitCabin from './rocket/CockpitCabin'
import ApproachTarget from './rocket/ApproachTarget'
import DockingCamera from './DockingCamera'
import LaunchPlume from './rocket/LaunchPlume'
import VacuumPlume from './rocket/VacuumPlume'
import SeparationFX from './rocket/SeparationFX'
import LaunchShockwave from './rocket/LaunchShockwave'
import LaunchCryoVent from './rocket/LaunchCryoVent'
import RocketCargo from './rocket/RocketCargo'
import LunaCargoDepot from './rocket/LunaCargoDepot'
import LunaPadDeflector from './models/LunaPadDeflector'
import LunaPadUmbilicals from './models/LunaPadUmbilicals'
import { mergedBoxes, type BoxSpec } from './models/Greebles'
import { heightAt } from './terrainMath'
import { warmPrograms } from './warmPrograms'
import { isReturnRoute } from './rocket/plumePalette'
import { buildLiveryMaterial, buildRocketMaterials } from './rocket/rocketMaterials'
import { surface } from './materials/palette'

const GLB = '/models/rocket/lunar_rocket.glb'
/** 箭体底面离发射台面高度：喷管口要露在台面之上，不能埋进平台 */
const DECK_OFFSET = 0.1

/** 阶段 BU：夹钳底座 + 夹持颚（同为 steelMid 表面）合并成 1 个几何，8 只夹钳共用（3 mesh → 2 mesh/只） */
let clampGeo: THREE.BufferGeometry | null = null
function getHoldClampGeo(): THREE.BufferGeometry {
  if (!clampGeo) {
    const specs: BoxSpec[] = [
      { p: [0, 0.05, 0], s: [0.24, 0.12, 0.24] },
      { p: [-0.18, 0.1, 0], s: [0.2, 0.09, 0.14] },
    ]
    clampGeo = mergedBoxes(specs)
  }
  return clampGeo
}

/* ---------------- §BX 发射台工装实例化（5 根勤务摆臂 + 8 只 hold-down 夹钳） ---------------- */
/** 5 根摆臂挂点高度（塔架局部 y；摆臂组在塔架局部 [0, y - 3.4, 0]） */
const SWING_ARM_Y = [1.1, 2.5, 3.9, 5.2, 6.4]
const SWING_ARM_COUNT = SWING_ARM_Y.length
const CLAMP_COUNT = 8
const CLAMP_RADIUS = 2.35
// 摆臂 3 个实体件几何（原为每根摆臂内联 boxGeometry / cylinderGeometry，实例化后模块级共享）
const SWING_BAR_GEO = new THREE.BoxGeometry(1.6, 0.09, 0.14)
const SWING_PIPE_GEO = new THREE.CylinderGeometry(0.024, 0.024, 1.45, 8)
const SWING_BLOCK_GEO = new THREE.BoxGeometry(0.12, 0.12, 0.12)
// 夹钳释放灯小方块（原每只夹钳内联 boxGeometry 0.06 × 0.045 × 0.06）
const CLAMP_LIGHT_GEO = new THREE.BoxGeometry(0.06, 0.045, 0.06)
// 相对摆臂组原点的局部矩阵：臂杆 [-0.85, 0, 0]；管线 [-0.9, -0.1, 0.06] 且绕 Z 转 90°；端块 [-1.45, 0.02, 0.06]
const ARM_BAR_LOCAL = new THREE.Matrix4().makeTranslation(-0.85, 0, 0)
const ARM_PIPE_LOCAL = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(-0.9, -0.1, 0.06)
const ARM_BLOCK_LOCAL = new THREE.Matrix4().makeTranslation(-1.45, 0.02, 0.06)
// 夹钳释放灯相对夹钳组的局部偏移 [-0.31, 0.12, 0]
const CLAMP_LIGHT_LOCAL = new THREE.Matrix4().makeTranslation(-0.31, 0.12, 0)
const CLAMP_ANGLES = Array.from({ length: CLAMP_COUNT }, (_, i) => (i / CLAMP_COUNT) * Math.PI * 2)
const CLAMP_LIT_WARM = new THREE.Color('#ffb066')
const CLAMP_LIT_COOL = new THREE.Color('#7cffb2')

// §BD 俯仰程序用到的复用对象（模块级：每帧不 new）
const PITCH_AXIS_V = new THREE.Vector3(PITCH_AXIS[0], PITCH_AXIS[1], PITCH_AXIS[2])
const UP_Y = new THREE.Vector3(0, 1, 0)
const qPitch = new THREE.Quaternion()
const qRoll = new THREE.Quaternion()
const qWobble = new THREE.Quaternion()
const wobbleEuler = new THREE.Euler()

/**
 * 涂装贴花（UEG 标识）的圆柱弧段尺寸。
 * 原尺寸 1.55 高 × 0.92 rad 弧长在近景读作"整面墙的广告牌"——
 * 真实运载火箭的标识通常只占一到两块壁板。整体减半后，
 * 贴图纹素密度同时翻倍，近景字口反而更锐。
 */
const LIVERY = { y: 3.05, h: 0.775, arc: 0.46 }

interface Parts {
  hatchL: THREE.Object3D | null
  hatchR: THREE.Object3D | null
  ramp: THREE.Object3D | null
  /** 廊桥的基础俯仰角（glTF Y-up 转换已写进节点 rotation，动画必须叠加而不是覆盖） */
  rampBaseX: number
}

/** §182 M3 姿态灯：左红右绿航行灯 + 顶部白信标，慢闪（纯装饰 raycast off）。 */
function AttitudeLights() {
  const red = useRef<THREE.MeshBasicMaterial>(null)
  const green = useRef<THREE.MeshBasicMaterial>(null)
  const beacon = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const blink = (Math.sin(t * 2.4) + 1) / 2 > 0.5 ? 1 : 0.15
    if (red.current) red.current.opacity = 0.35 + 0.65 * blink
    if (green.current) green.current.opacity = 0.35 + 0.65 * blink
    if (beacon.current) beacon.current.opacity = 0.2 + 0.8 * ((Math.sin(t * 5) + 1) / 2)
  })
  return (
    <group name="attitude-lights">
      <mesh position={[-1.06, 2.2, 0]} raycast={() => null}>
        <sphereGeometry args={[0.05, 8, 8]} />
        <meshBasicMaterial ref={red} color="#ff3b30" transparent />
      </mesh>
      <mesh position={[1.06, 2.2, 0]} raycast={() => null}>
        <sphereGeometry args={[0.05, 8, 8]} />
        <meshBasicMaterial ref={green} color="#7cffb2" transparent />
      </mesh>
      <mesh position={[0, 6.4, 0]} raycast={() => null}>
        <sphereGeometry args={[0.06, 8, 8]} />
        <meshBasicMaterial ref={beacon} color="#ffffff" transparent />
      </mesh>
    </group>
  )
}

/** 勤务塔格构桁架主体（合并为单个几何：4 主弦杆 + 8 层横框 + 交叉斜撑 + 3 层检修平台 + 避雷针） */
function ServiceTowerMast() {
  const geo = useMemo(() => {
    const specs: BoxSpec[] = []
    const hw = 0.14
    const h = 6.8
    // 基础锚固台
    specs.push({ p: [0, -3.26, 0], s: [0.64, 0.28, 0.64] })
    // 四根立柱弦杆
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        specs.push({ p: [sx * hw, 0, sz * hw], s: [0.055, h, 0.055] })
      }
    }
    // 8 层水平横框 + 交叉斜撑
    const bays = 8
    const bayH = h / bays
    for (let i = 0; i <= bays; i++) {
      const y = -h / 2 + i * bayH
      for (const sz of [-hw, hw]) specs.push({ p: [0, y, sz], s: [hw * 2 + 0.04, 0.04, 0.04] })
      for (const sx of [-hw, hw]) specs.push({ p: [sx, y, 0], s: [0.04, 0.04, hw * 2 + 0.04] })
      if (i < bays) {
        const ym = y + bayH / 2
        const diagLen = Math.hypot(hw * 2, bayH)
        const ang = Math.atan2(hw * 2, bayH) * (i % 2 === 0 ? 1 : -1)
        for (const sz of [-hw, hw]) specs.push({ p: [0, ym, sz], s: [0.028, diagLen, 0.028], r: [0, 0, ang] })
        for (const sx of [-hw, hw]) specs.push({ p: [sx, ym, 0], s: [0.028, diagLen, 0.028], r: [-ang, 0, 0] })
      }
    }
    // 3 层悬挑检修平台 + 护栏（放在 +X 侧，避开 -X 摆臂扫掠层）
    for (const py of [1.1, 3.9, 6.4]) {
      const ly = py - 3.4
      specs.push({ p: [0.34, ly - 0.06, 0], s: [0.46, 0.05, 0.56] })
      specs.push({ p: [0.55, ly + 0.14, 0], s: [0.03, 0.36, 0.54] })
      for (const sz of [-0.26, 0.26]) {
        specs.push({ p: [0.34, ly + 0.3, sz], s: [0.46, 0.03, 0.03] })
      }
    }
    // 塔顶避雷针与横担
    specs.push({ p: [0, 3.85, 0], s: [0.03, 0.9, 0.03] })
    specs.push({ p: [0, 3.5, 0], s: [0.48, 0.035, 0.04] })
    return mergedBoxes(specs)
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <>
      <mesh geometry={geo} castShadow raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      <mesh position={[0, 4.32, 0]} raycast={() => null}>
        <sphereGeometry args={[0.045, 8, 8]} />
        <meshBasicMaterial color="#ff4a2c" toneMapped={false} />
      </mesh>
    </>
  )
}

/**
 * §BR 尾焰组：只订阅「是不是返航（暖色尾焰 / 货箱）」这一个布尔量。
 * 原先 warm 在 LunarRocket 里算：startRocket 落库 rocketRoute / rocketCargo 时
 * 整棵箭体子树（箭体+站体+座舱）跟着重渲染一次；拆出来后只有这两条尾焰组件响应。
 */
function Plumes({
  stage1,
  stage2,
}: {
  stage1: React.RefObject<THREE.Group | null>
  stage2: React.RefObject<THREE.Group | null>
}) {
  const warm = useGame((s) => isReturnRoute(s.rocketRoute))
  return (
    <>
      <LaunchPlume rigRef={stage1} warm={warm} />
      <VacuumPlume stageRef={stage2} warm={warm} />
    </>
  )
}

/**
 * 月面重型登月火箭。
 * ------------------------------------------------------------
 * 几何来自 Blender（`电影还原工坊/blender/build_lunar_rocket.py`，1:1 游戏单位），
 * 按材质分网格、并**按级拆成 rl1_* / rl2_* 两套对象**：
 *   一级 rl1_*：外扩尾裙 + 4 台主发动机 + 箱体 + 级间段 + 分离法兰/反推/推冲器 + 舱门平台
 *   二级 rl2_*：真空主发动机（飞行时藏在级间段里）+ 箱体 + 整流罩 + 逃逸塔
 * 两端在运行时各自成组，分离后各走各的位移（`rocket/separation.ts`）。
 *
 * 贴图在运行时挂载（`rocketMaterials.ts`）：法线制造板缝/铆钉，粗糙度制造磨光与积灰。
 * 锚点空节点（rl1_marker / rl2_marker / stage2_nozzle / interstage / RocketCamera*）
 * 同样来自模型，改几何不用改代码。
 */
export default function LunarRocket() {
  const rig = useRef<THREE.Group>(null)
  const stage1 = useRef<THREE.Group>(null)
  const stage2 = useRef<THREE.Group>(null)
  const parts = useRef<Parts>({ hatchL: null, hatchR: null, ramp: null, rampBaseX: 0 })
  const bellGlow = useRef<THREE.Mesh>(null)
  const padGlow = useRef<THREE.PointLight>(null)
  const doorLight = useRef<THREE.PointLight>(null)
  /** 座舱滑行段的缓慢滚转（静止感会毁掉"在太空里"的错觉） */
  const roll = useRef(0)
  /** 二级蒙皮：进舱后要整片隐藏，否则舷窗外看到的是这层壳的内表面 */
  const skin = useRef<THREE.Object3D[]>([])
  /** 交会目标（空间站）根节点：对接机位要读它的世界坐标 */
  const stationRef = useRef<THREE.Group>(null)
  /** G2 返航货箱 / 去程氦-3罐的挂载组（挂在二级箱体上） */
  const podsGroup = useRef<THREE.Group>(null)
  /** 勤务塔摆臂（§BX）：臂杆 / 管线 / 端块 3 个 InstancedMesh（各 5 实例）+ 5 个受载灯小件（随各自摆臂旋转） */
  const swingBar = useRef<THREE.InstancedMesh>(null)
  const swingPipe = useRef<THREE.InstancedMesh>(null)
  const swingBlock = useRef<THREE.InstancedMesh>(null)
  const swingArmLightGroups = useRef<(THREE.Group | null)[]>([])
  const swingArmLights = useRef<(THREE.MeshBasicMaterial | null)[]>([])
  /** 八只 hold-down 夹钳（§BX）：实体 + 释放灯各 1 个 InstancedMesh（8 实例，灯用实例色切换暖橙 / 青绿） */
  const clampBody = useRef<THREE.InstancedMesh>(null)
  const clampLight = useRef<THREE.InstancedMesh>(null)
  const clampLightMat = useRef<THREE.MeshBasicMaterial>(null)
  const clampHeldPrev = useRef<boolean | null>(null)
  const padTmp = useMemo(() => ({ obj: new THREE.Object3D(), mat: new THREE.Matrix4() }), [])
  const clampFlash = useRef<THREE.PointLight>(null)

  /**
   * §BR：不再订阅 gameState / playerPrompt。舱门与廊桥的「开/关」只在 useFrame 里用
   * （shift / ramp 阻尼 / 舱门灯颜色，见下方 useFrame），直接读 store 即可；
   * 原先在渲染期订阅会让每次过场状态切换（BOARDING/FLIGHT/COCKPIT…）或提示出现/消失
   * 都重渲染整棵箭体 + 站体 + 座舱子树（NavigatorStationModel / CockpitCabin /
   * ApproachTarget / LunaCargoDepot… dev 实测每次 40–80 ms）。
   */
  /** §BR：同样不订阅 rocketRoute / rocketCargo —— 它们在 startRocket 那一刻落库，
   *  订阅会让整棵箭体子树在登舰首帧再重渲染一次（dev 实测 79 ms）。
   *  货舱可见性 / 预热改到 useFrame 里直接读 store；尾焰暖/冷色交给下面的 Plumes 小组件自己订阅。 */
  /** §187 换景预取标记：chunk 在座舱段、GLB 在交会段各拉一次 */
  const prefetched = useRef({ chunk: false, glb: false })
  const [bx, by, bz] = LUNA_ROCKET_POS
  /** 发射场外侧的物资堆场：与箭体错开 5 个单位，做尺度锚点与"星球产物"实体 */
  const depotX = bx + 5.4
  const depotZ = bz + 1.5
  const depotPos: [number, number, number] = [depotX, heightAt(depotX, depotZ), depotZ]

  /**
   * §255 货舱材质预热：`rocketCargo` 在按 E 的那一刻才落库，He3 罐的 5 个材质
   * 到这一刻才 new；等点火后罐子第一次入画，4 个 program 现编 ≈ 5s。
   * 这里在货舱真正挂载后，对**货舱组**做一次定向编译 —— 灯光取真实场景，
   * 材质只遍历货舱组（不是整棵树），登舰过渡期就能编完。
   * §BR：由 useEffect 改为在 useFrame 中触发（原 effect 依赖 rocketCargo 订阅）。
   */
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const cargoWarm = useRef(false)
  const cargoWarmTries = useRef(0)

  /**
   * §BX 发射台工装：摆臂 3 桶 + 夹钳 2 桶的实例矩阵 / 受载灯透明度 / 夹钳灯实例色（每帧由 useFrame 调用）。
   * 原实现 5 根摆臂 × 4 mesh + 8 只夹钳 × 2 mesh = 36 mesh（各带内联材质）→ 现 5 个 InstancedMesh + 5 个灯小件 = 10 mesh。
   */
  const writePadRig = useCallback(
    (lt: number, inSequence: boolean) => {
      const { obj, mat } = padTmp
      // 勤务摆臂：点火后按 0.04s 间隔逐根撤收（rotation.y = -1.16k）；非发射态复位展开
      for (let i = 0; i < SWING_ARM_COUNT; i++) {
        const k = inSequence ? THREE.MathUtils.smoothstep(lt, 0.5 + i * 0.04, 1.12 + i * 0.04) : 0
        const ang = -1.16 * k
        obj.position.set(0, SWING_ARM_Y[i] - 3.4, 0)
        obj.rotation.set(0, ang, 0)
        obj.scale.set(1, 1, 1)
        obj.updateMatrix()
        mat.multiplyMatrices(obj.matrix, ARM_BAR_LOCAL)
        swingBar.current?.setMatrixAt(i, mat)
        mat.multiplyMatrices(obj.matrix, ARM_PIPE_LOCAL)
        swingPipe.current?.setMatrixAt(i, mat)
        mat.multiplyMatrices(obj.matrix, ARM_BLOCK_LOCAL)
        swingBlock.current?.setMatrixAt(i, mat)
        const g = swingArmLightGroups.current[i]
        if (g) g.rotation.y = ang
        const light = swingArmLights.current[i]
        if (light) light.opacity = 0.8 * (1 - k)
      }
      if (swingBar.current) swingBar.current.instanceMatrix.needsUpdate = true
      if (swingPipe.current) swingPipe.current.instanceMatrix.needsUpdate = true
      if (swingBlock.current) swingBlock.current.instanceMatrix.needsUpdate = true

      // hold-down 夹钳：1.02→1.24s 释放，向外摆 0.55rad、下沉 0.07、Y 压扁 0.38
      const clampK = inSequence ? THREE.MathUtils.smoothstep(lt, 1.02, 1.24) : 0
      const clampHeld = !inSequence || lt < 1.12
      for (let i = 0; i < CLAMP_COUNT; i++) {
        const a = CLAMP_ANGLES[i]
        obj.position.set(Math.cos(a) * CLAMP_RADIUS, 0.2 - 0.07 * clampK, Math.sin(a) * CLAMP_RADIUS)
        obj.rotation.set(0, -a + 0.55 * clampK, 0)
        obj.scale.set(1, 1 - 0.38 * clampK, 1)
        obj.updateMatrix()
        clampBody.current?.setMatrixAt(i, obj.matrix)
        mat.multiplyMatrices(obj.matrix, CLAMP_LIGHT_LOCAL)
        clampLight.current?.setMatrixAt(i, mat)
      }
      if (clampBody.current) clampBody.current.instanceMatrix.needsUpdate = true
      if (clampLight.current) clampLight.current.instanceMatrix.needsUpdate = true
      const cm = clampLightMat.current
      if (cm) cm.opacity = clampHeld ? 0.9 : 0.75 * (1 - clampK) + 0.08
      // 实例色只在“释放前 / 后”切换一次（材质基色为白，实例色 = 灯色）
      if (clampHeldPrev.current !== clampHeld && clampLight.current) {
        clampHeldPrev.current = clampHeld
        const c = clampHeld ? CLAMP_LIT_WARM : CLAMP_LIT_COOL
        for (let i = 0; i < CLAMP_COUNT; i++) clampLight.current.setColorAt(i, c)
        if (clampLight.current.instanceColor) clampLight.current.instanceColor.needsUpdate = true
      }
    },
    [padTmp],
  )

  /** 挂载即写静态姿态（k = 0）+ 初始灯色暖橙：避免首帧实例矩阵为单位阵堆在塔 / 台心 */
  useLayoutEffect(() => {
    writePadRig(0, false)
    if (clampLight.current && clampHeldPrev.current === null) {
      clampHeldPrev.current = true
      for (let i = 0; i < CLAMP_COUNT; i++) clampLight.current.setColorAt(i, CLAMP_LIT_WARM)
      if (clampLight.current.instanceColor) clampLight.current.instanceColor.needsUpdate = true
    }
  }, [writePadRig])

  useFrame((state, delta) => {
    // §BR：状态直接读 store（不再由订阅值捕获），避免 gameState 变化重渲染整棵火箭子树
    const st = useGame.getState()
    const gs = st.gameState
    /** 舱门/廊桥打开：FPS_ACTIVE 且正对着交互提示（与改前 `open` 判定逐字等价） */
    const open = gs === 'FPS_ACTIVE' && !!st.playerPrompt
    /** 货舱可见性：月→站看 He3；返航看合金/组件。去程的发射成本不算货。 */
    const cargoVisible =
      !!st.rocketCargo &&
      (Math.floor(st.rocketCargo.he3) > 0 ||
        (isReturnRoute(st.rocketRoute) &&
          Math.floor(st.rocketCargo.alloy) + Math.floor(st.rocketCargo.components) > 0))
    if (!cargoVisible) {
      cargoWarm.current = false
      cargoWarmTries.current = 0
    } else if (!cargoWarm.current && cargoWarmTries.current++ < 120) {
      // 最多等 120 帧（≈2s）让货舱组挂载完成，与原 setTimeout 40×50ms 的耐心一致
      const g = podsGroup.current
      if (g && g.children.length > 0) {
        cargoWarm.current = true
        void warmPrograms(gl, g, camera, scene)
      }
    }
    // §187 换景预取：座舱段起预取站内场景 chunk，交会段再预取站内 GLB（2.9MB）。
    // 把 commitArrival 时的大头（chunk 拉取/执行 + GLB 下载/解析）搬进交会段
    // 20s+ 的富余窗口——实测不预取时到站换景会冻结 ~12s（三帧 3.8/3.5/4.5s）。
    const inCockpitStates = gs === 'ROCKET_COCKPIT' || gs === 'ROCKET_APPROACH' || gs === 'ROCKET_DOCKING'
    if (!prefetched.current.chunk && inCockpitStates) {
      prefetched.current.chunk = true
      import('./StationInterior').catch(() => {})
    }
    if (!prefetched.current.glb && inCockpitStates) {
      prefetched.current.glb = true
      // 站内全部 GLB：主模型 + StationDressing/StationCrew 的道具（不预取的话
      // 这些会在白幕揭开后逐个 Suspend→恢复，实测造成 3s 级的二次冻结帧）
      useGLTF.preload('/models/SM_StationInterior.glb')
      useGLTF.preload('/models/props/barrel_03.glb')
      useGLTF.preload('/models/props/container_blue.glb')
      useGLTF.preload('/models/props/power_box_01.glb')
      useGLTF.preload('/models/props/worker.glb')
      // §BE：舷窗地球三张贴图（StationInteriorFX 的 WindowEarth 直接 useTexture，无独立 Suspense）。
      // 原先这一组拖到交会段才预取：StationPrewarm 门户恰在交会切入同一刻挂载去
      // useGLTF/useTexture → 未命中缓存就 Suspend → 冒泡到 Canvas 级 Suspense，整棵子树
      // （含 PostFX composer）被卸掉，主场景退回 R3F 直出画布渲染（srgb+ACES 变体同步重编
      // 4 个站体材质 ~2s）。提前到座舱段（12s 富余窗口）预取，交会切入时全部已在缓存。
      useTexture.preload('/textures/earth-day-frozen-4k.jpg')
      useTexture.preload('/textures/earth-clouds-4k-hi.jpg')
      useTexture.preload('/textures/earth-clouds-alpha-2k.png')
    }
    // §BH：EVA_WALK 也纳入序列态 —— 出舱时箭体保持当前滑行位姿
    // （此前一按 F 箭体就落回发射台，EVA 变成在发射台边飘着）。
    const inSequence =
      gs === 'ROCKET_BOARDING' ||
      gs === 'ROCKET_FLIGHT' ||
      gs === 'ROCKET_COCKPIT' ||
      gs === 'ROCKET_APPROACH' ||
      gs === 'ROCKET_DOCKING' ||
      gs === 'EVA_WALK' ||
      gs === 'SCENE_TRANSITION'
    const flightT =
      launchClock.t0 === null ? 0 : Math.max(0, state.clock.elapsedTime - launchClock.t0 - BOARD_DURATION)
    // §BH 座舱滑行：主机 MECO 后 `lt` 被 `liftTime` 封顶（动力段曲线冻结），
    // 之后 12 s 由 `coast` 接管 —— 无动力抛体继续爬升（月 g = 1.62 m/s²）。
    // 滑行时钟只在座舱态推进（EVA / 交会 / 对接 / 白幕冻结 → 回舱后从原处续上）；
    // 未 MECO（cut=null）时复位，保证每次发射都从 0 起算。
    if (gs === 'ROCKET_COCKPIT' && launchClock.cut !== null) advanceCoast(launchClock.cut, Math.min(delta, 0.25))
    else if (launchClock.cut === null) resetCoast()
    const coast = coastAt(launchClock.cut, coastClock.t)
    const lt = liftTime(flightT)
    const lift = inSequence ? rocketLiftAt(lt) + coast.lift : 0
    const thrust = inSequence ? ignitionRamp(lt) : 0
    const drop = inSequence ? stage1Drop(lt) : 0
    const boost = inSequence ? stage2Boost(lt) : 0
    // 舱内两段（座舱 + 交会）共用同一台舱内相机；对接段相机已出舱，滚转冻结
    const coasting = gs === 'ROCKET_COCKPIT' || gs === 'ROCKET_APPROACH'

    // 勤务摆臂（逐根错峰撤收）+ hold-down 夹钳（释放摆开 / 灯变色）：§BX 实例矩阵与灯统一由 writePadRig 写
    writePadRig(lt, inSequence)
    if (clampFlash.current) {
      const pulse = inSequence ? Math.exp(-Math.pow((lt - 1.12) / 0.095, 2)) : 0
      clampFlash.current.intensity = pulse * 16
      // §257：不再切 visible。灯数一变，three 会按新灯数把整场受光材质重编一遍，
      // 点火那一帧就是被这一下顶到 6s 的。恒定在场景里只收 intensity。
    }

    // §BD 升空俯仰程序（重力转弯）：姿态用四元数合成 ——
    //   qPitch（绕世界水平轴把纵轴 +Y 倒向下程方向 PITCH_DIR）
    //   · qRoll（座舱滑行段绕箭体纵轴的缓滚）
    //   · qWobble（原有 ±1° 发动机微振，作用在箭体局部系）
    // 角度与下程位移都取自 lt（MECO 封顶）→ 与竖直位移一起冻结在滑行姿态。
    const pitch = inSequence ? pitchAt(lt) : 0
    // §BH 下程同样叠加滑行分量（与动力段 sin(PITCH_MAX) 同斜率 → 位置连续、无折角）
    const dr = inSequence ? downrangeAt(lt) + coast.downrange : 0
    if (rig.current) {
      rig.current.position.set(bx + PITCH_DIR[0] * dr, by + DECK_OFFSET + lift, bz + PITCH_DIR[1] * dr)
      // 座舱段给一个约 2.9°/s 的缓滚：相机挂在舱里，滚转 = 整个视野缓慢平移，
      // 这是"滑行中"最强的体感线索（否则画面完全静止，读作悬停）。
      // 交会段必须把滚转收干净：对接要求姿态稳定，而且空间站挂在二级组下，
      // 船一转，窗外的站就跟着转，看起来像"空间站在自转"。
      if (gs === 'ROCKET_COCKPIT') roll.current += delta * 0.05
      else if (gs === 'ROCKET_APPROACH' || gs === 'ROCKET_DOCKING' || gs === 'SCENE_TRANSITION') roll.current = THREE.MathUtils.damp(roll.current, 0, 1.1, delta)
      qPitch.setFromAxisAngle(PITCH_AXIS_V, pitch)
      // §BH：EVA 期间保持当前滚转（出舱时箭体不跳回 0°，回舱后从原角度续滚）
      qRoll.setFromAxisAngle(UP_Y, coasting || gs === 'ROCKET_DOCKING' || gs === 'EVA_WALK' ? roll.current : 0)
      wobbleEuler.set(
        inSequence && lt > 2.2 ? Math.sin(lt * 0.62) * 0.012 : 0,
        0,
        inSequence && lt > 1 ? Math.sin(lt * 0.9) * 0.018 : 0,
      )
      qWobble.setFromEuler(wobbleEuler)
      // 非序列态：pitch=0 / roll=0 / wobble=0 → 单位四元数，箭体复位立在发射台
      rig.current.quaternion.copy(qPitch).multiply(qRoll).multiply(qWobble)
    }

    // 分离：一级掉队 + 受力不均带来的缓慢翻滚；二级继续爬升
    if (stage1.current) {
      stage1.current.position.y = -drop
      const spin = lt - SEP_FIRE
      if (spin > 0.3) {
        // 翻滚幅度随分离时间增长但封顶：真实一级会越转越快，这里只求"轻微失衡"的观感
        const amp = Math.min(1, spin * 0.5)
        stage1.current.rotation.x = Math.sin(spin * 1.15) * 0.28 * amp
        stage1.current.rotation.z = Math.cos(spin * 0.86) * 0.18 * amp
      } else {
        stage1.current.rotation.x = THREE.MathUtils.damp(stage1.current.rotation.x, 0, 6, delta)
        stage1.current.rotation.z = THREE.MathUtils.damp(stage1.current.rotation.z, 0, 6, delta)
      }
    }
    if (stage2.current) stage2.current.position.y = boost

    // 进舱：相机贴近座椅（座位坐标系里 distance≈0）时把二级蒙皮收起来。
    // 用距离而不是用"状态"判断 —— 落座过渡期间相机从 14 单位外飞进来，
    // 早隐藏会在画面上凭空少掉一节箭体，晚隐藏会让舷窗里是一堵墙。
    if (coasting && stage2.current && skin.current.length === 0) {
      // 必须收**整级**网格，而不是只收蒙皮：
      // 舷窗开口之外还有 RCS 喷口、电缆槽、红色色环（都在 rl2_* 里），
      // 它们半径 0.86~0.93，正好从 0.78 的舱壁里戳出来，
      // 从舱内看是一堆悬在半空的零件。舱内本来就看不到自己的外形，整级隐藏最干净。
      stage2.current.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o.name.startsWith('rl2')) skin.current.push(o)
      })
    }
    // §BB：**一进座舱态就收整级蒙皮**。旧逻辑等相机贴到座位（distance<1.2）才收，
    // 于是移交过渡（1.25s 混合 + 0.6s 归零）里相机是从舱外 3 单位往舱里飞，
    // 中途满屏都是二级外皮与环形零件（实拍 035/036「穿墙」白墙）= 穿帮。
    // 现在 coasting 一开始就整级隐藏：相机从舱外看进来直接是敞开的座舱内景
    // （舱壁 BackSide，从外看不挡），再平滑落座；对接段仍恢复外皮给舱外机位。
    if (skin.current.length) {
      const hideSkin = coasting
      for (const o of skin.current) if (o.visible === hideSkin) o.visible = !hideSkin
    }

    // 货舱挂载：按实际 rocketCargo 显示（氦-3罐 / 返航货箱）；
    // 进舱后与蒙皮一起收起，否则舷窗视野里会看到挂在舱壁外的箱子贴脸。
    if (podsGroup.current) {
      podsGroup.current.visible = cargoVisible && !coasting
    }

    // 舱门 / 登舰平台
    const { hatchL, hatchR, ramp, rampBaseX } = parts.current
    const shift = open ? 0.44 : 0.18
    if (hatchL) hatchL.position.x = THREE.MathUtils.damp(hatchL.position.x, -shift, 8, delta)
    if (hatchR) hatchR.position.x = THREE.MathUtils.damp(hatchR.position.x, shift, 8, delta)
    if (ramp) {
      // 叠加在基础俯仰角上：直接赋 0.14 会把 Y-up 转换的 -90° 抹掉，廊桥立成一块板
      ramp.rotation.x = THREE.MathUtils.damp(ramp.rotation.x, rampBaseX + (open ? 0.14 : 0), 7, delta)
    }

    if (bellGlow.current) bellGlow.current.visible = thrust > 0.02 && lt < SEP_FIRE + 0.1
    if (doorLight.current) doorLight.current.color.set(open ? '#7cffb2' : '#7fd8ff')

    // 发射台地面反光：随高度迅速衰减（尾焰打不到地面）
    if (padGlow.current) {
      padGlow.current.intensity = thrust * 30 * Math.max(0, 1 - lift / 12)
      // §257：同上，visible 恒定，只用 intensity 收放（否则点火一帧重编全场景）。
    }

    // 出图脚本的唯一时间源：飞行秒数在页面里读，比"按箭体高度猜"稳
    if (import.meta.env.DEV) {
      ;(window as unknown as { __flight?: { t: number; lift: number; drop: number; boost: number; cut: number | null; pitch: number; downrange: number; coast: number } }).__flight = {
        t: flightT,
        lift,
        drop,
        boost,
        cut: launchClock.cut,
        pitch,
        downrange: dr,
        coast: +coastClock.t.toFixed(2),
      }
    }
  })

  return (
    <>
      {/* 固定发射台（不随火箭升空） */}
      <group name="luna-launch-pad" position={[bx, by, bz]}>
        <mesh position={[0, 0.055, 0]} receiveShadow raycast={() => null}>
          <cylinderGeometry args={[2.7, 2.95, 0.11, 48]} />
          <meshStandardMaterial {...surface('steelDark')} />
        </mesh>
        <mesh position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <ringGeometry args={[1.4, 1.62, 48]} />
          <meshBasicMaterial color="#ffb066" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
        {/* 8 只 hold-down 夹钳（§BX：实体 / 释放灯各 1 个 InstancedMesh，16 → 2 mesh；逐只变换由 writePadRig 每帧写） */}
        <instancedMesh ref={clampBody} name="hold-clamp-bodies" args={[getHoldClampGeo(), undefined, CLAMP_COUNT]} raycast={() => null}>
          <meshStandardMaterial {...surface('steelMid')} />
        </instancedMesh>
        <instancedMesh ref={clampLight} name="hold-clamp-lights" args={[CLAMP_LIGHT_GEO, undefined, CLAMP_COUNT]} raycast={() => null}>
          {/* 基色白 × 实例色（暖橙 → 释放后青绿）；透明度整组同步 */}
          <meshBasicMaterial ref={clampLightMat} color="#ffffff" transparent opacity={0.9} toneMapped={false} />
        </instancedMesh>
        {/* P1-4 导流槽 + 中央楔形挡焰偏转器（不抬高台面） */}
        <LunaPadDeflector />
        {/* 勤务塔与摆臂 */}
        <group position={[2.35, 3.4, -0.25]}>
          <ServiceTowerMast />
          {/* 5 根勤务摆臂（§BX：臂杆 / 低温管线 / 端块 → 3 个 InstancedMesh，5 根共 15 → 3 mesh；受载灯 5 个小件各自跟随摆臂旋转） */}
          <instancedMesh ref={swingBar} name="swing-arm-bars" args={[SWING_BAR_GEO, undefined, SWING_ARM_COUNT]} raycast={() => null}>
            <meshStandardMaterial {...surface('steelDark')} />
          </instancedMesh>
          {/* 摆臂下沿的低温管线：让摆臂不是一根光板，撤收时管线一起走 */}
          <instancedMesh ref={swingPipe} name="swing-arm-pipes" args={[SWING_PIPE_GEO, undefined, SWING_ARM_COUNT]} raycast={() => null}>
            <meshStandardMaterial {...surface('steelMid', { roughness: 0.48 })} />
          </instancedMesh>
          <instancedMesh ref={swingBlock} name="swing-arm-blocks" args={[SWING_BLOCK_GEO, undefined, SWING_ARM_COUNT]} raycast={() => null}>
            <meshStandardMaterial {...surface('steelLight')} />
          </instancedMesh>
          {SWING_ARM_Y.map((y, i) => (
            <group
              key={y}
              name={`swing-arm-light-${i}`}
              position={[0, y - 3.4, 0]}
              ref={(el) => {
                swingArmLightGroups.current[i] = el
              }}
            >
              {/* 摆臂末端的受载灯：撤收前暖橙，撤收后熄灭 */}
              <mesh position={[-1.52, 0.02, 0.09]} raycast={() => null}>
                <boxGeometry args={[0.09, 0.06, 0.08]} />
                <meshBasicMaterial
                  ref={(el) => {
                    swingArmLights.current[i] = el
                  }}
                  color="#ffb066"
                  transparent
                  opacity={0.8}
                  toneMapped={false}
                />
              </mesh>
            </group>
          ))}
          {/* P1-5 脐带面板 / 脱落接头 / 成束线缆（挂点避开摆臂扫掠层） */}
          <LunaPadUmbilicals />
          <mesh position={[0.18, 2.55, 0.22]} raycast={() => null}>
            <boxGeometry args={[0.18, 0.16, 0.18]} />
            <meshStandardMaterial color="#ff6a1a" emissive="#ff6a1a" emissiveIntensity={2} toneMapped={false} />
          </mesh>
        </group>
        {/* 点火冲击波：两圈薄环贴地扩散，随后被烟雾接管 */}
        <LaunchShockwave />
        {/* 点火前低温排气白雾：根部/摆臂排气口缓慢铺开 */}
        <LaunchCryoVent />
        {/* 夹钳释放时的短促冷光：只亮 0.2s，照亮台面一圈 */}
        <pointLight ref={clampFlash} name="clamp-release-light" position={[0, 0.8, 0]} color="#bfffe0" intensity={0} distance={7} decay={1.8} />
        {/* 尾焰打在地面的暖色反光（升空后自动熄灭） */}
        <pointLight ref={padGlow} position={[0, 0.75, 0]} color="#ff8a3c" intensity={0} distance={22} decay={1.9} />
        {/* 场地泛光：不能贴太近——离箭体 1 单位的高强度点光会把装甲整片打白 */}
        <pointLight position={[0, 2.6, 4.6]} color="#bfefff" intensity={1.1} distance={10} decay={1.6} />
      </group>

      {/* 发射台外侧的实体物资堆场：He3低温罐 / 合金锭 / 组件箱 */}
      <LunaCargoDepot position={depotPos} />

      {/* 可升空箭体：rig 负责整体弹道，stage1/stage2 各自负责分离后的相对位移 */}
      <group ref={rig} position={[bx, by + DECK_OFFSET, bz]}>
        <Suspense fallback={<RocketSkeleton />}>
          <RocketBody
            parts={parts}
            doorLight={doorLight}
            s1Ref={stage1}
            s2Ref={stage2}
            stationRef={stationRef}
            podsGroup={podsGroup}
          />
        </Suspense>

        {/* 喷管口点火辉光：位置=喷管出口平面。只在主发工作时可见，
            所以留在 rig 空间即可（分离前一级的下坠量还是 0）。 */}
        <mesh ref={bellGlow} position={[0, 0.14, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false} raycast={() => null}>
          <circleGeometry args={[1.02, 40]} />
          <meshBasicMaterial
            color={new THREE.Color(2.6, 1.0, 0.3)}
            transparent
            opacity={0.9}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* 双层尾焰 + 烟雾 + 火星 + 喷口动态光。挂在一级上：分离后主发已关机，
          锚点跟着一级掉队，尾焰自然收在原来的位置而不是飘在二级屁股上。
          G2：返航（重载）暖色 / 去程淡蓝 —— warm 由 Plumes 自己订阅 rocketRoute（§BR）。 */}
      <Plumes stage1={stage1} stage2={stage2} />

      {/* 级间冷气环 / 爆炸螺栓火花 / 一级反推（全部对象池，不在分离瞬间 new） */}
      <SeparationFX stage1Ref={stage1} />

      {/* 登舰 → 飞行 → 跨场景 相机导演 */}
      <RocketSequence vessel={rig} style="rocket" />
      {/* 座舱移交：高度命中后接管相机（挂到舱内座椅节点，刚体跟随不抖） */}
      <CockpitView stage2Ref={stage2} />
      {/* T2-11 舱外行走：常驻组件，仅 EVA_WALK 时接管相机（ENABLE_EVA 可一键回滚） */}
      <EvaView stage2Ref={stage2} />
      {/* 对接演出：DOCKING 时把相机摆到舱外，看飞船与站体贴合 */}
      <DockingCamera stage2Ref={stage2} stationRef={stationRef} />
    </>
  )
}

/** 加载期占位：细圆柱 + 锥头，避免发射台上出现空洞 */
function RocketSkeleton() {
  return (
    <group>
      <mesh position={[0, 2.9, 0]} raycast={() => null}>
        <cylinderGeometry args={[1.0, 1.02, 3.2, 24]} />
        <meshStandardMaterial color="#8b939b" metalness={0.3} roughness={0.9} />
      </mesh>
      <mesh position={[0, 6.4, 0]} raycast={() => null}>
        <coneGeometry args={[0.85, 3.4, 24]} />
        <meshStandardMaterial color="#8b939b" metalness={0.3} roughness={0.9} />
      </mesh>
    </group>
  )
}

/** GLB 主体：材质挂载 + 分两级 + 贴花 + 反光环境 + 可动件引用 */
function RocketBody({
  parts,
  doorLight,
  s1Ref,
  s2Ref,
  stationRef,
  podsGroup,
}: {
  parts: React.RefObject<Parts>
  doorLight: React.RefObject<THREE.PointLight | null>
  s1Ref: React.RefObject<THREE.Group | null>
  s2Ref: React.RefObject<THREE.Group | null>
  /** 交会目标根节点（挂在二级组下，随箭体姿态走） */
  stationRef: React.RefObject<THREE.Group | null>
  /** 货舱挂载组：挂在二级组下，分离后跟着二级走 */
  podsGroup: React.RefObject<THREE.Group | null>
}) {
  const { gl } = useThree()
  const gltf = useGLTF(GLB)
  const mats = useMemo(() => buildRocketMaterials(), [])
  const livery = useMemo(() => buildLiveryMaterial(), [])

  /** 把 GLB 拆成两个可独立运动的组：几何按 rl1_/rl2_ 前缀，
   *  可动件（舱门/廊桥）与锚点按语义挂到对应级。 */
  const model = useMemo(() => {
    const root = gltf.scene.clone(true)
    // attach() 用 object.matrix 做世界→局部的换算，而 GLTFLoader 只写了 position/rotation，
    // matrix 要等一次 updateMatrixWorld 才会被合成。少了这一行，锚点空节点（空几何、
    // 只有 translation）会被当成"在原点"——相机就对着箭体根部而不是级间段。
    root.updateMatrixWorld(true)
    const s1 = new THREE.Group()
    const s2 = new THREE.Group()
    const meshes: THREE.Mesh[] = []
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const src = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material | undefined
      const key = src?.name ?? ''
      mesh.material = mats[key] ?? mats.RKT_Sooth
      mesh.castShadow = true
      mesh.receiveShadow = true
      // 点击射线必须穿透箭体：否则登舰提示被遮挡、建造落点被吃掉
      mesh.raycast = () => {}
      meshes.push(mesh)
    })
    const pick = (name: string) => root.getObjectByName(name) ?? null
    for (const m of meshes) (m.name.startsWith('rl2') ? s2 : s1).attach(m)
    for (const n of ['hatch_l', 'hatch_r', 'ramp', 'rl1_marker', 'interstage']) {
      const o = pick(n)
      if (o) s1.attach(o)
    }
    for (const n of ['rl2_marker', 'stage2_nozzle', 'CockpitMount', 'RocketCameraMount', 'RocketCameraLook']) {
      const o = pick(n)
      if (o) s2.attach(o)
    }
    return { s1, s2 }
  }, [gltf, mats])

  // 可动件引用（按导出节点名取，几何再换也不用改动画代码）
  useEffect(() => {
    const rampObj = model.s1.getObjectByName('ramp') ?? null
    parts.current = {
      hatchL: model.s1.getObjectByName('hatch_l') ?? null,
      hatchR: model.s1.getObjectByName('hatch_r') ?? null,
      ramp: rampObj,
      rampBaseX: rampObj ? rampObj.rotation.x : 0,
    }
    for (const k of ['hatch_l', 'hatch_r'] as const) {
      const o = model.s1.getObjectByName(k)
      if (o) o.position.x = k === 'hatch_l' ? -0.18 : 0.18
    }
  }, [model, parts])

  // 反射环境：只作用于本组材质（scene.environment 会影响全部场景）
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const envScene = new RoomEnvironment()
    const env = pmrem.fromScene(envScene, 0.04).texture
    for (const m of Object.values(mats)) {
      if (m instanceof THREE.MeshStandardMaterial) m.envMap = env
      m.needsUpdate = true
    }
    pmrem.dispose()
    return () => {
      for (const m of Object.values(mats)) {
        if (m instanceof THREE.MeshStandardMaterial) m.envMap = null
        m.dispose()
      }
      livery.dispose()
      env.dispose()
      ;(envScene as unknown as { dispose?: () => void }).dispose?.()
    }
  }, [gl, mats, livery])

  return (
    <>
      {/* 一级：分离后下坠 + 翻滚 */}
      <group ref={s1Ref}>
        <primitive object={model.s1} />
        {/* 涂装贴花：正面 + 背面各一段圆柱面，半径略大于蒙皮避免 z-fighting */}
        <mesh position={[0, LIVERY.y, 0]} material={livery} raycast={() => null}>
          <cylinderGeometry args={[1.048, 1.052, LIVERY.h, 28, 1, true, -LIVERY.arc / 2, LIVERY.arc]} />
        </mesh>
        <mesh position={[0, LIVERY.y, 0]} material={livery} raycast={() => null}>
          <cylinderGeometry args={[1.048, 1.052, LIVERY.h, 28, 1, true, Math.PI - LIVERY.arc / 2, LIVERY.arc]} />
        </mesh>
        {/* 舱门内侧照明：颜色由 LunarRocket 的 useFrame 每帧按开门状态写入（§BR 不再经 props 传 open） */}
        <pointLight ref={doorLight} position={[0, 1.85, 1.5]} color="#7fd8ff" intensity={0.5} distance={3.4} decay={1.7} />
        {/* §182 M3 姿态灯 */}
        <AttitudeLights />
      </group>

      {/* 二级：分离后继续加速 */}
      <group ref={s2Ref}>
        <primitive object={model.s2} />
        {/* 实体货舱：月→站为氦-3罐，返航为合金/组件箱；挂在二级级间段外侧 */}
        <group ref={podsGroup} visible={false}>
          <RocketCargo />
        </group>
        {/* 座舱内景（程序化几何，位置来自模型里的 CockpitMount 锚点） */}
        <CockpitCabin />
        {/* 交会目标：位置由 approach.range 推导，挂在二级组下随箭体姿态走。
            单独再包一层 Suspense —— 空间站 GLB 冷加载挂起时只让站体缺席，
            绝不能把整支箭一起退化成占位骨架（外层 Suspense 覆盖的是 RocketBody）。 */}
        <Suspense fallback={null}>
          <ApproachTarget stage2Ref={s2Ref} groupRef={stationRef} />
        </Suspense>
      </group>
    </>
  )
}
