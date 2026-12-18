# 建模展示馆 · 作品集（docs/showcase）

《移山计划 · 地月方舟》建模展示馆（`?view=gallery`）5 件 Blender 手工硬表面展品的棚拍展示图，
由 Blender 5.3 无头 Cycles（OptiX GPU，128 采样）直接渲染 `public/models/gallery/*.glb`
（与游戏内展示馆同一份资产），Pillow 合成中文版式与数据铭牌。

| 文件 | 内容 |
| --- | --- |
| `lineup.jpg` | 1920×1080 五件同框总览展板（01–05 金属铭牌 + 合计 45,732 tris） |
| `docking-collar.jpg` | 01 对接环组件 · 4,912 tris · 2 材质 · 6 贴图 · 132.7 KB |
| `engine-nozzle.jpg` | 02 主引擎喷口 · 11,348 tris · 3 材质 · 9 贴图 · 224.7 KB |
| `he3-cryo-tank.jpg` | 03 氦-3 低温储罐 · 10,408 tris · 3 材质 · 9 贴图 · 191.9 KB |
| `habitat-module.jpg` | 04 月面居住舱 · 12,688 tris · 4 材质 · 12 贴图 · 222.2 KB |
| `nav-beacon.jpg` | 05 导航信标塔 · 6,376 tris · 3 材质 · 9 贴图 · 141.3 KB |

## 贴图级 PBR（阶段 W）

5 件展品不再只有「金属度 / 粗糙度 / 基色」常量预设，而是每材质内嵌 3 张 512² 可平铺贴图
（BaseColor sRGB + ORM `R=1 / G=Roughness / B=Metallic` + 切线空间 Normal），以 WebP（q85）嵌进 GLB
并保留 meshopt 压缩；UV 平铺用 `Texture Coordinate → Mapping(Scale)` 导出为 `KHR_texture_transform`，
节点接线为 glTF 导出器规范（`SeparateColor.G→Roughness / B→Metallic`、`NormalMap→Normal`）。
法线为 1–2° 的「微表面」量级：金属仍保持清晰镜面反射梯度，近看才有拉丝 / 锤纹 / 砂眼 / 橙皮纹。

| 风格（按材质名匹配） | 用到它的材质 | 表面特征 |
| --- | --- | --- |
| `brushed`（Titanium / Aluminum） | 对接环主环、喷口外环与箍带、储罐箍带/阀组、居住舱肋/舱口、信标桅杆 | 细密拉丝 + 稀疏划痕 + 局部氧化暗斑 |
| `copper`（Copper） | 各展品铜合金锁耳 / 箍带 / 耳轴 / 手轮 / 顶针 | 细锤纹 + 斑驳铜绿（低频阈值斑） |
| `iron`（Iron） | 喷口钟形内壁 | 铸铁砂眼 + 颗粒粗糙度起伏 |
| `paint`（Paint） | 居住舱红色清漆壳 | 清漆橙皮 + 擦拭流痕 + 细划痕/掉漆露底 |
| `glass`（Chrome 预设） | 居住舱三扇镀膜舷窗 | 极弱微污渍 + 极低强度法线 |

```powershell
# 0) 前置：.tmp/blender-gallery/work/<id>_mat.blend（build_gallery_assets.py 产物）
# 1) 生成贴图 + 重接节点（<id>_tex.blend）+ export_asset web 覆盖 public/models/gallery/*.glb
python scripts/blender/texture_gallery_assets.py            # 或 --only engine-nozzle
# 2) 复核后复渲棚拍 / 场景静帧 / 动效（见下两节命令）
```

- `scripts/blender/patch_gallery_textures.py`（Blender 内运行，numpy）：程序化 value-noise / fBM 生成
  高度场与粗糙度场 → 梯度求切线空间法线；albedo 由 Principled 基色线性→sRGB 后乘变化量；贴图写入
  `.tmp/blender-gallery/textures/<材质名>/`；不改几何与其余 Principled 输入（clearcoat / 自发光保留）。
