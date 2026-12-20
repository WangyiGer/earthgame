> 归档：2026-11-07，用户 D1 批准落盘

# PH6-AUD-01 · 音频打磨与发布前验收（只读诊断草案）

| 项 | 值 |
|---|---|
| 任务 | PH6-AUD-01 · 音频打磨与发布前验收 |
| 角色 | audio-director（阮和鸣） |
| 阶段 | Phase 6 Polish · P1（WALK 沉浸体验完整性） |
| 工作目录 | `<old-workspace>`（《移山计划·地月方舟》，Web Audio + Tauri） |
| 本轮性质 | **只读诊断**：仅 Read / Grep / Glob；未 Write / Edit / 建目录 / git add / commit |
| Output Path | `production/polish/PH6-AUD-01-audio-polish.md`（**待确认后写入，本轮未创建**） |
| 数据口径 | 本轮**无任何实测**。文中所有「实测值」均为前序任务已记录数据（PROGRESS §88 / §94、e2e-audio 8/8、e2e-t5-04 17/17）；所有「建议值」均显式标注为**建议、非实测**；所有峰值均为**静态推算、非实测** |

## 0. 合规声明与证据来源

遵守 AGENTS.md 架构红线：不碰 `useStore` 存档结构、不碰相机所有权、不碰 `App.tsx` / `SceneCanvas.tsx`。本轮未触碰任何源码与音频资产。

本轮读取并核对的证据（含关键行号）：

- `src/audio/sound.ts`：SoundId 全集、`SOUND_SPECS`、`BUS_LEVEL` / `MASTER_LEVEL`（L222–224）、`SPATIAL`（L237–245）、`spatialGainAt/PanAt/DistanceAt`（L248–279）、`ensureContext`（L349–373）、`setAudioMuted`（L399–409）、`syncListener/createPanner/finishVoice`（L493–560）、`playSound`（L570–648）、`playSampleBuffer/warmSample`（L651–681）、`spatialSnapshot/playSoundAt`（L722–736）
- `src/audio/samples.ts`：`SAMPLE_MAP` 10/11 映射、`gainMul`
- `src/audio/SoundBridge.tsx`：全部订阅 case（L58–103）、全局点击委托（L41–49）、`__audio` DEV 口（L105–120）
- `src/lib/audioSpatialBus.ts`：listener / source 纯数据总线
- `src/game/cinematics.ts`：四套演出脚本与 `cues`
- `src/three/FirstPersonController.tsx`：`INTERACTIONS`（L59–88）、按 E 分支（L332–368）、`publishListener`（L572–588）
- `src/three/WalkInteractProbe.tsx`：`WALK_INTERACT_RANGE = 3`、射线锚点发布（L19、L87–101）
- `src/three/camera/groundHeight.ts`：`WALK_EYE = { luna: 1.65, earth: 0.22, station: 0.26 }`（L30）
- `src/game/stationLayout.ts`：**站内微缩比例 1 单位 ≈ 6.35m 真实**（L8）
- `src/game/engine.ts` `placeFacility`（L740–821）、`src/game/buildQueue.ts` 完工 `builtCount += 1`（L157）、`src/three/elevatorRideClock.ts` `RIDE_DURATION = 14`
- `scripts/e2e-audio.mjs`（A0–A7）、`scripts/e2e-t5-04.mjs`（S0–S8）
- `PROGRESS.md` §56.1 / §88 / §94；`docs/04-玩法设计-v1.0.md`（音效原为「非目标·预留位」，L19）；`docs/验收-桌面版-检查单.md` C1–C11（**现无任何音频检查项**）
- `public/audio/`：10 个 `.ogg` + `LICENSE-CC0.txt`

---

## 1. 音频实现策略复核：SPATIAL 参数 × 三类空间尺度

### 1.1 已核实的实现事实（前序交付，非本轮实测）

- `SPATIAL = { distanceModel:'inverse', panningModel:'equalpower', refDistance:6, maxDistance:220, rolloffFactor:1.1 }`。
- `spatialGainAt(d) = 6 / (6 + 1.1·(d−6))`，`d` clamp 到 `[6, 220]`；与 Web Audio `inverse` 模型公式一致。前序已记录读数：3m=1.0000 / 40m=0.1382 / 160m=0.0342（复算一致），方位 ±0.894 左右对称。
- `listener` 由 `FirstPersonController` 每帧用 `camera.getWorldPosition/Direction/Quaternion` **只读发布**，未做单位换算；`source` 由 `WalkInteractProbe` 用射线命中点 `h.point`（世界系）发布。**两者同坐标系，PannerNode 距离计算自洽**。
- 仅 `world` 总线 + WALK 激活 + 有锚点时空间化；`ui` / `alert` 恒 2D；非 WALK 回落 2D。采样与合成两条链路统一接 `out`（总线或 PannerNode）。

