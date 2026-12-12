# GitHub 参考项目调研（earthgame）

> 调研时间：2026-10-10。用途：为《移山计划 · 地月方舟》提供可直接借鉴的开源实现。
> 原则：借鉴架构与技术方案，不抄素材与商标；商业游戏只参考玩法设计。

## 一、建造系统 / 城市模拟（核心参考）

### 1. hexianWeb/CubeCity ⭐ 最直接参考
- 地址：https://github.com/hexianWeb/CubeCity
- 技术：Vue3 + Three.js + Pinia + Vite
- 看点：
  - 建筑放置 / 移动 / 拆除，网格吸附，住宅(R)/商业(C)/工业(I)分区；
  - **架构与本项目几乎同构**：Pinia 元数据（事实源）→ City 按网格实例化 → Tile 生成地形并挂载建筑 → Building 初始化模型与状态特效；
  - 经济系统：建筑自动产出资源；
  - 全部建筑低多边形方块风，性能好（InstancedMesh 思路）。
- 借鉴：Zustand 事实源 + 网格地块(Tile) + 建筑实体的三层接线；放置预览/拆除流程。

### 2. lo-th/3d.city
- 地址：https://github.com/lo-th/3d.city
- 技术：Three.js（WebGL2/WebGPU）+ micropolisJS（开源 SimCity 模拟引擎）
- 看点：**模拟逻辑跑在独立 Web Worker，渲染与结算彻底分离**；自定义 shader、纹理、3D 模型。
- 借鉴：本项目 `src/game/` 纯逻辑层 + Worker 时间推进结算（月昼月夜/资源 tick 不卡渲染）。

### 3. ch-bas/threejs-sims-house-builder
- 地址：https://github.com/ch-bas/threejs-sims-house-builder
- 看点：**67 个建筑部件全部程序化几何生成（无 gltf/obj 文件）**、昼夜循环、行走模式。
- 借鉴：行星发动机、穹顶、电梯基站等异形巨构用程序化几何体拼装，零美术资产依赖，符合"建筑霸气但可快速量产"。

### 4. Damon-Liu-code/3D-building-block-simulator
- 地址：https://github.com/Damon-Liu-code/3D-building-block-simulator
- 看点：3D 积木搭建器，物理引擎 + 拖拽交互 + 空间索引。
- 借鉴：拖拽放置的空间索引/碰撞检测、ghost 预览。

## 二、程序化地形 / 行星渲染

### 5. FunSoftWareTechologies/PlanetTechJS ⭐ 月面地形核心
- 看点：vanilla three.js 程序化行星库：GLSL 噪声、地形编辑器、**大气散射 shader、水力侵蚀**、程序化纹理。
- 借鉴：月面陨石坑地形（噪声 + 陨石坑凹陷叠加）、地球大气边缘、顶点位移。

### 6. IceCreamYou/THREE.Terrain
- 地址：https://github.com/IceCreamYou/THREE.Terrain
- 看点：程序化地形引擎，**按高程/坡度/纬度自动分配材质**。
- 借鉴：月面极区（亮白水冰）/ 月海（暗色平原）/ 高地（亮灰粗糙）分区材质。

### 7. N3rson/Solar-System-3D
- 地址：https://github.com/N3rson/Solar-System-3D
- 看点：Vite + Three.js 太阳系交互模拟，工程结构干净。

### 8. 3dsolarsystem.online（作者论坛帖含技术拆解）
- 看点：GEBCO 高程图做地球顶点位移（轮廓级起伏，非贴图假象）、60FPS 写实 GLSL。
- 借鉴：地球近景地形真实感；本项目 solar-atlas-react 已有 4K bump 方案可直接移植。

## 三、玩法设计参考（商业游戏，只借设计不抄代码）

| 游戏 | 借鉴点 |
|---|---|
| **戴森球计划**（Dyson Sphere Program） | 跨星球物流、巨构分阶段建造、生产链布局、尺度拉升的震撼感 |
| **火星求生**（Surviving Mars） | 外星殖民地经营范本：穹顶、无人机、资源链、探索异常、灾难 |
| **Stardeus** | 太空殖民地：自动化、无人机建造、事件叙事 |
| **Helixteus 3** | 单星球起步 → 多星球 → 戴森巨构的成长曲线 |
| **Stellaris 轨道环 DLC** | 行星轨道环的视觉与功能定位 |
| **Space Company**（网页增量） | 戴森环/戴森云分段落建造的网页游戏表达 |
| **流浪地球 1/2（电影）** | 行星发动机、赤道转向机、太空电梯、天枢站、数字生命、UEG 视觉体系 |
| **The Earth Migration Project（抖音 Opus 演示）** | 全息指令舱 HUD、章节叙事、点击结构飞近、推力/轨道/电梯面板 |

## 四、可直接复用的本项目自有资产（solar-atlas-react）

- 4K 青蓝地球昼面 / 4K 夜灯 / 4K 云层 / 高程 bump / 粗糙度 / Fresnel 大气 shader；
- 写实月球贴图（planets/ 目录）；
- Stars 星空、纯色深空背景方案；
- Tailwind 玻璃拟态全息面板样式；
- R3F 相机 goals 飞近动画、OrbitControls 配置、Zustand 视图状态模式。

## 五、技术结论

1. 架构照 CubeCity 的"store 事实源 → 网格实例化 → 实体挂载"，模拟结算照 3d.city 进 Worker；
2. 月面/地球地形用 PlanetTechJS 思路（GLSL 噪声 + 顶点位移 + 高程分区材质），自有 4K 贴图兜底写实度；
3. 巨构建筑全部程序化几何（Sims-builder 路线），配合 Bloom 后期实现等离子光柱/灯带；
4. 渲染红线：建筑实体用 InstancedMesh / 共享几何体，光柱/粒子用对象池，目标同屏 5000+ 建筑点 60FPS。
