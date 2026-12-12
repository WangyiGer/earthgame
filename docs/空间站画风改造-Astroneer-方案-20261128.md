# 空间站画风改造方案 · Astroneer Style（Step 1 · 已确认并落地）

> 版本 v1 · 2026-11-28 · 角色：Art Director（Agent 1）× Environment Modeler（Agent 2）联合输出
> 范围：`view === 'station'` 站内全部可见层（GLB 壳体材质 + 四层叠加几何 + 灯光 + 后期 + 站内 HUD 发光感）
> 不动：`src/game/stationLayout.ts`（碰撞/行走域真值）、`collisionRegistry` 注册口径、门/交互逻辑、`package.json`

---

## 0. 现状诊断（基线实测，`screenshots/station-astroneer/before/`）

| 机位 | Draw Call | 三角形 | 平均亮度 lum | 中性灰 gry | 橙 org | 青 cyn | 观感 |
|---|---|---|---|---|---|---|---|
| 01 到站厅出生位 | 208 | 111k | 105 | 24% | 1.4% | 3.8% | 黑门板 + 一团黄光 |
| 02 气闸特写 | 250 | 81k | **70** | 8% | 0.8% | 6.8% | 纯黑门叶、冷蓝窗 |
| 03 到站厅全景 | 306 | 118k | 103 | 79% | 0.0% | 0.5% | 一片米灰，无色 |
| 04 环廊纵深 | 144 | 78k | **85** | 64% | 0.2% | 1.4% | 黑机柜 + 灰地 + 暗屏 |
| 05 控制舱 | 86 | 62k | **63** | 11% | 0.2% | 22.7% | 死黑 + 青蓝泛滥 |
| 06 泊位舱 | 70 | 61k | **43** | 31% | 0% | 0.5% | 近乎全黑 |

**压抑的根因（按贡献排序）**：
1. 曝光：`StationExposure` 把 `toneMappingExposure` 压到 **0.55**（注释自述「暗调高反差」）。
2. 环境光：`ambientLight 0.16 (#3a4658)` + `hemisphereLight 0.08`，几乎无底光；`scene.environmentIntensity 0.25`。
3. 材质：舱壳 `HULL #2a333f / FLOOR #20282f / FRAME #3a4652`、机柜贴图 `#1a222c→#2b3542`、GLB `STA_DarkMetal` 带近黑贴图、地板被 `multiplyScalar(0.6)` 压暗。
4. 双重暗角：`PostFX` station 分支 `<Vignette offset .26 darkness .24>` + `App.tsx` 全局 DOM `.vignette`（四周 42% 压黑）。
5. 灯具偏冷（`#cfe0ee`）、灯具本体是扁盒，无 Astroneer 的「球形灯」语言。
6. 青蓝全息/屏占比过高（控制舱 cyn 22.7%），与暖白壳体脱节 → 「画风混乱」。

尺度真值（射线实测，GLB）：地板顶面 **y=0.15**、环廊天花 **y=2.29**、内筒玻璃 r=3.6、外筒窗带 r=7.5（窗带玻璃 y≈0.96…1.56，其余高度为白甲）、到站厅天花 **y=2.23**（HoloGlow 面板）、厅西侧隔墙 x≈1.545、连廊顶 y=2.25、玩家眼高 0.26。

---

## 1. 《色彩与材质 Token 表》（Art Director）

### 1.1 三主色 + 辅助色

| Token | Hex | 占比 | 用途 |
|---|---|---|---|
| `warmWhite` 暖白 | `#f4efe6` | ~60% | 壳体/隔墙/立柱/门框/肋拱/气闸腔体（GLB WhiteArmor 同色） |
| `astroOrange` 亮橙 | `#ff7a2f` | ~15% | 粗管线①/门框/休眠舱饰边/灯座/警示牌（替代黄黑条纹的主视觉） |
| `teal` 青绿 | `#2fc4b2` | ~10% | 粗管线②/IVA 扶手/全息台/导视环/铭牌描边（替代冷青 #58c8ff） |
| `softGrey` 柔灰 | `#cfd4d8` | 地板/次级板 | 模块地板次级色、机柜侧板、天花 |
| `glassSky` 天蓝玻璃 | `#bfe9ff` | 窗 | GLB 窗带、气闸玻璃顶盖（透明 0.3） |
| `honey` 蜜黄 | `#ffd166` | 灯 | 球形灯/灯带自发光（替代 #fff2dd 点光色 → `#fff1dc`） |
| `navy` 深海军 | `#132437` | <3% | 仅屏幕底/铭牌底（保持全息可读性，不做大面积） |

