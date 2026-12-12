# PH6-IMPL-02 · 三段式内存量具与字节探针规格

> **状态**：技术实施规格（Spec / 草案）。本轮只产「规格 + 可执行脚本」，**不改任何源码、不跑全量内存验收**。
> **作者**：impl-spec-2（技术实施线 Spec-2 执行者） · **轮次**：Phase 6 / PH6-IMPL-02（P0）
> **派活**：team-lead · **依据**：用户裁决 D2-2、D3（2026-11-07 生效，见 `production/polish/PH6-PHASE6-gate-review.md` §1）
> **输出路径**：`production/polish/specs/PH6-IMPL-02-memory-meter.md`（本文件）
> **证据截止**：工作树 `git status` 于 2026-11-07；所有「推算/未实测」项在 §6 显式标注，未把推算写成实测。

---

## 0. 本轮定位与用户裁决对齐

| 裁决 | 本 Spec 如何落实 |
|---|---|
| **D2-2** 内存口径改三段式；**暂不调整 800/900 绝对数字**；拿到真实字节探针数据前**冻结 KTX2 与 GLB 缓存改造** | 定义 S1/S2/S3 三段（§3）；`accept-desktop-memory-v2.mjs` 的 `THRESHOLDS.s2* = null`、报告 `verdict=PENDING`、**完全不出现 800/900 判定**；本轮不实施任何资产压缩（`KTX2/Basis`）、不实施 `useGLTF.clear`+引用计数、不实施 T6-07 降采样（§7 自检） |
| **D3** 先修缮量具，再跑门控；本轮只产规格与脚本，不跑全量内存验收（工作树未冻结） | 本文件 + 两个脚本即「修缮量具」的交付；脚本**本轮不执行**，验收动作留到代码冻结后按 §5 运行 |

**本轮做什么**：把「不可信的单一绝对阈值」换成「可验收、可复现、可归因」的三段式量具，并补齐「字节」维度（现有探针只给资源计数、不给字节）。
**本轮不做什么**：不调阈值、不动资产、不动被占用源码、不启动 dev server / e2e、不 git 操作。

> 与并行会话的关系（已核实，非推测）：工作树已存在未跟踪脚本 `scripts/probe-t6-09-memory.mjs`，它是**浏览器 dev / headless（Edge + CDP）路径**的三段式探针，已实现 JS 堆字节（`Performance.getMetrics.JSHeapUsedSize`）、`measureUserAgentSpecificMemory` 降级、进程树私有工作集、漂移单调性判定。本 Spec 的 `accept-desktop-memory-v2.mjs` 定位为**Tauri 生产 exe 发布门路径**，两者互补、不冲突、不互相覆盖：dev 路径承担「GPU 资源计数 + 字节估算」，生产 exe 路径承担「发布门 S1/S2/S3 + CDP 堆字节 + 进程级三角验证」。文件分工见 §2.1、§2.4。

---

## 1. 现状核实（已核实证据，不重新推翻）

### 1.1 探针能力边界与**行号更正**

派活证据写「`src/three/SceneCanvas.tsx:177-190` 的 `__r3info()`」。**当前工作树中 `SceneCanvas.tsx` 为并行会话未提交改动（M 状态），行号已偏移**：177-190 现为相机过渡逻辑。本轮只读核对后的**实际位置**如下（实施前须重新 `git status` + 重读行号，见 §7）：

| 位置（当前工作树） | 内容 |
|---|---|
| `SceneCanvas.tsx:14-20` | `InfoAccumulator()`，`useFrame(..., -1000)` 每帧仅 `gl.info.reset()` |
| `SceneCanvas.tsx:226-227` | `captureMode = URLSearchParams.has('capture')`（出图模式） |
| `SceneCanvas.tsx:235` | `gl={{ ..., preserveDrawingBuffer: captureMode }}` |
| `SceneCanvas.tsx:238` | `gl.info.autoReset = false` |
| `SceneCanvas.tsx:242` | `if (import.meta.env.DEV)` —— **整块调试钩子仅 DEV 挂载，生产包摇树移除** |
| `SceneCanvas.tsx:243-244` | 挂 `__r3scene` / `__r3camera` |
| `SceneCanvas.tsx:246-251` | **`__r3info()`**：返回 `calls / triangles / geometries / textures` 四个**计数** |
| `SceneCanvas.tsx:253-256` | `__project()` 投影钩子 |

结论（沿用工程线 `PH6-ENG-01-memory-adr.md` §1.4 / 门控评审 §0，不推翻）：`__r3info()` 只暴露 `gl.info.memory.geometries / textures` **计数**与 `render.calls / triangles`，**不给任何字节数**。`e2e-t6-09.mjs` 能证明「无泄漏」（稳态 4 轮 luna 122 tex / 289–290 geo Δ=0、切 EARTH 每轮回落 46 张；D2/D2b/D3 全绿），**不能证明显存下降**，也无法回答「KTX2 省了多少 MB」「B2 的 2.6GB 里 GPU/CPU/堆各占多少」。

