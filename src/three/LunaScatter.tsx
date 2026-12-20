/**
 * G3 / P0-1 月面碎石散布 —— 2026-11-06 写实化改造
 * ---------------------------------------------------------------------------
 * 数据驱动：散布算法在 terrainScatter.ts（纯函数）里完成，这里只负责把 N 个
 * 实例变换灌进 **3 个 <instancedMesh>**（3 种尺寸 = 3 个 draw call），
 * 绝不生成几百个独立 Mesh —— 用户明确的性能红线。
 *
 * 写实化三处：
 *  1. 几何：detail 0 的规则十二/二十面体 → detail 1/2 细分 + 低频方向性
 *     风化形变 + 高频细碎扰动；关闭 flatShading，改用平滑法线。
 *  2. 材质：复用项目内 1024² Poly Haven CC0 月岩 PBR（albedo / normal /
 *     roughness），逐实例只做轻微冷灰明度差，不再用纯色 flatShading 塑料块。
 *  3. 密度与分布：480 → 210 个，且全部推到**四区矩形之外**的月壤带上
 *     （四区改造后基地是 190×200 的矩形院子，用半径清空会把整片月面清干净），
 *     读起来是「远处荒凉月面」而非脚边碎石堆。
 *
 * 不变：heightAt 仍是贴地唯一真值；碎石 raycast 关闭、不参与碰撞与建造射线。
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import {
  createSeededRandom,
  fromGeometry,
  fromHeightGrid,
  scatter,
  type ScatterInstance,
  type ScatterKind,
} from './terrainScatter'
import { GRID_Z_OFFSET } from './terrainMath'
import { DIG_SITE_BOUNDS } from './digSite'
import { LUNA_HUB, LUNA_RING_DETOUR, distToHub, layoutLunaBase, lunaLooseBoxes } from './lunaBaseLayout'
import { LUNA_PLAYER_SPAWN, LUNA_ROCKET_POS } from './lunarLaunch'
import { moonRockMaps } from './rocket/rocketTextures'

/**
 * 碎石可落区（阶段 AZ 总平面规划重写）：
 *   旧版把「四区矩形」整块清空 → 七区落位后若沿用会把 190×200 的院子连片区全部剃光，
 *   而真正需要清空的只是「核心净距圈 + 资产占位 + 散件 + 绕行环道」。
 *   现在按**几何净空**排除：建筑脚下不长石、环路与作业坑里不长石，
 *   区与区之间的空场与外围月壤带正常保留碎石，读起来仍是荒凉而有人工痕迹的月面。
 */
const ASSET_PAD = 1.5
/** 外沿收在细地形内（TERRAIN_SIZE 220 的半宽 110，留 4m 余量）：
 *  再往外是 FarPlain 扁平远景盘，用的是 heightAt 的高度会浮在盘面上方。 */
const OUTER_RADIUS_SQ = 106 * 106

/**
 * 3 种尺寸：全部收成「碎砂石」量级，只作点缀，凸显地面的平坦。
 * 2026-11-08 电影质感重做：原先 boulder 0.40~0.76（直径 0.8~1.5m）在第一人称里
 * 就是「齐膝的低模石块」，和参考图里满地圆滑小碎砂完全相反。
 * 现在最大块也只有 0.30m（约一颗足球），总数仍是 210（e2e-g3 断言），
 * sink 加深到 0.5 —— 只露出圆顶，像被反复碾压埋进土里的碎石。
 */
const KINDS: ScatterKind[] = [
  { id: 'boulder', count: 26, minDistance: 7.5, minScale: 0.17, maxScale: 0.30, maxSlope: 0.14, sink: 0.52, maxTilt: 0.30 },
  { id: 'rock', count: 64, minDistance: 4.2, minScale: 0.095, maxScale: 0.19, maxSlope: 0.22, sink: 0.52, maxTilt: 0.40 },
  { id: 'pebble', count: 120, minDistance: 2.4, minScale: 0.032, maxScale: 0.085, maxSlope: 0.34, sink: 0.55, maxTilt: 0.50 },
]

