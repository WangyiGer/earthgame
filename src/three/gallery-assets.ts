/**
 * 建模展示馆（Blender Atelier）展品清单
 * ==================================================================
 * 全部展品由本仓库 `scripts/blender/` 的无头 Blender 5.3 + blender-skills 管线
 * 建模（gallery_model.py）→ 倒角堆栈 / PBR 预设（build_gallery_assets.py）→
 * 贴图级 PBR + 顶点烘焙遮罩（texture_gallery_assets.py：1024² 可平铺 BaseColor / ORM / Normal，
 * 顶点级 BVH 烘焙 AO / 凸棱磨损 / 凹缝积垢写入 COLOR_0，WebP 内嵌 + meshopt 压缩）→ qa_check 通过
 * → export_asset --preset web 导出到 public/models/gallery/。
 *
 * 数值（tris / verts / materials / maps / kb）取自 `.tmp/blender-gallery/work/gallery-texture-report.json`
 * 最终全量重跑结果（2026-12-19 阶段 AF），重跑管线后同步更新本表即可。
 *
 * 与 NASA 展示间（外部下载模型）不同：这里是「亲手建模」的硬表面资产，
 * 每件都走 三级倒角 + 加权法线 + 金属/漆面/玻璃 PBR 预设 + 逐材质程序化贴图组，可回炉任意游戏资产。
 */

export interface GalleryAsset {
  id: string
  /** public/models/gallery/ 下的文件名 */
  file: string
  /** 展品名（中文） */
  name: string
  /** 英文代号 */
  enName: string
  /** 一句话说明 */
  desc: string
  /** 规划用途 */
  usage: string
  /** 实景落位（阶段 AE：同一份 GLB 已接入月面基地，可直接走到近前查看） */
  site?: string
  /** 材质 / 工艺要点 */
  craft: string
  /** 归一化最长边（展示单位） */
  targetSize: number
  /** 展示时自转初始角度（弧度） */
  initialSpinY?: number
  /** 共享微表面细节法线强度（0–0.2；漆面小、铸铁大；自发光灯芯不受影响） */
  normalScale?: number
  /** 标签主色 / 光锥色 */
  color: string
  /** 三角面数（QA 实测） */
  tris: number
  /** 顶点数（QA 实测） */
  verts: number
  /** 材质数（GLB 实测） */
  materials: number
  /** 内嵌 PBR 贴图张数（每材质 BaseColor + ORM + Normal 三张，WebP；GLB 实测） */
  maps: number
  /** GLB 体积 KB */
  kb: number
}

