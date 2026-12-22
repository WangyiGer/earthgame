import { Suspense, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Stars, useTexture } from '@react-three/drei'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useGame } from '../../store/useStore'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import CockpitCabin from './CockpitCabin'
import CockpitView from '../CockpitView'
import CargoPods from './CargoPods'
import { COCKPIT_MOUNT } from './cockpit'
import { approach, APPROACH_START, stepApproach } from './approach'
import { makeSoftTexture } from './flameTexture'
import { PLUME_WARM } from './plumePalette'
import { getReturnStageCabin, returnStageNodes, subscribeReturnStageNodes, setReturnStageNodes, type ReturnStageNodes } from './returnStageBind'
import {
  LANDER_TOUCH_Y,
  RETURN_MOON_R,
  RETURN_STAGE_POS,
  returnDockingAt,
  returnStageEnabled,
  returnStageVisible,
  returnZonePos,
} from './returnDescent'

/**
 * §CK 返航舞台（站内月港 → 月面基地）
 * ================================================================
 * 之前 `station-luna` 的过场是：登船运镜 1.5s → 站内飞行 9s → 直接白幕换景（没有座舱、没有
 * 进近、没有着陆），和月面去程（座舱 12s → 进近 → 对接舱外机位）完全不对称。
 *
 * 这里在站内场景的远处（`RETURN_STAGE_POS` = 站体上方 440 单位）搭了一个「返航舞台」：
 *   · 座舱：直接复用 `CockpitCabin` + `CockpitView` + `cockpit.ts` + `approach.ts` 状态机，
 *     和去程是同一套演出（鼠标环视、E 跳过、12 s 停留、全自动进近、100 m 自动着陆演出）；
 *   · 窗外：一颗视觉月面球（球顶 = 着陆区，随 `returnVisualDistance` 压缩映射逼近）+
 *     着陆平台 / 进近灯带 / 服务塔 / 居住穹顶 / 停着的重载货运着陆器 + 星空 + 地球；
 *   · DOCKING（7 s）：切到舱外机位（`returnDockingAt`）：反推着陆器缓缓落到平台，
 *     尾焰末段收油、月尘起落、焦段 42° → 36° 推近；
 *   · 结束：`SCENE_TRANSITION` → `RocketSequence` phase 4 等 0.6 s 白幕 → `commitArrival`。
 *
 * 拆成两层：
 *   · `ReturnStageVisuals` —— 纯视觉，挂在 `StationVisuals` 内（随 `StationPrewarm` 门户一起
 *     预热编译；站内灯表 47 → 49 就是本组件常驻的两盏舱内灯，见下）；
 *   · `ReturnStageController` —— 逻辑，挂在 `StationInterior` 逻辑层（推进 approach 状态机、
 *     驱动机位 / 灯光 / 可见性），经 `returnStageBind` 拿到实景那份节点句柄。
 */

const RAYCAST = () => null

function boxesGeo(
  list: {
    size: [number, number, number]
    matrix?: THREE.Matrix4
    pos?: [number, number, number]
    rot?: [number, number, number]
  }[],
): THREE.BufferGeometry {
  const geos = list.map((it) => {
    const g = new THREE.BoxGeometry(it.size[0], it.size[1], it.size[2])
    const m = it.matrix
      ? it.matrix
      : new THREE.Matrix4().compose(
          new THREE.Vector3(...(it.pos ?? [0, 0, 0])),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(...(it.rot ?? [0, 0, 0]))),
          new THREE.Vector3(1, 1, 1),
        )
    g.applyMatrix4(m)
    return g
  })
  const merged = mergeGeometries(geos, false) ?? new THREE.BufferGeometry()
  geos.forEach((g) => g.dispose())
  return merged
}

/** 服务塔（merge 成 1 mesh）：4 立柱 + 5 层横撑 + 顶部平台 + 吊臂 + 天线 */
function buildTowerGeo(): THREE.BufferGeometry {
  const items: { size: [number, number, number]; pos: [number, number, number] }[] = []
  for (const x of [-0.3, 0.3]) {
    for (const z of [-0.3, 0.3]) items.push({ size: [0.1, 7.2, 0.1], pos: [x, 3.6, z] })
  }
  for (let i = 1; i <= 5; i++) {
    const y = i * 1.2
    items.push({ size: [0.7, 0.07, 0.07], pos: [0, y, -0.3] })
    items.push({ size: [0.7, 0.07, 0.07], pos: [0, y, 0.3] })
    items.push({ size: [0.07, 0.07, 0.7], pos: [-0.3, y, 0] })
    items.push({ size: [0.07, 0.07, 0.7], pos: [0.3, y, 0] })
  }
  items.push({ size: [0.95, 0.14, 0.95], pos: [0, 7.3, 0] })
  items.push({ size: [1.15, 0.09, 0.12], pos: [0.55, 6.92, 0] })
  items.push({ size: [0.06, 1.5, 0.06], pos: [0, 8.1, 0] })
  return boxesGeo(items)
}

