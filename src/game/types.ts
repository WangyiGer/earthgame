// 游戏核心类型定义（纯逻辑层，不依赖任何 DOM / three.js）

export interface OfflineReport {
  awaySeconds: number
  simulatedSeconds: number
  efficiency: number
  capApplied: boolean
  gains: Partial<Record<ResourceKey, number>>
  completed: number
  at: number
}

export type PlanetId = 'luna' | 'earth'
export type ResourceKey =
  | 'power' // 电力 MW（月球蓄电池组；N-02 地月电池解耦后为月球专用库）
  | 'powerEarth' // 地球电网缓冲 MW（N-02：地球侧独立库，与月球电池互不透支）
  | 'he3' // 氦-3
  | 'water' // 水冰
  | 'alloy' // 合金
  | 'components' // 设备/组件
  | 'crew' // 工位/人口
  | 'credits' // UEG 拨款

export type BuildingCategory = 'power' | 'mining' | 'habitat' | 'industry' | 'megastructure'
export type Tier = 0 | 1 | 2

export interface Cost {
  credits?: number
  alloy?: number
  components?: number
}

/** 静态建筑定义 */
export interface BuildingDef {
  id: string
  name: string
  enName: string
  planet: PlanetId
  tier: Tier
  category: BuildingCategory
  size: [number, number] // 占地 [宽, 深]（网格单位）
  cost: Cost
  /** 运行耗电（正数耗电，负数发电） */
  power: number
  /** 占用工位（正数） */
  crewUse: number
  /** 每秒产出（已按等级 1 计） */
  produce?: Partial<Record<ResourceKey, number>>
  /** 每秒消耗 */
  consume?: Partial<Record<ResourceKey, number>>
  /** 储能/仓储容量（power 为储能，其余为增加库存上限） */
  capacity?: Partial<Record<ResourceKey, number>>
  /** L1/L2 巨构的建造阶段数 */
  phases?: number
  desc: string
  unlockChapter: number // 解锁所需章节
  /** 防空拦截值；0/未设置表示不参与防御 */
  intercept?: number
  /** 科技树解锁条件：必须先在空间站科技树中解锁（D3.4） */
  requiresTech?: TechId
  /** 特殊标签：极区限定 / 赤道限定 / 陆地限定 */
  placement?: 'polar' | 'equator' | 'land'
}

/** 地图上的建筑实例 */
export interface Facility {
  uid: string
  defId: string
  planet: PlanetId
  gx: number
  gy: number
  level: 1 | 2 | 3
  phase: number // 当前建造阶段（= phases 时完工）
  active: boolean
  /** 被陨石雨等事件损坏：不产出、不耗电，需维修 */
  damaged?: boolean
}

export interface LogEntry {
  t: number // 游戏天
  text: string
  level: 'info' | 'warn' | 'event'
}

export type Speed = 0 | 1 | 2 | 4

/** 游戏模式：远征（有目标有结局）/ 沙盒（全解锁、无事件） */
export type GameMode = 'campaign' | 'sandbox'

/** 后效画质档：high 全效 / medium 折中（无氛围 pass + GodRays 24）/ low 流畅（无 GodRays + Bloom 减半）/ auto 按帧率滑窗自动升降 */
export type FxQuality = 'high' | 'medium' | 'low' | 'auto'

/** 过场演出种类 */
export type CinematicKind = 'chapter' | 'ignition' | 'stop' | 'global' | 'departure' | 'arrival' | 'heroEarth' | 'badEnd'

/** 引擎在 tick 中产生的过场触发（纯数据，由 store 转成 UI 状态） */
export interface CinematicTrigger {
  kind: CinematicKind
  chapter?: number
}

/** 里程碑（永不复位，随存档持久化） */
export interface Milestones {
  /** 首座行星发动机点火 */
  firstIgnition: boolean
  /** 地球停转 */
  stoppedRotation: boolean
  /** 万机点火 */
  globalIgnition: boolean
  /** 启航结局 */
  departed: boolean
  /** CH.10「新家园」完成：进入新家园纪元（持续经营，不锁档，T3-10） */
  arrived: boolean
  /** T2-23 结局后繁荣度里程碑：工位 ≥100 / 完工设施 ≥60 / 信用点 ≥50000 */
  prosperityCrew: boolean
  prosperityBuilt: boolean
  prosperityWealth: boolean
  /** CH.7 检查点已达成但未研发「恒星际导航」：阻塞启航，供 ObjectivePanel 提示 */
  stellarNavBlocked: boolean
  /** §174 CH.5 停转窗口两难选择（永久后果）：save-city 保地下城 / save-engines 保发动机阵列 */
  choice?: 'save-city' | 'save-engines' | null
  /** 已提示过“缺少恒星际导航”，防止每 tick 刷屏 */
  departureWarned?: boolean
  /** §179 M1-D 停转窗口方舟完成度不足→坏结局（一次性，可读档） */
  badEnding?: boolean
}

