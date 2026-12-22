/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { EARTH_R } from '../earthMath'

/** 装饰件不参与拾取（与 StationInteriorFX 同口径的局部常量） */
const RAYCAST_OFF = () => null

/**
 * 地球轨道卫星群（T2-15 建，T2-28 扩展为真实 NASA 任务编队）
 * ----------------------------------------------------------------
 * 全部为 NASA-3D-Resources 公共领域资产。尺度口径（混合尺度舞台）：
 *   sizeUnits = 真实尺寸(m) × 0.004 —— ISS(100m)→0.4、TDRS(21m)→0.084、哈勃(13m)→0.052
 *   层级：地球(直径16) >> 方舟(8.5) >> ISS(0.4) >> 其余卫星 —— 大小相对关系还原。
 * 轨道：半径 1.35–2.5R、倾角各异、角速度缓慢；本体朝向地心。
 * 渲染：useGLTF 加载后按「材质签名 + 几何属性布局」分桶合并（阶段 CB），不进 collisionRegistry（飞行物不挡人不留假碰撞）。
 */

/* ------------------------------------------------------------------ *
 * 阶段 CB：卫星 GLB 子网格按材质签名分桶合并
 * ------------------------------------------------------------------ *
 * NASA 的 12 颗卫星 GLB 拆成了 157 个各自带独立材质实例的子网格（朱诺号一颗 41 个），
 * 而地球视图开着 N8AO，每个可见网格在深度/法线预通道里还要再画一遍（地球视图 calls ≈ 2 × mesh）。
 * 加载后一次性把同一颗卫星内「材质签名相同（类型 / 贴图 uuid / 金属度 / 粗糙度 / 透明 / 双面 / Physical 专有参数）
 * 且几何属性布局一致」的子网格烘焙矩阵后合并成 1 个几何：
 *   - 颜色也相同 → 直接复用第一个材质；
 *   - 只有颜色不同 → 克隆材质为纯白 + vertexColors，把各自颜色（linear）写进顶点色：
 *     着色 = 顶点色 × 白色 = 原 color，与合并前等价。
 * 合并产物按 GLB URL 缓存（TDRS 三颗共用一份）；包围盒沿用旧 Box3.setFromObject 口径，缩放 / 居中不变。
 */
type SatPart = { geometry: THREE.BufferGeometry; material: THREE.Material }
type SatMerged = { parts: SatPart[]; size: THREE.Vector3; center: THREE.Vector3 }

const SAT_TEX_KEYS = [
  'map', 'alphaMap', 'aoMap', 'bumpMap', 'displacementMap', 'emissiveMap', 'envMap', 'lightMap', 'metalnessMap', 'normalMap', 'roughnessMap',
  'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'iridescenceMap', 'iridescenceThicknessMap', 'sheenColorMap', 'sheenRoughnessMap',
  'specularColorMap', 'specularIntensityMap', 'thicknessMap', 'transmissionMap', 'anisotropyMap',
] as const
const SAT_NUM_KEYS = [
  'metalness', 'roughness', 'emissiveIntensity', 'envMapIntensity', 'clearcoat', 'clearcoatRoughness', 'transmission', 'thickness', 'ior', 'reflectivity',
  'iridescence', 'iridescenceIOR', 'sheen', 'sheenRoughness', 'specularIntensity', 'anisotropy', 'anisotropyRotation', 'attenuationDistance', 'dispersion',
  'bumpScale', 'displacementScale', 'displacementBias', 'alphaTest', 'opacity',
] as const
// 注意：color 不在签名里 —— 只有颜色不同的同参数材质会合并成一个 vertexColors 网格（颜色写进顶点色）
const SAT_COLOR_KEYS = ['emissive', 'specularColor', 'attenuationColor', 'sheenColor'] as const
const SAT_VEC2_KEYS = ['normalScale', 'clearcoatNormalScale'] as const

