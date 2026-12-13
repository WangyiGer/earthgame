/**
 * EarthClusters —— 展示间「地球建筑群」的条目数据
 * =================================================================
 * 原文件丢失。ShowroomUI 用它给 demo:* 条目填标题/英文名/描述：
 *   const demo = defId.startsWith('demo:') ? EARTH_CLUSTER_DEMO_INFO[defId] : undefined
 * 字段按 ShowroomUI 的实际读取口径给全（name / enName / desc），
 * 多给的 tier 用于条目徽章着色。渲染仍走各自的高模组件（展示间按 id 分派）。
 */
export interface EarthClusterDemoEntry {
  name: string
  enName: string
  desc: string
  /** 1 = 地面基地，2 = 轨道设施，3 = 奇观级 */
  tier: 1 | 2 | 3
}

export const EARTH_CLUSTER_DEMO_INFO: Record<string, EarthClusterDemoEntry> = {
  'demo:earth_four_ring': {
    name: '地球四环塔群',
    enName: 'Earth Four-Ring Cluster',
    desc: '四座环形塔群围成的行星发动机配套城，白色装甲 + 橙色导流条，UEG 联合政府的标准营建单元。',
    tier: 3,
  },
  'demo:earth_twin_ring': {
    name: '地球双环穹顶群',
    enName: 'Earth Twin-Ring Dome',
    desc: '双环塔体托起中央穹顶，穹顶下是地下城入口与指挥中枢，是全套地月运输的调度核心。',
    tier: 3,
  },
  'demo:earth_orbital_port': {
    name: '地球轨道港',
    enName: 'Earth Orbital Port',
    desc: '近地轨道上的转运枢纽：环形泊位 + 桁架栈桥，负责把月面来货转驳到行星发动机工地。',
    tier: 2,
  },
  'demo:earth_launch_base': {
    name: '地球发射基地',
    enName: 'Earth Launch Base',
    desc: '重型运载火箭的整备与发射工位，塔架、导流槽与推进剂库一字排开，是地月航线的起点。',
    tier: 2,
  },
  'demo:station_base': {
    name: '领航员空间站',
    enName: 'Navigator Station',
    desc: '绕地运行的领航员空间站：48 段主环 + 长脊柱 + 开放桁架，承担深空导航与中继。',
    tier: 3,
  },
  'demo:earth_industrial_base': {
    name: '地球工业基地',
    enName: 'Earth Industrial Base',
    desc: '旋转环形工业城：白色舱段、橙色光伏板与太阳能帆，负责发动机部件的批产与总装。',
    tier: 2,
  },
}
