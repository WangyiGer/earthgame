# 移山计划 · 地月方舟 — 0.1.0 发布说明

> 发布日期：2026-12-23（最新封版增量：2026-12-24 阶段 CV）｜ 平台：Windows 10/11 x64（Tauri 2 + WebView2）
> 状态：可玩封版版本。本文记录当前交付物、复现命令与验收证据；历史构建记录见 `PROGRESS.md` §313–§322。
> **2026-12-24 阶段 CR 增量说明**：便携程序与已安装 `earthgame.exe` 已完成 AppData 文件存档与异步读档收口（见 `PROGRESS.md` §317）；CR 时 NSIS 暂未同步重打，该缺口已在阶段 CS 收口闭环。
> **2026-12-24 阶段 CV 增量说明（最新封版，详见 `PROGRESS.md` §322）**：① **便携 exe（三处）、桌面快捷方式目标与 NSIS 安装包（两处）全部重打为 CV 构建并替换**，与源码全文件 SHA256 同源一致；② **统一会话瞬态基线 `sessionResetPatch`**：返回标题、新开局、继续存档、跨槽载入、检查点重试全部彻底清理镜头过渡、地月转移 `travel`、电梯、月面飞行、舱门、全息台与建造幽灵等跨会话残留，根治残留导致的键鼠被判给 `none/cinematic` 失灵或转移遮罩/幽灵模型复活；③ **读档代际令牌 `loadGeneration` + 写锁全覆盖**：慢 `continueGame` / `loadSlot` / `retryPreStop` 每个异步边界校验代际，`reset`/`startNewGame`/`backToTitle` 立即作废在途读档，`retryPreStop` 补齐 `activeLoadCount` 写锁与写队列屏障，根除坏结局恢复窗口被 5 秒自动存档回冲与并发连点切槽互踩；④ **暂停返回标题零丢进度**：暂停菜单「返回标题」先落盘当前进度再回标题（`PAUSED` 下天数零漂移），坏结局页回标题不写坏结局快照；⑤ **根治返回标题再进游戏偶发 `BootOverlay` 卡 13% 永久遮罩（P1）**：`BootFrameProbe` 改由 React `useEffect([started])` 复位 ref（避免标题屏 R3F `frameloop=never` 停帧导致 ref 残留 `true` 不再打首帧），首帧/首 Mesh 探针幂等补全 `chunkLoadedAt`，`doneCount` 按最高已达成里程碑单调推进；⑥ **实拍复查修掉字幕重影与告警压字**：电台字幕 `AnimatePresence` 改 `mode="wait"`（同屏最多一条字幕），设施精简告警仅在 `cameraMode === 'WALK'` 真正隐藏 `CenterHud` 时挂载（消除非 WALK 双份告警及固定 `top-[132px]` 压住停转窗口预警文字）。新增 `npm run test:cv` 正式门禁（17 项断言，含 `elementsFromPoint` 命中测试与 MutationObserver 并发字幕计数），全量单测 68 文件 / 702 用例全过。
> **2026-12-24 阶段 CU 增量说明（详见 `PROGRESS.md` §321）**：① **便携 exe（三处）、桌面快捷方式目标与 NSIS 安装包（两处）全部重打为 CU 构建并替换**，与源码全文件 SHA256 同源一致；② **修复导入当前槽被 5 秒自动存档回冲的 P0 数据丢失缺陷**：导入当前游玩槽确认后自动执行 `loadSlot` 立即载入新进度，读档全程启用 `activeLoadCount` 写锁拒绝并发存档并设写队列屏障；③ **游戏内多槽读档闭环**：设置 →「存档」页签每张槽卡新增「载入」按钮（空槽禁用），游戏内一键切换任意槽进度并自动关闭设置面板回到实景，槽间互不污染；④ **误覆盖二次确认 + `.prev` 安全备份与一键撤销**：向已有档槽保存或导入非空槽先弹二次确认（未确认绝不落盘，ESC 只关确认框不误关设置/不触发暂停，Tab 焦点圈定），覆盖前自动生成 `.prev` 备份，可点「撤销」精确回滚原档；空槽保存与空槽非当前槽导入保持一键直写向后兼容；⑤ **外部 JSON 白名单清洗防注入**：新增 `src/persistence/sanitize.ts` 在导入与恢复双层清洗，剔除 `settingsOpen`/`cinematic`/`gameState` 等注入键，拦截 `1e999`（Infinity）资源、负数天数、非法速度与损坏日志；⑥ **Rust 原子写根除丢档窗口**：`storage_store.rs` 改为 `create_new` 写临时文件 + `sync_all` 刷盘，rename 失败绝不删除原档（内存字节兜底 + 5 次退避重试 + 失败校验恢复）。
> **2026-12-24 阶段 CT 增量说明（详见 `PROGRESS.md` §319）**：① **便携 exe、桌面快捷方式目标与 NSIS 安装包三处已全部重打为 CT 构建并替换**，与源码 377/377 全文件 SHA256 同源一致；② **真暂停与墙钟模拟时钟修复**：修复暂停菜单写「模拟已暂停」但 `gameState=PAUSED` 时模拟仍在推进的真缺陷（实测 `speed` 保持 1 时 3.5 秒 `day` 严格零推进），改为 rAF 墙钟累加器（保持 250ms 离散步长量子，数值回归零漂移）；页面隐藏时模拟与 3D 渲染同步停止、切回前台不补算后台时间，并移除桌面壳强制禁止后台节流的启动参数；③ **空间索引提速**：邻接/电网/物流改走基于 COW 引用缓存的 WeakMap 空间分桶索引，2000 设施稀疏基准候选访问从 400 万次降到 2,018 次（约降 1982 倍，含 JIT 冷跑约 5.2× 加速），300 组随机场景与边界距离 `Object.is` 严格等价；④ **多槽检查点隔离与存档管理**：0–3 槽停转前检查点独立存储互不覆盖，5 秒自动存档按内容变化去重写盘；暂停菜单显示真实「已保存 / 保存失败」；设置面板新增第 5 页签「存档」支持跨槽保存、JSON 导出/导入与坏档拦截；⑤ **分组音量与鼠标灵敏度**：新增音乐音量、音效与环境声音量独立滑条（与主音量/静音互不覆盖），新增鼠标灵敏度（0.25×–3.0×）作用于步行/EVA/座舱三处视角；⑥ **Draco 离线自足与 CI 提速**：`useGLTF` 解码器指向本地内嵌 `/draco/`，新增 `npm run test:ct`（16 项断言）与 `npm run test:offline`（拦截全部外网请求并实跑本地 Draco WASM 解码）正式门禁；⑦ **人眼复查修复存档面板挤压**：将窄面板内误用 2 列栅格导致的竖排单字按钮重排为单列 4 槽紧凑卡片。
> **2026-12-24 阶段 CS 增量说明（详见 `PROGRESS.md` §318）**：① **NSIS 安装包、便携 exe 与已安装目录 exe 均已重打为 CS 构建并同步替换**，全量包含桌面文件存档与 CS-A/B/C 优化；② **CS-A 死资产可逆瘦身**：22 项经全库闭包复核零引用的资产（9 个 `.glb` + 13 个 `.gltf` 模型包，共 104 个文件 / 193.86 MiB）移入仓库外备份 `D:\WangyiGer\asset-backup-cs\`（附 `MANIFEST.json` 与一键还原 `restore.ps1`，已在沙盒实测 104 个文件还原后与 Git HEAD blob 哈希 104/104 完全一致）；保留运行时守卫探测目标 `SM_StationInterior.glb`；③ **CS-B 设置/暂停/ESC 状态机与 HUD 收口**：ESC 分层为「关弹窗 → 取消建造/选中 → 暂停」，针对 Chromium 释放指针锁后约 1.25s 安全冷却期拒绝 `requestPointerLock` 的根因，恢复游戏统一走用户点击手势（`pauseResume.ts`）；设置面板独立 `settingsOpen` 与科技树解耦；主音量、静音、画质档、标签开关持久化到 localStorage（不进 Tauri 文件存档迁移），新开局保留画质档；修复 `continueGame` 在有离线报告时误开 `systemOpen` 的状态缺陷；④ **CS-C 测试补测与视觉打磨**：新增 6 个单测文件（共 56 文件 / 629 用例）与正式门禁 `npm run test:settings`（29 项断言），并逐张人眼复查修掉小地图标签压字/图标偏移、宏观横幅压章节任务卡、科技树孤字换行与站内弹窗背景 HUD 透叠、港区南侧雪床遮挡跑道标线等视觉瑕疵。

## 一、交付物

| 项 | 路径 | 大小 | SHA-256 |
| --- | --- | ---: | --- |
| NSIS 安装包（CV 封版构建） | `release\EarthGame_0.1.0_x64-setup.exe`（构建缓存原产物 `D:\earthgame-cargo-target\release\bundle\nsis\EarthGame_0.1.0_x64-setup.exe`） | `669,217,240 B`（`638.22 MiB`） | `7bc9d6358aea605b6b4bd38e51577a496dc44536f1a8570c31cc8dbbc1ec96dc` |
| 便携程序（CV 封版构建） | `D:\earthgame-cargo-target\release\earthgame.exe`（另存仓库交付副本 `release\earthgame.exe`） | `673,585,152 B`（`642.38 MiB`） | `89af7e3788396b6aed38bb47024c1d9670d0b49374fd53c70ae18d624fd5ff76` |
| 已安装程序（CV 封版构建） | `%LOCALAPPDATA%\EarthGame\earthgame.exe`（桌面快捷方式 `移山计划·地月方舟.lnk` 直接指向它） | `673,585,152 B`（642.38 MiB） | 与便携程序逐字节一致（三处 SHA256 实测全等） |
| 校验和 | `release/SHA256SUMS.txt` | — | 标准 `sha256sum` 格式两行（同时收录 NSIS 与 `earthgame.exe`） |

`release/` 为本机稳定交付目录，已被 `.gitignore` 排除，不进入版本库；安装包可从该目录直接分发（分发时附上 `release/SHA256SUMS.txt`，可用 `sha256sum -c SHA256SUMS.txt` 核对）。桌面快捷方式「移山计划·地月方舟」已指向上述已安装的新版程序，覆盖后无需重装即可从桌面图标启动新版。

> 哈希说明：Tauri 在调用 `makensis` 前会对 `earthgame.exe` 临时写入 NSIS bundle-type 标记、打包结束后恢复还原，因此最终便携 exe 哈希以 `tauri build` 退出码为 0 后恢复态文件（上表 `89af7e3788396b6aed38bb47024c1d9670d0b49374fd53c70ae18d624fd5ff76` 对应的 CV 构建文件）为准，已安装副本与其同源一致。

## 二、安装与运行

1. 双击 `release/EarthGame_0.1.0_x64-setup.exe`，按当前用户安装，无需管理员权限。
2. 从开始菜单或桌面快捷方式启动。
3. 首次启动需要系统已安装 **Microsoft Edge WebView2 Runtime**；Windows 11 通常已内置。
4. 游戏资源全部内嵌，安装后可离线运行，无服务端依赖。

## 三、可玩范围

- **10 章战役**：月面第一束光 → 地月工业链 → 发动机点火 → 地球停转 → 方舟启航 → 新家园。
- **建造经营**：7 类资源、多阶段施工、升级/拆除、维修、邻接/电网/物流/科技。
- **失败与终局**：断供阶梯、月尘、士气、坏结局、停转前检查点重试、新家园结局。
- **地月交通**：月面火箭、空间站卸货/返航、太空电梯、20 秒港区发射时序。
- **场景**：月面基地、地球轨道、1:1 港区、空间站室内、极地前哨、模型/NASA/建模展示馆。
- **辅助系统**：自动存档（内容变化去重）、4 槽位存档管理与 JSON 导入/导出（设置 →「存档」页签）、**游戏内跨槽「载入」、覆盖前二次确认与 `.prev` 自动备份一键撤销、导入当前槽自动载入防回冲、外部 JSON 白名单清洗防字段/Infinity 注入**、按槽位隔离的停转前检查点与坏结局回滚、schema v3 迁移、损坏存档隔离、离线结算；桌面端 AppData 独立文件存档（Tauri 命令 + 原子写盘刷盘且失败不删原档）；设置项（主音量、音乐音量、音效与环境声音量、静音、鼠标灵敏度、画质/自动档、标签）全部持久化记忆，真暂停与切后台自动节能。

## 四、本次验收证据

| 检查 | 结果 |
| --- | --- |
| `tsc -b` + `eslint src` + `vite build`（CU 最终 `dist`） | 全部 exit 0：TypeScript strict 0 错、ESLint **0 error / 0 warning**、`vite build` 产出 **377 文件 / 861.10 MiB** |
| `npm test`（vitest，CU 封版全量复跑） | **66 个文件 / 685 条用例全部通过**（较 CT 63/672 净增 3 文件 / +13 用例，原 672 零回归）；Rust 存储单测 `rustc --test` **5/5 通过** |
| `npm run test:cu`（CU 新增正式门禁） | **13/13 PASS**（最终 CU `dist`）：空槽直写兼容、覆盖已有档确认前不落盘、确认框 322px 不溢出 348px 面板且按钮全单行、ESC 只关确认框不误关设置/不暂停、覆盖后 `.prev` 备份与一键撤销精确回滚、导入当前槽自动载入第 77 天并跨 5 秒自动存档零回冲（实测落盘 `77.75` 天）、游戏内跨槽载入槽 2 不污染槽 0、恶意注入 JSON（`settingsOpen`/`cinematic`/`PAUSED`/`1e999`/`day:-888`/`log:12345`）全中和正常可玩、0 console/page error |
| `npm run test:ct`（CT 门禁回归） | **16/16 PASS**（最终 CU `dist`，向后兼容）：speed=1 正常推进、PAUSED 3.5s `day` 严格零推进、暂停保存显示「已保存」、音乐/音效/灵敏度落盘与默认重置、刷新后保留、4 槽面板渲染、空槽跨槽保存直写、导出 JSON 下载并导入到空槽 3 直写、坏 JSON 拒绝且原档完好、隐藏 3s 零推进且回前台不补算、auto 画质档切换、0 console/page error |
| `npm run test:offline` | **7/7 PASS**（CU `dist` 复跑）：网络层拦截全部非本机请求下 `externalRequests=[]`，离线正常开局进入月面，本地 `/draco/` 三件套 HTTP 字节数与磁盘一致，真实调用本地 `DracoDecoderModule` WASM 解码 `/models/nasa/mir.glb` 成功（5,836 三角面） |
| `npm run test:settings`（CS 新增正式门禁） | **29/29 断言通过**（0 控制台错误、0 HTTP≥400）：右上设置入口、暂停菜单进设置、ESC 分层关闭与回暂停、ESC 后立即按 ESC 不误恢复指针锁、音量/静音/标签/画质持久化并刷新保持、小地图 6 分区图标全保留且文字×图标与文字×文字零重叠、科技树中文单行且弹窗打开时背景 HUD 隐藏、宏观横幅移至底部不压章节任务卡、港区/空间站/展示馆/极冠多视图扫描 |
| `npm run test:e2e`（Playwright + 系统 Edge） | 1/1 通过（57.1s），控制台 0 报错，测试后 5190 端口自动清理为 0 |
| `node scripts/visual/check-fullchain.mjs` | **47/47 通过**（CT 实测 315.0s，`failed=0 errors=0`，0 控制台报错；覆盖建造、倍速、地月切换、往返、存档；手动保存显示「已保存」，K4 续玩恢复 `systemOpen:false`） |
| `node scripts/visual/check-gameplay-chains.mjs` | **30/30 通过**（CT 实测 `total=30 failed=0 errors=0`，0 报错；覆盖事件、两难、停转前检查点槽位隔离锚定与坏结局/读档回滚、新家园、电梯） |
| `npm run test:prod`（最终 CU `dist`） | `ok: true`，标题屏 → 开始远征 → 月面场景通过（CU 复跑实测 fps 62，控制台 0 报错） |
| 桌面二进制与安装包封版核验 | MSVC `stable-x86_64-pc-windows-msvc`（`CARGO_BUILD_JOBS=1`）重打 `tauri build --bundles nsis --ci` 成功（exit `0`）；NSIS **669,342,249 B**、便携 exe **673,585,152 B**；便携源、仓库 `release/earthgame.exe`、桌面快捷方式目标 `%LOCALAPPDATA%\EarthGame\earthgame.exe` **三处 SHA-256 全等**，两处 NSIS SHA-256 全等，桌面快捷方式 TargetPath 只读核对一致 |
| 源码 ↔ `dist` ↔ 便携 exe ↔ NSIS 字节同源证明 | 源码冻结后执行 `vite build` 到独立目录，与内嵌进 exe/NSIS 的 `dist` 全量比对：**377/377 个文件 SHA256 100% 一致（文件名含内容 hash 的 JS/CSS 与全部 GLB/贴图/音频/WASM 全部逐一相等）**（missing=0, extra=0, mismatch=0） |

CU 新增验收实拍与 JSON 报告写入 `screenshots/cu-optimize/`（含 `cu-report.json` 与 4 张实拍图，均已逐张人眼复核）；CT 验收实拍在 `screenshots/ct-optimize/` 与 `screenshots/ct-offline/`，全链路/玩法链截图写入各自脚本输出目录（`screenshots/` 为本地留档目录，不入库）。

## 五、构建复现

前端要求 Node 22；桌面打包需要 VS Build Tools 与 `stable-x86_64-pc-windows-msvc`。

```powershell
cd D:\WangyiGer\EarthGame
npm ci
npm run ci
npm run build

