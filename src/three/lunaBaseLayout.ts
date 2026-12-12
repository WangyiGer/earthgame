/**
 * 月球基地四区布局 · 单一真相源（2026-11-07 重规划）
 * ================================================================
 * 背景：原 `LunaBaseExternal` 把 30 多个外部资产用「最长边归一化到 10~16m」
 * 硬编码散落在 x±44 的一圈里，导致
 *   ① 宽扁摄影测量件（冷却塔 4.9m / 核电厂 2.6m / 精炼厂 3.6m）被压成矮片；
 *   ② 玩家（眼高 1.65m）走在其中毫无体量压迫感；
 *   ③ 坐标手写散落、互相穿插，改一处要连带改 e2e。
 *
 * 本模块把「摆位」从渲染组件里抽离：
 *   · `LUNA_ZONES`   四区范围（内建区 56×44m 不动，四区向外扩）；
 *   · `BASE_ASSETS`  资产声明（口径 fit / 目标尺寸 / 占地 footprint / 分区）；
 *   · `layoutLunaBase()` 纯函数：起降区手排（保轴线开阔），
 *     工业区/生活区/防御区走**货架式排布**（按面积降序、逐行累加、自动换行），
 *     天然不重叠，并输出每件的世界坐标与占位矩形；
 *   · `validateLayout()`  DEV 下校验重叠与区域越界，结果挂 window.__lunaLayout。
 *
 * 单位：1 单位 = 1 米（月面 1:1，见 groundHeight.WALK_EYE.luna = 1.65）。
 * 内建区（玩家可建）固定 x∈[-28,28] z∈[-28,16]，四区一律从边界外 6m 起排。
 */

export type LunaZoneId = 'launch' | 'industry' | 'habitat' | 'perimeter' | 'env'

export interface LunaZone {
  id: LunaZoneId
  name: string
  role: string
  x0: number
  x1: number
  z0: number
  z1: number
}

/**
 * 四区范围（世界坐标，米）。
 * 内建区 56×44m 保持不变，四区全部外扩——但**必须收在细地形 220×220（±110）以内**：
 * 一版曾把工业区甩到 x=150、生活区甩到 z=-114，结果四区把 ±110 的月面全铺满
 * （可用月面 0%，碎石无处可长）、玩家贴地上限 ±104 又走不到最东侧的烟囱群。
 * 现在四区合计约 190×200，四周留出 20~30m 月壤环带，玩家可绕基地走完一圈。
 */
export const LUNA_ZONES: LunaZone[] = [
  { id: 'launch', name: '核心起降区', role: '登月火箭 / 重型运输车 / 六足货运底盘', x0: -68, x1: 30, z0: 0, z1: 92 },
  { id: 'industry', name: '工业加工区', role: '月壤打印 / 冶炼 / 储罐 / 总装厂房', x0: 36, x1: 104, z0: -66, z1: 96 },
  { id: 'habitat', name: '生活居住区', role: '居住舱 / 气闸 / 指挥中心 / 通信', x0: -88, x1: 30, z0: -108, z1: -40 },
  { id: 'perimeter', name: '外围防御区', role: '近防炮塔 / 天线阵列 / 磁层护盾', x0: -168, x1: 162, z0: -200, z1: 120 },
  { id: 'env', name: '远景环境', role: '山脉 / 山谷 / 死亡谷地形', x0: -320, x1: 320, z0: -400, z1: 400 },
]

export const zoneOf = (id: LunaZoneId) => LUNA_ZONES.find((z) => z.id === id)!

/* ============ 资产声明 ============ */

