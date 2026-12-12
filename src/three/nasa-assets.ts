/**
 * NASA 公共领域真实资产清单（来源：github.com/nasa/NASA-3D-Resources）
 *
 * 这些 .glb 已下载到 public/models/nasa/，R3F 中用 /models/nasa/<file> 加载。
 * NASA 模型导出时单位、朝向、原点不统一，因此每个模型在这里声明：
 *  - targetSize：归一化后的最长边（展示单位，光台直径约 10）
 *  - anchor：center=悬浮居中（航天器/绳）；ground=底部落在台面（站立/着陆体）
 *  - rotX/Y/Z：加载后先做的朝向校正（弧度），再算包围盒归一化
 *
 * 尺寸实测见 scripts/inspect-glb.py 输出。
 */

export interface NasaAsset {
  id: string
  file: string
  /** 展示名（中文） */
  name: string
  /** 英文/官方名 */
  enName: string
  /** 一句话说明 */
  desc: string
  /** 建议在游戏里的用途 */
  usage: string
  /** 归一化最长边（单位） */
  targetSize: number
  /** 居中方式 */
  anchor: 'center' | 'ground'
  /** 朝向校正（弧度） */
  rotX?: number
  rotY?: number
  rotZ?: number
  /** 展示时自转的初始角度（弧度），让结构在首个画面更立体；默认 0 */
  initialSpinY?: number
  /** 标签主色 */
  color: string
  /** 三角面数（约，来自实测） */
  tris: number
}

