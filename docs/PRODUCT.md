# 产品说明 · 《移山计划 · 地月方舟》

> 对应代码：`src/`（Vite + React 19 + R3F）；玩法数值单一事实源：`src/game/constants.ts`。
> 文档定位：给新加入的开发者 / 美术 / 测试快速理解「这是什么游戏、玩家在做什么、系统边界在哪」。

## 一句话

在太阳氦闪倒计时下，扮演 UEG 地月方舟工程总指挥：先以月球为跳板建成氦-3 产业链，再在地球建起一万二千台行星发动机，把地球推离太阳、驶向比邻星。

## 体验支柱

1. **硬科幻工程感**：重工业冷蓝 HUD、等宽数字遥测、所有建造都有真实流程（摆位 → 多阶段施工 → 停摆/受损/维修 → 升级/拆除）。
2. **地月双星经营**：月球负责氦-3 / 水冰 / 合金，地球负责总推力与万机点火；两套资源通过地月物流闭环。
3. **《流浪地球》标志画面**：冰封昼面地球 + 2000+ 真实落在大陆上的行星发动机蓝白喷流（单 `Points` 着色器）+ 冷蓝星云深空 + 切入地球的深空推近运镜。
4. **可读的战役节奏**：10 章主线（CH.01 月面第一束光 → 刹车时代 → 万机点火 → 启航 → 新家园），穿插突发事件（太阳风暴 / 月震）与可选沙盒。
5. **零门槛启动**：桌面双击即开（桌面快捷方式或 NSIS 安装包），自动存档到本地槽位（schema v3 信封 + 迁移 + 损坏隔离）。

## 核心循环

1. **建造**：选择蓝图 → 在月面/地球放置 → 多阶段施工消耗合金/组件 → 完工。
2. **运转**：Worker tick 按 1 游戏天 = 2 现实秒（速度档 暂停 / 1× / 2× / 4×）结算 7 种资源：
   `power / he3 / water / alloy / components / crew / credits`。
3. **故障与维修**：事件（太阳风暴、月震等）或超载导致设施停摆/受损 → 消耗组件/信用点应急维修或计划维修。
4. **推进章节**：完成章节目标 → 触发电影化演出（首座发动机点火、万机点火、地球停转、启航）→ 解锁巨构（L1）/奇观（L2）。
5. **存档与离线结算**：关游戏后回来有离线结算报告。

## 视图与场景

| 视图 `view` | 场景 | 说明 |
| --- | --- | --- |
| `game` + `planet: 'luna'` | `LunaScene` | 月面基地经营（默认开局），可 V 切入第一人称行走（WALK） |
| `game` + `planet: 'earth'` | `EarthScene` | 地球宏观俯瞰：万机喷流、轨道环、太空电梯、卫星、领航员号；切入时播放深空推近运镜 |
| `port` | `PortScene` | 地球港区 1:1 海边发射场，只有玩家视角 |
| `station` | `StationInterior` | 空间站室内 |
| `polar` | `PolarOutpost` | 极地前哨 |
| `showroom` / `nasa` | `ModelShowroom` / `NasaShowroom` | 3D 模型展示间（工具入口） |

相机/输入所有权由纯函数状态机 `src/game/viewMachine.ts` 管理（ORBIT / TRANSITION / WALK 三态 + M1 互斥门），所有场景与 HUD 只读 store，不各自维护相机真相。

## 关键系统边界

- **纯逻辑**：`src/game/**` 全为纯函数（tick / 章节 / 事件 / 物流 / 数值 / 状态机），不 import DOM / React / three，可单测、可迁移 Tauri。
- **状态**：`src/store/useStore.ts` 是唯一事实源（facade + worldSlice / sessionSlice / saveSlice），组件用细粒度 selector 订阅。
- **持久化**：`src/persistence/**` 负责 schema 版本、迁移、损坏 `.bak` 隔离、prestop 备份、导入导出与离线结算。
- **渲染**：`src/three/**` 仅用 React Three Fiber 声明式写法；大量同类对象用 `Points` / `InstancedMesh`。
- **UI**：`src/ui/**` 只使用 Tailwind class + `src/index.css` 的语义 token 与 `.holo-panel` 等工具类，图标全部走 `src/ui/icons.tsx`。

## 平台与运行

- 开发：`npm run dev`（端口 5190，strictPort）；构建：`npm run build`（`tsc -b && vite build`）。
- Web 产物：`dist/` 静态包；桌面产物：Tauri 2 + WebView2，资源随 `frontendDist` 内嵌。
- 质量门禁：`npm run ci`（strict TS + ESLint + 覆盖率 + build）、`npm run test:e2e`、`npm run test:prod`、`npm run test:settings`（设置/暂停/ESC/偏好持久化/HUD 与 7 视图无头验收，29 项断言）；完整玩家链路见 `README.md`。

## 不做什么

- 不引入原生 three.js 命令式场景代码；不引入 CSS Module / styled-components；不把玩法逻辑写进组件。
- 当前不引入服务端、账号、云存档或联机；桌面游戏进度存档使用本机 AppData 文件仓库（纯本地、原子写入）。