### 1.2 核心诊断一：三类空间尺度「世界单位 ↔ 米」不统一

这是本轮最重要的发现，`SPATIAL` 是按**绝对米**标定的一组常量，但项目三套 WALK 场景用了不同的比例：

| 空间 | 尺度证据 | 1 世界单位 ≈ 真实 | `refDistance=6` 实际对应 | 交互 `range` / 射线 far |
|---|---|---|---|---|
| 月面（luna） | `WALK_EYE.luna = 1.65`（§92 巨物化真实比例） | ≈ 1 m | ≈ 6 m | `luna-shuttle` 2.5 / 射线 3 |
| 站内（station） | `stationLayout.ts` L8 明示「玩家眼高 0.26 ≈ 真实 1.65m → 1 单位 ≈ 6.35m」，`WALK_EYE.station = 0.26` | ≈ 6.35 m | **≈ 38 m** | 门 1.15 / 气闸 1.3 / 全息台 2.0 / 射线 3 |
| 地球电梯基地（earth） | `WALK_EYE.earth = 0.22`（推比 ≈ 1.65/0.22 ≈ 7.5） | ≈ 7.5 m（推算，标注为推算） | **≈ 45 m** | `earth-elevator` 0.85 / 射线 3 |
| 太空电梯乘梯过场 | `RIDE_DURATION = 14`s，独立 `elevatorRideClock`，**非 WALK**（不发布 listener） | — | **完全不参与空间化** | — |

结论（**结构性判断，非听感实测**）：同一组绝对标定参数跨场景不等价——「近场饱和半径」在月面约 6m、站内约 38m、地球约 45m，相差 6–7.5 倍；站内整个可行走域约 23 世界单位（x≈−19…4.5），几乎全部落在 `refDistance` 内，`maxDistance=220` 在站内永不触达。此外电梯过场是纯相机演出，音频层完全没有对应位置，属第三类空间的空白。

### 1.3 核心诊断二：真实 WALK 交互中，距离衰减与方位偏移都不激活

- `WalkInteractProbe` 射线 `far = 3`，`INTERACTIONS` 各 `range ≤ 2.5` → **真实游戏内所有自动锚点距离恒 ≤ 3 世界单位 < `refDistance = 6`** ⇒ `spatialGainAt` 恒为 **1.0**。前序 e2e 的 40m / 160m 衰减是用 `playSoundAt` **人为构造坐标**测得的（脚本 S1 注释也明确「playAt 是显式坐标工具」），并非真实玩法路径。
- 锚点取自**屏幕中心射线命中点**，音源恒在玩家正前方 ⇒ 实际 `spatialPanAt ≈ 0`；e2e 的 pan ±0.894 同样来自人为侧向坐标（`side(±1)` 偏置 20m）。
- 叠加结论：T5-04 的空间化基础设施已就绪，但在真实 WALK 中退化为「正前方、近场、满音量」，与 2D 播放几乎无差别；且 WALK 交互动作本身不发声（见 §3.2 P0-1），**玩家在 WALK 里基本听不到空间音频**。

### 1.4 equalpower vs HRTF 判定

| 维度 | 结论 |
|---|---|
| 保留 `equalpower` | **建议保留**。理由：①无卷积开销，符合 §94 性能口径；②当前音源全在正前方、近场，HRTF 的前后/上下定位优势**没有可用音源**去体现；③HRTF 在低端设备/WebView2 上开销与兼容性风险更高。 |
| 暂不换 HRTF | 换 HRTF 是「先有非正前方音源」之后的议题。若未来加入身后/侧方/上方的世界事件音源（陨石落点、远处发动机、舱内设备），再评估。 |
| 需标注的口径边界 | `spatialPanAt` 是**方向向量在 right 轴的线性投影**（纯数学探针），与 `PannerNode` equalpower 依据 azimuth 生成的左右声道增益**不是同一个量**：水平面内近似一致，**含俯仰角时会混入 elevation 衰减**。e2e 断言的是「方位被算出」，不等于「实际声像值」。此项必须真人试听确认，不能由 e2e 判定。 |
| 未覆盖面 | `coneInnerAngle` / `coneOuterAngle` / `coneOuterGain` 均未设置（默认 360° 全向）；`inverse` 模型只改增益，**不提供空气吸收/高频衰减**。 |

### 1.5 need-to-tune 参数表（**全部为建议值区间，非实测；须真人试听后定**）

