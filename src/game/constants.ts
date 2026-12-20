import type { BuildingDef, ResourceKey, TechDef, TechId } from './types'

/** 日志上限：全项目统一口径（原 engine.ts 内部常量上移） */
export const LOG_LIMIT = 40

/** 1 游戏天 = 2 现实秒 */
export const SECONDS_PER_DAY = 2
/** 月昼/月夜各 14 天 */
export const LUNA_HALF = 14
export const EARTH_DAY = 1

/** 仓库软容量（基础值）：资源超过后产出被截断（满仓停产）。
 *  月壤仓储舱等建筑的 capacity 会在此基础上叠加。 */
export const STORE_CAP: Record<Exclude<ResourceKey, 'power' | 'powerEarth' | 'credits' | 'crew'>, number> = {
  he3: 120,
  water: 100,
  alloy: 1500,
  components: 400,
}

/** 地月物流：每台完工电磁质量加速器，每天最多售出的氦-3（吨） */
export const SHIP_HE3_PER_DRIVER_PER_DAY = 3
/** 发射前保留的自用氦-3 库存（优先供给发动机） */
export const SHIP_HE3_RESERVE = 30
/** 每吨氦-3 发射到地球换来的拨款 */
export const SHIP_CREDITS_PER_HE3 = 16
/** 同时返还的合金（地球重制补偿，每吨） */
export const SHIP_ALLOY_PER_HE3 = 0.8
/** 货舱在途时间（游戏天），到达后才结算拨款/合金 */
export const SHIP_TRAVEL_DAYS = 1.5

/** 施工：每个建造阶段消耗的合金系数（占造价 alloy 的比例） */
export const BUILD_ALLOY_PER_STAGE = 0.18
/** 施工：每个建造阶段消耗的组件系数（占造价 components 的比例） */
export const BUILD_COMPONENTS_PER_STAGE = 0.2
/** 月壤打印站存在时，施工合金消耗打折 */
export const PRINTER_DISCOUNT = 0.75

/** 升级成本倍率（基于建筑基础造价） */
export const UPGRADE_CREDITS_MULTIPLIER = 0.5
export const UPGRADE_ALLOY_MULTIPLIER = 0.3
export const UPGRADE_COMPONENTS_MULTIPLIER = 0.4

/** 紧急维修：昂贵但瞬间恢复，逼迫玩家认真布置防御（瞬时维修口径） */
export const EMERGENCY_REPAIR_ALLOY_RATIO = 0.35
export const EMERGENCY_REPAIR_CREDITS_RATIO = 0.5
export const EMERGENCY_REPAIR_ALLOY_MIN = 30
export const EMERGENCY_REPAIR_CREDITS_MIN = 120

/** 计划维修：便宜但占用施工队与队列，按建筑等级递增加工天（1+tier 天） */
export const PLANNED_REPAIR_ALLOY_RATIO = 0.15
export const PLANNED_REPAIR_CREDITS_RATIO = 0.25
export const PLANNED_REPAIR_ALLOY_MIN = 12
export const PLANNED_REPAIR_CREDITS_MIN = 60

/** 防空拦截值上限（不随炮塔数量无限增长） */
export const DEFENSE_CAP = 80
/** 磁层护盾自动拦截一次陨石雨的耗电 */
export const SHIELD_METEOR_POWER_COST = 60
/** 未拦截时被击中的资源损失比例（储罐破裂） */
export const METEOR_RESOURCE_LOSS_RATIO = 0.08

/** 陨石分级：小型必建防御可挡，大型需要电力护盾或冒险 */
export const METEOR_CLASSES = {
  small: { name: '小型', threat: 30, damageCount: 1, weight: 5 },
  medium: { name: '中型', threat: 60, damageCount: 1, weight: 3 },
  large: { name: '大型', threat: 120, damageCount: 2, weight: 1 },
} as const

/** 推力模型：每座已点火的发动机/转向机的满推力目标（%） */
export const THRUST_PER_ENGINE = 1.0
/** 推力向目标爬升速度（%/游戏天）；过热时减半 */
export const THRUST_SPOOL_RATE = 2.0

/**
 * 一次登舰发射的装货成本（阶段 D · D1）
 * ----------------------------------------------------------------
 * 这是整个循环里唯一让"回月面造东西"产生压力的开关：
 * 没有它，玩家可以无限次白嫖发射动画，建造产线就没有存在意义。
 * 数值调高 → 前期卡关；调低 → 循环失去代价。当前值对应"月面开局约 2 分钟产能"。
 */