规则：青绿/亮橙只做「点缀」，单一画面内青绿面积 ≤ 6%（像素签名 cyn ≤ 6）、点缀色合计 ≥ 3%。

### 1.2 两种材质

| 材质 | 参数（MeshStandardMaterial） | 适用 |
|---|---|---|
| **M1 磨砂金属** `frosted` | `metalness 0.35` · `roughness 0.6` · `envMapIntensity 0.5` · color ∈ {warmWhite, softGrey, astroOrange, teal} | 壳体、肋拱、管线、门框、机柜、铺位 |
| **M2 发光玻璃** `glowGlass` | `transparent` · `opacity 0.3–0.45` · `roughness 0.08` · `metalness 0` · `emissive` 同色 × `0.6` · `depthWrite false` | 气闸玻璃顶盖、休眠舱观察窗、控制舱屏面 |
| （派生）**树脂发光** `resin` | `emissive = color` · `emissiveIntensity 1.2–1.8` · `toneMapped false` → 过 Bloom 阈值泛光 | 灯带、球形灯、导视环、全息件 |

GLB 8 材质重映（`StationModel` 内 EMISSIVE 表扩展为「色彩 + 材质」表）：

| GLB 材质 | 现在 | 改为 |
|---|---|---|
| STA_WhiteArmor | 固有色 f3f6f9、emissive 0.1 | color `#f4efe6`、roughness 0.6、metalness 0.08、emissive 0 |
| STA_FloorPlate | ×0.6 压暗、emissive 0.06 | color `#e9e3d8`、roughness 0.7、metalness 0.05、emissive 0（上面再铺模块地板） |
| STA_DarkMetal | 近黑贴图、metal 0.55 | **去贴图** → color `#9aa3ab` 磨砂中灰（低多边形平面感），metal 0.35、rough 0.6 |
| STA_WindowBands | 固有色 0.05、emissive 0.45 | color `#bfe9ff`、emissive `#dff6ff` × 1.3（读作「窗外天光」） |
| STA_HoloGlow | 固有色 ×0.22、emissive 0.22 | color `#2fc4b2`、emissive `#5fe0d0` × 0.7（厅顶青绿光板） |
| STA_WarmGlow | emissive 0.4 | emissive `#ffb066` × 1.0 |
| STA_WarningHazard | 贴图、emissive 0.45 | 保留黄黑贴图，emissive `#ff8a3d` × 0.6 |
| STA_Beacon | 1.0 | 不动 |

### 1.3 几何规范

- 一律圆角：盒体用 `RoundedBoxGeometry`（倒角 ≥ 0.015，复用 `Greebles.mergedBeveledBoxes`）；舱体/灯用 `CapsuleGeometry`/球；环件用 torus。**禁止**出现边长 > 0.1 的直角盒外露（现有 `HallDressing`/`AirlockGate`/`CabinShell` 的裸 `boxGeometry` 全部换圆角）。
- 圆柱分段 ≥ 12、球 16×12、torus 径向 10。
- 「粗壮」口径：彩色主管半径 **0.05**（现有电缆 0.016 的 3 倍），每 6° 一个管箍。
- 模数：地板砖 **0.45**（缝 0.03）、肋拱每 **30°**（12 柱位）、灯球每肋拱顶 1 颗。
- 合并纪律：同类件 → `mergeGeometries` 单 mesh / `InstancedMesh`，新增件总数 **≤ 14 draw call**。

---

## 2. 几何改造清单（Environment Modeler）

### 2.1 新增 `src/three/station/StationAstroneerKit.tsx`（纯 R3F 声明式，全部 `raycast={RAYCAST_OFF}`、不注册碰撞）