/** 基地建筑群（merge 成 1 mesh）：2 座居住穹顶 + 2 只卧式储罐 + 加压舱段 + 连廊 */
function buildHabitatsGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const put = (g: THREE.BufferGeometry, x: number, y: number, z: number) => {
    g.translate(x, y, z)
    parts.push(g)
  }
  put(new THREE.SphereGeometry(0.95, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), 4.9, 0, 1.4)
  put(new THREE.SphereGeometry(0.66, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), 7.1, 0, 2.7)
  const tankA = new THREE.CylinderGeometry(0.3, 0.3, 1.7, 16)
  tankA.rotateZ(Math.PI / 2)
  put(tankA, 4.7, 0.32, -2.5)
  const tankB = new THREE.CylinderGeometry(0.26, 0.26, 1.4, 16)
  tankB.rotateZ(Math.PI / 2)
  put(tankB, 4.7, 0.3, -3.35)
  put(new THREE.BoxGeometry(1.7, 0.55, 0.95), 6.2, 0.275, -1.6)
  const link = new THREE.CylinderGeometry(0.16, 0.16, 1.9, 12)
  link.rotateZ(Math.PI / 2)
  put(link, 5.8, 0.5, -0.1)
  const merged = mergeGeometries(parts, false) ?? new THREE.BufferGeometry()
  parts.forEach((g) => g.dispose())
  return merged
}

/** 着陆器机身（原点 = 支腿脚垫平面 y=0）：主舱 + 鼻锥 + 对接环 + 底裙 */
function buildLanderBodyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const put = (g: THREE.BufferGeometry, y: number) => {
    g.translate(0, y, 0)
    parts.push(g)
  }
  put(new THREE.CylinderGeometry(0.62, 0.66, 1.7, 24), 1.25)
  put(new THREE.CylinderGeometry(0.3, 0.62, 0.62, 24), 2.41)
  put(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 18), 2.79)
  put(new THREE.CylinderGeometry(0.66, 0.54, 0.2, 24), 0.3)
  const merged = mergeGeometries(parts, false) ?? new THREE.BufferGeometry()
  parts.forEach((g) => g.dispose())
  return merged
}

/** 三台反推发动机喷管（merge 成 1 mesh） */
function buildLanderEnginesGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2
    const g = new THREE.CylinderGeometry(0.1, 0.19, 0.3, 14)
    g.translate(Math.cos(a) * 0.33, 0.1, Math.sin(a) * 0.33)
    parts.push(g)
  }
  const merged = mergeGeometries(parts, false) ?? new THREE.BufferGeometry()
  parts.forEach((g) => g.dispose())
  return merged
}

/** 四条着陆支腿（斜撑 + 脚垫，merge 成 1 mesh）：从机身底部 (r=0.55, y=0.66) 斜撑到脚垫 (r=1.08, y=0.03) */
function buildLanderLegsGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    const rotY = new THREE.Matrix4().makeRotationY(-a)
    const strut = new THREE.BoxGeometry(0.07, 0.84, 0.07)
    strut.applyMatrix4(
      rotY
        .clone()
        .multiply(new THREE.Matrix4().makeTranslation(0.815, 0.325, 0))
        .multiply(new THREE.Matrix4().makeRotationZ(-0.733)),
    )
    parts.push(strut)
    const foot = new THREE.BoxGeometry(0.26, 0.06, 0.26)
    foot.applyMatrix4(rotY.clone().multiply(new THREE.Matrix4().makeTranslation(1.08, 0.03, 0)))
    parts.push(foot)
  }
  const merged = mergeGeometries(parts, false) ?? new THREE.BufferGeometry()
  parts.forEach((g) => g.dispose())
  return merged
}