### 1.2 旧量具口径与已知数据

- `scripts/accept-desktop-memory.mjs:37-86`：`measure()` 用 `Win32_PerfFormattedData_PerfProc_Process`，BFS 4 层父子链量「进程树合计私有工作集」。
- `scripts/accept-desktop-memory.mjs:195-203`：`verdict` **写死** `B1 200–400MB / B2 <800MB / B3 <900MB / B4 ±10%`。
- 已知读数（PROGRESS §91.2 / 检查单 §B）：`B1 主菜单 1004.5 / B2 月面 2621.1 / B3 地球 2193.7 MB / B4 漂移 +0.7%`。
- B1 主菜单已约 1GB → 其中约 1GB 是 **WebView2 宿主基线**，不是场景资产（`App.tsx:36-43` 保证主菜单不提前加载 3D 场景 chunk）。
- **口径缺陷**（工程线 §3.1）：宿主/场景/系统压力混成一个绝对值；阈值来源不可追溯；**单次实测、量测时机器空闲内存仅 4MB、无置信区间**；进程分解之和 ≈1913MB 与 B2 2621.1MB 存在**约 700MB 未解释差额**（归属未知，见 §3.3 / §5 复核方法）。

### 1.3 可直接复用的资产字段

`scripts/glb-audit.mjs:93-108` 已产出：`textureBytes`、`geometryBytes`（=`bytes - textureBytes`，见 §4 口径警告）、`tris`、`textures[].{mime,bytes,w,h}`、`docs.{maxTexSize, texCount, minTexSize}`、`file`、`bytes`。工作树 `public/models` 下 **209 个 GLB**（`find | wc -l` 实测）。

---

## 2. 字节探针规格（Deliverable 1）

### 2.1 两条测量路径的分工（关键前提）

WebGL/three **没有标准 API 直接查询显存占用**。因此「字节」必须由多路近似拼出，且必须区分 dev 与生产：

| 路径 | 能拿到什么 | 用在哪 |
|---|---|---|
| **A. dev 探针**（`__r3info(true)`，本 §2 的 diff） | GPU 资源**估算字节**（贴图 w×h×4×mip、几何 attribute/index 缓冲 byteLength）+ JS 堆（`performance.memory`）+ 资源计数 | 诊断「显存下降多少」「资产预算偏离度」；配合 `probe-t6-09-memory.mjs` / `e2e-t6-09.mjs` |
| **B. 生产 exe 门控**（`accept-desktop-memory-v2.mjs`） | CDP `Performance.getMetrics.JSHeapUsedSize`（真字节）、`Memory.getDOMCounters`、强制 GC 前后差、**Win32 进程树私有工作集**（真字节，含 gpu-process/renderer 分解） | 发布门 S1/S2/S3；与资产台账做偏离度 |

> **重要限制（§2.4 展开）**：`__r3info` 在 `import.meta.env.DEV` 守卫内，生产 exe 摇树移除 → **生产包读不到 GPU 资源估算**。D2-2 所说「真实 `gl.info.memory` 字节探针数据」主要由 **dev 路径**产出；生产发布门的「真实字节」靠 CDP 堆字节 + 进程级计数器 + 资产台账三角验证。**本轮不建议**为读字节而移除 DEV 守卫把探针塞进生产包（会改变生产包、增暴露面与开销，须另行裁决）。

### 2.2 `SceneCanvas.tsx` 精确 diff 规格（**只出规格，禁止落盘**）

> 硬约束：`SceneCanvas.tsx` 当前为并行会话未提交改动（M），**禁止编辑覆盖**。以下为**建议 patch 文本**，供后续解冻后由该文件负责人实施；实施前必须重新 `git status`、重读行号、并 `tsc -b` 编译通过。所有改动都在既有 `import.meta.env.DEV` 块内（L242-257），**不触碰生产构建**。

#### 2.2.1 设计决策：给 `__r3info()` 加**可选参数**而非直接加字段

- **向后兼容**：`e2e-t6-09.mjs` / `probe-t6-09-memory.mjs` 零参高频调用（每 400ms × 14 轮 × 多轮切换）。零参分支**只做 4 个 O(1) 的 `gl.info` 属性读取**，零遍历、零新增开销，返回对象形状不变。
- **避免每帧开销**：字节估算**只在 `withBytes === true` 时惰性执行**，由三段式脚本在检查点显式调用 1 次（或每检查点 `SAMPLES` 次）。`InfoAccumulator`（L14-20）每帧仍只 `gl.info.reset()`；**禁止**把遍历放进 `useFrame` / `InfoAccumulator` / 任何每帧回调。
- **采样时机**：脚本在 B1/B2/B3/B4 稳定窗口末尾请求 `__r3info(true)`；不在渲染循环内、不在切场景爬坡期采样（爬坡期 `useGLTF` 懒加载未传完，会把「还没传完」误读成字节差）。