| 参数 | 现状 | 建议方向 | 理由（结构性，非听感） |
|---|---|---|---|
| 单位归一化 | 无 | **最高优先**：在 `audioSpatialBus` 增加纯数据 `unitsPerMeter`（或 `scale`），`publishListener` / `publishSource` 时把世界坐标归一化到统一米制再喂 PannerNode | 消除 §1.2 的 6–7.5 倍尺度差；纯数据层改动，不越红线 |
| `refDistance` | 6 | 若不做归一化：按 area 分档，月面维持 ≈6，站内/地球降到 ≈1–2 世界单位；若做归一化：统一 ≈2–4 m | 让「走近才听得清」在站内也可辨；当前站内全舱无衰减 |
| `rolloffFactor` | 1.1 | 建议区间 **0.8–1.5** | 现居中，但需与 refDistance 联动整定，不可单独调 |
| `maxDistance` | 220 | 建议按场景裁剪：站内/地球 ≈30–40 世界单位，月面保留 150–220 | 站内 220 永不触达，属无效配置；远场拖尾控制 |
| 音源选取策略 | 中心射线命中点 | **比调参更关键**：让 `world` 类事件音使用**事件自身的世界坐标**（设施/陨石落点/发动机），而非交互射线锚点 | 只有存在 >refDistance 且非正前方的音源，距离感/方向感才有意义 |
| `panningModel` | equalpower | 建议保持；HRTF 列为「未来选项」 | 见 §1.4 |
| 遮挡 / 混响 | 无 | 见 §4-3，需先由用户拍板听觉方向 | 三条总线为纯 GainNode，无 ConvolverNode / occlusion |

> 提醒：以上均**不是听感实测结论**。调参前建议先按 §5 自动栏补一条「真实 WALK 锚点距离 ≤ refDistance ⇒ gain 恒 1」的登记性断言，把它从「隐性限制」变成「显式已知项」，避免后续误把 e2e 的 40m/160m 读数当成玩法内表现。

---

## 2. 混音笔记

### 2.1 信号链与层次关系（代码实锤）

```
layer.gain × spec.gain → env(exp 收尾 -60dB) → [BiquadFilter] → out
   out = 总线 GainNode(2D) 或 PannerNode → 总线 GainNode
 → master GainNode(MASTER_LEVEL=0.6) → ctx.destination
```

- `BUS_LEVEL = { ui: 0.55, world: 0.75, alert: 0.95 }`，层次 **alert > world > ui**，符合「全局警报压过一切、界面音克制」的设计口径；`MASTER_LEVEL = 0.6` 提供统一 headroom。
- **PannerNode 串在总线之前**（`panner.connect(bus)`），空间化增益先于总线电平生效，链路顺序正确。
- **采样与合成互斥**：`playedSample` 为 true 时跳过合成循环，不会双份叠加（§88 兜底口径保持完好）。
- 采样链路 `g.gain.value = spec.gain × gainMul(0.7–0.85)`，不再乘 layer gain；合成链路 `peak = layer.gain × spec.gain`。两条链路量级接近，切换时音量跳变风险较低（**推算，需真人试听确认**）。

### 2.2 峰值 / 削波风险（**静态推算，非实测**）

按最坏同相叠加推算「单条音效在 master 之后的峰值」：

| id | bus | spec.gain × Σlayer.gain | ×BUS ×MASTER |
|---|---|---|---|
| ignition | world | 1 × 0.92 = 0.92 | **≈ 0.414**（最高） |
| impact | world | 1 × 0.82 = 0.82 | ≈ 0.369 |
| launch | world | 1 × 0.76 = 0.76 | ≈ 0.342 |
| earth_stop | alert | 1 × 0.54 = 0.54 | ≈ 0.308 |
| warp | world | 1 × 0.66 = 0.66 | ≈ 0.297 |
| meteor_warning | alert | 三段 `at` 错开，单段 ≈0.198 | ≈ 0.113 |
| build_complete / error / click | ui | 各层 `at` 错开 | ≈ 0.065 / 0.079 / 0.040 |

- **单条音效**：master 后峰值约 **0.04–0.42**，均在 0 dBFS 以下，headroom 充足（至少约 7.6 dB）。采样链路最坏 `impact 1×0.8×0.75×0.6 ≈ 0.36`，同量级（**样本自身峰值未测，不臆造**）。
- **削波风险点（实锤）**：`master` 是**纯 GainNode，`master.connect(ctx.destination)`，全链路无 `DynamicsCompressorNode` / 限幅器**（已 Grep 全库确认）。且 `cooldownMs` / `maxVoices` 是 **per-id**，**没有全局并发上限**——11 个 id 理论上可同时各发满 `maxVoices`（合计约 20 路），三条总线在 master 前线性叠加。极端组合（演出 + 陨石预警/撞击 + 建造完工 + 全局点击）理论上可超过 1.0 ⇒ 削波。这是「结构性风险」，不是「已发生削波」。
- **建议（非实测）**：① master 后串一个 `DynamicsCompressorNode` 作兜底限幅（threshold −6 dB、ratio 8–12、attack 3 ms、release 150–250 ms 为**建议区间**）；② 增设全局 voice 上限（建议 **8–12 路**）+ 优先级抢占（alert > world > ui）；③ 若采纳限幅器，`MASTER_LEVEL` 可维持 0.6。

### 2.3 静音 / 冷却 / 并发口径自洽性核对