export const ROCKET_LAUNCH_COST: { components: number; alloy: number } = { components: 20, alloy: 40 }
/**
 * 返航成本（地球 → 月球 / 空间站 → 月球）：比去程贵 40%。
 * 返航同样装货（合金/组件），到月球卸货换拨款与科技点，形成双向物流。
 */
export const RETURN_LAUNCH_COST: { components: number; alloy: number } = { components: 28, alloy: 56 }
/** 返航货舱上限：合金 / 组件分别计 */
export const ROCKET_CARGO_EARTH_CAP = 120
/** 月球卸货：每吨合金 / 每件组件换多少拨款 */
export const LUNA_CARGO_ALLOY_CREDITS = 8
export const LUNA_CARGO_COMPONENTS_CREDITS = 12
/** 每多少“合金+组件”合计换 1 科技点（返航主力产出） */
export const LUNA_CARGO_PER_TECH_POINT = 60

/** 火箭货舱：每次最多自动装载的氦-3（吨） */
export const ROCKET_CARGO_HE3_CAP = 10
/** 空间站每吨氦-3收购价 */
export const STATION_HE3_CREDITS = 15
/** 每多少吨氦-3换 1 点科技点 */
export const STATION_HE3_PER_TECH_POINT = 5

/** 科技树定义（D3）：数值只允许在这里改，UI 与结算逻辑一律读这份表 */
export const TECH_DEFS: Record<TechId, TechDef> = {
  orbital_ring: {
    id: 'orbital_ring',
    name: '赤道轨道环',
    enName: 'ORBITAL RING',
    desc: '解锁地球 L2 巨构「赤道轨道环」。',
    cost: { credits: 500, components: 60 },
    requires: [],
    unlockBuildings: ['earth_orbitalring'],
    ui: { x: 14, y: 22, tier: 0 },
  },
  efficient_launch: {
    id: 'efficient_launch',
    name: '高效推进剂管理',
    enName: 'EFFICIENT LAUNCH',
    desc: '火箭装载损耗降低，后续登舰成本减少 25%。',
    cost: { credits: 700, techPoints: 2 },
    requires: ['orbital_ring'],
    effects: { launchCostMultiplier: 0.75 },
    ui: { x: 50, y: 12, tier: 1 },
  },
  advanced_he3: {
    id: 'advanced_he3',
    name: '深月氦-3精炼',
    enName: 'ADVANCED He-3',
    desc: '解锁月球表面的高级氦-3采集设备。',
    cost: { credits: 400, alloy: 80, techPoints: 3 },
    requires: ['efficient_launch'],
    unlockBuildings: ['luna_he3_refinery'],
    ui: { x: 86, y: 26, tier: 2 },
  },

  // ---- T3：双线延伸（工程线 / 采矿线） ----
  earth_engine_boost: {
    id: 'earth_engine_boost',
    name: '发动机磁约束增压',
    enName: 'ENGINE BOOST',
    desc: '行星发动机推力输出提升 25%，推力上限同步提高。',
    cost: { credits: 900, alloy: 120, techPoints: 4 },
    requires: ['advanced_he3'],
    effects: { thrustMultiplier: 1.25 },
    ui: { x: 28, y: 52, tier: 3 },
  },
  luna_auto_drone: {
    id: 'luna_auto_drone',
    name: '月面自动无人机群',
    enName: 'AUTO DRONE SWARM',
    desc: '无人值守采矿效率提升 25%（氦-3 / 水冰 / 合金）。',
    cost: { credits: 800, components: 80, techPoints: 4 },
    requires: ['advanced_he3'],
    effects: { mineMultiplier: 1.25 },
    ui: { x: 62, y: 52, tier: 3 },
  },

  // ---- T4：终局前置（G2：成本翻倍 + 物流航次硬门槛，拉长长线） ----
  ark_prototype: {
    id: 'ark_prototype',
    name: '领航员号原型舱',
    enName: 'ARK PROTOTYPE',
    desc: '解锁领航员号方舟的早期建造许可。需累计 5 航次地月物流。',
    cost: { credits: 3200, alloy: 440, components: 240, techPoints: 12 },
    requires: ['earth_engine_boost'],
    requiresTravelCount: 5,
    unlockBuildings: ['earth_ark'],
    ui: { x: 16, y: 82, tier: 4 },
  },
  stellar_navigation: {
    id: 'stellar_navigation',
    name: '恒星际导航',
    enName: 'STELLAR NAVIGATION',
    desc: '为最终启航提供前置条件；解锁比邻星殖民地建筑。需累计 10 航次地月物流。',
    // G2：credits/alloy/techPoints 全部翻倍；补齐 components 轴（160），
    // 终局科技对齐「科技点/拨款/组件」三轴的成本压力。
    cost: { credits: 4400, alloy: 520, components: 160, techPoints: 16 },
    requires: ['luna_auto_drone'],
    requiresTravelCount: 10,
    effects: { departureRequired: true },
    unlockBuildings: ['earth_proxima_base', 'earth_proxima_array'],
    ui: { x: 72, y: 82, tier: 4 },
  },
}

