# Gemini 给出的下一轮视觉还原优化计划（阶段 M–P）

> 来源：本机 Gemini 桌面版（Gemini.exe 1.21.1）新对话，由助手通过 Windows UI Automation 填入提示词并读取回复。
> 生成时间：2026-12-19 00:06（Asia/Shanghai）。以下为 Gemini 回复原文整理，未改动其观点；是否采纳由后续评审决定。
> 提示词要点：项目《移山计划 · 地月方舟》（Vite + React 19 + TS + R3F + drei + Tailwind v4 + zustand），已完成阶段 A–L，硬约束为零新依赖、R3F 声明式、InstancedMesh/Points、第一人称、四道门禁 + 15 张视觉回归（dHash 8 / 亮度 ±8% / 对比 ±10% / 饱和 ±10%）。
> 注：工作区里另有并行会话已把「阶段 M」用作多场景 3D 建模精细化升级（尚未提交），实际排期时本计划的 M–P 需与既有编号对齐后再启用。

作为你的技术美术（TA）与实时渲染顾问，基于《移山计划 · 地月方舟》当前的进度（A–L 已完成冰封街区微观几何、基础 PBR、接触阴影及 15 张视觉回归基准）与硬约束（零新增 npm 依赖、R3F 声明式、InstancedMesh/Points 控 Draw Call、第一人称视角、Playwright 视觉回归校验），目前项目最大的视觉瓶颈在于：「近景有细节但缺乏光影连贯性（空气感、色阶与反射割裂），远景天际线轮廓过于廉价（盒子感强）」。《流浪地球》系列电影的核心视觉签名是：极寒冷蓝的全局环境光（-80°C 的高海拔通透冰雾） + 行星发动机/信标的高饱和橘红/冷蓝体积对比 + 冰面与湿滑金属的强烈菲涅尔反射 + 重工业废土的尺度纵深感。以下是按视觉性价比与电影感提升权重排序的下一轮（阶段M–P）可执行优化计划。

## 阶段 M：电影级色彩分级（3D LUT）与「伪体积雾/光束」系统（最高优先级）

**目标一句话**：在不开启高风险 GodRays 的前提下，通过轻量级后处理调色与深度驱动的大气雾效，瞬间建立《流浪地球》标志性的冷青-橘红高反差电影色调与空气透视。

**要改哪些文件/模块**：src/three/EarthScene.tsx（或你的后处理挂载组件）；；src/three/shaders/cinematicPost.ts（新建：自定义轻量全屏 Shader 或扩展现有 Effect）；src/three/FrozenDistrict.tsx/src/three/PortEnvironment.tsx（挂载行星发动机/探照灯伪光柱）

**具体做法**：
- 色彩/后处理：编写一个极简的自定义 GLSL Fragment Shader（作为全屏后处理或注入材质onBeforeCompile），实现电影级 Split-Toning（分离色调）与 ACES Filmic 色调映射微调：阴影压入冷青蓝（#0c1d2e），高光微暖或保持极寒白，增加微弱的胶片暗角（Vignette）与极低强度的静态颗粒感（Film Grain）。
- 大气/光照（伪体积光柱）：针对行星发动机光柱、港区探照灯、高架破损街灯，使用自定义 Fresnel + 纵向渐变衰减的透明圆锥/十字交叉面片（AdditiveBlending,depthWrite: false）。结合vViewPosition软边缘消除（视角越正对越亮，边缘柔化消失），并叠加低频 scrolling noise 模拟风雪穿过光束的流动感。
- 粒子分层：将现有的 260 粒吹雪升级为两层Points：近景层（大颗粒、高速、带运动拉伸/软圆贴图）、远景层（低透明度、慢速飘浮），增强第一人称视角的纵深穿梭感。

**为什么能提升电影还原度**：当前画面最大的“游戏感”来自过平的线性 sRGB 色彩和生硬的空气截断。《流浪地球》中光束穿透暴风雪的朦胧感（散射）和冷暖撞色是其最核心的电影语言；用 Fresnel 面片替代 GodRays 既规避了 WebView2 黑帧，又极具可控性。

**可量化验收标准**：
- 性能：Draw Call 增加不超过+4；无 WebView2 黑帧/闪烁。
- 回归指标：15 张快照中，冷色调暗部饱和度提升，亮部高光不死白（Luminance 直方图无 255 大面积溢出）；整体亮度波动控制在±6%内，对比度提升5%–8%，人工对比电影剧照确认“塑料感”显著下降。
- 工程：tsc -b0 错 /eslint0 error /vitest234 全通过。

**风险与回退方案**：
- 风险：全屏后处理可能导致部分低端核显帧率下降或与现有 Bloom 冲突；透明光柱叠层导致overdraw飙升。
- 回退：后处理封装开关ENABLE_CINEMATIC_LUT，若异常可降级为直接调整scene.fog颜色指数（FogExp2）与directionalLight/hemisphereLight色温配比；光柱面片限制在核心地标 6 处以内。