export interface BaseAssetDecl {
  /** 稳定 id（碰撞注册 + React key + e2e 探针） */
  id: string
  /** 相对 public/models 的路径 */
  path: string
  /** 归一化目标尺寸（米），口径由 fit 决定 */
  targetSize: number
  /** max=最长边（默认）/ height=竖向高度（塔架类必用，否则宽扁件会被压扁） */
  fit?: 'max' | 'height'
  /** 占地 [宽 X, 深 Z]（米，已含旋转余量）；排版用 */
  footprint: [number, number]
  zone: LunaZoneId
  /** 与相邻件的安全间距（米） */
  gap?: number
  /** 手排坐标覆盖（起降区用，保轴线开阔）；缺省则由货架排布求解 */
  at?: [number, number]
  rotY?: number
  rotX?: number
  anchor?: 'ground' | 'center'
  tier: 'skyline' | 'industry' | 'prop'
  /** 碰撞：circle=挡人（默认）/ none=纯视觉布景 */
  collision?: 'circle' | 'none'
  /** 是否有可交互标签 */
  interactLabel?: string
}

/**
 * 资产清单（四区）。
 * footprint 由 `.tmp/fit-plan.mjs` 的实测归一化三围 ×1.06 余量得出，
 * 数值即「这件东西在地面上真实占多大」。改 targetSize 必须同步改 footprint。
 */
