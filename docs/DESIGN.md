# 设计系统与视觉规范 · 《移山计划 · 地月方舟》

> 来源：`src/index.css` 的 `@theme` 语义 token + `src/ui/primitives/` 原语 + `src/ui/icons.tsx`。
> 改动 UI 前先读本文，避免再出现 hex 字面色与字符图标。

## 1. 视觉方向

- **基调**：深空冷蓝重工业 HUD（背景近黑蓝，面板半透明玻璃，1px 冷蓝描边，青色强调 + 金色辅助）。
- **标题屏**：《流浪地球》风格万机喷流地平线海报（`public/textures/start-earth-wandering.jpg`），左侧压暗保护文案，右侧指挥控制台。
- **地球**：冰封昼面贴图（`earth-day-frozen-4k.jpg`）+ 2000+ 点喷流场 + 大陆地面辉光壳 + 冷蓝大气 + 冷青蓝极光 + 深蓝星云背景幕布。
- **原则**：去模板感、无 emoji 图标、字号不低于 12px（`text-xs`）、正文对比度 ≥ 4.5:1、不滥用发光。

## 2. 颜色 token（`@theme`）

| 分组 | token | 值 | 用途 |
| --- | --- | --- | --- |
| 背景 | `--color-bg` | `#03050a` | 最底层深空 |
| | `--color-surface` | `#0a121c` | 次级底 |
| | `--color-surface-2` | `#04121a` | 深面板底 |
| | `--color-panel` | `#071522` | 面板底 |
| 描边 | `--color-line` | `#1d3242` | 常规描边 |
| | `--color-line-strong` | `#2c4356` | 强调描边 |
| 文字 | `--color-ink` | `#dff6ff` | 主文字 |
| | `--color-ink-2` | `#bfeaff` | 次亮 |
| | `--color-ink-dim` | `#9fd9ef` | 正文 |
| | `--color-ink-muted` | `#7fb4cc` | 弱化说明 |
| | `--color-ink-faint` | `#5f8299` | 最弱（仅辅助） |
| 强调 | `--color-accent` | `#35e0ff` | 主强调青 |
| | `--color-accent-2` | `#7fd8ef` | 浅青 |
| | `--color-accent-3` | `#5fd3ef` | 中青 |
| 辅助 | `--color-gold` / `--color-gold-2` | `#ffd9a0` / `#ffe7c4` | 金色（资源、高级态） |
| | `--color-amber` | `#ffb066` | 提醒 |
| 语义 | `--color-warn` | `#ff6a1a` | 警告 |
| | `--color-ok` | `#7cffb2` | 正常/成功 |
| | `--color-danger` | `#ff8a8a` | 危险/失败 |
| | `--color-violet` | `#c79bff` | 稀有/科技 |

Tailwind v4 由 `@theme` 自动生成 `text-*` / `bg-*` / `border-*` 等同名工具类（如 `text-accent`、`bg-panel/90`、`border-line`）。字体：`--font-ui`（界面）/ `--font-num`（等宽数字 `font-mono-num`）。

## 3. 原语（`src/ui/primitives`）

- `Panel`：全息玻璃面板；`tone: glass | gold | solid`，`cut`（切角）、`corner`（角标）、`scanlines`。
- `Button`：`variant: primary | ghost | gold | danger | dark`，`size: sm | md | lg`，`active` 激活态。
- `SectionLabel`：分区小标题（`hint` 右侧提示，`tone: accent | gold | ink`）。
- `ProgressBar`：`value 0..1`、`tone: accent | gold | ok | warn | danger`、`pulse` 动画、`label`。
- `Tag`：小徽标（`accent | gold | warn | ok | danger | neutral`）。
- `Stat`：数值 + 标签读数块。
- `cx`：class 合并工具。

新增 UI 先组合这些原语；缺什么先补原语再用于页面。

## 4. 图标（`src/ui/icons.tsx`）