| 口径 | 判定 | 依据 |
|---|---|---|
| 静音「存量 + 增量」双轨 | **自洽 ✓** | `setAudioMuted` 用 `master.gain.setTargetAtTime(0, t, 0.05)` 淡出**已在播放**的长音（warp 4.2s / earth_stop 3.6s），避免硬切爆音；`playSound` 在 `runtime.muted` 时直接 `record('muted') return false` 拦**增量**。二者分工明确。 |
| 静音与建图时序 | **自洽 ✓** | 未解锁时 `setAudioMuted` 只改 `runtime.muted` + localStorage；`ensureContext()` 首建读 `runtime.muted ? 0 : MASTER_LEVEL`，不会漏。localStorage key `earthgame-audio-muted`，隐私模式 try/catch 降级 ✓ |
| 冷却只由成功播放刷新 | **自洽 ✓** | `runtime.lastAt[id] = now` 写在所有检查之后（L591），被 cooldown / too-many-voices / muted / no-context 拒绝的请求**不刷新冷却** ✓ |
| 并发计数回收 | **基本自洽 ✓，有一处实现风险** | per-id `maxVoices`；`finishVoice` 按 `longest + 0.25s` 用 `window.setTimeout` 释放，采样用 `buffer.duration`、合成用 `max(at+dur)`，均留 0.25s 防截尾 ✓；`spatialVoices` 仅 panner 非空时 ++/--，`createPanner` 失败回落 2D 且不计数 ✓ |
| ⚠ 风险 R-1：suspend 期间时钟错配 | **需标注** | `visibilitychange → suspendAudio()` 冻结 `AudioContext.currentTime`，但 `window.setTimeout` 继续走 ⇒ 声部计数会在「声音实际未播完」时提前释放，回来 `resumeAudio()` 后可能短暂突破 `maxVoices`。Tauri 桌面版最小化时更明显。**建议**：改用 AudioContext 时钟或在 resume 时校正计数（未实现，标注为待办）。 |
| ⚠ 风险 R-2：判定顺序 | **minor，建议** | `playSound` 顺序为 cooldown → maxVoices → **muted**。静音期间连续请求会先被 cooldown 拦，日志 `reason='cooldown'` 而非 `'muted'`，语义偏移（e2e A4 只断言计数不增，不受影响）。建议把 `muted` 判定提前到最前。 |
| ⚠ 待核对：2D 节点释放 | **待核对，不臆断** | `finishVoice` 只显式 `disconnect()` PannerNode；2D 链路的 `env` / `filter` / 采样 `g` 依赖 Web Audio 自动回收。建议长跑验证（见 §5 人工 H-5），暂不判定为泄漏。 |
| 探针读数 | **口径说明** | `spatialLast` 永不主动清空（退出 WALK 后 `last` 仍在）；e2e 用 `matched` 检查 `source` 坐标防陈旧读数 ✓。`activePanners` 与 `spatialVoices` 同源 ✓ |

### 2.4 建议值区间汇总（**全部为建议，非实测**）

| 项 | 现状 | 建议区间 | 备注 |
|---|---|---|---|
| `MASTER_LEVEL` | 0.6 | 0.5–0.65 | 加限幅器后可维持 0.6 |
| `ui` | 0.55 | 0.45–0.60 | 保持最轻 |
| `world` | 0.75 | 0.70–0.80 | 保持居中 |
| `alert` | 0.95 | 0.85–1.00 | 保持最响，但接近 1 时更需限幅兜底 |
| 全局 voice 上限 | 无 | 8–12 路 | 配合 alert>world>ui 抢占 |
| 限幅器 | 无 | 建议新增 | threshold −6 dB / ratio 8–12 / attack 3 ms / release 150–250 ms |
| 冷却 | per-id 40–4000ms | 保持 | 首次预热兜底音建议不受冷却影响（现状已如此） |

---

## 3. 音频事件清单

### 3.1 SoundId 全集与触发时机（11 条，代码实锤）