| 组件 | 内容 | Draw Call |
|---|---|---|
| `RingRibs` | 12 道「胶囊舱段」肋拱：torus 半拱 r=2.07（从地板 0.15 到天花 2.29）、截面 0.06、暖白磨砂，落在每根立柱正上方（30°k，r 5.55），把环廊切成 12 个拼接舱段 | 1（merged） |
| `PipeRing` | 3 条粗主管沿外筒壁上方（r 6.78，y 1.90 / 2.02 / 2.13）：亮橙 / 青绿 / 蜜黄，`mergedRods` 按颜色分 3 组；避让两舱门洞 ±12° | 3 |
| `PipeDrops` | 12 根立柱位的竖向落管（立柱内侧 r 5.25，从 y 2.1 落到 0.3）+ 管箍，亮橙/青绿交替 | 1（merged）+1（箍） |
| `FloorTiles` | 模块化方形地板：0.45 圆角砖 ×≈470（环廊 r 4.05…6.9 + 到站厅 + 连廊），`InstancedMesh` 逐实例色：暖白 70% / 柔灰 25% / 亮橙或青绿 5%，顶面 y 0.17 | 1 |
| `OrbLamps` | 12 颗球形灯（r 0.07，蜜黄树脂发光）挂在肋拱顶 | 1 |
| `AirlockCanopy` | 气闸舱「透明玻璃顶盖」：半圆柱玻璃（r 0.78，x −0.1…1.0，y 1.45…2.23）+ 3 道暖白半拱肋 + 亮橙饰边 | 3 |
| `CapsulePod` | 休眠舱重塑为「透明发光胶囊舱」×2 叠放（壳 0.52×0.28×0.30 圆角 + 蜜黄发光玻璃前面 + 青绿状态条）；**保留 name `station-sleep-pod` 与碰撞 r 0.55** | 3 |

### 2.2 修改 `src/three/StationInterior.tsx`

- 灯光块 → 见 §3；`fogExp2` 保持深空色 `#04060c`（窗外是太空，不改浅色，否则星点被洗灰）。
- `StationModel`：材质表按 §1.2 重写（去地板压暗、去 HoloGlow 压暗）。
- `AirlockGate`：门洞腔体侧墙/门楣 → 暖白圆角、高度收到 1.42 让位玻璃顶盖；`station-link-pipes` 改为气闸舱两侧粗管线（亮橙/青绿，r 0.05），**name 保留**；CAUTION/UEG/铭牌/阀轮/门锁屏/蒸汽 **全部保留**（e2e-station-cine C1–C6）。
- `AirlockDoor`（`src/three/AirlockDoor.tsx`）：门叶 `#53687a` → 暖白磨砂 + 亮橙中条，观察窗 → 天蓝玻璃发光，门框 → 亮橙圆角。逻辑零改动。
- `HallDressing`：座椅/储物柜/灭火器 → 暖白 + 青绿/亮橙，裸盒改圆角。
- 挂载 `<StationAstroneerKit />`（位于 `StationOutfitting` 之后、`StationCabins` 之前）。

### 2.3 修改 `src/three/StationOutfitting.tsx`

- 机柜正面贴图重绘：暖白抽屉阵 + 柔灰格栅 + 亮橙把手 + 蜜黄状态灯（底 `#e9e3d8`，不再有青蓝像素）。
- 软储物包调色 → 暖白/柔灰/亮橙；IVA 扶手 `#3a6ea8` → `teal`；电缆 `r 0.016` → `0.03`，色 亮橙/青绿/蜜黄。
- 灯带 `emissiveIntensity 0.5/0.85` → `1.3`（toneMapped false 过阈泛光）；`RingFillLights` 0.45 → 0.7。
- `SleepPods` 替换为 `CapsulePod`（同位、同碰撞）；`ExerciseNook` / `GalleyNook` 配色换 Token、裸盒圆角。所有 name 保留。

### 2.4 修改 `src/three/station/StationCabins.tsx`

- `HULL/FLOOR/FRAME` 常量 → `warmWhite / softGrey / astroOrange`；顶板 `#1a222c` → 柔灰；控制台/铺位/货箱裸盒 → 圆角 + Token；屏面保持深海军底（小面积）。`CabinShell` 与道具位置/碰撞 **零改动**。

### 2.5 修改 `src/three/StationInteriorFX.tsx`

- `CYAN '#58c8ff'` → `teal`；导视环 opacity 0.12 → 0.35、灯点 `emissiveIntensity 0.5` → 1.2；遥测屏底改 `#132437`、字色提亮；舷窗外地球 `color '#9fb8cc'` → `'#ffffff'`、`emissiveIntensity 0.3` → `0.15`（曝光抬升后防过曝）。应急红灯保留。

