# 重构状态（REFACTOR-STATUS）

对应规划：`docs/重构规划-2026-12-17.md`。基线 tag `baseline-v0.8`（`acd1a68`）。

## 已完成

- **阶段 0 · 冻结基线**：打 tag `baseline-v0.8`；门禁口径固定为 `tsc -b` / `eslint src` / `vitest run` / `vite build`。
- **阶段 1 · 状态与持久化地基**
  - `src/game/viewTypes.ts` + `src/game/viewMachine.ts`：视图/过场纯函数状态机（44 条单测）。
  - `src/persistence/`：schema v3 信封、v1/v2→v3 迁移、损坏存档 `.bak` 隔离、prestop 备份、槽位导入导出、离线结算（28 条单测）。
  - `src/store/` 拆为 facade + `worldSlice` / `sessionSlice` / `saveSlice` / `initial`，外部只依赖 `useStore` 导出面。
- **阶段 2 · 设计系统**
  - `src/index.css` 顶部 `@theme` 语义 token（背景/面板/描边/文字/强调色/金/警示/成功/紫），组件层统一走 token。
  - `src/ui/icons.tsx`：25 个内联 SVG 图标，取代 emoji/字符图标。
  - `src/ui/primitives/`：`Panel` / `Button` / `SectionLabel` / `ProgressBar` / `Tag` / `Stat`。
  - 全量令牌化：`text-[8..11px]` 443 处 → `text-xs`；hex 工具类 937 处 → 216 处剩余（多为个别强调色）。
- **阶段 3 · 逐屏重做（进行中）**
  - `TopBar.tsx`：整文件重写，细粒度 selector（`useShallow`）+ 原语 + 图标。
  - `StartScreen.tsx`：控制台按钮/入口/装载条改用 `Icon` + `ProgressBar`，去除 `▶ ● ○ ▸ ↗` 字符图标，保留 e2e 契约文本与 `data-testid`。
  - `BootOverlay.tsx`：重做为纯 CSS 星空 poster + 三段真实探针步骤条 + 进度线，不写假进度。
  - 全仓 `useGame()` 整 store 订阅已清零。

## 未完成

- 阶段 3 其余屏幕（BottomBar / BuildMenu / FacilityPanel / ObjectivePanel / 事件面板等）的逐屏重做：当前仅完成 token 化，未重排信息层级；剩余字符图标约 23 个文件。
- 阶段 4：`Models.tsx`（3,254 行）等 3D 文件拆分。
- 阶段 5：Tauri 存档落盘（`tauri-plugin-fs`）与 e2e 入 CI。
- 规划中的 `docs/PRODUCT.md`、`docs/DESIGN.md` 尚未独立成文。

## 门禁现状

- `npx tsc -b`：0 错
- `npx eslint src`：0 error / 77 warning
- `npx vitest run`：21 文件 229 passed
- `npx vite build`：通过（约 18s）
- 无头 Chromium 启动屏：0 console error，`data-testid` 三项均存在，截图 `screenshots/refactor-start.jpg`