## 阶段 N：远景城市天际线剪影重构与视差贴图（Parallax）（高优先级）

**目标一句话**：彻底消灭远景“盒子+薄肋”的积木感，利用低成本的程序化剪影与冰封玻璃视差贴图，拉出上海陆家嘴/港区废墟的庞大史诗尺度。

**要改哪些文件/模块**：src/three/FrozenDistrict.tsx；src/three/PortEnvironment.tsx；src/three/materials/frozenBuildingMaterials.ts（新建或扩展现有材质）

**具体做法**：
- 几何剪影（零新增 Draw Call 负担）：将远景城市群的纯BoxGeometry替换为3–4 套错落收分（Tapered/Stepped）的合并BufferGeometry（带斜切顶冠、断裂倾斜角、外露钢构架），通过InstancedMesh排布。重点针对上海地标轮廓（东方明珠/上海中心/环球金融中心的冰封残骸剪影）做定制化低模轮廓。
- 材质（Fake Interior / 冰封窗格视差）：为近中景残楼立面编写自定义onBeforeCompile材质，叠加程序化冰霜覆盖度遮罩（基于世界坐标 Y 轴高度 + 法线 Y 分量，越朝上/越靠底积雪越厚），并在未破损的玻璃窗区域用简单 UV 偏移模拟“室内冰冻反光深度”，配合高反射率（Roughness 0.05–0.15）吃满环境光。
- 环境贴图反射增强：确保FrozenDistrict与PortEnvironment共享一张定制的极寒黄昏/蓝调PMREMGenerator环境贴图（可通过<Environment>内嵌<Lightformer>声明式拼装：顶部冷蓝穹顶、地平线暖橘行星发动机余光带、冰面底光反弹）。

**为什么能提升电影还原度**：第一人称视角下，玩家抬头和远眺时的“剪影轮廓（Silhouette）”直接决定了世界观可信度。积雪/冰霜按法线方向自然堆叠，能瞬间把“方块模型”粘合到极寒气候中。

**可量化验收标准**：
- 几何/Draw Call：远景城市群总 Draw Call 维持在≤ 5（全部InstancedMesh），单栋远景建筑面数控制在 40–80 tris。
- 回归指标：冰封街区远眺快照（dHash 阈值放宽至单独记录新基准后锁定）边缘剪影复杂度提升明显，高光反射随视角转动呈现清晰的冷暖过渡。

**风险与回退方案**：
- 风险：<Lightformer>数量过多会增加首屏PMREM烘焙耗时。
- 回退：限制<Lightformer>数量在 4–5 个以内；若onBeforeCompileshader 编译报错，立即回退为标准MeshStandardMaterial搭配预生成 Canvas 2D 的冰霜 Alpha/Roughness 贴图。

## 阶段 O：冰面反射、接触阴影升级与月面微表面强化（中优先级）

**目标一句话**：让地面“活”起来，修正冰面轮胎痕与接触阴影在街灯下的失真，补强月面与空间站舱体的微观质感。

**要改哪些文件/模块**：src/three/FrozenDistrict.tsx（冰面、接触阴影、街灯）；src/three/lunaBaseMaterials.tsx（月面与基地舱体）

**具体做法**：
- 接触阴影受光修正（阶段 L 升级）：目前 24 片InstancedMesh接触阴影是纯黑/深灰 AO 近似，在呼吸街灯照射下显得“飘”。将其材质从单纯的MeshBasicMaterial替换为受限的自定义 Multiply/Alpha 混合 Shader，传入 3 盏动态街灯的位置与当前亮度 uniform，让阴影边缘根据最近街灯的闪烁产生微弱的色温偏转与透明度呼吸衰减。
- 冰面车辙与积水/黑冰反射：优化256×1024冰面车道 PBR 的roughnessMap与metalnessMap，将轮胎痕区域的粗糙度大幅压低（模拟被碾压光滑的黑冰，约 0.08），非车辙区域拉高（约 0.65 的积雪/霜面），并叠加极低频的冰裂纹法线细节，让车灯与远景信标在车辙上拉出长长的电影感高光拖影。
- 月面与舱体（D/E/G 深化）：在lunaBaseMaterials.tsx中强化月壤零大气硬阴影边缘（微调阴影偏移与环境光比例，压低hemisphereLight模拟太空强反差），并为月面舱体接缝处叠加程序化Fresnel 边缘高光（Rim Light），突出太空强直射光下的金属轮廓。

**为什么能提升电影还原度**：《流浪地球》的地面永远是反差极强的“雪-黑冰”混合态，车辙反光是极佳的视觉引导线；而《流浪地球 2》月球场景的精髓在于“绝对真空感”——极黑的暗部、锐利的边缘高光、丝毫没有空气散射的硬朗轮廓。

**可量化验收标准**：
- Draw Call：零新增 Draw Call（复用现有InstancedMesh与贴图通道）。
- 视觉验证：近景街区快照中，轮胎痕高光拖影清晰可见；街灯闪烁时车身底部阴影边界同步呼吸；月面快照暗部对比度提升（不发灰）。