---

## 3. 灯光与渲染（Lighting & Rendering TA）

| 项 | 现在 | 改为 | 理由 |
|---|---|---|---|
| `StationExposure` | 0.55 | **1.0**（截图微调 ±0.1） | 整体提亮近一倍，消灭死黑 |
| `ambientLight` | 0.16 `#3a4658` | **0.75 `#fff3e6`** | 偏暖白高底光，阴影不再纯黑 |
| `hemisphereLight` | 0.08 | **0.5**（天 `#eaf6ff` / 地 `#c9b9a6`） | 上下渐变、舱内有「空气感」 |
| 12 柱位 pointLight | 0.85/0.6 `#cfe0ee` dist 9 | **1.3/1.0 `#fff1dc`** dist 10 | 暖白主光；灯具本体改为 `OrbLamps` 球灯（柱位夹具 name 保留、改胶囊形） |
| 到站厅主灯 ×2 | 1.0 / 0.8 | **1.5 / 1.1**，加 2 颗 r 0.14 大球灯 | 厅是第一印象 |
| 连廊补光 | 0.9 | 1.1 | 气闸区不再黑 |
| `scene.environmentIntensity` | 0.25 | **0.55** | 磨砂金属有柔和高光，不发闷 |
| PostFX station 分支 | Bloom 阈 0.58 强 1.15 + **Vignette** | **删 Vignette**；Bloom 阈 **0.72** 强 **0.9** 半径 **0.85**（mipmapBlur，宽而柔 = 树脂泛光）；`HueSaturation +0.06`；`BrightnessContrast +0.02` | 只让灯带/球灯/全息过阈，白甲不糊 |
| `App.tsx` DOM `.vignette` | 全视图常驻 | `view === 'station'` 时不渲染（1 行） | 去掉第二重暗角 |
| 站内 HUD（`StationUI.tsx`） | `.holo-panel` | 面板加 `shadow-[0_0_14px_rgba(47,196,178,0.25)]`、标题色 `#7fd8ef` → `#5fe0d0` | DOM 不受 Bloom 影响，用 box-shadow 做「全息发光感」 |

---

## 4. 红线自检（QA & Red Team · Step 3 清单）

1. **collisionRegistry / 碰撞**：`stationLayout.ts` 不动；既有注册 id 全保留：`station-emu-90/270`、`station-prop-barrel-a/b`、`station-prop-container`、`station-prop-powerbox`、`station-sleep-pod`、`station-exercise`、`station-control-console-0…3`、`station-control-holo`、`station-berth-bunk-0/1`、`station-berth-crate-0/1`、`crew-station-airlock/luna-door`。新增几何全部 `raycast` 关闭、不注册碰撞、不进行走域（肋拱贴柱顶、管线在 y ≥ 1.9、地板砖厚 0.02）。验证：`node scripts/e2e-station-walk.mjs`（W1–W15）+ `scripts/e2e-station-style.mjs --label=after` R1。
2. **零新依赖**：`package.json` 不动；`@react-three/postprocessing` 已在依赖内（阶段十已过）；圆角几何用 three 自带 `RoundedBoxGeometry`（Greebles 已在用）。
3. **R3F 声明式**：几何在 `useMemo` 里 build、以 `<mesh geometry>` / `<instancedMesh>` 挂载；无 `scene.add`、无 `new THREE.Mesh` 直接塞场景（沿用 `StationOutfitting` 既有范式）。
4. **Draw Call**：新增 ≤ 14；断言每机位 `calls ≤ 基线 + 16`、`triangles ≤ 基线 + 60k`（style 脚本 R2）。
5. **构建**：`tsc -b` 0 报错、`vitest run` 全绿、浏览器 console 0 报错。
6. **既有 E2E 影响**：`e2e-station-cine.mjs` 的 G1–G3（lum<120 / cyn<3 / gry<45）是**流浪地球暗舱签名**，与本次「明亮通透」目标直接冲突，改造后**必然失败**；建议把 G1–G4 标记为已废弃口径（跳过），保留 C1–C6 细节对象 + E1。`e2e/station-interior.spec.ts`（Playwright）不受影响。

---

## 5. 执行顺序（确认后）