#### 2.2.2 新增：`estimateGpuBytes()` 纯函数（建议置于 `InfoAccumulator` 之后，约 L21）

```ts
// DEV-only：按需估算 GPU 资源字节。仅在 __r3info(true) 时调用，不进入每帧循环。
interface GpuByteEstimate {
  textureBytesEst: number       // 字节，估算（RGBA8 上限口径）
  geometryBytesEst: number      // 字节，实测（JS 侧 attribute/index 缓冲）
  textureCount: number          // 去重后的贴图数
  geometryCount: number         // 去重后的几何数
  unknownDimTextures: number    // 读不出宽高的贴图数（误差标记）
  compressedTextures: number    // isCompressedTexture 命中数（估算不适用）
  mipmapFactorAssumed: number   // 完整 mip 链系数 4/3
}

function estimateGpuBytes(scene: THREE.Scene): GpuByteEstimate {
  const BPP = 4            // 假设解码为 RGBA8（上限口径，非驱动实报）
  const MIP = 4 / 3        // 完整 mip 链几何级数 Σ(1/4)^n
  const textures = new Set<THREE.Texture>()
  const geometries = new Set<THREE.BufferGeometry>()
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (mesh.geometry) geometries.add(mesh.geometry)
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []
    for (const m of mats) {
      for (const v of Object.values(m)) {
        if (v && (v as THREE.Texture).isTexture) textures.add(v as THREE.Texture)
      }
    }
  })
  let textureBytesEst = 0
  let unknownDimTextures = 0
  let compressedTextures = 0
  for (const t of textures) {
    const img = t.image as { width?: number; height?: number } | undefined
    const w = img?.width ?? 0
    const h = img?.height ?? 0
    const faces = (t as THREE.CubeTexture).isCubeTexture ? 6 : 1
    if ((t as THREE.CompressedTexture).isCompressedTexture) compressedTextures++
    if (!w || !h) { unknownDimTextures++; continue }
    const mip = t.generateMipmaps ? MIP : 1
    textureBytesEst += Math.round(w * h * BPP * mip * faces)
  }
  let geometryBytesEst = 0
  for (const g of geometries) {
    for (const key of Object.keys(g.attributes)) geometryBytesEst += g.attributes[key].array?.byteLength ?? 0
    geometryBytesEst += g.index?.array?.byteLength ?? 0
  }
  return {
    textureBytesEst, geometryBytesEst,
    textureCount: textures.size, geometryCount: geometries.size,
    unknownDimTextures, compressedTextures, mipmapFactorAssumed: MIP,
  }
}
```

#### 2.2.3 改写：`__r3info()`（L246-251）

```ts
interface R3Info {
  calls: number
  triangles: number
  geometries: number
  textures: number
  gpu?: GpuByteEstimate
  heap?: { usedJSHeapBytes: number | null; viaPerformanceMemory: boolean }
}

;(window as unknown as { __r3info?: (withBytes?: boolean) => R3Info }).__r3info = (
  withBytes = false,
): R3Info => {
  // 零参高频调用分支：4 个 O(1) 计数读取，与旧版完全一致，零额外开销
  const base: R3Info = {
    calls: gl.info.render.calls,
    triangles: gl.info.render.triangles,
    geometries: gl.info.memory.geometries,
    textures: gl.info.memory.textures,
  }
  if (!withBytes) return base
  // 仅检查点显式请求时惰性遍历（非每帧、非 useFrame）
  const pm = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
  return {
    ...base,
    gpu: estimateGpuBytes(scene),
    heap: { usedJSHeapBytes: pm?.usedJSHeapSize ?? null, viaPerformanceMemory: !!pm },
  }
}
```

> `scene` 已在 `onCreated` 回调参数中（L236），`__r3scene` 亦已挂载（L243），无需新增依赖。`heap.usedJSHeapBytes` 仅作兜底，精确值以 CDP `Performance.getMetrics.JSHeapUsedSize` 为准（见 §2.3）。

#### 2.2.4 新增字段表（单位 / 来源 / 性质）

| 字段 | 单位 | 来源 | 性质 |
|---|---|---|---|
| `calls / triangles / geometries / textures`（原有） | 计数 | `gl.info` | **不变**，零参兼容 |
| `gpu.textureBytesEst` | 字节 | `Σ(w×h×4×mip×faces)` | **估算（上限口径）** |
| `gpu.geometryBytesEst` | 字节 | `attributes[].array.byteLength + index.array.byteLength` | 实测（JS 侧缓冲，不含驱动内部副本） |
| `gpu.textureCount / geometryCount` | 计数 | 去重 Set | 实测 |
| `gpu.unknownDimTextures / compressedTextures` | 计数 | 无法判定 / 压缩纹理 | 误差标记 |
| `gpu.mipmapFactorAssumed` | 系数 | 常量 4/3 | 假设声明 |
| `heap.usedJSHeapBytes` | 字节 | `performance.memory.usedJSHeapSize` | 需 `--enable-precise-memory-info`，否则量化到 ~100k；**主源用 CDP** |

