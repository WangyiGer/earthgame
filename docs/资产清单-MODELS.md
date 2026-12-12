# 资产清单 · MODELS（2026-10-31 盘点）

> 建模方针（用户 2026-10-31 指示）：**停止自制，新模型一律外部下载**（NASA 公共领域 / 开源免费库）。
> 本清单为全部 3D 资产的登记总表：所在目录、接线状态、来源、用途。

## 一、游戏建筑成品（24/24 全 GLB，public/models/SM_*.glb）

全部由电影还原工坊 Blender 管线产出（PROGRESS §15–41），材质前缀缩写见各文件，均经 `GlbArkFactory`/专用 Ark 接入 `MODEL_MAP`。

| 分组 | 模型 |
|---|---|
| 月球 L0（7） | SolarBlanket 太阳能毯 / BatteryBank 蓄电池 / HabitatModule 居住舱★样板 / IceDrill 冰钻机 / RegolithPrinter 打印站 / StorageDepot 仓储舱 / DampenerBase 减震基座 |
| 月球 L1（6） | He3Excavator 斗轮采矿场 / MagnetShield 磁层护盾 / FusionTokamak 托卡马克 / MassDriver 质量加速器 / LunarShipyard 月面船坞 |
| 月球 L2（3） | DomeCity 永昼穹顶 / SuperconductorLoop 超导环线 / LunaEngine 护航发动机 |
| 地球（9） | UndercityGate 地下城 / EarthFusionPlant 聚变堆 / AlloyWorks 冶炼带 / ComponentPlant 组件工厂 / CoolingTowers 散热塔 / PlanetaryEngine 行星发动机★GLB / SteeringEngine 转向机 / SpaceElevator 太空电梯★GLB / OrbitalRing 轨道环 |
| 轨道（1） | NavigatorStation 领航员号方舟★GLB |
| 其他 | SpaceElevator_trimesh_v1（v1 存档，未引用） |

## 二、武器/单位包（7，public/models/SM_*.glb，并行会话产出）

Carrier 运载车 / Drone 无人机 / Exoskeleton 外骨骼 / GatlingGun 机枪 / MissilePod 导弹舱 / RailGun 轨道炮 / Turret 炮塔

## 三、NASA 高保真库（21，public/models/nasa-hires/，展示间「高保真」分组）

已注册 19：crawler 履带运输车 / sev 探索车 / rassor 采矿机器人（黄黑保涂装）/ base-station 基站 / hdu-part1/2 居住舱主体+舱段 / vab 装配大楼 / gantry 发射塔 / mobile-launcher 移动发射台 / dish70m 70m 天线 / dish-tall 高轨天线 / shuttle 航天飞机 / saturnv 土星五号（冰霜）/ solar-sail 太阳帆 / canadarm 机械臂（关节电机+警示）/ perseverance 毅力号 / ingenuity 机智号 / viking 维京号 / radome 雷达罩
**未注册 2**：dish-post 立柱天线 / dish-turntable 转台天线（文件完好，待注册）
全部已完成《流浪地球》做旧两轮（§30/31/39）；改前原件备份 `reference-models/pre-grime-20261025/`（17）与 `orig-nasa-hires/`

## 四、NASA 原始库（16，public/models/nasa/，NASA 展示间分组）

已注册 16：iss-b 完整国际空间站 / iss-a 低模 / gateway 月球门户 / apollo-lunar-module 登月舱 / astronaut EMU 宇航服 / robonaut2 机器人 / tether 系绳 / **mir 和平号** / **skylab 天空实验室** / **apollo-soyuz 阿波罗-联盟** / **lro 月球勘测轨道器** / **spacesuit-gemini/mark3/z2 三套宇航服** / **hubble 哈勃望远镜**（webp→PNG 修复）/ **gemini 双子座飞船**（粗体=2026-10-31 新接线/新下载）
已下载未注册 0。唯一已知瑕疵：快速切换时 ISS 贴图异步解码报 9 条 console 噪音（渲染正常，自动测试假象）

## 五、下载通道与候选（外部下载标准流程）

