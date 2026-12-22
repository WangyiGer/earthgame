// 章节任务系统：10 章任务链 + 比邻星长线（CH.8–10）的纯数据与纯函数（禁止 import DOM/React/three）
// 数值口径见 docs/04-玩法设计-v1.0.md §4
import { CHAPTERS } from './constants'
import { countCompleted } from './workforce'
import type { CinematicKind, GameState, ResourceKey } from './types'

export type StepKind = 'complete' | 'resource' | 'stat' | 'thrust'

export interface ChapterStep {
  id: string
  /** 任务面板一行标题 */
  title: string
  /** 详细说明（折叠时作为提示） */
  hint: string
  kind: StepKind
  /** complete：目标建筑 defId */
  defId?: string
  /** resource：资源键 */
  resource?: ResourceKey
  /** stat：统计键 */
  stat?: 'he3Shipped' | 'builtCount'
  target: number
  /** 完成该步即时发放的奖励 */
  reward: Partial<Record<ResourceKey, number>>
  /** 建造菜单高亮推荐的建筑 id */
  highlightBuild?: string[]
  /** 底栏下一步提示 */
  tip?: string
}

export interface ChapterPlan {
  id: number
  name: string
  en: string
  subtitle: string
  /** 章节开场旁白（通关横幅下方小字） */
  intro: string
  steps: ChapterStep[]
  /** 章节完成奖励 */
  reward: Partial<Record<ResourceKey, number>>
  /** 本章完成时触发的演出（CH.5 停转 / CH.6 万机 / CH.7 启航） */
  cinematic: CinematicKind
}

const chapterMeta = (id: number) => CHAPTERS.find((c) => c.id === id)!