/** 任务进度：已完成检查点 id、已发应急补给的章节 */
export interface Missions {
  done: string[]
  emergencyGranted: number[]
  /** 上次应急补给的游戏天：同章冷却判定（旧档缺省 = 沿用「本章已发过就不再发」） */
  emergencyDay?: number
}

/** 地月物流在途货舱（月球质量加速器 → 地球） */
export interface Shipment {
  id: string
  amount: number
  departDay: number
  arriveDay: number
}

export type EventCategory = 'meteor' | 'solar' | 'quake' | 'other' | 'flare' | 'wind' | 'psych'
export type MeteorClassId = 'small' | 'medium' | 'large'

/** 预警时锁定的危机参数：陨石等级与目标设施 */
export interface EventWarningMeta {
  meteorClass?: MeteorClassId
  targetUid?: string
}

/** 已激活的灾变事件 */
export interface ActiveEvent {
  id: string
  startDay: number
  endDay: number
  meta?: EventWarningMeta
}

/** 事件预警（倒计时到 atDay 后转为激活） */
export interface EventWarning {
  id: string
  atDay: number
  meta?: EventWarningMeta
}

/** 科技节点 id（D3） */
export type TechId =
  | 'orbital_ring'
  | 'efficient_launch'
  | 'advanced_he3'
  /** T3 */
  | 'earth_engine_boost'
  | 'luna_auto_drone'
  /** T4 */
  | 'ark_prototype'
  | 'stellar_navigation'

/** 科技消耗：普通资源 + 独立科技点。科技点不是库存资源，不走仓储/产能 tick。 */
export type TechCost = Partial<Record<ResourceKey | 'techPoints', number>>

export interface TechDef {
  id: TechId
  name: string
  enName: string
  desc: string
  cost: TechCost
  requires: TechId[]
  /** G2 长线门槛：需要累计完成的地月物流航次（每次到站结算 +1）才能解锁 */
  requiresTravelCount?: number
  /** 解锁后可建造的 building defId */
  unlockBuildings?: string[]
  effects?: {
    /** 火箭装货成本倍率 */
    launchCostMultiplier?: number
    /** 行星发动机推力倍率（含推力上限） */
    thrustMultiplier?: number
    /** 月球无人采矿产出倍率 */
    mineMultiplier?: number
    /** 启航前置：未解锁则 CH.7 无法触发结局 */
    departureRequired?: boolean
  }
  /** UI 树状布局位置（相对容器坐标，后续用百分比映射） */
  ui: { x: number; y: number; tier: number }
}

export interface TechTreeState {
  /** 数组而不是 Set：Set 无法 JSON 存档 */
  unlockedTechs: TechId[]
  points: number
}

/** 当前火箭货舱；只在一次月球 → 空间站旅程内有效 */
export interface RocketCargo {
  he3: number
  components: number
  alloy: number
}

export type BuildTaskAction = 'build' | 'upgrade' | 'repair'
export type BuildTaskStatus = 'queued' | 'paused'

export interface BuildSpend {
  credits: number
  alloy: number
  components: number
}

/** 建造/升级队列任务：workDone/workRequired 是唯一进度源，facility.phase 只是投影 */
export interface BuildTask {
  id: string
  facilityUid: string
  planet: PlanetId
  actionType: BuildTaskAction
  /** 升级目标等级；build 任务为 null */
  targetLevel: 2 | 3 | null
  workDone: number
  workRequired: number
  workersRequired: number
  status: BuildTaskStatus
  /** 已实际投入，取消时按 50% 返还 */
  spent: BuildSpend
  queuedDay: number
}

export type BuildQueueResult =
  | { ok: true; refund?: BuildSpend }
  | {
      ok: false
      reason: 'task_not_found' | 'facility_missing' | 'already_finished'
    }

export type TechUnlockResult =
  | { ok: true; tech: TechDef }
  | {
      ok: false
      reason: 'unknown_tech' | 'already_unlocked' | 'missing_prereq' | 'missing_travel' | 'insufficient_resources'
      tech?: TechDef
      missingRequires?: TechId[]
      /** 物流航次缺口（requiresTravelCount − stats.travelCount） */
      missingTravel?: number
      missingCost?: TechCost
    }