### 2.3 WebGL 无法直接量显存时的替代口径与**误差声明**

WebGL 标准无 `gl.getMemoryInfo()`；`WEBGL_debug_renderer_info` 只给 GPU 名，`EXT_disjoint_timer_query` 只给时间。`renderer.info.memory` 只有计数。故采用三路三角验证，**任一单路都不得当作显存真值**：

| 路 | 口径 | 能回答 | 误差声明 |
|---|---|---|---|
| **① GPU 资源估算**（`__r3info(true).gpu`） | 场景图内贴图/几何的 w×h×4×mip + 缓冲 byteLength | 贴图 vs 几何占比、跨版本同口径 Δ | ① 假设 RGBA8 4B/px，实际可能 RGB/RG/float/compressed；② mip 系数 4/3 为整数倍近似，NPOT/各向异性会变；③ 不含 MSAA 附件、PostFX（Bloom/GodRays）render target、阴影 3072² 深度/颜色附件；④ **`useGLTF` 全局缓存中已解析但未挂载/未上传的贴图与 ArrayBuffer 不在 `scene` 图里**（工程线 §1.3 ② 的主体嫌疑，恰恰漏掉）；⑤ 驱动压缩/共享/延迟上传使估算 ≠ 真实 GPU 私有字节 |
| **② JS 堆字节**（CDP） | `Performance.getMetrics.JSHeapUsedSize`（主源）、`performance.memory.usedJSHeapSize`（需 `--enable-precise-memory-info`）、`performance.measureUserAgentSpecificMemory()`（需 crossOriginIsolated；Tauri `tauri.localhost` 默认非隔离，多半不可用，已由 `probe-t6-09-memory.mjs` 记录 `crossOriginIsolated`） | 堆稳态 / GC 可回收性 | 不含 GPU 显存、不含外部分配的 ImageBitmap/ArrayBuffer 全量、不含 DOM/原生内存 |
| **③ 进程级私有工作集**（Win32） | `WorkingSetPrivate`，按 `--type=` 拆 `renderer / gpu-process / utility / app`，并量「全量 WebView2」 | 发布门 S1/S2/S3 主口径 | 是**进程驻留**不是显存；gpu-process 是「显存+驱动开销」的间接下限；含系统缓存/共享页影响；约 700MB 差额即此类不等价的体现（§3.3 复核） |

**强制 GC 前后对比**：CDP `HeapProfiler.collectGarbage` 前后各取 `JSHeapUsedSize`，GC 后不回落 = 堆泄漏（S3 真实泄漏规则第 4 条，见 §3.2）。
**结论性口径**：估算值**只能用于同口径跨版本 / 跨场景的相对比较（Δ）**，不能当显存绝对真值；「实测 vs 台账偏离度」也只能作量级/趋势对照，不作 PASS/FAIL（§4）。

### 2.4 生产 exe 读不到 `__r3info` 的说明（必须写进结论）

`onCreated` 的整块调试钩子在 `import.meta.env.DEV` 守卫内（L242），生产构建 `DEV=false` 整块摇树移除。因此：
- `accept-desktop-memory-v2.mjs` 在生产 exe 上 `r3Available` **预期为 `false`**，报告已显式记录该事实；
- GPU 资源计数/字节估算（D2/D2b/D3 + `gpu.*`）**只能由 dev 路径**（`e2e-t6-09.mjs` + `probe-t6-09-memory.mjs` + `__r3info(true)`）产出；
- 发布门生产 exe 的 S3「真实泄漏」判据中，GPU 计数单调/回落子项**引用 `e2e-t6-09` 结果**，本脚本不重复、不伪造；
- 若要在生产包读 `gpu.*`，须移除 DEV 守卫 → 改变生产包、增暴露面与每检查点遍历开销 → **本轮不建议，须用户另行裁决**（与 D2-2「先拿真实字节探针数据再解禁」的顺序一致）。

---

## 3. 三段式内存测试脚本（Deliverable 2）

**新建文件**：`scripts/accept-desktop-memory-v2.mjs`（完整可执行代码，非伪代码）。
**定位**：`accept-desktop-memory.mjs` 的继任者，专测 **Tauri 生产 exe** 发布门路径。本轮**不执行**（工作树未冻结 / D3）。

### 3.1 三段定义与阈值状态