| # | SoundId | 总线 | gain | cooldown / maxVoices | 采样 | 触发时机（唯一入口 SoundBridge） |
|---|---|---|---|---|---|---|
| 1 | `click` | ui | 0.5 | 40ms / 3 | ✓ 0.8 | 全局 pointerdown 委托：`button` / `[role=button]` / `[data-sound]`，disabled 跳过（L41–49） |
| 2 | `error` | ui | 0.75 | 260ms / 2 | ✓ 0.8 | `playerPrompt` 变化且 `/不足\|失败\|无法\|损坏/`（L65–67）；**全库实际仅命中** `useStore.ts:789`「装货不足：缺…」一条 |
| 3 | `build_complete` | ui | 0.7 | 500ms / 2 | ✓ 0.8 | `stats.builtCount` 增加 ⇒ **建造完工**（`buildQueue.ts:157`），非放置 |
| 4 | `meteor_warning` | alert | 0.9 | 2600ms / 1 | ✗ **合成** | 新增一条 `meteor_rain` 预警（L73–75） |
| 5 | `intercept` | world | 0.85 | 180ms / 3 | ✓ 0.7 | 陨石抵达且 log 含「拦截」（L78–81）；`global` cue phase2 / `arrival` cue phase0 |
| 6 | `impact` | world | 1 | 400ms / 2 | ✓ 0.8 | 陨石抵达未拦截；`stop` cue phase3 |
| 7 | `launch` | world | 1 | 3000ms / 1 | ✓ 0.8 | `gameState → ROCKET_BOARDING`（L60–62）；`departure` cue phase1 |
| 8 | `dock` | ui | 0.7 | 800ms / 1 | ✓ 0.8 | `view → station`（L84）；`arrival` cue phase2 |
| 9 | `ignition` | world | 1 | 2000ms / 1 | ✓ 0.8 | `global` 演出开场（L91）+ cue phase0 / phase3 |
| 10 | `earth_stop` | alert | 1 | 4000ms / 1 | ✓ 0.85 | `stop` 演出开场（L90）+ cue phase0 |
| 11 | `warp` | world | 1 | 4000ms / 1 | ✓ 0.8 | `departure` 演出开场（L92）+ cue phase0 |

**口径备注（重要，建议登记）**：`stop` / `global` / `departure` 三套脚本的 `cues[0] = {phase:0, sound: 开场音}` 与 SoundBridge 的「演出开场音」是**同一 id 同一时刻**，第二次请求必被 `cooldown`（2000–4000ms）拦截 ⇒ 三条 phase0 cue 是**静默冗余**。不影响听感，但事件清单登记时易被误读为「cue 已生效」。建议清理重复 cue，或显式注释「开场音由订阅 case 承担」。其余 cue（stop phase3 impact / global phase2 intercept·phase3 ignition / departure phase1 launch）距开场已超冷却，可正常发声。

### 3.2 缺少音效反馈的玩家动作（**均为已存在交互的代码事实，非臆造需求**）

> 说明：以下交互在代码里**确实存在**，只是没有接 `playSound`。具体音色 / 情绪 / 是否补音，属听觉方向，需经主理人确认后由用户拍板，本轮只登记缺口与排期，不擅自定音色。

**P0（阻断 WALK 沉浸体验完整性，建议本阶段优先）**

| ID | 动作 | 证据 | 影响 |
|---|---|---|---|
| P0-1 | **WALK 按 E 交互全线无声**：开/关舱门、气闸门、全息台、登舰、乘电梯 | `FirstPersonController.tsx:332–368` 全是 `setDoorOpen` / `startTravel` / `startElevatorRide` / `exitWalk` / `setHoloPanelOpen`，无 `playSound`；`PlayerController.tsx:382+` 同理 | **最严重**：T5-04 已发布射线锚点，却没有事件消费它 ⇒ WALK 内空间音频几乎不可闻，P1 目标落空 |
| P0-2 | **建造「放置 / 开工」无音效** | `placeFacility`（engine.ts:740–821）仅加入 `buildQueue`、`phase=0`、`active=false`，`builtCount` 不变；log 为「开工：…（已加入建造队列）」 | 玩家点击放置后只有视觉 ghost 消失，无即时听觉确认；要等施工完工才响 `build_complete` |
| P0-3 | **建造失败 / 操作失败无 error 音** | 重叠 / 非法地形失败只写 `log` level='warn'（engine.ts:754–775）；`canBuild` 不通过直接 `return prev` 无任何提示；SoundBridge 的 `error` 只认 `playerPrompt` 正则，而全库 `playerPrompt` 失败文案仅 `useStore.ts:789` 一处 | 负反馈静默，误操作无提示；正则口径与实际失败通道不匹配 |

**P1（体验补齐，建议排入 Phase 6 后续或下一迭代）**

| ID | 动作 | 证据 |
|---|---|---|
| P1-4 | 建造任务取消 / 暂停 | `cancelBuildTask`（useStore.ts:942）、`pauseBuildTask`，无音效 |
| P1-5 | 设施升级完工 | `buildQueue.ts:160–164` upgrade 分支**不增** `builtCount` ⇒ 无 `build_complete` |
| P1-6 | **14s 太空电梯乘梯过场全程无音频层** | `RIDE_DURATION=14`，`elevatorRideClock` / `ElevatorRide` / `ElevatorRideHUD` 有完整视觉时间轴，SoundBridge **无 `elevatorRide` 订阅 case**；对应 §1.2「电梯」空间完全空白 |
| P1-7 | 章节 / 目标检查点达成 | `objectives.ts` 检查点结算无专属音；GDD §7 写有「巨构建造全屏仪式 + 音效位」，目前仅三场强演出落地 |
| P1-8 | 灾变事件（太阳风暴 / 月震 / 设施损坏） | `events.ts` 4 类灾变，仅陨石预警 + 抵达有音 |
| P1-9 | 物流发运 / 装货 / 资源结算 tick | 无 UI 反馈音（仅全局 `click`） |
| P1-10 | 静音切换确认 / WALK 中快捷静音 | 静音仅 `PauseOverlay` 按钮；`KeyM` 是切 MACRO 视角（`PlayerController.tsx:442`），WALK 中需 Esc→暂停→按钮，无快捷键、无切换确认音 |
| P1-11 | 演出跳过 / 暂停-继续 | 无反馈；跳过时长音（warp 4.2s）是否有尾音残留需核对 |