/** 后勤调度状态：采购配额按章重置，赶工次数只增不减 */
export interface DispatchState {
  /** 本章已采购量（合金吨 / 组件件） */
  bought: { alloy: number; components: number }
  /** 配额所属章节；跨章时 bought 归零 */
  chapter: number
  /** 累计赶工次数 */
  rushed: number
}

export interface GameState {
  resources: Record<ResourceKey, number>
  capacities: Record<ResourceKey, number>
  facilities: Facility[]
  day: number
  /** 各星球昼夜相位 0~1（独立推进）；0~0.5 昼，0.5~1 夜 */
  phases: Record<PlanetId, number>
  /** uid 单调递增计数器（存档持久化，避免读档后 uid 冲突） */
  uidSeq: number
  speed: Speed
  planet: PlanetId
  chapter: number
  thrust: number // 总推力百分比 0~100
  escort: number // 护航指数 0~100
  eventsEnabled: boolean
  /** 设施名称标签（DOM 投影层）开关，默认开；纯 UI 偏好，不入库存档 */
  labelsEnabled: boolean
  buildDefId: string | null
  selectedUid: string | null
  log: LogEntry[]
  /** 累计统计（章节推进与成就依据） */
  stats: {
    he3Shipped: number // 累计氦-3 已发射给地球（吨）
    builtCount: number // 累计完工设施数
    /** G2：累计完成的地月物流航次（每次 commitArrival 结算 +1），T4 终局科技的硬门槛 */
    travelCount: number
  }
  // ---------------- v1.0 玩法层 ----------------
  /** 是否已开局（标题屏 → 游戏） */
  started: boolean
  mode: GameMode
  missions: Missions
  milestones: Milestones
  activeEvents: ActiveEvent[]
  eventWarnings: EventWarning[]
  /** 下一次事件掷骰的游戏天 */
  nextEventDay: number
  /** 在途货舱 */
  shipments: Shipment[]
  /** 质量加速器出货批量化缓冲（吨，凑满一批生成一个货舱） */
  shipBuffer: number
  /** 地球自转速度系数 0~1（停转演出后为 0，供 3D/HUD 读取） */
  earthSpin: number
  /** 恒星系：sol=太阳系；启航（campaign CH.8 起或 continueSandbox）切到 proxima（比邻星） */
  starSystem: 'sol' | 'proxima'
  /** 后效画质档（T2-19/A2 设置菜单）：high 全效 · medium 折中 · low 流畅 · auto 按帧率自动 */
  fxQuality: FxQuality
  /** 科技树（D3）：只存结果，完整定义在 TECH_DEFS */
  techTree: TechTreeState
  /** 本次火箭装载的货物 */
  rocketCargo: RocketCargo | null
  /** 本次旅程是否已做过到站结算（幂等防重复领奖） */
  arrivalSettled: boolean
  /** 全局建造队列（显示一条；调度按 planet 分别消耗工位） */
  buildQueue: BuildTask[]
  /** 队列任务 id 自增序列 */
  buildSeq: number
  /** 离线结算报告（本次启动从存档结算出的收益） */
  offlineReport: OfflineReport | null
  /** §167 电台叙事：当前台词（角色+文本），由 RadioBridge 按章节/里程碑驱动 */
  radio?: { speaker: string; role: string; text: string } | null
  /** §179 M1 断供链：各星球连续断供游戏天（0=供电健康） */
  stress?: Record<PlanetId, number>
  /** §179 M1 月尘沉积 0~1（光伏效率缓降，吹扫可复位） */
  dust?: number
  /** §180 M1-C 人事：士气 0~100（缺员缓降，分支取舍） */
  morale?: number
  /** §180 M1-C 人事分支：overtime 加班 / evacuate 撤离 / sacrifice 牺牲（记录上一次抉择） */
  moraleChoice?: 'overtime' | 'evacuate' | 'sacrifice' | null
  /** 人事分支上次抉择的游戏天：与 moraleChoiceDay 相差不足一个昼夜周期时不可再抉择 */
  moraleChoiceDay?: number
  /** 下一阶段 · 后勤调度：采购配额（按章重置）与赶工统计 */
  dispatch?: DispatchState
  /** §189 M1-B 微陨石：已打击的月面周期（floor(day/28)），每周期一次 */
  lastImpactCycle?: number
}