**风险与回退方案**：
- 风险：冰面粗糙度过低可能导致高光锯齿（Specular Aliasing）在 Playwright 截图中表现为噪点。
- 回退：保持roughness下限不低于0.08，并开启材质的envMapIntensity限幅（0.6–0.9）。

## 阶段 P：动态环境叙事（无高模成本的“生命感”）与音效联动（中低优先级）

**目标一句话**：用极低成本的远景光点、大气动效与空间环境音，打破“死城静态图”的僵硬感。

**要改哪些文件/模块**：src/three/FrozenDistrict.tsx；src/three/PortEnvironment.tsx；src/audio/（如已有 Web Audio 音效模块）

**具体做法**：
- 远景动态车流/运载光轨（低成本替代方案）：既然暂不做实体动态车流，可在远景高架桥与港区通道上使用InstancedMesh或Points沿固定样条曲线移动的发光点阵列（模拟地下城出入口/救援车队的双白前灯与红尾灯拖尾），仅需 1–2 个 Draw Call 就能赋予城市巨大的宏观尺度与危机感。
- 行星发动机周期性点火脉冲：强化远景行星发动机光柱的周期性呼吸（缓慢蓄力 -> 微闪 -> 高亮稳定），并联动低频环境次声波（纯原生 Web Audio APIOscillatorNode+BiquadFilterNode低通滤波风声/机械轰鸣，零新依赖）。
- 第一人称呼吸与头盔 HUD 微动：在玩家第一人称镜头前挂载极其克制的玻璃冰霜边缘贴图/呼吸微雾周期淡入淡出（纯 CSS/Tailwind 或透明叠加层，不占 3D Draw Call）。

**为什么能提升电影还原度**：电影是视听结合的艺术。远景移动的微弱车灯与周期性的发动机低频震颤，能让玩家瞬间代入“地球正在逃离太阳系”的窒息感与宏大感。

**可量化验收标准**：
- 性能：动态光轨 Draw Call+2；CPUuseFrame更新耗时增加< 0.3ms。
- 回归稳定：确保 Playwright 截图时能锁定动画帧或通过固定elapsedTime采样，避免动态光点导致 dHash 误报超过阈值 8。

**风险与回退方案**：
- 风险：动态元素导致 CI 视觉回归随机失败。
- 回退：为测试环境（window.__PLAYWRIGHT_TEST__或 URL 参数）提供固定动画时间戳钩子，保证快照 100% 可复现。

## 边界清单：零新依赖 vs 可选新依赖

### 1. 零新依赖可直接落地（全部纳入上述 M–P）
- 自定义 GLSL Shader /onBeforeCompile：实现 3D 分离色调/胶片颗粒、冰霜按法线高度堆叠、假室内视差窗格、受街灯影响的呼吸接触阴影。
- 程序化贴图烘焙：运行时使用离屏Canvas 2D生成高质量冰裂纹法线/粗糙度、车辙高光贴图、软边缘光柱梯度贴图。
- Fresnel 伪体积光柱：交叉透明面片 + 视角衰减 + 滚动噪点（替代高风险 GodRays）。
- <Lightformer>环境反射：纯 Drei 原生声明式拼装极寒冷暖反射天穹。
- 原生 Web Audio API：零依赖合成极寒暴风雪呼啸声与行星发动机低频次声波轰鸣。InstancedMesh天际线与动态光轨：用低成本合并几何与移动光点替代高模建筑与实体车流。

### 2. 需要新依赖（可选，仅在未来解除硬约束后考虑）
- 真实 3D LUT / 高阶后处理栈（postprocessing+@react-three/postprocessing）：若未来需要真实的 N8AO/SSAO 屏幕空间环境光遮蔽、物理景深（DOF）以及加载标准.cube电影级 LUT 文件（直接导入达芬奇调色文件）。
- 高模压缩加载管线（@gltf-transform/*或 Draco/KTX2 编码器）：若未来引入扫描级残楼、精细车辆 GLB 资产，需要 KTX2/Basis 显存压缩以防止 WebView2 显存溢出。
- 物理碰撞/碎屑交互（@react-three/rapier）：若未来希望风雪卷起可碰撞碎块或开放室内可破坏场景。

## 建议执行节奏与验收门禁
每次仅推进一个阶段（推荐顺序：M → N → O → P），每阶段完成后立即执行：tsc -b（0 错） /eslint（0 error） /vitest（234 通过） /vite build。
- Playwright 无头截图跑完 15 张快照，核对亮度（±8%）、对比度（±10%）、饱和度（±10%）；对于确实因画面优化导致 dHash 超过 8 的镜头，人工目视确认电影感提升后，更新基准快照并记录变化原因。

---

如果你希望我直接为你写出阶段 M 的伪体积光柱 Shader或阶段 N 的冰霜覆盖onBeforeCompile注入代码，告诉我具体要对接的文件名即可直接开工。