/** 灾变事件：开局保护期、两次事件间隔（游戏天） */
export const EVENT_FIRST_DAY = 5
export const EVENT_GAP_MIN = 8
export const EVENT_GAP_MAX = 14

/** 应急补给：某章卡住且资源见底时发放。同章两次补给至少间隔一个昼夜周期（28 游戏天）——
 *  「每章一次」在链路反复受损时会耗尽，玩家拨款见底又修不起营收设施就永久锁档（2026-12-20 模拟台实测）。 */
export const EMERGENCY_CREDITS = 300
export const EMERGENCY_ALLOY = 150
export const EMERGENCY_CREDITS_BELOW = 100
export const EMERGENCY_ALLOY_BELOW = 60
export const EMERGENCY_COOLDOWN_DAYS = 28
/** 应急补给余量：补到「够付最便宜的前进路径」之后再多的零头 */
export const EMERGENCY_HEADROOM = 50
/** 应急补给·组件：没有任何组件产线、且已有施工任务因缺组件停摆时发放（够质量加速器 32 / 船坞 18 开工）。
 *  开局 60 组件是死锁敏感资源（T3-09 R5）：被火箭发射或科技买空后，首条产线自己也要组件。 */
export const EMERGENCY_COMPONENTS = 40

export const RESOURCE_META: Record<
  ResourceKey,
  { name: string; short: string; color: string; unit: string }
> = {
  power: { name: '电力', short: 'MW', color: '#d7f566', unit: 'MW' },
  powerEarth: { name: '地球电力', short: 'MW', color: '#d7f566', unit: 'MW' },
  he3: { name: '氦-3', short: 'He3', color: '#35e0ff', unit: 't' },
  water: { name: '水冰', short: 'H₂O', color: '#7cc8ff', unit: 't' },
  alloy: { name: '合金', short: 'AL', color: '#ffb066', unit: 't' },
  components: { name: '组件', short: 'CMP', color: '#c79bff', unit: '件' },
  crew: { name: '工位', short: 'CREW', color: '#eafcff', unit: '人' },
  credits: { name: '拨款', short: '₵', color: '#ffd9a0', unit: '₵' },
}

export const CHAPTERS: { id: number; name: string; en: string }[] = [
  { id: 1, name: '月面第一束光', en: 'FIRST LIGHT ON LUNA' },
  { id: 2, name: '地月航线', en: 'EARTH-LUNA RUN' },
  { id: 3, name: '第一座发动机', en: 'FIRST ENGINE IGNITION' },
  { id: 4, name: '太空电梯', en: 'SPACE ELEVATOR' },
  { id: 5, name: '地球停转', en: 'EARTH STOPS TURNING' },
  { id: 6, name: '万机点火', en: '12,000 ENGINES' },
  { id: 7, name: '启航', en: 'DEPARTURE' },
  // ===== 比邻星系长线（CH.7 启航后，starSystem='proxima'） =====
  { id: 8, name: '比邻星立足', en: 'PROXIMA FOOTHOLD' },
  { id: 9, name: '红矮星之光', en: 'LIGHT OF THE RED DWARF' },
  { id: 10, name: '新家园', en: 'NEW HOME' },
]

