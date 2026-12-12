import type { HiresAsset } from './hires-assets'
import { BUILDING_MAP } from '../game/constants'

/**
 * 用户补充高模 · 2026-11-27
 * ----------------------------------------------------------------
 * 七个原始资产（5 个 OBJ+PBR、2 个 GLB）统一经 Three.js GLTFExporter 导出，
 * 再用 gltf-transform 做 Draco 网格压缩 + 2048 WebP 贴图，落在
 * public/models/user-hires/u01..u07.glb，总量约 46MB。
 *
 * 2026-11-27 映射：按外形/功能语义写入 7 个正式月球建筑 ID。
 * 本表是「高模 ↔ 正式建筑」的唯一真相源；MODEL_MAP 的替换另开一步，
 * 避免在接入验收前直接改掉现有建筑外观。
 */
export interface UserHiresAsset extends HiresAsset {
  /** 对应正式建筑 defId（必须存在于 BUILDING_MAP） */
  buildingId: string
  /** 语义映射置信度：high=轮廓/功能都接近，medium=功能接近但比例需缩比 */
  mappingConfidence: 'high' | 'medium'
  /** 映射理由 / 需要向玩家解释的差异 */
  mappingNote: string
}

export const USER_HIRES_ASSETS: UserHiresAsset[] = [
  {
    id: 'u01',
    file: 'u01.glb',
    dir: '/models/user-hires',
    draco: true,
    name: '高模 01 · 环冠塔',
    enName: 'USER HIGH MODEL · 01 / CROWN RING TOWER',
    desc: '用户提供的 149 万面 OBJ 高模：中央筒体、外扩环冠与巨幅设备基座，完整 PBR 四贴图。按外形暂命名「环冠塔」。',
    buildingId: 'luna_fusion',
    mappingConfidence: 'medium',
    mappingNote: '环冠/环向结构对应托卡马克环向场；外扩基座视为电源与冷却区。',
    targetSize: 6.2,
    anchor: 'ground',
    showcaseScale: 1.0,
    initialSpinY: 0.5,
    tagY: 4.2,
    color: '#8fe9ff',
  },
  {
    id: 'u02',
    file: 'u02.glb',
    dir: '/models/user-hires',
    draco: true,
    name: '高模 02 · 斜桁巨构',
    enName: 'USER HIGH MODEL · 02 / INCLINED FRAME',
    desc: '149.7 万面高模：斜向桁架主体从厚重基座上升起，带大面积金属蒙皮与管线细节。按外形暂命名「斜桁巨构」。',
    buildingId: 'luna_massdriver',
    mappingConfidence: 'medium',
    mappingNote: 'u02 实读三门装填厂房，作为 2km 质量加速器轨道的装填/加速段；正式模型是 2km 长轨，本座只取一段。',
    targetSize: 6.0,
    anchor: 'ground',
    showcaseScale: 1.05,
    initialSpinY: 0.45,
    tagY: 4.0,
    color: '#9fd0ff',
  },
  {
    id: 'u03',
    file: 'u03.glb',
    dir: '/models/user-hires',
    draco: true,
    name: '高模 03 · 针塔',
    enName: 'USER HIGH MODEL · 03 / NEEDLE TOWER',
    desc: '149.3 万面高模：细长针状塔身贯穿多层平台，顶端带环状冠体，整体高耸。按外形暂命名「针塔」。',
    buildingId: 'luna_he3_refinery',
    mappingConfidence: 'medium',
    mappingNote: '细长多层塔对应精馏/析出塔；平台视为检修层，正式精炼场需缩比成群。',
    targetSize: 7.0,
    anchor: 'ground',
    showcaseScale: 1.0,
    initialSpinY: 0.55,
    tagY: 4.8,
    color: '#ffd9a0',
  },
  {
    id: 'u04',
    file: 'u04.glb',
    dir: '/models/user-hires',
    draco: true,
    name: '高模 04 · 桅杆塔',
    enName: 'USER HIGH MODEL · 04 / MAST TOWER',
    desc: '149.9 万面高模：宽大多层基座托起中央桅杆，杆身带分段设备环。按外形暂命名「桅杆塔」。',
    buildingId: 'luna_shield',
    mappingConfidence: 'medium',
    mappingNote: '中央桅杆+分段设备环对应磁层发射塔；正式双塔阵列在本座按单塔节点缩比。',
    targetSize: 6.0,
    anchor: 'ground',
    showcaseScale: 1.05,
    initialSpinY: 0.5,
    tagY: 4.2,
    color: '#c9d6e2',
  },
  {
    id: 'u05',
    file: 'u05.glb',
    dir: '/models/user-hires',
    draco: true,
    name: '高模 05 · 板墙厂房',
    enName: 'USER HIGH MODEL · 05 / SLAB PLANT',
    desc: '49.3 万面高模：多片高大板墙并列，基座宽阔，像一组重工业厂房/储罐。按外形暂命名「板墙厂房」。',
    buildingId: 'luna_shipyard',
    mappingConfidence: 'high',
    mappingNote: '多片板墙与宽基座对应船坞总装厂房/龙门吊侧壁，轮廓匹配度最高。',
    targetSize: 6.4,
    anchor: 'ground',
    showcaseScale: 1.0,
    initialSpinY: 0.6,
    tagY: 4.0,
    color: '#ffb066',
  },
  {
    id: 'u06',
    file: 'u06.glb',
    dir: '/models/user-hires',
    draco: true,
    name: '高模 06 · 四塔机组',
    enName: 'USER HIGH MODEL · 06 / QUAD TOWER UNIT',
    desc: '197.7 万面 GLB 高模：四座圆头塔体成组站在同一基座上，塔间有桁架与设备层。按外形暂命名「四塔机组」。',
    buildingId: 'luna_engine',
    mappingConfidence: 'medium',
    mappingNote: '四塔并联对应护航发动机多机并联；正式模型为三蓝柱，第四塔按备用泵组/动力单元解释。',
    targetSize: 6.4,
    anchor: 'ground',
    showcaseScale: 1.0,
    initialSpinY: 0.5,
    tagY: 4.4,
    color: '#dfe9f2',
  },
  {
    id: 'u07',
    file: 'u07.glb',
    dir: '/models/user-hires',
    draco: true,
    name: '高模 07 · 环箍塔',
    enName: 'USER HIGH MODEL · 07 / RING COLLAR TOWER',
    desc: '198.9 万面 GLB 高模：中央塔身被多层环箍/平台包裹，底座宽厚。按外形暂命名「环箍塔」。',
    buildingId: 'luna_superconductor',
    mappingConfidence: 'medium',
    mappingNote: '多层环箍对应超导环线节点/支撑塔；正式模型是环形干线，本座取节点缩比。',
    targetSize: 6.2,
    anchor: 'ground',
    showcaseScale: 1.05,
    initialSpinY: 0.55,
    tagY: 4.2,
    color: '#bfefff',
  },
]