### 3.3 事件命名约定（建议，沿用现有风格）

- 现有风格：`snake_case` 短语义（`click` / `build_complete` / `meteor_warning`）。**建议保持**，新增项按 `<域>_<动作>[_<状态>]` 组织，便于分组与总线路由。
- 示例（**仅为命名占位，不代表音色已定**）：`walk_door_open` / `walk_airlock_close` / `walk_interact_denied`（world）、`build_placed` / `build_rejected` / `build_task_cancel` / `facility_upgraded`（ui）、`elevator_ride_loop` / `elevator_arrive`（world/alert）、`chapter_complete`（ui）、`event_solar_storm`（alert）。
- 每条新增事件须同时登记：`bus` / `gain` / `cooldownMs` / `maxVoices` / 采样 or 合成 / 触发条件 / **是否参与空间化** / 是否可被打断。
- 建议新增一份「事件清单 ↔ 触发点」静态核对（Grep `playSound(` 与清单比对，防止孤立引用），纳入 §5 自动栏。

---

## 4. WALK 沉浸式音频打磨清单

> 每条给出：**e2e 可断言什么** / **什么必须真人试听**。严格区分「读数被算出」与「扬声器真的发声」（沿用项目既有口径）。

| # | 打磨项 | 现状 | e2e 能断言（自动） | 必须真人试听（人工） |
|---|---|---|---|---|
| 4-1 | **方向感** | 锚点恒在屏幕中心正前方 ⇒ `pan≈0`；`spatialPanAt` 是纯数学投影，非 PannerNode 实际声像 | 保留 S2（人为侧向坐标 pan 符号 / 对称）；**建议新增**：真实 WALK 交互触发时 `source−listener` 与 `forward` 夹角 <15° 的登记性断言；若引入非正前方音源，断言 `pan ≠ 0` 且随转头变号 | 戴耳机左右转头时声像是否跟随；**前后是否有区分**（equalpower 无前后定位，需确认「正前/正后同声像」是否可接受）；`spatialPanAt` 读数与实际声像是否一致（含俯仰角时口径有差异，见 §1.4） |
| 4-2 | **距离感** | 真实锚点 ≤3 < refDistance 6 ⇒ `gain` 恒 1.0，衰减不激活 | 保留 S1（人为 3/40/160m 单调）；**建议新增登记性断言**：`WALK_INTERACT_RANGE(3) ≤ SPATIAL.refDistance ⇒ 真实交互 gain 恒 1`；调参后补「near/far 有可辨差异」断言 | 走近 / 远离设施时音量变化是否可辨；月面 / 站内 / 地球三处衰减斜率是否一致（对应 §1.2 尺度差）；不可辨则该项判不通过 |
| 4-3 | **遮挡感** | **完全缺失**：无 occlusion 射线、无低通、无 `ConvolverNode`、无 per-area 滤波；三总线为纯 GainNode | 当前**只能断言「无遮挡处理」这一事实**。若将来实现，应断言「遮挡命中时 gain 系数 <1 或低通截止频率下降」，并断言隔墙前后读数不同 | 站内隔墙 / 气闸门关闭时声音是否「闷」；电梯轿厢内金属混响强度；**月面真空传声口径**（科幻作品常用舱内无线电 / 骨传导处理）——此三项**必须先由用户拍板听觉方向**，不能由 e2e 判定 |
| 4-4 | **UI 音保持 2D 的必要性** | `ui` / `alert` 恒 2D（sound.ts L234–235、L602–605），S5 已断言 `click` 不产生 PannerNode | 建议把 S5 **从单一 `click` 扩到全 `ui` + `alert` 清单**（`error` / `build_complete` / `dock` / `meteor_warning` / `earth_stop`）：WALK 下逐一播放，`activePanners` 不增、`last.id` 不变 | WALK 中触发陨石预警 / 停转警报，确认声像**居中**且音量**不随走位 / 转头**变化；确认全局警示语义未被误读为「来自某个方向」。必要性成立：按钮与全局警报若空间化，会随玩家朝向偏到一侧或忽大忽小，破坏信息可靠性 |
| 4-5 | **性能：PannerNode 回收** | `finishVoice` 显式 `disconnect()` + `spatialVoices` 回落；S7 已断言单次播放创建 1 → 回收 0 | 建议扩为**连续 ≥20 次** WALK 空间播放 / 反复进出 WALK ≥20 次：断言 `activePanners` 与 `spatialVoices` 每轮回 0、不单调增长；断言回收窗口 ≥ 采样真实时长（防截尾）；与 `quality-lead` / `engineering-lead` 的内存门联动（**本轮不直连，供你转达**） | 长跑 WALK 30 分钟（对齐 `docs/验收-桌面版-检查单.md` C10 全程帧率体感）确认无爆音 / 卡顿 / 音量异常；核对 R-1（suspend 后并发限流漂移）在桌面版最小化时是否可感知 |
| 4-6 | **listener 同步时机** | `syncListener` 只在播放瞬间调用（非每帧），是明确的性能取舍 | 可断言「长音播放期间 `listener` 快照不随相机更新」 | 长音（`warp` 4.2s / `earth_stop` 3.6s）期间转头声像不跟随是否可接受；建议这类长演出音继续走 `alert` / 2D，本项仅登记不需改造 |
| 4-7 | **WALK 交互音闭环** | 见 P0-1：锚点已发布但无事件消费 | 建议新增 e2e：模拟按 E 开门 / 全息台 / 登舰，断言 `audioSnapshot().log` 出现对应 `reason='ok'` 条目，且 `spatial().last.source` 与射线命中点一致 | 每个 WALK 交互的即时反馈是否与视觉同步、音量是否与 2D UI 音层次协调 |