export const BUILDINGS: BuildingDef[] = [
  // ---------------- 月球 L0 ----------------
  {
    id: 'luna_solar', name: '太阳能毯阵列', enName: 'SOLAR BLANKET', planet: 'luna', tier: 0,
    category: 'power', size: [3, 3], cost: { credits: 50 }, power: -12, crewUse: 0,
    desc: '卷轴展开的超薄光伏毯，每块 12MW，仅月昼发电。', unlockChapter: 1,
  },
  {
    id: 'luna_battery', name: '蓄电池组', enName: 'BATTERY BANK', planet: 'luna', tier: 0,
    category: 'power', size: [2, 2], cost: { credits: 80 }, power: 0, crewUse: 0,
    capacity: { power: 100 }, desc: '半埋月壤的储能块，每块存 100 电力，月夜放电。', unlockChapter: 1,
  },
  {
    id: 'luna_habitat', name: '居住舱', enName: 'HABITAT MODULE', planet: 'luna', tier: 0,
    category: 'habitat', size: [3, 2], cost: { credits: 120 }, power: 2, crewUse: 0,
    produce: { crew: 6 }, desc: '圆筒舱段，提供 6 个工位。', unlockChapter: 1,
  },
  {
    id: 'luna_drill', name: '极地水冰钻机', enName: 'ICE DRILL', planet: 'luna', tier: 0,
    category: 'mining', size: [2, 2], cost: { credits: 200 }, power: 5, crewUse: 1,
    produce: { water: 1.5 }, desc: '只能在极区建造，开采水冰。', unlockChapter: 1, placement: 'polar',
  },
  {
    id: 'luna_printer', name: '月壤打印站', enName: 'REGOLITH PRINTER', planet: 'luna', tier: 0,
    category: 'industry', size: [3, 3], cost: { credits: 140 }, power: 4, crewUse: 1,
    produce: { alloy: 0.6 }, desc: '月壤就地打印建材，施工合金消耗打 75 折。', unlockChapter: 1,
  },
  {
    id: 'luna_storage', name: '月壤仓储舱', enName: 'STORAGE DEPOT', planet: 'luna', tier: 0,
    category: 'industry', size: [3, 3], cost: { credits: 180, alloy: 40 }, power: 1, crewUse: 0,
    phases: 2, capacity: { he3: 80, alloy: 700, water: 60, components: 200 },
    desc: '加压仓储舱群，大幅提升各资源库存上限。', unlockChapter: 1,
  },
  {
    id: 'luna_dampener', name: '减震基座', enName: 'DAMPENER BASE', planet: 'luna', tier: 0,
    category: 'industry', size: [3, 3], cost: { credits: 140, alloy: 30 }, power: 3, crewUse: 0,
    desc: '主动悬挂基座，减轻月震对采矿设备的影响。', unlockChapter: 1,
  },
  // ---------------- 月球 L1 ----------------
  {
    id: 'luna_excavator', name: '氦-3 斗轮采矿场', enName: 'He-3 EXCAVATOR', planet: 'luna', tier: 1,
    category: 'mining', size: [5, 5], cost: { credits: 200, alloy: 60 }, power: 10, crewUse: 2,
    produce: { he3: 2 }, phases: 3, desc: '巨型斗轮连续开采月壤中的氦-3。', unlockChapter: 1,
  },
  {
    id: 'luna_he3_refinery', name: '深月氦-3精炼场', enName: 'He-3 REFINERY', planet: 'luna', tier: 1,
    category: 'mining', size: [6, 4], cost: { credits: 650, alloy: 180, components: 45 },
    power: 18, crewUse: 4, phases: 4, produce: { he3: 4.5 },
    desc: '深层月壤高温析出舱，连续输出高纯度氦-3。', unlockChapter: 2, requiresTech: 'advanced_he3',
  },
  {
    id: 'luna_turret', name: '近防炮塔', enName: 'CIWS TURRET', planet: 'luna', tier: 0,
    category: 'industry', size: [2, 2], cost: { credits: 300, alloy: 80 }, power: 8, crewUse: 2,
    phases: 2, intercept: 20,
    desc: '自动追踪陨石群，提供 20 点拦截火力；4 座达到 80 上限。', unlockChapter: 2,
  },
  {
    id: 'luna_drone', name: '拦截无人机库', enName: 'INTERCEPTOR BAY', planet: 'luna', tier: 1,
    category: 'industry', size: [3, 3], cost: { credits: 550, alloy: 140, components: 25 },
    power: 12, crewUse: 3, phases: 3, intercept: 10,
    desc: '无人机蜂群补充近防盲区，提供 10 点拦截火力。', unlockChapter: 3,
  },
  {
    id: 'luna_shield', name: '磁层护盾阵列', enName: 'MAGNETOSHIELD', planet: 'luna', tier: 1,
    category: 'power', size: [4, 4], cost: { credits: 350, alloy: 80, components: 10 },
    power: 10, crewUse: 1, phases: 2,
    desc: '人工磁层护盾：太阳风暴损失压到 30%，并拦截陨石群。', unlockChapter: 2,
  },
  {
    id: 'luna_fusion', name: '托卡马克聚变电站', enName: 'FUSION TOKAMAK', planet: 'luna', tier: 1,
    category: 'power', size: [3, 3], cost: { credits: 700, alloy: 100, components: 15 }, power: -140,
    crewUse: 1, consume: { water: 0.3 }, phases: 3,
    desc: '全天供电 140MW，需水冷却；月夜的底气。', unlockChapter: 2,
  },
  {
    // §181 M2 电网可投资：变电站/中继扩大输电半径（把"只罚"变"要不要花这笔钱"）
    id: 'luna_substation', name: '变电站·中继', enName: 'SUBSTATION RELAY', planet: 'luna', tier: 0,
    category: 'power', size: [1, 1], cost: { credits: 150, alloy: 30 }, power: 0,
    crewUse: 0, desc: '不发电，但把输电半径向外延伸 6 格；远距工业的解法。', unlockChapter: 1,
  },
  {
    // §190 M2 物流可投资：货运中继站延伸弹射吞吐半径（远址加速器的解法）
    id: 'luna_relay', name: '货运中继站', enName: 'CARGO RELAY', planet: 'luna', tier: 0,
    category: 'power', size: [1, 1], cost: { credits: 120, alloy: 20 }, power: 0,
    crewUse: 0, desc: '不发电，但把质量加速器的满吞吐半径向外延伸 8 格；远址弹射的解法。', unlockChapter: 2,
  },
  {
    id: 'luna_massdriver', name: '电磁质量加速器', enName: 'MASS DRIVER', planet: 'luna', tier: 1,
    category: 'megastructure', size: [10, 2], cost: { credits: 600, alloy: 200, components: 40 },
    power: 14, crewUse: 2, phases: 4,
    desc: '2km 蓝色电磁轨道，把氦-3 货舱弹射向地球。', unlockChapter: 2,
  },
  {
    id: 'luna_shipyard', name: '月面船坞', enName: 'LUNAR SHIPYARD', planet: 'luna', tier: 1,
    category: 'industry', size: [5, 3], cost: { credits: 420, alloy: 160, components: 30 },
    power: 8, crewUse: 3, phases: 3, produce: { components: 0.4 },
    desc: '龙门吊总装运输船与组件。', unlockChapter: 2,
  },
  // ---------------- 月球 L2 ----------------
  {
    id: 'luna_dome', name: '永昼穹顶城市', enName: 'DOME CITY', planet: 'luna', tier: 2,
    category: 'habitat', size: [7, 7], cost: { credits: 900, alloy: 380, components: 80 },
    power: 12, crewUse: 0, phases: 4, produce: { crew: 50 },
    desc: '六边形玻璃穹顶，月夜暖光与极光齐现。', unlockChapter: 4,
  },
  {
    id: 'luna_superconductor', name: '环月超导环线', enName: 'RING LOOP', planet: 'luna', tier: 2,
    category: 'megastructure', size: [12, 2], cost: { credits: 1500, alloy: 600, components: 160 },
    power: 10, crewUse: 2, phases: 6,
    desc: '环球超导能源干线，全月电力损耗归零。', unlockChapter: 5,
  },
  {
    id: 'luna_engine', name: '月球护航发动机', enName: 'ESCORT ENGINE', planet: 'luna', tier: 2,
    category: 'megastructure', size: [5, 5], cost: { credits: 2000, alloy: 800, components: 200 },
    power: 30, crewUse: 4, phases: 5, consume: { he3: 0.5 },
    desc: '月面三台蓝柱，启航时为月球护航。', unlockChapter: 6,
  },
  // ---------------- 地球 L0/L1 ----------------
  {
    id: 'earth_underground', name: '地下城集结区', enName: 'UNDERCITY GATE', planet: 'earth', tier: 0,
    category: 'habitat', size: [2, 2], cost: { credits: 100 }, power: 4, crewUse: 0,
    produce: { crew: 16 }, desc: '六角形地表入口，吞吐人口与物资。', unlockChapter: 3, placement: 'land',
  },
  {
    id: 'earth_reactor', name: '聚变发电机组', enName: 'FUSION REACTOR', planet: 'earth', tier: 1,
    category: 'power', size: [2, 2], cost: { credits: 400, alloy: 120, components: 10 },
    power: -220, crewUse: 2, phases: 2,
    desc: '地球电网的基荷电源，全天 220MW；发动机群扩张的前提。', unlockChapter: 3, placement: 'land',
  },
  {
    id: 'earth_smelter', name: '合金冶炼带', enName: 'ALLOY WORKS', planet: 'earth', tier: 0,
    category: 'industry', size: [3, 1], cost: { credits: 150 }, power: 8, crewUse: 2,
    produce: { alloy: 5 }, desc: '重工业厂房，把矿物冶炼为合金。', unlockChapter: 3, placement: 'land',
  },
  {
    id: 'earth_factory', name: '组件工厂', enName: 'COMPONENT PLANT', planet: 'earth', tier: 1,
    category: 'industry', size: [2, 2], cost: { credits: 300, alloy: 80 }, power: 10, crewUse: 3,
    consume: { alloy: 2 }, produce: { components: 1 }, phases: 2,
    desc: '精密组件产线，巨构建造必需。', unlockChapter: 3, placement: 'land',
  },
  {
    id: 'earth_cooling', name: '散热塔阵列', enName: 'COOLING TOWERS', planet: 'earth', tier: 1,
    category: 'power', size: [2, 1], cost: { credits: 220, alloy: 60 }, power: 2, crewUse: 1,
    phases: 2, desc: '双曲线冷却塔群，2 座可承载 4 台发动机不过热。', unlockChapter: 3, placement: 'land',
  },
  // ---------------- 地球 L1 巨构：发动机 ----------------
  {
    id: 'earth_engine', name: '行星发动机', enName: 'PLANETARY ENGINE', planet: 'earth', tier: 1,
    category: 'megastructure', size: [2, 2], cost: { credits: 1200, alloy: 650, components: 40 },
    power: 20, crewUse: 6, phases: 4, consume: { he3: 0.15 },
    desc: '11km 重聚变巨塔，点火后蓝白等离子光柱冲天，提供 +1% 满推力。',
    unlockChapter: 3, placement: 'land',
  },
  {
    id: 'earth_steering', name: '赤道转向发动机', enName: 'STEERING ARRAY', planet: 'earth', tier: 1,
    category: 'megastructure', size: [2, 1], cost: { credits: 1500, alloy: 700, components: 50 },
    power: 16, crewUse: 6, phases: 4, consume: { he3: 0.18 },
    desc: '仅赤道可建，切向喷流；成链后驱动地球停转。+1% 满推力。',
    unlockChapter: 5, placement: 'equator',
  },
  // ---------------- 地球 L2 太空奇观 ----------------
  {
    id: 'earth_elevator', name: '太空电梯基站', enName: 'ELEVATOR ANCHOR', planet: 'earth', tier: 2,
    category: 'megastructure', size: [3, 3], cost: { credits: 2200, alloy: 900, components: 180 },
    power: 15, crewUse: 8, phases: 5,
    desc: '赤道金字塔基站，六根缆绳直插 35,000km，终端天枢环站。',
    unlockChapter: 4, placement: 'equator',
  },
  {
    id: 'earth_orbitalring', name: '赤道轨道环', enName: 'ORBITAL RING', planet: 'earth', tier: 2,
    category: 'megastructure', size: [6, 1], cost: { credits: 4000, alloy: 1800, components: 500 },
    power: 25, crewUse: 10, phases: 8,
    desc: '环绕地球的发光细环，节点挂船坞与温室。', unlockChapter: 5, placement: 'equator',
    requiresTech: 'orbital_ring',
  },
  {
    id: 'earth_ark', name: '领航员号方舟', enName: 'NAVIGATOR ARK', planet: 'earth', tier: 2, requiresTech: 'ark_prototype',
    category: 'megastructure', size: [4, 2], cost: { credits: 4200, alloy: 1800, components: 500 },
    power: 40, crewUse: 20, phases: 8,
    desc: '十万吨级方舟空间站，分段总装；停转前必须开工，启航的最终门票。', unlockChapter: 4,
  },
  {
    id: 'earth_proxima_base', name: '比邻星基地', enName: 'PROXIMA BASE', planet: 'earth', tier: 2,
    category: 'industry', size: [3, 3], cost: { credits: 2500, alloy: 300, components: 150 },
    power: -20, crewUse: 8, produce: { water: 3, crew: 2 }, phases: 4,
    desc: '比邻星轨道殖民地的地面母港，提供水冰与工位。', unlockChapter: 7, requiresTech: 'stellar_navigation',
  },
  {
    id: 'earth_proxima_array', name: '聚变收集阵列', enName: 'FUSION ARRAY', planet: 'earth', tier: 2,
    category: 'power', size: [2, 2], cost: { credits: 1800, alloy: 220 },
    power: -30, crewUse: 4, phases: 3,
    desc: '利用比邻星耀发能量的大型聚变收集阵列。', unlockChapter: 7, requiresTech: 'stellar_navigation',
  },
  {
    id: 'proxima_gateway', name: '比邻星之门', enName: 'PROXIMA GATEWAY', planet: 'earth', tier: 2,
    category: 'megastructure', size: [4, 2], cost: { credits: 8000, alloy: 1000, components: 600 },
    power: -60, crewUse: 12, produce: { crew: 10 }, phases: 6,
    desc: '比邻星系的轨道门户巨构——新文明面向深空的大门。', unlockChapter: 10,
  },
  {
    id: 'proxima_pantheon', name: '万家灯火塔', enName: 'LUMEN PANTHEON', planet: 'earth', tier: 2,
    category: 'megastructure', size: [3, 3], cost: { credits: 6000, alloy: 800, components: 400 },
    power: -30, crewUse: 0, produce: { crew: 20 }, phases: 5,
    desc: '为十二亿迁徙者点亮的纪念灯塔——每一层都是一个新家园的坐标。', unlockChapter: 10,
  },
]