export const CHAPTER_PLANS: ChapterPlan[] = [
  {
    ...chapterMeta(1),
    subtitle: 'FIRST LIGHT ON LUNA',
    intro: '先遣队已就位。总工程师，让月面亮起来。',
    reward: { credits: 400, alloy: 120 },
    cinematic: 'chapter',
    steps: [
      {
        id: 'c1-battery',
        title: '建成蓄电池组 ×2',
        // 数值来自模拟台首夜实测（2026-12-20）：只建 1 块，14 天月夜里停摆 10 天；
        // 2 块 + 再铺 2 块太阳能毯只停摆约 1 天；3 块 + 3 块太阳能毯可满产过夜。
        hint: '每块蓄电池存 100 电力，月夜长达 14 天：夜间用电（MW）× 14 就是需要的储能。先遣基地夜里约 12MW，建完打印站和钻机约 21MW。',
        kind: 'complete',
        defId: 'luna_battery',
        target: 2,
        reward: { credits: 80 },
        highlightBuild: ['luna_battery'],
        tip: '建 2 块「蓄电池组」，再铺 2 块「太阳能毯」把月昼余电存满——第 12 天左右入夜',
      },
      {
        id: 'c1-printer',
        title: '建成月壤打印站',
        hint: '月壤就地打印建材，施工合金消耗打 75 折。',
        kind: 'complete',
        defId: 'luna_printer',
        target: 1,
        reward: { credits: 100 },
        highlightBuild: ['luna_printer'],
        tip: '选择「月壤打印站」放置，后续巨构施工更省合金',
      },
      {
        id: 'c1-drill',
        title: '建成极地水冰钻机',
        hint: '水冰是聚变电站冷却剂，只能建在极区。',
        kind: 'complete',
        defId: 'luna_drill',
        target: 1,
        reward: { credits: 120, water: 30 },
        highlightBuild: ['luna_drill'],
        tip: '「极地水冰钻机」只能建在极区——把镜头拉到月面南北边缘',
      },
      {
        id: 'c1-he3',
        title: '氦-3 库存 ≥ 10t',
        hint: '斗轮采矿场持续开采，攒够第一批燃料。',
        kind: 'resource',
        resource: 'he3',
        target: 10,
        reward: { credits: 150 },
        tip: '氦-3 正在累积，点击右下角时间 1× 加速',
      },
    ],
  },
  {
    ...chapterMeta(2),
    subtitle: 'EARTH-LUNA RUN',
    intro: '把月球的火种送回地球。',
    reward: { credits: 500, alloy: 220, components: 40 },
    cinematic: 'chapter',
    steps: [
      {
        id: 'c2-driver',
        title: '建成电磁质量加速器',
        hint: '2km 电磁轨道把氦-3 货舱弹射向地球，每台每天可出货 3t。',
        kind: 'complete',
        defId: 'luna_massdriver',
        target: 1,
        reward: { credits: 300, components: 20 },
        highlightBuild: ['luna_massdriver'],
        tip: '建造「电磁质量加速器」（4 阶段），合金不够就先补打印站',
      },
      {
        id: 'c2-ship',
        title: '累计出货 30t 氦-3',
        hint: '质量加速器会自动弹射库存氦-3，换回拨款与合金。',
        kind: 'stat',
        stat: 'he3Shipped',
        target: 30,
        reward: { credits: 350, alloy: 150 },
        tip: '货舱在途 1.5 天到达，注意保持氦-3 库存',
      },
    ],
  },
  {
    ...chapterMeta(3),
    subtitle: 'FIRST ENGINE IGNITION',
    intro: '地球收到第一船氦-3。现在，竖起第一座行星发动机。',
    reward: { credits: 700, alloy: 300, components: 60 },
    cinematic: 'chapter',
    // 顺序即引导顺序：地球开局零工位、零电力——先地下城（工位）、再机组（电力），
    // 之后工业才运转。此前把冶炼带排在第一步，照提示走的玩家地球工业必然先断电一次。
    steps: [
      {
        id: 'c3-gate',
        title: '建成地下城集结区',
        hint: '地球工队从这里进驻：提供 16 个工位，施工队和设施运转都要工位。居住类设施不占施工队，零工位也能开建。',
        kind: 'complete',
        defId: 'earth_underground',
        target: 1,
        reward: { credits: 150 },
        highlightBuild: ['earth_underground'],
        tip: '切到 EARTH，先放置「地下城集结区」——地球开局没有工位，其它设施排了队也开不了工',
      },
      {
        id: 'c3-reactor',
        title: '建成聚变发电机组',
        hint: '地球电网必须自给：发动机与工厂都要电。机组并网前，工业建了也不运转。',
        kind: 'complete',
        defId: 'earth_reactor',
        target: 1,
        reward: { credits: 250, components: 15 },
        highlightBuild: ['earth_reactor'],
        tip: '放置「聚变发电机组」——地球没有太阳能，靠它供电',
      },
      {
        id: 'c3-smelter',
        title: '地球铺开冶炼带 ×2',
        hint: '合金是巨构的骨料。',
        kind: 'complete',
        defId: 'earth_smelter',
        target: 2,
        reward: { credits: 250 },
        highlightBuild: ['earth_smelter'],
        tip: '在地表放置两座「合金冶炼带」',
      },
      {
        id: 'c3-factory',
        title: '建成组件工厂',
        hint: '组件是发动机与奇观的必需品。',
        kind: 'complete',
        defId: 'earth_factory',
        target: 1,
        reward: { credits: 300, components: 20 },
        highlightBuild: ['earth_factory'],
        tip: '放置「组件工厂」（2 阶段）',
      },
      {
        id: 'c3-engine',
        title: '首座行星发动机点火',
        hint: '11km 重聚变巨塔，四阶段建造，完工瞬间全球直播。',
        kind: 'complete',
        defId: 'earth_engine',
        target: 1,
        reward: { credits: 600, alloy: 200 },
        highlightBuild: ['earth_engine'],
        tip: '攒够合金与组件，放置「行星发动机」并等待四阶段完工',
      },
      {
        id: 'c3-thrust',
        title: '总推力 ≥ 0.5%',
        hint: '点火后推力向满功率爬升。',
        kind: 'thrust',
        target: 0.5,
        reward: { credits: 200 },
        tip: '推力正在攀升，保持时间运行',
      },
    ],
  },
  {
    ...chapterMeta(4),
    subtitle: 'SPACE ELEVATOR',
    intro: '一条通往同步轨道的天路。',
    reward: { credits: 900, alloy: 500, components: 120 },
    cinematic: 'chapter',
    steps: [
      {
        id: 'c4-dome',
        title: '建成永昼穹顶城市',
        hint: '月面第一座永久城市，月夜暖光与极光同现。',
        kind: 'complete',
        defId: 'luna_dome',
        target: 1,
        reward: { credits: 600, components: 40 },
        highlightBuild: ['luna_dome'],
        tip: '回月球建造「永昼穹顶城市」（5 阶段）',
      },
      {
        id: 'c4-elevator',
        title: '建成太空电梯基站',
        hint: '赤道限定，金字塔基站 + 六根纳米缆绳直插 35,000km。',
        kind: 'complete',
        defId: 'earth_elevator',
        target: 1,
        reward: { credits: 800, alloy: 400 },
        highlightBuild: ['earth_elevator'],
        tip: '地球赤道带（gy≈0）放置「太空电梯基站」（6 阶段）',
      },
    ],
  },
  {
    ...chapterMeta(5),
    subtitle: 'EARTH STOPS TURNING',
    intro: '一万二千台转向机将同时启动——为地球踩下刹车。',
    reward: { credits: 1000, alloy: 500, components: 150 },
    cinematic: 'stop',
    steps: [
      {
        id: 'c5-steering',
        title: '赤道转向发动机 ×3',
        hint: '赤道两侧成链布置，切向喷流给地球减速。',
        kind: 'complete',
        defId: 'earth_steering',
        target: 3,
        reward: { credits: 500, alloy: 250 },
        highlightBuild: ['earth_steering'],
        tip: '在地球赤道带建造 3 座「赤道转向发动机」（4 阶段）',
      },
      {
        id: 'c5-thrust',
        title: '总推力 ≥ 2%',
        hint: '继续点火，让推力表越过 2%。',
        kind: 'thrust',
        target: 2,
        reward: { credits: 400 },
        tip: '继续建发动机或等待推力累积',
      },
    ],
  },
  {
    ...chapterMeta(6),
    subtitle: '6 CORE CLUSTERS · 12,000 ARRAY',
    intro: '六座核心机组点火，全球 12,000 台阵列同步唤醒。',
    reward: { credits: 1200, alloy: 600, components: 200 },
    cinematic: 'global',
    steps: [
      {
        id: 'c6-engines',
        title: '行星发动机核心机组 ×6',
        hint: '每座核心机组贡献 1.0%/天推力；6 座即可越过 5% 点火门槛。',
        kind: 'complete',
        defId: 'earth_engine',
        target: 6,
        reward: { credits: 800, alloy: 400 },
        highlightBuild: ['earth_engine', 'earth_cooling'],
        tip: '核心机组是 12,000 台全球阵列的同步控制器；先建 6 座，再补散热塔',
      },
      {
        id: 'c6-thrust',
        title: '总推力 ≥ 5%',
        hint: '万机点火的门槛正在接近。',
        kind: 'thrust',
        target: 5,
        reward: { credits: 1000 },
        tip: '保持时间运行，同时守住氦-3 与电力',
      },
    ],
  },
  {
    ...chapterMeta(7),
    subtitle: 'DEPARTURE',
    intro: '领航员号方舟已就位。点火，回家。',
    reward: { credits: 1000, alloy: 600, components: 200 },
    cinematic: 'departure',
    steps: [
      {
        id: 'c7-ark',
        title: '建成领航员号方舟',
        hint: '十万吨级方舟空间站，分段总装，启航的门票。',
        kind: 'complete',
        defId: 'earth_ark',
        target: 1,
        reward: { credits: 1000 },
        highlightBuild: ['earth_ark'],
        tip: '在地球建造「领航员号方舟」（8 阶段）',
      },
      {
        id: 'c7-thrust',
        title: '总推力 ≥ 10%',
        hint: '行星发动机全功率，地球将脱离太阳轨道。',
        kind: 'thrust',
        target: 10,
        reward: { credits: 1500 },
        tip: '核心机组每座 +1%；从 6 座补到 10 座，即可越过 10% 推力门槛',
      },
    ],
  },
  {
    ...chapterMeta(8),
    subtitle: 'PROXIMA FOOTHOLD',
    intro: '船队已进入比邻星轨道。在这颗红矮星旁，重建人类的家园。',
    reward: { credits: 1500, alloy: 400, components: 150 },
    cinematic: 'chapter',
    steps: [
      {
        id: 'c8-base',
        title: '建成比邻星基地',
        hint: '殖民地地面母港，提供水冰与工位；耀发频段下它是立足的根本。',
        kind: 'complete',
        defId: 'earth_proxima_base',
        target: 1,
        reward: { credits: 400, water: 20 },
        highlightBuild: ['earth_proxima_base'],
        tip: '在殖民地地面放置「比邻星基地」（4 阶段）',
      },
      {
        id: 'c8-array',
        title: '建成聚变收集阵列',
        hint: '捕捉比邻星耀发能量的巨型收集阵列，殖民地的心脏电源。',
        kind: 'complete',
        defId: 'earth_proxima_array',
        target: 1,
        reward: { credits: 400, components: 40 },
        highlightBuild: ['earth_proxima_array'],
        tip: '放置「聚变收集阵列」（3 阶段）',
      },
      {
        id: 'c8-crew',
        title: '工位 ≥ 40',
        hint: '殖民地要有足够人口运转：住宅舱段与地面母港都会提供工位。',
        kind: 'resource',
        resource: 'crew',
        target: 40,
        reward: { credits: 300 },
        tip: '工位由住宅类设施持续供给，保持供电与物资即可增长',
      },
    ],
  },
  {
    ...chapterMeta(9),
    subtitle: 'LIGHT OF THE RED DWARF',
    intro: '耀斑是威胁也是馈赠——学会在红矮星的呼吸中生存。',
    reward: { credits: 1800, alloy: 500, components: 200 },
    cinematic: 'chapter',
    steps: [
      {
        id: 'c9-array',
        title: '聚变收集阵列 ×2',
        hint: '多一座阵列，耀发期就多一份储备电力。',
        kind: 'complete',
        defId: 'earth_proxima_array',
        target: 2,
        reward: { credits: 600, components: 60 },
        highlightBuild: ['earth_proxima_array'],
        tip: '再建一座「聚变收集阵列」',
      },
      {
        id: 'c9-base',
        title: '比邻星基地 ×2',
        hint: '第二座母港扩大水冰与工位供给，灾害中也有冗余。',
        kind: 'complete',
        defId: 'earth_proxima_base',
        target: 2,
        reward: { credits: 600, water: 30 },
        highlightBuild: ['earth_proxima_base'],
        tip: '再建一座「比邻星基地」',
      },
      {
        id: 'c9-water',
        title: '水冰储备 ≥ 80t',
        hint: '恒星风会冲蚀地表储罐——耀发间隙把水冰补满。',
        kind: 'resource',
        resource: 'water',
        target: 80,
        reward: { credits: 400 },
        tip: '比邻星基地日产水冰，注意恒星风预警前留足库存',
      },
    ],
  },
  {
    ...chapterMeta(10),
    subtitle: 'NEW HOME',
    intro: '殖民地已能自给。总工程师，这里就是新家。',
    reward: { credits: 3000, alloy: 800, components: 300 },
    cinematic: 'arrival',
    steps: [
      {
        id: 'c10-crew',
        title: '工位 ≥ 60',
        hint: '新家园需要繁荣的人口：母港、住宅舱段持续供给工位。',
        kind: 'resource',
        resource: 'crew',
        target: 60,
        reward: { credits: 1000 },
        tip: '补足住宅与母港，让殖民地人口稳定增长',
      },
      {
        id: 'c10-credits',
        title: '信用点储备 ≥ 5000',
        hint: '殷实的储备是新家园持续发展的底气。',
        kind: 'resource',
        resource: 'credits',
        target: 5000,
        reward: { credits: 500 },
        tip: '维持氦-3 出货与殖民地产能，让信用点稳步累积',
      },
    ],
  },
]

