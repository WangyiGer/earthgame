/**
 * NASA 高保真真实资产清单（来源：github.com/nasa/NASA-3D-Resources，公共领域）
 *
 * 这些 .glb 已下载到 public/models/nasa-hires/，R3F 中用 HiresModel 加载。
 * 字段含义与 nasa-assets.ts 一致：
 *  - targetSize：归一化后的最长边（展示单位）
 *  - anchor：center=悬浮居中；ground=底部落在台面
 *  - rotX/Y/Z：朝向校正（弧度），以 GLTFLoader 加载后的真实包围盒为准
 *  - initialSpinY：进入时转盘初始角度，让第一眼呈 3/4 立体视角
 *
 * 朝向为初值，经展示间截图核对后微调。
 */

export interface HiresAsset {
  id: string
  file: string
  /** 展示名（中文） */
  name: string
  /** 英文/官方名 */
  enName: string
  /** 一句话说明 */
  desc: string
  /** 归一化最长边（单位） */
  targetSize: number
  /** 居中方式 */
  anchor: 'center' | 'ground'
  /** 朝向校正（弧度） */
  rotX?: number
  rotY?: number
  rotZ?: number
  /** 展示间外层缩放（让视野内大小相近） */
  showcaseScale?: number
  /** 进入展示间时转盘的初始角度（弧度），让第一眼呈 3/4 立体视角 */
  initialSpinY?: number
  /** 标签高度 */
  tagY?: number
  /** 标签主色 */
  color: string
  /** 资源目录（默认 /models/nasa-hires）；用户补充高模走 /models/user-hires */
  dir?: string
  /** 是否为 Draco 压缩网格（用户补充的 7 个高模已压缩） */
  draco?: boolean
}

