
/**
 * 装备库 · 独立展示资产
 * ----------------------------------------------------------------
 * 参照《流浪地球》电影兵器谱与载具（无人机 / 枪械 / 外骨骼 / 炮塔 / 导弹巢 /
 * 轨道枪 / 运载车），由电影还原工坊 Blender 管线产出。灯效遵循实用主义：
 * 只做照明（白光）与警示（红/黄闪烁灯），无装饰发光。
 * 不进 BUILDING_MAP、不参与建造，只进展示间「装备库」分组，按 weapon:<id> 寻址。
 */
export interface WeaponAsset {
  /** 条目 id（weapon:<id> 前缀寻址） */
  id: string
  name: string
  enName: string
  desc: string
  /** GLB 路径（/models/xxx.glb） */
  glb: string
  /** HUD/标签主色 */
  color: string
  /** 展示转盘初始角 */
  initialSpinY?: number
}

export const WEAPON_ASSETS: WeaponAsset[] = [
  {
    id: 'drone',
    name: '武装无人机',
    enName: 'UCAV DRONE',
    desc: 'UEG 军方四旋翼涵道无人机：下颌机炮 + 腹部传感器球，蜂群作战主力。',
    glb: '/models/SM_Drone.glb',
    color: '#ffd9a0',
    initialSpinY: Math.PI / 5,
  },
  {
    id: 'gatling',
    name: '加特林机枪',
    enName: 'GATLING GUN',
    desc: 'CN171-11 救援分队制式重火力：六管转管束 + 警示弹鼓，外骨骼协同操作。',
    glb: '/models/SM_GatlingGun.glb',
    color: '#ffd9a0',
    initialSpinY: Math.PI / 6,
  },
  {
    id: 'exoskeleton',
    name: '外骨骼装甲',
    enName: 'EXOSKELETON RIG',
    desc: 'UEG 单兵动力外骨骼：液压助力臂 + 背负能源舱，扛得起重武器与巨构构件。',
    glb: '/models/SM_Exoskeleton.glb',
    color: '#ffd9a0',
    initialSpinY: -Math.PI / 8,
  },
  {
    id: 'turret',
    name: '防空炮塔',
    enName: 'AA TURRET',
    desc: '基地防空火力单元：双联高炮 + 雷达桅杆 + 白光探照灯，全天候警戒。',
    glb: '/models/SM_Turret.glb',
    color: '#ffd9a0',
    initialSpinY: Math.PI / 5,
  },
  {
    id: 'missilepod',
    name: '箱式导弹发射器',
    enName: 'MISSILE POD',
    desc: '四联装导弹巢 + 三脚架快速部署，巨构工地的随行火力支援单元。',
    glb: '/models/SM_MissilePod.glb',
    color: '#ffd9a0',
    initialSpinY: Math.PI / 4,
  },
  {
    id: 'railgun',
    name: '电磁轨道步枪',
    enName: 'RAILGUN RIFLE',
    desc: '双轨电磁加速器 + 金色线圈：单兵高初速武器，能量槽常亮琥珀警示。',
    glb: '/models/SM_RailGun.glb',
    color: '#ffd9a0',
    initialSpinY: Math.PI / 6,
  },
  {
    id: 'carrier',
    name: '重型运载车',
    enName: 'HEAVY CARRIER',
    desc: 'CN171 级六轮运载车：运兵运输两用，巨构工地旁的蚂蚁雄兵。',
    glb: '/models/SM_Carrier.glb',
    color: '#ffd9a0',
    initialSpinY: Math.PI / 7,
  },
]

export const WEAPON_ASSET_MAP: Record<string, WeaponAsset> = Object.fromEntries(
  WEAPON_ASSETS.map((a) => [a.id, a]),
)