export const BASE_ASSETS: BaseAssetDecl[] = [
  /* ══════════ 核心起降区（手排：中央留 40m 轴线） ══════════ */
  // 土星五号：真实 110.6m，此处 80m（1/1.38，保留电影级竖向压迫）
  { id: 'launch-saturnv', path: 'nasa-hires/saturnv.glb', targetSize: 80, fit: 'height', footprint: [14, 14], zone: 'launch', at: [-52, 22], rotY: 0.22, tier: 'skyline' },
  // 发射平台：履带运输车 40×35m，此处 38m 高
  { id: 'launch-mobile-launcher', path: 'nasa-hires/mobile-launcher.glb', targetSize: 30, fit: 'height', footprint: [16, 15], zone: 'launch', at: [-34, 26], rotY: 0.3, tier: 'skyline' },
  // 航天飞机：真实整机 56m，此处 40m 长（max 口径；height 口径会拉到 124m 长）
  { id: 'launch-shuttle', path: 'nasa-hires/shuttle.glb', targetSize: 40, fit: 'max', footprint: [32, 45], zone: 'launch', at: [-46, 69], rotY: 0.34, tier: 'skyline' },
  // 龙门架：34m 高，正对火箭西北
  { id: 'launch-gantry', path: 'nasa-hires/gantry.glb', targetSize: 34, fit: 'height', footprint: [42, 32], zone: 'launch', at: [8, 60], rotY: 0.15, tier: 'industry' },

  /* ══════════ 工业加工区（货架排布） ══════════
   * 选型原则（2026-11-07 实测后修正）：
   *   只用「单体模型」—— 摄影测量里那些含大片地面的厂区扫描件
   *   （Poseidon_Refinery 200000×44450×200000、Thermal 0.3×0.2×0.1、
   *    Chernobyl 804×150×193）放大后地面会摊成一面无贴图巨墙，
   *   站在 30m 外只能看到一块青色平板，反而毁掉工业感。
   * 现在骨架是「总装厂房 + 冶炼塔 + 烟囱 + 储罐」，全部有明确轮廓与细节。
   */
  // 总装厂房：真实 160m 高 / 218m 长，此处 34m 高（1/4.7）—— 工业区最大体量。
  // 2026-12-06：从工业区近缘（z≈-47）挪到东北角 z≈48，避免出生点正前方
  // 被一整面白色厂房墙堵住；仍按 0.72 陪衬缩放落到 24.5m。
  { id: 'ind-vab', path: 'nasa-hires/vab.glb', targetSize: 34, fit: 'height', footprint: [38, 53], zone: 'industry', gap: 10, at: [82, 48], rotY: 0.12, tier: 'skyline' },
  // 冶炼塔 ×2：原始 118m（mm 单位）。A 塔 48m 高、手排到工业区东南角，
  // 与出生点拉开约 110m；B 塔按 46m 基准再走 0.72 陪衬缩放。
  // 2026-12-06：A 塔原 62m/35m 占地，出生点 80m 外占掉近半屏，且模型本身
  // 只有 540 顶点、6 个纯色材质，放大后像一块白模墙；收到 48m 并东移。
  { id: 'ind-smelter-a', path: 'cc0-factory/OreSmeltingTower.glb', targetSize: 48, fit: 'height', footprint: [27, 27], zone: 'industry', gap: 8, at: [90, -50], rotY: 0.35, tier: 'skyline' },
  { id: 'ind-smelter-b', path: 'cc0-factory/OreSmeltingTower.glb', targetSize: 46, fit: 'height', footprint: [26, 26], zone: 'industry', gap: 8, at: [88, 8], rotY: -0.5, tier: 'skyline' },
  // 烟囱组 ×3：41.1m 原始，按 58 / 52 / 46m 高 —— 竖向节奏，最有效的工业符号
  // 2026-12-06：三根一起排到工业区东缘 x≈96~100，离出生点 100m 以上，
  // 不再在核心区右侧形成一排贴脸的白色圆柱。
  { id: 'ind-stack-a', path: 'ext-machinery/SmokeStack_Pack.glb', targetSize: 58, fit: 'height', footprint: [5, 16], zone: 'industry', gap: 5, at: [96, -12], rotY: 0.3, tier: 'industry' },
  { id: 'ind-stack-b', path: 'ext-machinery/SmokeStack_Pack.glb', targetSize: 52, fit: 'height', footprint: [5, 15], zone: 'industry', gap: 5, at: [100, 6], rotY: -0.5, tier: 'industry' },
  { id: 'ind-stack-c', path: 'ext-machinery/SmokeStack_Pack.glb', targetSize: 46, fit: 'height', footprint: [4, 13], zone: 'industry', gap: 5, at: [100, 30], rotY: 0.9, tier: 'industry' },
  // 储罐群：20m 高的圆罐阵列（有明确圆柱轮廓，近看仍有细节）
  { id: 'ind-tanks-a', path: 'ext-machinery/Gas_Oil_Tank_Refinery_Storage.glb', targetSize: 20, fit: 'height', footprint: [26, 34], zone: 'industry', gap: 7, at: [58, -40], rotY: 0.2, tier: 'industry' },
  // 科幻堆：小件点缀
  // ⚠ 已剔除 Poseidon_Refinery / Isolation_Reactor：两者都带着扫描件自带的
  //   「青色地面板 / 白色自发光外壳」，放大到 20m 后在地面视角变成一块青板和一团
  //   过曝白球（实机截图上像渲染 bug），换成干净的塔器/储罐反而更像重工业区。
  { id: 'ind-draft-reactor', path: 'ext-machinery/Draft_Sci-fi_Nuclear_Reactor.glb', targetSize: 20, fit: 'height', footprint: [17, 18], zone: 'industry', gap: 6, at: [72, -20], rotY: 0.2, tier: 'industry' },

  /* ══════════ 生活居住区（货架排布，贴北缘堆叠） ══════════ */
  // 月面居住舱群：三节 SM_HabitatModule 模块化加压舱，全部正立落地。
  // 2026-12-08：原 gateway-core / iss-a / mir 都是轨道站资产，`rotX: π/2`
  // 卧倒 + `anchor: ground` 贴地后，在月面读成「卫星趴在月球上」；同一
  // gateway 还挂在地球轨道编队里，语义重复。现改用项目自己的月面居住舱
  // 样板（26×12.25×14.175，bbox min y=0，可直接落地），Gateway 只保留
  // 在地球轨道/展示间。
  { id: 'hab-gateway', path: 'SM_HabitatModule.glb', targetSize: 36, fit: 'max', footprint: [38, 21], zone: 'habitat', gap: 6, rotY: Math.PI + 0.4, anchor: 'ground', tier: 'industry' },
  { id: 'hab-iss-a', path: 'SM_HabitatModule.glb', targetSize: 30, fit: 'max', footprint: [32, 18], zone: 'habitat', gap: 6, rotY: Math.PI - 0.3, anchor: 'ground', tier: 'industry' },
  { id: 'hab-mir', path: 'SM_HabitatModule.glb', targetSize: 32, fit: 'max', footprint: [34, 19], zone: 'habitat', gap: 6, rotY: Math.PI + 0.7, anchor: 'ground', tier: 'industry' },
  // 通信基站（原 radar dome 被剔除：radome.glb 的 GUAM 贴图在本项目里渲染成
  // 一颗纯黑球体，18m 的黑色球放在生活区正中极像穿模，换成通信基站后视觉干净）
  { id: 'hab-base-station', path: 'nasa-hires/base-station.glb', targetSize: 22, fit: 'max', footprint: [24, 23], zone: 'habitat', gap: 6, rotY: -0.5, tier: 'industry' },
  // 高塔天线：40m 高
  { id: 'hab-dish-tall', path: 'nasa-hires/dish-tall.glb', targetSize: 40, fit: 'height', footprint: [37, 37], zone: 'habitat', gap: 8, rotY: 0.9, tier: 'industry' },

  /* ══════════ 外围防御区（手排环带，r≈125） ══════════ */
  // 70m 天线 ×2：真实碟径 70m，此处 62m / 54m（1/1.13、1/1.3）
  { id: 'per-dish-a', path: 'nasa-hires/dish70m.glb', targetSize: 62, fit: 'height', footprint: [68, 68], zone: 'perimeter', at: [-125, -40], rotY: 0.6, tier: 'skyline' },
  { id: 'per-dish-b', path: 'nasa-hires/dish70m.glb', targetSize: 54, fit: 'height', footprint: [60, 60], zone: 'perimeter', at: [-40, -152], rotY: -0.4, tier: 'skyline' },

  /* ══════════ 远景环境（2026-12-06 移除贴片山） ══════════
     旧 Valley / Mountain_Range / Death_Valley 是带厚度的封闭 GLB，
     放在 200m 外会悬空、可走进空壳，也会在镜头越过阈值时“突然出现一座山”。
     现在远景由 LunaFarTerrain 的程序化连续月面承担（见 LunaFarTerrain.tsx）。 */
]

