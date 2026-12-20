import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useGame } from '../../store/useStore'
import { surface } from '../materials/palette'

/**
 * 月面发射场物资堆场
 * ------------------------------------------------------------
 * 参考《异星探险家》的资源实体：氦-3 不是 HUD 里的一行数字，
 * 而是三只带液位视窗与低温汇流管的贮罐；合金是托盘码放的锭堆，组件是带护角的暗色箱。
 * 位置在发射台外侧（约 5 个单位），玩家走近火箭、以及第三视角发射时都能看到。
 * 这里只做视觉，不参与 raycast / 碰撞 / 资源结算。
 *
 * 阶段 BT（draw call 合并）· 静态件按材质合并
 * ----------------------------------------------------------------
 * 原实现 55 个独立 <mesh> = 55 次 draw call（只有 4,460 个三角形）。
 * 现按材质合并：静止件（汇流管 / 支腿 / 贮罐 / 封头 / 发光环 / 视窗框 / 导引灯柱…）各收进
 * 1 个 merged mesh；仍随数值变化的件保持独立 mesh：3 根液位柱（随 he3Fill 改位置/缩放）、
 * 合金锭与捆扎带（随 alloyTier 0–3 档，按档位缓存合并几何）、组件箱（compVisible）。
 * 55 → 13 mesh（全显示时），材质仍是原来的 10 个，外观与几何逐件等价。
 *
 * 阶段 BW：3 根液位柱合并为 1 mesh（三罐同高同缩放）→ 全显示时 14 mesh。
 */

type V3 = [number, number, number]

const TANK_X = [-0.92, 0, 0.92] as const
/** 贮罐组心的局部坐标（原实现每个贮罐一个 <group position={[x,0.12,-0.35]}>） */
const TANK_ORIGIN: V3 = [0, 0.12, -0.35]

function place<T extends THREE.BufferGeometry>(g: T, p: V3, r?: V3): T {
  if (r) {
    if (r[0]) g.rotateX(r[0])
    if (r[1]) g.rotateY(r[1])
    if (r[2]) g.rotateZ(r[2])
  }
  g.translate(p[0], p[1], p[2])
  return g
}
const box = (s: V3, p: V3, r?: V3) => place(new THREE.BoxGeometry(s[0], s[1], s[2]), p, r)
const cyl = (rTop: number, rBot: number, h: number, seg: number, p: V3, r?: V3) => place(new THREE.CylinderGeometry(rTop, rBot, h, seg), p, r)
const torus = (R: number, r: number, rs: number, ts: number, p: V3, rot?: V3) => place(new THREE.TorusGeometry(R, r, rs, ts), p, rot)
const sphereScaled = (r: number, ws: number, hs: number, scale: V3, p: V3) => {
  const g = new THREE.SphereGeometry(r, ws, hs)
  g.scale(scale[0], scale[1], scale[2])
  g.translate(p[0], p[1], p[2])
  return g
}
/** 绕 Y 轴旋转点（与原实现 <group rotation={[0, a, 0]}> 内的局部坐标一致） */
const rotY = (x: number, y: number, z: number, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)]

function mergeBucket(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BoxGeometry(0.01, 0.01, 0.01)
}

type DepotGeos = {
  /** 低温汇流总管 + 每罐三脚支腿 / 连通支管 / 泄压阀 / 下钢箍 + 导引灯柱钢框（mats.collar） */
  collar: THREE.BufferGeometry
  /** 三只罐体主筒（mats.tank） */
  tank: THREE.BufferGeometry
  /** 上下封头 ×6（mats.tankCap） */
  tankCap: THREE.BufferGeometry
  /** 静止发光件：上液位环 ×3 + 装货导引灯带（mats.glow） */
  glow: THREE.BufferGeometry
  /** 液位视窗暗色框 ×3（mats.dark） */
  dark: THREE.BufferGeometry
  /** 液位柱合并几何（§BW：3 根三罐液位柱烘进 1 个几何，整体随 he3Fill 纵向缩放） */
  liquid: THREE.BufferGeometry
}

type TierGeos = {
  /** 钢托盘 + 捆扎钢带（mats.collar） */
  collarTier: THREE.BufferGeometry
  /** 合金锭 ×tier（mats.ingot） */
  ingot: THREE.BufferGeometry
}

type CrateGeos = {
  crate: THREE.BufferGeometry
  collar: THREE.BufferGeometry
  strip: THREE.BufferGeometry
}

