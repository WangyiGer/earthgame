/**
 * S1 · WALK 设施档案数据（期 1 全量）
 * ================================================================
 * 背景：`LunaBaseExternal` / `LunaScaleAnchors` / `StationInterior` 挂了 11 个
 * `interactLabel`，`WalkInteractProbe.NAME_LABELS` 另有 4 个名字映射，
 * 但准星扫到只显示名字、按 E 无反应（用户实玩反馈「大多数交互场景都没有用」）。
 * 本表把「标签 → 真实动作」显式登记，未登记的标签保持纯识别语义。
 *
 * 落地顺序（用户 2026-11-11 裁决 5「先做给一个给我看一眼」）：
 *   S0 只登记 G9 一条 → 出图过目 → 用户「你先接着做吧」→ S1 按同一标准补齐 14 条。
 * 现在 15 个唯一标签 100% 覆盖；覆盖率由 `scripts/e2e-s0-interact.mjs` B0 组
 * 直接从源码抽取标签做断言，新增可交互物漏登记会立刻变红。
 *
 * 数据来源：档案文字与参数均取自对应模型接入处的注释 / targetSize / 授权台账
 * （`LunaBaseExternal.tsx`、`LunaScaleAnchors.tsx`、`public/models/my-scifi/CREDITS.md`），
 * 不写死世界坐标，避免与 S2/S3 的 1:1 尺度岛重构冲突。
 *
 * 扩展方式：往 INTERACT_CATALOG 加一项即可，UI 层无需改动。
 * 音效口径：档案类动作统一 `click`；仅舱体/对接类用 `dock`、工程构件用
 * `build_complete`，避免与玩法音效（点火/发射/警报）语义混淆。
 */
import type { SoundId } from '../audio/sound'

export interface InteractInfo {
  /** 与 userData.interactLabel / NAME_LABELS 的值完全一致，作为查表键 */
  label: string
  /** 档案卡标题 */
  title: string
  /** 分类 / 所属区域 */
  category: string
  /** 设施说明（2–3 句） */
  description: string
  /** 参数行 */
  stats: { k: string; v: string }[]
  /** 打开档案时的反馈音（走 playSound 单一入口） */
  sound: SoundId
}