export const NASA_ASSETS: NasaAsset[] = [
  {
    id: 'iss-full',
    file: 'iss-b.glb',
    name: '国际空间站 · 完整桁架',
    enName: 'ISS · INTERNATIONAL SPACE STATION',
    desc: '完整桁架主干、多舱段与大面积太阳能电池翼阵列，NASA 官方中精度模型。',
    usage: '地球近地轨道空间站 / 方舟编队参照，亦可作为太空电梯轨道港的结构母型。',
    targetSize: 8.4,
    anchor: 'center',
    // three 实测 rawSize 14.4(厚)×45.4×45.5，翼展平面竖直（yz）；绕 Z 转 90° 躺平为水平翼展
    rotZ: Math.PI / 2,
    initialSpinY: 0.35,
    color: '#7fe9ff',
    tris: 174440,
  },
  {
    id: 'iss-low',
    file: 'iss-a.glb',
    name: '国际空间站 · 精简低模',
    enName: 'ISS · LOW POLY',
    desc: '超低面数简化版 ISS，纯材质无贴图，适合远景大量实例化或性能吃紧的过场。',
    usage: '同屏多个空间站远景占位 / InstancedMesh 编队（低开销）。',
    targetSize: 7.6,
    anchor: 'center',
    color: '#8fb8cc',
    tris: 6642,
  },
  {
    id: 'gateway',
    file: 'gateway-core.glb',
    name: '月球门户空间站',
    enName: 'GATEWAY · LUNAR ORBIT STATION',
    desc: 'HALO 居住舱 + PPE 动力推进舱 + 滚动式太阳能阵列 + 机械臂，NASA 官方模型。',
    usage: '地球轨道编队与展示间；月面基地不再使用（2026-12-08 起改用 SM_HabitatModule）。源文件 66MB，已压缩后放入 public。',
    targetSize: 8.4,
    anchor: 'center',
    // 太阳能板对角线在 yz 平面（竖直），初始略偏，既看到红板张开又有立体舱段
    initialSpinY: 0.4,
    color: '#ff9a7a',
    tris: 97795,
  },
  {
    id: 'apollo-lm',
    file: 'apollo-lunar-module.glb',
    name: '阿波罗登月舱',
    enName: 'APOLLO LUNAR MODULE',
    desc: '金色多层隔热箔片包裹的着陆级 + 四条着陆腿 + 梯子 + 上部对接舱，自带 PBR 贴图。',
    usage: '月面着陆器 / 玩家地月运输舱的外观参照，可直接摆在月面基地。',
    targetSize: 5.4,
    anchor: 'ground',
    color: '#ffd9a0',
    tris: 97588,
  },
  {
    id: 'astronaut',
    file: 'astronaut.glb',
    name: 'EMU 舱外宇航服',
    enName: 'EMU EXTRAVEHICULAR MOBILITY UNIT',
    desc: '舱外机动单元航天服，背负生命支持系统，金色反光面罩，自带 PBR 贴图。',
    usage: '月面/舱外航天员 NPC、太空电梯检修人员、建造动画中的人物。',
    targetSize: 4.6,
    anchor: 'ground',
    color: '#dfe9f2',
    tris: 6381,
  },
  {
    id: 'robonaut',
    file: 'robonaut2.glb',
    name: 'Robonaut 2 人形机器人',
    enName: 'ROBONAUT 2',
    desc: 'NASA 通用人形机器人 R2，高精度多部件模型（无贴图，纯色材质，金属感强）。',
    usage: '月面自动化建造机器人 / 维护机械单位，呼应“AI 建造”主题。',
    targetSize: 5.2,
    anchor: 'ground',
    // 实测：three 加载后本身已是 Y-up 站立（rawSize 2.34×2.61×0.68），无需旋转；
    // 原始 glb 节点矩阵看似 Z-up 是 Python 直读节点的误导，GLTFLoader 结果才是渲染事实。
    color: '#9fd0ff',
    tris: 213244,
  },
  {
    id: 'tether',
    file: 'tether.glb',
    name: '舱外安全系绳',
    enName: 'EVA SAFETY TETHER',
    desc: '两端弹簧挂钩、中间绳体的宇航员安全绳（注意：这不是太空电梯缆绳，是 EVA 系留绳）。',
    usage: '舱外作业细节道具 / 太空电梯挂舱的连接挂钩参考；纤细件，需近景。',
    targetSize: 6.4,
    anchor: 'center',
    // three 实测绳长沿 z 轴（169，正对相机纵深，看不见）；绕 Y 转 90° 把绳体横到屏幕水平
    rotY: Math.PI / 2,
    color: '#c9d6e2',
    tris: 19300,
  },
  {
    id: 'mir',
    file: 'mir.glb',
    name: '和平号空间站',
    enName: 'MIR SPACE STATION',
    desc: '和平号核心舱低模（纯色材质），模块化桁架与对接口轮廓清晰。',
    usage: '地月航线上的老式空间站 / 远景编队。',
    targetSize: 7.0,
    anchor: 'center',
    color: '#9fc8e8',
    tris: 5836,
  },
  {
    id: 'skylab',
    file: 'skylab.glb',
    name: '天空实验室',
    enName: 'SKYLAB',
    desc: '美国首座空间站低模，太阳翼 + 多舱段圆柱结构。',
    usage: '近地轨道遗产站 / 剧情过场参照。',
    targetSize: 8.0,
    anchor: 'center',
    color: '#c8d8e8',
    tris: 25292,
  },
  {
    id: 'apollo-soyuz',
    file: 'apollo-soyuz.glb',
    name: '阿波罗-联盟对接体',
    enName: 'APOLLO-SOYUZ TEST PROJECT',
    desc: '美苏两舱对接的历史性构型，自带 PBR 贴图（18 材质）。',
    usage: '国际对接任务演出 / 双舱段停靠场景。',
    targetSize: 5.5,
    anchor: 'center',
    color: '#d8c8a8',
    tris: 32996,
  },
  {
    id: 'lro',
    file: 'lunar-reconnaissance-orbiter.glb',
    name: '月球勘测轨道器',
    enName: 'LUNAR RECONNAISSANCE ORBITER',
    desc: 'LRO 探测器，大型高增益天线碟 + 仪器吊舱（纯色高模）。',
    usage: '月球轨道测绘 / 勘探任务剧情件。',
    targetSize: 5.0,
    anchor: 'center',
    color: '#b8c8d8',
    tris: 76349,
  },
  {
    id: 'spacesuit-gemini',
    file: 'spacesuit-gemini.glb',
    name: '双子座宇航服',
    enName: 'GEMINI SPACESUIT',
    desc: '双子座计划舱内服高模（纯色材质，61k verts）。',
    usage: '舱内乘员 / 历史陈列。',
    targetSize: 4.6,
    anchor: 'ground',
    color: '#c8ccd4',
    tris: 114463,
  },
  {
    id: 'spacesuit-mark3',
    file: 'spacesuit-mark3.glb',
    name: 'Mark III 舱外服',
    enName: 'MARK III SPACESUIT',
    desc: 'Mark III 硬壳混合舱外服（含 2 张贴图），下一代 EVA 设计。',
    usage: '未来舱外作业单位 / 月面施工人员。',
    targetSize: 4.8,
    anchor: 'ground',
    color: '#d0d8e0',
    tris: 69202,
  },
  {
    id: 'spacesuit-z2',
    file: 'spacesuit-z2.glb',
    name: 'Z-2 宇航服',
    enName: 'Z-2 SPACESUIT',
    desc: 'Z-2 原型舱外服（16MB 自带 6 张 PBR 贴图），最具科幻感的现役设计。',
    usage: '主角阵营舱外服 / 月面行走单位。',
    targetSize: 4.8,
    anchor: 'ground',
    color: '#e8e0d0',
    tris: 30904,
  },
  {
    id: 'hubble',
    file: 'hubble.glb',
    name: '哈勃空间望远镜',
    enName: 'HUBBLE SPACE TELESCOPE',
    desc: '哈勃望远镜（自带 10 张 PBR 贴图），镀金管镜 + 太阳翼 + 光圈遮罩。',
    usage: '深空观测任务 / 轨道科学设施。',
    targetSize: 6.0,
    anchor: 'center',
    // 实测镜筒斜指 + 翼展横向，初始角取 3/4 立体
    initialSpinY: 0.5,
    color: '#ffe0a0',
    tris: 0,
  },
  {
    id: 'gemini',
    file: 'gemini.glb',
    name: '双子座飞船',
    enName: 'PROJECT GEMINI CAPSULE',
    desc: '双子座两舱飞船（76 网格 / 11 材质的精修模型），锥形再入舱 + 设备舱。',
    usage: '小型载人舱 / 质量加速器货舱原型参照。',
    targetSize: 4.2,
    anchor: 'center',
    color: '#c0c8d0',
    tris: 0,
  },
]

export const NASA_ASSET_MAP: Record<string, NasaAsset> = Object.fromEntries(
  NASA_ASSETS.map((a) => [a.id, a]),
)

/**
 * 已在 public 中、可直接加载的模型。
 * gateway-core.glb 是从 66MB 原始件压缩到约 8MB 的 Web 版（贴图 WebP、几何不 Draco），
 * 见 public/models/nasa/README.md。
 */
export const PUBLIC_NASA_ASSETS = NASA_ASSETS