/* ============ 货架式排布 ============ */

export interface PlacedAsset extends BaseAssetDecl {
  /** 世界坐标（[x, z]，米）；y 由 heightAt 贴地 */
  position: [number, number]
  /** 实际占位矩形（含 gap 的净尺寸） */
  rect: { x0: number; x1: number; z0: number; z1: number }
}

/**
 * 货架排布：按面积降序，沿 X 逐件累加，超宽换行，行高取该行最大深度。
 * 区域原点取 (x0, z0)，向 +X / +Z 生长。
 * `blocked` 是手排件（起降区/工业区手排大件）的占位矩形；货架会跳过这些区域，
 * 避免 2026-12-06 调整冶炼塔位置后，pack 又把反应堆/烟囱塞进塔身。
 */
function packZone(zone: LunaZone, assets: BaseAssetDecl[], blocked: PlacedAsset['rect'][] = []): PlacedAsset[] {
  const out: PlacedAsset[] = []
  const sorted = [...assets].sort((a, b) => b.footprint[0] * b.footprint[1] - a.footprint[0] * a.footprint[1])
  let cursorX = zone.x0
  let rowZ = zone.z0
  let rowDepth = 0

  const newRow = (gap: number) => {
    rowZ += rowDepth + gap
    cursorX = zone.x0
    rowDepth = 0
  }

  for (const a of sorted) {
    const [w, d] = a.footprint
    const gap = a.gap ?? 6
    for (let guard = 0; guard < 24; guard++) {
      if (cursorX + w > zone.x1 && cursorX > zone.x0) {
        newRow(gap)
        continue
      }
      const rect = { x0: cursorX, x1: cursorX + w, z0: rowZ, z1: rowZ + d }
      const hit = blocked.find((b) => rectOverlap(rect, b))
      if (!hit) {
        out.push({ ...a, position: [rect.x0 + w / 2, rect.z0 + d / 2], rect })
        cursorX += w + gap
        rowDepth = Math.max(rowDepth, d)
        break
      }
      // 与手排件相交：沿 X 让到它右侧；右侧放不下就换行。
      cursorX = hit.x1 + gap
      if (cursorX + w > zone.x1) newRow(gap)
    }
  }
  return out
}