- 通道：`reference-models/nasa-git`（sparse clone）+ gh-proxy 镜像（ghproxy.net/gh-proxy.com/ghfast.top 拼 raw URL 前缀）；glb 直下 → `.tmp/downloads/<名>/` 隔离 → inspect 检验 → 入库注册
- **待办**：SLS Block 1（.7z.001+002，本机无 7z，待装 7-Zip 后解压转 GLB）
- 仓库内候选（按需）：Curiosity Rover / InSight Lander / Atlas-Mercury 复古舱 / Chandra 望远镜
- 注意：老模型多为 .blend/.fbx/.obj，需 Blender 5.2.2 转换；webp 贴图损坏件走 `scripts/webp2png.mjs` + `glb-tex.mjs patch` 修复

## 六、盘点结论

- **游戏所需建筑 24/24 全部成品**，无缺口；武器包 7 件齐
- 外部库合计 **58 个 GLB 资产**（33 建筑成品 + 21 高保真 + 16 NASA 原始，去重后）
- 建模无需再自制；后续新需求按本清单第五节流程外部下载

## 七、P1 裁决增补（2026-11-27，交叉审计 P1-9/10/11 · G15/G16/G17）

> 细则与回滚条件见 `docs/P1资产裁决-20261127.md`。本轮只登记定性，不新增美术资产、不改渲染主链。

### 7.1 死配置 Ark / 旧 GLB（归档回滚件，勿挂回主链；P1-9）

| Ark 工厂 | 旧 GLB | 主链现状 | 审计 # | 裁决 |
|---|---|---|---|---|
| `SolarArk`（`WorkshopArks.tsx:161`） | `SM_SolarBlanket.glb` | `luna_solar` → 程序化 `SolarBlanketArkRef` | G15 | 归档保留，勿挂回 |
| `PrinterArk`（`WorkshopArks.tsx:162`） | `SM_RegolithPrinter.glb` | `luna_printer` → movie 高模 `MovieRegolithPrinterArk` | G16 | 归档保留，勿挂回 |
| `DampenerArk`（`WorkshopArks.tsx:164`） | `SM_DampenerBase.glb` | `luna_dampener` → movie 高模 `MovieDampenerBaseArk` | G17 | 归档保留，勿挂回 |

### 7.2 展厅武器 / 载具（P1-10，登记于 `weapon-assets.ts` / `vehicle-assets.ts`）

| id | GLB | 定性 | 备注 |
|---|---|---|---|
| `weapon:drone` | `SM_Drone.glb` | 留展厅 | 主链 0 引用 |
| `weapon:gatling` | `SM_GatlingGun.glb` | 留展厅 | 主链 0 引用 |
| `weapon:exoskeleton` | `SM_Exoskeleton.glb` | 留展厅 | 主链 0 引用 |
| `weapon:missilepod` | `SM_MissilePod.glb` | 留展厅 | 主链 0 引用 |
| `weapon:railgun` | `SM_RailGun.glb` | 留展厅 | 主链 0 引用 |
| `weapon:turret` | `SM_Turret.glb` | **已接主链**（`CiwsTurretArk` / `luna_turret`） | 展厅为同 GLB 第二用途，双用途登记 |
| `weapon:carrier` | `SM_Carrier.glb` | 留展厅 | 矿区 `CarrierRig` 走程序化 `MiningHauler`，未挂该 GLB |
| `vehicle:space_mining_truck` | 无 GLB（程序化 `MiningHauler`） | 留展厅（程序化件元数据） | `vehicle-assets.ts` 仅登记 id/名称；展厅渲染程序化件，不补 GLB 字段 |

### 7.3 纯程序化 / kitbash 建造位（无专属 GLB，P1-11，组件均在 `FrontierArks.tsx`）

| defId | 程序化组件 | 备注 |
|---|---|---|
| `luna_solar` | `SolarBlanketArkRef` | 保留程序化口径 |
| `luna_he3_refinery` | `He3RefineryArk`（兜底） | live 已被 u03 用户高模接管，高模关闭时回落程序化 |
| `luna_drone` | `InterceptorBayArkRef` | 保留程序化口径 |
| `luna_substation` | `SubstationRelayArkRef` | 保留程序化口径 |
| `earth_proxima_base` | `ProximaBaseArkRef` | 远景 kitbash 口径 |
| `earth_proxima_array` | `FusionArrayArkRef` | 远景 kitbash 口径 |
| `proxima_gateway` | `GatewayArk` | 远景 kitbash 口径 |