export const PLAN_MAP: Record<number, ChapterPlan> = Object.fromEntries(
  CHAPTER_PLANS.map((p) => [p.id, p]),
)

/** 已完工的某建筑数量（N-04：统一委托 workforce.countCompleted，行为不变） */
export const completeCount = (state: GameState, defId: string): number =>
  countCompleted(state, defId)

/** 某一步的当前进度值（未解锁/无数据返回 0） */
export function stepValue(state: GameState, step: ChapterStep): number {
  switch (step.kind) {
    case 'complete':
      return step.defId ? completeCount(state, step.defId) : 0
    case 'resource':
      return step.resource ? (state.resources[step.resource] ?? 0) : 0
    case 'stat':
      return step.stat ? state.stats[step.stat] : 0
    case 'thrust':
      return state.thrust
    default:
      return 0
  }
}

export function stepSatisfied(state: GameState, step: ChapterStep): boolean {
  return stepValue(state, step) >= step.target
}

export interface MissionStepView {
  step: ChapterStep
  value: number
  satisfied: boolean
  done: boolean
}

export interface MissionView {
  plan: ChapterPlan | null
  steps: MissionStepView[]
  doneCount: number
  total: number
  allDone: boolean
  /** 第一个未完成步骤（HUD 高亮/提示用） */
  next: MissionStepView | null
}