/** 全着陆区所有灯点（平台边灯 / 进近灯带 / 塔顶航标 / 基地窗灯）并成 1 个 Points（1 draw call） */
function buildBeaconPositions(): Float32Array {
  const pts: number[] = []
  // 着陆平台边灯 ×16
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    pts.push(Math.cos(a) * 2.62, 0.12, Math.sin(a) * 2.62)
  }
  // 进近引导灯带（-Z 方向两列，一路延伸到 47 单位外）
  for (const z of [-6.5, -10, -14.5, -20, -27, -36, -47]) {
    pts.push(-1.3, 0.25, z, 1.3, 0.25, z)
  }
  // 服务塔：塔顶航标 + 平台角灯 + 中层灯
  pts.push(-2.85, 8.95, 0.55, -2.35, 7.05, 0.55, -3.15, 4.8, 0.55)
  // 居住穹顶窗灯：两圈
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2
    pts.push(4.9 + Math.cos(a) * 0.95 * Math.cos(0.45), Math.sin(0.45) * 0.95, 1.4 + Math.sin(a) * 0.95 * Math.cos(0.45))
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    pts.push(7.1 + Math.cos(a) * 0.66 * Math.cos(0.5), Math.sin(0.5) * 0.66, 2.7 + Math.sin(a) * 0.66 * Math.cos(0.5))
  }
  // 加压舱段 / 储罐灯
  pts.push(5.5, 0.34, -1.2, 6.1, 0.34, -1.2, 6.7, 0.34, -1.2)
  pts.push(4.0, 0.36, -2.5, 5.4, 0.36, -2.5, 4.0, 0.34, -3.35, 5.4, 0.34, -3.35)
  return new Float32Array(pts)
}

/* ------------------------------------------------------------------------- */
/* 视觉层                                                                      */
/* ------------------------------------------------------------------------- */

function MoonSurface() {
  const tex = useTexture('/textures/moon-4k-hi.jpg')
  useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
  }, [tex])
  // 站内后期管线末端是 ACES + 暗角：albedo(≈0.30 线性) × color(≤1) 经 ACES 会被压到 sRGB ≈ 0.37
  // （实拍 ck-verify 首轮：远看月面只剩 40~90 的暗灰带，和座舱内饰一个亮度）。
  // 给 HDR 系数（>1）把月面抬到"真空直射阳光"的亮度：进 ACES 后 ≈ sRGB 0.7（~180）。
  const tint = useMemo(() => new THREE.Color(1.78, 1.85, 1.98), [])
  return (
    <mesh position={[0, -RETURN_MOON_R, 0]} rotation={[0, 0, Math.PI / 2]} raycast={RAYCAST}>
      <sphereGeometry args={[RETURN_MOON_R, 96, 64]} />
      {/* 不受站内雾影响（否则 500 单位外整颗月面被雾吃成深蓝黑） */}
      <meshBasicMaterial map={tex} color={tint} toneMapped={false} fog={false} />
    </mesh>
  )
}

function EarthDot() {
  const tex = useTexture('/textures/earth-day-frozen-4k.jpg')
  useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace
  }, [tex])
  return (
    <group position={[-84, 96, -300]}>
      <mesh raycast={RAYCAST}>
        <sphereGeometry args={[12, 32, 24]} />
        <meshBasicMaterial map={tex} color="#d6e6f5" toneMapped={false} fog={false} />
      </mesh>
      <mesh scale={1.08} raycast={RAYCAST}>
        <sphereGeometry args={[12, 24, 18]} />
        <meshBasicMaterial
          color="#5a9fe0"
          transparent
          opacity={0.22}
          side={THREE.BackSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
          fog={false}
        />
      </mesh>
    </group>
  )
}

