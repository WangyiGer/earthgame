# 移山计划 · 地月方舟

一款以「地月工业链 + 行星发动机」为题材的 3D 建造经营叙事游戏（Web / Tauri 桌面端）。
玩家从月面基地起步，建立地月物流、点燃行星发动机、让地球停转、最终驾方舟启航。

> 当前版本：**0.1.0 可玩桌面版**。已完成 10 章战役、地月物流、建造经营、失败/结局、港区与空间站流程，并通过生产构建和浏览器全链路验收。
> 最新桌面封版：**2026-12-24 阶段 DA**（耗料发电原子结算、受损节点一致性、幽灵维修净化与维修/拆除资金链路加固，便携 `earthgame.exe` sha256 前 8 位 `4c824e48`）。
> 发布说明见 `docs/RELEASE-0.1.0-desktop.md`，开发记录见 `PROGRESS.md`。

## 技术栈

- Vite + React 19 + TypeScript
- 3D：Three.js + @react-three/fiber + @react-three/drei（声明式 R3F，大量同类对象用 Points/InstancedMesh）
- 样式：Tailwind CSS v4；动效：framer-motion；状态：zustand
- 游戏逻辑：`src/game/` 纯函数（不 import DOM/React/three），唯一事实源 `src/store/useStore.ts`
- 桌面化：Tauri（`src-tauri/`）

## 快速开始

```bash
npm install
npm run dev        # http://localhost:5190（strictPort）
npm run build      # tsc -b && vite build
npm test           # vitest 核心纯函数单测（78 文件 / 792 用例）
npm run test:e2e   # Playwright 启动/进入游戏冒烟
npm run test:prod  # 生产包标题屏 → 开始远征冒烟（自动启动 preview）
npm run test:settings # 设置/暂停/ESC/HUD/多视图无头交互验收（29 项断言，自动起停 preview）
npm run test:ct       # 阶段 CT 专项无头门禁（真暂停/隐藏节能/分组音量灵敏度/多槽存档导入导出，16 项断言）
npm run test:cu       # 阶段 CU 存档安全专项门禁（防回冲/覆盖确认与撤销/跨槽载入/恶意 JSON 清洗，13 项断言）
npm run test:cv       # 阶段 CV 跨会话状态/坏结局重试/启动遮罩与 HUD 叠字门禁（17 项断言）
npm run test:cw       # 阶段 CW 离线事件纯净性/非空槽覆盖确认与恢复/坏结局标题自救门禁（18 项断言）
npm run test:cx       # 阶段 CX 读档防毁档/嵌套深度清洗/压力跨会话清零门禁（15 项断言）
npm run test:cy       # 阶段 CY 离线事件时间锚点/检查点防毁档自愈/备份写队列与信封元数据门禁（16 项断言）
npm run test:cz       # 阶段 CZ 建造队列维修优先级/工位口径统一/非有限拒放与读档工地闭环门禁（15 项断言）
npm run test:da       # 阶段 DA 耗料发电原子结算/受损节点一致性与维修拆除资金链路门禁（22 项断言）
npm run test:offline  # 零外网拦截 + 本地 Draco WASM 真实解码门禁（7 项断言，自动起停 preview）
```

> 仓库已内置 `public/models` 全部 **241 个 GLB**（789.9 MiB，约 0.77 GiB），clone 后不需要再单独下载模型；
> 阶段 CS-A 已将 22 项零引用死资产（193.86 MiB）可逆移出仓库（清单说明见 `public/models/ph-industrial/CREDITS.md`），首次 clone / 构建更快。

开发工具（模型展示间 / NASA 馆 / 无限资源）默认**不**出现在正式 HUD，
仅 `?tools=1`（或 dev 构建）启用，见 `src/lib/devTools.ts`。

桌面版：Tauri 2 打包，`?view=port` 港区与月面/空间站同在主流程内；
模型单一真源为 `public/models`（241 个 GLB；含 `CREDITS.md` 等清单文件共 251 个文件 / 793.2 MiB），dev 与 build 都读这里。
安装包与打包参数见 `README-desktop.md`。

## 操作说明