export const BUILDING_MAP: Record<string, BuildingDef> = Object.fromEntries(
  BUILDINGS.map((b) => [b.id, b]),
)

export const TIER_LABEL = ['L0 设施', 'L1 巨构', 'L2 奇观']
export const CATEGORY_LABEL: Record<string, string> = {
  power: '能源',
  mining: '采矿',
  habitat: '居住',
  industry: '工业',
  megastructure: '巨构',
}

/** placement 约束阈值（与 terrainMath/earthMath 网格语义对齐；纯坐标判定，不依赖 three）
 *  地球所有地表设施一律限可建纬度带（±60°，HALF_LAT=16），极区不建地表设施；
 *  其余 polar/equator/land 为建筑自带 placement 字段的细化约束。 */
/** 月球极区水冰带：|gy| >= 此值可建极地设施（对应月面南北冰盖外圈） */
export const LUNA_POLAR_MIN_GY = 26
/** 地球赤道带：|gy| <= 此值算赤道（转向发动机 / 太空电梯限定） */
export const EARTH_EQUATOR_MAX_GY = 1
/** 地球可建纬度带（约 ±60°）：地球地表设施不得超出此带 */
export const EARTH_LAT_MAX_GY = 16

/** 地球电网基荷缓冲容量 MW（N-02：地月电池解耦后地球侧自带缓冲，不透支月球蓄电池） */
export const EARTH_GRID_BUFFER = 60