/**
 * C5 · 电影尺度分层（参考图 we2-film-stills 08 / 09）
 * ---------------------------------------------------------------
 * 参考图里的月面基地是「一两件压倒性巨物 + 大片空地 + 一堆低矮陪衬」：
 *   · 08：竖立火箭约占画面 2/3 高（≈80m），远处小火箭 ≈25m，
 *         运输车/宇航员只有 4~6m / 1.7m，其余是 10~15m 的圆顶舱；
 *   · 09：左右气闸舱 ≈12~15m，远处是一整排低矮连体建筑，中间全是空广场。
 *
 * 上一版把 22 件资产普遍做到 20~58m，结果「一堆中等体量并列、没有主导」，
 * 实机像模型展示间，玩家眼高 1.65m 反而读不出巨物压迫感。
 * 这里对**非地标陪衬**统一压到 0.72 倍并加大间距，让
 *   `launch-saturnv` 80m（绝对主体）+ `ind-smelter-a` 48m（第二地标）
 * 与外围 62/54m 天际线天线保留原尺度，其余全部退到陪衬层。
 *
 * 单一真相源仍是 BASE_ASSETS：本函数只在布局求解时派生缩放副本，
 * targetSize / footprint / gap 同步缩放 → 模型大小、碰撞矩形、间距天然一致，
 * e2e 读的 LUNA_LANDMARKS 散件坐标不变。改一个常数即可整体回退。
 */
const FILM_FOIL_SCALE = 0.72

function filmScale(a: BaseAssetDecl): BaseAssetDecl {
  const isLandmark = a.id === 'launch-saturnv' || a.id === 'ind-smelter-a'
  const isSkyline = a.zone === 'perimeter' || a.zone === 'env'
  if (isLandmark || isSkyline) return a
  return {
    ...a,
    targetSize: Math.round(a.targetSize * FILM_FOIL_SCALE * 10) / 10,
    footprint: [
      Math.round(a.footprint[0] * FILM_FOIL_SCALE),
      Math.round(a.footprint[1] * FILM_FOIL_SCALE),
    ],
    gap: (a.gap ?? 6) + 3,
  }
}

/**
 * 生成四区布局。
 * 起降区手排件（有 at）原样保留，其余走货架排布。
 */
export function layoutLunaBase(): PlacedAsset[] {
  const placed: PlacedAsset[] = []
  const assets = BASE_ASSETS.map(filmScale)

  // 1) 手排件（起降区 + 防御区 + 环境）
  for (const a of assets) {
    if (!a.at) continue
    const [w, d] = a.footprint
    placed.push({
      ...a,
      position: a.at,
      rect: { x0: a.at[0] - w / 2, x1: a.at[0] + w / 2, z0: a.at[1] - d / 2, z1: a.at[1] + d / 2 },
    })
  }

  // 2) 货架排布（工业区 / 生活区）；手排件全部作为占用区跳过
  const blocked = placed.map((p) => p.rect)
  for (const zoneId of ['industry', 'habitat'] as const) {
    const decls = assets.filter((a) => a.zone === zoneId && !a.at)
    placed.push(...packZone(zoneOf(zoneId), decls, blocked))
  }

  return placed
}

/* ============ 校验（DEV） ============ */