/**
 * 写实月岩几何：细分多面体 + 多频径向扰动。
 * 按顶点坐标缓存形变系数，保证 toNonIndexed() 打散后的共享顶点仍严格一致
 * （否则会出现裂缝）。
 */
function makeRockGeometry(id: string): THREE.BufferGeometry {
  const detail = id === 'boulder' ? 2 : 1
  const base =
    id === 'rock'
      ? new THREE.DodecahedronGeometry(1, detail)
      : new THREE.IcosahedronGeometry(1, detail)
  const geo = base.getIndex() ? base.toNonIndexed() : base
  if (geo !== base) base.dispose()
  const pos = geo.attributes.position as THREE.BufferAttribute
  const seed = id === 'boulder' ? 0x9e3779b9 : id === 'rock' ? 0x85ebca6b : 0xc2b2ae35
  const rnd = createSeededRandom(seed)

  // 低频方向性谱瓣：让整体轮廓偏离规则多面体，像受撞击/风化后的岩块
  const lobes = Array.from({ length: 5 }, () => ({
    dir: new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize(),
    amp: 0.08 + rnd() * 0.14,
    freq: 1.4 + rnd() * 2.2,
  }))

  const cache = new Map<string, number>()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`
    let f = cache.get(key)
    if (f === undefined) {
      const v = new THREE.Vector3(x, y, z).normalize()
      f = 0.90
      for (const l of lobes) {
        const d = Math.max(0, v.dot(l.dir))
        f += l.amp * Math.pow(d, l.freq)
      }
      f += (rnd() - 0.5) * 0.10 // 高频细碎起伏
      cache.set(key, f)
    }
    pos.setXYZ(i, x * f, y * f, z * f)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

function RockInstances({ id, instances }: { id: string; instances: ScatterInstance[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => makeRockGeometry(id), [id])
  // 大块用较低平铺避免纹理被拉成大片，小碎石用较高平铺补足表面细节
  const maps = useMemo(() => moonRockMaps(id === 'boulder' ? 1.6 : 2.4), [id])
  const normalScale = useMemo(() => new THREE.Vector2(0.5, 0.5), [])
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: maps.map,
        normalMap: maps.normalMap,
        normalScale,
        roughnessMap: maps.roughnessMap,
        roughness: 1,
        metalness: 0.02,
        // 平滑法线 + normalMap 出岩面细节；flatShading 的低模棱面是塑料感主因
        flatShading: false,
      }),
    [maps, normalScale],
  )

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh || instances.length === 0) return
    const m = new THREE.Matrix4()
    const c = new THREE.Color()
    for (let i = 0; i < instances.length; i++) {
      const it = instances[i]
      m.compose(it.position, it.quaternion, it.scale)
      mesh.setMatrixAt(i, m)
      // 贴图自带颜色，逐实例只做轻微冷灰明度差；
      // 若沿用旧的 v*0.5 会把 PBR 贴图相乘压成黑点。
      const v = 0.88 + it.tint * 0.18
      c.setRGB(v * 0.93, v * 0.95, v * 0.98)
      mesh.setColorAt(i, c)
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    // InstancedMesh 默认包围球只覆盖原始 geometry，不覆盖实例位移 → 必须重算，
    // 否则相机一转就把整片碎石错误剔除。
    mesh.computeBoundingSphere()
  }, [instances])

  useEffect(() => {
    return () => {
      geometry.dispose()
      material.dispose()
    }
  }, [geometry, material])

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, Math.max(1, instances.length)]}
      // 碎石不参与 raycast，避免遮挡建造点击 / 玩家贴地射线
      raycast={() => null}
      castShadow={false}
      receiveShadow={false}
    />
  )
}

interface LunaScatterProps {
  /** 可选：传入任意地形 Mesh / BufferGeometry 作为采样源；默认复用月面高度图 */
  source?: THREE.BufferGeometry | THREE.Mesh
  /** 可选：覆盖 3 种碎石的规格（便于 A/B 与性能压测） */
  kinds?: ScatterKind[]
}

export default function LunaScatter({ source, kinds = KINDS }: LunaScatterProps) {
  /** 净空矩形（资产占位 + 散件圆足迹，统一外扩 ASSET_PAD；数据取自 layoutLunaBase 单一真相源） */
  const clearRects = useMemo(() => {
    const rects: { x0: number; x1: number; z0: number; z1: number }[] = []
    for (const a of layoutLunaBase()) {
      rects.push({ x0: a.rect.x0 - ASSET_PAD, x1: a.rect.x1 + ASSET_PAD, z0: a.rect.z0 - ASSET_PAD, z1: a.rect.z1 + ASSET_PAD })
    }
    for (const l of lunaLooseBoxes()) {
      rects.push({
        x0: l.at[0] - l.half - ASSET_PAD,
        x1: l.at[0] + l.half + ASSET_PAD,
        z0: l.at[1] - l.half - ASSET_PAD,
        z1: l.at[1] + l.half + ASSET_PAD,
      })
    }
    return rects
  }, [])

  const result = useMemo(() => {
    const terrainSource = source ? fromGeometry(source) : fromHeightGrid()
    const hubClear = LUNA_HUB.clearR + 2
    const laneHalf = LUNA_HUB.ringHalf + 1
    return scatter(terrainSource, kinds, {
      seed: 0x5eed1234,
      maxSlope: 0.45,
      // 净空几何排除：核心净距圈 / 南侧绕行环道 / 资产与散件占位 / 作业坑 / 出生点 / 火箭 / 内建区
      exclude: (x, z) => {
        if (x * x + z * z > OUTER_RADIUS_SQ) return true
        // The B-plan SDF test chunk owns this rectangle; keep scatter out so a
        // carve cannot leave boulders floating over a fresh crater.
        if (
          x >= DIG_SITE_BOUNDS.x0 - 1 &&
          x <= DIG_SITE_BOUNDS.x1 + 1 &&
          z >= DIG_SITE_BOUNDS.z0 - 1 &&
          z <= DIG_SITE_BOUNDS.z1 + 1
        ) {
          return true
        }
        // 核心净距圈（场坪 + 环道北半圈）
        if (distToHub(x, z) < hubClear) return true
        // 环道南侧绕行段走廊（|x| ≤ dx + 半宽 + 1，z 自净距圈南缘到横段外缘）
        if (Math.abs(x) <= LUNA_RING_DETOUR.x + laneHalf && z >= 30 && z <= LUNA_RING_DETOUR.z + laneHalf) return true
        for (const r of clearRects) {
          if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return true
        }
        if (Math.abs(x) < 30 && Math.abs(z - GRID_Z_OFFSET) < 24) return true
        if (Math.hypot(x - LUNA_PLAYER_SPAWN[0], z - LUNA_PLAYER_SPAWN[2]) < 6) return true
        if (Math.hypot(x - LUNA_ROCKET_POS[0], z - LUNA_ROCKET_POS[2]) < 5) return true
        return false
      },
    })
  }, [source, kinds, clearRects])

  // 开发期暴露统计，供 E2E 断言（实例数 / 坡度拒绝 / 最小距离拒绝 / 耗时）
  useEffect(() => {
    if (import.meta.env.DEV) {
      ;(window as unknown as Record<string, unknown>).__lunaScatter = result.stats
    }
  }, [result])

  return (
    <group name="luna-scatter">
      {kinds.map((k) => (
        <RockInstances key={k.id} id={k.id} instances={result.byKind[k.id] ?? []} />
      ))}
    </group>
  )
}