---

## 5. 发布前音频验收判据

### 5.A 自动栏（e2e / 静态，可直接扩现有脚本）

| # | 判据 | 依据 / 落点 |
|---|---|---|
| A-1 | `e2e-audio.mjs` **8/8 全绿**：10 个 .ogg HTTP 200、首次触发合成兜底不哑火、缓存后走真实采样、静音拦截采样路径、`meteor_warning` 保留合成、日志计数、console.error=0 | 前序基线，保持 |
| A-2 | `e2e-t5-04.mjs` **17/17 全绿**：inverse+equalpower 参数、3/40/160m 单调衰减、pan 左右对称、listener 跟随、退出 WALK 关闭、UI/非 WALK 不产生 PannerNode、节点回收 0 | 前序基线，保持 |
| A-3 | **新增** S5 扩到全 `ui`/`alert` 清单 2D 断言（§4-4） | 建议 |
| A-4 | **新增** 连续 ≥20 次空间播放 / 反复进出 WALK 的 `activePanners` 回收断言（§4-5） | 建议 |
| A-5 | **新增** 登记性断言：真实 WALK 锚点距离 ≤ `refDistance` ⇒ `gain` 恒 1（§1.3 / §4-2），把隐性限制显式化 | 建议 |
| A-6 | **新增** 事件清单覆盖断言：每个已登记交互动作（P0 三项优先）触发 `audioSnapshot().log` 中 `reason='ok'` 条目 | 把 P0 缺口转成可回归判据 |
| A-7 | **静态核对**：11 个 `SoundId` 在 `SOUND_SPECS` 均有定义；`SAMPLE_MAP` 10 条 URL 与 `public/audio/*.ogg` 一一对应、`LICENSE-CC0.txt` 存在；Grep `playSound(` 与事件清单比对无孤立引用；三条总线 / MASTER 常量存在 | 建议做成静态脚本 |
| A-8 | `tsc -b` 0 错、`npm run build` 通过、`console.error / pageerror = 0`；`regression.mjs` 矩阵含 `e2e-audio` / `e2e-t5-04` / `e2e-f1` | AGENTS.md 完成定义 |
| A-9 | **桌面版专项（见 §6 风险）**：Tauri 打包后 `/audio/*.ogg` 资源可达（现 A1 仅验 dev server / vite 产物） | 建议补 |

### 5.B 人工栏（对齐 `docs/验收-桌面版-检查单.md` C 表；现 C1–C11 **无任何音频项**，建议新增 C12–C17）

| # | 判据 | 通过标准（**主观项，须真人签字，不由 e2e 判定**） |
|---|---|---|
| H-1 | 三类空间各走一遍（月面 / 站内 / 地球电梯基地），耳机双声道 | 近远音量变化可辨、左右声像跟随转头、无爆音 / 削波 / 忽大忽小；三处衰减斜率差异可接受 |
| H-2 | 静音全路径 | `PauseOverlay` 开关、WALK 中静音可达性、取消静音淡入无爆音、localStorage 跨刷新持久化、静音期间长音被 50ms 淡出 |
| H-3 | 四场演出（点火 / 停转 / 万机点火 / 启航） | 音量层次符合 alert>world>ui、无削波、跳过演出无残留尾音、分幕 cue 与画面同步 |
| H-4 | 采样兜底抽查 | 断网或临时移走一个 `.ogg` 后触发对应音效，确认合成兜底不哑火、下一轮恢复采样 |
| H-5 | 长跑 | WALK 30 分钟 + 反复进出 WALK ≥20 次，无音量异常 / 节点泄漏体感（与 PH6-ENG-01 内存门联动） |
| H-6 | 14s 电梯乘梯 | 乘梯音（若补）与 `elevatorRideClock` / HUD 进度同步、到站提示明确、无穿帮静默段 |
| H-7 | **听觉方向拍板项** | ①月面真空传声口径（无线电 / 骨传导 / 写实无环境声）；②站内与电梯轿厢的混响与遮挡强度；③是否引入 HRTF / 非正前方世界音源。**未拍板前此项不得判「通过」**，需用户明示 |
| H-8 | 留证 | 每个检查点至少 1 张截图 + 主观听感记录，存 `screenshots/manual-acceptance/`，并把结论回填 T8-04 |

