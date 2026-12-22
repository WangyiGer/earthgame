# 移山计划 · 地月方舟 — 桌面版 0.1.0 发布说明

> **封版备注（2026-12-22）**：本文件是 2026-12-12 的 0.1.0 首次发布说明（NSIS 安装包形态），历史保留。最终封版交付形态为「内嵌 dist 的 `earthgame.exe` → `%LOCALAPPDATA%\EarthGame\earthgame.exe`」，重建与验收记录见 `PROGRESS.md` §313 / §314 与 `README-desktop.md`。阶段 CP（§314）已按同一份 dist 重打 NSIS 安装包：`D:\earthgame-cargo-target\release\bundle\nsis\EarthGame_0.1.0_x64-setup.exe`（787,593,405 B / 751.11 MiB，sha256 `B6EC62C8…22D99`），exe 同步更新为 790,757,888 B（sha256 `9E688C08…FC3DEB`）。阶段 CQ（§315）修掉站内准星面板两处小瑕（长英文副标题截断、常驻键位提示压面板）后按同一命令再次重打：NSIS `EarthGame_0.1.0_x64-setup.exe`（787,449,281 B / 750.97 MiB，sha256 `480C9031…2406F`），exe 790,757,888 B（sha256 `5F5E98A0…73328F`），已覆盖 `%LOCALAPPDATA%\EarthGame\earthgame.exe` 并通过生产包无头冒烟（fps 173、0 报错）。

署名：WangyiGer ｜ 构建日期：2026-12-12

## 一、交付物

| 项 | 值 |
| --- | --- |
| 安装包 | `EarthGame_0.1.0_x64-setup.exe`（NSIS，单文件，735.3 MB，sha256 `B212344A…787AAD`） |
| 运行形态 | Tauri 2 + WebView2 桌面窗口（不再受浏览器标签页的显存/后台降频限制） |
| 目标平台 | Windows 10/11 x64 |
| 安装模式 | 当前用户（`currentUser`，无需管理员） |
| 前端资源 | 随包内嵌（`frontendDist: ../dist`），离线可玩，无服务端依赖 |

## 二、相对浏览器版的关键差异

1. **进程独立**：WebView2 以独立窗口进程运行，关闭浏览器标签、后台降频、多标签争抢 GPU 都不再影响帧率。
2. **资源本地化**：990 MB 模型、45 MB 贴图、0.5 MB 音频、Draco 解码器与 `terrain_core.wasm` 全部走 `tauri://localhost` 本地协议，首屏不再受网络抖动影响。
3. **无 CORS 限制**：`/models/*.glb`、`/wasm/*.wasm` 直接读本地文件，省掉浏览器对大文件的 Range 限流。
4. **窗口与生命周期可控**：关闭即退出，不残留后台进程；后续可接托盘、开机自启、全屏独占。

## 三、本次包含的内容（可玩范围）

- **标题屏**：移山计划主视觉 + 任务控制台，进入「开始远征」。
- **月面第一人称场**：地表高度场（Rust `terrain-core` SDF chunk mesher）、太阳方向光照、地球悬挂、火箭/轮式机械/太阳能帆/建材堆等静态设施。
- **挖掘系统**：F 键在挖掘区内逐块开挖（`carve_sphere` + 每 0.3 s 一次），碎块物理弹出、尘土粒子、脚印贴花。
- **领航员空间站内场**：环形舱段、廊桥、气闸舱门、地板/顶棚套件、舱内灯带。
- **地球轨道视图**：地球夜景 4K 贴图 + 大气辉光 + 地球侧集群（四环 / 双环 / 轨道港 / 发射基地 / 空间站 / 工业基地 6 个展示模型）。
- **月面港区**：10 类 `SM_Port*` 建筑（塔架/穹顶/机库/储罐/棚架/坪/气闸）+ 海面/海堤/远景剪影 + 质量驱动器轨道 + 矿运车 + 坪面偏导器与脐带臂 + 20 s 发射时序（摆臂撤收 → 点火 → 离台 → 升空）。
- **港区观察视图（新增）**：主界面顶栏「⚓ 港区」或 `?view=port` 直接进入；轨道相机环绕海边发射场，可一键播放/中止 20 s 发射时序，零页面报错。
- **港区第一人称步行（新增）**：视图内点「🚶 步行进入港区」进入 1:1 米制 WALK，WASD 移动、Shift 疾行、空格跳跃；走到发射工位按 E 播发射时序（左下 PORT BEARING 实时给「升降梯 / 发射工位」方位与距离），在升降梯按 E 退回轨道。无头回归：准星 / 方位 HUD / 交互提示 / T+9 s 点火面板均正常，0 报错。
- **模型展示间**：51 个已重铸材质的 GLB + hires/weapon/demo 三套展示分支，支持旋转、缩放、拟合视图；`demo:*` 6 条走程序化缩比模型，不再崩。

## 四、材质与视觉口径

- UEG 白橙工业风：冷白装甲 `#c6ccd3`、橙 `#d9622c`、冷灰 `#98a1a9`、脏污与烧蚀烘焙。
- 51 个 GLB 已完成材质重铸 + 脏污贴图烘焙（金属度/粗糙度/法线统一到 PBR 口径），目标是贴近《流浪地球》原片的"用过很久的重工业"观感，而非崭新玩具感。
- 未完成：单材质图集模型（`SM_NavigatorStationHigh`、`SM_IndustrialBaseHigh`）图集未重绘；装甲分缝、铆钉焊缝、喷字标签尚未逐件制作。

## 五、操作

| 输入 | 行为 |
| --- | --- |
| `W A S D` | 平移 |
| 鼠标拖动 | 视角 |
| `Shift` | 加速 |
| `F` | 挖掘（需在挖掘区、朝向地面） |
| `E` | 交互（升降梯 / 发射台） |
| `V` | 轨道 ↔ 第一人称切换（港区视图内生效） |
| `Esc` | 暂停菜单（含星球切换）；WALK 下先退回轨道 |

## 六、已知限制（如实说明）

1. **安装包未在真机点开验收**（本轮禁止接管桌面）：WebView2 运行时缺失时的引导页、首次启动窗口尺寸、内嵌资源路径均只做了构建级与无头浏览器级验证。
2. 安装包为"全量资源"版本（约 735 MB）；可裁剪至约 300 MB，代价是贴图分辨率与模型 LOD 降级。
3. 港区步行与站内场已过类型 + 无头交互级验证（准星/方位 HUD/E 点火/发射面板计时），但**没有真人手感调优**（步速 4.0 m/s、眼高 1.65 m 为初值）；挖掘链路无头环境下只能验证 `window.__digChunk` 挂载；港区远景仍有个别大面积楔形剪影待定位。
4. `npm test` 全量用例（162 条）本轮未跑，仅跑通 `tsc -b` 与 `vite build`。

## 七、构建复现

```powershell
# 1) 前端
cd C:\earthgame-app
$env:PATH = "D:\develop\Node.js;$env:PATH"
node node_modules\vite\bin\vite.js build      # 产物 dist/（注意：会清空 dist，先备份 dist\models）

# 2) 桌面壳（需 VS Build Tools + rust stable-msvc）
powershell -File C:\Users\WYG\DoubaoWork\earthgame-recovery\build-bundle.ps1
# 参数要点：CARGO_BUILD_JOBS=1（>=2 会 LLVM OOM）、CARGO_TARGET_DIR=E:\egt2、
#          lto=false / codegen-units=16 / opt-level=2（开启 lto 会 STACK_BUFFER_OVERRUN）
```

产物路径：`E:\egt2\release\bundle\nsis\EarthGame_0.1.0_x64-setup.exe`