export const USER_HIRES_ASSET_MAP: Record<string, UserHiresAsset> = Object.fromEntries(
  USER_HIRES_ASSETS.map((a) => [a.id, a]),
)

/** 正式建筑 ID → 高模资产（反查表） */
export const USER_HIRES_BUILDING_MAP: Record<string, UserHiresAsset> = Object.fromEntries(
  USER_HIRES_ASSETS.map((a) => [a.buildingId, a]),
)

export function userHiresForBuilding(defId: string): UserHiresAsset | undefined {
  return USER_HIRES_BUILDING_MAP[defId]
}

/**
 * 静态映射守卫：7 座必须一一对应到真实建筑 ID且不能重复。
 * 在模块加载时执行，任何拼写错误会直接暴露为开发/生产页面错误。
 */
{
  const seen = new Set<string>()
  const errors: string[] = []
  for (const asset of USER_HIRES_ASSETS) {
    const def = BUILDING_MAP[asset.buildingId]
    if (!def) errors.push(`${asset.id}: 未知建筑 ID "${asset.buildingId}"`)
    if (def && def.planet !== 'luna') errors.push(`${asset.id}: 不是月球建筑 "${asset.buildingId}"`)
    if (seen.has(asset.buildingId)) errors.push(`${asset.id}: 建筑 ID 重复 "${asset.buildingId}"`)
    seen.add(asset.buildingId)
  }
  if (errors.length > 0) throw new Error(`USER_HIRES building map invalid:\n${errors.join('\n')}`)
}
