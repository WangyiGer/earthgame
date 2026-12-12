import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { BUILDING_MAP } from '../game/constants'
import { modelFor } from './models/Models'
import { TIER_COLOR, DamagedFX } from './FacilityMarkers'
import { gridToLonLat, gridToSphere, surfaceQuaternion } from './earthMath'
import SitePad, { SITE_PAD_R } from './earth/SitePad'
import { radialGlowTexture } from './earth/glowTexture'
import FacilityLights from './earth/FacilityLights'
import { ignitionDelay } from './earth/earthLights'
import { isSceneClickAllowed } from './sceneGesture'
import type { Facility } from '../game/types'
import { registerFacilityRef } from './facility/facilityRegistry'
import LabelsProjector from './facility/LabelsProjector'
import CompleteFlashManager from './facility/CompleteFlash'

/**
 * 地球玩家设施 + 宏观 LOD（F2）
 * ---------------------------------------------------------------------------
 * 问题：机坪半径 0.52/0.78/1.05（地球半径 8），L2 机坪直径达到地球直径的
 * 13%，俯瞰时当然是一块“实体积木”。
 *
 * 改造：
 *   1. 机坪整体缩到 0.38（−62%），模型 0.12 → 0.10；
 *   2. 相机离设施 > LOD_FAR 时整组实体隐藏，换成就地生成的光点群（Points）+
 *      地面光晕 + 中心航灯；行星发动机额外保留一根细长光柱；
 *   3. LOD_NEAR / LOD_FAR 之间保持上一状态（迟滞），避免在阈值附近来回闪；
 *   4. 退出第一人称后，距离决定一切；第一人称强制保留实体，保证可交互。
 */

/** 机坪缩放：−62% */
const PAD_SCALE = 0.38
/** 实体模型缩放（原 0.12 → 0.10，再收 17%）；EngineArk 归一化 7.6 单位高 → 宏观 0.76 */
const MODEL_SCALE = 0.10

/**
 * 相机距离判据（世界单位，相机 → 设施）：近于 21 显实体，远于 22 显灯火。
 *
 * 两个约束把阈值夹在 [21, 22]（2026-11 视觉评审后从 15/24 收拢）：
 *   - 地球轨道相机 minDistance=20。拉近到底时设施的最近距离有两个来源：
 *     目标=地心（默认/聚焦地心）时近侧设施 d≈12；点击设施后 focusCamera 把
 *     目标挪到设施上，d 最小≈20。旧值 LOD_NEAR=15 时第二种流程永远到不了
 *     15 以内——点击设施、滚轮拉满也依旧是一片灯点，实体层形同虚设。
 *     LOD_NEAR=21 让两种流程的最近距离（12 / 20）都稳稳落进实体区。
 *   - “拉到能看见整颗地球（相机距地心 30+）统一灯火化”：地心距 D≥31 时
 *     最近设施 d=D−8≥23，d>LOD_FAR=22 → 无条件切灯火，不依赖历史路径。
 * 迟滞带宽 1 个世界单位足以抗抖：判定周期 0.12s + 相机阻尼残差 ≪ 1，
 * 而地球自转带来的 d 漂移约 0.004/次采样，可忽略。
 */
const LOD_NEAR = 21
const LOD_FAR = 22

/**
 * P2-3 近景暖色环境填充（评审：“建筑呈现纯黑剪影、缺材质细节”）。
 *
 * ⚠ 与评审原方案的差异（重要）：
 *   评审原方案是「新增 ambientLight + 专属 layer + 相机收光 + 设施归层」。
 *   但本项目 three 0.186 的灯光 layer 只做**相机级**过滤
 *   （`light.layers.test(camera.layers)`，见 WebGLRenderer.projectObject），
 *   **不做逐物体过滤** —— renderObject 不会按物体筛灯，灯一旦被相机收进来
 *   就会照亮全场。照搬会让地球本体 / 太空电梯 / 轨道装饰一起被抬亮，
 *   反而冲淡昼夜对比。
 *
 *   因此改为**真正的逐物体方案**：直接给设施实体层的「无自发光」材质补一点
 *   暖色 emissive。判据是 `emissive` 为纯黑 —— 对应 Models.tsx 的 metalMat
 *   （基座/支架等结构件，本身零自发光，夜面就是死黑剪影）。
 *   已有主题色微发光的 bodyMat / armorMat 不动（emissive 非黑即跳过），
 *   避免压掉“完工上色”的刻意设计。
 */
const WARM_FILL_COLOR = new THREE.Color('#ffcf9e')
/** 暖色填充强度：约等于主太阳（3.0）的 5%，只抬暗部、不冲淡日面对比 */
const WARM_FILL_INTENSITY = 0.14

/**
 * 给「零自发光」的材质补暖色环境填充。
 * 幂等：填过之后 emissive 非黑，下次遍历自动跳过，不会累加。
 * emissive 是 uniform，改它不需要 needsUpdate。
 */
function applyWarmFill(mat: THREE.Material) {
  const m = mat as THREE.MeshStandardMaterial
  if (!m.emissive || !('emissiveIntensity' in m)) return
  if (m.emissive.getHex() !== 0x000000) return
  m.emissive.copy(WARM_FILL_COLOR)
  m.emissiveIntensity = WARM_FILL_INTENSITY
}

