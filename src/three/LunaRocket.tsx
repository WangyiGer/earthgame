import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { useGame } from '../store/useStore'
import { LUNA_ROCKET_POS, ignitionRamp, rocketLiftAt } from './lunarLaunch'
import { BOARD_DURATION, launchClock, liftTime } from './rocketTimeline'
import { SEP_FIRE, stage1Drop, stage2Boost } from './rocket/separation'
import RocketSequence from './RocketSequence'
import CockpitView from './CockpitView'
import EvaView from './EvaView'
import CockpitCabin from './rocket/CockpitCabin'
import ApproachTarget from './rocket/ApproachTarget'
import DockingCamera from './DockingCamera'
import LaunchPlume from './rocket/LaunchPlume'
import VacuumPlume from './rocket/VacuumPlume'
import SeparationFX from './rocket/SeparationFX'
import CargoPods from './rocket/CargoPods'
import { isReturnRoute } from './rocket/plumePalette'
import { buildLiveryMaterial, buildRocketMaterials } from './rocket/rocketMaterials'

const GLB = '/models/rocket/lunar_rocket.glb'
/** 箭体底面离发射台面高度：喷管口要露在台面之上，不能埋进平台 */
const DECK_OFFSET = 0.1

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
  /** G2 返航货箱挂载组（返航航线才显示） */
  const podsGroup = useRef<THREE.Group>(null)

  const gameState = useGame((s) => s.gameState)
  const rocketRoute = useGame((s) => s.rocketRoute)
  /** G2 航线视觉：返航（重载）暖色尾焰 + 货箱；去程保持淡蓝 */
  const warm = isReturnRoute(rocketRoute)
  const prompt = useGame((s) => s.playerPrompt)
  const open = gameState === 'FPS_ACTIVE' && !!prompt
  const [bx, by, bz] = LUNA_ROCKET_POS

  useFrame((state, delta) => {
    const gs = useGame.getState().gameState
    const inSequence =
      gs === 'ROCKET_BOARDING' ||
      gs === 'ROCKET_FLIGHT' ||
      gs === 'ROCKET_COCKPIT' ||
      gs === 'ROCKET_APPROACH' ||
      gs === 'ROCKET_DOCKING' ||
      gs === 'SCENE_TRANSITION'
    const flightT =
      launchClock.t0 === null ? 0 : Math.max(0, state.clock.elapsedTime - launchClock.t0 - BOARD_DURATION)
    // MECO 之后位移冻结（转入滑行）：否则座舱段箭体会一路飞出月面地形盘
    const lt = liftTime(flightT)
    const lift = inSequence ? rocketLiftAt(lt) : 0
    const thrust = inSequence ? ignitionRamp(lt) : 0
    const drop = inSequence ? stage1Drop(lt) : 0
    const boost = inSequence ? stage2Boost(lt) : 0
    // 舱内两段（座舱 + 交会）共用同一台舱内相机；对接段相机已出舱，滚转冻结
    const coasting = gs === 'ROCKET_COCKPIT' || gs === 'ROCKET_APPROACH'

    if (rig.current) {
      rig.current.position.set(bx, by + DECK_OFFSET + lift, bz)
      rig.current.rotation.z = inSequence && lt > 1 ? Math.sin(lt * 0.9) * 0.018 : 0
      rig.current.rotation.x = inSequence && lt > 2.2 ? Math.sin(lt * 0.62) * 0.012 : 0
      // 座舱段给一个约 2.9°/s 的缓滚：相机挂在舱里，滚转 = 整个视野缓慢平移，
      // 这是"滑行中"最强的体感线索（否则画面完全静止，读作悬停）。
      // 交会段必须把滚转收干净：对接要求姿态稳定，而且空间站挂在二级组下，
      // 船一转，窗外的站就跟着转，看起来像"空间站在自转"。
      if (gs === 'ROCKET_COCKPIT') roll.current += delta * 0.05
      else if (gs === 'ROCKET_APPROACH') roll.current = THREE.MathUtils.damp(roll.current, 0, 1.1, delta)
      rig.current.rotation.y = coasting || gs === 'ROCKET_DOCKING' ? roll.current : 0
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
    if (skin.current.length) {
      // 座舱态下 camera.position 是"相对座椅"的局部坐标；< 1.2 表示已经贴到舱里
      const inCabin = coasting && state.camera.position.length() < 1.2
      for (const o of skin.current) if (o.visible === inCabin) o.visible = !inCabin
    }

    // G2 货箱挂载：返航（重载）才显示；进舱后与蒙皮一起收起，
    // 否则舷窗视野里会看到挂在舱壁外的箱子贴脸。
    if (podsGroup.current) {
      const inCabin = coasting && state.camera.position.length() < 1.2
      const toLuna = isReturnRoute(useGame.getState().rocketRoute)
      podsGroup.current.visible = toLuna && !inCabin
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
      padGlow.current.visible = padGlow.current.intensity > 0.2
    }

    // 出图脚本的唯一时间源：飞行秒数在页面里读，比"按箭体高度猜"稳
    if (import.meta.env.DEV) {
      ;(window as unknown as { __flight?: { t: number; lift: number; drop: number; boost: number; cut: number | null } }).__flight = {
        t: flightT,
        lift,
        drop,
        boost,
        cut: launchClock.cut,
      }
    }
  })

  return (
    <>
      {/* 固定发射台（不随火箭升空） */}
      <group position={[bx, by, bz]}>
        <mesh position={[0, 0.055, 0]} receiveShadow raycast={() => null}>
          <cylinderGeometry args={[2.7, 2.95, 0.11, 48]} />
          <meshStandardMaterial color="#242d35" metalness={0.65} roughness={0.52} />
        </mesh>
        <mesh position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <ringGeometry args={[1.4, 1.62, 48]} />
          <meshBasicMaterial color="#ffb066" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
        {Array.from({ length: 8 }).map((_, i) => {
          const a = (i / 8) * Math.PI * 2
          return (
            <mesh key={i} position={[Math.cos(a) * 2.35, 0.2, Math.sin(a) * 2.35]} raycast={() => null}>
              <boxGeometry args={[0.22, 0.11, 0.22]} />
              <meshStandardMaterial color="#3b4b57" metalness={0.7} roughness={0.38} />
            </mesh>
          )
        })}
        {/* 勤务塔与摆臂 */}
        <group position={[2.35, 3.4, -0.25]}>
          <mesh raycast={() => null}>
            <boxGeometry args={[0.22, 6.8, 0.22]} />
            <meshStandardMaterial color="#3d4d59" metalness={0.74} roughness={0.36} />
          </mesh>
          {[1.1, 2.5, 3.9, 5.2, 6.4].map((y) => (
            <mesh key={y} position={[-0.85, y - 3.4, 0]} raycast={() => null}>
              <boxGeometry args={[1.6, 0.09, 0.14]} />
              <meshStandardMaterial color="#2b3741" metalness={0.7} roughness={0.42} />
            </mesh>
          ))}
          <mesh position={[0.18, 2.55, 0.22]} raycast={() => null}>
            <boxGeometry args={[0.18, 0.16, 0.18]} />
            <meshStandardMaterial color="#ff6a1a" emissive="#ff6a1a" emissiveIntensity={2} toneMapped={false} />
          </mesh>
        </group>
        {/* 尾焰打在地面的暖色反光（升空后自动熄灭） */}
        <pointLight ref={padGlow} position={[0, 0.75, 0]} color="#ff8a3c" intensity={0} distance={22} decay={1.9} />
        {/* 场地泛光：不能贴太近——离箭体 1 单位的高强度点光会把装甲整片打白 */}
        <pointLight position={[0, 2.6, 4.6]} color="#bfefff" intensity={1.1} distance={10} decay={1.6} />
      </group>

      {/* 可升空箭体：rig 负责整体弹道，stage1/stage2 各自负责分离后的相对位移 */}
      <group ref={rig} position={[bx, by + DECK_OFFSET, bz]}>
        <Suspense fallback={<RocketSkeleton />}>
          <RocketBody parts={parts} open={open} doorLight={doorLight} s1Ref={stage1} s2Ref={stage2} stationRef={stationRef} />
        </Suspense>

        {/* G2 返航货箱：重载合金/组件挂一圈发光集装箱（去程/进舱自动隐藏） */}
        <group ref={podsGroup} visible={false}>
          <CargoPods count={4} radius={1.28} y={3.05} size={0.34} />
        </group>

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
          G2：返航（重载）暖色 / 去程淡蓝。 */}
      <LaunchPlume rigRef={stage1} warm={warm} />

      {/* 二级真空发动机尾焰（点火后接管画面视线） */}
      <VacuumPlume stageRef={stage2} warm={warm} />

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
  open,
  doorLight,
  s1Ref,
  s2Ref,
  stationRef,
}: {
  parts: React.RefObject<Parts>
  open: boolean
  doorLight: React.RefObject<THREE.PointLight | null>
  s1Ref: React.RefObject<THREE.Group | null>
  s2Ref: React.RefObject<THREE.Group | null>
  /** 交会目标根节点（挂在二级组下，随箭体姿态走） */
  stationRef: React.RefObject<THREE.Group | null>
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
        {/* 舱门内侧照明 */}
        <pointLight ref={doorLight} position={[0, 1.85, 1.5]} color={open ? '#7cffb2' : '#7fd8ff'} intensity={0.5} distance={3.4} decay={1.7} />
      </group>

      {/* 二级：分离后继续加速 */}
      <group ref={s2Ref}>
        <primitive object={model.s2} />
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