export const INTERACT_CATALOG: Record<string, InteractInfo> = {
  // ---- 核心起降区：登月火箭与登舰保障 ----
  '登月火箭': {
    label: '登月火箭',
    title: '登月火箭 · 载人转移级',
    category: '载人运载器 · 核心起降区',
    description:
      '月面往返空间站的主力运载器，箭体由多级舱段与着陆支腿构成。走近舱门按 E 即可登舰点火，进入座舱后转入交会对接流程。',
    stats: [
      { k: '任务', v: '月面 → 空间站' },
      { k: '登舰', v: '靠近舱门按 E' },
      { k: '引导', v: '左下 SHIP BEARING' },
      { k: '状态', v: '待命 · 可登舰' },
    ],
    sound: 'dock',
  },
  '登月火箭一级': {
    label: '登月火箭一级',
    title: '登月火箭 · 一级箭体',
    category: '载人运载器 · 推进段',
    description:
      '一级推进段壳体，承担起飞阶段的主要推力。地勤在发射前完成管路、支腿与整流罩复检，箭体表面留有多次任务的热蚀痕迹。',
    stats: [
      { k: '分段', v: '一级 / 推进段' },
      { k: '检修', v: 'G9 维修工位' },
      { k: '状态', v: '复检完成' },
      { k: '隶属', v: 'UEG 月面工程署' },
    ],
    sound: 'click',
  },
  'G9 工业维修机甲 · 维修工位': {
    label: 'G9 工业维修机甲 · 维修工位',
    title: 'G9 工业维修机甲',
    category: '地面保障装备 · 地勤整备区',
    description:
      '双足重载维修平台，承担行星发动机管路与发射塔架的现场检修。可换装机械臂与液压稳定支腿，在月面低重力下吊装大质量构件，是发射前最后一道工位。',
    stats: [
      { k: '整机高度', v: '4.6 m' },
      { k: '作业半径', v: '6 m' },
      { k: '当前状态', v: '待命 · 自检通过' },
      { k: '隶属', v: 'UEG 月面工程署' },
    ],
    sound: 'click',
  },
  'G10 救援飞行器（垂直起降）': {
    label: 'G10 救援飞行器（垂直起降）',
    title: 'G10 救援飞行器',
    category: '应急搜救装备 · 地勤整备区',
    description:
      '扁平卧式垂直起降平台，负责月面事故的快速搜救与人员转运。机身朝东北错开火箭轴线，避免起降气流干扰主发射工位。',
    stats: [
      { k: '机身全长', v: '9.0 m' },
      { k: '起降方式', v: '垂直起降' },
      { k: '资产授权', v: 'CC BY 3.0' },
      { k: '当前状态', v: '地面待命' },
    ],
    sound: 'dock',
  },
  'UEG 宇航员': {
    label: 'UEG 宇航员',
    title: 'UEG 舱外宇航员',
    category: '登舰保障人员 · 核心起降区',
    description:
      '两名舱外服宇航员值守在登舰点东西两侧，负责最后一遍舱门与生命支持系统确认，并在登舰梯旁协助乘员进舱。',
    stats: [
      { k: '舱外服高度', v: '1.9 m' },
      { k: '值守编制', v: '2 人' },
      { k: '岗位', v: '登舰点两侧' },
      { k: '状态', v: '待命协助登舰' },
    ],
    sound: 'click',
  },

  // ---- 地面运输与货运 ----
  '六足货运底盘': {
    label: '六足货运底盘',
    title: '六足货运底盘',
    category: '地面运输装备 · 地勤整备区',
    description:
      '六足自适应底盘，用于月壤地形上的重载货箱转运；上方堆叠标准集装箱，圆形碰撞足迹保证玩家走近时不会穿模。',
    stats: [
      { k: '底盘跨度', v: '4.6 m' },
      { k: '货箱规格', v: '1.8 m' },
      { k: '碰撞', v: '圆形足迹' },
      { k: '资产', v: 'NASA 公共领域' },
    ],
    sound: 'click',
  },
  '重型运输车': {
    label: '重型运输车',
    title: '重型运输车',
    category: '地面运输装备 · 地勤整备区西列',
    description:
      '六轮独立悬挂的封闭式运输车，配天线碟与加压驾驶舱，承担整备区与各作业区之间的长距离转运，车头朝东北停放。',
    stats: [
      { k: '车长', v: '7.0 m' },
      { k: '行走机构', v: '独立六轮' },
      { k: '资产授权', v: 'CC0' },
      { k: '停放区', v: '地勤整备区' },
    ],
    sound: 'click',
  },
  'UEG 地勤工人': {
    label: 'UEG 地勤工人',
    title: 'UEG 地勤工人',
    category: '地面保障人员 · 货运区',
    description:
      '在六足货运底盘西南侧执行货箱装卸与清点，是基地物资流转的第一环；人形不注册碰撞，玩家可擦肩而过。',
    stats: [
      { k: '身高', v: '1.8 m' },
      { k: '岗位', v: '货箱装卸' },
      { k: '所在区', v: '货运区' },
      { k: '状态', v: '作业中' },
    ],
    sound: 'click',
  },
  '发动机管道组件': {
    label: '发动机管道组件',
    title: '发动机管道组件',
    category: '工程构件 · 工业加工区西南',
    description:
      '行星发动机燃料与冷却管路的标准段，主管架上方堆叠捆绑管束。备件露天存放于工业加工区西南空场，由 G9 维修工位按批次领用更换。',
    stats: [
      { k: '主管架', v: '3.0 m' },
      { k: '捆绑管束', v: '2.4 m' },
      { k: '资产授权', v: 'CC0' },
      { k: '领用', v: 'G9 维修工位' },
    ],
    sound: 'build_complete',
  },
  '太空电梯轿厢': {
    label: '太空电梯轿厢',
    title: '太空电梯轿厢',
    category: '垂直运输装备 · 地勤整备区东列',
    description:
      '锥形加压乘员舱，用于地面与轨道港之间的垂直转运。当前停放于整备区东列备用位，等待缆索接入后恢复往返班次。',
    stats: [
      { k: '舱体高度', v: '5.0 m' },
      { k: '形式', v: '锥形加压舱' },
      { k: '资产授权', v: 'CC BY 3.0' },
      { k: '状态', v: '备用停放' },
    ],
    sound: 'dock',
  },

  // ---- 场区人员与尺度锚点 ----
  'UEG 地质采样组': {
    label: 'UEG 地质采样组',
    title: 'UEG 地质采样组',
    category: '外场作业人员 · 场坪西侧',
    description:
      '两人一组的月壤采样单元，一人采样一人记录，间距 4.6m。除科研取样外，也作为场坪外的人形尺度参照，用来目测车辙轮距。',
    stats: [
      { k: '舱外服高度', v: '1.9 m' },
      { k: '编组', v: '2 人 · 间距 4.6 m' },
      { k: '任务', v: '月壤采样' },
      { k: '附带', v: '尺度参照' },
    ],
    sound: 'click',
  },
  'UEG 巡检员': {
    label: 'UEG 巡检员',
    title: 'UEG 巡检员',
    category: '外场作业人员 · 北向主干道',
    description:
      '单人值守北向主干道双辙正中，负责巡查车辙与路面状况。站立位置让「人高约等于车辙宽度」这条比例能被直接读出来。',
    stats: [
      { k: '舱外服高度', v: '1.9 m' },
      { k: '编组', v: '1 人' },
      { k: '岗位', v: '主干道双辙间' },
      { k: '任务', v: '路面巡检' },
    ],
    sound: 'click',
  },

  // ---- 空间站（S3 站内 1:1 重构后坐标会变，档案只写编制与岗位） ----
  'UEG 工作人员': {
    label: 'UEG 工作人员',
    title: 'UEG 空间站值守员',
    category: '站内人员 · 空间站',
    description:
      '分别值守中央控制室全息台与对接舱月球飞船舱门，负责态势监控与进出舱引导。站内 1:1 重构后岗位不变。',
    stats: [
      { k: '值守编制', v: '2 人' },
      { k: '岗位', v: '全息台 / 舱门' },
      { k: '职责', v: '监控 · 引导' },
      { k: '隶属', v: 'UEG 空间站' },
    ],
    sound: 'click',
  },

  // ---- 兼容旧对象名映射（WalkInteractProbe.NAME_LABELS） ----
  '月面基地设施': {
    label: '月面基地设施',
    title: '月面基地 · 设施总览',
    category: '综合设施 · 月面基地',
    description:
      '基地四区布局的合并设施组，覆盖起降、货运、能源与车辆停放带。靠近任意设施时准星会给出名称，按 E 可查看对应档案。',
    stats: [
      { k: '分区', v: '4 区' },
      { k: '功能', v: '起降 / 货运 / 能源' },
      { k: '交互', v: '准星 + 按 E' },
      { k: '状态', v: '运转中' },
    ],
    sound: 'click',
  },
  '月面设施': {
    label: '月面设施',
    title: '月面设施 · 受损单元',
    category: '综合设施 · 维护中',
    description:
      '带受损特效标记的月面设施单元，用于呈现陨击或长期风化后的维护状态。检修由 G9 维修工位与地勤班组共同承担。',
    stats: [
      { k: '标记', v: '受损特效' },
      { k: '检修', v: 'G9 维修工位' },
      { k: '状态', v: '维护中' },
      { k: '隶属', v: 'UEG 月面工程署' },
    ],
    sound: 'click',
  },
}

/** 查表：未登记的标签返回 null，提示条不会承诺「按 E 查看」 */
export function lookupInteract(label: string | null | undefined): InteractInfo | null {
  if (!label) return null
  return INTERACT_CATALOG[label] ?? null
}