function uidHash(uid: string): number {
  let h = 2166136261
  for (let i = 0; i < uid.length; i++) {
    h ^= uid.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** 单个设施节点：负责自己的 LOD 判定（每 0.12s 一次，成本可忽略） */
function FacilityNode({ facility, selected }: { facility: Facility; selected: boolean }) {
  const select = useGame((s) => s.select)
  const focusCamera = useGame((s) => s.focusCamera)
  const playerMode = useGame((s) => s.playerMode)

  const def = BUILDING_MAP[facility.defId]
  const pos = useMemo(() => gridToSphere(facility.gx, facility.gy), [facility.gx, facility.gy])
  const quat = useMemo(() => surfaceQuaternion(pos), [pos])
  const color = TIER_COLOR[def.tier]
  const Model = modelFor(facility)
  const isEngine = facility.defId === 'earth_engine'
  /** 万机点火波前到达该设施的时间偏移（经纬度角距离归一化） */
  const waveDelay = useMemo(() => {
    const { lon, lat } = gridToLonLat(facility.gx, facility.gy)
    return ignitionDelay(lon, lat)
  }, [facility.gx, facility.gy])

  const detailRef = useRef<THREE.Group>(null)
  const lightsRef = useRef<THREE.Group>(null)
  /** 受损 FX 按等级机坪尺寸缩放：避免月面尺寸糊到地球巨构上 */
  const fxScale = 0.5 + def.tier * 0.15
  /** 初始状态：第一人称给实体，宏观给灯火（避免首帧闪一下实体积木） */
  const mode = useRef<'detail' | 'lights'>(useGame.getState().playerMode ? 'detail' : 'lights')
  const acc = useRef(0)
  const world = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, delta) => {
    const detail = detailRef.current
    const lights = lightsRef.current
    if (!detail || !lights) return
    acc.current += delta
    if (acc.current < 0.12) return
    acc.current = 0

    // P2-3：给实体层里「零自发光」的结构件补暖色环境填充（幂等，不动主题色微发光）
    detail.traverse((o) => {
      const mesh = o as THREE.Mesh
      const mat = mesh.material as THREE.Material | THREE.Material[]
      if (Array.isArray(mat)) mat.forEach((m) => applyWarmFill(m))
      else if (mat) applyWarmFill(mat)
    })

    detail.getWorldPosition(world)
    const d = state.camera.position.distanceTo(world)

    let next = mode.current
    if (playerMode) next = 'detail'
    else if (mode.current === 'detail' && d > LOD_FAR) next = 'lights'
    else if (mode.current === 'lights' && d < LOD_NEAR) next = 'detail'

    if (next !== mode.current) {
      mode.current = next
      detail.visible = next === 'detail'
      lights.visible = next === 'lights'
    }
  })

  return (
    <group
      name={`facility-${facility.uid}`}
      ref={(g) => registerFacilityRef(facility.uid, g)}
      position={pos}
      quaternion={quat}
      onClick={(e) => {
        e.stopPropagation()
        if (!isSceneClickAllowed()) return
        select(facility.uid)
        const focus = new THREE.Vector3()
        e.eventObject.getWorldPosition(focus)
        focusCamera([focus.x, focus.y + 0.12, focus.z])
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto'
      }}
    >
      {/* 实景层：机坪 + 模型/远景喷口 */}
      <group ref={detailRef} name="detail" visible={mode.current === 'detail'}>
        <group scale={PAD_SCALE}>
          <SitePad tier={def.tier} uid={facility.uid} />
          {/* 地基光晕：由内向外渐隐，把实体边缘“融进光里”，避免生硬切边 */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} raycast={() => null}>
            <planeGeometry args={[(SITE_PAD_R[def.tier] ?? SITE_PAD_R[0]) * 2.6, (SITE_PAD_R[def.tier] ?? SITE_PAD_R[0]) * 2.6]} />
            <meshBasicMaterial
              map={radialGlowTexture()}
              color="#ffb877"
              transparent
              opacity={0.15}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>
        {/* P1-7：detail 分支恢复成品 Ark 链（EngineArk / SteeringArk）；
            宏观远景灯火层仍由下方 FacilityLights 保留灯柱/光斑占位。 */}
        <group scale={MODEL_SCALE}>
          <Model facility={facility} color={color} />
        </group>
      </group>

      {/* 灯火层：远处只留一片灯海 + 航灯/光柱 */}
      <group ref={lightsRef} name="lights" visible={mode.current === 'lights'}>
        <FacilityLights
          tier={def.tier}
          seed={uidHash(facility.uid)}
          engine={isEngine}
          accent={selected ? '#ffffff' : isEngine ? '#bfe9ff' : '#ffcf94'}
          delay={waveDelay}
        />
      </group>

      {/* 选中环：两层都保留，保证远景也能看见选中目标 */}
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]} raycast={() => null}>
          <ringGeometry args={[0.36 + def.tier * 0.12, 0.48 + def.tier * 0.12, 48]} />
          <meshBasicMaterial color={color} transparent opacity={0.9} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}

      {/* G5：受损冒烟 / 火花 / 脉冲环（纯视觉，不改 damaged 语义与 DangerVignette 判定） */}
      {facility.damaged && <DamagedFX scale={fxScale} />}
    </group>
  )
}

/**
 * 地球玩家设施（渲染在自转 EarthRoot 的本地坐标系内）：
 * 把玩家在地球上建的设施按 gx/gy 贴到球面，+Y 沿径向法线朝天，
 * 支持点击选中、中文标签、选中光环。
 */
export default function EarthFacilities() {
  const facilities = useGame((s) => s.facilities)
  const selectedUid = useGame((s) => s.selectedUid)

  const list = useMemo(() => facilities.filter((f) => f.planet === 'earth'), [facilities])

  return (
    <group>
      <LabelsProjector planet="earth" curve={{ near: 15, far: 26, hide: 32 }} />
      <CompleteFlashManager />
      {list.map((f) => (
        <FacilityNode key={f.uid} facility={f} selected={selectedUid === f.uid} />
      ))}
    </group>
  )
}