---

## 6. 交付摘要 · 关键听觉决策 · 风险 · 待审批 · 下一步

**产出摘要**：完整 Markdown 草案（即本消息正文），覆盖 5 项 Deliverables；**未写入 `production/polish/PH6-AUD-01-audio-polish.md`，待你确认 Output Path 后写入**。音频事件清单状态：11 个 SoundId 全部登记完毕，另标出 **3 项 P0 + 8 项 P1 缺反馈动作**及建议命名约定。

**关键听觉决策（3 条，均需你/用户确认）**：
1. **保留 `equalpower`，不换 HRTF** —— 当前音源全在正前方近场，HRTF 无收益、徒增开销；HRTF 列为「先有非正前音源后」的未来选项。
2. **空间化的主要瓶颈不是调参，而是音源选取与单位归一化** —— 建议优先做「世界事件音用事件自身坐标」+「统一米制归一化（纯数据层）」，再谈 `refDistance` / `rolloffFactor` 微调。
3. **保持现有总线层次 `alert 0.95 > world 0.75 > ui 0.55` + `MASTER 0.6`**，仅建议补「全局限幅器 + 全局 voice 上限」兜底削波。

**与引擎 / 中间件相关的风险**（项目为原生 Web Audio，无 Wwise/FMID，Tauri/WebView2 桌面化）：
- **R-3（新发现）**：`warmSample` 用 `fetch('/audio/xxx.ogg')` 绝对路径；PROGRESS §88 与 `e2e-audio` A1 只验了 dev server / `dist/audio/` 产物，**未验 Tauri 打包后 WebView2 的 asset 协议解析**。桌面版若资源不可达会永久落到合成兜底（不哑火但听感退化）。建议列入 A-9 与 H-4。
- **R-1**：`window.setTimeout` 与 `AudioContext` 时钟在 `suspendAudio()` / 桌面最小化时错配，声部计数提前释放（§2.3）。
- **R-4**：WebView2 的 `sampleRate` / 自动播放策略与 Chrome 可能有差异；`SoundBridge` 用 `pointerdown` + `keydown` capture 解锁已覆盖首次手势，但桌面冷启动首帧时机仍建议人工确认（H-2）。
- **R-5**：无 HRTF / 无 `ConvolverNode` / 无 occlusion，属 Web Audio 原生能力范围内的**设计取舍**，非中间件缺陷；若要混响需新增节点与 CPU 预算评估（与 PH6-ENG-01 联动）。

**待用户审批项**：
1. 是否确认 Output Path `production/polish/PH6-AUD-01-audio-polish.md` 并允许下一轮写入；
2. H-7 三项听觉方向（月面真空传声口径 / 站内·电梯混响遮挡强度 / HRTF 与非正前音源）**必须由用户拍板**，我不擅自定；
3. P0 三项（WALK 交互音、建造放置音、失败提示音）是否纳入本阶段排期，以及新增 SoundId 的命名与总线归属；
4. 是否接受「master 加限幅器 + 全局 voice 上限」这一实现规格（需转 `engineering-lead` 评估，本轮未直连）。

**下一步建议（按优先级）**：
1. 你确认 Output Path → 我写入正式文档；
2. 先把 P0-1 的「WALK 交互音事件」补上，才能让 T5-04 空间音频在玩法内真正可闻（这是 P1 目标的最小闭环）；
3. 补 A-3 / A-4 / A-5 / A-9 自动断言 + C12–C17 人工检查项，形成发布门；
4. 与 `quality-lead`（发布门/回归矩阵）、`engineering-lead`（内存/CPU 预算、限幅器与全局限流实现）、`art-director`（视觉情绪 ↔ 听觉调色板对齐）协同 —— **按你的 Handoff 指令，本轮我未直连，请由你转达**；
5. 所有调参（§1.5 / §2.4）须在真人试听后再定值，本轮给的是建议区间，不是结论。

---
（草案正文结束。重申：本轮为纯只读诊断，未创建或修改任何文件与目录，未运行任何测试，未提交 git。）