| 输入 | 作用 |
| --- | --- |
| 鼠标拖拽 / 滚轮 | 轨道视角旋转 / 缩放 |
| 点击地面 | 建造模式下放置选中设施 |
| 右键 / ESC | 取消建造模式；ESC 分层处理：先关弹窗 / 取消蓝图或选中 → 再进入暂停 |
| 点击设施 | 打开设施面板（升级/紧急维修/计划维修/拆除/聚焦） |
| WASD / 鼠标 | 第一人称行走 / 视角（WALK 模式） |
| E | 交互（登舰 / 气闸 / 电梯） |
| Tab | 展开 / 收起基地小地图 |
| M | 宏观规划 ↔ 第一人称切换 |
| 暂停后点击画面 / 「继续游戏」 | 重新锁定鼠标并恢复游戏（避免 ESC 后立即重锁触发浏览器指针锁安全冷却回弹） |
| 空格 / 1 / 2 / 4 | 时间暂停 / 1× / 2× / 4× |
| 顶栏「⚓ 港区」或 `?view=port` | 进入地球港区独立视图（可切 1:1 步行进入港区） |
| 港区 E | 发射工位 10 m 内启动/中止 20 秒发射时序；升降梯旁返回轨道 |

玩法要点：
- **空间博弈**：光伏贴工业、打印贴矿有邻接加成；工业远距电源输电效率衰减，可建变电站延伸；月尘区/陨石坑禁建。
- **失败压力**：断供→降效→停摆→损毁（维修变必需，计划维修便宜但占工期/施工队，紧急维修即时但昂贵）；月尘沉积需吹扫；士气影响产能，可加班/撤离/牺牲取舍；停转窗口方舟未完工→坏结局（可读档）。
- **叙事**：三角色电台（林晚/陈屿/苏茉）每章多句轮播；两难选择有永久后果与回响。

## 目录结构

```
src/
  game/      纯函数逻辑：engine/objectives/events/constants/stationLayout/physics…
  store/     zustand 唯一事实源 useStore.ts
  three/     R3F 场景：月面/地球/空间站/火箭/展示间 + models/ 资产包装
  ui/        Tailwind HUD 与面板
  audio/     WebAudio 音效/环境声/总线（ui/world/alert/ambience + ducking）
public/
  textures/  贴图（NASA / three.js 官方科学素材优先）
  models/    GLB 资产
  audio/     CC0 音效（见 LICENSE-CC0.txt）
scripts/     Playwright e2e / 全链路验收 / 生产包冒烟 / 截图留档
docs/        GDD / 玩法设计 / 评审与验收
```

## 测试与验收

- 单测：`npm test`（vitest，`src/**/*.test.ts`，核心纯函数门禁）
- 启动冒烟：`npm run test:e2e`（Playwright + 系统 Edge）
- 完整玩家链路：`npm run dev` 后执行 `node scripts/visual/check-fullchain.mjs`
- 事件/结局链路：`npm run dev` 后执行 `node scripts/visual/check-gameplay-chains.mjs`
- 生产包冒烟：`npm run test:prod`（自动启动/关闭 `vite preview`）
- 设置 / 暂停 / ESC / HUD 与多视图无头验收：`npm run test:settings`（29 项断言，自动起停 `vite preview` 并清理端口）
- 阶段 CT 专项（真暂停、后台隐藏节能、分组音量与鼠标灵敏度、多槽存档隔离与 JSON 导入导出）：`npm run test:ct`（16 项断言）
- 阶段 CU 存档安全专项（覆盖二次确认与 `.prev` 撤销回滚、导入当前槽防回冲自动载入、游戏内跨槽载入、外部 JSON 白名单清洗）：`npm run test:cu`（13 项断言）
- 阶段 CV 跨会话一致性与检查点重试专项（统一瞬态基线、读档代际防迟到覆盖、检查点恢复写锁防回冲、暂停返回标题兜底保存、启动遮罩与字幕/告警防叠字）：`npm run test:cv`（17 项断言）
- 阶段 CW 离线结算与自救闭环专项（离线不关闭事件开关/不抹除活动事件、prestop 恢复跳过离线暗推、坏结局跳过离线且无幽灵报告、离线报告不被暂停菜单盖死、非空槽开局覆盖确认与 `.prev` 恢复、标题屏坏结局标识与本槽 prestop 一键自救）：`npm run test:cw`（18 项断言）
- 离线自足与本地 Draco 解码：`npm run test:offline`（拦截全部外网请求，验证本地 `/draco/` WASM 解码与零外网依赖）
- 覆盖率：`npm run test:coverage`（统计口径为 `src/game/`）
- 截图与报告：`screenshots/`；进度与验收：`PROGRESS.md`