export interface LayoutWarning {
  kind: 'overlap' | 'out-of-zone' | 'corridor-blocked'
  a: string
  b?: string
  detail: string
}

const rectOverlap = (a: PlacedAsset['rect'], b: PlacedAsset['rect']) =>
  a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0

/** 检查重叠 + 越界 + 是否压住内建区通道。返回空数组即布局合法。 */
export function validateLayout(placed: PlacedAsset[]): LayoutWarning[] {
  const warns: LayoutWarning[] = []
  for (let i = 0; i < placed.length; i++) {
    const A = placed[i]
    // 越界（env 为远景布景，允许越界）
    if (A.zone !== 'env') {
      const z = zoneOf(A.zone)
      if (A.rect.x0 < z.x0 - 1 || A.rect.x1 > z.x1 + 1 || A.rect.z0 < z.z0 - 1 || A.rect.z1 > z.z1 + 1) {
        warns.push({ kind: 'out-of-zone', a: A.id, detail: `超出 ${z.name}（${z.x0}..${z.x1} / ${z.z0}..${z.z1}），实际 x[${A.rect.x0.toFixed(0)},${A.rect.x1.toFixed(0)}] z[${A.rect.z0.toFixed(0)},${A.rect.z1.toFixed(0)}]` })
      }
    }
    // 压住内建区（玩家可建区 x±28, z -28..16）
    if (A.zone !== 'env' && A.rect.x0 < 28 && A.rect.x1 > -28 && A.rect.z0 < 16 && A.rect.z1 > -28) {
      warns.push({ kind: 'corridor-blocked', a: A.id, detail: `压住内建区（玩家可建 56×44m）` })
    }
    // 两两重叠
    for (let j = i + 1; j < placed.length; j++) {
      const B = placed[j]
      if (A.zone === 'env' || B.zone === 'env') continue
      if (rectOverlap(A.rect, B.rect)) {
        warns.push({ kind: 'overlap', a: A.id, b: B.id, detail: `占位矩形相交` })
      }
    }
  }
  return warns
}

/**
 * 散件（火箭 / 载具 / 轿厢）与基地资产的冲突检查。
 * 这些件由独立组件渲染（LunarRocket / Hexapod / MyScifi），不在 BASE_ASSETS 里，
 * 但占地同样要占位 —— 漏检的代价是「火箭长在土星五号里」。
 */
export function validateLandmarks(placed: PlacedAsset[]): LayoutWarning[] {
  const boxes = [
    { id: 'landmark-rocket', at: LUNA_LANDMARKS.rocket, half: 7 },
    { id: 'landmark-hexapod', at: LUNA_LANDMARKS.hexapod, half: 6 },
    { id: 'landmark-rover', at: LUNA_LANDMARKS.rover, half: 5 },
    { id: 'landmark-elevator-pod', at: LUNA_LANDMARKS.elevatorPod, half: 4 },
    // G9/G10 地勤组（2026-11-07 接入，规格 v1 §4.2）：half 取各自足迹半宽量级
    { id: 'g9-mech-walker', at: LUNA_LANDMARKS.g9MechWalker, half: 2.5 },
    { id: 'g9-robot-arm', at: LUNA_LANDMARKS.g9RobotArm, half: 2 },
    { id: 'g10-rescue-craft', at: LUNA_LANDMARKS.g10RescueCraft, half: 5 },
  ]
  const warns: LayoutWarning[] = []
  for (const lm of boxes) {
    // 防御：这里只是开发期校验，任何缺失的地标键都不该把整个场景抛崩
    // （并行会话改 LUNA_LANDMARKS 时 HMR 半更新过一次，实测直接黑屏）
    if (!lm.at || !Number.isFinite(lm.at[0]) || !Number.isFinite(lm.at[1])) continue
    const r = { x0: lm.at[0] - lm.half, x1: lm.at[0] + lm.half, z0: lm.at[1] - lm.half, z1: lm.at[1] + lm.half }
    for (const a of placed) {
      if (a.zone === 'env') continue
      if (rectOverlap(r, a.rect)) {
        warns.push({ kind: 'overlap', a: lm.id, b: a.id, detail: '散件与基地资产占位相交' })
      }
    }
    for (const other of boxes) {
      if (other.id <= lm.id) continue
      if (!other.at) continue
      const r2 = { x0: other.at[0] - other.half, x1: other.at[0] + other.half, z0: other.at[1] - other.half, z1: other.at[1] + other.half }
      if (rectOverlap(r, r2)) warns.push({ kind: 'overlap', a: lm.id, b: other.id, detail: '散件之间占位相交' })
    }
  }
  return warns
}