let depotCache: DepotGeos | null = null
/** 贮罐区静态几何（局部坐标 = 堆场组坐标） */
function getDepotGeos(): DepotGeos {
  if (depotCache) return depotCache
  const collar: THREE.BufferGeometry[] = [
    // 后部低温汇流总管
    cyl(0.045, 0.045, 2.05, 8, [0, 0.44, -0.68], [0, 0, Math.PI / 2]),
    // 装货区导引灯柱：钢框
    box([0.38, 0.96, 0.08], [0, 0.58, -1.38]),
  ]
  const tank: THREE.BufferGeometry[] = []
  const tankCap: THREE.BufferGeometry[] = []
  const glow: THREE.BufferGeometry[] = [
    // 导引灯柱冷光灯带
    box([0.14, 0.48, 0.012], [0, 0.68, -1.336]),
  ]
  const dark: THREE.BufferGeometry[] = []
  for (const x of TANK_X) {
    const [ox, oy, oz] = TANK_ORIGIN
    // 三脚支腿
    for (let leg = 0; leg < 3; leg++) {
      const a = (leg / 3) * Math.PI * 2 + 0.4
      collar.push(box([0.055, 0.18, 0.055], [ox + x + Math.cos(a) * 0.21, oy + 0.09, oz + Math.sin(a) * 0.21]))
    }
    // 支管连通后方总管
    collar.push(cyl(0.032, 0.032, 0.24, 6, [ox + x, oy + 0.32, oz - 0.26], [Math.PI / 2, 0, 0]))
    // 下封头 / 上封头
    tankCap.push(sphereScaled(0.26, 16, 8, [1, 0.42, 1], [ox + x, oy + 0.16, oz]))
    tankCap.push(sphereScaled(0.26, 16, 8, [1, 0.48, 1], [ox + x, oy + 1.0, oz]))
    // 罐体主筒
    tank.push(cyl(0.26, 0.26, 0.84, 16, [ox + x, oy + 0.58, oz]))
    // 顶部泄压阀组
    collar.push(cyl(0.055, 0.075, 0.12, 8, [ox + x, oy + 1.14, oz]))
    // 下加固钢箍（mats.collar）
    collar.push(torus(0.268, 0.022, 8, 24, [ox + x, oy + 0.24, oz], [Math.PI / 2, 0, 0]))
    // 上液位发光环（静止）
    glow.push(torus(0.266, 0.018, 8, 24, [ox + x, oy + 0.92, oz], [Math.PI / 2, 0, 0]))
    // 前窗液位暗色框
    dark.push(box([0.1, 0.64, 0.018], [ox + x, oy + 0.58, oz + 0.258]))
  }
  depotCache = {
    collar: mergeBucket(collar),
    tank: mergeBucket(tank),
    tankCap: mergeBucket(tankCap),
    glow: mergeBucket(glow),
    dark: mergeBucket(dark),
    liquid: mergeBucket(TANK_X.map((x) => new THREE.BoxGeometry(0.05, 0.6, 0.012).translate(x, 0, 0))),
  }
  return depotCache
}

/** 合金锭堆（按档位 1–3 缓存）：托盘 + 捆扎带（collar）与锭块（ingot） */
const tierCache = new Map<number, TierGeos>()
function getTierGeos(tier: number): TierGeos {
  const hit = tierCache.get(tier)
  if (hit) return hit
  const tilt = 0.08 // 原实现整组 rotation={[0, 0.08, 0]}
  const gy = (i: number) => 0.22 + i * 0.12
  const collar: THREE.BufferGeometry[] = [
    // 底部钢托盘
    box([0.82, 0.04, 0.46], [0.92, 0.14, 0.58], [0, tilt, 0]),
  ]
  const ingot: THREE.BufferGeometry[] = []
  for (let i = 0; i < tier; i++) {
    ingot.push(box([0.7, 0.1, 0.36], [0.92, gy(i), 0.58], [0, tilt, 0]))
    for (const sx of [-0.2, 0.2]) {
      const [dx, , dz] = rotY(sx, 0, 0, tilt)
      collar.push(box([0.03, 0.11, 0.38], [0.92 + dx, gy(i), 0.58 + dz], [0, tilt, 0]))
    }
  }
  const out = { collarTier: mergeBucket(collar), ingot: mergeBucket(ingot) }
  tierCache.set(tier, out)
  return out
}

let crateCache: CrateGeos | null = null
/** 组件箱：组位置 [-0.72,0.34,0.55]、绕 Y 转 -0.18 */
function getCrateGeos(): CrateGeos {
  if (crateCache) return crateCache
  const g: V3 = [-0.72, 0.34, 0.55]
  const a = -0.18
  const at = (lx: number, ly: number, lz: number): V3 => {
    const [dx, dy, dz] = rotY(lx, ly, lz, a)
    return [g[0] + dx, g[1] + dy, g[2] + dz]
  }
  crateCache = {
    crate: box([0.56, 0.4, 0.48], g, [0, a, 0]),
    collar: mergeBucket([
      box([0.6, 0.045, 0.52], at(0, 0.21, 0), [0, a, 0]),
      box([0.6, 0.045, 0.52], at(0, -0.2, 0), [0, a, 0]),
    ]),
    strip: box([0.38, 0.11, 0.018], at(0, 0.02, 0.246), [0, a, 0]),
  }
  return crateCache
}

