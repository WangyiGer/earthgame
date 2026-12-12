/**
 * digSite —— SDF 可挖掘试验区的单一事实来源
 * =================================================================
 * 原文件在 2026-12-12 的 E 盘坏块中丢失（`src/three` 30 个文件读不出来）。
 * 本版按两处硬证据重建，不再凭感觉：
 *   1. `crates/terrain-core/src/lib.rs` 的 C ABI（alloc / init_heightmap /
 *      carve_sphere / sdf_at / mesh / *_ptr）——数学与网格化算法原样保留；
 *   2. `dist/assets/scene-luna-*.js` 打包产物里残留的常量表与调用点
 *      （centerX/centerZ/size/resolution/height/surface 与挖掘半径组）。
 *
 * 坐标系约定（与 Rust 端一致）：
 *   - chunk 局部体素坐标 x ∈ [0, size]，y ∈ [0, height)，z ∈ [0, size]；
 *   - 世界坐标 = 原点(x0, baseY, z0) + 局部 × voxel；
 *   - sdf < 0 为实体，> 0 为空气。
 */

export const DIG_SITE = {
  /** 试验块中心（世界 XZ，米）——落月场坪南侧，避开登月火箭与场坪 */
  centerX: 0,
  centerZ: 46,
  /** 平面尺寸（米）与每轴采样数 */
  size: 32,
  resolution: 96,
  /** 竖直体素数（48 × 1/3 m ≈ 16 m 柱高） */
  height: 48,
  /** 初始地表在柱内的体素高度（24 × 1/3 m = 8 m），上方留 8 m 空气 */
  surface: 24,
  /** 挖掘半径组（米）：首镐大、续镐小，避免一口气掏空 */
  digRadius: 3.2,
  digFirstRadius: 1.7,
  digHoldRadius: 1.2,
  digHoldBias: 0.5,
  /** 镐的射线长度（米）与连挖间隔（毫秒基准） */
  digReach: 12,
  digInterval: 0.3,
} as const

/** 体素边长（米）：32 / 96 = 1/3 */
export const DIG_VOXEL = DIG_SITE.size / DIG_SITE.resolution

/** 试验块的世界 XZ 矩形（供地形挖洞、越界拦截、散布剔除共用） */
export const DIG_SITE_BOUNDS = {
  x0: DIG_SITE.centerX - DIG_SITE.size / 2,
  x1: DIG_SITE.centerX + DIG_SITE.size / 2,
  z0: DIG_SITE.centerZ - DIG_SITE.size / 2,
  z1: DIG_SITE.centerZ + DIG_SITE.size / 2,
} as const

/** chunk 局部原点（世界坐标，y 由 baseY 决定） */
export const DIG_ORIGIN_X = DIG_SITE_BOUNDS.x0
export const DIG_ORIGIN_Z = DIG_SITE_BOUNDS.z0

/** 柱底的世界高度：让初始地表正好落在 surface 体素处 */
export function digBaseY(surfaceAtCenter: number): number {
  return surfaceAtCenter - DIG_SITE.surface * DIG_VOXEL
}

/** 无头验收 / DigTool 共用的一层调试 API（挂在 window 上，生产环境同样可用） */
export interface DigDebugApi {
  ready: boolean
  center: [number, number, number]
  baseY: number
  vertexCount: number
  triangleCount: number
  carveCount: number
  /** 世界坐标挖球（bias 为沿视线方向的前移量，米） */
  digAtWorld(point: { x: number; y: number; z: number }, radius: number, bias: number): boolean
  sdfAtWorld(x: number, y: number, z: number): number
}

declare global {
  interface Window {
    __digChunk?: DigDebugApi
    __digChunkAtWorld?: (point: { x: number; y: number; z: number }, radius: number, bias: number) => boolean
  }
}

export function exposeDigDebug(api: DigDebugApi | null): void {
  const w = window
  if (api) {
    w.__digChunk = api
    w.__digChunkAtWorld = (p, r, b) => api.digAtWorld(p, r, b)
  } else {
    delete w.__digChunk
    delete w.__digChunkAtWorld
  }
}