function satNum(v: unknown): string {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(3) : '-'
}
function satColor(v: unknown): string {
  return v && typeof v === 'object' && 'getHexString' in v ? (v as THREE.Color).getHexString() : '-'
}
/** 材质签名：任何影响着色的公开参数不同，都不会落进同一个桶 */
function satMaterialSignature(m: THREE.Material): string {
  const rec = m as unknown as Record<string, unknown>
  const out: string[] = [
    m.type, String(m.side), m.transparent ? 'T' : 'O', m.depthWrite ? 'dw' : '-', m.depthTest ? 'dt' : '-', String(m.blending),
    m.toneMapped ? 'tm' : '-', m.vertexColors ? 'vc' : '-', rec.flatShading ? 'flat' : '-', rec.wireframe ? 'w' : '-', m.premultipliedAlpha ? 'pm' : '-', m.dithering ? 'dit' : '-',
  ]
  for (const k of SAT_TEX_KEYS) {
    const t = rec[k] as THREE.Texture | null | undefined
    out.push(t ? `${t.uuid}:${t.colorSpace}:${t.channel}:${t.flipY ? 1 : 0}` : '-')
  }
  for (const k of SAT_NUM_KEYS) out.push(satNum(rec[k]))
  for (const k of SAT_COLOR_KEYS) out.push(satColor(rec[k]))
  for (const k of SAT_VEC2_KEYS) {
    const v = rec[k] as { x?: number; y?: number } | undefined
    out.push(v ? `${satNum(v.x)},${satNum(v.y)}` : '-')
  }
  return out.join('|')
}
function satGeometrySignature(g: THREE.BufferGeometry): string {
  return `${Object.keys(g.attributes).sort().join(',')}/${g.index ? 'idx' : 'nidx'}`
}

const satMergedCache = new Map<string, SatMerged>()

function buildMergedSatellite(scene: THREE.Object3D): SatMerged {
  scene.updateMatrixWorld(true)
  const visChain = (o: THREE.Object3D) => {
    let c: THREE.Object3D | null = o
    while (c) { if (!c.visible) return false; c = c.parent }
    return true
  }
  const meshes: THREE.Mesh[] = []
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || Array.isArray(mesh.material) || !visChain(mesh)) return
    // 蒙皮 / 形变网格不参与合并（本项目 12 颗卫星均无，留作保险）
    if ((o as THREE.SkinnedMesh).isSkinnedMesh || Object.keys(mesh.geometry.morphAttributes).length > 0) return
    meshes.push(mesh)
  })

  // 旧口径的包围盒（Box3.setFromObject(clone)：逐网格 geometry.boundingBox × matrixWorld 求并）
  const box = new THREE.Box3()
  const tmp = new THREE.Box3()
  for (const m of meshes) {
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
    tmp.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld)
    box.union(tmp)
  }
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())

  const buckets = new Map<string, THREE.Mesh[]>()
  for (const m of meshes) {
    const key = `${satMaterialSignature(m.material as THREE.Material)}||${satGeometrySignature(m.geometry)}`
    const list = buckets.get(key)
    if (list) list.push(m)
    else buckets.set(key, [m])
  }

  const parts: SatPart[] = []
  for (const list of buckets.values()) {
    const geos = list.map((m) => m.geometry.clone().applyMatrix4(m.matrixWorld))
    if (list.length === 1) {
      parts.push({ geometry: geos[0], material: list[0].material as THREE.Material })
      continue
    }
    const mats = list.map((m) => m.material as THREE.MeshStandardMaterial)
    const first = mats[0]
    const sameColor = mats.every((mm) => mm.color.equals(first.color))
    let material: THREE.Material = first
    if (!sameColor) {
      const mergedMat = first.clone()
      mergedMat.color.set('#ffffff')
      mergedMat.vertexColors = true
      material = mergedMat
      for (let i = 0; i < mats.length; i++) {
        const c = mats[i].color
        const count = geos[i].attributes.position.count
        const arr = new Float32Array(count * 3)
        for (let j = 0; j < count; j++) { arr[j * 3] = c.r; arr[j * 3 + 1] = c.g; arr[j * 3 + 2] = c.b }
        geos[i].setAttribute('color', new THREE.BufferAttribute(arr, 3))
      }
    }
    const mergedGeo = mergeGeometries(geos, false)
    if (mergedGeo) {
      geos.forEach((g) => g.dispose())
      parts.push({ geometry: mergedGeo, material })
    } else {
      // 兜底：属性意外不兼容时退回逐件挂载（仍带烘焙矩阵，外观不变）
      for (let i = 0; i < list.length; i++) parts.push({ geometry: geos[i], material: list[i].material as THREE.Material })
    }
  }
  return { parts, size, center }
}

function getMergedSatellite(url: string, scene: THREE.Object3D): SatMerged {
  let hit = satMergedCache.get(url)
  if (!hit) {
    hit = buildMergedSatellite(scene)
    satMergedCache.set(url, hit)
  }
  return hit
}

interface FleetSpec {
  url: string
  label: string
  /** 真实最大尺寸（米）——用于按比例还原 */
  sizeM: number
  radius: number
  speed: number
  phase: number
  incl: number
}

const NASA = '/models/nasa/'
// §202 TDRS/Juno/Parker 文件已重命名为安全文件名（无空格无括号）——
// Tauri asset 协议对带空格文件名双重编码（%2520）导致桌面版 404
const TDRS = NASA + 'tdrs-a.glb'