## 资产与许可

- 代码许可见仓库根目录（如未附 LICENSE，默认保留所有权利）。
- 第三方音效为 CC0（`public/audio/LICENSE-CC0.txt`）；NASA 素材为公有领域。
- 本作为**个人自用**作品，不商业发行；《流浪地球》相关叙事母题为同人致敬口径，无商业化 IP 顾虑（用户 2026-11-18 确认）。若未来转向商业发行，需另行完成 IP 授权或原创化改造。

## 工程门禁（现状）

- TypeScript `strict: true` 全量开启，0 错。
- ESLint 0 error / 0 warning；`npm run lint` / `npm run ci`。
- 单测 **70 个文件 / 714 条用例**（较 CV 68/702 净增 2 文件 +12 用例，100% 通过；阶段 CS 覆盖率为语句 94.25% / 分支 86.45% / 函数 98.08% / 行 97.00%，口径统计 `src/game/`）。
- 浏览器全链路 **47/47**，事件/两难/结局/电梯链路 **30/30**，控制台 0 报错；`npm run test:settings` **29/29**（设置/暂停/ESC/偏好持久化/HUD 与 7 视图资源零 404）。
- 阶段 CT 专项：`npm run test:ct` **16/16**、`npm run test:offline` **7/7**（零外网请求、本地 Draco WASM 实解码通过）；「模拟已暂停」期间 speed=1 也不推进游戏 day。
- 阶段 CU 专项：`npm run test:cu` **13/13**（导入当前槽防自动存档回冲、覆盖确认前不落盘与 `.prev` 撤销、游戏内跨槽载入互不污染、恶意 JSON 字段与 `1e999` 注入清洗），Rust 存储原子写防丢档单测 **5/5**。
- 阶段 CV 专项：`npm run test:cv` **17/17**（跨会话瞬态清零、读档代际作废与写锁防回冲、坏结局检查点恢复跨周期稳定、暂停返回标题零丢进度、启动遮罩 13% 卡死根治、字幕连切不叠字、非 WALK 告警零重复零压字）。
- 阶段 CW 专项：`npm run test:cw` **18/18**（离线 2h 战役档 `eventsEnabled` 与活动事件快照完整保留、20–40 分钟前 prestop 恢复精确回到快照天数零离线暗推、坏结局主档离线不推进且无幽灵离线报告压屏、离线报告展示期间指针锁与暂停菜单双让位、非空槽覆盖二次确认与 `.prev` 精确撤销、标题屏坏结局标识与本槽检查点直恢不跨槽）；关联回归 `test:cv` 17/17、`test:cu` 13/13、`test:ct` 16/16、`test:settings` 29/29、`test:offline` 7/7、`test:prod` 全部通过。
- CI：`.github/workflows/ci.yml`（浅克隆 fetch-depth 1 + timeout 20m；typecheck + lint + 单测覆盖 + build，去除重复二次构建）。
- 桌面构建与校验和：`README-desktop.md` / `docs/RELEASE-0.1.0-desktop.md`。

## 已完成里程碑（路线图 M0–M6）

- M0 基线封存（性能基线/存档夹具/视觉锚点/文档归档）。
- M1 失败状态：断供链/月尘/士气/坏结局 + 三级预警 + 存档迁移 + 计划/紧急双维修；§286 起坏结局为**驻留终局屏**，带 CH.5 停转前检查点重试。
- M2 空间约束：禁建区硬约束 + 簇加成 + 变电站可投资。
- M3 美术统一：材质库 + 月壤碎屑(InstancedMesh) + 火箭姿态灯。
- M4 资产/性能：opt 模型已 meshopt 压缩；LOD/Instancing 在位；复测无退化。
- M5 叙事：8–10 章计划 + 台词≥60（每章每角色≥2）+ 压力/回响第二拍。
- M6 封版验收：全量回归 + 性能复测 + README 操作说明。

## 已知限制

- 桌面游戏进度存档写入 AppData 独立文件仓库（`saves/`，首次启动自动迁移 WebView localStorage 旧档且不覆盖已有文件存档）；港区施工标记、音频静音等偏好键仍存于 localStorage。
- 美术仍含程序化成分，角色动画管线待补；音频以合成 + CC0 采样为主。
- 资产已 meshopt 压缩，KTX2 贴图转码与流式加载为后续优化方向。
- NSIS 安装包约 751 MiB；需要预留足够磁盘空间。