/* ============ 其它地标坐标（载具/走廊/灯柱，统一出口） ============ */

/**
 * 起降区与生活区的「散件」坐标。
 * 全部落在四区之内，且避开上表大件；e2e 探针从这里读，不再写死数字。
 */
export const LUNA_LANDMARKS = {
  /** 登月火箭（LunarRocket 组件；与 e2e-m2 B4 对应） */
  rocket: [8, 9.5] as [number, number],
  /** 登舰点 */
  rocketBoard: [8, 11.4] as [number, number],
  /** 玩家出生点 */
  spawn: [4.5, 17.8] as [number, number],
  /** 六足货运底盘（起降区西侧，避开火箭轴线） */
  hexapod: [-12, 34] as [number, number],
  /** 重型运输车 */
  rover: [-24, 44] as [number, number],
  /** 太空电梯轿厢（起降区东北角） */
  elevatorPod: [24, 84] as [number, number],
  /** 发动机管道组件（工业区西缘，紧贴内建区） */
  enginePipes: [40, -14] as [number, number],
  /** 地勤工人 / 宇航员（火箭旁，保持原位） */
  crewWorker: [10.2, 13.0] as [number, number],
  crewAstronaut: [6.4, 11] as [number, number],
  /** 生活区连廊：南排（主舱/雷达）↔ 北排（居住舱群） */
  corridors: [
    { from: [-70, -42] as [number, number], to: [-56, -92] as [number, number] },
    { from: [-40, -42] as [number, number], to: [-30, -92] as [number, number] },
    { from: [0, -42] as [number, number], to: [6, -90] as [number, number] },
    { from: [24, -24] as [number, number], to: [42, 8] as [number, number] },
  ],
  /** 基地环灯柱（内建区四角 + 起降区边界） */
  lightPoles: [
    [-34, -32], [34, -32], [-34, 20], [34, 20],
    [-58, 4], [52, 4], [-58, 84], [52, 84], [8, 88],
  ] as [number, number][],
  /** G9/G10 地勤组（2026-11-07 接入，规格 v1 §5.1）：起降区东南空地，落点唯一真相源 */
  g9MechWalker: [14, 32] as [number, number],
  g9RobotArm: [19, 36] as [number, number],
  g10RescueCraft: [23, 24] as [number, number],
  /** 核心警示环半径（覆盖内建区 + 起降通道） */
  glowRingRadius: 48,
} as const

/** DEV：把布局结果挂到 window，供 e2e 探针与人工核对 */
export function publishLayoutDebug(): void {
  if (!import.meta.env.DEV) return
  const placed = layoutLunaBase()
  const warnings = [...validateLayout(placed), ...validateLandmarks(placed)]
  const w = window as unknown as {
    __lunaLayout?: { placed: PlacedAsset[]; warnings: LayoutWarning[]; zones: LunaZone[]; landmarks: typeof LUNA_LANDMARKS }
  }
  w.__lunaLayout = { placed, warnings, zones: LUNA_ZONES, landmarks: LUNA_LANDMARKS }
  if (warnings.length) {
    console.warn(`[luna-layout] ${warnings.length} 条布局告警`, warnings)
  }
}