const noRay = () => null

export default function LunaCargoDepot({ position }: { position: [number, number, number] }) {
  const he3 = useGame((s) => s.resources.he3)
  const alloy = useGame((s) => s.resources.alloy)
  const components = useGame((s) => s.resources.components)

  const he3Fill = Math.min(1, Math.max(0, he3 / 30))
  const alloyTier = Math.min(3, Math.max(0, Math.ceil(alloy / 80)))
  const compVisible = components > 0

  const geos = useMemo(getDepotGeos, [])
  const tierGeos = useMemo(() => (alloyTier > 0 ? getTierGeos(alloyTier) : null), [alloyTier])
  const crateGeos = useMemo(getCrateGeos, [])

  const mats = useMemo(() => {
    return {
      tank: new THREE.MeshStandardMaterial({
        color: '#b89452',
        metalness: 0.72,
        roughness: 0.38,
        emissive: new THREE.Color('#201708'),
        emissiveIntensity: 0.16,
      }),
      tankCap: new THREE.MeshStandardMaterial({ color: '#785e38', metalness: 0.78, roughness: 0.38 }),
      collar: new THREE.MeshStandardMaterial({ color: '#394550', metalness: 0.68, roughness: 0.42 }),
      glow: new THREE.MeshStandardMaterial({
        color: '#bdf5ee',
        emissive: new THREE.Color('#4ecbb8'),
        emissiveIntensity: 0.85,
        metalness: 0.15,
        roughness: 0.45,
      }),
      crate: new THREE.MeshStandardMaterial(surface('paintDark')),
      strip: new THREE.MeshStandardMaterial({
        color: '#3a2c1c',
        emissive: new THREE.Color('#ff9d4d'),
        emissiveIntensity: 1.05,
        metalness: 0.25,
        roughness: 0.55,
      }),
      ingot: new THREE.MeshStandardMaterial(surface('steelLight', { roughness: 0.32 })),
      dark: new THREE.MeshStandardMaterial(surface('paintDark')),
    }
  }, [])

  useEffect(() => () => {
    Object.values(mats).forEach((m) => m.dispose())
  }, [mats])

  return (
    <group name="luna-cargo-depot" position={position} raycast={noRay}>
      {/* 八角装甲平台：托起物资并建立贴地锚点 */}
      <mesh position={[0, 0.06, 0]} receiveShadow raycast={noRay}>
        <cylinderGeometry args={[2.15, 2.32, 0.12, 8]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh position={[0, 0.125, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRay}>
        <ringGeometry args={[1.88, 2.02, 8]} />
        <meshBasicMaterial color="#ffb066" transparent opacity={0.32} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>

      {/* 贮罐区静态件：汇流管 / 支腿 / 罐体 / 封头 / 静止发光环 / 视窗框（5 个材质桶各 1 mesh） */}
      <mesh geometry={geos.collar} material={mats.collar} castShadow raycast={noRay} />
      <mesh geometry={geos.tank} material={mats.tank} castShadow raycast={noRay} />
      <mesh geometry={geos.tankCap} material={mats.tankCap} castShadow raycast={noRay} />
      <mesh geometry={geos.glow} material={mats.glow} raycast={noRay} />
      <mesh geometry={geos.dark} material={mats.dark} raycast={noRay} />

      {/* 前窗液位柱 ×3（§BW：合并为 1 mesh，随库存升降：位置 + 纵向缩放） */}
      <mesh
        geometry={geos.liquid}
        material={mats.glow}
        position={[0, TANK_ORIGIN[1] + 0.28 + 0.3 * he3Fill, TANK_ORIGIN[2] + 0.268]}
        scale={[1, Math.max(0.06, he3Fill), 1]}
        raycast={noRay}
      />

      {/* 合金锭堆：底部钢托盘 + 锭块 + 捆扎钢带（按 alloyTier 1–3 档合并，各 1 mesh） */}
      {tierGeos && (
        <>
          <mesh geometry={tierGeos.collarTier} material={mats.collar} receiveShadow raycast={noRay} />
          <mesh geometry={tierGeos.ingot} material={mats.ingot} castShadow raycast={noRay} />
        </>
      )}

      {/* 组件箱：带托脚、护角框与橙色受载条 */}
      {compVisible && (
        <>
          <mesh geometry={crateGeos.crate} material={mats.crate} castShadow raycast={noRay} />
          <mesh geometry={crateGeos.collar} material={mats.collar} raycast={noRay} />
          <mesh geometry={crateGeos.strip} material={mats.strip} raycast={noRay} />
        </>
      )}
    </group>
  )
}