/** 读取当前挖掘 API；未挂载（chunk 还没 ready）时返回 null */
export function getDigApi(): DigDebugApi | null {
  return window.__digChunk ?? null
}

export interface DigMeshData {
  positions: Float32Array
  normals: Float32Array
  uvs: Float32Array
  indices: Uint32Array
  /** 每列（z * res + x）最高的实体顶面，chunk 局部体素 y */
  heights: Float32Array
  vertexCount: number
  triangleCount: number
}

export interface DigCarveResult {
  mesh: DigMeshData
  changed: number
}

export interface DigChunk {
  size: number
  height: number
  voxel: number
  readMesh(): DigMeshData
  /** 局部体素坐标采样；负为实体 */
  sdfAt(x: number, y: number, z: number): number
  /** 局部体素坐标 + 体素半径；返回本次改动量与重建后的网格 */
  carveSphere(x: number, y: number, z: number, r: number): DigCarveResult
}

/** Rust 侧导出的形状（no_std C ABI，无 wasm-bindgen） */
interface TerrainCoreExports extends WebAssembly.Exports {
  memory: WebAssembly.Memory
  alloc(bytes: number): number
  dealloc(ptr: number, bytes: number): void
  init_heightmap(ptr: number, size: number, height: number): number
  carve_sphere(cx: number, cy: number, cz: number, radius: number): number
  sdf_at(x: number, y: number, z: number): number
  mesh(): number
  vert_ptr(): number
  vert_count(): number
  norm_ptr(): number
  uv_ptr(): number
  index_ptr(): number
  index_count(): number
  height_ptr(): number
  size(): number
}

function readMesh(x: TerrainCoreExports): DigMeshData {
  const verts = x.vert_count()
  const indices = x.index_count()
  const size = x.size()
  const buf = x.memory.buffer
  return {
    positions: new Float32Array(buf, x.vert_ptr(), verts * 3).slice(),
    normals: new Float32Array(buf, x.norm_ptr(), verts * 3).slice(),
    uvs: new Float32Array(buf, x.uv_ptr(), verts * 2).slice(),
    indices: new Uint32Array(buf, x.index_ptr(), indices).slice(),
    heights: new Float32Array(buf, x.height_ptr(), size * size).slice(),
    vertexCount: verts,
    triangleCount: indices / 3,
  }
}

/**
 * 加载并初始化 chunk。`heights` 是 size×size 的逐列地表高度（体素单位，
 * 行优先 z→x），直接喂给 Rust 的 init_heightmap。
 */
export async function loadDigChunk(
  size: number,
  height: number,
  heights: Float32Array,
  voxel = 1,
): Promise<DigChunk> {
  if (heights.length !== size * size) {
    throw new Error(`terrain-core: expected ${size * size} heights, got ${heights.length}`)
  }
  const url = './wasm/terrain_core.wasm'
  const res = await fetch(url)
  if (!res.ok) throw new Error(`terrain-core: wasm ${res.status} ${url}`)
  const bytes = await res.arrayBuffer()
  const { instance } = await WebAssembly.instantiate(bytes, {})
  const core = instance.exports as TerrainCoreExports

  const nbytes = heights.byteLength
  const ptr = core.alloc(nbytes)
  if (!ptr) throw new Error('terrain-core: wasm alloc failed')
  new Float32Array(core.memory.buffer, ptr, heights.length).set(heights)
  const ok = core.init_heightmap(ptr, size, height)
  core.dealloc(ptr, nbytes)
  if (!ok) throw new Error('terrain-core: init_heightmap rejected dimensions')
  core.mesh()

  return {
    size: core.size(),
    height,
    voxel,
    readMesh: () => readMesh(core),
    sdfAt: (x, y, z) => core.sdf_at(x, y, z),
    carveSphere: (x, y, z, r) => {
      const changed = core.carve_sphere(x, y, z, r)
      if (changed > 0) core.mesh()
      return { mesh: readMesh(core), changed }
    },
  }
}