| 段 | 定义 | 阈值状态（本轮） |  verdict |
|---|---|---|---|
| **S1 宿主基线** | B1 主菜单进程树私有工作集 | **记录项，不设硬 FAIL**；附机器规格 | `RECORD` |
| **S2 场景增量** | `B2 − B1`（月面）、`B3 − B1`（地球） | **`THRESHOLDS.s2LunaDeltaMB / s2EarthDeltaMB = null`，待低压力重测 ×3 后由用户裁决填写** | `PENDING`（只记录，不下结论） |
| **S3 漂移** | B4 反复切换 5 次：第 5 次 vs 第 1 次 ±10% + 单调性/回落规则 | **保持不变**（现有 ±10% + `e2e-t6-09` D2/D2b/D3） | `PASS` / `FAIL` |

**明确不写死 800/900**：脚本中不存在 `<800` / `<900` 或任何绝对值判定；`THRESHOLDS` 仅含 `s3DriftPercent: 10` 与 `s3MonotonicRisePct: 5`（后者与 `probe-t6-09-memory.mjs` 的「持续增长」定义对齐）。报告 `criteria` 字段逐条记录 D2-2 / D3 约束。

### 3.2 S3「真实泄漏」5 条规则（与绝对数值脱钩，取自工程草案 §3.2(b)）

1. 反复切换后同场景稳态 `textures / geometries` **计数单调增长**（`e2e-t6-09` D2/D2b，Δ≤2）—— 由 dev 路径提供；
2. 切到另一场景时私有资源**不回落**（D3，现每轮回落 46 张）—— 由 dev 路径提供；
3. B4 漂移 **> ±10%** —— 本脚本判定；
4. 强制 GC 后 `JSHeapUsedSize` **不回落** —— 本脚本记录 `gcReclaimMB`；
5. 无资产变更前提下 S2 场景增量逐版本上台阶 —— 需跨版本台账对照（§4）。

本脚本自动判：规则 3、规则 3 附带的「严格单调上升且涨幅 > 5%」（`monotonicLeakSuspect`）、GC 回收量记录、`documents/nodes` 单调性；规则 1/2 标注来源 `d2d2bD3Source: scripts/e2e-t6-09.mjs` 不重复判定（§2.4）。

### 3.3 机器规格、重复取样、~700MB 差额复核

- **机器规格**（`machineSpec()`，一次 WMI 查询）：`Win32_VideoController.Name/DriverVersion`（GPU 型号）、WebView2 Runtime 版本（注册表 `HKLM/HKCU ...\EdgeUpdate\Clients\{F3017226-...}` 的 `pv`，取不到记 `unknown`）、`Win32_OperatingSystem.FreePhysicalMemory` 与 `TotalPhysicalMemory`（系统空闲/总内存）、OS 版本。
- **窗口尺寸**：`page.evaluate` 读 `innerWidth / innerHeight / devicePixelRatio / screen`。
- **重复 ≥3 次取中位数**：默认 `MEM_ROUNDS=3` 轮**独立冷启动**，每检查点 `MEM_SAMPLES=3` 次瞬时取样；先每检查点取中位，再跨轮取中位。`ROUNDS<3` 时报告 `insufficientRounds=true`。`--fast` 仅缩短稳定窗口用于冒烟自检。
- **CDP 字节探针**：`Performance.enable` → `Performance.getMetrics`（`JSHeapUsedSize / JSHeapTotalSize`）、`Memory.getDOMCounters`（`documents / nodes / jsEventListeners`）、`HeapProfiler.collectGarbage` 前后对比（`gcReclaimBytes`）。
- **~700MB 差额复核**（直接回应 Deliverable 4）：在**同一份 `Win32_PerfFormattedData_PerfProc_Process` 快照**内，同时算
  - `bfsWebView2MB` = BFS 4 层链内 `*msedgewebview2*` 私有工作集小计（与旧脚本同口径、可比）；
  - `allWebView2MB` = 按进程名**全量** `*msedgewebview2*` 小计（不受 4 层父子链限制）；
  - `bfsOmittedWvMB = allWebView2MB − bfsWebView2MB` = **父子链漏计部分**；
  - `byTypeMB` = 按 `--type=` 分 `renderer / gpu-process / utility / app` 小计。
  用同一快照消除「量测时点差」这一混淆变量；若 `bfsOmittedWvMB` 显著 > 0，则 ~700MB 差额至少部分来自 BFS 漏计子进程；若仍接近 0，则需另查共享/压缩内存与旧检查单量测时点。**本轮不预先下结论归属**（§6）。
- **`?capture`**：桌面 exe 的 URL 天然无 `capture`（`preserveDrawingBuffer` 是 `SceneCanvas.tsx:226-235` 的 dev 出图模式）。脚本记录 `captureInUrl` 供核对；「量内存时去掉 `?capture`」的硬性动作针对 dev 对照测量（§5）。

### 3.4 与旧脚本差异对照