Step 2a Modeler：Kit 新建 → StationInterior 材质/门区 → Outfitting → Cabins → FX → AirlockDoor。
Step 2b Lighting TA：曝光/灯光/环境 → PostFX → App.tsx 暗角 1 行 → StationUI 发光。
Step 3 QA：`tsc -b` → `vitest` → `e2e-station-walk` → `e2e-station-cine`（C1–C6）→ `e2e-station-style --label=after`（R1/R2/R4/R5/R6）→ 代码审阅（声明式 / 零依赖 / 碰撞）。
Step 4：`screenshots/station-astroneer/after/` 六机位 + 与 `before/` 并排对比图。

## 6. 风险与边界

- GLB 地板顶面在 y=0.15：地板砖放 0.17，不碰行走判定（玩家脚在 y=0 域判定，与视觉地板无关，现状亦如此）。
- 曝光抬到 1.0 后舷窗外地球/ISS/星点会同步变亮 → §2.5 已压地球固有色；星点由 Bloom 阈值 0.72 保护。
- 本机内存紧张（空闲 ~1 GB），headless Edge 跑一轮 E2E 约 3–5 分钟；基线已缓存，after 只跑一遍。
- 不触碰：月面/地球/展示间场景与全局 UI 风格（除 StationUI 的发光 class）。

---

## 7. 落地结果（2026-11-28 · 执行记录）

**改动面**：9 个文件修改 + 3 个新增（Kit / 方案文档 / 风格 E2E）；`App.tsx`、`stationLayout.ts`、`package.json` 零改动。

**实测口径微调（相对 §3 初值）**：首轮曝光 1.0 + 环境光 0.75 实测到站厅 lum 211 整片糊白 → 终值曝光 **0.82**、环境光 **0.42**、半球 **0.3**、环境贴图 **0.4**、Bloom 阈 **0.8** / 强度 **0.8**（到站厅 lum 181–199，白甲有明暗）。

**前后对比（同一 6 机位，`screenshots/station-astroneer/`）**：

| 机位 | lum（前→后） | Draw Call（前→后） | 三角形（前→后） |
|---|---|---|---|
| 01 到站厅出生位 | 105 → **181** | 208 → 222 | 111k → 194k |
| 02 气闸特写 | 70 → **196** | 250 → 265 | 81k → 179k |
| 03 到站厅全景 | 103 → **187** | 306 → 319 | 118k → 212k |
| 04 环廊纵深 | 85 → 96（含大片黑太空） | 144 → 154 | 78k → 155k |
| 05 控制舱 | 63 → **183** | 86 → 95 | 62k → 137k |
| 06 泊位舱 | 43 → **188** | 70 → 74 | 61k → 128k |

三角形增量主要来自 470 块圆角地板砖（InstancedMesh 单 draw call）+ RBox（segments=2 圆角）；Draw Call 净增 ≈ +13（含红队审查发现的重复顶盖修复后 -3）。

**QA**：`tsc -b` 0 报错；`npm run build` 通过；`vitest` 142/142；`e2e-station-walk` 18/18（碰撞零回归）；`e2e-station-cine` C1–C6 + E1（G1–G4 已废弃）；`e2e-station-detail` S1–S4 + E1；`e2e-station-style --label=after` R1–R6 全绿。
**核心路径冒烟（AGENTS 完成定义 §5）**：`smoke-4paths` P1–P5（采矿产出/卖货回款/缺料停机/施工待料，资源结算与时间推进）；`smoke-construction` C1–C6（place → 入队 → 完工 → 扣料 → 日志）——两者都在月面 game 视图跑（走共享 PostFX 管线），零控制台报错，确认跨场景无回归。
**零件复用补实**：CapsulePod 几何改用 `Greebles.mergedBeveledBoxes`（复用既有圆角合并器，半径自动按最短边 42% 钳制），与 `ModelWrapper`（工作人员/工业道具链路未动）共同满足「复用现有零件库 + 边角变圆」。

**红队审查（审阅者）**：发现 1 阻断（AirlockCanopy 在 AirlockGate 与 Kit 双挂载 → z-fighting/双重混合/3 个浪费 draw call）→ 已修复（只保留 Kit 一份，绝对坐标同位）；另有 2 条建议（useLayout 内联 build 依赖 → 实测风险低、与存量范式一致；新 E2E 需入库）与 2 条噪声（未用 CEIL_Y 导出已删；RBox 几何未共享仅 VAO 数量问题）。