export function ReturnStageVisuals({ live = true }: { live?: boolean }) {
  const stage = useRef<THREE.Group>(null)
  const cabin = useRef<THREE.Group>(null)
  const zone = useRef<THREE.Group>(null)
  const lander = useRef<THREE.Group>(null)
  const dust = useRef<THREE.Mesh>(null)
  const padRing = useRef<THREE.Mesh>(null)
  const plumeCore = useRef<THREE.Sprite>(null)
  const plumeHalo = useRef<THREE.Sprite>(null)

  const geo = useMemo(
    () => ({
      tower: buildTowerGeo(),
      habitats: buildHabitatsGeo(),
      landerBody: buildLanderBodyGeo(),
      landerEngines: buildLanderEnginesGeo(),
      landerLegs: buildLanderLegsGeo(),
    }),
    [],
  )
  const beaconGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(buildBeaconPositions(), 3))
    return g
  }, [])
  const tex = useMemo(
    () => ({
      soft: makeSoftTexture(0.5),
      halo: makeSoftTexture(0.22),
      dust: makeSoftTexture(0.04),
    }),
    [],
  )
  useDisposeOnUnmount(
    [geo.tower, geo.habitats, geo.landerBody, geo.landerEngines, geo.landerLegs, beaconGeo],
    [tex.soft, tex.halo, tex.dust],
  )

  // 只有「实景」那一份写句柄（预热门户里的 portal 副本 live=false，不能抢走宿主相机）
  useLayoutEffect(() => {
    if (!live) return
    const s = stage.current
    const c = cabin.current
    const z = zone.current
    const l = lander.current
    const d = dust.current
    const ring = padRing.current
    const pc = plumeCore.current
    const ph = plumeHalo.current
    if (!s || !c || !z || !l || !d || !ring || !pc || !ph) return
    const nodes: ReturnStageNodes = { stage: s, cabin: c, zone: z, lander: l, dust: d, padRing: ring, plumeCore: pc, plumeHalo: ph }
    setReturnStageNodes(nodes)
    return () => {
      setReturnStageNodes(null)
    }
  }, [live])

  return (
    <>
      {/* §CK 站内灯表 47 → 49：返航舞台的两盏舱内灯（参数与 CockpitCabin 逐项相同）。
          故意放在隐藏 group 之外常驻可见 —— 与 CockpitCabin 的 §BV 口径一致：
          灯数不随过场变 → 进座舱不触发站内材质全量重编；预热门户里同样计入，快照一致。 */}
      <pointLight position={[0, RETURN_STAGE_POS[1] + 0.34, 0.12]} color="#cfe6ff" intensity={2.0} distance={3.2} decay={1.6} />
      <pointLight position={[0, RETURN_STAGE_POS[1] - 0.05, -0.12]} color="#ffca9a" intensity={0.18} distance={1.0} decay={2} />

      <group ref={stage} name="return-stage" position={RETURN_STAGE_POS} visible={false}>
        <group ref={cabin} name="return-cabin">
          <CockpitCabin lights={false} />
          <object3D name={COCKPIT_MOUNT} position={[0, 0, 0]} />
        </group>

        <Stars radius={175} depth={80} count={1500} factor={2.4} saturation={0} fade speed={0.25} />
        <Suspense fallback={null}>
          <EarthDot />
        </Suspense>

        <group ref={zone} name="return-zone">
          <Suspense fallback={null}>
            <MoonSurface />
          </Suspense>

          {/* 着陆平台 */}
          <mesh position={[0, -0.09, 0]} raycast={RAYCAST}>
            <cylinderGeometry args={[2.72, 2.88, 0.18, 56]} />
            <meshStandardMaterial color="#3b444d" metalness={0.55} roughness={0.62} fog={false} />
          </mesh>
          {/* 平台外缘发光环（暖琥珀，DOCKING 段呼吸） */}
          <mesh ref={padRing} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} raycast={RAYCAST}>
            <ringGeometry args={[2.24, 2.4, 64]} />
            <meshBasicMaterial color="#ffb15a" transparent opacity={0.86} side={THREE.DoubleSide} toneMapped={false} fog={false} />
          </mesh>
          {/* 触地靶心环（冷青） */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.014, 0]} raycast={RAYCAST}>
            <ringGeometry args={[1.05, 1.15, 48]} />
            <meshBasicMaterial color="#7fe9ff" transparent opacity={0.72} side={THREE.DoubleSide} toneMapped={false} fog={false} />
          </mesh>

          {/* 服务塔（-X 侧） */}
          <mesh position={[-2.85, 0, 0.55]} geometry={geo.tower} raycast={RAYCAST}>
            <meshStandardMaterial color="#d4dade" metalness={0.35} roughness={0.55} fog={false} />
          </mesh>
          {/* 基地建筑群（+X 侧） */}
          <mesh geometry={geo.habitats} raycast={RAYCAST}>
            <meshStandardMaterial color="#c6ccd2" metalness={0.08} roughness={0.82} fog={false} />
          </mesh>
          {/* 全部灯点并成 1 个 Points */}
          <points geometry={beaconGeo} raycast={RAYCAST}>
            <pointsMaterial
              map={tex.halo}
              color="#ffd9a0"
              size={4.4}
              sizeAttenuation
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
              fog={false}
            />
          </points>

          {/* 重载货运着陆器（原点 = 脚垫平面）：机身 / 喷管 / 支腿各 1 mesh + 4 只货箱环 + 尾焰 */}
          <group ref={lander} name="return-lander" position={[0, LANDER_TOUCH_Y, 0]}>
            <mesh geometry={geo.landerBody} raycast={RAYCAST}>
              <meshStandardMaterial color="#4c5864" metalness={0.82} roughness={0.36} fog={false} />
            </mesh>
            <mesh geometry={geo.landerEngines} raycast={RAYCAST}>
              <meshStandardMaterial color="#232a31" metalness={0.7} roughness={0.5} fog={false} />
            </mesh>
            <mesh geometry={geo.landerLegs} raycast={RAYCAST}>
              <meshStandardMaterial color="#8f9aa4" metalness={0.75} roughness={0.4} fog={false} />
            </mesh>
            {/* 舷窗光环 */}
            <mesh position={[0, 1.92, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={RAYCAST}>
              <torusGeometry args={[0.64, 0.035, 8, 44]} />
              <meshStandardMaterial color="#0d1418" emissive="#7fe9ff" emissiveIntensity={1.7} metalness={0.2} roughness={0.4} fog={false} />
            </mesh>
            <CargoPods count={4} radius={1.05} y={1.32} size={0.5} />
            <group name="return-plume" position={[0, 0.04, 0]}>
              <sprite ref={plumeCore} scale={[1, 1, 1]} raycast={RAYCAST}>
                <spriteMaterial
                  map={tex.soft}
                  color={new THREE.Color(PLUME_WARM.core[0], PLUME_WARM.core[1], PLUME_WARM.core[2])}
                  transparent
                  opacity={0.95}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  toneMapped={false}
                  fog={false}
                />
              </sprite>
              <sprite ref={plumeHalo} scale={[1, 1, 1]} raycast={RAYCAST}>
                <spriteMaterial
                  map={tex.halo}
                  color={new THREE.Color(PLUME_WARM.halo[0], PLUME_WARM.halo[1], PLUME_WARM.halo[2])}
                  transparent
                  opacity={0.4}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  toneMapped={false}
                  fog={false}
                />
              </sprite>
            </group>
          </group>

          {/* 月尘 / 反推扬尘面片（DOCKING 段随 returnDockingAt().dust 放大淡出） */}
          <mesh ref={dust} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} visible={false} raycast={RAYCAST}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial
              map={tex.dust}
              color="#e8d6bd"
              transparent
              opacity={0}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
              fog={false}
            />
          </mesh>
        </group>
      </group>
    </>
  )
}