单一 `Icon` 组件按 `name` 渲染内联 SVG（stroke=currentColor）：
`moon earth anchor cube sparkle info play pause arrow-left arrow-right arrow-up-right settings build save sound-on sound-off warning check close sun clock rocket chevron-right chevron-down target`。
禁止使用 emoji / 几何字符（▶ ● ○ ▸ ⬡ ◈ 🔥 等）当图标。

## 5. 布局与 HUD 分层（自下而上）

1. 3D Canvas（`z-0`）
2. 游戏 HUD（`z-20` 左右）：TopBar（顶栏资源/星球切换）、Left 面板（章节目标/事件）、CenterHud（章节与告警）、BuildMenu / FacilityPanel / BottomBar、`vignette` 暗角
3. 全屏遮罩层（暂停 / 演出 / 教程，`z` 更高）
4. 启动屏 `StartScreen`（`z-[100]`）与 BootOverlay

关键契约：`data-testid` 与按钮中文名被 e2e 依赖，改版必须保留（`start-panel`、`save-slots`、`asset-progress`、`objective-toggle`、`build-menu-toggle`、`event-log`、`facility-*`、`pause-*`、`choice-*`、`earth-marble` 等）。WALK 模式下由 `body.walk-mode` 统一隐藏带 `data-walk-hide` 的经营 HUD。

**视图专属 HUD 门控**：地球宏观视角（`view='game' && planet='earth'`）不渲染 `PlayerHUD` 的准星/操作提示与月面小地图；`view='port'` 有独立 `PortViewUI`。

## 6. 3D 与着色器约定

- 仅 R3F 声明式（JSX mesh / `useFrame`）；`src/game` 不依赖 three。
- 大量同类对象用 `Points` / `InstancedMesh`：`EnginePlumeField`（2000 喷流点 + 外晕 Sprite + 地面辉光壳，合计仅 3 个 draw call 级对象）。
- 程序化贴图优先：`src/three/earth/glowTexture.ts`（`radialGlowTexture` / `pointSpriteTexture`）、`Aurora.tsx` 帷幕贴图、`EarthSun.tsx` 太阳径向贴图。
- 静态贴图放 `public/textures/`：
  - `earth-day-frozen-4k.jpg` 冰封昼面、`earth-night-4k-hi.jpg` 夜灯、`earth-clouds-4k-hi.jpg` / `earth-clouds-alpha-2k.png` 双层云
  - `earth-landmask-2k.png` 陆地掩码（喷流落点 / 地面辉光共用同一口径）
  - `start-earth-wandering.jpg` 标题屏海报
- 后期（Bloom / 冷色调 / 扫描线）由 `PostFX.tsx` 统一处理；因经过输出编码，自定义背景着色器需使用**线性空间暗值**。
- 相机所有权：`SceneCanvas` 的 `EarthArrivalRig` / `HeroShotRig` 通过 `cinematicCamera` 旗标与 OrbitControls 互斥；`OrbitCameraRoot` 保证非第一人称时相机挂回 scene 根。

## 7. 性能预算（无头软渲染口径）

- 主线程首屏：大贴图走 2048 降采样（月面天空地球）、4K 主地球按需；重件用 `<Deferred frames>` 分帧挂载；各子组独立 `<Suspense>`。
- 画质档 `fxQuality`：`low` dpr 上限 1.0 / `auto·medium` 1.25 / `high` 1.5；升空/飞行段临时降 dpr。
- 新增特效前先估 draw call 与像素填充，必要时做成单 `Points`/单 mesh 的着色器方案。

## 8. 验收方式

- 无头 Edge（Playwright `channel: 'msedge', headless: true`，`--use-angle=swiftshader`），截图到 `screenshots/`；禁止桌面控制/全屏截图（见用户偏好）。
- 调试脚本放 `.tmp/`（已 gitignore）：`shot-start.mjs` / `shot-hud.mjs` / `shot-earth.mjs` / `probe-arrival.mjs`。