| 维度 | `accept-desktop-memory.mjs`（旧） | `accept-desktop-memory-v2.mjs`（新） |
|---|---|---|
| 判据 | B1/B2/B3 绝对值 + B4 漂移 | S1 记录 / S2 增量(阈值待定) / S3 漂移 |
| 800/900 | `verdict` 写死（:199-203） | **不出现**，S2 `PENDING` |
| 取样 | 单次、每检查点 1 次 | ≥3 轮冷启动 × 每检查点 ≥3 次，双层中位 |
| 字节 | 仅进程级私有工作集 MB | + CDP JS 堆字节 / DOM 计数 / GC 前后差 |
| 机器规格 | 无 | GPU / WebView2 版本 / 空闲内存 / 窗口尺寸 |
| 进程分解 | 只输出 `procs[]` 列表 | + 按 `--type=` 分组 + 全量 WebView2 vs BFS 差额复核 |
| 资产改动 | 无 | 无（纯量测，冻结 KTX2/GLB/T6-07） |

### 3.5 报告产物

`screenshots/manual-acceptance/desktop-memory-v2-<ts>.json`，含 `criteria / machine / rounds[] / summary{ s1,s2,s3,bfsGapReview,consoleErrorCount,r3AvailableInProduction }`。控制台打印三段摘要 + 700MB 复核 + `RECORD / PENDING / PASS|FAIL` 结论。

---

## 4. 资产预算台账生成方式（Deliverable 3）

**新建文件**：`scripts/glb-budget-ledger.mjs`（完整可执行，纯只读统计，不碰任何 GLB）。
**复用字段**：`glb-audit.mjs:93-108` 的 `textureBytes / geometryBytes / tris / docs.texCount / docs.maxTexSize / textures[].{mime,bytes,w,h} / file / bytes`。

### 4.1 登记口径（按场景）

每个 GLB 一行，登记：`file`、`glbBytes`、`textureBytes`、`geometryBytes`、`tris`、`texCount`、`maxTexSize`、`formats{ mime: 张数 }`、`resolutions{ w×h: 张数 }`、`gpuRgba8BytesEst`、`texUnknownDimCount`。按场景聚合出 `glbCount / glbBytes / glbMB / tris / texCount / gpuRgba8MBEst`，即「**贴图数 × 分辨率 × 格式 / 三角数 / GLB 字节**」。

### 4.2 显存估算公式与口径警告

`gpuRgba8BytesEst = Σ(w × h × 4B × 4/3)`（假设解码为 RGBA8 + 完整 mip 链）。**必须带 `Est` 后缀并标注「理论上限、非实测」**：WebP/Draco 只减磁盘/传输、不减 GPU 上传（工程线 §1.3）；压缩纹理、NPOT、各向异性、cube/3D 纹理、MSAA、PostFX render target、阴影附件均未计入；`geometryBytes` 沿用 `glb-audit.mjs:100` 的 `bytes − textureBytes`，**含 GLB JSON chunk / padding，非纯顶点+索引缓冲字节**。

### 4.3 场景归属清单：不臆造

`glb-audit` 不知道哪个 GLB 属于哪个场景。脚本：
- **无 `--map`**：只输出全量总账 `ALL`，`groupingNote` 明写「场景归属须由场景/美术负责人提供，不臆造映射」；
- **有 `--map`**：读外部清单 `{ "LUNA": [...], "EARTH": [...] }`（路径须与 `entry.file` 完全一致）分组，并报告未命中 GLB 数（不丢弃）。
- **本轮不提供臆造的 scene-map**；清单格式在脚注释中给出，须由熟悉 `src/three/` 加载点的负责人填写。

### 4.4 「实测 vs 台账偏离度」

`--measured <desktop-memory-v2-报告.json>` 时，从 `summary.s2.{lunaDeltaMB,earthDeltaMB}` 取实测增量，与场景台账 `gpuRgba8MBEst / glbMB` 算 `ratioMeasuredToLedgerGpu`。**口径不同**：实测 S2 是「进程树私有工作集增量」（含宿主/renderer/gpu-process/JS 堆），台账是「磁盘字节 + 显存理论估算」→ `deviation.note` 明写「仅作量级/趋势对照，不作 PASS/FAIL；可接受偏离带须由一轮低压力实测基线确定，本轮未定」。这正是用「可追溯预算 + 偏离度」替代固定 800/900 数字（工程草案 §3.2(b) 配套建议 / ADR-PH6-003）。

### 4.5 运行方式

```bash
node scripts/glb-audit.mjs .tmp/glb-audit.json            # 先生成审计产物（本轮不跑，见 §5）
node scripts/glb-budget-ledger.mjs .tmp/glb-audit.json \
     --map <scene-map.json> \
     --measured screenshots/manual-acceptance/desktop-memory-v2-<ts>.json \
     --out production/polish/specs/asset-budget-ledger.json
```

