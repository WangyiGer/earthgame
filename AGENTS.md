# AGENTS.md — 《移山计划 · 地月方舟》AI 开发铁律

本文件约束所有 AI 编码代理（Cursor / Claude Code / Copilot 等）在本仓库的行为。完整设计见 `docs/02-游戏策划GDD-移山计划地月方舟.md`。

## 技术栈（已锁定，不得替换）

- Vite + React 19 + TypeScript（strict，`noUnusedLocals` / `noUnusedParameters` 开启）
- 3D：Three.js + @react-three/fiber + @react-three/drei
- 样式：Tailwind CSS v4（`@tailwindcss/vite` 插件，配置在 `src/index.css`）
- 动效：framer-motion；状态：zustand
- dev 端口 **5190**（strictPort）；构建 `tsc -b && vite build`

## 架构红线

1. **只用 React Three Fiber 声明式写法**（JSX mesh / useFrame），禁止引入原生 three.js 命令式场景代码；three 仅用于数学对象（Vector3、颜色、几何体常量）。
2. **游戏逻辑全部在 `src/game/`，必须是纯函数**，不得 import DOM、React、three；状态唯一事实源是 `src/store/useStore.ts`（zustand）。为后续 Tauri 桌面化预留。
3. **所有 UI 组件必须用 Tailwind class**，禁止 CSS Module / styled-components；全息样式复用 `src/index.css` 的 `.holo-panel` / `.holo-btn` / `.scanlines` 等工具类。
4. **大量同类对象必须用 `Points` 或 `InstancedMesh`**（卫星、粒子、建筑群、星点），禁止为成百上千个对象创建独立 mesh。
5. **后期特效 `@react-three/postprocessing` 最后阶段（阶段十）才安装**，此前不得引入。
6. 贴图等静态资产放 `public/textures/`，优先 NASA / three.js 官方科学素材。

## 时间与数值口径

- 1 游戏天 = 2 现实秒；速度档 暂停 / 1× / 2× / 4×。
- 月球昼夜周期 28 游戏天（月昼、月夜各 14 天）；地球 1 天。
- 资源键：`power / he3 / water / alloy / components / crew / credits`；建筑定义集中在 `src/game/constants.ts`，数值改动只允许改这一处。
- 建筑三级：L0 设施 / L1 巨构 / L2 奇观；L1+ 有多阶段建造（`phases`）。

## 完成定义（每一步都必须满足）

1. `npm run build` 通过，TypeScript 0 报错。
2. `npm run dev` 启动后浏览器控制台 0 报错（favicon 404 除外）。
3. 新增交互必须可运行验证；用 `scripts/shot-stage1.mjs` 同款 Playwright（系统 Edge：`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`）截图留档到 `screenshots/`。
4. 不删除、不重写用户未要求改动的文件；优先小步编辑。
5. 提交前自测核心路径：地月切换、建造放置、时间倍速、资源结算。

## 路线图（详见 GDD §10）

①HUD 外壳（已完成）→ ②月球 3D 场景 → ③地球场景+切换镜头 → ④建造网格系统 → ⑤资源循环+Worker tick → ⑥L1 巨构+地月物流 → ⑦发动机四阶段+点火+停转 → ⑧L2 奇观 → ⑨事件+章节+结局 → ⑩后期特效+性能+存档 → ⑪Tauri 桌面化。