export const GALLERY_ASSETS: GalleryAsset[] = [
  {
    id: 'docking-collar',
    file: 'docking-collar.glb',
    name: '对接环组件',
    enName: 'DOCKING COLLAR · D-A',
    desc: '空间站舱段通用对接环：64 段钛合金主环开内孔，外缘 8 只铜合金锁耳与 16 颗紧固螺栓逐件细倒角。',
    usage: '太空电梯轨道港 / 空间站扩展舱段的通用舱口接口。',
    site: '月面发射场东侧 · 对接环试验件平台（龙门架南 8 m）',
    craft: '钛合金拉丝主环 + 铜合金锤纹锁耳 · 倒角 + 加权法线 + 1024² PBR 贴图组 + 顶点烘焙 AO/凸棱磨损',
    targetSize: 3.1,
    initialSpinY: 0.35,
    normalScale: 0.12,
    color: '#7fe9ff',
    tris: 4912,
    verts: 2504,
    materials: 2,
    maps: 6,
    kb: 199.7,
  },
  {
    id: 'engine-nozzle',
    file: 'engine-nozzle.glb',
    name: '主引擎喷口',
    enName: 'MAIN ENGINE NOZZLE · MK-III',
    desc: '72 段旋转成型钟形喷管，壁厚 0.035；三道加强箍、12 颗喉部螺栓与双向耳轴，铸铁内壁配钛 / 铜外环。',
    usage: '地球发动机 / 月面重载火箭主推级喷管。',
    site: '月面工业区西缘 · 主引擎喷口试车基座',
    craft: 'bmesh 旋转成型 + 智能 UV · 铸铁砂眼 / 钛拉丝 / 铜斑驳 · 1024² 贴图组 + 顶点烘焙 AO/曲率磨损',
    targetSize: 3.3,
    initialSpinY: 0.6,
    normalScale: 0.16,
    color: '#ffb36b',
    tris: 11348,
    verts: 5704,
    materials: 3,
    maps: 9,
    kb: 356.2,
  },
  {
    id: 'he3-cryo-tank',
    file: 'he3-cryo-tank.glb',
    name: '氦-3 低温储罐',
    enName: 'HE-3 CRYO STORAGE TANK',
    desc: '立式低温储罐：铝合金罐体与上下球冠端盖，三道钛 / 铜箍带、三足支腿、顶部阀组手轮与双侧法兰管路。',
    usage: '月面氦-3 采掘基地的低温储存与加注单元。',
    site: '月面工业区储罐带西侧 · 氦-3 低温储罐基座',
    craft: '铝轧制纹 / 钛拉丝 / 铜斑驳 · 球冠端盖 + 环形箍带 · 1024² 贴图组 + 顶点烘焙 AO/凹缝积垢',
    targetSize: 3.5,
    initialSpinY: 0.4,
    normalScale: 0.12,
    color: '#8fe3ff',
    tris: 10408,
    verts: 5236,
    materials: 3,
    maps: 9,
    kb: 291.6,
  },
  {
    id: 'habitat-module',
    file: 'habitat-module.glb',
    name: '月面居住舱',
    enName: 'LUNAR HABITAT MODULE · H-1',
    desc: '横卧圆柱居住舱：四道结构肋与半球封头，顶部出入舱口带手轮，三扇镀膜舷窗，底部滑橇配四组支撑桁架。',
    usage: '月面基地第一批常驻人员居住单元。',
    site: '月面生活区南缘 · 实验居住舱整备坪',
    craft: '红色清漆（clearcoat，橙皮纹 + 细划痕/掉漆）+ 钛 / 铜 / 镀膜玻璃 · 1024² 贴图组 + 顶点烘焙 AO/磨损',
    targetSize: 3.7,
    initialSpinY: -0.5,
    normalScale: 0.06,
    color: '#ff8a70',
    tris: 12688,
    verts: 6380,
    materials: 4,
    maps: 11,
    kb: 342.3,
  },
  {
    id: 'nav-beacon',
    file: 'nav-beacon.glb',
    name: '导航信标塔',
    enName: 'NAVIGATION BEACON TOWER',
    desc: '三足桁架信标塔：三环桅杆托起顶部灯笼，琥珀色灯芯自发光强度 7.0，四根铜质顶针收束塔冠。',
    usage: '月面起降场 / 港区航道的导航标识。',
    site: '月面起降场东南缘 · 夜航引导信标（出生点右后方 8 m）',
    craft: '钛 / 铜双金属 1024² 贴图组 + 自发光灯芯（KHR emissive_strength 7）· 顶点烘焙 AO/凸棱磨损',
    targetSize: 3.6,
    initialSpinY: 0.25,
    normalScale: 0.1,
    color: '#ffb04a',
    tris: 6376,
    verts: 3222,
    materials: 3,
    maps: 9,
    kb: 220.3,
  },
]

export const GALLERY_TOTAL_TRIS = GALLERY_ASSETS.reduce((n, a) => n + a.tris, 0)

/**
 * 展示馆全景默认机位（阶段 AG）：App.tsx 的 SceneCanvas 与 GalleryFocusRig 共用同一组常量，
 * 特写巡检「退出」时相机回到这里，再把控制权交还 OrbitControls。
 */
export const GALLERY_CAM_HOME: [number, number, number] = [0, 4.9, 15.2]
export const GALLERY_LOOK_HOME: [number, number, number] = [0, 2.1, 0]