export const SATELLITE_FLEET: FleetSpec[] = [
  { url: NASA + 'iss-a.glb', label: '国际空间站', sizeM: 100, radius: 1.35, speed: 0.06, phase: 0.2, incl: 0.4 },
  { url: NASA + 'hubble.glb', label: '哈勃望远镜', sizeM: 13, radius: 1.42, speed: 0.055, phase: 1.4, incl: 0.28 },
  { url: NASA + 'mir.glb', label: '和平号空间站', sizeM: 40, radius: 1.52, speed: 0.05, phase: 2.6, incl: 0.51 },
  { url: NASA + 'skylab.glb', label: '天空实验室', sizeM: 25, radius: 1.62, speed: 0.046, phase: 3.4, incl: 0.2 },
  { url: NASA + 'gateway-core.glb', label: '门户空间站', sizeM: 20, radius: 1.9, speed: 0.04, phase: 4.2, incl: 0.62 },
  { url: TDRS, label: 'TDRS 中继卫星', sizeM: 21, radius: 1.7, speed: 0.043, phase: 5.0, incl: 0.12 },
  { url: TDRS, label: 'TDRS 中继卫星', sizeM: 21, radius: 2.0, speed: 0.039, phase: 0.9, incl: 0.35 },
  { url: TDRS, label: 'TDRS 中继卫星', sizeM: 21, radius: 2.2, speed: 0.036, phase: 2.0, incl: 0.55 },
  { url: NASA + 'juno-a.glb', label: '朱诺号探测器', sizeM: 11, radius: 2.4, speed: -0.03, phase: 3.1, incl: 0.7 },
  { url: NASA + 'parker-solar-probe.glb', label: '帕克太阳探测器', sizeM: 6, radius: 2.52, speed: -0.026, phase: 5.2, incl: 0.42 },
  { url: NASA + 'OSIRIS-REx.glb', label: 'OSIRIS-REx 采样器', sizeM: 8, radius: 2.28, speed: 0.034, phase: 1.0, incl: 0.66 },
  { url: NASA + 'Dawn.glb', label: '黎明号探测器', sizeM: 9, radius: 1.78, speed: -0.041, phase: 4.6, incl: 0.33 },
]

function Satellite({ spec, index }: { spec: FleetSpec; index: number }) {
  const { scene } = useGLTF(spec.url)
  const ref = useRef<THREE.Group>(null)
  const halo = useRef<THREE.Mesh>(null)
  const merged = useMemo(() => getMergedSatellite(spec.url, scene), [scene, spec.url])
  // 大小还原：真实米数 × 0.004（混合尺度舞台口径，见文件头）；居中与旧 scene.clone 口径一致
  const scale = (spec.sizeM * 0.004) / Math.max(merged.size.x, merged.size.y, merged.size.z, 1e-6)
  const center = useMemo(() => merged.center.clone().multiplyScalar(scale), [merged, scale])
  const orbitRef = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    const a = spec.phase + clock.elapsedTime * spec.speed
    const r = EARTH_R * spec.radius
    const ox = Math.cos(a) * r
    const oz = Math.sin(a) * r
    const oy = Math.sin(a) * r * Math.sin(spec.incl)
    if (orbitRef.current) orbitRef.current.position.set(ox, oy, oz)
    if (ref.current) ref.current.lookAt(0, 0, 0)
    // E-缺陷（卫星夜半球不可见）：信标脉冲让每颗星在地球阴影里也找得到
    if (halo.current) {
      const mat = halo.current.material as THREE.MeshBasicMaterial
      mat.opacity = 0.16 + 0.22 * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 2.2 + index * 1.3))
    }
  })

  return (
    <group ref={orbitRef}>
      <group ref={ref} name={`earth-sat-${index}`}>
        <group scale={scale} position={[-center.x, 0, -center.z]}>
          {merged.parts.map((p, i) => (
            <mesh key={i} geometry={p.geometry} material={p.material} raycast={RAYCAST_OFF} />
          ))}
        </group>
      </group>
      {/* 信标灯：核心亮点 + 加色光晕（地球夜半球侧依然可见） */}
      <mesh raycast={RAYCAST_OFF}>
        <sphereGeometry args={[0.016, 8, 6]} />
        <meshBasicMaterial color="#ffd9a0" toneMapped={false} />
      </mesh>
      <mesh ref={halo} raycast={RAYCAST_OFF}>
        <sphereGeometry args={[0.05, 10, 8]} />
        <meshBasicMaterial color="#ffb545" transparent opacity={0.25} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

export default function EarthSatellites() {
  return (
    <group>
      {SATELLITE_FLEET.map((spec, i) => (
        <Satellite key={`${spec.label}-${i}`} spec={spec} index={i} />
      ))}
    </group>
  )
}
