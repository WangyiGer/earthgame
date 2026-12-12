/**
 * 港区 1:1 建筑模型表（PRT_* 统一材质族，M1 起分批接入）
 * ----------------------------------------------------------------
 * 每栋建筑的「几何来源」与「碰撞来源」分离：
 *   · 碰撞权威 = earthPortLayout.ts 的 PORT_BUILDINGS（按 size 注册 port:<id>，不随外形改）
 *   · 几何来源 = 本表的 glb（Blender 1 单位 = 1 米，Y-up，底面 y=0，前脸 +Z）
 * footprint 只用于「模型是否与足迹对得上」的体检，不参与碰撞注册；
 * 模型允许在行走高度以上外挑（雨棚/管束/信标 ≤2 m）。
 *
 * 回滚开关：ENABLE_PORT_1TO1_BUILDINGS = false → 全部退回 EarthPortIsland.tsx 的
 * 程序化原语（airlock 的「两侧塔柱 + 顶横梁」），零新增依赖、零资源请求。
 */
export type PortBuildingModel = {
  /** GLB 路径（public/models 下，米制、Y-up、底面 y=0） */
  glb: string
  /** 与 PORT_BUILDINGS.size 对齐的 [宽, 高, 深]（米） */
  footprint: [number, number, number]
  /** 面数上限（规划稿 §4.4 L0：单栋 ≤ 6k tris，实际以 GLB 实测为准） */
  triBudget: number
  /** 构件台账（对应 docs/方案评审-空间站与地球基地建筑还原-v1.md §5.2.1） */
  parts: string[]
}

export const ENABLE_PORT_1TO1_BUILDINGS = true

export const PORT_BUILDING_MODELS: Record<string, PortBuildingModel> = {
  airlock: {
    glb: '/models/SM_PortAirlock.glb',
    footprint: [12, 9, 8],
    triBudget: 6000,
    parts: [
      '塔柱 ×2 / 顶梁 / 下弦肋 / 屋面板 / 背墙',
      '双开滑门 ×2 / 门缝光带 / 门楣警示 / 门槛 / 门框柱 ×2 / 门框上槛 / 轨枕 ×2',
      '雨棚 / 雨棚托 ×2 / 泛光灯 ×4 / 基座警示 ×2',
      '信标座 ×2 / 信标灯 ×2 / 通风格栅 ×2 / 屋面板缝 ×3',
      '爬梯（立杆 ×2 + 横档 ×13）/ 检修口 ×2 / 铭牌',
      '门槛墩 ×2 / 系留柱 ×2 / 接地柱 ×4 / 背墙管束 ×3 / 法兰 ×4 / 背墙线槽 ×2',
    ],
  },
  'tank-1': {
    glb: '/models/SM_PortTank1.glb',
    footprint: [10, 8, 10],
    triBudget: 6000,
    parts: [
      '扁椭球罐体（r5，垂直压缩 0.6）/ 赤道警示环',
      '支腿 ×6 + 混凝土底环 / 支腿警示脚 ×6',
      '顶管口 / 人孔 / 顶部转输管',
      '环梯踏步 ×14',
    ],
  },
  'tank-2': {
    glb: '/models/SM_PortTank2.glb',
    footprint: [10, 8, 10],
    triBudget: 6000,
    parts: [
      '卧罐 ×2（r2.35、长 10）/ 端部警示环 ×4',
      '混凝土鞍座 ×4 / 转输立管 / 爬梯 ×2',
      '罐顶走台 ×2 + 栏杆 / 连通管 ×2 + 阀组 ×4',
      '放空立管 ×2 + 阻火器 ×2',
    ],
  },
  'tank-3': {
    glb: '/models/SM_PortTank3.glb',
    footprint: [10, 8, 10],
    triBudget: 6000,
    parts: [
      '支腿 ×4（跨度 9.2 m）+ 交叉斜撑 ×4 / 腿脚警示 ×4',
      '锥底 + 罐筒 + 锥顶（不锈钢）/ 罐筒警示环',
      '罐顶护栏 ×4 / 爬梯 + 横档 ×10 / 立管 / 放空管',
    ],
  },
  hangar: {
    glb: '/models/SM_PortHangar.glb',
    footprint: [22, 14, 18],
    triBudget: 6000,
    parts: [
      '22 m 跨椭圆拱顶（ry9/rz5，16 段）+ 拱肋 ×5',
      '主墙 / 地坪 / 檐口 / 门前坪 + 警示条',
      '门架柱 ×2 + 柱脚警示 + 横梁 / 双滑门叶 ×2 + 板缝 ×4',
      '门楣警示 / 门缝光带 / 前泛光灯 ×4 / 侧窗带 ×2',
      '屋顶风口 ×3 / 后墙立管 ×4',
    ],
  },
  'dome-a': {
    glb: '/models/SM_PortDomeA.glb',
    footprint: [18, 13, 18],
    triBudget: 6000,
    parts: [
      '基座（r9 h4.2）+ 警示环 / 半球壳（r9 → 高 8.8）',
      '经肋 ×12 / 纬肋 ×3 / 顶部光环 + 航标',
      '气闸舱 ×4 + 警示框 ×4 / 基座舷窗 ×8',
    ],
  },
  'dome-b': {
    glb: '/models/SM_PortDomeB.glb',
    footprint: [16, 11, 16],
    triBudget: 6000,
    parts: [
      '混凝土基座 + 锈钢筒身 / 储罩穹壳（r7.7 → 高 6.6）',
      '经肋 ×8 / 纬肋 / 警示环 / 排风塔 / 外立管 ×2',
      '检修舱 ×2 + 舱门灯 ×2',
    ],
  },
  tower: {
    glb: '/models/SM_PortTower.glb',
    footprint: [9, 42, 9],
    triBudget: 6000,
    parts: [
      '混凝土基座 + 警示带 / 三段收分塔身（7.2/5.8/4.4 m）',
      '塔身竖肋 ×12 / 四面窗带 ×12 / 检修平台 ×3',
      '塔台 + 环形窗 ×4 + 顶板 + 警示檐 / 桅杆 + 碟形天线 ×2',
      '侧面爬梯（立杆 ×2 + 横档 ×20）/ 航标灯',
    ],
  },
  shed: {
    glb: '/models/SM_PortShed.glb',
    footprint: [20, 10, 14],
    triBudget: 6000,
    parts: [
      '地坪 + 墙体 / 双坡顶 ×2（脊 9.8 / 檐 7.3）+ 屋脊警示',
      '屋面采光带 ×2 / 屋顶风口 ×2 / 门头雨棚 + 托 ×2',
      '卷帘门 ×3 + 门楣警示 ×3 + 门灯 ×3 + 卷帘条 ×18',
      '后门 + 警示楣',
    ],
  },
  pad: {
    glb: '/models/SM_PortPad.glb',
    footprint: [26, 1, 26],
    triBudget: 6000,
    parts: [
      '混凝土盘体（r13 h0.5）+ 内坪 / 坪缘引导环',
      '边灯座 ×16 + 边灯 ×16 / H 标 ×3',
      '系留座 ×4 / 滑行道条 ×2',
    ],
  },
}