cmd /c 'call C:\VSBuild\VC\Auxiliary\Build\vcvars64.bat >nul && set RUSTUP_TOOLCHAIN=stable-x86_64-pc-windows-msvc&& set CARGO_TARGET_DIR=D:\earthgame-cargo-target&& set CARGO_BUILD_JOBS=1&& npx tauri build --bundles nsis'
```

产物：

- `D:\earthgame-cargo-target\release\earthgame.exe`
- `D:\earthgame-cargo-target\release\bundle\nsis\EarthGame_0.1.0_x64-setup.exe`

复验命令：

```powershell
npm run test:e2e
npm run dev
# 另一个终端：
node scripts/visual/check-fullchain.mjs
node scripts/visual/check-gameplay-chains.mjs
npm run test:prod
npm run test:settings
npm run test:ct
npm run test:cu
npm run test:offline
```

## 六、Web 部署

`npm run build` 生成 `dist/`，Vite 已使用相对基路径 `base: './'`，可直接部署到静态站点根目录或子目录。部署时需保留：

- `dist/models/`、`dist/textures/`、`dist/audio/`、`dist/draco/`、`dist/wasm/` 全部资源；
- 服务器为 `.wasm`、`.glb`、`.ktx2` 等静态资源提供正确 MIME 类型；
- 当前 CU 前端产物为 **861.10 MiB（约 0.84 GiB，377 文件）**，CDN/对象存储需配置长期缓存与断点续传。

## 七、已知限制

1. 按项目屏幕红线（禁止自动弹窗抢占桌面），CU 版桌面 exe 与 NSIS 未自动弹 GUI 或执行静默安装；已通过字节级内嵌核验、源码↔`dist` 哈希同源证明与浏览器生产包全套无头验收。玩家可直接双击桌面快捷方式（已指向新版）或运行 `release\EarthGame_0.1.0_x64-setup.exe` 安装并真人试玩。
2. 桌面端存档已落盘到 `%APPDATA%\com.wangyiger.earthgame\saves\`（首次启动从 WebView2 localStorage 补入缺失旧档并保留原副本；命令不可用时自动回退 localStorage）；音频音量（主/音乐/音效）、静音、鼠标灵敏度、画质与标签偏好仍存于 localStorage，不随 `.json` 存档导出（如需换机同步偏好可在目标机器设置面板重新调整）。
3. 港区步速、眼高、跳跃已按 1:1 米制统一并无头实测，但仍需真人手感微调。
4. 美术仍含程序化成分，角色动画管线待补；音频以合成 + CC0 采样为主。
5. 本作为个人同人作品，不商业发行；若未来商业化，需另行完成 IP 授权或原创化改造。