export const HIRES_ASSETS: HiresAsset[] = [
  // —— 月面工程车辆 ——
  {
    id: 'crawler',
    file: 'crawler.glb',
    name: '履带式重型运输车',
    enName: 'CRAWLER-TRANSPORTER',
    desc: 'NASA 发射场履带巨车，承载火箭与发射台垂直转运，自带 PBR 贴图。',
    targetSize: 6.2,
    anchor: 'ground',
    showcaseScale: 1.2,
    initialSpinY: 0.5,
    tagY: 2.6,
    color: '#ffb066',
  },
  {
    id: 'sev',
    file: 'sev.glb',
    name: '太空探索车',
    enName: 'SPACE EXPLORATION VEHICLE',
    desc: '多任务月面加压探测车，可驾驶舱与移动底盘，自带高保真 PBR 贴图。',
    targetSize: 5.6,
    anchor: 'ground',
    showcaseScale: 1.2,
    initialSpinY: 0.5,
    tagY: 2.8,
    color: '#7fe9ff',
  },
  {
    id: 'rassor',
    file: 'rassor.glb',
    name: 'RASSOR 月壤采矿机器人',
    enName: 'RASSOR REGOLITH ROBOT',
    desc: 'NASA 双滚筒月壤采集机器人，可在低重力下铲掘月壤，自带 PBR 贴图。',
    targetSize: 5.2,
    anchor: 'ground',
    showcaseScale: 1.25,
    initialSpinY: 0.6,
    tagY: 2.6,
    color: '#9fd0ff',
  },
  // —— 月面/地面建筑 ——
  {
    id: 'base-station',
    file: 'base-station.glb',
    name: '月面基站',
    enName: 'BASE STATION',
    desc: 'NASA 月面通信与能源基站，紧凑设备舱结构。',
    targetSize: 4.6,
    anchor: 'ground',
    showcaseScale: 1.4,
    initialSpinY: 0.4,
    tagY: 2.6,
    color: '#7fe9ff',
  },
  {
    id: 'hdu-1',
    file: 'hdu-part1.glb',
    name: '月面居住舱（主体）',
    enName: 'HABITAT DEMO UNIT · 1',
    desc: 'NASA 月面居住示范单元主体，加压舱段与设备，自带 PBR 贴图。',
    targetSize: 5.6,
    anchor: 'ground',
    showcaseScale: 1.2,
    initialSpinY: 0.5,
    tagY: 2.8,
    color: '#ffd9a0',
  },
  {
    id: 'hdu-2',
    file: 'hdu-part2.glb',
    name: '月面居住舱（舱段）',
    enName: 'HABITAT DEMO UNIT · 2',
    desc: 'NASA 月面居住示范单元舱段，圆柱形加压舱与外接设备。',
    targetSize: 5.6,
    anchor: 'ground',
    showcaseScale: 1.2,
    initialSpinY: 0.55,
    tagY: 2.8,
    color: '#ffd9a0',
  },
  // —— 航天发射场 ——
  {
    id: 'vab',
    file: 'vab.glb',
    name: '飞行器装配大楼',
    enName: 'VEHICLE ASSEMBLY BUILDING',
    desc: 'NASA 巨型垂直装配厂房，高大门楼与悬挂起重机，自带 PBR 贴图。',
    targetSize: 7.6,
    anchor: 'ground',
    showcaseScale: 1.0,
    initialSpinY: 0.4,
    tagY: 4.2,
    color: '#c9d6e2',
  },
  {
    id: 'gantry',
    file: 'gantry.glb',
    name: '脐带发射塔架',
    enName: 'LAUNCH GANTRY',
    desc: '火箭发射脐带塔，多层勤务平台与桁架结构，自带 PBR 贴图。',
    targetSize: 7.2,
    anchor: 'ground',
    showcaseScale: 1.0,
    initialSpinY: 0.45,
    tagY: 4.0,
    color: '#c9d6e2',
  },
  {
    id: 'mobile-launcher',
    file: 'mobile-launcher.glb',
    name: '移动发射台',
    enName: 'MOBILE LAUNCHER',
    desc: '带脐带塔的火箭移动发射平台，基座与排焰道结构。',
    targetSize: 6.8,
    anchor: 'ground',
    showcaseScale: 1.05,
    initialSpinY: 0.6,
    tagY: 3.8,
    color: '#c9d6e2',
  },
  // —— 巨型通信天线 ——
  {
    id: 'dish70m',
    file: 'dish70m.glb',
    name: '70 米深空天线',
    enName: '70-METER DEEP SPACE DISH',
    desc: 'NASA 深空网 70 米巨型抛物面天线，标志性碟形结构，自带 PBR 贴图。',
    targetSize: 7.0,
    anchor: 'ground',
    showcaseScale: 1.0,
    initialSpinY: 0.4,
    tagY: 4.0,
    color: '#ffb066',
  },
  {
    id: 'dish-tall',
    file: 'dish-tall.glb',
    name: '高轨通信天线',
    enName: 'TALL COMMUNICATION DISH',
    desc: '高立柱抛物面通信天线（碟面部分），自带 PBR 贴图。',
    targetSize: 6.4,
    anchor: 'ground',
    showcaseScale: 1.1,
    initialSpinY: 0.4,
    tagY: 3.6,
    color: '#9fd0ff',
  },
  // —— 航天器 / 火箭 ——
  {
    id: 'shuttle',
    file: 'shuttle.glb',
    name: '航天飞机',
    enName: 'SPACE SHUTTLE',
    desc: 'NASA 航天飞机轨道器，带载荷舱与机翼，自带 PBR 贴图。',
    targetSize: 6.4,
    anchor: 'center',
    showcaseScale: 1.1,
    initialSpinY: 0.5,
    tagY: 2.6,
    color: '#dfe9f2',
  },
  {
    id: 'saturnv',
    file: 'saturnv.glb',
    name: '土星五号运载火箭',
    enName: 'SATURN V',
    desc: 'NASA 土星五号超重型运载火箭，三级箭体，自带 PBR 贴图。',
    targetSize: 8.0,
    anchor: 'ground',
    showcaseScale: 0.9,
    initialSpinY: 0.4,
    tagY: 4.6,
    color: '#dfe9f2',
  },
  {
    id: 'solar-sail',
    file: 'solar-sail.glb',
    name: '太阳帆概念器',
    enName: 'SOLAR SAIL CONCEPT',
    desc: 'NASA 太阳帆推进概念飞行器，大面积展开帆面。',
    targetSize: 6.6,
    anchor: 'center',
    showcaseScale: 1.05,
    initialSpinY: 0.6,
    tagY: 3.0,
    color: '#bfefff',
  },
  {
    id: 'canadarm',
    file: 'canadarm.glb',
    name: '加拿大机械臂',
    enName: 'CANADARM',
    desc: '航天飞机遥控机械臂，多关节长机械臂，自带 PBR 贴图。',
    targetSize: 6.0,
    anchor: 'center',
    showcaseScale: 1.1,
    initialSpinY: 0.7,
    tagY: 2.6,
    color: '#c9d6e2',
  },
  // —— 火星探测 ——
  {
    id: 'perseverance',
    file: 'perseverance.glb',
    name: '毅力号火星车',
    enName: 'MARS 2020 PERSEVERANCE',
    desc: 'NASA 毅力号核动力火星车，68 个部件、机械臂与桅杆相机，超高细节。',
    targetSize: 6.0,
    anchor: 'ground',
    showcaseScale: 1.15,
    initialSpinY: 0.55,
    tagY: 3.0,
    color: '#ffb066',
  },
  {
    id: 'ingenuity',
    file: 'ingenuity.glb',
    name: '机智号火星直升机',
    enName: 'INGENUITY MARS HELICOPTER',
    desc: 'NASA 首架地外天体直升机，共轴双旋翼与细长起落架，自带 PBR 贴图。',
    targetSize: 4.2,
    anchor: 'ground',
    showcaseScale: 1.5,
    initialSpinY: 0.5,
    tagY: 2.4,
    color: '#9fd0ff',
  },
  {
    id: 'viking',
    file: 'viking.glb',
    name: '维京号火星着陆器',
    enName: 'VIKING LANDER',
    desc: 'NASA 经典维京着陆器，三条张开着陆腿与高增益碟形天线，高几何细节。',
    targetSize: 5.4,
    anchor: 'ground',
    showcaseScale: 1.2,
    initialSpinY: 0.5,
    tagY: 3.0,
    color: '#dfe9f2',
  },
  {
    id: 'radome',
    file: 'radome.glb',
    name: '球形雷达罩',
    enName: 'RADOME',
    desc: '深空网地面站白色球形雷达罩，保护内部天线，自带 PBR 贴图。',
    targetSize: 5.0,
    anchor: 'ground',
    showcaseScale: 1.3,
    initialSpinY: 0.4,
    tagY: 3.0,
    color: '#c9d6e2',
  },  {
    id: 'dish-post',
    file: 'dish-post.glb',
    name: '立柱式通信天线',
    enName: 'COMMUNICATION DISH POST',
    desc: '小型立柱通信天线（含贴图），前哨站标配。',
    targetSize: 2.8,
    anchor: 'ground',
    color: '#b8c0c8',
  },
  {
    id: 'dish-turntable',
    file: 'dish-turntable.glb',
    name: '转台式跟踪天线',
    enName: 'TURNTABLE DISH',
    desc: '方位/俯仰双轴转台天线（WebP 贴图），可做跟踪动画。',
    targetSize: 2.6,
    anchor: 'ground',
    color: '#a8b0b8',
  },
]

export const HIRES_ASSET_MAP: Record<string, HiresAsset> = Object.fromEntries(
  HIRES_ASSETS.map((a) => [a.id, a]),
)
