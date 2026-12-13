# NASA 官方 3D 资产（Web 可直接加载）

本目录的 `.glb` 来自 NASA 官方开源仓库 **NASA-3D-Resources**：
<https://github.com/nasa/NASA-3D-Resources>

> 许可：NASA 官方 README 明确 "These assets are free and without copyright"。
> 这些是美国联邦政府雇员在职务范围内创作的作品，属于**公共领域（Public Domain）**，
> 可自由用于商业/非商业项目，无需授权、无需署名（署名为礼貌，非义务）。

`.glb` 是自包含二进制 glTF（几何 + 材质 + 贴图都打包在一个文件里），
Three.js / React Three Fiber 可通过 drei 的 `useGLTF` 直接加载，无需额外贴图文件。
同目录 `.png` 只是 NASA 官方渲染预览图，**运行时不需要**。

---

## 资产清单

| 文件 | 模型 | 三角面(约) | 体积 | 朝向/归一化 | 建议用途 |
| --- | --- | --- | --- | --- | --- |
| `iss-b.glb` | 国际空间站·完整桁架+太阳翼 | 174,440 | 0.45 MB | 悬浮居中 | 地球近地轨道空间站 / 方舟编队 |
| `iss-a.glb` | 国际空间站·精简低模 | 6,642 | 0.04 MB | 悬浮居中 | 远景大量实例（低开销） |
| `apollo-lunar-module.glb` | 阿波罗登月舱（金色箔片） | 97,588 | 0.68 MB | 落底 | 月面着陆器 / 地月运输舱 |
| `astronaut.glb` | EMU 舱外宇航服 | 6,381 | 0.73 MB | 落底 | 舱外航天员 NPC / 检修人员 |
| `robonaut2.glb` | Robonaut 2 人形机器人 | 213,244 | 1.02 MB | 落底（已转朝向） | 月面自动建造机器人 |
| `tether.glb` | EVA 安全系绳（挂钩绳） | 19,300 | 0.47 MB | 悬浮居中 | 舱外细节道具（**非太空电梯缆绳**） |
| `gateway-core.glb` | 月球门户空间站（HALO+PPE+滚动太阳翼） | 92,209 | 压缩后 | 悬浮居中 | 月球轨道中转站（压缩产物，见下） |

> 面数/体积由 `scripts/inspect-glb.py` 实测。

### 关于 `gateway-core.glb`
原始模型 66.21 MB（63.15 MiB，51 mesh / 39 张贴图），保存在
`reference-models/nasa/gateway-core.glb`（**不打包**，仅作高保真参考）。
本目录是用 gltf-transform 压缩后的 Web 版本：贴图统一压为 WebP 并限制边长，
几何**不做 Draco/Meshopt 压缩**（避免运行时依赖外部 decoder），因此 `useGLTF` 可直接加载。
重新压缩命令：

```bash
npx @gltf-transform/cli optimize \
  reference-models/nasa/gateway-core.glb \
  public/models/nasa/gateway-core.glb \
  --compress false --texture-compress webp --texture-size 2048 \
  --simplify false --palette false
```

---

## 为什么必须做归一化

NASA 模型由不同年代、不同软件导出，**单位、朝向、原点不统一**，实测尺度差异极大：

- `tether.glb` 最长边约 **16900** 单位，`apollo-lunar-module.glb` 只有约 **6.4**；
- `robonaut2.glb` 沿 **+Z** 站立（Z-up 导出），glTF 标准是 Y-up，不转就会躺倒；
- 多数模型原点不在几何中心（如 ISS 主体偏移、登月舱原点在脚底）。

因此**不要**直接 `useGLTF` 后裸放，项目里用 `src/three/NasaModel.tsx` 统一处理：
按最长边缩放 → 几何居中或底部落台 → 朝向校正。每个模型的参数在
`src/three/nasa-assets.ts` 中集中声明（`targetSize` / `anchor` / `rotX`）。

---

## 在 R3F 中使用

### 已封装：直接用组件

```tsx
import NasaModel from './three/NasaModel'
import { NASA_ASSET_MAP } from './three/nasa-assets'

// 展示一个登月舱（已自动缩放/落底/朝向校正）
<NasaModel asset={NASA_ASSET_MAP['apollo-lm']} />
```

### 手动加载（在自定义场景中）

```tsx
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'

function ApolloLander() {
  const { scene } = useGLTF('/models/nasa/apollo-lunar-module.glb')
  // 用前记得 clone（useGLTF 缓存共享），并自行做尺度/居中处理
  return <primitive object={scene.clone(true)} scale={0.6} />
}

// 预加载（进场景前）
useGLTF.preload('/models/nasa/apollo-lunar-module.glb')
```

### 性能约束（AGENTS.md 铁律）

- 单个高精度模型（ISS 17 万面 / Robonaut 21 万面）用于近景展示间**没问题**；
- 同屏出现多个时，低模用 `iss-a.glb`，并用 `InstancedMesh`/`Points` 批量渲染；
- 后期 Bloom 阈值已设为 0.6，这些普通 PBR 材质不会过度泛光。

---

## 还可下载的更多资产（未下载）

仓库 `3D Models/` 共 227 个目录，和本项目相关、后续按需可取的：
Mir、Skylab、Space Shuttle、Saturn V、Apollo Soyuz、RASSOR（月壤机器人）、
Space Exploration Vehicle、Habitat Demonstration Unit、Lunar Reconnaissance Orbiter、
Canadarm、各类 Spacesuit（Mark III / Z2 / Gemini）等。

> 注意：很多老模型只有 `.blend/.fbx/.obj/.7z`，需先转换为 glb 才能在 Web 用；
> 优先挑自带 `.glb` 的目录。ISS 另有 95MB 单 glb（IGOAL）和 304MB 内部场景，
> 体量过大不适合 Web，未下载。