/** 当前章节任务视图（纯读，UI 直接消费） */
export function missionView(state: GameState): MissionView {
  const plan = PLAN_MAP[state.chapter] ?? null
  if (!plan) return { plan: null, steps: [], doneCount: 0, total: 0, allDone: false, next: null }
  const steps = plan.steps.map((step) => {
    const value = stepValue(state, step)
    return { step, value, satisfied: value >= step.target, done: state.missions.done.includes(step.id) }
  })
  const doneCount = steps.filter((s) => s.done).length
  return {
    plan,
    steps,
    doneCount,
    total: steps.length,
    allDone: doneCount === steps.length,
    next: steps.find((s) => !s.done) ?? null,
  }
}

/** 本章内已完成但尚未发放奖励的检查点 id（engine 结算用） */
export function newlySatisfiedSteps(state: GameState): string[] {
  const view = missionView(state)
  return view.steps.filter((s) => s.satisfied && !s.done).map((s) => s.step.id)
}

/** 章节是否全部检查点完成 */
export function chapterComplete(state: GameState): boolean {
  const view = missionView(state)
  return view.total > 0 && view.doneCount === view.total
}

/** 沙盒模式：全部章节解锁（chapter 视为 7）。入参放宽到只读 mode/chapter，供纯函数模块复用同一口径 */
export function effectiveChapter(state: Pick<GameState, 'mode' | 'chapter'>): number {
  return state.mode === 'sandbox' ? 7 : state.chapter
}