- `scripts/blender/texture_gallery_assets.py`（宿主）：先备份原 GLB 到 `.tmp/blender-gallery/backup/`，
  逐资产跑 patch → 按 `build_gallery_assets.ASSETS` 对象清单导出（排除 `CollarBore` 切刀），
  汇总写 `.tmp/blender-gallery/work/gallery-texture-report.json`。GLB 体积 +14%～+26%（五件合计 912.8 KB，
  原 771.5 KB）。展示馆运行时 `ModelGallery` 对已自带 `normalMap` 的材质自动跳过共享微表面细节法线。
- 展品元数据 `src/three/gallery-assets.ts` 新增 `maps`（内嵌贴图张数），`GalleryUI` 底部铭牌同步显示。

## 重新生成

```powershell
# 1) Cycles 棚拍渲染（5 张 1600×1200 单件 + 1 张 1920×1080 同框）→ .tmp/showcase/raw/
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b `
  --python scripts/blender/render_gallery_showcase.py -- --out .tmp/showcase/raw --samples 128

# 2) Pillow 叠加标题 / 说明 / 数据铭牌（读取 src/three/gallery-assets.ts 作为元数据单一事实源）
python scripts/blender/compose_showcase.py
```

- `render_gallery_showcase.py`：GLB 导入 → 按包围盒归一化 → 圆形展台（主色发光环 + 台脚光晕环）→
  深空蓝黑环境 → 影棚五灯（暖白主光 / 冷补光 / 顶光 / 青色轮廓光 / 展品主色补光）→
  按包围盒角点精确取景（`pad_*` 留边、`shift_z` 把展品上移，下方留给标题区）。
- `compose_showcase.py`：高光 Bloom（阈值 + 高斯模糊 + Screen）→ 顶/底渐变压暗 →
  角落取景框、序号、QA 徽标、巨型淡序号、名称 / 英文代号 / 说明 / 参数；同框展板按
  `lineup_layout.json` 中的投影 x 放置五枚铭牌。纯 Pillow，不依赖 numpy。

---

## 场景展示（docs/showcase/scenes）

把 5 件展品放回各自的规划用途场景：`render_gallery_scenes.py` 在无头 Blender 中以 bpy 程序化
搭建月面 / 轨道环境（极坐标月壤地形 + 远景山脊、地球 + 云层 + 大气壳、星图 World、太阳能阵、
厂房、着陆器、试车塔架等），`place_glb` 导入同一份 GLB 展品就位，Cycles OptiX GPU 160 采样
渲染 1600×900；`compose_scenes.py` 用纯 Pillow 叠加 Bloom 与中文版式。

| 文件 | 场景 | 展品 / 用途 | 尺寸 |
| --- | --- | --- | --- |
| `scenes-board.jpg` | 场景展示总览展板（5 场景 + 用途对照 + 管线说明） | 合计 45,732 tris | 2400×1136 |
| `scenes/docking-collar.jpg` | 01 轨道港对接 | 对接环组件 · 空间站舱段对接 / 太空电梯轨道港 | 1600×900 |
| `scenes/engine-nozzle.jpg` | 02 月面试车台点火 | 主引擎喷口 · 月面重载火箭主试车台 | 1600×900 |
| `scenes/he3-cryo-tank.jpg` | 03 月面采掘基地 | 氦-3 低温储罐 · 采掘基地低温储存与加注 | 1600×900 |
| `scenes/habitat-module.jpg` | 04 月面常驻基地 | 月面居住舱 · 穹顶舱 + 连廊 + 通讯塔 | 1600×900 |
| `scenes/nav-beacon.jpg` | 05 起降场夜航引导 | 导航信标塔 · 起降坪 + 着陆器 + 进近灯 | 1600×900 |

```powershell
# 1) Cycles 场景渲染（5 张 1600×900）→ .tmp/showcase/scenes/<id>.png
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b `
  --python scripts/blender/render_gallery_scenes.py -- --out .tmp/showcase/scenes --samples 160

# 2) Pillow 版式合成 → docs/showcase/scenes/*.jpg + docs/showcase/scenes-board.jpg
python scripts/blender/compose_scenes.py

# 调试：只渲指定场景 + 低采样
& '...\blender.exe' -b --python scripts/blender/render_gallery_scenes.py -- --out .tmp/showcase/scenes --samples 32 --only habitat-module,nav-beacon
```