/** 初始先遣队配置（新档） */
export const INITIAL_RESOURCES: Record<ResourceKey, number> = {
  power: 0,
  powerEarth: 0,
  he3: 0,
  water: 0,
  alloy: 260,
  // T3-09 R5 断崖修复：开局 components=0 会与「首座组件产线 luna_shipyard 自身要 30 组件」形成
  // 鸡生蛋死锁（见 docs/T3-09-收支测算报告.md §2）。给 60：建船坞 30 + 首发射 20 + 余量 10，
  // 打破死锁但不送免费产能（产线仍需自建、产能仍受 0.4~1/日 瓶颈约束）。仅数值改动，不动规则。
  components: 60,
  crew: 0,
  credits: 800,
}
/** 先遣队已完工设施（defId + 网格坐标） */
export const INITIAL_FACILITIES: { defId: string; gx: number; gy: number }[] = [
  { defId: 'luna_solar', gx: -6, gy: -4 },
  { defId: 'luna_solar', gx: -3, gy: -4 },
  { defId: 'luna_habitat', gx: -5, gy: -1 },
  { defId: 'luna_excavator', gx: 0, gy: 0 },
]

/* ── T2-13（并行）· 比邻星耀斑事件常量（events.ts PROXIMA_EVENTS 消费） ──
 * 比邻星红矮星耀斑：M 矮星剧烈活动，高能辐射突发扫过行星。
 * 数值为初值，接入 engine tick 后按事件频率手感校准（数值改动只允许改这里）。 */