/* ------------------------------------------------------------------------- */
/* 逻辑层                                                                      */
/* ------------------------------------------------------------------------- */

/** 着陆机位直接照抄 RocketSequence 的 lookQuaternion 口径（Matrix4.lookAt，-Z 指向目标） */
export function ReturnStageController() {
  const { camera } = useThree()
  // 绑定/解绑的同一提交里拿到座舱组；有座舱就把 CockpitView 常驻挂上（非座舱态它自己不动作）
  const cabinGroup = useSyncExternalStore(subscribeReturnStageNodes, getReturnStageCabin, () => null)
  const cabinRef = useRef<THREE.Group | null>(null)
  cabinRef.current = cabinGroup

  const dockRestore = useRef<{ fov: number; near: number; far: number } | null>(null)
  const tmpV = useMemo(() => new THREE.Vector3(), [])
  const tmpL = useMemo(() => new THREE.Vector3(), [])
  const tmpQ = useMemo(() => new THREE.Quaternion(), [])
  const tmpM = useMemo(() => new THREE.Matrix4(), [])
  const UP = useMemo(() => new THREE.Vector3(0, 1, 0), [])

  useFrame((state, delta) => {
    const s = useGame.getState()
    const gs = s.gameState
    const route = s.rocketRoute
    const n = returnStageNodes.current
    const dt = Math.min(delta, 0.25)
    const enabled = returnStageEnabled(route)
    const active = returnStageVisible(gs, route)
    const t = state.clock.elapsedTime

    if (n) {
      if (n.stage.visible !== active) n.stage.visible = active
      if (active) {
        // 座舱段缓滚（窗外月面缓慢横移，读作"在轨滑行"）；进近后回正，着陆机位保持水平
        if (gs === 'ROCKET_COCKPIT') n.stage.rotation.z += dt * 0.045
        else n.stage.rotation.z = THREE.MathUtils.damp(n.stage.rotation.z, 0, 1.2, dt)
        const range = approach.mode === 'idle' ? APPROACH_START : approach.range
        const zp = returnZonePos(range)
        n.zone.position.set(zp[0], zp[1], zp[2])
      }
    }

    // 交会状态机（只读状态：与月面去程的 ApproachTarget 同一份逻辑）
    if (enabled && (gs === 'ROCKET_APPROACH' || gs === 'ROCKET_DOCKING')) {
      stepApproach(dt)
      if (gs === 'ROCKET_APPROACH' && approach.mode === 'docking') s.setGameState('ROCKET_DOCKING')
    }

    const inDocking = enabled && gs === 'ROCKET_DOCKING'
    if (n && inDocking) {
      const dp = returnDockingAt(approach.progress)
      n.lander.position.y = dp.landerY
      // 尾焰抖动（两个不同频正弦相乘，不闪成规律频闪）
      const flicker = 0.86 + 0.14 * Math.sin(t * 31.0) * Math.sin(t * 17.3 + 1.1)
      const thrusting = dp.throttle > 0.02
      n.plumeCore.visible = thrusting
      n.plumeHalo.visible = thrusting
      if (thrusting) {
        n.plumeCore.scale.set(1.35 * (0.7 + 0.3 * flicker), 3.6 * dp.throttle * flicker, 1)
        n.plumeHalo.scale.set(3.1 * (0.85 + 0.15 * flicker), 3.1 * (0.85 + 0.15 * flicker), 1)
      }
      const dustOn = dp.dust > 0.004
      n.dust.visible = dustOn
      if (dustOn) {
        n.dust.scale.set(dp.dustScale, dp.dustScale, 1)
        ;(n.dust.material as THREE.MeshBasicMaterial).opacity = dp.dust * 0.5
      }
      ;(n.padRing.material as THREE.MeshBasicMaterial).opacity = 0.74 + 0.18 * Math.sin(t * 3.1)

      // 舱外机位：相对着陆区中心（世界坐标 = zone 世界位置 + 局部偏移）
      n.zone.updateWorldMatrix(true, false)
      tmpV.setFromMatrixPosition(n.zone.matrixWorld)
      camera.position.set(tmpV.x + dp.camPos[0], tmpV.y + dp.camPos[1], tmpV.z + dp.camPos[2])
      tmpL.set(tmpV.x + dp.camLook[0], tmpV.y + dp.camLook[1], tmpV.z + dp.camLook[2])
      tmpM.lookAt(camera.position, tmpL, UP)
      tmpQ.setFromRotationMatrix(tmpM)
      camera.quaternion.copy(tmpQ)
      if (camera instanceof THREE.PerspectiveCamera) {
        if (!dockRestore.current) dockRestore.current = { fov: camera.fov, near: camera.near, far: camera.far }
        camera.fov = dp.fov
        camera.updateProjectionMatrix()
      }
      if (approach.mode === 'docked') s.setGameState('SCENE_TRANSITION')
    } else if (dockRestore.current) {
      // 离开 DOCKING（白幕换景）：还原机位焦段 / 裁剪面，舞台组件复位
      if (camera instanceof THREE.PerspectiveCamera) {
        const r = dockRestore.current
        camera.fov = r.fov
        camera.near = r.near
        camera.far = r.far
        camera.updateProjectionMatrix()
      }
      dockRestore.current = null
      if (n) {
        n.lander.position.y = LANDER_TOUCH_Y
        n.plumeCore.visible = false
        n.plumeHalo.visible = false
        n.dust.visible = false
      }
    }

    if (import.meta.env.DEV) {
      ;(window as unknown as { __returnCockpit?: unknown }).__returnCockpit = {
        active,
        gs,
        route,
        mode: approach.mode,
        range: Math.round(approach.range),
        progress: +approach.progress.toFixed(3),
        stageBound: !!n,
        stageVisible: n ? n.stage.visible : false,
        landerY: n ? +n.lander.position.y.toFixed(3) : null,
        cam: camera.position.toArray().map((v) => +v.toFixed(3)),
      }
    }
  })

  return cabinGroup ? <CockpitView stage2Ref={cabinRef} /> : null
}