- `render_gallery_scenes.py`：`make_terrain`（极坐标网格 + 噪声起伏，`flat` 参数压平中心区防挡镜头）、
  `make_earth`（白天贴图 + 灰度云图作 Mix 因子 + 1.035 倍大气壳 Fresnel 辉光）、`place_glb`（按包围盒
  归一化落在指定点位/姿态）；5 个 `build_*` 场景函数各自布光（太阳 + 面光补光 + 轮廓光 + 点/聚光）
  与相机。夜间场景用 160 SPP + AgX Medium High Contrast 压噪。
- `compose_scenes.py`：双层 Bloom（阈值 204 / 216）→ 顶/底渐变压暗 + 左下局部加深 → 角落取景框
  （展品主色）、顶部 `BLENDER ATELIER · 场景展示 SCENE 0N / 05` 标签 + 展品徽标、底部英文场景代号 /
  主色分隔线 / 66px 中文场景标题 / 场景说明 / 管线参数行、右下巨型淡序号；总览展板 3×2 网格
  （5 缩略图 + 第 6 格用途对照信息面板）。

### 真体积光效与动效短片（docs/showcase/motion）

02 主引擎尾焰与 05 信标光柱已从「锥体表面 + 渐隐材质」升级为 **Cycles 真体积发光**
（`mat_volume_glow`：闭合锥体内 Volume Emission，Generated 坐标做径向离轴羽化 × 轴向渐变，
`FlickerMul` 节点供动画相乘；**4D Noise 湍流扰动**在强度上起伏，静态出细密云絮质感、动效模式随 W 演化）；
同时 `render_gallery_scenes.py` 的 `--anim` 动效模式已覆盖全部 5 个场景：
相机关键帧推近 / 横移 / 绕飞（`anim_camera`）+ 光效抖动 / 脉动（`anim_flicker_mat / anim_pulse_mat /
anim_light`）+ 普通自发光脉动 / 快闪（`anim_emit`），经 Blender 内置 FFmpeg 输出 H.264 MP4
（1600×900 · 24 fps · 96 帧 = 4.0 s · 40 SPP）。

| 文件 | 场景 | 镜头与动效 | 规格 |
| --- | --- | --- | --- |
| `motion/docking-collar.mp4` | 01 轨道港对接 | 缓慢横移绕飞；对接端口青灯呼吸、红/绿航标灯快闪、暖窗微亮；地球自转 + 云层漂移 | 1600×900 · 24 fps · 4.0 s · 1.59 MB |
| `motion/engine-nozzle.mp4` | 02 月面试车台点火 | 缓慢推近 + 微升机位；湍流尾焰：内芯高频抖动 + 4D 演化、外焰 3 次脉动、点光同步；远景地球自转 | 1600×900 · 24 fps · 4.0 s · 1.78 MB |
| `motion/he3-cryo-tank.mp4` | 03 月面采掘基地 | 缓慢推近主罐；基座青环呼吸、泛光灯微幅闪烁；天空地球自转 + 云层漂移 | 1600×900 · 24 fps · 4.0 s · 1.37 MB |
| `motion/habitat-module.mp4` | 04 月面常驻基地 | 缓慢推近居住舱；舷窗暖光微呼吸、基座青环脉动、天线顶红灯快闪；地球自转 + 云层漂移 | 1600×900 · 24 fps · 4.0 s · 1.59 MB |
| `motion/nav-beacon.mp4` | 05 起降场夜航引导 | 缓慢横移推近；湍流光柱 / 灯芯 / 信标点光 1.75 次呼吸脉动；地球自转 + 云层漂移 | 1600×900 · 24 fps · 4.0 s · 1.48 MB |