/** 预警时长（游戏小时）：耀斑爆发前的观测预警窗口 */
export const PROXIMA_FLARE_WARN_HOURS = 6
/** 持续时长（游戏小时）：高能辐射扫过行星的持续时间 */
export const PROXIMA_FLARE_DURATION_HOURS = 24
/** 无护盾时太阳能/聚变输出倍率（耀斑期间大幅掉电） */
export const PROXIMA_FLARE_SOLAR_MULT = 0.25
/** 有磁层护盾阵列时的输出倍率（压制损失到 70%） */
export const PROXIMA_FLARE_SOLAR_MULT_SHIELD = 0.7

/* ── T3-10 · 比邻星长线事件数值（engine.ts / events.ts 消费） ──
 * 柔性损失口径：灾害只冲蚀库存 / 损坏设施 / 临时折损出勤，
 * 平息或维修后即恢复，永不锁档（用户裁决：可持续经营）。 */
/** 恒星风冲蚀：抵达瞬间一次性冲蚀库存氦-3 / 水冰的比例 */
export const PROXIMA_WIND_ERODE_PCT = 0.15
/** C3 二轮：恒星风活跃期间每天持续冲蚀库存氦-3 / 水冰的比例（软性衰减，不再一次断崖） */
export const PROXIMA_WIND_DAILY_ERODE_PCT = 0.006
/** 恒星风期间采矿产出倍率（冲蚀叠加减产，矿机类设施消费） */
export const PROXIMA_WIND_MINING_MULT = 0.6
/** 深空孤独症期间殖民地面（earth）工位出勤倍率基线（平息自动恢复） */
export const PROXIMA_PSYCH_CREW_MULT = 0.9
/** C3 二轮正反馈：每座完工比邻星奇观（万家灯火塔/比邻星之门）对出勤折损的安抚量 */
export const PROXIMA_PSYCH_WONDER_RELIEF = 0.035
/** §153 红牌9：地下储罐（earth_underground）对恒星风每日冲蚀的减免系数（有储罐冲蚀×0.5） */
export const PROXIMA_WIND_STORAGE_ERODE_MULT = 0.5
/** §153 红牌9：地磁暴无护盾基线输出倍率（地球无磁层护盾建筑，不再误用月盾） */
export const EARTH_STORM_SOLAR_MULT = 0.3
/** §153 红牌9：每座完工聚变发电机组（earth_reactor）对地磁暴的备用 relief（封顶 0.7） */
export const EARTH_STORM_REACTOR_RELIEF = 0.2
export const EARTH_STORM_REACTOR_RELIEF_CAP = 0.7
/** §153 红牌1：万机换算——每座核心机组代表的同步控制器阵列台数（6 核心机组×2000=12,000） */
export const ENGINES_ARRAY_PER_CORE = 2000
export const ENGINES_ARRAY_TOTAL = 12000

/* ── C3 · 事件平衡二轮：比邻星事件权重手感（events.ts availableEvents 消费） ──
 * 耀发是比邻星的主灾害（基线权重 4），随章节深入红矮星活动带逐章升级（CH.9 ×1.5 / CH.10 ×2）；
 * 恒星风（3）与孤独症（2）为长线背景压力。耀发封顶 60% 占比防手感失衡。 */
/** 耀斑基准权重（CH.8） */
export const PROXIMA_FLARE_WEIGHT = 4
/** 每推进一章的耀发权重升级系数 */
export const PROXIMA_FLARE_ESCALATION = 0.5
/** 耀发在比邻星事件池中的占比上限（防后章把其他事件挤没了） */
export const PROXIMA_FLARE_WEIGHT_CAP = 8
/** 恒星风事件权重（固定） */
export const PROXIMA_WIND_WEIGHT = 3
/** 深空孤独症事件权重（固定） */
export const PROXIMA_PSYCH_WEIGHT = 2