---

## 5. 低压力基线重测流程（Deliverable 4 · D-0 前置）

> **本轮全部不执行**（工作树未冻结 / D3）；以下为代码冻结后、跑门控前的**强制前置步骤**，交付给 team-lead / 后续实施轮。

**D-0 环境准备**
1. 关闭其他占用内存的程序，确认 `Win32_OperatingSystem.FreePhysicalMemory` 充足（旧数据空闲仅 4MB，数字偏保守/偏大均可能，不可复现）；
2. 记录并固定机器规格：GPU 型号 / 驱动 / WebView2 版本 / 系统总内存与空闲内存 / 窗口尺寸（`accept-desktop-memory-v2.mjs` 已自动采集）；
3. **量内存时去掉 `?capture`**：`SceneCanvas.tsx:226-235` 的 `captureMode` 会开 `preserveDrawingBuffer`，每帧多一次全屏拷贝，污染读数。桌面生产 exe 天然无此参数；dev 对照测量时 URL 只保留必要的 `?nolock`，**删去 `capture`**。
4. **dev 与 Tauri 生产 exe 分别测**：
   - 生产 exe：`node scripts/accept-desktop-memory-v2.mjs`（默认 3 轮 × 3 采样）；
   - dev 对照：用 `scripts/probe-t6-09-memory.mjs`（浏览器 dev / headless 路径）+ 本 Spec §2 的 `__r3info(true)` 字节探针；生产构建会摇树移除 DEV 探针，二者不可互相替代、不可直接套用数值（工程线 §3.2(d) / §5 风险④）。
5. **复核 ~700MB 差额**：读 v2 报告 `summary.bfsGapReview`，看 `bfsOmittedWvMB`（同一快照内全量 WebView2 vs BFS 链内）。若差额仍显著，再逐进程 `byTypeMB` 下钻 `renderer / gpu-process / utility / app`，并对照旧检查单 §B:64 的 1913MB 分解；**归属未定前不下结论**。
6. **重复 ≥3 次取中位数**：`MEM_ROUNDS≥3`，报告 `insufficientRounds` 必须为 `false` 方可作为基线。
7. **生成资产预算台账**：`glb-audit.mjs` → `glb-budget-ledger.mjs`，把 `--measured` 指向本轮 v2 报告，得到首版「实测 vs 台账偏离度」。
8. **S2 阈值填写**：由用户依据 3 轮低压力中位数裁决填入 `THRESHOLDS.s2*`（本轮留 `null`）；在填数之前 S2 一律 `PENDING`，发布门维持 FAIL，不因「方案已规划」放行。

**顺序纪律（D3）**：以上全部完成 → 冻结代码 → 才跑全量 P0 门控。本 Spec 阶段（修缮量具）**不跑门控、不跑 e2e、不启动 dev server**。

---

## 6. 明确列出「必须等实测数据才能定论」的结论（不得把推算写成实测）

| # | 待定结论 | 需要的证据 | 现状（本轮） |
|---|---|---|---|
| 1 | **S2 场景增量的具体阈值** | 低压力环境 `accept-desktop-memory-v2.mjs` ×3 中位数 | **推算/未实测**：阈值 `null`，`PENDING` |
| 2 | **800/900 在新口径下是否物理可达、是否调整** | #1 的实测 + 用户裁决（ADR） | **未裁决**：本轮冻结，不改数字 |
| 3 | B1–B4 绝对值是否可复现 | #1 | **未实测**：旧数据单次、空闲 4MB |
| 4 | **~700MB 未解释差额归属** | `summary.bfsGapReview.bfsOmittedWvMB` + `byTypeMB` 下钻 | **未实测/未定论**：仅有复核方法 |
| 5 | GPU 私有字节 / JS 堆 / CPU 解码副本 各自占比 | `__r3info(true).gpu` + CDP 堆字节 + 进程分解三角验证 | **推算**（工程线 §1.3 排序为假设，`__r3info` 当前只给计数） |
| 6 | KTX2 / Basis 对 gpu-process 与 renderer 各自的实际削减 MB | KTX2 spike + 字节探针前后对照 | **无实测，且被 D2-2 冻结**：本轮不实施 |
| 7 | `useGLTF.clear` + 引用计数对 B2 单场景峰值的实际收益 | A/B 对照实测 | **假设（工程线判断「有限」），被冻结** |
| 8 | T6-07 分层降采样「650→~350MB」实际值与视觉代价 | 资产重建 + 9 机位 + 第一人称验收 | **总览目标值/推算，SPEC §9.5 押后，被冻结** |
| 9 | 6 张 2048² 月壤贴图接线后的实际显存增量 | 接线后 dev 探针 + v2 对照 | **理论推算 ~96–134MB（含 mip），未实测**；工作树 `src/` 当前零引用 |
| 10 | §92 巨物化（阴影 3072² / 22 件资产 / 四区铺开）各增量 | 对照实验 + 台账 | **推算/无隔离数据** |
| 11 | `gpuRgba8BytesEst` 公式（RGBA8 + 4/3 mip）的误差量级 | dev 估算值 vs gpu-process 私有工作集校准 | **未校准**：估算仅作同口径 Δ |
| 12 | `performance.measureUserAgentSpecificMemory` 在 Tauri 是否可用 | 实测 `crossOriginIsolated` | **多半不可用**（`probe-t6-09-memory.mjs` 已记录该字段，待确认） |
| 13 | 资产台账「实测 vs 台账偏离度」的可接受带 | 首版低压力实测基线 | **未定**：本轮 `deviation.note` 明写不作 PASS/FAIL |
| 14 | dev 与生产 exe 读数的可比性系数 | #4 的 dev/生产分别测 | **未实测**：不可互相套用数值 |
| 15 | 生产包是否值得开放 `__r3info` 字节探针（移除 DEV 守卫） | 性能/暴露面评估 + 用户裁决 | **未裁决，本轮不建议** |

