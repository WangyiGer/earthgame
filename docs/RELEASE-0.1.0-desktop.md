# 移山计划 · 地月方舟 — 0.1.0 发布说明

> 发布日期：2026-12-23（最新封版增量：2026-12-24 阶段 DA）｜ 平台：Windows 10/11 x64（Tauri 2 + WebView2）
> 状态：可玩封版版本。本文记录当前交付物、复现命令与验收证据；历史构建记录见 `PROGRESS.md` §313–§327。
> **2026-12-24 阶段 CR 增量说明**：便携程序与已安装 `earthgame.exe` 已完成 AppData 文件存档与异步读档收口（见 `PROGRESS.md` §317）；CR 时 NSIS 暂未同步重打，该缺口已在阶段 CS 收口闭环。
> **2026-12-24 阶段 DA 增量说明（最新封版，详见 `PROGRESS.md` §327）**：① **便携 exe（三处）、桌面快捷方式目标与 NSIS 安装包（两处）全部重打为 DA 构建并替换**，与源码全文件 SHA256 同源一致；② **根治耗料聚变电站「超发电力 + 零工位/辐射期水耗打折 + 水账口径分裂」（DA-M1）**：`engineEvents.ts` 电力循环引入局部 `fuelPending` 逐座预占核账与 `genFuel` 核准登记表（耗水按 `levelMul(f.level)` 计算、不随 `crew.ratio` 折减），核准几座发几座电、按核准额足额扣水，未核准的聚变厂走降载停机分支绝不多扣或倒扣水（缺水库存 `0.14t` 停机保持 `0.14t`、零工位满发 70 度电足额扣 `0.3t` 水）；离线结算经 `offline.ts` 小步调用同一 `tick` 自动继承；③ **根治断供损毁原地篡改 `prev` 快照与订阅引用不变（DA-M2）**：损毁改为先收集 `hitIds` 再 `state.facilities.map(...)` 生成新数组与新受损对象（不原地改 `f.damaged`），`prev` 零污染、`next.facilities !== prev` 必触发 zustand 重绘、未受损设施保持原引用，选中受损设施面板即时渲染「设备损坏 · DAMAGED」与「停摆」；④ **根治受损设备在弹射/物流/电网「带病上岗」（DA-M3）**：`engineKit.ts` 弹射 `drivers` 只计已完工未受损加速器（一好一坏出货严格等于仅一台健康机，唯一机受损出货为 0）；`logistics.ts` 与 `grid.ts` 跳过受损电源/中继/加速器，受损中继不拉近距离不扩物流半径，受损近电源不拉近距离、受损或未完工变电站不扩输电半径（`DA-G3` 完工过滤锁定），修好节点后距离与吞吐/输电面板即时恢复满效；⑤ **根治幽灵 `repair` 抢工位卡死建造与紧急维修吞预付款（DA-M4）**：`buildQueue.ts` 新增按下标对齐的 `computeAssignmentsByIndex`，未受损目标上的 `repair` 不再分配工位（面板同步显示「已暂停」，队列端不推进、零假完工日志，排第 2 的真实建造正常拿到工位施工），执行端按下标取分配根除同 `id` 任务借工位；`engineBuild.ts` 的 `repairFacility` 在紧急维修后自动清理该设施残留的计划维修任务（保留并存 `upgrade` 与别设施 `repair`）并按 50% 退还预付款，日志如实追加「退订计划维修返还 X 合金 / Y₵」（无退订任务时保持历史原文案逐字不变）；⑥ **根治拆除并存任务只退首条预付款（DA-M5）**：`demolishFacility` 逐条遍历该设施全部关联任务累加 `floor(spent × 0.5)` 退还并叠加既有废钢回收（未完工 scrap=0），清除全部关联任务且不改动他设施选中态；实测同一设施「直接拆除」与「先逐条取消再拆除」三种资源结算 100% 相等。新增 `npm run test:da` 正式门禁（22 项断言）与 2 个单测文件（25 条新用例），反向变异 18/18 击杀，全量单测 **78 文件 / 792 用例**全过。
> **2026-12-24 阶段 CZ 增量说明（详见 `PROGRESS.md` §326）**：① **便携 exe（三处）、桌面快捷方式目标与 NSIS 安装包（两处）全部重打为 CZ 构建并替换**，与源码全文件 SHA256 同源一致；② **根治读档 `buildQueue: []` / 残缺队列与 `phase=0` 孤儿工地永久漏救卡死（CZ-1）**：`restoreGameState` 新增无条件执行的 `reconcileBuildQueue`，不再只在 `!parsed.buildQueue` 时补任务；对每座满足 `0 <= phase < total` 且未被 `build` 任务覆盖的未完工设施自动补入标准 `build` 任务（放行 `phase===0` 刚开工工地），保留已有全部任务并对重号 id 重新编号，同步把 `buildSeq` 收敛到现存 `b(\d+)` 最大编号 +1 以上，杜绝后续放置再生撞号 id；③ **根治同 id 撞车时取消/暂停/赶工/完工「连坐」误伤其它任务（CZ-2）**：新增 `nextFreeTaskId` 在 `placeFacility`/`upgradeFacility`/`scheduleRepair` 统一分配不重复任务 id；`cancelBuildTask`/`toggleBuildTaskPause`/`rushBuildTask` 改为只操作 `findIndex` 定位的首个匹配下标，`tickBuildQueue` 完工出队改为按实际完工下标集合 `removeIndices` 过滤——取消一条只少一条、只退该条 50% 投入（`types.ts` 契约分文不改），暂停一条、赶工一条均不影响其它任务；④ **统一建造工位口径并修复紧急抢修被前排建造「饿死在工位已满」（CZ-3）**：新增 `taskWorkersRequired(task, defId)`，`build` 一律取权威 `workersRequiredFor(defId)`、非 build 取 `Math.max(1, workersRequired)`；`planBuildAssignments`、`tickBuildQueue`、`buildTaskViews`、`rushQuote`/`rushBuildTask` 全部共用该口径——面板不再把需 2 工位的斗轮采矿场显示成「工位 1/1 / 缺 1」，而是准确显示「工位 2/2」；空闲工位分配时非暂停的 `repair` 优先于普通 `build` 拿到工位抢修，修好后自动释放工位让先前让位的建造无缝接续施工；未完工受损设施即使队列里已有 `repair` 任务也不会被误判为「建造已覆盖」（`repair` 不顶 `build` 名额）；⑤ **堵死 `placeFacility` 非有限坐标扣款落地漏洞（CZ-4）**：`gx` 或 `gy` 为 `NaN`/`Infinity` 时直接返回原状态，拨款与设施数一分不变，杜绝穿透碰撞检测生成 `gx: NaN` 坏建筑污染存档与空间索引。新增 `npm run test:cz` 正式门禁（15 项断言）与 2 个单测文件（16 条新用例），反向变异 14/14 击杀，全量单测 **76 文件 / 767 用例**全过。
> **2026-12-24 阶段 CY 增量说明（详见 `PROGRESS.md` §325）**：① **便携 exe（三处）、桌面快捷方式目标与 NSIS 安装包（两处）全部重打为 CY 构建并替换**，与源码全文件 SHA256 同源一致；② **根治离线灾变时间锚点错位导致读档瞬间原地引爆/提前平息/连抽灾变（CY-1）**：`simulateOffline` 最多净推进 405 游戏天但 CW 契约要求原样还原灾变数组，`restoreGameState` 在离线返回有报告且净推进 `deltaDay > 0` 时，对 `activeEvents` 的 `startDay/endDay`、`eventWarnings` 的 `atDay` 与 `nextEventDay` 同步平移 `+deltaDay`（离线前剩 2 天预警在离线推进 405 天后精确保持剩余 2 天而非 `-403` 瞬间引爆，活动事件存续天数不跳变，到达平移后时刻仍正常触发，保留预警而非吞掉预警）；③ **根治 `retryPreStop` 先覆写磁盘主档再校验导致恢复失败毁档及旧 `savedAt` 二次离线暗推（CY-2，P0/P1）**：`restorePrestop` 新增可选 `{ writeBack: false }` 只读解码模式（默认行为不变兼容旧契约），`retryPreStop` 先只读恢复内存并完整校验代际 `loadGeneration` 与有效设施非空，全部通过后才以 `saveRepo.write` 写入刷新为当前时刻 `savedAt` 的干净正式主档再提交内存——恢复失败/中途被 `backToTitle` 作废时磁盘原主档字节零覆写，恢复成功后立即回标题再点「继续存档」不再被数小时前的旧检查点 `savedAt` 暗推数百天；④ **修复损坏检查点冒充已锚定阻断自愈（CY-3）**：`hasPrestop` 增加 `decodeSave` 可解码校验（纯只读不写备份不删键），本槽 prestop 为损坏串时 CH.5 正常 `save` 会自动写入新健康检查点覆盖自愈；⑤ **写队列时序收口（CY-4）**：`startNewGame` 的 `backupBeforeOverwrite + clearPrestop` 与 `reset` 的 `saveRepo.remove` 统一纳入 `enqueueWrite` 串行写队列，根治慢 IO 下 `.prev` 原档撤销点被新局 `day=1` 冲掉、以及 `reset` 删除后慢 `save` 落盘把旧档复活的 P0 问题；⑥ **信封元数据与槽位时间收敛（CY-5/CY-6）**：`savedAt` 在 `encodeEnvelope`/`decodeSave` 双侧收敛为有限正数（`1e999` 解析出的 `Infinity`、负数、`0`、非数字一律回退 `null` 或 `Date.now()`，不再在标题屏显示假「刚刚」或触发负数远古离线暗推，`JSON.stringify` 落盘不再把 `Infinity` 静默写成 `null` 造成内存/磁盘不一致）；`readMeta` 的 `day`/`chapter` 收敛为有限正数（`day: 1e999` 在槽位 tooltip 显示 `T+1d` 而非 `T+Infinityd`）。新增 `npm run test:cy` 正式门禁（16 项断言）与 2 个单测文件（15 条新用例），反向变异 10/10 击杀，全量单测 **74 文件 / 751 用例**全过。
> **2026-12-24 阶段 CX 增量说明（详见 `PROGRESS.md` §324）**：① **便携 exe（三处）、桌面快捷方式目标与 NSIS 安装包（两处）全部重打为 CX 构建并替换**，与源码全文件 SHA256 同源一致；② **根治读档失败静默回退第 1 天新档并覆盖原档/删检查点的 P0 毁档（CX-5/CX-2）**：新增 `loadInitialChecked` 三态返回区分真空槽与损坏档，支持传入已解码信封单次 `read` 复用（消除 `loadSlot` 二次读盘 TOCTOU 窗口），`continueGame` 改为 `Promise<boolean>` 仅成功恢复才开局、失败保留原档与 prestop 并在标题屏明确提示「已保护原存档不被覆盖」；③ **根治嵌套脏数据穿透引发的主线程死循环与假坏结局锁档（CX-1）**：原始 JSON 中 `"phases":{"luna":1e999}` 解析为 `Infinity` 会被洗回有限相位（不再卡死 `tick` 的 `while` 循环），严格收敛 `missions`（保证 `done` 为数组）与布尔型 `milestones.badEnding`（拒绝字符串 `"false"` 假值陷阱），深度清洗 `facilities` / `buildQueue` / `activeEvents` / `shipments` / `log` 数组元素并在恢复层剔除未注册野 `defId`；④ **补回月尘 `dust` 持久化与微陨石 `lastImpactCycle` 周期去重闭环（CX-1/CX-3）**：修复 `sanitize` 漏写 `dust` 导致每次读档月尘被静默清零的问题，`save` 落盘与白名单同步加入 `lastImpactCycle` 防止同周期读档后微陨石重复轰炸；⑤ **跨会话压力系统纯净性（CX-4）**：`buildState` 显式初始化 `stress / dust / morale / moraleChoice / moraleChoiceDay / lastImpactCycle / radio`，杜绝旧局断供停摆、高月尘、低士气、抉择冷却与旧电台台词残留进新开局。新增 `npm run test:cx` 正式门禁（15 项断言）与 2 个单测文件（22 条新用例），反向变异 10/10 击杀，全量单测 **72 文件 / 736 用例**全过。
> **2026-12-24 阶段 CW 增量说明（详见 `PROGRESS.md` §323）**：① **便携 exe（三处）、桌面快捷方式目标与 NSIS 安装包（两处）全部重打为 CW 构建并替换**，与源码全文件 SHA256 同源一致；② **根治离线超 60 秒永久关闭战役事件并清空活动事件（P0）**：`simulateOffline` 离线模拟内临时关事件保证生产结算干净，返回正式态完整还原 `eventsEnabled` 与离线前 `activeEvents` / `eventWarnings` 快照（沙盒保持关闭）；③ **根治坏结局重试把 prestop 当离线档暗推几十至几百游戏天（P0）**：`loadInitial` 新增 `skipOffline` 选项，`retryPreStop` 恢复检查点令离线时间差严格为 0（修复前实测 `day=44` 快照 20 分钟后重试被暗推至 `day=224`），`retryPreStop(slot)` 支持标题屏显式指定槽严格本槽恢复不跨槽偷换；④ **坏结局主档离线零推进且无幽灵报告**：坏结局 `simulateOffline` 短路跳过、`restoreGameState` 不做离线结算并清残留 `offlineReport`，载入即 `speed=0`，`OfflineReportOverlay` 终局让位，彻底消除报告被 z-120 终局屏盖住却吞掉键鼠输入（`inputOwner=none`）的死锁；⑤ **根治离线报告被暂停菜单盖死（P1，真实玩家离线续玩必撞）**：`PlayerController` 在离线报告展示期间不抢指针锁、不因 `exitPointerLock` 互搏或看门狗跳 `PAUSED`，`PauseOverlay` 在 `offlineReport` 非空时让位不渲染，关闭报告后正常恢复指针锁与玩家输入（`inputOwner=player`）；⑥ **标题屏覆盖零保护终结与坏结局一键自救**：非空槽点「开始远征/沙盒模式」先弹二次确认（ESC/取消原档不动，空槽仍直进），确认开局前自动 `backupBeforeOverwrite` 生成 `.prev` 且标题屏可一键「恢复覆盖前备份」；`SaveMeta` 增加 `badEnding` 标识，标题屏标红「坏结局主档」并提供本槽 prestop「↺ 回到停转前恢复」按钮（跳过终局屏直接回 CH.5 实景）与通用 `.prev` 恢复条；终局屏重试加防连点；⑦ **堵死门禁 FATAL 假绿漏洞**：`check-ct/cu/cv/cw.mjs` 汇总 `report.ok` 统一纳入 `!report.fatal`。新增 `npm run test:cw` 正式门禁（18 项断言），全量单测 70 文件 / 714 用例全过（含 2 项反向变异验证）。
> **2026-12-24 阶段 CV 增量说明（详见 `PROGRESS.md` §322）**：① **便携 exe（三处）、桌面快捷方式目标与 NSIS 安装包（两处）全部重打为 CV 构建并替换**，与源码全文件 SHA256 同源一致；② **统一会话瞬态基线 `sessionResetPatch`**：返回标题、新开局、继续存档、跨槽载入、检查点重试全部彻底清理镜头过渡、地月转移 `travel`、电梯、月面飞行、舱门、全息台与建造幽灵等跨会话残留，根治残留导致的键鼠被判给 `none/cinematic` 失灵或转移遮罩/幽灵模型复活；③ **读档代际令牌 `loadGeneration` + 写锁全覆盖**：慢 `continueGame` / `loadSlot` / `retryPreStop` 每个异步边界校验代际，`reset`/`startNewGame`/`backToTitle` 立即作废在途读档，`retryPreStop` 补齐 `activeLoadCount` 写锁与写队列屏障，根除坏结局恢复窗口被 5 秒自动存档回冲与并发连点切槽互踩；④ **暂停返回标题零丢进度**：暂停菜单「返回标题」先落盘当前进度再回标题（`PAUSED` 下天数零漂移），坏结局页回标题不写坏结局快照；⑤ **根治返回标题再进游戏偶发 `BootOverlay` 卡 13% 永久遮罩（P1）**：`BootFrameProbe` 改由 React `useEffect([started])` 复位 ref（避免标题屏 R3F `frameloop=never` 停帧导致 ref 残留 `true` 不再打首帧），首帧/首 Mesh 探针幂等补全 `chunkLoadedAt`，`doneCount` 按最高已达成里程碑单调推进；⑥ **实拍复查修掉字幕重影与告警压字**：电台字幕 `AnimatePresence` 改 `mode="wait"`（同屏最多一条字幕），设施精简告警仅在 `cameraMode === 'WALK'` 真正隐藏 `CenterHud` 时挂载（消除非 WALK 双份告警及固定 `top-[132px]` 压住停转窗口预警文字）。新增 `npm run test:cv` 正式门禁（17 项断言，含 `elementsFromPoint` 命中测试与 MutationObserver 并发字幕计数），全量单测 68 文件 / 702 用例全过。
> **2026-12-24 阶段 CU 增量说明（详见 `PROGRESS.md` §321）**：① **便携 exe（三处）、桌面快捷方式目标与 NSIS 安装包（两处）全部重打为 CU 构建并替换**，与源码全文件 SHA256 同源一致；② **修复导入当前槽被 5 秒自动存档回冲的 P0 数据丢失缺陷**：导入当前游玩槽确认后自动执行 `loadSlot` 立即载入新进度，读档全程启用 `activeLoadCount` 写锁拒绝并发存档并设写队列屏障；③ **游戏内多槽读档闭环**：设置 →「存档」页签每张槽卡新增「载入」按钮（空槽禁用），游戏内一键切换任意槽进度并自动关闭设置面板回到实景，槽间互不污染；④ **误覆盖二次确认 + `.prev` 安全备份与一键撤销**：向已有档槽保存或导入非空槽先弹二次确认（未确认绝不落盘，ESC 只关确认框不误关设置/不触发暂停，Tab 焦点圈定），覆盖前自动生成 `.prev` 备份，可点「撤销」精确回滚原档；空槽保存与空槽非当前槽导入保持一键直写向后兼容；⑤ **外部 JSON 白名单清洗防注入**：新增 `src/persistence/sanitize.ts` 在导入与恢复双层清洗，剔除 `settingsOpen`/`cinematic`/`gameState` 等注入键，拦截 `1e999`（Infinity）资源、负数天数、非法速度与损坏日志；⑥ **Rust 原子写根除丢档窗口**：`storage_store.rs` 改为 `create_new` 写临时文件 + `sync_all` 刷盘，rename 失败绝不删除原档（内存字节兜底 + 5 次退避重试 + 失败校验恢复）。
> **2026-12-24 阶段 CT 增量说明（详见 `PROGRESS.md` §319）**：① **便携 exe、桌面快捷方式目标与 NSIS 安装包三处已全部重打为 CT 构建并替换**，与源码 377/377 全文件 SHA256 同源一致；② **真暂停与墙钟模拟时钟修复**：修复暂停菜单写「模拟已暂停」但 `gameState=PAUSED` 时模拟仍在推进的真缺陷（实测 `speed` 保持 1 时 3.5 秒 `day` 严格零推进），改为 rAF 墙钟累加器（保持 250ms 离散步长量子，数值回归零漂移）；页面隐藏时模拟与 3D 渲染同步停止、切回前台不补算后台时间，并移除桌面壳强制禁止后台节流的启动参数；③ **空间索引提速**：邻接/电网/物流改走基于 COW 引用缓存的 WeakMap 空间分桶索引，2000 设施稀疏基准候选访问从 400 万次降到 2,018 次（约降 1982 倍，含 JIT 冷跑约 5.2× 加速），300 组随机场景与边界距离 `Object.is` 严格等价；④ **多槽检查点隔离与存档管理**：0–3 槽停转前检查点独立存储互不覆盖，5 秒自动存档按内容变化去重写盘；暂停菜单显示真实「已保存 / 保存失败」；设置面板新增第 5 页签「存档」支持跨槽保存、JSON 导出/导入与坏档拦截；⑤ **分组音量与鼠标灵敏度**：新增音乐音量、音效与环境声音量独立滑条（与主音量/静音互不覆盖），新增鼠标灵敏度（0.25×–3.0×）作用于步行/EVA/座舱三处视角；⑥ **Draco 离线自足与 CI 提速**：`useGLTF` 解码器指向本地内嵌 `/draco/`，新增 `npm run test:ct`（16 项断言）与 `npm run test:offline`（拦截全部外网请求并实跑本地 Draco WASM 解码）正式门禁；⑦ **人眼复查修复存档面板挤压**：将窄面板内误用 2 列栅格导致的竖排单字按钮重排为单列 4 槽紧凑卡片。
> **2026-12-24 阶段 CS 增量说明（详见 `PROGRESS.md` §318）**：① **NSIS 安装包、便携 exe 与已安装目录 exe 均已重打为 CS 构建并同步替换**，全量包含桌面文件存档与 CS-A/B/C 优化；② **CS-A 死资产可逆瘦身**：22 项经全库闭包复核零引用的资产（9 个 `.glb` + 13 个 `.gltf` 模型包，共 104 个文件 / 193.86 MiB）移入仓库外备份 `D:\WangyiGer\asset-backup-cs\`（附 `MANIFEST.json` 与一键还原 `restore.ps1`，已在沙盒实测 104 个文件还原后与 Git HEAD blob 哈希 104/104 完全一致）；保留运行时守卫探测目标 `SM_StationInterior.glb`；③ **CS-B 设置/暂停/ESC 状态机与 HUD 收口**：ESC 分层为「关弹窗 → 取消建造/选中 → 暂停」，针对 Chromium 释放指针锁后约 1.25s 安全冷却期拒绝 `requestPointerLock` 的根因，恢复游戏统一走用户点击手势（`pauseResume.ts`）；设置面板独立 `settingsOpen` 与科技树解耦；主音量、静音、画质档、标签开关持久化到 localStorage（不进 Tauri 文件存档迁移），新开局保留画质档；修复 `continueGame` 在有离线报告时误开 `systemOpen` 的状态缺陷；④ **CS-C 测试补测与视觉打磨**：新增 6 个单测文件（共 56 文件 / 629 用例）与正式门禁 `npm run test:settings`（29 项断言），并逐张人眼复查修掉小地图标签压字/图标偏移、宏观横幅压章节任务卡、科技树孤字换行与站内弹窗背景 HUD 透叠、港区南侧雪床遮挡跑道标线等视觉瑕疵。

## 一、交付物

| 项 | 路径 | 大小 | SHA-256 |
| --- | --- | ---: | --- |
| NSIS 安装包（DA 封版构建） | `release\EarthGame_0.1.0_x64-setup.exe`（构建缓存原产物 `D:\earthgame-cargo-target\release\bundle\nsis\EarthGame_0.1.0_x64-setup.exe`） | `670,750,495 B`（`639.68 MiB`） | `c1e26b3a5bd5cc54100e3456633b5a1b1d8147567d34068640520b934dec5782` |
| 便携程序（DA 封版构建） | `D:\earthgame-cargo-target\release\earthgame.exe`（另存仓库交付副本 `release\earthgame.exe`） | `673,589,248 B`（`642.38 MiB`） | `4c824e48143e654e9d1938306fbd4d0d09f72b351927b90b2a33281e26f44580` |
| 已安装程序（DA 封版构建） | `%LOCALAPPDATA%\EarthGame\earthgame.exe`（桌面快捷方式 `移山计划·地月方舟.lnk` 直接指向它） | `673,589,248 B`（`642.38 MiB`） | 与便携程序逐字节一致（三处 SHA256 实测全等） |
| 校验和 | `release/SHA256SUMS.txt` | — | 标准 `sha256sum` 格式两行（同时收录 NSIS 与 `earthgame.exe`） |

`release/` 为本机稳定交付目录，已被 `.gitignore` 排除，不进入版本库；安装包可从该目录直接分发（分发时附上 `release/SHA256SUMS.txt`，可用 `sha256sum -c SHA256SUMS.txt` 核对）。桌面快捷方式「移山计划·地月方舟」已指向上述已安装的新版程序，覆盖后无需重装即可从桌面图标启动新版。

> 哈希说明：Tauri 在调用 `makensis` 前会对 `earthgame.exe` 临时写入 NSIS bundle-type 标记、打包结束后恢复还原，因此最终便携 exe 哈希以 `tauri build` 退出码为 0 后恢复态文件（上表 `4c824e48143e654e9d1938306fbd4d0d09f72b351927b90b2a33281e26f44580` 对应的 DA 构建文件）为准，已安装副本与其同源一致。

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
| `tsc -b` + `eslint src` + `npm run build`（DA 最终 `dist`） | 全部 exit 0：TypeScript strict 0 错、`eslint src` **0 error / 0 warning**、`npm run build` 正常产出 377 文件 |
| `npm test`（vitest，DA 封版全量） | **78 个文件 / 792 条用例全部通过**（较 CZ 76/767 净增 2 文件 / +25 用例，原 767 零回归，六种子全战役模拟至 CH.10 全过）；先红实测 16 failed / 6 passed（含补充守护用例，新增 `DA-G3` 亦单独完成临时还原先红），反向变异 **18/18 KILLED**（`caught: 18`、`sha_restored_ok: true`） |
| `npm run test:da`（DA 新增正式门禁） | **22/22 PASS**（DA 最终 `dist`，端口 4197，exit 0，0 fatal，`errors=[]`、`pageErrors=[]`）：2 聚变 0.2t 水只发 1 座净充 34.5 余水 0.05、零工位满发 70 度足额扣 0.3 水、缺水 0.14t 停机不倒扣；断供损毁 COW `prev` 零污染且面板即时显示「设备损坏 · DAMAGED」；受损加速器不计弹射（出货 3/3/0）；受损中继忽略「弹射吞吐 88% · 距电源 12 格」→ 修复后「100% · 距电源 2 格」；受损电源/变电站忽略「输电效率 88% · 距电源 10 格」→ 修复后满效警示消失；幽灵维修「已暂停」不占工位（真实建造推进 0.4 天）、UI 点取消退 `+30₵/+6` 合金；紧急维修自动退订计划维修返还 `15` 合金/`75₵` 且资金恒等；UI 二次确认拆除退还并存任务款 `+100₵/+22` 合金/`+1` 组件且与「先逐条取消再拆」结果完全相等 |
| 关联历史门禁回归（最终冻结 `dist` 串行实测） | **10/10 全部 exit 0 通过**（同一冻结 `dist` 严格串行）：`test:cy` **16/16 PASS**；`test:cx` **15/15 PASS**；`test:cw` **18/18 PASS**；`test:cv` **17/17 PASS**；`test:cu` **13/13 PASS**；`test:settings` **29/29 PASS**（0 console / 0 HTTP 错误）；`test:ct` **16/16 PASS**；`test:offline` **7/7 断言全过**（`ok: true`）；`test:prod` **PASS**（`screenshots/release-verify/prod-report.json` 记录 `ok: true`）；`test:cz` **15/15 PASS** |
| 桌面二进制与安装包封版核验 | MSVC `stable-x86_64-pc-windows-msvc`（`CARGO_BUILD_JOBS=1`）重打 `tauri build --bundles nsis --ci` 成功（exit `0`）；NSIS `670,750,495 B`（`639.68` MiB，sha256 `c1e26b3a5bd5cc54100e3456633b5a1b1d8147567d34068640520b934dec5782`）、便携 exe `673,589,248 B`（`642.38` MiB，sha256 `4c824e48143e654e9d1938306fbd4d0d09f72b351927b90b2a33281e26f44580`）；便携源、仓库 `release/earthgame.exe`、桌面快捷方式目标 `%LOCALAPPDATA%\EarthGame\earthgame.exe` **三处 SHA-256 全等**，两处 NSIS SHA-256 全等，桌面快捷方式 TargetPath 只读核对一致 |
| 源码 ↔ `dist` ↔ 便携 exe ↔ NSIS 字节同源证明 | 源码冻结后执行独立 `vite build` 到 `.tmp/dist-verify`，与内嵌进 exe/NSIS 的 `dist` 全量比对：**`377/377 个文件 SHA256 100% 一致（文件名含内容 hash 的 JS/CSS 与全部 GLB/贴图/音频/WASM 全部逐一相等）`**（missing=0, extra=0, mismatch=0） |

DA 验收实拍与 JSON 报告写入 `screenshots/da-optimize/`（含 `da-report.json` 与 11 张实拍图，均已逐张多模态人眼复核）；CZ 验收实拍在 `screenshots/cz-optimize/`；CY 验收实拍在 `screenshots/cy-optimize/`；CX 验收实拍在 `screenshots/cx-optimize/`；CW/CV/CU/CT 验收实拍在各自 `screenshots/*-optimize/` 目录（`screenshots/` 为本地留档目录，不入库）。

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
npm run test:cv
npm run test:cw
npm run test:cu
npm run test:offline
```

## 六、Web 部署

`npm run build` 生成 `dist/`，Vite 已使用相对基路径 `base: './'`，可直接部署到静态站点根目录或子目录。部署时需保留：

- `dist/models/`、`dist/textures/`、`dist/audio/`、`dist/draco/`、`dist/wasm/` 全部资源；
- 服务器为 `.wasm`、`.glb`、`.ktx2` 等静态资源提供正确 MIME 类型；
- 当前 CW 前端产物沿用同一资产基线（约 0.84 GiB），CDN/对象存储需配置长期缓存与断点续传。

## 七、已知限制

1. 按项目屏幕红线（禁止自动弹窗抢占桌面），DA 版桌面 exe 与 NSIS 未自动弹 GUI 或执行静默安装；已通过字节级内嵌核验、源码↔`dist` 哈希同源证明与浏览器生产包全套无头验收。玩家可直接双击桌面快捷方式（已指向新版）或运行 `release\EarthGame_0.1.0_x64-setup.exe` 安装并真人试玩。
2. 桌面端存档已落盘到 `%APPDATA%\com.wangyiger.earthgame\saves\`（首次启动从 WebView2 localStorage 补入缺失旧档并保留原副本；命令不可用时自动回退 localStorage）；音频音量（主/音乐/音效）、静音、鼠标灵敏度、画质与标签偏好仍存于 localStorage，不随 `.json` 存档导出（如需换机同步偏好可在目标机器设置面板重新调整）。
3. 港区步速、眼高、跳跃已按 1:1 米制统一并无头实测，但仍需真人手感微调。
4. 美术仍含程序化成分，角色动画管线待补；音频以合成 + CC0 采样为主。
5. 本作为个人同人作品，不商业发行；若未来商业化，需另行完成 IP 授权或原创化改造。