```powershell
# 动效短片（默认输出 .tmp/showcase/motion/<id>.mp4；体积场景约 6.5 s/帧、其余约 2–3 s/帧，RTX 5060 Laptop OptiX）
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b `
  --python scripts/blender/render_gallery_scenes.py -- `
  --anim docking-collar,engine-nozzle,he3-cryo-tank,habitat-module,nav-beacon `
  --out .tmp/showcase/motion --frames 96 --fps 24 --samples 40
```

- 体积设置：`volume_bounces 0` / `volume_step_rate 0.5` / `volume_max_steps 512`（防径向层纹）；
  Blender 5.x 视频输出须先设 `image_settings.media_type='VIDEO'` 再设 `file_format='FFMPEG'`。
- 湍流参数：尾焰外焰 `turb_scale 1.7 / amount 0.58 / speed 1.15`、内芯 `2.3 / 0.4 / 1.45`、
  信标光柱 `1.15 / 0.32 / 0.7`；静帧（非动效模式）W 固定为 0，只取空间湍流纹理。
- 地球自转 / 云层漂移 / 景深跟焦（阶段 X，仅动效模式生效，静帧不变）：
  `make_earth` 的白天贴图与云层贴图分别经 `EarthDayMap` / `EarthCloudMap` 两个 Mapping 节点；
  `anim_earth()` 给两个 Mapping 的 Location 打关键帧 → 4 s 内白天经度 +0.07（地球自转）、
  云层经度 +0.125 且纬向 +0.010（云层相对地表独立流动）。`finish()` 调 `enable_dof()`：
  在相机注视点 `focus_target` 放空物体并设为 `dof.focus_object`（随相机运动自动跟焦），
  默认 f/4.0、7 叶片，CLI `--fstop` 可调（0 关闭）、`--earth-spin` / `--cloud-drift` 可改漂移量。
- 静帧重渲：阶段 W 贴图级 PBR 重建后，棚拍 6 张（128 SPP）、场景 5 张（160 SPP）与 5 条动效短片
  均基于带贴图的 GLB 重新渲染并重新合成；阶段 X 起 5 条短片升级为含地球自转 / 云层漂移 / 景深版（2026-12-19）。

### 合辑短片 showreel.mp4（阶段 X）

`scripts/blender/compose_showreel.py`（纯 Pillow + `imageio_ffmpeg` 内置 FFmpeg 9.0.2）把 5 条
4 s 单场景短片剪成一条 23 s 的**多镜头合辑**：深空渐变星点底片头卡（3 s）→ 5 场景（各 4 s，6 处
0.5 s `xfade` 交叉淡入淡出）→ 片尾卡（3 s，数据条 5 / 5 / 45,732 tris / 45 贴图 + 说明）。

| 文件 | 内容 | 规格 |
| --- | --- | --- |
| `motion/showreel.mp4` | 片头卡 + 5 场景（章节字幕叠加层）+ 片尾卡，首尾 0.5 s 黑场淡入淡出 | 1600×900 · 24 fps · 23.00 s · H.264 High · 6.57 MB |

- 每个场景在进入 `xfade` 前先叠一张 Pillow 生成的 RGBA 字幕层：顶部左「BLENDER ATELIER · 场景展示
  SCENE 0N / 05」胶囊、顶部右「展品 0N · 名称 · TRIS TRIS」徽标、底部左英文场景代号（主色）/ 主色分隔线 /
  58px 中文标题 / 说明 2 行、右下淡序号，并带与场景展示卡同款的顶部 / 底部分区渐变压暗与角落取景框。
- FFmpeg 滤镜图：5 路 `overlay`（字幕层）+ 6 路 `xfade=transition=fade:duration=0.5`（offset 按累计输出时长递推：
  2.5 / 6.0 / 9.5 / 13.0 / 16.5 / 20.0），编码 `libx264 -preset medium -crf 17 -pix_fmt yuv420p -movflags +faststart`。

```powershell
# 生成合辑短片（需先渲好 5 条 docs/showcase/motion/<id>.mp4；片头 / 片尾 / 字幕层中间产物在 .tmp/showcase/showreel/）
python scripts/blender/compose_showreel.py
```