> 上表所有「推算/未实测」项，在本 Spec 与两个脚本中均以 `Est` 后缀、`PENDING`、`unknown`、`note` 显式标注，**未写成实测结论**。

---

## 7. 硬约束逐条自检

| 约束 | 状态 | 说明 |
|---|---|---|
| **不改 800/900 数字** | ✅ | 两脚本不含 `<800/<900`；v2 `THRESHOLDS.s2* = null`;Spec §3.1 明写冻结 |
| **不实施 KTX2/Basis / `useGLTF.clear`+引用计数 / T6-07 降采样** | ✅ | 本轮零资产压缩、零缓存清理、零降采样；脚本纯量测/纯统计 |
| **`SceneCanvas.tsx` 禁止编辑覆盖（M 状态）** | ✅ | **只读 + 仅出 §2.2 精确 diff 规格**；已 `git status` 确认 M;未写入该文件 |
| **不碰 `src/game/*`** | ✅ | 未读改（仅 `git status` 观察到 M，未触碰） |
| **不碰 `scripts/regression.mjs`（Spec-3）/ `scripts/e2e-m1.mjs`（Spec-1）** | ✅ | 未触碰 |
| **不碰并行会话的 `scripts/probe-t6-09-memory.mjs` 等未跟踪文件** | ✅ | 只读参考，未改 |
| **不 git add / commit** | ✅ | 无任何 git 写操作 |
| **不启动 dev server / 不跑 e2e / 不跑全量内存验收** | ✅ | 仅 `node --check` 语法校验（见下），未执行任何被测程序 |
| **新建脚本文件可实际写出** | ✅ | 仅新建 2 个脚本 + 本 Spec，无文件名冲突 |
| **输出路径** | ✅ | `production/polish/specs/PH6-IMPL-02-memory-meter.md`（目录已创建） |

**文件锁再确认（实施前必做）**：本 Spec §2.2 的 diff 标的是当前工作树行号（L242-257 等）。`SceneCanvas.tsx` 处于并行会话 M 状态，**行号可能再变**；解冻后实施方须重新 `git status` + `git diff` + 重读行号，再套用 patch，并 `tsc -b` 编译通过。门控评审 §5 已把「实施前重新 git status」列为并行会话踩锁缓解项。

---

## 8. 交付物清单与 Handoff

| 交付物 | 路径 | 类型 | 本轮是否执行 |
|---|---|---|---|
| 字节探针规格 + 三段式量具 Spec | `production/polish/specs/PH6-IMPL-02-memory-meter.md`（本文件） | 文档 | 产出，不执行 |
| 三段式桌面内存测试脚本 | `scripts/accept-desktop-memory-v2.mjs` | 完整可执行代码 | **产出，本轮不跑**（D3） |
| 资产预算台账生成脚本 | `scripts/glb-budget-ledger.mjs` | 完整可执行代码 | **产出，本轮不跑** |

**配套建议（不在本轮范围）**：`scene-map.json`（场景→GLB 归属清单）须由熟悉 `src/three/` 加载点的负责人提供，本 Spec 未臆造；`production/polish/specs/asset-budget-ledger.json` 为台账运行产物，本轮未生成。

**哪些仍是推算**（详见 §6）：S2 阈值、800/900 是否调整、~700MB 差额归属、GPU/CPU/堆占比、KTX2/GLB/T6-07 收益、月壤 6 图增量、显存估算公式误差、偏离度可接受带、dev/生产可比性系数 —— 全部标注「推算/未实测」，须待低压力 ×3 实测 + 用户裁决后定论。

**Handoff**：本 Spec 与两脚本仅回传 team-lead；未与其他 worker 直连；未触及任何被占用文件；未把任何推算写成实测。
