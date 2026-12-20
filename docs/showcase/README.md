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
（阶段 AC 起每个场景改为 **3 机位硬切**：0–1.5 s 远景建立 A / 1.5–3.0 s 中景主体 B / 3.0–4.0 s 特写细节 C，见下方「单场景多机位剪辑」小节；
各镜头内部仍有缓慢推拉 / 横移微动，`anim_shots` 为每镜建独立相机并绑定时间线标记）
光效抖动 / 脉动（`anim_flicker_mat / anim_pulse_mat / anim_light`）+ 普通自发光脉动 / 快闪（`anim_emit`），经 Blender 内置 FFmpeg 输出 H.264 MP4
（1600×900 · 24 fps · 96 帧 = 4.0 s · 40 SPP）。

| 文件 | 场景 | 镜头与动效（阶段 AC：三机位硬切 + 镜内微动） | 规格 |
| --- | --- | --- | --- |
| `motion/docking-collar.mp4` | 01 轨道港对接 | A 远景建立（42 mm，对接环 + 太阳能帆板 + 地球边缘）→ B 中景主体（50 mm，对接端口青灯呼吸、红/绿航标灯、暖窗）→ C 特写细节（65 mm，对接环金属压环与发光内圈）；地球自转 + 云层漂移 | 1600×900 · 24 fps · 4.0 s · H.264 + AAC 立体声 · 1.69 MB |
| `motion/engine-nozzle.mp4` | 02 月面试车台点火 | A 远景建立（40 mm，塔架 + 试车台 + 地球）→ B 中景主体（48 mm，正面低机位对称于支撑臂间，湍流尾焰内芯抖动 + 4D 演化、外焰 3 次脉动、点光同步）→ C 特写细节（58 mm，避开支撑柱的喷口唇缘与尾焰根部） | 1600×900 · 24 fps · 4.0 s · H.264 + AAC 立体声 · 1.61 MB |
| `motion/he3-cryo-tank.mp4` | 03 月面采掘基地 | A 远景建立（42 mm，储罐 + 基座青环 + 地球）→ B 中景主体（44 mm，左前 3/4 主罐、泛光灯微闪）→ C 特写细节（58 mm，罐顶阀门与铜环）；天空地球自转 + 云层漂移 | 1600×900 · 24 fps · 4.0 s · H.264 + AAC 立体声 · 1.46 MB |
| `motion/habitat-module.mp4` | 04 月面常驻基地 | A 远景建立（42 mm，红色居住舱 + 穹顶 + 天线）→ B 中景主体（46 mm，舷窗暖光微呼吸、基座青环脉动）→ C 特写细节（58 mm，3/4 舷窗铜环与舱体弧面） | 1600×900 · 24 fps · 4.0 s · H.264 + AAC 立体声 · 1.74 MB |
| `motion/nav-beacon.mp4` | 05 起降场夜航引导 | A 远景建立（40 mm，信标塔 + 着陆器 + 灯环）→ B 中景主体（40 mm，灯杆与着陆器、湍流光柱 1.75 次呼吸脉动）→ C 特写细节（55 mm，灯头光柱 + 着陆器 + 地球边缘）；声呐/配乐不变 | 1600×900 · 24 fps · 4.0 s · H.264 + AAC 立体声 · 1.34 MB |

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
| `motion/showreel.mp4` | 片头卡 + 5 场景（章节字幕叠加层，每场景内 3 机位硬切）+ 片尾卡，首尾 0.5 s 黑场淡入淡出；含程序化配乐 + 音效 | 1600×900 · 24 fps · 23.00 s · H.264 High + AAC 192k 立体声 · 8.04 MB |

- 每个场景在进入 `xfade` 前先叠一张 Pillow 生成的 RGBA 字幕层：顶部左「BLENDER ATELIER · 场景展示
  SCENE 0N / 05」胶囊、顶部右「展品 0N · 名称 · TRIS TRIS」徽标、底部左英文场景代号（主色）/ 主色分隔线 /
  58px 中文标题 / 说明 2 行、右下淡序号，并带与场景展示卡同款的顶部 / 底部分区渐变压暗与角落取景框。
- FFmpeg 滤镜图：5 路 `overlay`（字幕层）+ 6 路 `xfade=transition=fade:duration=0.5`（offset 按累计输出时长递推：
  2.5 / 6.0 / 9.5 / 13.0 / 16.5 / 20.0），编码 `libx264 -preset medium -crf 17 -pix_fmt yuv420p -movflags +faststart`。
- 配乐 + 音效（阶段 Y）：`scripts/blender/compose_showreel_audio.py` 纯 NumPy 程序化合成 48 kHz 立体声 16-bit WAV
  （`.tmp/showcase/showreel/score.wav`，23.00 s，峰值 -1 dBFS，整体 RMS ≈ -16.9 dBFS），`compose_showreel.py` 自动
  寻找带 NumPy 的解释器（优先 Blender 5.3 自带 Python）合成后以 AAC 192 kbps 混入。详见下方「声音设计」小节。

```powershell
# 生成合辑短片（需先渲好 5 条 docs/showcase/motion/<id>.mp4；片头 / 片尾 / 字幕层 / 配乐中间产物在 .tmp/showcase/showreel/）
python scripts/blender/compose_showreel.py
```

### 声音设计（阶段 Y · `compose_showreel_audio.py`）

纯 NumPy 加法 / 噪声 / FFT 合成，不依赖任何采样素材，时间轴与 `compose_showreel.py` 的 23.00 s 剪辑严格对齐：

| 时间 | 场景 / 段落 | 音乐与音效 |
| --- | --- | --- |
| 0.0–3.0 s | 片头卡 | Dm(add9) 弦垫铺底 + 铃声琶音（D5→F5→A5→D6→A5）+ 反向噪声上扫 + D 踏板 sub |
| 3.0–6.5 s | 01 轨道港对接 | 交叉淡入 B♭maj7(add9)；遥测提示音（988 / 1318 Hz 短 blip）+ 对接气动气流；2.75 s 处 whoosh |
| 6.5–10.0 s | 02 试车台点火 | 交叉淡入 F(add9)；**6.55 s 点火轰鸣**（88→31 Hz 指数下扫 sub + 46–190 Hz 噪声轰鸣 + 爆裂声 + 混响），8.15 s 二次脉动；6.25 / 9.75 s 处 whoosh |
| 10.0–13.5 s | 03 采掘基地 | 交叉淡入 C(add9)；58 / 52 Hz 交替的工业低频律动脉冲（0.6 s 一拍，左右轻微交替）+ 气阀噪声 |
| 13.5–17.0 s | 04 常驻基地 | 交叉淡入 Dm；温暖钟琴旋律（D5–A4–F5–C5–D5 非谐泛音铃音）；13.25 / 16.75 s 处 whoosh |
| 17.0–20.5 s | 05 夜航引导 | 声呐信标 ping × 3（17.15 / 18.15 / 19.15 s，D6 = 1174.7 Hz，各带 +0.30 s / +0.60 s 双回波）；噪声 + 220→440 Hz 音高上扫 riser 制造张力；20.25 s 处 whoosh |
| 20.5–23.0 s | 片尾卡 | 解决和弦 Dsus2（D–A–D–E–A–D + 高音 D6）+ 轻量收束 boom + 铃音琶音（D5→A5→D6→A5→D5）；22.15 s 起 0.85 s 余弦淡出 |

- 和弦进行：Dm(add9) → B♭maj7(add9) → F(add9) → C(add9) → Dm → Dsus2，每段窗口重叠 1.4 s，升余弦 attack / release 交叉淡化，
  各音双声部 ±0.22% 微失谐 + 慢速颤音展宽；D 踏板 sub（36.7 / 73.4 / 110 / 146.8 Hz）慢呼吸；2.6–9.5 kHz 带限噪声薄层做空气感。
- 总线：合成指数衰减噪声脉冲响应（2.6 s，Gaussian 噪声 × e^-t/0.62，140–6200 Hz）做 FFT 卷积混响（Pad 55% / 旋律 115% / SFX 75%），
  湿声混入 30%；主总线倾斜 EQ（<72 Hz 搁架 -4.5 dB、~1.1 kHz 钟形 +2 dB、>4.2 kHz 搁架 +3.5 dB）+ tanh 软饱和 + 归一化到 -1 dBFS。
- 实测（ffmpeg 解码 AAC 后复核）：23.00 s、48 kHz 立体声 193 kbps，峰值 0.894 无削波，RMS -16.9 dBFS；分段 RMS 片头 -14.8 /
  01 -17.9 / 02 -15.7（点火峰值 0.89）/ 03 -20.1 / 04 -17.7 / 05 -17.1 / 片尾 -15.9 dBFS，响度曲线「片头—点火最高峰—中段平缓—片尾回声收束」。
- 单独运行（需带 NumPy 的 Python，推荐 Blender 自带）：

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\5.3\python\bin\python.exe" scripts/blender/compose_showreel_audio.py --out .tmp/showcase/showreel/score.wav
```

### 单场景短片专属音轨（阶段 Z · `compose_motion_audio.py`）

`scripts/blender/compose_motion_audio.py` 复用 `compose_showreel_audio.py` 的合成器与母带链（Pad / 铃音 / whoosh /
boom / pulse / sonar / 卷积混响 / 倾斜 EQ 已抽为模块级共享函数），为 5 条 4.00 s 单场景短片各合成一条**独立音轨**并以
`-c:v copy` + AAC 192 kbps 混入 `docs/showcase/motion/<id>.mp4`（视频流零重编码，画面不变）；每条音轨 48 kHz 立体声 16-bit，
自带 0.28 s 淡入 / 0.75 s 淡出，响度统一到 -16.0 dBFS RMS（点火高峰用 tanh 软限幅收在 -1 dBFS 内）。

| 短片 | 和声底 | 场景音效（与画面对应） | 混流后体积 |
| --- | --- | --- | --- |
| 01 docking-collar | B♭maj7(add9) 弦垫 + B♭1 踏板 sub | 遥测提示音（0.35 / 1.35 / 1.62 / 2.25 s，988 / 1318 / 1175 Hz）+ 对接伺服气动 0.25–2.85 s + 尾段 A4 铃音 | 1.69 MB |
| 02 engine-nozzle | F(add9) 弦垫（轻铺底） | 0.22 s 点火主轰鸣（92→30 Hz）+ 1.85 s 二次脉动 + 持续低频咆哮（55–650 Hz，11 Hz 颤动）+ 4 次稀疏爆裂 | 1.88 MB |
| 03 he3-cryo-tank | C(add9) 弦垫 + C2 sub | 58 / 52 Hz 交替的工业律动（0.12 s 起每 0.60 s 一拍，左右交替）+ 2.0–3.3 s 低温排放嘶声 + G5 / D5 轻钟琴 | 1.47 MB |
| 04 habitat-module | Dm 弦垫 + D1 sub | 温暖钟琴旋律 D5–A4–F5–C5–D5（0.38 / 1.05 / 1.60 / 2.25 / 2.80 s）+ 微弱 D5 呼吸音 | 1.69 MB |
| 05 nav-beacon | Dm 弦垫 + D1 sub | 声呐 ping × 3（0.20 / 1.20 / 2.20 s，各带双回波）+ 1.0–4.0 s 噪声 / 220→440 Hz riser + 尾段 D6 铃音 | 1.58 MB |

- 空气感：2.8–9.5 kHz 带限噪声薄层（左右去相关），避免弦垫 + 铃音偏闷；混响湿声 0.26（较合辑 0.30 略干，适配 4 s 短时长）。
- 实测（ffmpeg 解码 AAC 后复核）：5 条均 4.000 s，视频 1600×900 · 24 fps（码率与原片一致，`-c:v copy`），音频 AAC LC 48 kHz 立体声 190 kbps；
  峰值 0.665–0.734 无削波，RMS -16.0 dBFS（引擎 -16.6 dBFS）；频谱能量分布（低 / 中 / 高 / 空气，20–150 / 150–1k / 1–4k / 4–16k Hz）：
  01 -4.1 / -2.5 / -13.2 / -24.8；02 -1.0 / -7.0 / -30.2 / -28.6；03 -2.7 / -3.6 / -16.2 / -20.0；04 -6.6 / -1.3 / -14.5 / -29.2；05 -4.7 / -8.2 / -2.9 / -25.5 dB。
- 合辑短片 `showreel.mp4` 的配乐不变（混流时只取各短片的 `[i:v]` 视频流）；用带音轨的短片重建 `showreel.mp4` 验证通过（阶段 AC 多机位重渲后为 8,037,074 B / 23.00 s / 双流）。
- 用法：

```powershell
# 合成 5 条 WAV（.tmp/showcase/motion-audio/<id>.wav）并混入 docs/showcase/motion/<id>.mp4
& "C:\Program Files\Blender Foundation\Blender 5.3\5.3\python\bin\python.exe" scripts/blender/compose_motion_audio.py --mux
# 只处理指定场景：--mux --only docking-collar,engine-nozzle
```

## 展示馆内嵌放映厅（阶段 AA · `?view=gallery`）

建模展示馆页面内直接观影：顶栏新增金色入口「▶ 场景短片」，打开「SCENE FILMS · 场景短片放映厅」弹层——左侧大播放器 + 右侧片目轨（6 部：合辑 `showreel` + 5 场景带声短片），`ESC` / 点击遮罩 / 「✕ 关闭」退出；弹层打开时 `← →` 与 `1–9` 快捷键让给播放器，关闭后归还展品切换。支持深链 `?view=gallery&film=showreel` 或 `&film=<展品id>` 直接打开并选中对应片目。

- **运行时镜像**：游戏读取 `public/showcase/motion/{showreel,docking-collar,engine-nozzle,he3-cryo-tank,habitat-module,nav-beacon}.mp4`（与 `docs/showcase/motion/` 同源镜像；阶段 AC 多机位版合计约 15.9 MB）与 `public/showcase/posters/<id>.jpg`（6 张 1280×720 抽帧海报：showreel t=1.4 s，5 条单场景统一 t=2.2 s 取 B 中景镜头，合计约 0.29 MB）。短片或配乐重渲后同步复制两份即可。
- **数据与组件**：`src/ui/galleryFilms.ts`（`GALLERY_FILMS` 片目元数据：id / 关联展品 / 编号 / 标题 / 英文代号 / 看点 / 片源 / 海报 / 时长 / 主色 / 规格徽标；`isGalleryFilmId`、`findGalleryFilm` 未知 id 回退合辑）；`src/ui/GalleryFilmPlayer.tsx`（framer-motion 弹层：dialog 语义、`<video controls autoPlay playsInline poster>`、右轨 6 个 `aria-pressed` 片目按钮 + 当前展品角标、进度条、管线署名行）；`GalleryUI.tsx` 顶栏入口 + `?film=` 深链 + 快捷键隔离。全 Tailwind / `holo-*` 工具类，无新增依赖。
- **无头验收脚本**：`scripts/visual/check-gallery-player.mjs`（`npm run check:gallery-player`，无头系统 Edge + SwiftShader，自动拉起 / 关闭 5190 dev server），9 项检查全过：
  1. 顶栏「▶ 场景短片」入口存在（截图 `screenshots/gallery-player/01-closed.jpg`）
  2. 弹层 dialog 语义（role=dialog / aria-modal / aria-label=场景短片放映厅）
  3. 合辑 showreel 可解码播放：`duration=23`、`1600×900`、`currentTime` 推进、未暂停（截图 `02-showreel.jpg`）
  4. 片目切换 → `engine-nozzle.mp4`：`duration=4`、`1600×900`、可解码（截图 `03-engine.jpg`）
  5. 片目切换 → `habitat-module.mp4`：`duration=4` + 「当前展品」角标恰好 1 个（截图 `04-habitat.jpg`）
  6. `ESC` 关闭后 `← →` 仍可切换展品（键盘焦点归还）
  7. 6 条 mp4 + 6 张海报经 dev server 全部 HTTP 200 且体积正常（阶段 AC 版实测 showreel 7,849 KB、单场景 1,304–1,703 KB、海报 32–56 KB；阈值 20 KB，暗场 nav-beacon 海报 32 KB 仍远高于空文件）
  8. 深链 `?view=gallery&film=nav-beacon` 直达并选中 nav-beacon.mp4
  9. 控制台 0 error（favicon 404 / PointerLock 无头噪声除外）
- **单测**：`src/ui/__tests__/galleryFilms.test.ts`（6 部片目与 `GALLERY_ASSETS` 一一对应、id 唯一、回退逻辑、public 片源 / 海报镜像存在）+ `galleryFilmPlayer.test.tsx`（SSR：关闭态空渲染、打开态 dialog 语义 / video 源与海报 / 6 个片目按钮 / 未知 id 回退），全仓 `npm run test` 25 文件 250 通过。
- **视觉基线**：顶栏新增按钮后重捕 `gallery` 预设（`node scripts/visual/capture.mjs gallery`：errors=0、warnings=0、27.6 s），`npm run visual:baseline` 重写 16 张基线哈希，`npm run visual:diff` 16/16 通过。

## 展示馆内嵌放映厅增强（阶段 AB · `?view=gallery`）

在阶段 AA 放映厅基础上补齐三项观影操作（纯前端，无新增依赖；未改 3D 场景、媒体文件与游戏逻辑）：

- **合辑章节跳转**：`src/ui/galleryFilms.ts` 新增 `ShowreelChapter` / `GALLERY_SHOWREEL_CHAPTERS`（7 章：片头 0 s → 01 轨道港对接 3.0 s → 02 试车台点火 6.5 s → 03 采掘基地 10.0 s → 04 常驻基地 13.5 s → 05 夜航引导 17.0 s → 片尾 20.5 s，即 0.5 s xfade 后各场景完整显示起点，与 `compose_showreel.py` 放映顺序严格对齐）与 `showreelChapterAt(timeSec)`（带 0.05 s 容差）。`GalleryFilmPlayer.tsx` 仅在合辑片目下渲染章节条（`data-testid="showreel-chapters"`，7 个 `aria-pressed` 按钮，`title` 显示章节看点），点击即 `video.currentTime = c.t` 并继续播放；`<video onTimeUpdate>` 驱动当前章节高亮（金色描边 + 发光，随播放自动走格，切换片目归零）。
- **片目轨海报缩略图**：右轨 6 个片目按钮左侧的编号方块换成 64×36 海报缩略图（`<img loading="lazy">` + 左上编号 / `▶` 角标 + 展品主色描边），与左侧大画面、底部进度条形成对应。
- **底部「上一部 / 下一部」导航**：弹层底栏左侧新增两个按钮（`aria-label="上一部短片" / "下一部短片"`），按 `GALLERY_FILMS` 顺序循环切换（合辑 ↔ 5 场景），复用 `onFilm` 状态流（与右轨点击、深链 `?film=` 等价）。
- **无头验收**：`scripts/visual/check-gallery-player.mjs` 由 9 项增至 12 项（全 PASS）：片目轨 6 张缩略图全部 `naturalWidth>0`（1280 宽）；章节条 7 个按钮、点「02 试车台点火」后 `currentTime ≥ 6.5 s` 且该按钮 `aria-pressed="true"`；底部「下一部」→ `nav-beacon.mp4`（4.00 s）且单场景片目不显示章节条。新增截图 `screenshots/gallery-player/05-showreel-chapter.jpg`（定格 00:07：画面 SCENE 02 / 时间 0:07 / 02 章节金色高亮三者一致）。踩坑：无头 SwiftShader 在播放中截图会出现 DOM 高亮与视频合成层不同步（曾截到旧高亮 + 后续场景帧），脚本在截图前先 `pause()` → 精确 `currentTime = 7.0` → 等 `seeked` + `requestVideoFrameCallback` → 派发 `timeupdate` → 等 1.2 s 再截图。
- **单测**：`galleryFilms.test.ts` 新增章节数据测试（7 章时间点 `[0, 3, 6.5, 10, 13.5, 17, 20.5]` 单调递增、首尾 `title`/`outro`、中间 5 章 id 与 `GALLERY_ASSETS` 顺序一致且时间 ≥ 2.5 + i×3.5；`showreelChapterAt` 边界 0 / 2.9 / 3.0 / 6.4 / 6.5 / 8 / 12 / 15 / 19.9 / 20.5 / 22.99 / -1）；`galleryFilmPlayer.test.tsx` 新增合辑（7 章节按钮 + 6 缩略图 + 13 个 `aria-pressed` + 上/下一部）与单场景（无章节条、6 缩略图、6 个 `aria-pressed`）两条 SSR 测试。全仓 25 文件 254 通过。
- **门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run visual:diff` 16/16 通过（弹层不在基线 16 张预设内，无需重捕）。
- **剩余差距**（截至阶段 AY）：顶点级烘焙遮罩为逐顶点（COLOR_0，无独立 2K 图集 UV 烘焙 AO / 曲率贴图，极限特写仍有空间）；短片已有 EVA 宇航员角色动画（阶段 AD，2026-12-19），但角色为程序化刚体分段（无蒙皮骨骼 / 布料解算）；展品 GLB 已接入月面基地实景（阶段 AE，2026-12-19：5 处混凝土基座 + 圆形碰撞 + 走近交互标签 + 月壤尘化 / 脉动信标 / 发光舷窗）；展示馆灯光已支持 4 套预设 + 布光方位环（灯组绕 Y 轴 ±15°/步 + 自动旋光，阶段 AI，2026-12-19）+ 主光仰角（单灯独立高度 15°–80°，只移动主光 gal-key，阶段 AL，2026-12-19）+ 主光独立方位（主光在整组方位环之上再叠 ±180° 独立偏移，其余 3 盏造型灯不动，阶段 AN，2026-12-19）+ 其余 3 盏造型灯（轮廓 rim / 暖补 warm / 后轮廓 back）单灯独立控制（各自独立方位 ±180° 步长 15°、强度倍率 0–200% 步长 10%、色温 预设原色或 2500–10000K 步长 500K，阶段 AQ，2026-12-19）+ 单灯仰角偏移（相对原灯位仰角 −15°…+50° 步长 5°、等半径球面、实际仰角钳 5°–80°，阶段 AR，2026-12-19）+ 单灯灯位距离倍率（50%–150% 步长 10%，100% = 原灯位半径，沿当前方向收近 / 推远，与仰角 / 方位正交合成，阶段 AS，2026-12-20）+ 全局白平衡（6 盏灯整体色温偏移 2500–10000K 步长 500K，6500K 中性不改色，作用 ambient / key / rim / top / warm / back 全部 6 盏，深链 `?wb=`，阶段 AT，2026-12-20；阶段 AU 起同时染色第 7 盏灯 gal-accent）+ 展品聚光（选中展品专属顶光光锥 + 近距暖白点光 gal-accent，强度倍率 0–200% 步长 10%，默认 100%，键盘 H/J，深链 `?accent=`，阶段 AU，2026-12-20）+ 聚光独立色温（0 = 预设暖白 #fff3da 或 2500–10000K 步长 500K，首跳 3000K / 6500K，点光取色 kelvinToHex 后再叠全局白平衡，光锥保持展品主题色，键盘 ⇧R / ⇧B，深链 `?accentTemp=`，阶段 AV，2026-12-20）+ 聚光独立方位（近距点光 gal-accent 绕展品本地 Y 轴 ±180° 步长 15° 回绕，轨道半径恒 0.8 m、高恒 6.4 m，0° = 阶段 AU 灯位 [0, 6.4, 0.8]，光锥在轴心不随方位动，键盘 ⇧H / ⇧J，深链 `?accentAz=`，阶段 AV，2026-12-20）+ 主光阴影柔化（0–800% 步长 25%，PCF `shadow.radius = soft / 100` → 0.00–8.00，默认 100% = 1.00 = three 默认 = 阶段 AV 逐位一致，键盘 a / o，深链 `?shadowSoft=`，阶段 AW，2026-12-20）+ 顶光接触硬化（0–100% 步长 10%，contact > 0 时顶部点光 gal-top 开启 Cube 1024² 接触阴影、`shadow.intensity = pct / 100`，默认 0% = 关 = 阶段 AV 逐位一致，键盘 ⇧A / ⇧O，深链 `?shadowContact=`，阶段 AW，2026-12-20），阴影已具备柔化 + 接触硬化（近似 PCSS，仍无连拍）；展示馆拍照模式 2.0 已支持 2.35:1 / 16:9 / 1:1 多画幅 + 三分构图线 + 水印开关与烧录（阶段 AJ/AK，2026-12-19）+ 曝光补偿（EV −2…+2 实时调渲染器 toneMappingExposure，预览与导出同源，阶段 AM，2026-12-19）+ 镜头视场角（FOV 24°–72° 实时调透视相机垂直视场并显示全画幅等效焦距，特写取景距离按目标 FOV 反推，阶段 AO，2026-12-19）+ 景深虚化 DoF（0–1 强度实时调 PostFX DepthOfFieldEffect 的 bokehScale / focusRange，焦平面自动对焦当前选中展品中心，阶段 AP，2026-12-19），拍照导出已支持超采样（1× / 2× 像素倍率，2× 时导出瞬间临时把渲染器像素比 ×2、整条后期管线以 2 倍分辨率重算一帧后抓帧裁剪，成片宽高各 ×2 如 3200×1362 / 3200×1800，导出后恢复像素比，默认 1× = 原画布分辨率，键盘 4，深链 `?photoScale=`，阶段 AX，2026-12-20），并支持导出文件格式三选一（PNG 无损 / JPG 92% / WebP 92%，`toBlob` MIME + 质量 0.92，扩展名 .jpg / .webp，水印末尾 ` · JPG` / ` · WebP`，键盘 5，深链 `?photoFormat=`，阶段 AY，2026-12-20），仍为单张导出（无连拍 / 更高倍率 / 其余相机参数控制）；桌面 exe 未重打（仍为 §307 版本）。

## 单场景多机位剪辑（阶段 AC · docs/showcase/motion + 分镜板）

> 触发：阶段 AB 交付后用户「继续继续」。补齐阶段 AB「剩余差距」里唯一的影视项：把 5 条单场景 4 s 短片从「单一机位缓动」升级为「同场景 3 机位硬切」，并新增一张 5 × 3 分镜板。

- **多机位机制（`scripts/blender/render_gallery_scenes.py`）**：`MOTION` 新增 `preview` 标志与 CLI `--shots-preview`；新增 `anim_shots(scene, shots)`——`shots = [(name, lens, f0, [(frame, loc, target), ...]), ...]`，第 1 镜复用场景主相机并改名 `Cam_<name>`，其余经 `add_camera` 新建命名相机（如 `Cam_wide / Cam_medium / Cam_close`），每镜写 `cam['focus_target']`（首帧注视点）、`cam['shot_name']`、`cam['shot_range']=[f0, f_last]` 并 `anim_camera(cam, keys)`；在每镜起始帧 `f0`（37 / 73）建时间线标记 `scene.timeline_markers.new(name, frame=f0).camera = cam`，Blender 输出视频时按标记自动切换相机 → 形成 1.50 s / 3.00 s 两处硬切。`finish()` 动效分支改为遍历所有带 `focus_target` 的相机逐个 `enable_dof(cam, fstop)`（每相机一个 `FocusTarget` 空物体，随相机运动跟焦）；`--shots-preview` 按 `shot_range` 在每镜中点以 800×450 / 16 SPP 渲 15 张 PNG 预览（约 50 s），用于机位迭代。
- **镜头规划（Blender 帧 1 = 视频帧 0；硬切落在视频索引 36 / 72）**：

| 场景 | A 远景建立（0–1.50 s） | B 中景主体（1.50–3.00 s） | C 特写细节（3.00–4.00 s） |
| --- | --- | --- | --- |
| 01 轨道港对接 | 42 mm `(-5.2,-13.2,3.5)→(0.9,0,2.55)` | 50 mm `(-5.0,-8.6,2.5)→(0.5,0,1.55)` | 65 mm `(-2.2,-4.6,1.75)→(-0.55,0,1.3)` 对接环发光内圈 |
| 02 试车台点火 | 40 mm `(-11.5,-14.5,2.0)→(0,0.4,3.7)` | 48 mm `(0.3,-9.4,1.3)→(0,0,2.85)` 正面低机位 | 58 mm `(1.5,-4.4,1.85)→(0,0,2.42)` 避开支撑柱 |
| 03 采掘基地 | 42 mm `(-6.6,-10.8,2.0)→(-0.5,0.7,1.95)` | 44 mm `(-1.2,-9.4,1.75)→(0.2,0.4,2.05)` 左前 3/4 | 58 mm `(-1.9,-4.9,3.05)→(0,0,2.5)` 罐顶阀门 + 铜环 |
| 04 常驻基地 | 42 mm `(-7.0,-11.4,2.25)→(0,0.9,1.75)` | 46 mm `(-3.2,-7.4,1.85)→(-0.6,1.0,1.65)` | 58 mm `(3.6,-4.2,2.15)→(0.35,0.1,1.4)` 3/4 舷窗铜环 |
| 05 夜航引导 | 40 mm `(-6.4,-10.4,1.8)→(0.3,0.5,2.25)` | 40 mm `(-0.8,-8.4,1.3)→(0.7,1.0,2.8)` | 55 mm `(-4.3,-5.3,2.45)→(-1.35,-1.0,3.18)` 灯头 + 光柱 + 地球边缘 |

  每镜 3 个关键帧（首 / 中 / 尾）做缓慢推拉微动，机位经 15 张预览多轮修正：engine 中景原被支撑柱遮挡 → 改正面低位、特写避开立柱并降曝光；he3 中景原切顶 / 灯杆挡 → 改左前；he3 特写过近只坦克身 → 拉远；habitat 特写原正面偏平 → 改 3/4；nav 中景切边、特写过近 → 均拉远。
- **全量重渲（约 38 分钟，日志 `.tmp/showcase/motion/render.log`）**：`blender -b --python scripts/blender/render_gallery_scenes.py -- --anim docking-collar,engine-nozzle,he3-cryo-tank,habitat-module,nav-beacon --out .tmp/showcase/motion --frames 96 --fps 24 --samples 40`（无音轨）。抽帧验证硬切准确：video 帧 35（t=1.458 s）仍为 wide、帧 36（t=1.50 s）已是 medium；帧 71 为 medium、帧 72（t=3.00 s）已是 close。
- **后处理链**：5 条无音轨原片覆盖 `docs/showcase/motion/<id>.mp4` → Blender Python 运行 `compose_motion_audio.py --mux` 混回阶段 Z 专属音轨（`-c:v copy`，4.00 s，RMS -16.0 dBFS、engine -16.6 dBFS，峰值 0.665–0.734 无削波）→ 复制到 `public/showcase/motion/` → 系统 python 运行 `compose_showreel.py` 重建 23.00 s 合辑（配乐 23.00 s 峰值 0.891 / RMS -16.9 dBFS；`docs/showcase/motion/showreel.mp4` 8,037,074 B = 8.04 MB，`public/` 同源副本）→ ffmpeg 重抽海报（showreel t=1.4 s；5 条单场景统一 t=2.2 s 取 B 中景，`scale=1280:720:flags=lanczos -q:v 4`，32–56 KB）。
- **最终验收（ffmpeg 探针）**：5 条单场景均 4.00 s / H.264 1600×900 24 fps / AAC 48 kHz 立体声；体积 1,692,570 / 1,611,521 / 1,457,183 / 1,744,004 / 1,335,509 B；合辑 23.00 s / 8,037,074 B；`docs/showcase/motion/` 与 `public/showcase/motion/` 6 条 sha256 完全一致；`public/showcase/posters/` 6 张（56 / 52 / 50 / 46 / 33 / 57 KB）。
- **新增分镜板 `scripts/blender/compose_shots_board.py` → `docs/showcase/scenes/shots-board.jpg`**（2400×2152，约 1.0 MB，副本 `screenshots/motion-shots/shots-board.jpg`）：Pillow + `imageio_ffmpeg`，从 `docs/showcase/motion/<id>.mp4` 抽 t=0.75 / 2.25 / 3.50 s 三帧（A/B/C 各一帧，先抽 1328×747 再 Lanczos 缩放），左侧行头为场景序号 / 标题 / 英文 / 展品名 / tris / 时长 / 硬切时间 + 1.5 : 1.5 : 1.0 s 比例条，右侧 3 列分镜格带「A · 远景建立 / B · 中景主体 / C · 特写细节」角标、镜号 `0N-A/B/C`、时间区间与抽帧时刻；页眉含 5 场景 × 3 镜总数、Blender 5.3 / Cycles 40 SPP / 1600×900 / 24 fps 规格与图例，页脚为管线署名。两轮版面修正：行头列加宽到 334 px、英文副标题只取「·」前段防压格、右上图例与右下署名按 `textlength` 右对齐、时间角标上移 16 px 防贴底裁切。
- **播放器文案同步（`src/ui/galleryFilms.ts`）**：5 条单场景 `desc` 改为「三机位硬切：远景建立 → 中景主体 → 特写 …」并保留原光效 / 音效描述；合辑 `desc` 补「场景内 3 机位硬切（1.5 s / 3.0 s）」。
- **门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` 25 文件 254 通过；`node scripts/visual/check-gallery-player.mjs` 12/12 PASS（媒体体积阈值 40 KB → 20 KB，因暗场 nav-beacon 海报 32 KB；05 定格图 t=7.0 s 为 showreel 场景 02 的 wide 镜头、章节 02 金色高亮，一致）；`npm run visual:diff` 16/16 通过。
- **复现命令**：

```powershell
# 15 镜预览（800×450 / 16 SPP PNG，输出 .tmp/showcase/motion-preview/）
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b --python scripts/blender/render_gallery_scenes.py -- --anim docking-collar,engine-nozzle,he3-cryo-tank,habitat-module,nav-beacon --out .tmp/showcase/motion-preview --frames 96 --fps 24 --samples 40 --shots-preview
# 全量多机位重渲 → 混音 → 合辑 → 分镜板
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b --python scripts/blender/render_gallery_scenes.py -- --anim docking-collar,engine-nozzle,he3-cryo-tank,habitat-module,nav-beacon --out .tmp/showcase/motion --frames 96 --fps 24 --samples 40
& 'C:\Program Files\Blender Foundation\Blender 5.3\5.3\python\bin\python.exe' scripts/blender/compose_motion_audio.py --mux
python scripts/blender/compose_showreel.py
python scripts/blender/compose_shots_board.py
```

## EVA 宇航员角色动画（阶段 AD · docs/showcase/motion + 分镜板）

> 触发：阶段 AC 交付后用户「继续」。补齐阶段 AC「剩余差距」里唯一影视项：为 5 条 4 s 多机位短片加入 EVA 宇航员角色（建模 + 6 种姿态动画），随后重渲、混音、重建合辑 / 海报 / 分镜板；静态场景图 `docs/showcase/scenes/*.jpg` 保持阶段 AC 版本不动。

- **角色建模（`scripts/blender/render_gallery_scenes.py` 新增 `astro_materials()` / `build_astronaut()` / `anim_astronaut()` / `add_tether()` / `yaw_to()`）**：程序化 EVA 舱外宇航员，局部坐标脚底 z=0、面向 +Y、总高约 1.95 m；层级 `root → torso(腰枢轴 z 0.98) → head(颈 z 1.585) / shoulder(±0.37,1.47) → elbow(±0.37,1.13)`、`root → hip(±0.17,0.92) → knee(±0.17,0.50)`，全部为空物体枢轴 + `matrix_parent_inverse = T(-parent_loc)` 保持世界变换。外观：白舱外服（rough 0.52 + coat 0.12）/ 阴影灰关节 / 深色手套靴 / 银色腕环颈环 / 金色面罩（metallic 1, rough 0.07）/ 胸前控制盒 DCM + 青 / 琥珀状态灯 / 头盔灯 / 生命背包 PLSS（双银 O2 瓶 + 天线 + 顶端琥珀灯）/ 红或蓝识别臂带与腿带（指挥官 red / 工程师 blue）。全场景共享 12 个 `M_Ast*` 材质（按 `bpy.data.materials` 名称缓存）。
- **姿态动画（`anim_astronaut(rig, mode, frames, step=4, path, z_fn, phase, cycles)`，每 4 帧写关键帧）**：`walk` 沿路径线性位移 + 地面 z 取 `th(x,y)`（髋 ±0.40 rad 摆 + 膝 `0.10 + 0.62·max(0,cos(φ−0.3))^1.4` + 肩反向摆 ±0.36 + 躯干前倾 / 反向扭转 + 双频起伏）、`stand` 重心微晃 + 头部左右观察、`point` 单臂前伸 1.62 rad 指向前上方、`work` 躯干前倾 0.36 + 双臂交替作业、`guide` 双手举发光指挥棒（肩 rx 1.74 / ry ±0.30∓0.24·sin φ 反相挥动）、`float` 零重力缓漂（root 位移 ±0.03/±0.02/±0.05 + pitch/roll/yaw 微摆 + 四肢舒展）。发光指挥棒 = 琥珀 emission（`M_AstBaton` 25.0，`anim_emit` 0.82–1.22 脉动）+ 每根 30 W 琥珀点光随肘运动。
- **场景站位（经 15 张 `--shots-preview` 预览两轮修正；避开特写机位与遮挡）**：

| 场景 | 角色 / 姿态 / 站位 | 镜头可见性 |
| --- | --- | --- |
| 01 轨道港对接 | `Ast01EVA` 零重力 `float` @ `(1.6,-1.35,0.52)` yaw 0.55（面向舱体左前）· 配 28 点二次贝塞尔安全系绳 `(1.75,-1.60,1.82)→(1.35,-0.92,0.95)` 下垂 `(-0.32,-0.28,-0.30)` | wide 右下舱侧可见；medium 主体（面罩金反光 + 双臂触舱 + 系绳）；close 框外 |
| 02 月面试车台点火 | `Ast02Lead` `point` @ `(-5.55,0.55)` red；`Ast02Tech` `stand` @ `(-6.35,1.35)` blue；`Ast02Wing` `stand` @ `(4.3,-2.8)` blue（均面向火箭） | 3 人只在 wide 出现（左后塔基观测组 2 人 + 右侧 1 人）；medium / close 框外 |
| 03 月面采掘基地 | `Ast03Walker` `walk` `(-4.6,-2.15)→(-3.9,-1.45)` red 2 周期；`Ast03Insp` `work` @ `(-2.6,0.65)` blue 面向主罐 | wide 左前走 + 管道旁作业；medium 左侧巡检员全身（面罩 / 双手作业可见）；close 框外 |
| 04 月面常驻基地 | `Ast04Walker` `walk` `(-4.8,-2.3)→(-3.8,-1.6)` red；`Ast04Cargo` `work` @ `(-1.9,-1.5)` blue 面向货箱 / 穹顶 | wide 左侧前景行走 + 货区作业员；medium 蓝臂带作业员左前近景（背对镜头，红舱在右）；close 框外。曾试 `(2.2,1.2)` 舱后 → 被红色舱体遮挡仅露头盔手臂，已否决改到货区 |
| 05 起降场夜航引导 | `Ast05Marshal` `guide` @ `(-4.0,-0.7)` red + 双指挥棒（面朝坪心 `(2.9,2.4)`）；`Ast05Rim` `stand` @ `(5.2,-1.4)` blue 朝坪心 | wide 左前引导员（双棒挥动 + 地面琥珀点光）+ 右后坪缘观察员；medium / close 框外。原 `(-3.05,-1.35)` 在 medium 左缘仅露手套 + 两根发光棒 → 网格搜索后左移到 `(-4.0,-0.7)`（wide x 0.08–0.22 / feetY 0.044 / medium 全出框）。`M_AstBaton` 强度 46 → 25 避免 AgX 高光泛白 |

- **全量重渲（约 35 分钟，日志 `.tmp/showcase/motion-ad/render.log`）**：`--anim <5 ids> --out .tmp/showcase/motion-ad --frames 96 --fps 24 --samples 40`（无音轨）。单场景耗时 docking ~3:40、engine ~14:45、he3 ~4:40、habitat ~5:05、nav ~7:05。
- **后处理链**：5 条无音轨原片复制覆盖 `docs/showcase/motion/<id>.mp4` → Blender Python `compose_motion_audio.py --mux` 混回阶段 Z 专属音轨（`-c:v copy`，4.00 s；RMS docking/he3/habitat/nav -16.0 dBFS、engine -16.6 dBFS，峰值 0.665–0.734）→ 复制 `public/showcase/motion/` → 系统 python `compose_showreel.py` 重建 23.00 s 合辑（`showreel.mp4` 8,548,596 B = 8.35 MB，旧 8,037,074 B）→ ffmpeg 重抽 6 张海报到 `public/showcase/posters/`（showreel t=1.4 s 57 KB；5 条单场景 t=2.2 s：58 / 52 / 51 / 55 / 34 KB；`scale=1280:720:flags=lanczos -q:v 4`）→ `compose_shots_board.py` 重建分镜板（底栏文案改 `STAGE AD · 多机位硬切（1.5 s / 3.0 s）+ EVA 宇航员角色动画 …`）。
- **最终探针**：5 条单场景均 4.00 s / H.264 1600×900 24 fps / AAC 48 kHz 立体声；体积 1,805,777 / 1,706,830 / 1,670,185 / 1,913,690 / 1,478,511 B（1.81 / 1.71 / 1.67 / 1.91 / 1.48 MB）；合辑 23.00 s / 8,548,596 B；`docs/showcase/motion/` 与 `public/showcase/motion/` 6 条 sha256 完全一致；分镜板 `docs/showcase/scenes/shots-board.jpg` 2400×2152 / 1,055,762 B（副本 `screenshots/motion-shots/shots-board.jpg`）。
- **播放器文案（`src/ui/galleryFilms.ts`）**：5 条单场景 `desc` 补角色看点（EVA 零重力漂浮 + 安全系绳 / 试车观测组 3 人 / 巡检员 + 搬运员 / 搬运员 + 货区作业员 / 引导员双发光指挥棒 + 坪缘观察员）；合辑 `desc` 补「含 EVA 宇航员角色动画」。
- **门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` 25 文件 254 通过；`node scripts/visual/check-gallery-player.mjs` 12/12 PASS（媒体体积 8348K / 56K / 1763K / 57K / 1667K / 50K / 1631K / 50K / 1869K / 54K / 1444K / 33K）；`npm run visual:diff` 16/16 通过。
- **复现命令**：

```powershell
# 15 镜预览（含宇航员，输出 .tmp/showcase/astro/preview/）
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b --python scripts/blender/render_gallery_scenes.py -- --anim docking-collar,engine-nozzle,he3-cryo-tank,habitat-module,nav-beacon --out .tmp/showcase/astro/preview --frames 96 --fps 24 --samples 40 --shots-preview
# 全量多机位重渲 → 混音 → 合辑 → 分镜板（海报见上）
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b --python scripts/blender/render_gallery_scenes.py -- --anim docking-collar,engine-nozzle,he3-cryo-tank,habitat-module,nav-beacon --out .tmp/showcase/motion-ad --frames 96 --fps 24 --samples 40
& 'C:\Program Files\Blender Foundation\Blender 5.3\5.3\python\bin\python.exe' scripts/blender/compose_motion_audio.py --mux
python scripts/blender/compose_showreel.py
python scripts/blender/compose_shots_board.py
```

## 展示馆展品入世 · 月面基地实景（阶段 AE · 2026-12-19）

> 触发：阶段 AD 交付后用户「继续」。补齐「剩余差距」长期列第一的项：把建模展示馆 5 件离线 Blender PBR 展品（`public/models/gallery/*.glb`）以「前沿装备」身份接进**月面基地实景**——不再是只能在线框展台里看的展品，而是可走到近前、有碰撞、有交互标签、有月面灯光响应的实景建筑件。未改 `lunaBaseLayout.ts` 四区排布与 `validateLayout` 规则，未改 `BASE_MODELS` 22 件外部模型。

- **新增 `src/three/LunaGalleryExhibits.tsx`（288 行）**：`GALLERY_EXHIBITS: GalleryExhibitSpec[]` 5 条落位 → `<ExhibitPad>` 贴地混凝土圆台 + `<ModelWrapper>` 归一化接入；接入点 `LunaBaseExternal.tsx`（`<G9G10Assets />` 之后挂 `<LunaGalleryExhibits />`，复用外层 Suspense）。每件展品走 `/models/gallery/<file>.glb` 原路径（不进 `/models/opt` 离线管线），**不套** `applyFilmDesaturation(0.72)` 灰阶去饱和 —— 保留展示馆彩色涂装（红色清漆居住舱 / 铜锁耳对接环 / 琥珀灯芯）。

| 展品 GLB | 落位（世界 x, z） | 区域 | targetSize | 圆台半径 | 主题色 | 入世后特有表现 |
| --- | --- | --- | --- | --- | --- | --- |
| `nav-beacon.glb` | `(13.5, 22.5)` | 起降区东南缘（出生点右后方约 8 m） | 6.2 m | 2.3 m | `#ffb04a` | 灯芯 `G_BeaconLamp` 自发光脉冲 4→14（2.6 rad/s）+ 高 5.2 m 处琥珀点光 2.2↔11.5 / 26 m，照亮近处月壤 |
| `docking-collar.glb` | `(27, 42)` | 发射场东侧（龙门架南 8 m） | 5.2 m | 3.3 m | `#7fe9ff` | 平置对接环试验件，青蓝环带 |
| `engine-nozzle.glb` | `(50, -10)` | 工业区西缘（发动机管道东 10.8 m） | 6.2 m | 3.7 m | `#ffb36b` | 钟形喷口试车件落台，琥珀环带 |
| `he3-cryo-tank.glb` | `(44, -27)` | 工业区储罐带西侧（ind-tanks-a 西 4.6 m） | 5.4 m | 3.1 m | `#8fe3ff` | 立式低温储罐，冰蓝环带 |
| `habitat-module.glb` | `(-13, -51)` | 生活区南缘（居住区与内建区之间） | 11 m | 6.6 m | `#ff8a70` | 红漆居住舱 + 三扇舷窗 `M_HabGlass` 自发光 `#ffcf9a` ×0.85（roughness≤0.18） |

- **贴地圆台（`measurePad` / `<ExhibitPad>`）**：圆心 + 16 点基座环采样 `walkGroundLuna`；台面 = 采样最高点 + `EXHIBIT_PAD_LIFT` 0.18 m，裙边落到最低点以下 0.9 m（坡地不悬空、不被月壤吃掉）；40 段圆台（底半径 ×1.06）；台面外圈展品色警示环（`ringGeometry` 宽封顶 0.52 m、Additive / `toneMapped=false` / opacity 0.42）+ 内圈检修环缝（0.34r–0.37r）；全部 `raycast={() => null}` 不挡射线。
- **月面融合与材质调校（`onReady`）**：先 `applyLunarRegolithDust(root, walkGroundLuna(x,z), min(6, max(1.8, targetSize×0.22)))`（与基地 22 件外部模型同一套月壤尘化；信标灯芯 / 居住舱玻璃命中 skip 正则保持原材质），再遍历网格 `castShadow = receiveShadow = true`、`envMapIntensity = 2.2`、`metalness` 封顶 0.8（GLB 未写 metallicFactor 时默认 1.0，纯金属在月夜 / 背光面只剩亮点读不出轮廓）；DEV 下写 `window.__lunaExhibits = { ready, meshes, materials }` 供无头脚本核对。
- **接入 modelWrapper 的落位参数**：`position=[x,z]` + `yOverride=pad.top`、`fit='max'`、`anchor='ground'`、`collision='circle'`、`assetId='exhibit-<name>'`、`interactLabel`（如「夜航引导信标 · 起降场」），走近可读标签、圆形碰撞自动注册。
- **展示馆 ↔ 实景互链**：`src/three/gallery-assets.ts` 的 `GalleryAsset` 新增可选 `site?: string`（5 件各写实景落位，如「月面起降场东南缘 · 夜航引导信标（出生点右后方 8 m）」）；`src/ui/GalleryUI.tsx` 底部展品说明面板新增「实景 · …」行（有 `site` 才渲染），玩家知道这件 GLB 在月面哪里能亲眼看到。
- **无头验收脚本 `scripts/visual/check-luna-exhibits.mjs`**（新增，278 行；系统 Edge headless + SwiftShader，自动拉起 / 关闭 5190 dev server）：**5/5 PASS** —— ① 5 件展品全部 `onReady`（`window.__lunaExhibits.ready` 5 项，网格数 20 / 25 / 19 / 18 / 24 与原展品 GLB 一致）；② 15 个材质名全部命中（含 `G_BeaconLamp`、`M_HabGlass`）；③ `enterWalk()` 进 WALK 后 `__walkTeleport / __playerSetView / __blockedProbe` 三钩子可用；④ 圆形碰撞 5/5（各件中心 `__blockedProbe(x,z).registry === true`，`(x+12, z+12)` 空地 `false`）；⑤ 控制台 0 error。截图 6 张存 `screenshots/luna-exhibits/`（不入 git）：`00-spawn.jpg`（HUD 可见出生点）、`01-nav-beacon.jpg`（琥珀信标 + 暖光 + 背后 G9 步行机）、`02-docking-collar.jpg`（青蓝环带 + 远景火箭）、`03-engine-nozzle.jpg`、`04-he3-cryo-tank.jpg`、`05-habitat-module.jpg`（红舱三扇暖光舷窗 + 远景基地舱与地球）。机位迭代：对接环 / 喷口改到向阳侧，居住舱从 9.2 m 拉到 13.7 m 全身入框；圆台环从 0.09r 宽（6.6 m 台成粗橙环）改为封顶 0.52 m。
- **视觉基线**：重捕 `luna`（`node scripts/visual/capture.mjs luna`：ok / errors=0 / warnings=0 / 74.7 s）与 `gallery`（新增「实景」行：ok / errors=0 / warnings=0 / 33.6 s）→ `npm run visual:baseline` 重写 16 张哈希 → `npm run visual:diff` **16/16 通过**（dHash 全 0，L/C/S 0.0%）。
- **门禁**：`npm run build` 0 错（7.33 s）；`npm run lint` 0 error（80 warning 既有）；`npm run test` 25 文件 254 通过；`npm run check:gallery-player` 12/12 PASS；`node scripts/visual/check-luna-exhibits.mjs` 5/5 PASS；`npm run visual:diff` 16/16 通过。
- **范围**：新增 `src/three/LunaGalleryExhibits.tsx`、`scripts/visual/check-luna-exhibits.mjs`；改动 `src/three/LunaBaseExternal.tsx`、`src/three/gallery-assets.ts`、`src/ui/GalleryUI.tsx`、`scripts/visual/baseline-hashes.json`、docs 两份。未改四区布局规则、既有 22 件基地模型、游戏逻辑、媒体与依赖。
- **复现命令**：

```powershell
node scripts/visual/check-luna-exhibits.mjs          # 5 件展品 onReady / 材质 / 碰撞 / 6 张截图
node scripts/visual/capture.mjs luna gallery         # 重捕受影响的 2 张视觉基线
npm run visual:baseline; npm run visual:diff         # 写回哈希并复核 16/16
```

## 展品贴图烘焙升级 · 1024² + 顶点遮罩（阶段 AF · 2026-12-19）

> 触发：阶段 AE 交付后用户「继续」。补齐「剩余差距」第一条：展品贴图从「512² 程序化单层细节」升级为 **1024² 平铺 PBR + 逐顶点几何烘焙 AO / 凸棱磨损 / 凹缝积垢**（写入 glTF `COLOR_0`，乘 `baseColor`），无 Cycles、纯 Blender 内 numpy + BVH 光线采样。

- **管线改动（`scripts/blender/patch_gallery_textures.py`）**：
  - `SIZE 512 → 1024`（albedo / ORM / normal 三张全 1024²，仍各向同性可平铺；ORM 仍 `R=1 / G=Roughness / B=Metallic`）。
  - 新增 `bake_vertex_masks()`：只取带材质的展品网格（排除 `CollarBore` 切刀等无材质辅助件，也不做遮挡体），合并世界空间三角形建 `BVHTree` → 逐顶点：
    - **AO**：绕法线余弦加权半球 20 条射线（Malley 分层 + 每顶点相位旋转），射线距离 `diag×0.065`（夹取 0.05–0.22 m，实测 0.125–0.191 m），命中按 `1−0.45·dist/ao_dist` 加权；`ao_m = 0.66 + 0.34·ao^0.9`。
    - **曲率**：邻接边 `ridge = mean(dot(n_v, (p_v−p_nb)/|…|))`（正=凸棱 / 负=凹缝）；midpoly 顶点曲率是离散簇，取 `p82–p97` 顶段（绝对曲率 `<0.11` 的圆顶 / 球冠不磨，簇间差 `<0.03` 退化为二值选取），再乘 `exposure = clip((ao−0.30)/0.55)^0.8`（只磨露在外面的棱）。
    - **磨损**：`wear = wear_mask · exposure · (0.35+0.65·世界坐标高频噪声)`；**积垢**：`凹缝 0.7 + 低 AO 口袋（1−smoothstep(0.38,0.74,ao)）×0.55` × 中频噪声，暖褐 `[0.74,0.67,0.58]` 偏暗。
    - **合成**：`mul = FLAT(0.92)·ao_m + wear·wear_gain(风格 0.09–0.13)`，再乘积垢通道系数（titanium 0.50 / aluminum 0.44 / copper 0.50 / iron 0.90 / paint 0.80）；albedo 按 `1/FLAT = 1.087` 预补偿（平坦面净亮度 = 1.0，磨损棱回到 1.0 即相对提亮）；**玻璃 `M_HabGlass` 与自发光灯芯 `G_BeaconLamp` 为中性 `(1,1,1)` 不调制**。
    - 写入 FLOAT_COLOR 点域属性 `Col`（设为 active color），`TEXMETA::` 追加 `bake` 统计（verts / ao_dist / 每对象 ao_min/ao_mean/ridge_p97/wear_cov/cav_cov）。
  - **导出（`scripts/blender/texture_gallery_assets.py`）**：`export_asset --preset web` 追加 `--set export_vertex_color=ACTIVE`，把 `Col` 写成 GLB 的 `COLOR_0`（normalized USHORT VEC4）；report 追加 `bake` 字段。

| 展品 | 顶点 | 烘焙 meanAO | 磨损覆盖(>0.3) | 积垢覆盖(>0.3) | COLOR_0 图元 | map 数 | GLB（阶段 W→AF） | 实测字节 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| docking-collar | 2,504 | 0.786 | 20.6% | 13.0% | 25/25 | 6 | 132.7 → **199.7 KB** | 204,448 |
| engine-nozzle | 5,704 | 0.708 | 11.3% | 24.6% | 19/19 | 9 | 224.7 → **356.2 KB** | 364,796 |
| he3-cryo-tank | 5,236 | 0.714 | 13.5% | 22.2% | 18/18 | 9 | 191.9 → **291.6 KB** | 298,620 |
| habitat-module | 6,380 | 0.682 | 10.7% | 23.2% | 24/24 | 11 | 222.2 → **342.3 KB** | 350,536 |
| nav-beacon | 3,222 | 0.714 | 13.7% | 23.7% | 20/20 | 9 | 141.3 → **220.3 KB** | 225,604 |

  合计 23,046 顶点 / 106 图元全部带 `COLOR_0`；5 件 GLB 912.8 → 1,410.2 KB（+54.5%，total 1,444,004 B）。**贴图 / 法线 / 扩展不变**：`EXT_meshopt_compression`、`EXT_texture_webp`、`KHR_texture_transform`，habitat 仍有 `KHR_materials_clearcoat`，nav 仍有 `KHR_materials_emissive_strength`。

- **两轮参数标定（日志 `.tmp/blender-gallery/tex-*.log`）**：首轮 AO 距离 0.18×diag（0.54 m）导致细杆 / 围笼内全黑（`BeaconMast mean 0.08`）、曲率阈值 0.055 使 58–90% 顶点带磨损 → 改为局部接触尺度 0.065×diag、AO 下限 0.66、凸棱取 `p82–p97` 顶段 + 曝光调制；终版每件 `wear_cov 10.7–20.6%`、`cav_cov 13.0–24.6%`，`BeaconMast` 等围笼内件保留「越深处越暗」的接触阴影但不再压成黑块。
- **运行时接入**：`THREE.GLTFLoader` 见 `COLOR_0` 自动 `vertexColors = true`（`MeshStandardMaterial` 乘 `baseColor`；金属 F0 一并受作用）；`ModelGallery` 与 `LunaGalleryExhibits` 的材质克隆 / `onReady` / `applyLunarRegolithDust` 均保留该标志，**无 src 运行时逻辑改动**（仅元数据更新）。
- **元数据与界面（`src/three/gallery-assets.ts`）**：`kb` 更新为实测值（199.7 / 356.2 / 291.6 / 342.3 / 220.3），`maps` 更新（habitat 12 → 11），`craft` 文案补「1024² 贴图组 + 顶点烘焙 AO/凸棱磨损（或曲率磨损 / 凹缝积垢）」；文件头注释同步阶段 AF 口径。展示馆底部铭牌随元数据自动显示新 KB / 贴图数（如「3 材质 · 9 贴图 · GLB 356.2 KB · QA 通过」）。
- **无头验收**：`node scripts/visual/check-luna-exhibits.mjs` **5/5 PASS**（5 件 onReady、网格数 20/25/19/18/24、15 材质名齐全、WALK 三钩子、碰撞 5/5、0 error；6 张 `screenshots/luna-exhibits/*.jpg` 已重生成）；`npm run check:gallery-player` **12/12 PASS**；另用无头 Edge 抓 4 张展示馆 3D 近景（`screenshots/af-closeup/{engine-nozzle,habitat-module,nav-beacon,docking-collar}.jpg`，0 error）目检：红色清漆 / 铝罐 / 钛铜金属在 1024² 贴图 + 顶点 AO 下反光梯度与接缝阴影自然，无过曝或压黑。
- **视觉基线**：`node scripts/visual/capture.mjs luna gallery`（luna 57.3 s / gallery 28.5 s，errors=0 / warnings=0）→ `npm run visual:baseline` 重写 16 张哈希 → `npm run visual:diff` **16/16 通过**。
- **门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` 25 文件 254 通过；`check:gallery-player` 12/12；`check-luna-exhibits` 5/5；`visual:diff` 16/16。
- **范围**：改动 `scripts/blender/patch_gallery_textures.py`、`scripts/blender/texture_gallery_assets.py`、`public/models/gallery/*.glb`（5）、`src/three/gallery-assets.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`。未改 3D 场景逻辑、布局、媒体、依赖；`docs/showcase/` 既有静帧 / 短片未重渲（下次重渲将使用新贴图）。
- **复现命令**：

```powershell
python scripts/blender/texture_gallery_assets.py                    # 全量重建 5 件（约 41.5 s）：1024² 贴图 + 顶点遮罩 + COLOR_0 导出
python .tmp/glb-color-check.py public/models/gallery/*.glb          # 核对每图元 COLOR_0 与 baseColor 贴图
node scripts/visual/check-luna-exhibits.mjs                         # 月面实景 5 件展品 5/5
node scripts/visual/capture.mjs luna gallery; npm run visual:baseline; npm run visual:diff
```

## 展示馆「特写巡检」模式 · 3/4 近景相机（阶段 AG · 2026-12-19）

> 触发：阶段 AF 交付后用户「继续」。补齐「让 1024² 贴图与顶点烘焙 AO / 磨损真正看得见」的前端交互：展示馆新增 **◎ 特写巡检**（顶栏按钮 / `F`；`ESC` 退出；深链 `?view=gallery&closeup=1`）——相机从全景机位平滑飞近当前选中展品（3/4 前侧近景），可拖拽绕展品轨道旋转、滚轮拉近 / 拉远；特写态收起右侧目录与底部大说明卡（历史上遮挡正前方展品下部），改用底部一条窄铭牌 + 四角取景框，让模型本体完整入画。

| 展品 | 实测模型高 h / 中心 y | 特写距离 | 投影中心（1600×900） | 取景主导方向 |
| --- | --- | --- | --- | --- |
| docking-collar | 0.92 m / 1.08 | 2.34 m | (800, 450) | 水平（扁平宽环，宽 3.1 m；夹取下限 2.25 m） |
| engine-nozzle | 0.78 m / 1.01 | 2.26 m | (793, 449) | 水平（宽钟形喷口，宽 3.3 m） |
| he3-cryo-tank | 3.50 m / 2.37 | 5.53 m | (798, 450) | 竖直（立式储罐） |
| habitat-module | 2.25 m / 1.74 | 3.55 m | (795, 449) | 竖直（横卧居住舱） |
| nav-beacon | 3.60 m / 2.42 | 5.69 m | (797, 450) | 竖直（立式信标塔） |

取景公式：`d = max( h / (2·FILL·tan(vFov/2)), w / (2·FILL·tan(hFov/2)) )`，`FILL = 0.68`、`vFov = 50°`、`hFov = 2·atan(tan(vFov/2)·aspect)`，距离夹取 `[2.25, 7.0]`；`h` 与中心 y 取自 `gallery-model-<id>` 组的 `Box3`（不含展台 / 标签），`w = max(size.x, size.z)`。

- **`src/three/ModelGallery.tsx`**：
  - 新增 `GalleryFocusRig`（`active=closeup`、`assetId`）：四阶段 `wide → enter → inspect → exit`。常量 `INSPECT_AZ=0.48`（右偏 27.5°）`INSPECT_EL=0.24`（俯 13.8°）`INSPECT_FILL=0.68`、`INSPECT_MIN/MAX_DIST=1.75/8`、进入 1.05 s / 切换 0.8 s / 退出 0.9 s（真实时间 + easeInOutCubic）。
  - `inspect` 阶段由球坐标阻尼（`lambda 10 / 10 / 8`）驱动相机；**目标点 = 展台组 `getWorldPosition` 实时世界坐标**——环形展台把新选中展品转到正前方时镜头跟着展品走；拖拽 `tAz -= dx·0.0055`、`tEl = clamp(tEl + dy·0.0042, −0.08, 1.12)`，滚轮 `tDist *= exp(dy·0.0016)`。
  - 进入 / 切换的量测延迟到下一帧 `useFrame`（等 `GalleryModel` 归一化的 layout effect 跑完再量 `Box3`）；特写中切换展品（1–5 / ← →）会重新量测并飞入；退出回到 `GALLERY_CAM_HOME=[0,4.9,15.2]` / `GALLERY_LOOK_HOME=[0,2.1,0]`，清 OrbitControls 残留阻尼后交还 `enabled`。
  - 特写期间**不修改 OrbitControls 的 `target`**（始终是全景点 [0,2.1,0]，避免与 React 下发 props 冲突），近景轨道完全由 rig 驱动相机；进入 / 过渡期间 `controls.enabled=false`（`SceneCanvas` 的 `orbitEnabled={!closeup}` + 命令式双重保险）。
  - `Exhibit`：模型包裹组命名 `gallery-model-<id>`；新增 `hideTag`——特写时隐藏选中展品的悬浮 NameTag sprite（近景下 sprite 放大顶出画面；其余展品标签保留作空间参照）。
- **`src/three/SceneCanvas.tsx`**：`SceneCanvasProps` 新增 `orbitEnabled?: boolean`（默认 true）与 `orbitDefault?: boolean`（默认 false）；非 mapStyle 的 `OrbitControls` 传 `makeDefault={orbitDefault}`、`enabled={orbitEnabled && !cinematicCamera && orbitControlsEnabled}`（仅展示馆传 `orbitDefault`）。
- **`src/three/gallery-assets.ts`**：导出 `GALLERY_CAM_HOME` / `GALLERY_LOOK_HOME`，`App.tsx` 与 `GalleryFocusRig` 共用单一来源。
- **`src/App.tsx`**：新增 `galleryCloseup` 状态；深链 `?closeup=1`；离开 gallery 视图时复位（`prevViewRef` 守卫，避免首帧 view 默认值冲掉深链）；gallery 分支 `SceneCanvas` 传 `cameraPosition={GALLERY_CAM_HOME} target={GALLERY_LOOK_HOME} orbitEnabled={!galleryCloseup} orbitDefault`，`ModelGallery` 传 `closeup`，`GalleryUI` 传 `closeup/onCloseup`。
- **`src/ui/GalleryUI.tsx`**：顶栏新增「◎ 特写巡检」`data-testid="gallery-closeup-toggle"`，特写态改为「✕ 退出特写 · ESC」`gallery-closeup-exit`；快捷键 `F` 切换 / `ESC` 退出 / 1–5 与 ← → 切换展品仍有效；特写态隐藏右侧目录与底部大信息卡，改为底部窄铭牌 `gallery-closeup-pill`（展品名 / EN / tris / verts / 材质 / 贴图 / GLB KB / 1024² PBR + 顶点烘焙 AO / 磨损 / 操作提示 / 上一个 / 下一个）+ 四角取景框与顶部 `INSPECTION VIEW · 3/4 CLOSE-UP` 徽标 `gallery-closeup-frame`；进入特写自动停掉自动巡展；只读探针 `window.__galleryCloseup`。
- **无头验收（`.tmp/gallery-closeup-ag.mjs`，12/12 PASS，0 error；`screenshots/ag-closeup/report.json`）**：全景按钮存在 → 点击飞入 docking-collar（2.34 m / 投影 800,450）→ 按 2–5 依次重对准 engine-nozzle（2.26 m / 793,449）、he3-cryo-tank（5.53 m / 798,450）、habitat-module（3.55 m / 795,449）、nav-beacon（5.69 m / 797,450）→ 拖拽 `Δ=3.48 m`（[1.12,1.55,7.44] → [−2.09,0.84,6.29]）仍居中 → 滚轮 2.25 → 1.76 m → ESC 退出回 `[0,4.9,15.2]`、目录 / 顶栏恢复 → 全景 OrbitControls 拖拽 `Δ=13.38` → 深链 `?view=gallery&asset=he3-cryo-tank&closeup=1` 直接落位特写（5.52 m / 800,450）。注：无头 SwiftShader 帧率极低，展台环缓动按帧（delta 上限 0.05 s）推进，脚本轮询「展品组转到正前方 ±0.14 m」再截图，而非固定秒数等待（真机 60 fps 约 1 s 内到位）。
- **截图（`screenshots/ag-closeup/`，1600×900 JPEG q86，`report.json` 同目录）**：`00-wide-with-button.jpg`（178.5 KB）、`01-docking-collar.jpg`（156.3 KB）、`02-engine-nozzle.jpg`（166.4 KB）、`03-he3-cryo-tank.jpg`（154.1 KB）、`04-habitat-module.jpg`（153.9 KB）、`05-nav-beacon.jpg`（157.5 KB）、`06-engine-drag-orbit.jpg`（135.7 KB）、`07-engine-zoom-in.jpg`（151.9 KB）、`08-back-wide.jpg`（174.8 KB）。
- **视觉基线**：`node scripts/visual/capture.mjs gallery`（ok / errors=0 / warnings=0 / 27.3 s；顶栏多出「◎ 特写巡检」按钮）→ `npm run visual:baseline` 重写 16 张 → `npm run visual:diff` **16/16 通过**（dHash 全 0，L/C/S 0.0%）。
- **回归**：`npm run check:gallery-player` **12/12 PASS**；`node scripts/visual/check-luna-exhibits.mjs` **5/5 PASS**（GLB / 月面实景未改动）。
- **门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` 25 文件 254 通过。
- **范围**：改动 `src/three/ModelGallery.tsx`、`src/three/SceneCanvas.tsx`、`src/three/gallery-assets.ts`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-closeup-ag.mjs                                   # 12 项特写巡检无头验收 + 9 张截图（约 4–5 分钟：SwiftShader 慢帧）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 展示馆「灯光预设 + 特写巡检增强」（阶段 AH · 2026-12-19）

> 触发：阶段 AG 交付后用户「继续」。补齐 AG「剩余差距」里展示馆交互两项（无触屏双指手势、无灯光切换），并让 1024² PBR / 顶点烘焙 AO 能在不同色温下对比：新增 **4 套灯光预设**（影棚 / 暖金 / 冷峻 / 月面），特写巡检支持 **触屏双指捏合缩放 + 双指扭转旋转**、**双击复位** 与 **「⟳ 自动环绕」** 镜头。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 预设 | 主光 intensity / color | 轮廓光 | 环境底光 | IBL | 观感 |
| --- | --- | --- | --- | --- | --- |
| 影棚 studio（默认） | 2.30 / #fff2dd | 1.15 #35e0ff | 0.28 #9fc6e8 | 0.62 | 阶段 AG 之前的原三点布光（数值为回归锚点） |
| 暖金 golden | 3.20 / #ffcf8a | 1.90 #ff8a3c | 0.20 #d9a066 | 0.46 | 落日工业摄影，地面 / 展台泛琥珀，钛铜高光更立体 |
| 冷峻 noir | 1.60 / #cfe8ff | 2.60 #35e0ff | 0.12 #6d8fb5 | 0.30 | 压暗环境与暖补光，青蓝轮廓与高反差（质检暗房） |
| 月面 lunar | 3.80 / #fffdf5 | 0.40 #88a6cc | 0.20 #c3ccd6 | 0.22 | 硬顶白日光 + 冷灰月壤反光，接近 LunaGalleryExhibits 实景 |

灯位（主光 `[7.5,13,9]` 右上前带阴影、轮廓 `[-8,4.5,-6]` 左后、顶光 `[0,8.5,0]`、暖补光 `[-6,3.2,7]`、右后 `[7,3,-6]`）固定不变，只改强度 / 颜色 / `scene.environmentIntensity`；`GalleryLightRig` 在 `useFrame` 里按真实帧间隔 `k = 1 − exp(−6·min(delta, 0.6))` 阻尼，60 fps 约 0.5 s 平滑过渡、低帧率 1–2 帧落位，首帧直接取精确值（`?light=` 深链不闪）。

- **`src/three/gallery-lights.ts`（新增）**：`GalleryLightId = 'studio' | 'golden' | 'noir' | 'lunar'`、`GALLERY_LIGHTS` 预设字典、`GALLERY_LIGHT_ORDER`、`GALLERY_LIGHT_DEFAULT = 'studio'`、`isGalleryLightId()`、`nextGalleryLight()`；纯数据 + 纯函数（不 import three / React）。
- **`src/three/ModelGallery.tsx`**：
  - 新增 `GalleryLightRig({ preset })`：6 盏灯加 `name="gal-ambient / gal-key / gal-rim / gal-top / gal-warm / gal-back"` 与 ref，`StudioEnvironment` 移入 rig 内；旧硬编码灯位 / 阴影参数原样保留。
  - `ModelGallery` 新增 `lightPreset?: GalleryLightId`、`autoOrbit?: boolean` props；`<GalleryFocusRig active={closeup} assetId={assetId} autoOrbit={autoOrbit} />`。
  - `GalleryFocusRig` 指针处理改为多指针 `Map`：单指 / 鼠标左键拖拽旋转（原逻辑）；双指 → `pairMetrics()` 取双指间距与连线夹角，`tDist *= prevDist / curDist` 捏合缩放、`tAz −= dAng` 双指扭转旋转；`dom.style.touchAction = 'none'` 防页面手势；`dblclick` 复位到 `INSPECT_AZ / EL` + `baseDist`（`resetOrbit` 记录默认取景距离）；`autoOrbit` 时 `inspect` 阶段 `tAz += dtCam · 0.34 rad/s`；`inspect` 阻尼帧间隔由 `min(delta, 0.05)` 放宽到 `dtCam = min(delta, 0.25)`，低帧率下紧跟目标角 / 距离。
- **`src/App.tsx`**：新增 `galleryLight`（`?light=golden` 深链，未知值忽略回退 studio）与 `galleryAutoOrbit` 状态；离开 gallery 视图与退出特写（`closeup=false`）时复位 `galleryAutoOrbit`；传入 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：左侧新增「灯光 · LIGHT」面板 `data-testid="gallery-light-panel"`，4 枚芯片 `gallery-light-<id>`（`data-active` / `aria-pressed`；**选中态用 `holo-btn-gold` 而非 `active` class**，不干扰放映厅脚本的 `.holo-btn.active` 目录识别）；宽景 `top-[104px]`、特写 `top-[148px]`（避开四角取景框角标）；`L` 键循环预设；特写底部铭牌新增「⟳ 自动环绕」按钮 `data-testid="gallery-auto-orbit"`（开启后变「⏸ 停止环绕」）；提示文案更新为「拖动旋转 · 滚轮 / 双指缩放 · 双指扭动旋转 · 双击复位 · L 灯光 …」；探针 `window.__galleryLight` / `window.__galleryAutoOrbit`（连同 `__galleryCloseup`）。
- **单测**：新增 `src/ui/__tests__/galleryLights.test.ts`（6 条）—— 默认 studio / 顺序与字典一致、强度为正且颜色为 6 位 hex、studio 数值与阶段 AG 硬编码一致（回归锚点）、四套互不相同、`isGalleryLightId`、`nextGalleryLight` 循环。
- **无头验收（`.tmp/gallery-light-ah.mjs`，16/16 PASS，0 error；`screenshots/ah-lights/report.json`）**：全景灯光面板 4 芯片 + 默认 studio + 6 灯数值精确匹配 → 点击「暖金」主光 3.199 #ffcf8a / 轮廓 1.899 / IBL 0.460 → `L` 依次 noir（1.601 #cfe8ff）→ lunar（3.8 #fffdf5）→ studio（2.301 #fff2dd）→ 特写 docking-collar（2.36 m / 投影 800,450，面板 top = 148）→ 自动环绕 2.6 s 方位角 0.480 → 0.727 rad（+0.247）、距离 2.36 不变、仍居中 → 关闭后 1.5 s 方位角变化 0 → 合成触屏双指 PointerEvent：捏合外扩 240 → 320 px 使距离 2.36 → 1.859 m、双指扭转方位角 −0.202 rad、仍居中 → 双击复位 dist 2.361 → 2.351 / az 0.480 → 0.485 / el 0.24 → 0.24 → ESC 退出回 `[0,4.9,15.2]`、面板回 top = 104、`.holo-btn.active` 唯一且为目录项 → 4 个 `?asset=habitat-module&closeup=1&light=<id>` 深链逐一到位（3.546 m / 投影 800,450；主光 / 轮廓 / IBL 与预设一致）。注：首轮 15/16，唯一 FAIL 是灯光面板 `transition-[top] duration-300` 在无头低帧率下测到过渡起始值 148（布局首次强制回流才启动过渡）——去掉该过渡类后复跑 16/16。
- **截图（`screenshots/ah-lights/`，1600×900 JPEG q86，`report.json` 同目录）**：`00-wide-light-panel.jpg`、`10-auto-orbit-golden.jpg`（对接环暖金自动环绕中，铭牌「⏸ 停止环绕」）、`11-touch-pinch-twist.jpg`（双指拉近 + 扭转后）、`20-light-studio.jpg`、`21-light-golden.jpg`、`22-light-noir.jpg`、`23-light-lunar.jpg`（月面居住舱 4 预设对比）。
- **回归 / 门禁**：`npm run check:gallery-player` **12/12 PASS**；`node scripts/visual/check-luna-exhibits.mjs` **5/5 PASS**；`node scripts/visual/capture.mjs gallery` ok / errors=0 / warnings=0（26.8 s）→ `npm run visual:baseline` 重写 16 张 → `npm run visual:diff` **16/16 通过**；`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **26 文件 260 通过**。
- **范围**：新增 `src/three/gallery-lights.ts`、`src/ui/__tests__/galleryLights.test.ts`；改动 `src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-light-ah.mjs                                     # 16 项无头验收 + 7 张截图（约 3–4 分钟：SwiftShader 慢帧）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 展示馆「布光方位环 + 自动旋光」（阶段 AI · 2026-12-19）

> 触发：阶段 AH 交付后用户「继续」。补齐 AH「剩余差距」里的「灯光预设只改亮度 / 颜色 / IBL，无反光板 / 聚光位置移动」：新增 **布光方位环**——主光 / 轮廓光 / 暖补光 / 右后轮廓 4 盏灯整体绕场地 Y 轴旋转（`−` / 值复位 / `＋` 每步 15°，`[` `]` 快捷键，深链 `?lightAz=120`），并可开启 **「↻ 自动旋光」** 让灯组持续缓慢绕场旋转（0.35 rad/s），让金属高光扫过展品；`top` 顶部点光在轴上、`ambient` 环境底光全局，均不随方位环转动，`key` 的 2048² 阴影随灯组一起旋转。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 方位环 | 作用灯 | 不改的灯 | 旋转约定 |
| --- | --- | --- | --- |
| `<group ref={rigRef}>` 绕 Y 轴 `rotation.y` | `gal-key` 主光（含阴影）`gal-rim` 轮廓 `gal-warm` 暖补光 `gal-back` 右后轮廓 | `gal-ambient` 环境底光、`gal-top` 顶部中心点光（`[0,8.5,0]` 在轴上）、IBL | `0°` = 阶段 AH 原灯位；正值 = 绕 Y 正向旋转；归一到 `(-180, 180]`；步长 15° |

- **`src/three/gallery-lights.ts`**：新增 `GALLERY_LIGHT_AZ_STEP = 15`、`normalizeLightAz()`（归一到 `(-180, 180]`，非有限数回退 0）、`stepLightAz(cur, ±1)`、`formatLightAz()`（`0°` / `+45°` / `-30°`）。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `azimuth`（度）/ `sweep` props 与 `rigRef` `<group>`（`key / rim / warm / back` 四灯移入 group，`ambient / top` 留在外面），`useFrame` 内以 `dtAz = min(delta, 0.6)` 阻尼 `azCur → azTarget`（lambda 8，低帧率 1–2 帧落位）；`sweep` 开启时 `azTarget += min(delta, 0.35) · 0.35 rad/s`（从当前角度起转），关闭后目标回到 `degToRad(azimuth)` 平滑回位；`ModelGallery` 新增 `lightAz?` / `lightSweep?` props。
- **`src/App.tsx`**：新增 `galleryLightAz`（`?lightAz=` 深链，`Number()` 有限性校验后 `normalizeLightAz`）/ `galleryLightSweep` 状态；离开 gallery 视图时复位 `galleryLightSweep`（`galleryLightAz` 保留）；传入 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：左侧灯光面板改为两行（预设芯片行 + 「◐ 布光方位」`gallery-light-az-dec` / `gallery-light-az-value`（点击复位 0°）/ `gallery-light-az-inc` / `gallery-light-sweep`（开启后「⏸ 停止旋光」，选中态仍用 `holo-btn-gold` 不用 `active` class））；键盘 `[` / `]` ±15°；探针 `window.__galleryLightAz` / `window.__galleryLightSweep`；顶栏 / 铭牌提示补 `[ ] LIGHT DIR` / `[ ] 方位`。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 3 条（共 9 条）—— `normalizeLightAz` 边界回绕（195→−165、−195→165、−180→180、540→180、NaN/∞→0）、`stepLightAz` ±15° 与跨 ±180° 回绕、`formatLightAz` 符号。
- **无头验收（`.tmp/gallery-light-ai.mjs`，13/13 PASS，0 error；`screenshots/ai-lightdir/report.json`）**：全景两行面板（高 64px）+ 默认 0° + 五灯世界坐标 = 阶段 AH 原值 → 「＋」×3 → 45°：key 世界坐标 `[11.667,13,1.061]`（解析值一致，±0.2 m）→ 点值复位 0°：key 回 `[7.5,13,9]` → `]` / `[` → +15° / 0° → 自动旋光 2.6 s：key 方位角 +0.486 rad、rim +0.489 rad，按钮「⏸ 停止旋光」→ 关闭 2.4 s 后回到 0°（偏差 −0.002 rad）→ 深链 `engine-nozzle / golden / lightAz=120`（key `[4.044,13,−10.995]`，2.25 m / 投影 800,450）、`he3-cryo-tank / noir / lightAz=-60`（key `[−4.044,13,10.995]`，5.519 m / 800,450）、`habitat-module / lunar / lightAz=180`（key `[−7.5,13,−9]`，3.546 m / 800,450）→ 特写中开启自动旋光 2.2 s 再转 +0.366 rad 仍居中 → ESC 退出后方位 180° 保持、灯组坐标不变、相机回 `[0,4.9,15.2]`。注：首轮 12/13，唯一 FAIL 是「点值复位」后 1.5 s key 仍距原位 0.169 m（方位阻尼上限 0.25 s，无头低帧率下只推进 1 帧）——把阻尼帧间隔上限放宽到 0.6 s（旋光步进单独 0.35 s）后复跑 13/13。
- **截图（`screenshots/ai-lightdir/`，1600×900 JPEG q86，`report.json` 同目录）**：`00-wide-light-azimuth.jpg`（两行灯光面板）、`10-closeup-golden-az120.jpg`（主引擎喷口 · 暖金 · 120° 侧逆光）、`11-closeup-noir-az-60.jpg`（氦-3 储罐 · 冷峻 · −60°）、`12-closeup-lunar-az180.jpg`（月面居住舱 · 月面 · 180° 逆光，地面投影清晰）、`13-closeup-sweep.jpg`（特写中自动旋光，按钮「⏸ 停止旋光」）。
- **回归 / 门禁**：`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0（27.3 s）→ `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AH 无头脚本 `.tmp/gallery-light-ah.mjs` 复跑 **16/16 PASS**；`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **26 文件 263 通过**。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-light-ai.mjs                                     # 13 项无头验收 + 5 张截图（约 2.5–3 分钟：SwiftShader 慢帧）
node .tmp/gallery-light-ah.mjs                                     # 阶段 AH 回归（16 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 展示馆「拍照模式 · 2.35:1 遮幅 + PNG 导出」（阶段 AJ · 2026-12-19）

> 触发：阶段 AI 交付后用户「继续」。补齐展示馆「只能在线看 / 截屏必带 HUD」的缺口：新增 **拍照模式**——一键隐藏全部 HUD 与展品悬浮名称标签，只留 2.35:1 变形宽银幕上下黑边 + 右下角水印，点「⬇ 导出 PNG · 2.35:1」把展示馆 WebGL 画布当前帧按 2.35:1 居中裁剪导出为**不含任何界面元素**的 PNG（1600×900 画布 → 1600×681）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 能力 | 入口 | 行为 |
| --- | --- | --- |
| 拍照模式 | 顶栏「◎ 拍照模式」（宽景 / 特写都有）、`P` 键、深链 `?photo=1`（可与 `asset / closeup / light / lightAz` 叠加） | 隐藏顶栏 / 灯光面板 / 目录 / 铭牌 / 取景框 / 3D 展品 `NameTag`；显示上下遮幅 + 水印 + 底部导出条；拖拽 / 滚轮 / 双指缩放仍可继续构图，进入时自动停巡展 / 关放映厅 |
| 退出 | `ESC` / `P` / 底部「✕ 退出拍照 · ESC」 | 拍照态 `ESC` 只退出拍照（不退出特写）；恢复进入前的特写 / 灯光 / 方位状态；离开 gallery 视图自动复位 |
| 导出 PNG | 「⬇ 导出 PNG · 2.35:1」 | `photoCropRect(canvas.width, canvas.height, 2.35)` 居中裁剪 → 离屏 canvas `drawImage` → `toBlob('image/png')` → 下载 `earthgame-gallery-<展品id>-<灯光预设>-az<角度>.png`（正角 `p` / 负角 `m`）；探针 `window.__galleryPhotoLast = { name, w, h, bytes }` |

- **`src/ui/galleryPhoto.ts`**（新增，纯函数不依赖 DOM / three）：`GALLERY_PHOTO_ASPECT = 2.35`、`photoCropRect(width, height, aspect)`（更宽画布高度占满左右裁，更窄画布宽度占满上下裁，像素取整且至少 1×1）、`photoFileName(assetId, lightId, lightAz)`。
- **`src/three/SceneCanvas.tsx`**：`preserveDrawingBuffer = captureMode || view === 'gallery'`——仅展示馆视图恒开画布缓冲保留（其余场景仍只在 `?capture` 出图会话开启），保证 `canvas.toBlob()` 随时读到当前帧。
- **`src/three/ModelGallery.tsx`**：新增 `photo?: boolean` prop，拍照模式下所有展品 `NameTag`（CanvasTexture sprite，会进 WebGL 帧）一并隐藏，导出图为纯场景。
- **`src/App.tsx`**：新增 `galleryPhoto` 状态（`?photo=1` 深链）；离开 gallery 视图复位；`photo` 透传 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：顶栏新增「◎ 拍照模式」（`gallery-photo-toggle`）；拍照态只渲染遮幅（`gallery-photo-bar-top/bottom`，`calc((100vh - 100vw / 2.35) / 2)`，1600×900 实测 109.56 px）+ 水印（`gallery-photo-watermark`）+ 底部导出条（`gallery-photo-export` / `gallery-photo-exit`）；`exportPhoto()` 读 `document.querySelector('canvas')` → 离屏裁剪 → `toBlob` → `a[download]`；键盘 `P` 进入、拍照态只响应 `ESC / P` 退出（禁用展品 / 灯光快捷键避免破坏构图）；探针 `window.__galleryPhoto` / `__galleryPhotoLast`；提示文案补 `P PHOTO` / `P 拍照`。
- **单测**：`src/ui/__tests__/galleryPhoto.test.ts` 7 条——比例常量；1600×900 → `{x:0,y:110,w:1600,h:681}` 且比例误差 < 0.005；900×1600 → `{x:0,y:609,w:900,h:383}`；3200×800 → `{x:660,y:0,w:1880,h:800}`；2350×1000 不裁剪；1×1 / 0×−4 / aspect 0 兜底；文件名正 / 负 / 0 / 四舍五入。
- **无头验收（`.tmp/gallery-photo-aj.mjs`，11/11 PASS，0 error；`screenshots/aj-photo/report.json`）**：宽景按钮 / 默认 `__galleryPhoto=false` → 点击：HUD 全隐藏（灯光面板 / 目录 active=0 / 顶栏 / 铭牌）、遮幅高 109.56 px（top=0 / bottom=900）、水印 `MOVE MOUNTAIN · BLENDER ATELIER` + `DOCKING COLLAR · D-A · STUDIO · AZ 0°` → `ESC` 恢复 HUD、`P` 进入 / 再按 `P` 退出 → `F` 进特写（2.357 m / 投影 800,450）后点拍照：`photo=true` 且 `closeup=true`、铭牌 / 取景框 / 顶栏全隐藏、仍居中 → `ESC` 只退拍照（`closeup=true`、铭牌恢复）→ 深链 `engine-nozzle / golden / lightAz=120 / closeup / photo`（2.25 m / 800,450，水印 `MAIN ENGINE NOZZLE · MK-III · GOLDEN · AZ +120°`）→ 拍照态拖拽 3.164 m 仍居中 → 点「⬇ 导出 PNG · 2.35:1」真实下载 `earthgame-gallery-engine-nozzle-golden-azp120.png`：PNG 魔数正确、IHDR **1600×681**、**910,765 B**（> 80 KB），与 `__galleryPhotoLast` 一致。注：首轮导出图（加隐藏 3D 名称标签前）左上残留「月面居住舱」悬浮标签 → `ModelGallery` 加 `photo` prop 隐藏 `NameTag` 后复跑 11/11。
- **截图（`screenshots/aj-photo/`，1600×900 JPEG q86；导出 PNG 同目录）**：`00-photo-wide-studio.jpg`（宽景影棚 · 2.35:1 遮幅 + 水印 + 导出条）、`01-photo-closeup-collar.jpg`（特写对接环 · 影棚 · 0°）、`02-photo-closeup-golden-az120.jpg`（特写主引擎喷口 · 暖金 · 120°）、`03-photo-closeup-dragged.jpg`（拍照态拖拽后）、`export-engine-nozzle-golden.png`（1600×681 导出成片：无 HUD / 无遮幅 / 无水印 / 无悬浮标签）。
- **回归 / 门禁**：`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0（27.0 s）→ `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AI 无头脚本 `.tmp/gallery-light-ai.mjs` 复跑 **13/13 PASS**；`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 270 通过**。
- **范围**：新增 `src/ui/galleryPhoto.ts`、`src/ui/__tests__/galleryPhoto.test.ts`；改动 `src/three/SceneCanvas.tsx`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-photo-aj.mjs                                     # 11 项无头验收 + 4 张截图 + 导出 PNG（约 2.5–3 分钟：SwiftShader 慢帧）
node .tmp/gallery-light-ai.mjs                                     # 阶段 AI 回归（13 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 展示馆「拍照模式 2.0 · 多画幅 + 三分构图线 + 水印开关 / 烧录」（阶段 AK · 2026-12-19）

> 触发：阶段 AJ 交付后用户「继续」。补齐 AJ「剩余差距」里的拍照三项（无水印开关 / 无三分构图辅助线 / 仅 2.35:1 单画幅）：拍照模式升级为 **多画幅 + 构图辅助 + 水印可烧录**——3 种画幅 `2.35:1`（默认）/ `16:9` / `1:1`（芯片或键盘 `1/2/3`，深链 `?photoAspect=square`），预览遮幅四边按画幅实时计算且与导出裁剪**同一裁剪矩形**（`photoBars` ↔ `photoCropRect`，看到的就是导出的）；三分构图线（`G` 开关，仅预览不入图）；水印开关（`W` 开关，开启时预览显示并**烧录进导出图**右下角，关闭导出纯画面）；导出文件名按画幅加后缀（`16:9 → -wide`、`1:1 → -square`，2.35:1 保持原名）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 画幅 | 比例 | 1600×900 视口遮幅（CSS px） | 导出尺寸 | 文件名后缀 | 快捷键 |
| --- | --- | --- | --- | --- | --- |
| cinema（默认） | 2.35:1 | 上 110 / 下 109 / 左右 0 | 1600×681 | 无 | `1` |
| wide | 16:9 | 四边全 0（全幅） | 1600×900 | `-wide` | `2` |
| square | 1:1 | 左右各 350 / 上下 0 | 900×900 | `-square` | `3` |

- **`src/ui/galleryPhoto.ts`**：新增 `GalleryPhotoAspect`、`GALLERY_PHOTO_ASPECTS`（cinema 2.35 / wide 16/9 / square 1）、`GALLERY_PHOTO_ASPECT_ORDER`、`GALLERY_PHOTO_ASPECT_LABELS`、`GALLERY_PHOTO_ASPECT_DEFAULT = 'cinema'`、`isGalleryPhotoAspect()`、`photoAspectRatio()`、`photoBars(w, h, aspect)`（由 `photoCropRect` 反推四边遮幅 + crop 矩形）、`photoWatermarkLayout(w, h)`（按输出宽度等比缩放水印字号 / 边距：1600 宽 → 主行 14 px / 副行 10 px / padX 45）；`photoFileName(..., aspect = 'cinema')` 增加 `-wide` / `-square` 后缀。
- **`src/App.tsx`**：新增 `galleryPhotoAspect` 状态（`?photoAspect=wide|square` 深链，`isGalleryPhotoAspect` 校验）；离开 gallery 视图复位为 `cinema`；传入 `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：拍照层改四边遮幅（`gallery-photo-bar-top/bottom/left/right`，视口 resize 监听 + `photoBars` 实时计算）+ 三分构图线（`gallery-photo-grid` 容器定位到 crop 矩形，`v1/v2/h1/h2` 四条 1/3 线，`photoGrid` 默认 true）+ 水印（`photoWatermark` 默认 true，定位 `right: bars.right + 28 / bottom: max(bars.bottom + 14, 70)`——16:9 / 1:1 下黑边为 0 时抬高到控制条上方，避免遮挡预览）；底部控制条新增 3 枚画幅芯片（`gallery-photo-aspect-cinema|wide|square`，选中态 `holo-btn-gold` 不用 active class）、`gallery-photo-grid-toggle`（⊞ 三分线）、`gallery-photo-watermark-toggle`（◈ 水印 开/关）、导出按钮文案随画幅变化、快捷键提示；拍照态键盘：`ESC/P` 退出、`G` 三分线、`W` 水印、`1/2/3` 画幅；`exportPhoto()` 按当前画幅裁剪，水印开时 `photoWatermarkLayout` 排版并用 2D canvas 把 `MOVE MOUNTAIN · BLENDER ATELIER` + `展品英文名 · 灯光英文名 · AZ 角度` 烧录进右下角（带阴影），`__galleryPhotoLast` 增 `aspect / watermark`；探针 `__galleryPhotoAspect / __galleryPhotoGrid / __galleryPhotoWatermark`。
- **单测**：`src/ui/__tests__/galleryPhoto.test.ts` 追加 9 条（共 16 条）——画幅表 / 标签 / 默认；`isGalleryPhotoAspect`；`photoAspectRatio` 与未知值回退；`photoBars` 1600×900 cinema（110/109/0/0，crop 1600×681）；wide 全幅 + square 左右 350（crop 900×900）；竖屏 900×1600 裁 16:9（上下各 547，crop 900×506）；文件名后缀（cinema 无 / wide / square）；`photoWatermarkLayout` 1600×681 / 1600×900 / 900×900 精确值；极小尺寸兜底。
- **无头验收（`.tmp/gallery-photo-ak.mjs`，11/11 PASS，0 error；`screenshots/ak-photo2/report.json`）**：进入拍照默认 cinema + 两开关开 + 3 芯片（cinema `holo-btn-gold`）→ 遮幅 110/109/0/0、三分线容器 `{0,110,1600,681}` 4 条线、水印文案 → `G` 关三分线（容器消失 / 探针 false）→ 恢复 → `W` 关水印（水印消失 / 按钮「关」）→ 恢复 → 点 1:1：左右黑边各 350 / 上下 0、三分线 `{350,0,900,900}`、水印 right=1222、导出文案「1:1」→ 键盘 `2` → 16:9 四边遮幅全 0、三分线 `{0,0,1600,900}`、水印 right=1572 → 键盘 `1` 回 cinema；`ESC` 退出后 `P` 再进入画幅 / 开关保持 → 深链 `?asset=engine-nozzle&closeup=1&light=golden&lightAz=120&photo=1&photoAspect=square`（左右 350 / 特写居中 2.25 m / 投影 800,450）→ 导出水印版 `earthgame-gallery-engine-nozzle-golden-azp120-square.png`：IHDR 900×900、837,696 B，`__galleryPhotoLast.aspect=square / watermark=true` 与文件一致 → 关水印再导出：同名、900×900、**823,764 B**（差 13,932 B，水印烧录生效）、`watermark=false`。Pillow 独立校验：两份导出在图内（400..900, 790..900）区域有 3,214 个像素差 > 24；水印文字条带（580..890, 820..880）最大通道差 **195**（烧录水印确实进入 PNG；其余零星差异来自场景星点微动）。首轮预览发现 16:9 / 1:1 下黑边为 0 时水印被导出控制条遮挡 → 预览水印底距改为 `max(bars.bottom + 14, 70)` 后复跑 11/11。
- **截图（`screenshots/ak-photo2/`，1600×900 JPEG q86；导出 PNG 同目录）**：`00-photo-cinema-grid.jpg`（2.35:1 遮幅 + 三分线 + 水印 + 新控制条）、`01-photo-square-grid.jpg`（1:1 左右 350 px 黑边）、`02-photo-wide-aspect.jpg`（16:9 全幅无遮幅）、`03-photo-closeup-square-golden.jpg`（方图特写主引擎喷口 · 暖金 · 120°）、`export-square-watermark.png`（900×900 带烧录水印成片）、`export-square-clean.png`（900×900 关水印纯画面）。
- **回归 / 门禁**：`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0（26.7 s）→ `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AJ 无头脚本 `.tmp/gallery-photo-aj.mjs` 复跑 **11/11 PASS**；阶段 AI 无头脚本 `.tmp/gallery-light-ai.mjs` 复跑 **13/13 PASS**；`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 279 通过**。
- **范围**：改动 `src/ui/galleryPhoto.ts`、`src/ui/__tests__/galleryPhoto.test.ts`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-photo-ak.mjs                                     # 11 项无头验收 + 4 张截图 + 2 份导出 PNG（约 2.5–3 分钟：SwiftShader 慢帧）
node .tmp/gallery-photo-aj.mjs                                     # 阶段 AJ 回归（11 项）
node .tmp/gallery-light-ai.mjs                                     # 阶段 AI 回归（13 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 展示馆「主光仰角 · 单灯独立高度控制」（阶段 AL · 2026-12-19）

> 触发：阶段 AK 交付后用户「继续」。开始补齐「布光只能整组转动」的差距——第一项**单灯独立控制：主光仰角**。只移动主光 `gal-key`：沿基准水平方向 (7.5, 9)、以 17.5 m 半径的球面抬升 / 压低（15°–80°，步长 5°，默认 48° ≈ 阶段 AH / AI 原灯位 [7.5, 13, 9]，误差 0.0075 m）；与方位环正交叠加：世界坐标 = R_y(azimuth) · `keyLightLocalPosition(elev)`。灯光面板新增第三行「☀ 主光仰角 −/值/＋」（点数值复位 48°），键盘 `,` / `.`，深链 `?keyElev=70`；拍照水印第二行追加 `ELEV xx°`（预览与导出烧录同源文案）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 仰角 | gal-key 本地坐标（方位 0°） | 光照效果 | 备注 |
| --- | --- | --- | --- |
| 15°（下限） | [10.821, 4.529, 12.986] | 低侧掠射、长影 | 钳制下限 |
| 48°（默认） | [7.496, 13.005, 8.996] | 阶段 AH / AI 原灯位 | 与原 [7.5, 13, 9] 误差 0.0075 m |
| 68° | [4.197, 16.226, 5.036] | 抬高、阴影变短 | 示例 |
| 80°（上限） | [1.945, 17.234, 2.335] | 近顶光、俯视硬阴影 | 钳制上限 |

- **`src/three/gallery-lights.ts`**：新增 `GALLERY_KEY_ELEV_DEFAULT = 48` / `MIN = 15` / `MAX = 80` / `STEP = 5` / `KEY_LIGHT_RADIUS = 17.5`、`normalizeKeyElev()`（钳制 + 1 位小数，非有限数回退 48）、`stepKeyElev()`、`formatKeyElev()`、`keyLightLocalPosition(elev)`（球面解析灯位，基准方向 (7.5, 9) / √137.25）。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `keyElev` prop（默认 48）；`useFrame` 里 `keyElevCur` 用 `THREE.MathUtils.damp(…, 8, min(delta, 0.6))` 阻尼到目标仰角并写 `key.current.position`（首帧 snap 直接落位，含 `?keyElev=` 深链；与 `rigRef.rotation.y` 方位环正交）。`ModelGallery` props 新增 `keyElev`。
- **`src/App.tsx`**：新增 `galleryKeyElev` 状态（`?keyElev=` 深链，`Number.isFinite` 校验后 `normalizeKeyElev` 钳制）；透传 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：灯光面板第三行「☀ 主光仰角」`gallery-key-elev-dec / value / inc`（数值按钮点击复位 48°，右侧标「15°–80° · 单灯」）；键盘 `,` / `.` −/＋ 5°（拍照态不响应）；探针 `window.__galleryKeyElev`；拍照水印预览与 `exportPhoto` 烧录第二行追加 `· ELEV ${formatKeyElev(keyElev)}`；顶栏 / 铭牌 / 宽景提示补 `, . ELEV` 与 `, . 仰角`（宽景英文提示同步精简为 `CLICK / 1–5 · DRAG TO ORBIT · SCROLL ZOOM · …` 保持单行）。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 6 条（共 15 条）——常量；`normalizeKeyElev` 钳制 / 小数 / 非有限回退；`stepKeyElev` 步进与 15° / 80° 边界；`formatKeyElev`；`keyLightLocalPosition` 48 / 15 / 80 解析值与越界先钳制；17.5 m 半径不变量 + 水平方向共线 + 仰角单调。全套 `npm run test` 27 文件 **285 通过**。
- **无头验收（`.tmp/gallery-key-elev-al.mjs`，10/10 PASS，0 error；`screenshots/al-key-elev/report.json`）**：宽景默认第三行控件齐全、`__galleryKeyElev=48`、显示 `48°`、`gal-key` 世界 [7.496, 13.005, 8.996]（与原灯位距 0.0075 m）→ 点「＋」×4 → 68° / 显示 `68°` / 世界 [4.197, 16.226, 5.036]（解析误差 0.0004，y 抬高 3.2 m）→ 键盘 `.` → 73°、`,` ×6 → 43° / 世界 [8.194, 11.935, 9.832]（误差 0.0005）→ 点数值复位 48°（距原灯位 0.0075 m）→ 钳制：＋×10 → 80° / 世界 [1.945, 17.234, 2.335]，−×20 → 15° / 世界 [10.821, 4.529, 12.986] → 深链 `?asset=engine-nozzle&closeup=1&light=golden&lightAz=90&keyElev=70`：探针 70 / 显示 `70°`，`gal-key` = R_y(90°)·keyPos(70) = [4.598, 16.445, -3.832]（误差 0.0005），特写 2.25 m / 投影 800,450 → `P` 进入拍照水印含 `MAIN ENGINE NOZZLE · MK-III · GOLDEN · AZ +90° · ELEV 70°`，`ESC` 只退拍照（closeup 保持、仰角 70 保持）→ 深链容错 `?keyElev=5` → 钳 15°、`?keyElev=abc` → 回退 48°。
- **截图（`screenshots/al-key-elev/`，1600×900 JPEG q86）**：`00-wide-elev48.jpg`（宽景默认 · 第三行面板 · 单行提示）、`01-wide-elev68.jpg`（抬高 68°）、`02-wide-elev80.jpg`（上限 80° 近顶光）、`03-wide-elev15.jpg`（下限 15° 低侧光）、`04-closeup-golden-az90-elev70.jpg`（特写主引擎喷口 · 暖金 · 方位 +90° · 仰角 70°）、`05-photo-watermark-elev70.jpg`（拍照 2.35:1 预览 · 水印带 `ELEV 70°`）。
- **回归 / 门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 285 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0（28.2 s）→ `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AH `.tmp/gallery-light-ah.mjs` **16/16 PASS**、阶段 AI `.tmp/gallery-light-ai.mjs` **13/13 PASS**、阶段 AJ `.tmp/gallery-photo-aj.mjs` **11/11 PASS**、阶段 AK `.tmp/gallery-photo-ak.mjs` **11/11 PASS**（AK 导出水印版 839,497 B / 纯画面 820,191 B）。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-key-elev-al.mjs                                 # 10 项无头验收 + 6 张截图（约 2–2.5 分钟：SwiftShader 慢帧）
node .tmp/gallery-light-ah.mjs                                     # 阶段 AH 回归（16 项）
node .tmp/gallery-light-ai.mjs                                     # 阶段 AI 回归（13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs     # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 展示馆「曝光补偿 · 相机参数第一项」（阶段 AM · 2026-12-19）

> 触发：阶段 AL 交付后用户「继续」。补齐「画面 / 拍照只能靠灯光强弱，不能直接调曝光」的缺口：**曝光补偿（EV）**——直接调渲染器 `gl.toneMappingExposure = 0.78 × 2^EV`（0.78 与 StudioEnvironment 展示间基准曝光对齐），范围 −2…+2 EV、步长 0.5 EV、默认 0.0 EV（= 阶段 AH–AL 默认画面不变）；灯光面板第四行「◉ 曝光补偿 −/值/＋」（点数值复位 0.0 EV），键盘 `-` / `=`（拍照态也能实时调），深链 `?ev=1`；拍照水印第二行追加 `EV +1.0`（预览与导出烧录同源）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| EV | 亮度倍率 2^EV | toneMappingExposure | 观感 | 快捷键 |
| --- | --- | --- | --- | --- |
| −2.0（下限） | ×0.25 | 0.195 | 极暗氛围 | `-` ×4 |
| −1.0 | ×0.5 | 0.39 | 低调压暗 | |
| 0.0（默认） | ×1 | 0.78 | 阶段 AH–AL 原画面 | 点数值复位 |
| +1.0 | ×2 | 1.56 | 高调提亮 | |
| +1.5 | ×2.83 | 2.206 | 亮拍 | |
| +2.0（上限） | ×4 | 3.12 | 极亮高调 | `=` ×4 |

- **`src/three/gallery-lights.ts`**：新增 `GALLERY_EXPOSURE_DEFAULT = 0` / `MIN = −2` / `MAX = 2` / `STEP = 0.5` / `GALLERY_BASE_EXPOSURE = 0.78`、`normalizeExposure()`（钳制 + 2 位小数，非有限数回退 0）、`stepExposure()`、`formatExposure()`（`0.0` / `+0.5` / `-1.0`，极小负数归一为 `0.0`）、`exposureFactor(ev) = 2^ev`、`galleryToneMappingExposure(ev) = 0.78 × 2^ev`。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `exposure` prop（默认 0）；`useThree((s) => s.gl)` 取渲染器，`evCur` 用 `THREE.MathUtils.damp(…, 8, min(delta, 0.6))` 阻尼，逐帧写 `gl.toneMappingExposure = galleryToneMappingExposure(evCur.current)`（首帧 snap 直接落位，含 `?ev=` 深链）；离开 gallery 时由 StudioEnvironment 卸载清理恢复原曝光。`ModelGallery` props 新增 `exposure`。
- **`src/App.tsx`**：新增 `galleryExposure` 状态（`?ev=` 深链，`Number.isFinite` 校验 + `normalizeExposure` 钳制）；透传 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：灯光面板第四行「◉ 曝光补偿」`gallery-exposure-dec / value / inc`（数值按钮点击复位 0.0 EV，右侧标「−2…+2 EV」）；键盘 `-` / `=` ±0.5 EV（宽景 / 特写 / 拍照态均生效，拍照态其余构图快捷键不受影响）；探针 `window.__galleryExposure`；水印预览与 `exportPhoto` 烧录追加 `· EV ${formatExposure(exposure)}`；特写顶栏提示改为 `SCROLL ZOOM · DBL-CLICK RESET · [ ] DIR · , . ELEV · - = EV · …`，窄铭牌 / 拍照控制条提示补 `- = 曝光`（宽景英文顶栏保持单行不变）。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 6 条（共 21 条）——曝光常量；`normalizeExposure` 钳制 / 小数 / 非有限回退；`stepExposure` 步进与 −2 / +2 边界；`formatExposure`；`exposureFactor = 2^EV`；`galleryToneMappingExposure` 0 / ±1 / ±2 / ±0.5 精确值与倍率关系。全套 `npm run test` 27 文件 **291 通过**。
- **无头验收（`.tmp/gallery-exposure-am.mjs`，11/11 PASS，0 error；`screenshots/am-exposure/report.json`）**：宽景默认第四行控件齐全、`__galleryExposure=0`、显示 `0.0 EV`、`__r3gl.toneMappingExposure = 0.78` → 点「＋」×3 → `+1.5 EV` / gl **2.2062**（= 0.78×2^1.5）→ 键盘 `-` ×5 → `-1.0 EV` / gl **0.39** → 点数值复位 → `0.0 EV` / gl **0.78** → 钳制：`=` ×10 → `+2.0 EV` / gl **3.12**，`-` ×15 → `-2.0 EV` / gl **0.195** → 深链 `?asset=engine-nozzle&closeup=1&light=golden&lightAz=90&keyElev=70&ev=1`：探针 1 / 显示 `+1.0 EV` / gl **1.56**，`gal-key` 仍为 AL 解析值 [4.598, 16.445, -3.832]（方位 + 仰角 + 曝光三者叠加成立），特写 2.25 m / 投影 800,450 → `P` 拍照：水印含 `MAIN ENGINE NOZZLE · MK-III · GOLDEN · AZ +90° · ELEV 70° · EV +1.0`，导出 `earthgame-gallery-engine-nozzle-golden-azp90.png`：IHDR **1600×681**、**974,525 B**（Pillow 平均亮度 **99.18**）、`__galleryPhotoLast` 与文件一致 → 拍照态键盘 `-` → `+0.5 EV`（水印 `EV +0.5`、gl **1.1031**），`=` → 回 `+1.0 EV`（gl 1.56）→ `ESC` 只退拍照（closeup / ev=1 / keyElev=70 保持）→ 深链容错 `?ev=99` → 钳 `+2.0 EV`（gl 3.12），`?ev=abc` → 回退 `0.0 EV`（gl 0.78）。Pillow 平均亮度：`00-wide-ev0` **23.78** / `+1.5 EV` **42.10** / `-1.0 EV` **16.55** / `-2.0 EV` **11.90**（曝光实时作用于画布，单调变化）。
- **截图（`screenshots/am-exposure/`，1600×900 JPEG q86；导出 PNG 同目录）**：`00-wide-ev0.jpg`（默认 0.0 EV）、`01-wide-ev-p1.5.jpg`（+1.5 EV 提亮）、`02-wide-ev-m1.jpg`（−1.0 EV 压暗）、`03-wide-ev-m2.jpg`（−2.0 EV 极暗）、`04-closeup-golden-az90-elev70-ev1.jpg`（特写 · 暖金 · 方位 +90° · 仰角 70° · +1.0 EV）、`05-photo-closeup-ev1.jpg`（拍照 2.35:1 · 水印带 `EV +1.0`）、`export-closeup-ev1.png`（1600×681 导出成片）。
- **回归 / 门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 291 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0（27.0 s）→ `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10 全部 PASS。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-exposure-am.mjs                                 # 11 项无头验收 + 6 张截图 + 导出 PNG（约 2.5–3 分钟：SwiftShader 慢帧）
node .tmp/gallery-key-elev-al.mjs                                 # 阶段 AL 回归（10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs    # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs    # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 展示馆「主光方位 · 单灯独立方位偏移」（阶段 AN · 2026-12-19）

> 触发：阶段 AM 交付后用户「继续」。延续 AL「只动主光单灯」的思路：**主光独立方位（Key Azimuth）**——在原有布光方位环（整组 4 盏灯绕 Y 轴旋转）之外，再给主光 `gal-key` 叠加一个相对方位环的独立偏移 `keyAz`（±180°、步长 15°、默认 0°）：把 `keyLightLocalPosition(elev)` 绕 Y 轴旋转 `keyAz`，世界坐标 = R_y(azimuth + keyAz) · keyPos(elev)；其余 3 盏造型灯（轮廓 / 暖补 / 后轮廓）仍随方位环整组转动、不受 `keyAz` 影响。灯光面板在「主光仰角」与「曝光补偿」之间新增第五行「☀ 主光方位 −/值/＋」（点数值复位 0°），键盘 `;` / `'`（±15°），深链 `?keyAz=120`；拍照水印第二行末尾追加 `· KAZ +120°`（预览与导出烧录同源）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| keyAz（默认仰角 48°） | 显示 | 主光局部坐标 `keyLightAzPosition(48, keyAz)` | 说明 |
| --- | --- | --- | --- |
| 0°（默认） | `0°` | [7.496, 13.005, 8.996] | 与阶段 AL 灯位一致（半径 17.5 m） |
| +15° | `+15°` | [9.569, 13.005, 6.749] | `'` 键一步 |
| +45° | `+45°` | [11.662, 13.005, 1.060] | ＋ 键 ×3 |
| +90° | `+90°` | [8.996, 13.005, -7.496] | 主光转到侧后 |
| +180° | `+180°` | [-7.496, 13.005, -8.996] | 主光正对背面 |
| −90° | `-90°` | [-8.996, 13.005, 7.496] | |
| +195° → 归一 −165° | `-165°` | [-9.569, 13.005, -6.749] | 回绕后与 +195° 等价 |
| 叠加示例：az 30° + keyAz 120° + elev 60° | `+120°` | R_y(150°)·keyPos(60) = [-1.490, 15.155, -8.622] | 世界坐标 = R_y(az+keyAz)·keyPos(elev)；同参数下轮廓灯 = R_y(30°)·[-8,4.5,-6] = [-9.928, 4.5, -1.196]（只动主光） |
| 叠加边界：`?keyAz=200` | `-160°` | [-10.121, 13.005, -5.889] | 深链先 `Number.isFinite` 再 `normalizeLightAz` |

- **`src/three/gallery-lights.ts`**：新增 `GALLERY_KEY_AZ_DEFAULT = 0`、`GALLERY_KEY_AZ_STEP = 15`、`stepKeyAz()`（复用 `normalizeLightAz` 归一到 (−180, 180]）、`keyLightAzPosition(elevDeg, azOffsetDeg)`（把 `keyLightLocalPosition(elev)` 绕 Y 旋转 `keyAz`，沿用阶段 AI 灯组的旋转约定 `x' = x cosθ + z sinθ, z' = −x sinθ + z cosθ`，因此世界坐标 = R_y(azimuth + keyAz) · keyPos(elev)）。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `keyAz` prop（默认 0）；`keyAzCur` 用 `damp(…, 8, min(delta, 0.6))` 阻尼、首帧 snap 直接落位（含 `?keyAz=` 深链）；每帧写 `key.current.position.set(...keyLightAzPosition(keyElevCur.current, keyAzCur.current))`；仅移动 `gal-key`，其余 3 盏仍在 rig group 内随方位环旋转；`ModelGallery` props 新增 `keyAz`。
- **`src/App.tsx`**：新增 `galleryKeyAz` 状态（`?keyAz=` 深链，`Number.isFinite` 校验后 `normalizeLightAz` 归一）；离开 gallery 不复位（与 lightAz / keyElev / exposure 同口径）；透传 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：灯光面板在「☀ 主光仰角」行之后、「◉ 曝光补偿」行之前插入「☀ 主光方位」行（`gallery-key-az-dec / value / inc`，数值按钮点击复位 0°，右侧标「±180° · 独立」）；键盘 `;` / `'` ±15°（宽景 / 特写生效，拍照态保持既有 `-`/`=` 等构图快捷键不变）；探针 `window.__galleryKeyAz`；水印预览与 `exportPhoto` 烧录在 EV 之后追加 ` · KAZ ${formatLightAz(keyAz)}`（既有 `展品 · 灯光 · AZ · ELEV · EV` 顺序不变，兼容 AH–AM 回归）；特写顶栏英文提示补 `· ; ' KAZ`，窄铭牌补 `; ' 主光方位`，宽景顶栏保持单行不变。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 5 条（共 26 条）——`GALLERY_KEY_AZ_DEFAULT / STEP` 与 `stepKeyAz` 步进回绕（195 → −165、−195 → 165）；`keyAz = 0` 与 `keyLightLocalPosition` 完全一致；±90 / 180 / 45 / 15 / elev 60 + 150 解析值；旋转半径恒为 17.5 m、y 不变；越界归一（195 → −165、360 → 0、NaN → 0）。全套 `npm run test` 27 文件 **296 通过**。
- **无头验收（`.tmp/gallery-key-az-an.mjs`，10/10 PASS，0 error；`screenshots/an-key-az/report.json`）**：宽景默认第五行控件齐全、`__galleryKeyAz=0`、显示 `0°`、`gal-key ≈ [7.496, 13.005, 8.996]`、`gal-rim = [-8, 4.5, -6]`（1600×900 面板 top 104 / 高 136 / 宽 327）→ 点「＋」×3 → `+45°`、`gal-key = [11.662, 13.005, 1.060]`（误差 0.0003）、`gal-rim` 不变 → 键盘 `'` ×2 → `+75°`、`;` ×4 → `+15°`、`gal-key = [9.569, 13.005, 6.749]` → 点数值复位 → `0°`、`gal-key` 回 [7.496, 13.005, 8.996] → 回绕：＋×13 → 195° 归一 `-165°`（`gal-key = [-9.569, 13.005, -6.749]`），再 −×2 → −195° 归一 `+165°` → 深链 `?asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&keyAz=120&keyElev=60&ev=-0.5`：显示 `+120°` / `60°` / `-0.5 EV`，`gal-key = R_y(150°)·keyPos(60) = [-1.490, 15.155, -8.622]`，`gal-rim = R_y(30°)·[-8,4.5,-6] = [-9.928, 4.5, -1.196]`，特写距离 5.519 m、展品投影 [800, 450] 居中 → `P` 拍照：水印含 `HE-3 CRYO STORAGE TANK · NOIR · AZ +30° · ELEV 60° · EV -0.5 · KAZ +120°`，导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、696,079 B（Pillow 平均亮度 24.56），`__galleryPhotoLast` 与文件一致 → 拍照态 `ESC` 只退拍照（closeup=true / photo=false，keyAz=120 / keyElev=60 / ev=-0.5 保持）→ 深链归一 / 容错：`?keyAz=200` → `-160°`（`gal-key = [-10.121, 13.005, -5.889]`），`?keyAz=abc` → 回退 `0°`（`gal-key ≈ [7.496, 13.005, 8.996]`）。
- **截图（`screenshots/an-key-az/`，1600×900 JPEG q86；导出 PNG 同目录，平均亮度 Pillow）**：`00-wide-kaz0.jpg`（默认 0°，23.87）、`01-wide-kaz45.jpg`（+45°，24.45）、`02-closeup-noir-az30-kaz120-elev60-ev-m0.5.jpg`（特写 · 冷峻 · 方位环 +30° · 主光独立 +120° · 仰角 60° · EV −0.5，23.70）、`03-photo-kaz120.jpg`（拍照 2.35:1 · 水印带 `KAZ +120°`，19.47）、`export-he3-cryo-tank-kaz120.png`（1600×681 导出成片，24.56）。
- **回归 / 门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 296 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0（27.5 s）→ `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11 全部 PASS。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-key-az-an.mjs                                   # 10 项无头验收 + 4 张截图 + 导出 PNG（约 2.5–3 分钟：SwiftShader 慢帧）
node .tmp/gallery-exposure-am.mjs                                 # 阶段 AM 回归（11 项）
node .tmp/gallery-key-elev-al.mjs                                 # 阶段 AL 回归（10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs    # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs    # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 展示馆「镜头视场角 · FOV（相机参数第二项）」（阶段 AO · 2026-12-19）

> 触发：阶段 AN 交付后用户「继续」。延续 AM「相机参数」序列（第一项曝光补偿 → 第二项镜头视场）：**镜头视场角（垂直 FOV）**——直接调透视相机 `camera.fov`（默认 50° 与 SceneCanvas 的 `camera={{ fov: 50 }}` 对齐），范围 24°–72°、步长 2°：数值越大越广角（画面更宽、透视夸张），越小越长焦（视角收窄、空间压缩感）；面板辅助文案实时显示**全画幅 35 mm 等效焦距** `f = 12 / tan(FOV / 2)`（24 mm 片门高，50° ≈ 26 mm、24° ≈ 56 mm、72° ≈ 17 mm）。灯光面板第六行「◎ 镜头视场 −/值/＋ + 焦距辅助」（点数值复位 50°），键盘 `Z` 长焦 −2° / `X` 广角 +2°（宽景 / 特写 / 拍照态均生效），深链 `?fov=30`；拍照水印第二行末尾追加 `· FOV 30°`（预览与导出烧录同源）。特写巡检取景距离改为按**目标 FOV** 反推（深链 `closeup=1&fov=30` 首帧不失准），并把特写最远距离上限 8 → 14 m（长焦 24° 下 68% 占画面需后退 ≈12.1 m）；离开展示馆时把相机 FOV 还原 50°。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| FOV（默认 50°） | 全画幅等效焦距 | 观感 | 快捷键 |
| --- | --- | --- | --- |
| 24°（下限） | ≈56 mm | 长焦：视角收窄、空间压缩感 | `Z` ×13（从 50° 起） |
| 30° | ≈45 mm | 中长焦特写 | `?fov=30` 深链 |
| 36° | ≈37 mm | 偏窄人像焦段 | `Z` ×7 |
| 40° | ≈33 mm | 标准偏窄 | |
| 48° | ≈27 mm | 略收 | `Z` ×1 |
| 50°（默认） | ≈26 mm | SceneCanvas 默认相机；阶段 AH–AN 原画面 | 点数值复位 |
| 52° | ≈25 mm | 略放 | `X` ×1 |
| 60° | ≈21 mm | 广角 | |
| 72°（上限） | ≈17 mm | 超广角：透视夸张、展品阵列全景 | `X` ×11（从 50° 起） |

- **`src/three/gallery-lights.ts`**：新增 `GALLERY_FOV_DEFAULT = 50` / `MIN = 24` / `MAX = 72` / `STEP = 2`、`normalizeFov()`（钳制 + 1 位小数，非有限数回退 50）、`stepFov()`（±2° 步进，在 24° / 72° 处钳制）、`formatFov()`（`50°` / `50.4°`）、`fovToFocal35()`（`12 / tan(FOV / 2)`，保留 1 位小数）、`formatFocal35()`（`≈26mm`，由未取整焦距四舍五入到整数毫米，避免 56.46→56.5→57 的二次进位；该细节在单测首跑时发现并修正）。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `fov` prop；`useThree((s) => s.camera)` 取透视相机，`fovCur` 用 `damp(…, 8, min(delta, 0.6))` 阻尼、首帧 snap 直接落位（含 `?fov=` 深链），逐帧在 `|camera.fov − fovCur| > 1e-3` 时写 `camera.fov` + `updateProjectionMatrix()`；组件卸载 cleanup 把 `camera.fov` 还原 50°（避免 NASA 展示间等不自设 FOV 的视图继承展示馆镜头）。`GalleryFocusRig` 新增 `fov` prop，`fitDistance()` 改用目标 `fov`（而非相机当前 `camera.fov`）——深链 `closeup=1&fov=30` 首帧量取即按 30° 反推；`INSPECT_MAX_DIST` 8 → 14 m。`ModelGallery` props 新增 `fov` 并透传两处。
- **`src/App.tsx`**：新增 `galleryFov` 状态（`?fov=` 深链，`Number.isFinite` 校验后 `normalizeFov` 钳制到 24–72）；离馆不复位（与 lightAz / keyElev / exposure / keyAz 同口径）；透传 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：灯光面板在「◉ 曝光补偿」之后新增第六行「◎ 镜头视场」`gallery-fov-dec / value / inc`（数值按钮点击复位 50°）+ 焦距辅助 `gallery-fov-focal`（`≈26mm`，悬停提示换算公式）；键盘 `Z` 长焦 −2° / `X` 广角 +2°（宽景 / 特写分支与**拍照态分支**均响应，拍照态在 `-`/`=` 曝光之后处理）；探针 `window.__galleryFov`；水印预览与 `exportPhoto` 烧录在 KAZ 之后追加 ` · FOV ${formatFov(fov)}`（既有 `展品 · 灯光 · AZ · ELEV · EV · KAZ` 顺序不变，兼容 AN 回归）；特写顶栏英文提示补 `· Z X FOV`，窄铭牌补 `Z X 视场`，拍照控制条提示补 `Z X 视场`；宽景顶栏保持单行不变。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 6 条（共 32 条）——FOV 常量与默认值在范围内且落在步进网格；`normalizeFov` 钳制 / 1 位小数 / 非有限回退；`stepFov` 步进、边界钳制、13 步 Z 到 24° 与 11 步 X 到 72°、NaN 起点；`formatFov`；`fovToFocal35` 解析值（50→25.7、24→56.5、30→44.8、26→52.0、60→20.8、48→27.0、72→16.5）与单调递减、越界先钳制；`formatFocal35`（≈26 / 56 / 45 / 21 / 17 mm，NaN → ≈26mm）。全套 `npm run test` 27 文件 **302 通过**。
- **无头验收（`.tmp/gallery-fov-ao.mjs`，11/11 PASS，0 error；`screenshots/ao-fov/report.json`）**：宽景默认第六行控件齐全（1600×900 面板 top 104 / 高 160 / 宽 327，较 AN 的 136 高 +24）、`__galleryFov=50`、显示 `50°`、焦距 `≈26mm`、`__r3camera.fov = 50`、相机位 [0, 4.9, 15.2] → 点「−」×5 → `40°` / `≈33mm`，相机 fov 阻尼到 **40.000**，相机位置仍 [0, 4.9, 15.2]（只改投影不改机位）→ 键盘 `Z` ×2 → `36°` / `≈37mm`，`X` ×8 → `52°` / `≈25mm`，相机 fov **52.000** → 点数值复位 → `50°` / `≈26mm` / fov 50.000 → 钳制：`Z` ×20 → `24°` / `≈56mm` / fov **24.000**，`X` ×30 → `72°` / `≈17mm` / fov **72.000** → 深链 `?asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&keyAz=120&keyElev=60&ev=-0.5&fov=30`：探针 30 / 显示 `30°` / `≈45mm` / 相机 fov **30.000**，特写取景距离 **9.605 m**（= 5.519 × tan 25° / tan 15°，与按目标 FOV 反推完全一致；若仍按 50° 会是 5.519），展品投影 **[800, 450]** 居中 → `P` 拍照：水印含 `HE-3 CRYO STORAGE TANK · NOIR · AZ +30° · ELEV 60° · EV -0.5 · KAZ +120° · FOV 30°`，导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**698,080 B**（Pillow 平均亮度 22.52），`__galleryPhotoLast` 与文件一致 → 拍照态 `Z` → `28°`（水印 `FOV 28°`、相机 fov 28.000），`X` → 回 `30°`（水印 `FOV 30°`），`ESC` 只退拍照（closeup=true / photo=false / fov=30 保持）→ 深链归一 / 容错：`?fov=100` → 钳 `72°`（`≈17mm`，fov 72.000），`?fov=abc` → 回退 `50°`（`≈26mm`，fov 50.000）→ 离馆清理：`?view=gallery&fov=24`（fov 24.000）点「✦ NASA 资产」切走（view=nasa）后 `__r3camera.fov = 50.000`、`__galleryFov` 探针 `undefined`。
- **截图（`screenshots/ao-fov/`，1600×900 JPEG q86；导出 PNG 同目录，平均亮度 Pillow）**：`00-wide-fov50.jpg`（默认 50° / ≈26mm，24.13）、`01-wide-fov24-tele.jpg`（长焦 24° / ≈56mm，37.33）、`02-wide-fov72-wide.jpg`（广角 72° / ≈17mm，23.32）、`03-closeup-noir-fov30.jpg`（特写 · 冷峻 · 方位环 +30° · 主光 +120° · 仰角 60° · EV −0.5 · FOV 30°，22.88）、`04-photo-fov30.jpg`（拍照 2.35:1 · 水印带 `FOV 30°`，19.07）、`export-he3-cryo-tank-fov30.png`（1600×681 导出成片，22.52）。
- **回归 / 门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 302 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0（见本轮门禁记录）→ `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10 全部 PASS。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-fov-ao.mjs                                      # 11 项无头验收 + 5 张截图 + 导出 PNG（约 3.5–4 分钟：SwiftShader 慢帧）
node .tmp/gallery-key-az-an.mjs                                   # 阶段 AN 回归（10 项）
node .tmp/gallery-exposure-am.mjs                                 # 阶段 AM 回归（11 项）
node .tmp/gallery-key-elev-al.mjs                                 # 阶段 AL 回归（10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs    # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs    # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 展示馆「景深虚化 · DoF（相机参数第三项）」（阶段 AP · 2026-12-19）

> 触发：阶段 AO 交付后用户「继续」。延续 AM「相机参数」序列（第一项曝光补偿 → 第二项镜头视场 → 第三项景深）：**景深虚化（Depth of Field）**——在展示馆后期合成器 `PostFX.tsx` 里接入 `@react-three/postprocessing` 的 `DepthOfFieldEffect`（半分辨率 CoC + 散景模糊），强度 0–1、步长 0.1、默认 0（关闭时不挂载 DoF，渲染管线与阶段 AO 完全一致）。**焦平面自动对焦当前选中展品中心**：`GalleryFocusRig` 把选中展品包围盒中心高度 `cy` 写入 `centerRef`（并随切换展品更新），`GalleryDofDriver` 每帧把相机到 `[0, cy, 5.5]` 的世界距离写入运行时桥 `gallery-dof.ts` → `DepthOfFieldEffect.cocMaterial.focusDistance`。灯光面板新增第七行「◐ 景深虚化 −/值/＋ + 档位标签」（点数值复位 0.0），键盘 `C` 更浅 −0.1 / `V` 更强 +0.1（宽景 / 特写 / 拍照态均生效），深链 `?dof=0.6`；拍照水印第二行末尾在 FOV 之后追加 ` · DOF 0.6`（预览与导出烧录同源）。特写 + 长焦（FOV 24°–36°）时背景光斑最明显。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 强度（默认 0.0） | 档位标签 | bokehScale（散景放大） | focusRange（完全虚化距离） | 观感 | 快捷键 |
| --- | --- | --- | --- | --- | --- |
| 0.0（默认） | 关 | 0（不挂载 DoF） | — | 与阶段 AO 画面逐像素一致 | 点数值复位 |
| 0.1 | 弱 | 1.04 | 9.35 m | 仅最远一排展品轻微化开 | `V` ×1 |
| 0.3 | 弱 | 1.92 | 8.05 m | 远景柔化，主体与侧前展品锐利 | |
| 0.5 | 中 | 2.8 | 6.75 m | 背景明显虚化 | `V` ×5 |
| 0.6 | 中 | 3.24 | 6.1 m | 全景宽景推荐：主体锐利、其余 4 件化开 | `?dof=0.6` 深链 |
| 0.7 | 中 | 3.68 | 5.45 m | | |
| 0.8 | 强 | 4.12 | 4.8 m | 侧前展品也明显化开 | `V` ×8 |
| 0.9 | 强 | 4.56 | 4.15 m | 特写推荐 | |
| 1.0（上限） | 强 | 5.0 | 3.5 m | 焦外全部化开，仍保留 3.5 m 清晰区保证主体锐利 | `V` ×10 |

- **`src/three/gallery-lights.ts`**：新增 `GALLERY_DOF_DEFAULT = 0` / `MIN = 0` / `MAX = 1` / `STEP = 0.1`、`normalizeDof()`（钳 [0, 1] + 1 位小数，非有限数回退 0）、`stepDof()`（±0.1 步进）、`formatDof()`（`0.0` … `1.0`）、`dofLabel()`（关 / 弱 0.1–0.3 / 中 0.4–0.7 / 强 0.8–1.0）、`dofBokehScale()`（0 关闭；`0.6 + 4.4 × 强度`，保留 2 位小数：0.1 → 1.04，0.5 → 2.8，1.0 → 5.0）、`dofFocusRange()`（`10 − 6.5 × 强度`：0.1 → 9.35 m，0.5 → 6.75 m，1.0 → 3.5 m）。调参记录：首版取 `0.6 + 5.4 × 强度` / `10 − 8.5 × 强度`（1.0 → 6.0 / 1.5 m），无头实测 dof=1.0 时焦平面主体（对接环及其底座，纵深约 ±1 m）也被糊掉（主体 Laplacian 能量仅保留 0.346）；改为上表映射后主体保留提升到 0.622，远景 / 侧前仍压到 0.10–0.12。
- **`src/three/gallery-dof.ts`**（新文件，运行时桥）：`galleryDofBridge = { dof: 0, focusDistance: 10 }`（每帧可变目标）+ 模块级 enabled 状态与订阅（`getGalleryDofEnabled` / `setGalleryDofEnabled` / `subscribeGalleryDof`，仅状态变化时通知）——把 React state（App → ModelGallery）与后期合成器的挂载与否解耦。
- **`src/three/PostFX.tsx`**：新增 `GalleryDepthOfField()`（`ref` 持 `DepthOfFieldEffect`，`useFrame` 以 λ=6 阻尼把 `bokehScale` / `cocMaterial.focusRange` 收敛到 `dofBokehScale(bridge.dof)` / `dofFocusRange(bridge.dof)`，`cocMaterial.focusDistance` 直接写 `bridge.focusDistance`；首帧 snap 落位；DEV 下写探针 `window.__galleryDofFx = { bokehScale, focusDistance, focusRange }`，卸载清除）→ `<DepthOfField focusDistance={10} focusRange={3} bokehScale={0} resolutionScale={0.5} />`。PostFX 顶层用 `useSyncExternalStore` 订阅 enabled；gallery 分支 composer 在 `<N8AO>` 之后、`<Bloom>` 之前按 `{dofOn && <GalleryDepthOfField />}` 条件挂载。
- **`src/three/ModelGallery.tsx`**：`GalleryFocusRig` 新增 `centerRef` prop（全景 `wide` 态随选中展品切换把焦点中心刷新为 `[0, measure(id).cy, RING_RADIUS]`，特写态沿用展品中心）；新增 `GalleryDofDriver({ dof, centerRef })`：`useEffect` 同步 `setGalleryDofEnabled(dof > 0)`、卸载复位 false，`useFrame` 写 `galleryDofBridge.dof` 与 `focusDistance = camera.position.distanceTo(centerRef.current)`；`ModelGallery` 新增 `dof` prop（默认 `GALLERY_DOF_DEFAULT`）。
- **`src/App.tsx`**：新增 `galleryDof` 状态（`?dof=` 深链，`Number.isFinite` 后 `normalizeDof` 钳制）；离馆不复位（与 lightAz / keyElev / exposure / keyAz / fov 同口径）；透传 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：灯光面板在「◎ 镜头视场」之后新增第七行「◐ 景深虚化」`gallery-dof-dec / value（w-[58px]）/ inc`（数值按钮点击复位 0.0）+ `gallery-dof-label`（关 / 弱 / 中 / 强）；键盘 `C` −0.1 / `V` +0.1（宽景 / 特写分支与**拍照态分支**均响应）；探针 `window.__galleryDof`；水印预览与 `exportPhoto` 烧录在 `· FOV` 之后追加 ` · DOF ${formatDof(dof)}`（既有 `展品 · 灯光 · AZ · ELEV · EV · KAZ · FOV` 顺序不变，兼容 AH–AO 回归正则的子串匹配）；特写顶栏英文提示补 `· C V DOF`，窄铭牌补 `C V 景深`，拍照控制条提示补 `C V 景深`；宽景顶栏保持单行不变。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 8 条（共 40 条）——DoF 常量 / `normalizeDof` 钳制 + 1 位小数 + 非有限回退 / `stepDof` 步进与边界 + NaN 起点 / `formatDof` + `dofLabel` 四档 / `dofBokehScale`（0.1 → 1.04，0.5 → 2.8，1.0 → 5）严格递增 / `dofFocusRange`（0.1 → 9.35，0.5 → 6.75，1.0 → 3.5）严格递减；运行时桥 2 条（默认关闭 + 订阅仅在状态变化时触发、`setGalleryDofEnabled(true/false)` 往返）。全套 `npm run test` 27 文件 **310 通过**。
- **无头验收（`.tmp/gallery-dof-ap.mjs`，14/14 PASS，0 error；`screenshots/ap-dof/report.json`）**：宽景默认第七行控件齐全（1600×900 面板 top 104 / 高 184 / 宽 327，较 AO 的 160 高 +24）、`__galleryDof=0`、显示 `0.0` / 关、`__galleryDofFx` 未挂载 → 点「＋」×6 → `0.6` / 中，`__galleryDofFx = { bokehScale 3.217, focusDistance 10.425, focusRange 6.134 }`，`focusDistance` 与相机到对接环世界中心距离 10.425 m 完全一致 → 键盘 `V` ×2 → `0.8` / 强（4.076 / 4.865），`C` ×4 → `0.4` / 中（2.379 / 7.372）→ 点数值复位 → `0.0` / 关、`__galleryDofFx` 卸载 → `V` ×15 → 钳 `1.0` / 强（`bokehScale 4.998, focusRange 3.503`）→ **虚化量化**（画布像素 Laplacian 能量，dof 0 → 1.0）：远景氦-3 罐 19.849 → 2.314（0.117）、居住舱 29.485 → 2.55（0.086）均值 **0.102**；侧前信标塔 12.789 → 1.85（0.145）、主引擎喷口 14.604 → 1.421（0.097）均值 **0.121**；焦平面主体对接环 25.779 → 16.03，保留 **0.622** → 键盘 `C` ×12 → `0.0` / 关（卸载）→ 深链 `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&keyAz=120&keyElev=60&ev=-0.5&fov=30&dof=0.6`：探针 0.6 / 显示 `0.6` / 中，`__galleryDofFx = { 3.24, 9.605, 6.1 }`（与特写取景距离 9.605 m 一致，展品投影 [800, 450] 居中），`V` ×3 → `0.9` / 强（4.545 / 4.172）→ `P` 拍照：水印含 `HE-3 CRYO STORAGE TANK · NOIR · AZ +30° · ELEV 60° · EV -0.5 · KAZ +120° · FOV 30° · DOF 0.9`；拍照态 `C` ×4 → `0.5`（水印 `· DOF 0.5`，`__galleryDofFx = { 2.808, 9.605, 6.738 }`）；导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**767,384 B**（Pillow 平均亮度 25.35），`__galleryPhotoLast` 与文件一致；`ESC` 只退拍照（closeup=true / photo=false / dof=0.5 / fov=30 保持）→ 深链归一 / 容错：`?dof=5` → 钳 `1.0` / 强（5.0 / 3.5），`?dof=abc` → 回退 `0.0` / 关（未挂载）→ 离馆清理：`?view=gallery&dof=0.6`（bokeh 3.24）点「✦ NASA 资产」切走（view=nasa）后 `__galleryDof` / `__galleryDofFx` 探针均为 `undefined`、`__r3camera.fov = 50`。
- **截图（`screenshots/ap-dof/`，1600×900 JPEG q86；导出 PNG 同目录，平均亮度 Pillow）**：`00-wide-dof0.jpg`（全景默认 · 关，24.72）、`01-wide-dof06.jpg`（全景 · 中 0.6，27.43）、`02-wide-dof10.jpg`（全景 · 强 1.0：主体锐利、其余 4 件化开，28.69）、`03-closeup-noir-fov30-dof06.jpg`（特写 · 冷峻 · FOV 30° · DoF 0.6，25.44）、`04-closeup-noir-fov30-dof09.jpg`（特写 · DoF 0.9，26.62）、`05-photo-dof05.jpg`（拍照 2.35:1 · 水印带 `FOV 30° · DOF 0.5`，21.10）、`export-he3-cryo-tank-dof05.png`（1600×681 导出成片，25.35）。
- **回归 / 门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 310 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11 全部 PASS（AH / AI / AN 与 luna-exhibits 在本轮首跑时出现慢帧计时抖动：点击 30 s 超时 / 自动环绕 2.6 s 只转 0.078 rad / 阻尼未收敛，单独复跑全部通过，非 AP 逻辑回归）。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/gallery-dof.ts`（新）、`src/three/PostFX.tsx`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-dof-ap.mjs                                      # 14 项无头验收 + 6 张截图 + 导出 PNG（约 4–5 分钟：SwiftShader 慢帧 + DoF 额外 pass）
node .tmp/gallery-fov-ao.mjs                                      # 阶段 AO 回归（11 项）
node .tmp/gallery-key-az-an.mjs                                   # 阶段 AN 回归（10 项）
node .tmp/gallery-exposure-am.mjs                                 # 阶段 AM 回归（11 项）
node .tmp/gallery-key-elev-al.mjs                                 # 阶段 AL 回归（10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs    # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs    # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 造型灯单灯独立控制（阶段 AQ · 2026-12-19）

> 触发：阶段 AP 交付后用户「继续」。补齐阶段 AP「剩余差距」中的布光项：除主光（阶段 AL 仰角 / AN 独立方位）外，其余 3 盏造型灯——**轮廓 rim**（`gal-rim`）、**暖补 warm**（`gal-warm`）、**后轮廓 back**（`gal-back`）——不再随方位环整组固定，每盏可独立调节**方位**（±180°，步长 15°）、**强度倍率**（0–200%，步长 10%）、**色温**（预设原色 或 2500–10000K，步长 500K）。面板顶部 3 个造型灯 chip 选择当前灯（默认 rim），下方 3 行控件与键盘 `K` / `N M` / `U I` / `T Y` 都作用于当前选中灯。单灯方位在方位环 group 本地坐标内再绕 Y 偏移（`R_y(azimuth) · R_y(az) · base`，0° 与阶段 AH 原灯位逐位一致，阶段 AI 方位环回归不变）；强度倍率乘在预设强度上（0% 熄灭该灯、200% 翻倍）；色温 0 = 预设原色，> 0 用 Tanner Helland 近似把开尔文换算为 hex 覆盖该灯颜色（不影响其它灯）。深链 `?shaper=warm&shaperAz=-45&shaperPower=120&shaperTemp=6500`；拍照水印第二行在 DOF 之后追加 ` · WARM -45° 120% 6500K`（预设色温时写预设小写 hex）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 造型灯（chip） | 阶段 AH 原灯位（方位环本地坐标） | 类型 | 默认 az / power / temp | 默认色（studio / golden / noir / lunar） | 世界灯位公式 |
| --- | --- | --- | --- | --- | --- |
| 轮廓 `rim`（`gallery-shaper-rim`） | `[-8, 4.5, -6]` | directionalLight | 0° / 100% / 预设 | `#35e0ff` / `#ff8a3c` / `#35e0ff` / `#88a6cc` | `R_y(azimuth + rim.az) · base` |
| 暖补 `warm`（`gallery-shaper-warm`） | `[-6, 3.2, 7]` | pointLight（dist 16） | 0° / 100% / 预设 | `#ffd9a0` / `#ffe2b8` / `#7fb6ff` / `#e6d2b5` | `R_y(azimuth + warm.az) · base` |
| 后轮廓 `back`（`gallery-shaper-back`） | `[7, 3, -6]` | pointLight（dist 16） | 0° / 100% / 预设 | `#2f8fff` / `#b85a1e` / `#1a5cff` / `#3a4656` | `R_y(azimuth + back.az) · base` |

| 参数 | 范围 / 步长 | 默认 | 语义 | 快捷键（作用于当前造型灯） |
| --- | --- | --- | --- | --- |
| 当前造型灯 | 轮廓 → 暖补 → 后轮廓（循环） | 轮廓 | 下方 3 行控件 / 键盘 / 深链 `?shaper=` 都指向它 | `K` 循环 |
| ✧ 造型方位 az | (−180°, 180°]，步长 15°（回绕，−180 归一为 +180） | 0°（跟随方位环） | 与方位环叠加：世界方位 = azimuth + az | `N` −15° / `M` +15° |
| ✧ 造型强度 power | 0–200%，步长 10%（钳制） | 100% | 实际强度 = 预设强度 × power / 100（保留 3 位小数；studio rim 110% → 1.265；golden warm 200% → 32） | `U` −10% / `I` +10% |
| ✧ 造型色温 temp | 预设 或 2500–10000K，步长 500K | 预设（0） | 0 = 预设原色；> 0 用开尔文色覆盖该灯颜色 | `T` −500K（更暖）/ `Y` +500K（更冷）；点数值复位 |

| 色温 | 换算 hex | 观感 | 从「预设」出发的按键路径 |
| --- | --- | --- | --- |
| 2500K（下限） | `#ff9f46` | 烛光暖橙 | 预设 → `T`（3000K）→ `T`（2500K） |
| 3000K | `#ffb16e` | 钨丝暖黄 | 预设 → `T` |
| 3500K | `#ffc18d` | 暖白偏黄 | 3000K → `Y` |
| 4500K | `#ffdabb` | 暖白 | 6500K → `T`×4 |
| 6500K | `#fffefa` | 标准日光白 | 预设 → `Y` |
| 7500K | `#e6ebff` | 冷白 | 6500K → `Y`×2 |
| 10000K（上限） | `#cadaff` | 冷蓝 | 7500K → `Y`×5 |

- **`src/three/gallery-lights.ts`**：新增 `GalleryShaperId = 'rim' | 'warm' | 'back'`、`GALLERY_SHAPER_ORDER`、`GALLERY_SHAPER_META`（名称 轮廓 / 暖补 / 后轮廓，英文 RIM / WARM / BACK，每盏的 `base` 灯位与 `kind`）、`isGalleryShaperId()`、`nextGalleryShaper()`；`GalleryShaperTweak { az, power, temp }`、`GalleryShaperTweaks = Record<GalleryShaperId, GalleryShaperTweak>`、`defaultGalleryShaperTweak()`（0 / 100 / 0）、`defaultGalleryShapers()`（每次返回新对象）。常量 `GALLERY_SHAPER_AZ_DEFAULT = 0`（STEP 15）、`GALLERY_SHAPER_POWER_DEFAULT = 100`（MIN 0 / MAX 200 / STEP 10）、`GALLERY_SHAPER_TEMP_DEFAULT = 0`（MIN 2500 / MAX 10000 / STEP 500 / FIRST_UP 6500 / FIRST_DOWN 3000）。函数：`stepShaperAz`（复用 `normalizeLightAz`，±15° 回绕）、`normalizeShaperPower` / `stepShaperPower` / `formatShaperPower`（`100%`）、`normalizeShaperTemp`（≤ 0 或非有限 → 0；否则钳 [2500, 10000] 按 500 取整） / `stepShaperTemp`（预设起步 `+` → 6500K、`−` → 3000K；其余 ±500K 钳制） / `formatShaperTemp`（`预设` / `6500K` / `10000K`）、`kelvinToRgb` / `kelvinToHex`（Tanner Helland 近似，小写 6 位 hex，NaN 回退 6500K，钳 1000–40000K）、`shaperEffectiveColor`（temp > 0 → 色温 hex，否则预设色）、`shaperEffectiveIntensity`（预设强度 × power / 100，3 位小数）、`rotateLightAzPosition`（`R_y(deg)`，与 three `rotation.y` 同号）、`shaperLightPosition(shaper, az)`、`isDefaultShaperTweak()`、`patchGalleryShaper(tweaks, shaper, patch)`（不可变、入参归一化、其余两灯引用不变）、`formatShaperSummary`（`RIM 0° 100% #35e0ff` / `WARM -45° 120% 6500K`）。
- **`src/three/ModelGallery.tsx`**：模块级 `DEFAULT_GALLERY_SHAPERS`；`GalleryLightRig` 新增 `shapers` prop 与 `shaperAzCur` ref，rim / warm / back 的 target 色改用 `shaperEffectiveColor`，`useFrame` 用 `shaperEffectiveIntensity` 与 `shaperLightPosition(id, shaperAzCur[id])` 写 position（λ=8 阻尼、首帧 snap；0° 与原灯位逐位一致）；`ModelGallery` 新增 `shapers` prop 并透传。
- **`src/App.tsx`**：新增 `galleryShapers`（`defaultGalleryShapers()`）与 `galleryShaper`（默认 `'rim'`）状态；深链在既有 `useEffect` 末尾解析 `?shaper=`（非法回退 rim）/`?shaperAz=`/`?shaperPower=`/`?shaperTemp=`，任一存在则 `patchGalleryShaper` 写入当前灯；离馆不复位（与 keyAz / keyElev / exposure / fov 同口径）；透传 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：灯光面板在景深行之后新增 4 行：「✧ 造型灯」3 个 chip（`gallery-shaper-rim/warm/back`，选中 `holo-btn-gold` + `data-active` + `aria-pressed`）、「✧ 造型方位」`gallery-shaper-az-dec / value / inc`（显示 `formatLightAz`，点数值复位 0°）、「✧ 造型强度」`gallery-shaper-power-dec / value / inc`（点数值复位 100%）、「✧ 造型色温」`gallery-shaper-temp-dec / value / inc`（点数值复位「预设」）；键盘 `K` 切灯、`N M` 方位、`U I` 强度、`T Y` 色温（宽景 / 特写 / 拍照态均生效）；探针 `window.__galleryShaper` / `window.__galleryShapers`（卸载清除）；水印预览与 `exportPhoto` 烧录在 `· DOF …` 之后追加 ` · ${formatShaperSummary(...)}`（既有顺序不变，兼容 AH–AP 回归子串）；提示语更新：特写顶栏补 `· C V DOF · K SHAPE N M / U I / T Y`，窄铭牌补 `C V 景深 · K 造型 · N M 造型方位 · U I 强度 · T Y 色温`，拍照控制条补 `K 造型 · N M / U I / T Y`；宽景顶栏保持单行不变。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 11 条（40 → **51 通过**）——元数据 / 灯位 / 循环；默认参数与 `isDefaultShaperTweak`；`stepShaperAz` 回绕；power 归一 / 步进 / 格式化；temp 归一 / 步进 / 格式化（预设 → `Y` 6500K、预设 → `T` 3000K、2500 再 − 仍 2500）；`kelvinToRgb/Hex` 11 个锚点 + 单调性 + 越界钳制；`shaperEffectiveColor` 4 预设 × 3 灯（预设色 / 6500K 覆盖）；`shaperEffectiveIntensity`（110% → 1.265，golden warm 200% → 32）；`rotateLightAzPosition` / `shaperLightPosition`（90° / 180° / −90° 解析值：rim 90° → `[-6, 4.5, 8]`、back −90° → `[6, 3, 7]`）；`patchGalleryShaper` 不可变 + 其余两灯引用不变；`formatShaperSummary` 5 例（含 `0°` 不带加号）。全套 `npm run test` 27 文件 **321 通过**。
- **无头验收（`.tmp/gallery-shaper-aq.mjs`，15/15 PASS，0 error；`screenshots/aq-shaper/report.json`）**：全景默认：面板 1600×900 `{top 104, h 288, w 329}`（AP 时 184 高 / 327 宽，+104 / +2），4 行控件齐全、chip 默认 rim；4 盏灯回归：rim `[-8,4.5,-6]`/1.15/`#35e0ff`、warm `[-6,3.2,7]`/8/`#ffd9a0`、back `[7,3,-6]`/9/`#2f8fff`、key `[7.496,13.005,8.996]`/2.3/`#fff2dd` → chip / 键盘 `K` 切换（rim→warm→back→rim）→ rim 方位 `+`×2 → `+30°`，`gal-rim = R_y(30°)·[-8,4.5,-6] = [-9.928,4.5,-1.196]`，其余灯不动 → rim 强度 `+`×2 → 120%，`gal-rim` ≈ 1.38（1.15×1.2）；back 强度 `+`×5 → 150%，`gal-back` ≈ 13.5（9×1.5），warm 仍 8 → warm 色温：`+` → 6500K `#fffefa`、`+`×2 → 7500K `#e6ebff`、`−`×3 → 4500K `#ffdabb`、点数值复位 → 预设 `#ffd9a0` → 键盘 rim：`N`×3 → −15°（`[-6.174,4.5,-7.866]`），`U`×2 → 100%（≈1.156），`I` → 110%（≈1.262），`T` → 3000K `#ffb16e`，`T`×2 → 2500K 钳制 `#ff9f46`，`Y`×2 → 3500K `#ffc18d` → 单灯复位：rim 回 `{0,100,0}` / `[-8,4.5,-6]` / 1.15 / `#35e0ff`，back 仍 150%（≈13.5）→ 深链特写 `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&shaper=warm&shaperAz=-45&shaperPower=120&shaperTemp=6500&capture=1&nolock=1`：shaper=warm、面板显示 `-45° / 120% / 6500K`，`gal-warm = R_y(30−45°)·[-6,3.2,7] = [-7.607,3.2,5.209]`、强度 ≈ 4.2（noir 3.5×1.2）、色 `#fffefa`，rim `[-9.928,4.5,-1.196]` 色仍 `#35e0ff`，特写展品投影居中 → `P` 拍照：水印 `… · DOF 0.0 · WARM -45° 120% 6500K`；拍照态 `K` → back、`Y` → back 6500K，水印 `· BACK 0° 100% 6500K` 且不含 WARM；导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**772,189 B**（Pillow 平均亮度 31.34）= `__galleryPhotoLast`；`ESC` 只退拍照（closeup=true / photo=false / shaper=back / warm 保持 {-45,120,6500} / back.temp=6500）→ 深链归一 / 容错：`?shaper=warm&shaperAz=200&shaperPower=999&shaperTemp=99999` → warm `{-160, 200, 10000}`、显示 `-160° / 200% / 10000K`、`gal-warm = [3.244,3.2,-8.63]` / ≈ 16（8×2）/ `#cadaff`；`?shaper=nope&shaperAz=abc&shaperPower=&shaperTemp=xyz` → 回退 rim 全默认 → 离馆清理：`?view=gallery&shaper=back&shaperAz=45&shaperPower=150&shaperTemp=5000` 点「✦ NASA 资产」切走（view=nasa）后 `__galleryShaper` / `__galleryShapers` 为 `undefined`、`__r3camera.fov = 50`。
- **截图（`screenshots/aq-shaper/`，1600×900 JPEG q86；导出 PNG 同目录，平均亮度 Pillow）**：`00-wide-default.jpg`（全景默认 · rim 选中，25.06）、`01-wide-rim-az30.jpg`（rim 方位 +30°，23.60）、`02-wide-rim120-back150.jpg`（rim 120% · back 150%，23.86）、`03-wide-warm-6500k.jpg`（暖补 6500K，24.02）、`04-closeup-noir-warm-azm15-6500k.jpg`（特写 · 冷峻 · 暖补 −45° 120% 6500K，29.05）、`05-photo-shaper-warm.jpg`（拍照 2.35:1 · 水印带 `DOF 0.0 · WARM -45° 120% 6500K`，24.43）、`export-he3-cryo-tank-noir-warm.png`（1600×681 导出成片，31.34）。
- **回归 / 门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 321 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14 全部 PASS（整条门禁链首跑一次通过，无慢帧抖动重跑；AP 脚本的面板高断言已同步为 288）。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-shaper-aq.mjs                                  # 15 项无头验收 + 6 张截图 + 导出 PNG（约 4–5 分钟：SwiftShader 慢帧）
node .tmp/gallery-dof-ap.mjs                                      # 阶段 AP 回归（14 项；面板高断言已同步为 288）
node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs     # 阶段 AO / AN 回归（11 / 10 项）
node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs  # 阶段 AM / AL 回归（11 / 10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs    # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs    # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 造型灯仰角偏移（阶段 AR · 2026-12-19）

> 触发：阶段 AQ 交付后用户「继续」。补齐阶段 AQ「剩余差距」中的布光项：3 盏造型灯——**轮廓 rim**（`gal-rim`）、**暖补 warm**（`gal-warm`）、**后轮廓 back**（`gal-back`）——在既有单灯方位 / 强度倍率 / 色温之上，每盏再可独立调节**仰角偏移（俯仰）**：相对阶段 AH 原灯位仰角的偏移量，范围 −15°…+50°，步长 5°（默认 0° = 原灯位，与 AQ / AH 逐位一致）。抬升 / 压低走**等半径球面**：灯到场地中心的距离 R 不变，水平半径 `hr = R·cosθ`、高度 `y = R·sinθ`，再按原水平方位缩放 `hr / hr0`，最后叠方位（单灯 az + 方位环 azimuth）。实际仰角 = `clamp(原灯位仰角 + 偏移, 5°, 80°)`（贴地 / 顶天钳制：warm −15°、back −15° 会钳到 5° 地板，rim +50° 到 74.2° 不到顶）。面板新增「✧ 造型仰角」行（`−` / 值 / `＋`，点数值复位 0°），键盘 `Q` 压低 −5° / `E` 抬高 +5°，深链 `?shaperElev=15`；拍照水印在造型摘要末尾仅当偏移 ≠ 0 时追加 ` E+15°` / ` E-15°`（0° 不追加，AQ 水印与全部 AQ 回归子串不变）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 造型灯 | 阶段 AH 原灯位 | 原灯位仰角 | 偏移范围 / 步长 | 实际仰角范围 | 世界灯位公式（elev ≠ 0） |
| --- | --- | --- | --- | --- | --- |
| 轮廓 `rim` | `[-8, 4.5, -6]` | 24.2°（R = 10.966） | −15°…+50° / 5° | 9.2°…74.2° | `R_y(azimuth + az) · [bx·hr/hr0, R·sinθ, bz·hr/hr0]` |
| 暖补 `warm` | `[-6, 3.2, 7]` | 19.1°（R = 9.759） | −15°…+50° / 5° | 5.0°（地板）…69.1° | 同上 |
| 后轮廓 `back` | `[7, 3, -6]` | 18.0°（R = 9.695） | −15°…+50° / 5° | 5.0°（地板）…68.0° | 同上 |

| 偏移 | rim 实际仰角 / 本地灯位 | warm 实际仰角 / 本地灯位 | back 实际仰角 / 本地灯位 |
| --- | --- | --- | --- |
| −15° | 9.2° → `[-8.66, 1.753, -6.495]` | 4.1° → 钳 5.0° → `[-6.327, 0.851, 7.381]` | 3.0° → 钳 5.0° → `[7.333, 0.845, -6.286]` |
| 0°（默认） | 24.2° → `[-8, 4.5, -6]` | 19.1° → `[-6, 3.2, 7]` | 18.0° → `[7, 3, -6]` |
| +5° | 29.2° | 24.1° | 23.0° → `[6.776, 3.788, -5.808]` |
| +10° | 34.2° → `[-7.256, 6.164, -5.442]` | 29.1° → `[-5.549, 4.746, 6.474]` | 28.0° |
| +15° | 39.2° → `[-6.798, 6.931, -5.099]` | 34.1° | 33.0° |
| +50° | 74.2° → `[-2.389, 10.552, -1.791]` | 69.1° | 68.0° → `[2.758, 8.989, -2.364]` |
| 合成 | rim az +30° & elev +15° → `[-8.437, 6.931, -1.016]` | 方位环 30° + 单灯 −45° + elev +15° → `[-6.668, 5.471, 4.565]` | az +45° & elev +50° → `[0.279, 8.989, -3.621]` |

- **`src/three/gallery-lights.ts`**：`GalleryShaperTweak` 增加 `elev: number`（接口顺序 `{ az, elev, power, temp }`）；常量 `GALLERY_SHAPER_ELEV_DEFAULT = 0`、`GALLERY_SHAPER_ELEV_MIN = -15`、`GALLERY_SHAPER_ELEV_MAX = 50`、`GALLERY_SHAPER_ELEV_STEP = 5`、`GALLERY_SHAPER_ABS_ELEV_MIN = 5`、`GALLERY_SHAPER_ABS_ELEV_MAX = 80`。函数：`normalizeShaperElev(deg)`（非有限 → 0，钳 [−15, 50]，1 位小数）、`stepShaperElev(cur, dir)`（±5 钳制）、`formatShaperElev(deg)`（`0°` / `+15°` / `-15°`）、`shaperBaseElevation(shaper)`（原灯位仰角：rim 24.2277° / warm 19.1413° / back 18.0247°）、`shaperAbsoluteElevation(shaper, elevOffset)`（原仰角 + 归一偏移，钳 5–80 保留 1 位小数）、`shaperLightPosition(shaper, azOffsetDeg, elevOffsetDeg = 0)`（elev 归一为 0 直接 `rotateLightAzPosition(base, az)`，与 AQ 两参调用逐位一致；否则等半径球面计算后叠方位）；`isDefaultShaperTweak` 增加 `elev === 0`；`patchGalleryShaper` 增加 `elev` 通道；`formatShaperSummary` 仅当 `elev !== 0` 时末尾追加 ` E${formatShaperElev(elev)}`。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `shaperElevCur` ref（`{ rim: 0, warm: 0, back: 0 }`）；`useFrame` 造型灯循环里 `shaperElevCur[id]` 向 `shapers[id].elev` 做 λ=8 阻尼（首帧 snap），`shaperLightPosition(id, shaperAzCur[id], shaperElevCur[id])` 写灯位。
- **`src/App.tsx`**：深链在既有 `{ const patch … }` 块里新增 `?shaperElev=`（有限数 → `normalizeShaperElev` 写入 `patch.elev`；空串 / 非数忽略）。
- **`src/ui/GalleryUI.tsx`**：灯光面板在「✧ 造型方位」之后、「✧ 造型强度」之前新增第 5 个造型行「✧ 造型仰角」：`gallery-shaper-elev-dec`（−）/ `gallery-shaper-elev-value`（`formatShaperElev`，点数值复位 `GALLERY_SHAPER_ELEV_DEFAULT`，title 显示当前灯原灯位仰角）/ `gallery-shaper-elev-inc`（＋）+ hint `−15°–+50°`；键盘 `Q` / `E`（宽景 / 特写 / 拍照态均经 `handleShaperKey` 生效）；提示语更新：特写顶栏补 `N M / Q E / U I / T Y`、窄铭牌补 `Q E 造型仰角`、拍照控制条补 `N M / Q E / U I / T Y`；探针 `__galleryShaper` / `__galleryShapers` 不变（shapers 对象自动含 `elev`）。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 9 条（51 → **60 通过**）——常量 / `normalizeShaperElev` / `stepShaperElev` / `formatShaperElev` / `shaperBaseElevation` / `shaperAbsoluteElevation` 钳制（warm −15 → 5、back −15 → 5、rim +50 → 74.2）/ 位置解析值（rim +15 / +50 / −15 / +10、warm +10 / −15、back −15 / +50 / +5）/ 等半径不变量与单调 / 方位 + 仰角正交合成；AQ 段字面量补 `elev: 0`。全套 `npm run test` 27 文件 **330 通过**。
- **无头验收（`.tmp/gallery-shaper-elev-ar.mjs`，15/15 PASS，0 error；`screenshots/ar-shaper-elev/report.json`）**：全景默认：面板 1600×900 `{top 104, h 312, w 329}`（AQ 时 288 高，+24），5 个造型行 / 15 个控件齐全，探针三灯 `{az:0, elev:0, power:100, temp:0}`、显示 `0°`；4 盏灯回归 rim `[-8,4.5,-6]`/1.15/`#35e0ff`、warm `[-6,3.2,7]`/8/`#ffd9a0`、back `[7,3,-6]`/9/`#2f8fff`、key `[7.496,13.005,8.996]`/2.3/`#fff2dd` → rim 仰角 `＋`×3 → `+15°`，`gal-rim = [-6.798, 6.931, -5.099]`，warm / back / key 不动 → rim `＋`×10 → 钳 `+50°`（再 ＋ 仍 +50°），`gal-rim = [-2.389, 10.552, -1.791]`、`|gal-rim| = 10.966`（等半径）→ rim `−`×20 → 钳 `−15°`，`gal-rim = [-8.66, 1.753, -6.495]`；点数值复位 → `0°` / `[-8,4.5,-6]` → 单灯独立：chip warm `＋`×2 → `+10°`，`gal-warm = [-5.549, 4.746, 6.474]`；chip back `−`×3 → `−15°`（实际仰角 5.0°），`gal-back = [7.333, 0.845, -6.286]`，warm 仍 `+10°` → 键盘（rim）：`E`×2 → `+10°`（`[-7.256, 6.164, -5.442]`）、`Q`×5 → `−15°` 钳制（`[-8.66, 1.753, -6.495]`），再 `Q` 仍 −15°，点数值复位 → `0°` → 正交合成：rim az `＋`×2 → `+30°`、elev `＋`×3 → `+15°`，`gal-rim = [-8.437, 6.931, -1.016]` → 深链特写 `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&shaper=warm&shaperAz=-45&shaperElev=15&shaperPower=120&shaperTemp=6500&capture=1&nolock=1`：warm `{-45, 15, 120, 6500}`、显示 `-45° / +15° / 120% / 6500K`、`gal-warm = R_y(30−45°)·shaperPos(warm,15) = [-6.668, 5.471, 4.565]`、强度 ≈ 4.2、色 `#fffefa`，rim `[-9.928,4.5,-1.196]`、back `[3.062,3,-8.696]`（仅跟方位环），特写居中，顶栏 / 铭牌含 `Q E` → `P` 拍照：水印 `… · DOF 0.0 · WARM -45° 120% 6500K E+15°`；拍照态 `K` → back、`E` → elev +5°、`Y` → 6500K，水印 `· BACK 0° 100% 6500K E+5°` 且不含 WARM，`gal-back = R_y(30°)·shaperPos(back,5,0) = [2.964, 3.788, -8.418]`，色 `#fffefa`；导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**756,644 B**（Pillow 平均亮度 31.16）= `__galleryPhotoLast`；`ESC` 只退拍照（closeup=true / photo=false / shaper=back / back `{elev:5, temp:6500}` / warm `{-45,15,120,6500}` 保持）→ 深链归一：`?shaper=back&shaperElev=999&shaperAz=45&shaperPower=150&shaperTemp=5000` → back `{45, 50, 150, 5000}`、显示 `+50°`、`gal-back = [0.279, 8.989, -3.621]`、强度 13.5；`?shaper=warm&shaperElev=-999` → warm elev −15、显示 `-15°`、`gal-warm = [-6.327, 0.851, 7.381]`，rim / back 回原灯位 → 容错：`?shaper=nope&shaperElev=abc` → 回退 rim 全默认 → 离馆清理：`?view=gallery&shaper=back&shaperElev=20` 点「✦ NASA 资产」切走（view=nasa）后 `__galleryShaper` / `__galleryShapers` 为 `undefined`、`__r3camera.fov = 50`。
- **截图（`screenshots/ar-shaper-elev/`，1600×900 JPEG q86；导出 PNG 同目录，平均亮度 Pillow）**：`00-wide-default.jpg`（全景默认 · 5 个造型行，25.08）、`01-wide-rim-elev15.jpg`（rim 仰角 +15°，25.22）、`02-wide-rim-elev50.jpg`（rim 仰角 +50° 上限，24.72）、`03-wide-warm-elev10-back-elevm15.jpg`（暖补 +10° · 后轮廓 −15°，25.96）、`04-closeup-noir-warm-azm15-elev15-6500k.jpg`（特写 · 冷峻 · 暖补 方位 −45° 仰角 +15° 120% 6500K，29.03）、`05-photo-shaper-warm-elev15.jpg`（拍照 2.35:1 · 水印带 `… WARM -45° 120% 6500K E+15°`，24.64）、`export-he3-cryo-tank-noir-azp30.png`（1600×681 导出成片，31.16）。
- **回归 / 门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 330 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15 全部 PASS（AP 脚本的面板高断言已同步为 312）。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-shaper-elev-ar.mjs                             # 15 项无头验收 + 6 张截图 + 导出 PNG（约 3–4 分钟：SwiftShader 慢帧）
node .tmp/gallery-shaper-aq.mjs                                  # 阶段 AQ 回归（15 项）
node .tmp/gallery-dof-ap.mjs                                     # 阶段 AP 回归（14 项；面板高断言已同步为 312）
node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs    # 阶段 AO / AN 回归（11 / 10 项）
node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs  # 阶段 AM / AL 回归（11 / 10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs   # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs   # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 造型灯灯位距离倍率（阶段 AS · 2026-12-20）

> 触发：阶段 AR 交付后用户「继续」。补齐阶段 AR「剩余差距」中的布光项：3 盏造型灯——**轮廓 rim**（`gal-rim`）、**暖补 warm**（`gal-warm`）、**后轮廓 back**（`gal-back`）——在既有单灯方位（AQ）/ 强度倍率（AQ）/ 色温（AQ）/ 仰角偏移（AR）之上，每盏再可独立调节**灯位距离倍率（%）**：`100%` = 阶段 AH 原灯位半径 R₀（与 AQ / AR 逐位一致），范围 **50%…150%**，步长 10%。灯位沿当前方向（由当前仰角 / 方位决定）收近 / 推远：`R = R₀ × dist/100`，`hr = R·cosθ`、`y = R·sinθ`、水平按 `hr / hr0` 缩放，最后叠方位（单灯 az + 方位环 azimuth）。`elev = 0` 时 θ 用未舍入的原灯位仰角 → `base × dist/100` **严格等比**；`elev ≠ 0` 时沿用 AR 的 `clamp(θ₀ + 偏移, 5°, 80°)` 1 位小数实际仰角 → 方向不变、只有远近变化（`|p| = R₀ × dist/100` 恒等）。上限取 150%：warm / back 是 `distance = 16` 的点光，150% 半径（warm 14.639 m / back 14.543 m）仍小于 16 m，不会被距离截止衰减到 0；rim 是平行光，沿同一射线移动方向不变。面板新增「✧ 造型距离」行（`−` / 值 / `＋`，点数值复位 100%），键盘 `S` 推近 −10% / `D` 推远 +10%，深链 `?shaperDist=60`；拍照水印在造型摘要末尾仅当 dist ≠ 100% 时追加 ` D60%`（在 ` E+15°` 之后；100% 不追加，AQ / AR 水印与全部历史回归子串不变）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 造型灯 | 阶段 AH 原灯位 | R₀（100%） | 50% 半径 → 本地灯位（elev 0） | 100%（默认） | 150% 半径 → 本地灯位（elev 0） |
| --- | --- | --- | --- | --- | --- |
| 轮廓 `rim` | `[-8, 4.5, -6]` | 10.966 | 5.483 → `[-4, 2.25, -3]` | `[-8, 4.5, -6]` | 16.449 → `[-12, 6.75, -9]` |
| 暖补 `warm` | `[-6, 3.2, 7]` | 9.759 | 4.88 → `[-3, 1.6, 3.5]` | `[-6, 3.2, 7]` | 14.639 → `[-9, 4.8, 10.5]` |
| 后轮廓 `back` | `[7, 3, -6]` | 9.695 | 4.848 → `[3.5, 1.5, -3]` | `[7, 3, -6]` | 14.543 → `[10.5, 4.5, -9]` |

| 合成（距离 × 仰角 × 方位） | 本地灯位解析值 |
| --- | --- |
| rim dist 150% & elev +15° | `[-10.198, 10.396, -7.648]`（半径 16.449） |
| rim az +30° & elev +15° & dist 150% | `[-12.655, 10.396, -1.525]`（半径 16.449） |
| warm dist 50% & elev −15°（地板 5°） | `[-3.163, 0.425, 3.691]`（半径 4.88） |
| back az +45° & elev +50° & dist 150% | `[0.418, 13.484, -5.432]`（半径 14.543） |
| 方位环 30° + 单灯 −45° + elev +15° + dist 60%（warm） | `[-4.001, 3.283, 2.739]`（半径 5.855） |
| warm az −15° & elev −15° & dist 50% | `[-4.011, 0.425, 2.746]` |
| 方位环 30° 时 rim / back（dist 100%） | rim `[-9.928, 4.5, -1.196]` / back `[3.062, 3, -8.696]` |

| 键位 / 入口 | 语义 | 说明 |
| --- | --- | --- |
| 面板「✧ 造型距离」 | `gallery-shaper-dist-dec`（−10%）/ `gallery-shaper-dist-value`（显示 `100%` / `60%` / `150%`，点数值复位 100%）/ `gallery-shaper-dist-inc`（＋10%）+ hint `50–150%` | 位于「✧ 造型仰角」之后、「✧ 造型强度」之前；面板 1600×900 `{top 104, h 336, w 329}`（AR 312 高，+24） |
| 键盘 `S` / `D` | `S` 推近 −10% / `D` 推远 +10%（钳 [50, 150]） | 作用于当前选中造型灯；经 `handleShaperKey` 宽景 / 特写 / 拍照态均生效 |
| 深链 `?shaperDist=` | 有限数 → `normalizeShaperDist`；空串 / 非数忽略；999 → 150%、−999 → 50% | 与 `?shaper=` / `?shaperAz=` / `?shaperElev=` / `?shaperPower=` / `?shaperTemp=` 同块解析 |
| 水印 / 探针 | 仅 `dist ≠ 100` 时造型摘要末尾追加 ` D${formatShaperDist(dist)}`（`WARM -45° 120% 6500K E+15° D60%`）；`__galleryShapers[id].dist` | `dist = 100` 时水印与 AQ / AR 完全一致 |

- **`src/three/gallery-lights.ts`**：`GalleryShaperTweak` 增加 `dist: number`（接口字段顺序 `{ az, elev, dist, power, temp }`）；常量 `GALLERY_SHAPER_DIST_DEFAULT = 100`、`GALLERY_SHAPER_DIST_MIN = 50`、`GALLERY_SHAPER_DIST_MAX = 150`、`GALLERY_SHAPER_DIST_STEP = 10`。函数：`normalizeShaperDist(pct)`（非有限 → 100，钳 [50, 150]，按 10 取整）、`stepShaperDist(cur, dir)`（±10 钳制）、`formatShaperDist(pct)`（`100%` / `50%` / `150%`）、`shaperRadius(shaper, distPct = 100)`（`round3(R₀ × dist/100)`：rim 10.966 / warm 9.759 / back 9.695；50% → 5.483 / 4.88 / 4.848；150% → 16.449 / 14.639 / 14.543）、`shaperLightPosition(shaper, azOffsetDeg, elevOffsetDeg = 0, distPct = 100)`（`elev === 0 && dist === 100` 直接 `rotateLightAzPosition(base, az)`，与 AQ 两参调用逐位一致；`elev === 0` 用未舍入 `shaperBaseElevation` 保证 `base × dist/100` 严格等比；`elev ≠ 0` 用 `shaperAbsoluteElevation`，`dist = 100` 与 AR 逐位一致）；`isDefaultShaperTweak` 增加 `dist === 100`；`patchGalleryShaper` 增加 `dist` 通道；`formatShaperSummary` 仅当 `dist !== 100` 时在 ` E±°` 之后追加 ` D${formatShaperDist(dist)}`。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `shaperDistCur` ref（`{ rim: 100, warm: 100, back: 100 }`）；`useFrame` 造型灯循环里 `shaperDistCur[id]` 向 `shapers[id].dist` 做 λ=8 阻尼（首帧 snap），`shaperLightPosition(id, shaperAzCur[id], shaperElevCur[id], shaperDistCur[id])` 写灯位。
- **`src/App.tsx`**：import `normalizeShaperDist`；深链 `{ const patch … }` 块在 `?shaperElev=` 之后新增 `?shaperDist=`（有限数 → `normalizeShaperDist` 写入 `patch.dist`；空串 / 非数忽略）。
- **`src/ui/GalleryUI.tsx`**：imports 增加 `GALLERY_SHAPER_DIST_DEFAULT / _MAX / _MIN`、`formatShaperDist`、`shaperRadius`、`stepShaperDist`；`handleShaperKey` 在 `Q / E` 分支之后新增 `S / D`（`stepShaperDist(cur.dist, k === 'd' ? 1 : -1)`）；灯光面板在「✧ 造型仰角」之后、「✧ 造型强度」之前新增第 6 个造型行「✧ 造型距离」（`gallery-shaper-dist-dec / value / inc`，值按钮 title 含 `shaperRadius(shaper).toFixed(2)` m，点击复位 `GALLERY_SHAPER_DIST_DEFAULT`）；提示语更新：拍照控制条 `… · K 造型 · N M / Q E / S D / U I / T Y`、特写顶栏 `… · K SHAPE N M / Q E / S D / U I / T Y · L LIGHT …`、窄铭牌补 `S D 造型距离`、宽景提示补 `S D 造型距离`；探针 `__galleryShaper` / `__galleryShapers` 不变（shapers 对象自动含 `dist`）。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 `describe('galleryLights 造型灯灯位距离倍率（阶段 AS）')` 8 条（60 → **68 通过**）——常量 [50, 150, 10] 默认 100；`normalizeShaperDist`（NaN / ±Inf → 100、钳 [50, 150]、124 → 120 / 125 → 130）；`stepShaperDist`（±10 钳制、NaN 起点按 100）；`formatShaperDist`；`shaperRadius`（三灯 R₀ 与 50% / 150%）；`shaperLightPosition` 距离解析值（rim / warm / back × 50% / 150%，第 4 参默认 100 等价 AR / AQ 调用，999 / −999 / NaN 归一）；距离 × 仰角 × 方位三参合成解析值；不变量（`|p| = R₀ × dist/100`、单位方向向量不随距离变化、`elev = 0` 时逐分量严格等比）。AQ / AR 段字面量补 `dist: 100`。全套 `npm run test` 27 文件 **338 通过**。
- **无头验收（`.tmp/gallery-shaper-dist-as.mjs`，15/15 PASS，0 error；`screenshots/as-shaper-dist/report.json`）**：全景默认：面板 1600×900 `{top 104, h 336, w 329}`（AR 时 312 高，+24），6 个造型行 / 18 个控件齐全，探针三灯 `{az:0, elev:0, dist:100, power:100, temp:0}`、显示 `100%`；4 盏灯回归 rim `[-8,4.5,-6]`/1.15/`#35e0ff`、warm `[-6,3.2,7]`/8/`#ffd9a0`、back `[7,3,-6]`/9/`#2f8fff`、key `[7.496,13.005,8.996]`/2.3/`#fff2dd` → rim 距离 `−`×5 → 钳 `50%`，`gal-rim = [-4, 2.25, -3]`、`|gal-rim| = 5.483`（严格等比 ×0.5），warm / back / key 不动 → rim `＋`×10 → 钳 `150%`（再 ＋ 仍 150%），`gal-rim = [-12, 6.75, -9]`、`|gal-rim| = 16.449` → 点数值复位 → `100%` / `[-8,4.5,-6]` → 单灯独立：chip warm `−`×5 → `50%`，`gal-warm = [-3, 1.6, 3.5]`，rim / back 不动；chip back `＋`×5 → `150%`，`gal-back = [10.5, 4.5, -9]`，warm 仍 `50%` → 键盘（rim）：`D`×2 → `120%`（`[-9.6, 5.4, -7.2]`）、`S`×7 → `50%` 钳制（`[-4, 2.25, -3]`），再 `S` 仍 50%，点数值复位 → `100%` → 三参正交合成：rim az `＋`×2 → `+30°`、elev `＋`×3 → `+15°`、dist `＋`×5 → `150%`，`gal-rim = [-12.655, 10.396, -1.525]`、`|gal-rim| = 16.449`，三个值按钮复位回 `[-8,4.5,-6]` → 深链特写 `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&shaper=warm&shaperAz=-45&shaperElev=15&shaperDist=60&shaperPower=120&shaperTemp=6500&capture=1&nolock=1`：warm `{-45, 15, 60, 120, 6500}`、显示 `-45° / +15° / 60% / 120% / 6500K`、`gal-warm = R_y(30−45°)·shaperPos(warm,15,60) = [-4.001, 3.283, 2.739]`（`|gal-warm| = 5.855`）、强度 ≈ 4.2、色 `#fffefa`，rim `[-9.928,4.5,-1.196]`、back `[3.062,3,-8.696]`（仅跟方位环），特写居中，顶栏 / 铭牌含 `S D` → `P` 拍照：水印 `… · DOF 0.0 · WARM -45° 120% 6500K E+15° D60%`；拍照态 `K` → back、`D` → dist 110%、`E` → elev +5°、`Y` → 6500K，水印 `· BACK 0° 100% 6500K E+5° D110%` 且不含 WARM，`gal-back = R_y(30°)·shaperPos(back,5,0,110) = [3.261, 4.167, -9.259]`，色 `#fffefa`；导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**758,643 B**（Pillow 平均亮度 30.67）= `__galleryPhotoLast`；`ESC` 只退拍照（closeup=true / photo=false / shaper=back / back `{elev:5, dist:110, temp:6500}` / warm `{-45,15,60,120,6500}` 保持）→ 深链归一：`?shaper=back&shaperDist=999&shaperElev=50&shaperAz=45&shaperPower=150&shaperTemp=5000` → back `{45, 50, 150, 150, 5000}`、显示 `150%`、`gal-back = shaperPos(back,50,45,150) = [0.418, 13.484, -5.432]`（`|gal-back| = 14.543`）、强度 13.5；`?shaper=warm&shaperDist=-999&shaperElev=-15&shaperAz=-15` → warm `{az:-15, elev:-15, dist:50}`、显示 `50%`、`gal-warm = [-4.011, 0.425, 2.746]`，rim / back 回原灯位 → 容错：`?shaper=nope&shaperDist=abc&shaperElev=abc` → 回退 rim 全默认（dist 100 / 显示 100%）→ 离馆清理：`?view=gallery&shaper=back&shaperDist=130`（显示 `130%`）点「✦ NASA 资产」切走（view=nasa）后 `__galleryShaper` / `__galleryShapers` 为 `undefined`、`__r3camera.fov = 50`。
- **截图（`screenshots/as-shaper-dist/`，1600×900 JPEG q86；导出 PNG 同目录，平均亮度 Pillow）**：`00-wide-default.jpg`（全景默认 · 6 个造型行，25.19）、`01-wide-rim-dist50.jpg`（rim 距离 50% 收近，25.27）、`02-wide-rim-dist150.jpg`（rim 距离 150% 推远，25.03）、`03-wide-warm-dist50-back-dist150.jpg`（暖补 50% 收近 · 后轮廓 150% 推远，25.38）、`04-closeup-noir-warm-azm15-elev15-dist60-6500k.jpg`（特写 · 冷峻 · 暖补 方位 −45° 仰角 +15° 距离 60% 120% 6500K，29.34）、`05-photo-shaper-warm-elev15-dist60.jpg`（拍照 2.35:1 · 水印带 `… WARM -45° 120% 6500K E+15° D60%`，23.76）、`export-he3-cryo-tank-noir-azp30.png`（1600×681 导出成片，758,643 B，30.67）。
- **回归 / 门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 338 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15、AR 15/15、AS 15/15 全部 PASS（AP 脚本的面板高断言已同步为 336）。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-shaper-dist-as.mjs                             # 15 项无头验收 + 6 张截图 + 导出 PNG（约 3–4 分钟：SwiftShader 慢帧）
node .tmp/gallery-shaper-elev-ar.mjs                             # 阶段 AR 回归（15 项）
node .tmp/gallery-shaper-aq.mjs                                  # 阶段 AQ 回归（15 项）
node .tmp/gallery-dof-ap.mjs                                     # 阶段 AP 回归（14 项；面板高断言已同步为 336）
node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs    # 阶段 AO / AN 回归（11 / 10 项）
node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs  # 阶段 AM / AL 回归（11 / 10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs   # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs   # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 展示馆「全局白平衡 · 6 盏灯整体色温偏移」（阶段 AT · 2026-12-20）

> 触发：阶段 AS 交付后用户「继续」。补齐阶段 AS「剩余差距」里的相机参数项（「白平衡等其余相机参数控制」）：新增**全局白平衡**——等效相机的白平衡推拉，对**全部 6 盏灯**（`ambient` / `key` / `rim` / `top` / `warm` / `back`）施加同一色温偏移：`6500K` = 中性（不改色，与阶段 AS 及之前逐位一致）；往低 K 拉（更暖，红 ↑ 蓝 ↓，像钨丝灯 / 日落），往高 K 推（更冷，蓝 ↑ 红 ↓，像阴天 / 冷调夜景）。范围 **2500K–10000K**、步长 **500K**。与单灯「造型色温」（阶段 AQ，只覆盖选中的那 1 盏造型灯）不同：白平衡是整幅画面的统一色偏，乘在**最终灯色**上（`rim` / `warm` / `back` 先经 `shaperEffectiveColor` 取造型色温或预设色，再经 `applyWhiteBalance` 染色）。色偏模型：Tanner Helland 色温 RGB（未取整浮点）→ 与 6500K 参考白逐通道相除 → 按 Rec.709 亮度归一（`0.2126 R + 0.7152 G + 0.0722 B = 1`），**只改冷暖、不总体提亮 / 压暗**（全景截图平均亮度 2500K 25.63 / 6500K 25.63，R/B 通道比 0.750 / 0.674）。面板新增「◑ 白平衡」行（`−` / 值 / `＋`，点数值复位 6500K，右侧档位标签 中性 / 偏暖 / 偏冷），键盘 `R` 更暖 −500K / `B` 更冷 +500K（宽景 / 特写 / 拍照态均生效），深链 `?wb=4500`；拍照水印第二行末尾仅当白平衡 ≠ 6500K 时追加 ` · WB 4500K`（6500K 不追加，阶段 AS 及之前水印与全部历史回归子串不变）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 白平衡 | 色偏增益 tint（R, G, B） | 档位 | studio 预设 6 灯染色（ambient / key / rim / top / warm / back） |
| --- | --- | --- | --- |
| 2500K（下限） | `[1.4695, 0.9198, 0.4118]` | 偏暖 | `#eab660` / `#ffdf5b` / `#4ece69` / `#4ece69` / `#ffc842` / `#458469` |
| 3000K | `[1.3458, 0.9384, 0.5916]` | 偏暖 | rim `#35e0ff` → `#47d297`；warm `#ffd9a0` → `#ffcc5f` |
| 4500K | `[1.1377, 0.9739, 0.8528]` | 偏暖 | rim `#35e0ff` → `#3cdad9`；warm `#ffd9a0` → `#ffd388`；warm 6500K 色温 `#fffefa` → `#fff7d5` |
| 5000K | `[1.0943, 0.9819, 0.9013]` | 偏暖 | `#aec2d1` / `#ffeec7` / `#3adce6` / `#3adce6` / `#ffd590` / `#338ce6` |
| 6500K（默认） | `[1, 1, 1]` | 中性 | `#9fc6e8` / `#fff2dd` / `#35e0ff` / `#35e0ff` / `#ffd9a0` / `#2f8fff`（= 预设原色） |
| 7500K | `[0.9732, 0.9978, 1.1011]` | 偏冷 | `#9bc6ff` / `#f8f1f3` / `#34e0ff` / `#34e0ff` / `#f8d9b0` / `#2e8fff` |
| 8000K | `[0.9588, 0.9994, 1.1271]` | 偏冷 | `#98c6ff` / `#f4f2f9` / `#33e0ff` / `#33e0ff` / `#f4d9b4` / `#2d8fff` |
| 10000K（上限） | `[0.9245, 1.0031, 1.192]` | 偏冷 | `#93c7ff` / `#ecf3ff` / `#31e1ff` / `#31e1ff` / `#ecdabf` / `#2b8fff` |

| 深链 / 组合 | 解析值 |
| --- | --- |
| noir 预设 + 4500K（无造型覆盖） | ambient `#7c8b9a` / key `#ece2d9` / rim `#3cdad9` / top `#358bd9` / warm `#90b1d9` / back `#1e5ad9` |
| noir 4500K + `shaper=warm&shaperTemp=6500&shaperPower=120` | warm 先被造型色温覆盖为 `#fffefa`，再白平衡 → `#fff7d5`（强度倍率 120% → 4.2） |
| noir 4000K（拍照态 `R`） | warm `#fff5c6` / rim `#3fd8ca` |
| 6500K 色温 `#fffefa` 染色 | 4000K → `#fff5c6`；4500K → `#fff7d5` |

| 键位 / 入口 | 语义 | 说明 |
| --- | --- | --- |
| 面板「◑ 白平衡」 | `gallery-wb-dec`（−500K 更暖）/ `gallery-wb-value`（显示 `6500K` / `4500K`，点数值复位 6500K）/ `gallery-wb-inc`（＋500K 更冷）+ `gallery-wb-label`（`中性` / `偏暖` / `偏冷`） | 位于「◎ 曝光补偿」之后、「◎ 镜头视场」之前；面板 1600×900 `{top 104, h 360, w 329}`（AS 时 336 高，+24） |
| 键盘 `R` / `B` | `R` 更暖 −500K / `B` 更冷 +500K（钳 [2500, 10000]） | 经 `handleWbKey`：宽景 / 特写 / 拍照态均生效（拍照态在 `handleShaperKey` 之后处理） |
| 深链 `?wb=` | 有限数 → `normalizeGalleryWb`；空串 / 非数忽略；99999 → 10000K、100 → 2500K、abc → 6500K | 与 `?light=` / `?exposure=` 等同块解析 |
| 水印 / 探针 | 仅 `wb ≠ 6500` 时水印第二行末尾追加 ` · WB ${formatGalleryWb(wb)}`（`… · WARM 0° 120% 6500K · WB 4500K`）；`window.__galleryWb` | 6500K 时水印与 AS 完全一致 |

- **`src/three/gallery-lights.ts`**：末尾追加「阶段 AT」段——常量 `GALLERY_WB_DEFAULT = 6500`、`GALLERY_WB_MIN = 2500`、`GALLERY_WB_MAX = 10000`、`GALLERY_WB_STEP = 500`。函数：`normalizeGalleryWb(kelvin)`（非有限 → 6500，钳 [2500, 10000] 后按 500 取整再钳）、`stepGalleryWb(cur, dir)`（±500 钳制）、`formatGalleryWb(kelvin)`（`6500K`）、`wbToneLabel(kelvin)`（中性 / 偏暖 / 偏冷）、`kelvinToRgbFloat(kelvin)`（Tanner Helland 浮点、不取整不钳 255）、`whiteBalanceTint(kelvin)`（`kelvinToRgbFloat(k) / kelvinToRgbFloat(6500)` 逐通道比 → Rec.709 亮度归一，4 位小数；6500K → `[1, 1, 1]`）、`applyWhiteBalance(hex, kelvin)`（6500K / 非法 hex 原样返回；逐通道 × tint 四舍五入 + 钳 0–255 → 小写 hex）、`formatWbTag(kelvin)`（6500K → `''`，否则 ` · WB 4500K`）。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `wb = GALLERY_WB_DEFAULT` prop；`target` useMemo 里 6 盏灯颜色全部经 `applyWhiteBalance(...)`（`ambient / key / top` 直接用预设色；`rim / warm / back` 用 `shaperEffectiveColor(preset, id, shapers[id].temp)`），deps 加 `wb`；沿用既有 `light.color.lerp(target, k)` 平滑（`k = 1 − e^(−6·Δt)`、首帧 snap）→ 切换白平衡时 6 灯颜色平滑过渡。`ModelGallery` 组件新增 `wb` prop 透传 `<GalleryLightRig … wb={wb} />`。
- **`src/App.tsx`**：import `GALLERY_WB_DEFAULT`、`normalizeGalleryWb`；state `galleryWb`（默认 `GALLERY_WB_DEFAULT`）；深链 `?wb=` 解析（有限数 → `normalizeGalleryWb`；空串 / 非数忽略）；`<ModelGallery … wb={galleryWb} />`、`<GalleryUI … wb={galleryWb} onWb={setGalleryWb} />`。
- **`src/ui/GalleryUI.tsx`**：imports 增加 `GALLERY_WB_DEFAULT / _MAX / _MIN`、`formatGalleryWb`、`formatWbTag`、`stepGalleryWb`、`wbToneLabel`；props 增加 `wb / onWb`；`watermarkLine2` 末尾追加 `${formatWbTag(wb)}`；探针 `__galleryWb`（依赖数组含 `wb`）；`handleWbKey(key)`（`r` → `stepGalleryWb(wb, -1)`、`b` → `stepGalleryWb(wb, 1)`）接入拍照态与常规态两处键盘处理；灯光面板在「◎ 曝光补偿」行与「◎ 镜头视场」行之间插入「◑ 白平衡」行；提示语 4 处：拍照控制条 `… - = 曝光 · R B 白平衡 · Z X 视场 …`、特写顶栏 `… - = EV · R B WB · Z X FOV …`、宽景顶栏 `… , . ELEV · R B WB · P PHOTO`、窄铭牌 `… - = 曝光 · R B 白平衡 · Z X 视场 …`。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 `describe('galleryLights 全局白平衡（阶段 AT）')` 9 条（68 → **77 通过**）——常量；`normalizeGalleryWb`；`stepGalleryWb`；`formatGalleryWb` + `wbToneLabel`；`kelvinToRgbFloat`（6500K ≈ `[255, 254.1101, 250.0419]`，取整后等于 `kelvinToRgb`）；`whiteBalanceTint` 解析值 + Rec.709 亮度 = 1；冷暖单调（R 随 K 降、B 随 K 升）；`applyWhiteBalance`（6500K 恒等、非法 hex、大写转小写、studio 6 灯 × 4500 / 3000 / 10000 / 8000 / 2500、越界归一）；`formatWbTag`。全套 `npm run test` 27 文件 **347 通过**。
- **无头验收（`.tmp/gallery-wb-at.mjs`，14/14 PASS，0 error；`screenshots/at-white-balance/report.json`）**：全景默认（面板 `{top 104, h 360, w 329}`，白平衡行 4 个控件齐全，显示 `6500K` / `中性`，探针 `__galleryWb = 6500`，6 灯 = 预设原色，强度与灯位与 AS 回归一致）→ 点 `−`×3 → 5000K / 偏暖，6 灯 = k5000 解析色（ambient `#aec2d1` / key `#ffeec7` / rim `#3adce6` / top `#3adce6` / warm `#ffd590` / back `#338ce6`），强度（key 2.3 / rim 1.15）与灯位（rim `[-8,4.5,-6]`）不变 → 点 `＋`×6 → 8000K / 偏冷，6 灯 = k8000 解析色 → 键盘 `R`×3 → 6500K 复原（6 灯回预设原色、显示 6500K / 中性），`B`×2 → 7500K / 偏冷（6 灯 = k7500 解析色），点值按钮复位 → 6500K / rim `#35e0ff` → 上限钳制 `＋`×8 → 10000K（再 ＋ 仍 10000K；显示 `10000K` / `偏冷`；6 灯 = k10000 解析色）→ 下限钳制 `−`×20 → 2500K（再 − 仍 2500K；显示 `2500K` / `偏暖`；6 灯 = k2500 解析色）→ 点值复位 → 6500K / 6 灯回预设原色 → 深链特写 `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&wb=4500&shaper=warm&shaperTemp=6500&shaperPower=120&capture=1&nolock=1`：`wb = 4500` / 显示 `4500K` / `偏暖`；warm = 色温 6500K `#fffefa` 再白平衡 → `#fff7d5`、强度 4.2；rim `#3cdad9` / back `#1e5ad9` / ambient `#7c8b9a` / key `#ece2d9` / top `#358bd9`；`gal-warm = R_y(30°)·[-6,3.2,7] = [-1.696, 3.2, 9.062]`（±0.3）；特写居中，顶栏提示含 `R B WB`、铭牌含 `R B 白平衡` → `P` 拍照：水印含 `· WARM 0° 120% 6500K · WB 4500K`、控制条提示含 `R B 白平衡`；拍照态 `R` → 4000K（warm `#fff5c6` / rim `#3fd8ca`、水印 `· WB 4000K`），`B` → 4500K 复原（warm `#fff7d5`），导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**736,463 B**（> 100 KB）= `__galleryPhotoLast` → `ESC` 只退拍照（closeup=true / photo=false / wb=4500 / 显示 4500K / warm 仍 `#fff7d5` / back 仍 `#1e5ad9`）→ 深链归一：`?wb=99999` → 10000K / 偏冷 / 6 灯 = k10000 解析色；`?wb=100` → 2500K / 偏暖 / 6 灯 = k2500 解析色 → 深链容错：`?wb=abc` → 回退 6500K 中性（6 灯回预设原色）→ 离馆清理：`?view=gallery&wb=4500` 点「✦ NASA 资产」切走（view=nasa）后 `__galleryWb` 为 `undefined`、相机 FOV 保持 50°（±0.2）。
- **截图（`screenshots/at-white-balance/`，1600×900 JPEG q86；导出 PNG 同目录；平均亮度 / R/B 通道比 Pillow）**：`00-wide-default.jpg`（全景默认 · 6500K 中性，220,334 B，25.63，R/B 0.674）、`01-wide-wb5000-warm.jpg`（5000K 偏暖，221,202 B，25.57，0.693）、`02-wide-wb8000-cool.jpg`（8000K 偏冷，222,155 B，25.75，0.668）、`03-wide-wb2500-max-warm.jpg`（2500K 下限 · 强暖，221,638 B，25.63，0.750）、`04-closeup-noir-wb4500.jpg`（特写 · 冷峻 · 暖补 6500K · 白平衡 4500K，208,097 B，29.92，0.660）、`05-photo-noir-wb4500.jpg`（拍照 2.35:1 · 水印带 `… 6500K · WB 4500K`，131,460 B，24.31，0.710）、`export-he3-cryo-tank-noir-azp30.png`（1600×681 导出成片，736,463 B，30.50，0.696）。
- **回归 / 门禁**：`npm run build` 0 错（`tsc -b && vite build`）；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 347 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张（gallery 基线随面板新增白平衡行刷新：dHash `9393134bd4307030` → `1393534bd4307030`、luma 24.33 → 24.93、saturation 38.63 → 39.11）→ `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15、AR 15/15、AS 15/15、AT 14/14 全部 PASS（AP 脚本的面板高断言已同步为 360、AS 脚本上限放宽到 380；AT 无头首跑 12/14 的两处 FAIL 经核对均为脚本断言问题、非功能缺陷：拍照态灯光面板不渲染、`wbText` 为 null 已改断言 `=== null`，点值复位后 6 灯颜色逐字节收敛由 300 ms 固定等待改为 1200 ms；修正后第 3、4 次运行均 **14/14 PASS**，含门禁链内一次）。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-wb-at.mjs                                   # 14 项无头验收 + 6 张截图 + 导出 PNG（约 3–4 分钟：SwiftShader 慢帧）
node .tmp/gallery-shaper-dist-as.mjs                          # 阶段 AS 回归（15 项）
node .tmp/gallery-shaper-elev-ar.mjs                          # 阶段 AR 回归（15 项）
node .tmp/gallery-shaper-aq.mjs                               # 阶段 AQ 回归（15 项）
node .tmp/gallery-dof-ap.mjs                                  # 阶段 AP 回归（14 项；面板高断言已同步为 360）
node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs # 阶段 AO / AN 回归（11 / 10 项）
node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs  # 阶段 AM / AL 回归（11 / 10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs       # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs       # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 展示馆「展品聚光 · 选中展品专属顶光光锥 + 近距暖白点光」（阶段 AU · 2026-12-20）

> 触发：阶段 AT 交付后用户「继续」。补齐阶段 AT「剩余差距」里的「无展品级独立布光」：给**当前选中展品**加一组专属聚光——顶光**光锥**（复用 `LightCone`，本地 `[0, 8.6, 0]`、高 8.0、底半径 2.05，颜色取展品主题色 `asset.color`）+ 近距**暖白点光** `gal-accent`（本地 `[0, 6.4, 0.8]`、`distance 9.5`、`decay 2`、色 `#fff3da`），挂在展品本地坐标系内随选中展品移动，场景同一时刻只有 1 个 `gal-accent`。阶段 AU 把两者统一为一个**聚光强度倍率 %**：范围 **0%–200%**、步长 **10%**、默认 **100%**（= 阶段 AT 原强度逐位一致）——`0%` 关（点光强度 0、光锥不可见，仅剩 6 盏全局灯），`50%` 弱 → `100%` 标准 → `150%–200%` 强；聚光无阻尼、点按即时生效。点光强度 = `18 × pct/100`、光锥不透明度基准 = `0.15 × pct/100`；点光颜色同样经全局白平衡 `applyWhiteBalance('#fff3da', wb)` 染色（成为白平衡作用下的**第 7 盏灯**）。面板新增「✦ 展品聚光」行（`−` / 值 / `＋`，点数值复位 100%，右侧档位标签 关 / 弱 / 标准 / 强），键盘 `H` 减弱 −10% / `J` 增强 +10%（宽景 / 特写 / 拍照态均生效），深链 `?accent=150`；拍照水印第二行末尾仅当聚光 ≠ 100% 时追加 ` · ACCENT 150%`（100% 不追加，阶段 AT 及之前水印与全部历史回归子串不变）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 聚光倍率 | 点光强度 `gal-accent`（= 18 × pct/100） | 光锥不透明度基准（= 0.15 × pct/100） | 档位 |
| --- | --- | --- | --- |
| 0%（下限） | 0（关） | 0（不可见） | 关 |
| 10% | 1.8 | 0.015 | 弱 |
| 20% | 3.6 | 0.03 | 弱 |
| 30% | 5.4 | 0.045 | 弱 |
| 40% | 7.2 | 0.06 | 弱 |
| 50% | 9 | 0.075 | 弱 |
| 60% | 10.8 | 0.09 | 弱 |
| 70% | 12.6 | 0.105 | 标准 |
| 80% | 14.4 | 0.12 | 标准 |
| 90% | 16.2 | 0.135 | 标准 |
| **100%（默认）** | **18** | **0.15** | **标准** |
| 110% | 19.8 | 0.165 | 标准 |
| 120% | 21.6 | 0.18 | 标准 |
| 130% | 23.4 | 0.195 | 标准 |
| 140% | 25.2 | 0.21 | 标准 |
| 150% | 27 | 0.225 | 强 |
| 160% | 28.8 | 0.24 | 强 |
| 170% | 30.6 | 0.255 | 强 |
| 180% | 32.4 | 0.27 | 强 |
| 190% | 34.2 | 0.285 | 强 |
| 200%（上限） | 36 | 0.3 | 强 |

> 光锥面不透明度实测带 `LightCone` 的呼吸调制（约为传入基准的 0.76–1.0 倍，100% 默认首帧实测 0.147、200% 实测 0.2319–0.2925、0% 实测 0）；无头验收以 `[0.76, 1.0] × 基准` 区间与 `opacity ≤ 0.0001` 判关。

| 选中展品（id） | 光锥色（= 展品主题色 `asset.color`） | 点光 `gal-accent` 本地坐标 | 100% 基准强度 / 光锥不透明度 |
| --- | --- | --- | --- |
| 对接环组件 `docking-collar` | `#7fe9ff` | `[0, 6.4, 0.8]`（世界 `[0, 6.4, 6.3]`，环形半径 5.5） | 18 / 0.15 |
| 主引擎喷口 `engine-nozzle` | `#ffb36b` | 随展品绕 Y 步进 −72°（世界 ≈ `[−0.761, 6.4, 5.747]`） | 18 / 0.15 |
| 氦-3 低温储罐 `he3-cryo-tank` | `#8fe3ff` | 世界 ≈ `[−0.470, 6.4, 4.853]` | 18 / 0.15 |
| 月面居住舱 `habitat-module` | `#ff8a70` | 随展品绕 Y 步进 | 18 / 0.15 |
| 导航信标塔 `nav-beacon` | `#ffb04a` | 随展品绕 Y 步进 | 18 / 0.15 |

| 全局白平衡 | `gal-accent` 染色（`#fff3da` 基线） |
| --- | --- |
| 2500K（下限） | `#ffe05a` |
| 3000K | `#ffe481` |
| 4000K | `#ffeaac` |
| 4500K | `#ffedba` |
| 5000K | `#ffefc4` |
| **6500K（默认）** | **`#fff3da`**（恒等） |
| 7500K | `#f8f2f0` |
| 8000K | `#f4f3f6` |
| 10000K（上限） | `#ecf4ff` |

| 键位 / 入口 | 语义 | 说明 |
| --- | --- | --- |
| 面板「✦ 展品聚光」 | `gallery-accent-dec`（−10%）/ `gallery-accent-value`（显示 `100%` / `150%` / `0%`，点数值复位 100%）/ `gallery-accent-inc`（＋10%）+ `gallery-accent-label`（`关` / `弱` / `标准` / `强`） | 位于「◐ 景深虚化」之后、「✧ 造型灯」chips 之前；面板 1600×900 `{top 104, h 384, w 329}`（AT 时 360 高，+24） |
| 键盘 `H` / `J` | `H` 减弱 −10% / `J` 增强 +10%（钳 [0, 200]） | 经 `handleAccentKey`：宽景 / 特写 / 拍照态均生效（在 `handleWbKey` 之后处理） |
| 深链 `?accent=` | 有限数 → `normalizeAccentPower`（取整到 10 并钳 [0, 200]）；空串 / 非数忽略（非数 → 100）；999 → 200%、−5 → 0%、abc → 100% | 与 `?wb=` 同块解析 |
| 水印 / 探针 | 仅 `accent ≠ 100` 时水印第二行末尾追加 ` · ACCENT ${n}%`（`… · WB 4500K · ACCENT 150%`）；`window.__galleryAccent` | 100% 时水印与 AT 完全一致 |

- **`src/three/gallery-lights.ts`**：末尾追加「阶段 AU」段——常量 `GALLERY_ACCENT_DEFAULT = 100`、`GALLERY_ACCENT_MIN = 0`、`GALLERY_ACCENT_MAX = 200`、`GALLERY_ACCENT_STEP = 10`、`GALLERY_ACCENT_POINT_BASE = 18`、`GALLERY_ACCENT_CONE_BASE = 0.15`。函数：`normalizeAccentPower(pct)`（非有限 → 100，钳 [0, 200] 后按 10 取整再钳）、`stepAccentPower(cur, dir)`（±10 钳制）、`formatAccentPower(pct)`（`100%`）、`accentPowerLabel(pct)`（0 关 / 10–60 弱 / 70–140 标准 / 150–200 强）、`accentPointIntensity(pct)`（3 位小数：0 / 9 / 18 / 19.8 / 27 / 36）、`accentConeIntensity(pct)`（4 位小数：0 / 0.075 / 0.15 / 0.165 / 0.225 / 0.3）、`formatAccentTag(pct)`（100 → `''`，否则 ` · ACCENT 150%`）。
- **`src/three/ModelGallery.tsx`**：新增组件 `ExhibitAccent({ power, wb, color })` → `<LightCone position={[0, 8.6, 0]} height={8.0} radius={2.05} color={color} intensity={accentConeIntensity(power)} />` + `<pointLight name="gal-accent" position={[0, 6.4, 0.8]} intensity={accentPointIntensity(power)} distance={9.5} decay={2} color={applyWhiteBalance('#fff3da', wb)} />`；`Exhibit` 新增 `accentPower = GALLERY_ACCENT_DEFAULT` / `accentWb = GALLERY_WB_DEFAULT` props，选中块为 `{selected && <ExhibitAccent power={accentPower} wb={accentWb} color={asset.color} />}`；`ModelGallery` 新增 `accent = GALLERY_ACCENT_DEFAULT` prop 并传 `<Exhibit … accentPower={accent} accentWb={wb} />`。白平衡现在同时作用于第 7 盏灯 `gal-accent`。
- **`src/App.tsx`**：import `GALLERY_ACCENT_DEFAULT`、`normalizeAccentPower`；state `galleryAccent`（默认 `GALLERY_ACCENT_DEFAULT`）；深链 `?accent=` 解析（`trim() !== '' && Number.isFinite` → `normalizeAccentPower`，放在 `?wb=` 解析之后）；`<ModelGallery … accent={galleryAccent} />`、`<GalleryUI … accent={galleryAccent} onAccent={setGalleryAccent} />`。
- **`src/ui/GalleryUI.tsx`**：imports 增加 `GALLERY_ACCENT_DEFAULT / _MAX / _MIN`、`accentPowerLabel`、`formatAccentPower`、`formatAccentTag`、`stepAccentPower`；props 增加 `accent / onAccent`；`watermarkLine2` 末尾追加 `${formatWbTag(wb)}${formatAccentTag(accent)}`；探针 `__galleryAccent`（依赖数组含 `accent`）；`handleAccentKey(key)`（`h` → `stepAccentPower(accent, -1)`、`j` → `stepAccentPower(accent, 1)`）接入拍照态与常规态两处键盘处理；灯光面板在「◐ 景深虚化」行之后、「✧ 造型灯」chips 之前插入「✦ 展品聚光」行；提示语 4 处：拍照控制条 `… C V 景深 · H J 聚光 · K 造型 · N M / Q E / S D / U I / T Y`、特写顶栏 `… C V DOF · H J ACCENT · K SHAPE N M / …`、宽景顶栏 `… R B WB · H J ACCENT · P PHOTO`、窄铭牌 `… C V 景深 · H J 聚光 · K 造型 · …`。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 `describe('galleryLights 展品聚光（阶段 AU）')` 6 条（77 → **83 通过**）——常量；`normalizeAccentPower`（非有限 / 越界 / 取整）；`stepAccentPower`（±10 与两端钳制）；`formatAccentPower` + `accentPowerLabel`（0/50/100/150/200）；`accentPointIntensity` + `accentConeIntensity`（0/50/100/110/150/200 → 0·9·18·19.8·27·36 与 0·0.075·0.15·0.165·0.225·0.3）；`formatAccentTag`（100 空串、150 → ` · ACCENT 150%`、0 → ` · ACCENT 0%`）；`applyWhiteBalance('#fff3da', …)`（6500 恒等 / 4500 `#ffedba` / 2500 `#ffe05a` / 4000 `#ffeaac` / 10000 `#ecf4ff`）。全套 `npm run test` 27 文件 **353 通过**。
- **无头验收（`.tmp/gallery-accent-au.mjs`，14/14 PASS，0 error；`screenshots/au-accent/report.json`）**：全景默认（面板 `{top 104, h 384, w 329}`，聚光行 4 个控件齐全，显示 `100%` / `标准`，探针 `__galleryAccent = 100`；`gal-accent` 唯一 PointLight @ `[0, 6.4, 6.3]`、i=18、`#fff3da`、distance 9.5 / decay 2；docking-collar 顶光光锥色 `#7fe9ff`、半径 2.05 / 高 8；6 盏全局灯 = studio 原色且强度 / 灯位与 AT 回归一致）→ 点 `−`×5 → 50% / 弱，i=9、色仍 `#fff3da`、位置不变，光锥 ∈ [0.76, 1.0]×0.075 → 键盘 `J`×10 → 150% / 强（i=27、光锥 ∈ [0.76, 1.0]×0.225），再 `H`×3 → 120% / 标准（i=21.6、光锥 ∈ [0.76, 1.0]×0.18）→ 点值复位 → 100% / 标准（i=18、光锥 ∈ [0.76, 1.0]×0.15）→ 上限钳制 `＋`×10 → 200%（再 ＋×2 仍 200%；显示 200% / 强；i=36、色 `#fff3da`；光锥 ∈ [0.76, 1.0]×0.3）→ 下限钳制 `−`×20 → 0%（再 −×2 仍 0%；显示 0% / 关；i=0、色仍 `#fff3da`、位置不变；光锥 opacity=0），点值复位 → 100% / i=18 → 切换展品（`→` / ArrowRight）→ accent 保持 150%，`gal-accent` 跟随新展品 engine-nozzle（世界 ≈ `[−0.761, 6.4, 5.747]`，±0.12；i=27、色 `#fff3da`），新展品顶光光锥色 `#ffb36b`，旧展品 docking-collar 不再有光锥、场景仍只有 1 个 `gal-accent` → 深链特写 `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&wb=4500&shaper=warm&shaperTemp=6500&shaperPower=120&accent=150&capture=1&nolock=1`：`accent = 150` / 显示 `150%` / `强`；`gal-accent` i=27、色 = `#fff3da` 经 4500K 白平衡 → `#ffedba`、位置 ≈ `[−0.470, 6.4, 4.853]`（±0.1）；光锥色 `#8fe3ff`；`gal-warm` 仍 `#fff7d5`；特写居中，顶栏提示含 `H J ACCENT`、铭牌含 `H J 聚光` → `P` 拍照：水印含 `· WARM 0° 120% 6500K · WB 4500K · ACCENT 150%`、控制条提示含 `H J 聚光` 与 `N M / Q E / S D / U I / T Y`；拍照态 `H` → 140%（i=25.2、水印 `· ACCENT 140%`、面板不渲染 accentText=null），`J` → 150% 复原（i=27、水印 `· ACCENT 150%`），导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**753,028 B**（> 100 KB）= `__galleryPhotoLast` → `ESC` 只退拍照（closeup=true / photo=false / accent=150 / 显示 150% / `gal-accent` i=27 仍 `#ffedba`、光锥仍 ∈ [0.76, 1.0]×0.225）→ 深链归一：`?accent=999` → 200% / 强 / i=36 / 光锥 ∈ [0.76, 1.0]×0.3；`?accent=-5` → 0% / 关 / i=0 / 光锥 opacity=0 → 深链容错：`?accent=abc` → 回退 100% / 标准 / i=18 / 光锥 ∈ [0.76, 1.0]×0.15 → 离馆清理：gallery（accent=150）点「✦ NASA 资产」切走后 `__galleryAccent` 为 `undefined`、相机 FOV 保持 50°（±0.2）、场景无 `gal-accent` 残留。
- **截图（`screenshots/au-accent/`，1600×900 JPEG q86；导出 PNG 同目录；平均亮度 / R/B 通道比 Pillow）**：`00-wide-default.jpg`（全景默认 · 100% 标准 · 对接环组件，223,554 B，luma 26.03，R/B 0.667）、`01-wide-accent50.jpg`（50% 弱，223,660 B，25.07，0.699）、`02-wide-accent200.jpg`（200% 上限 · 强，225,905 B，27.63，0.633）、`03-wide-accent0.jpg`（0% 关 · 仅 6 盏全局灯，222,572 B，24.33，0.728）、`04-closeup-noir-wb4500-accent150.jpg`（特写巡检 · 冷峻 · 暖补 6500K 120% · 白平衡 4500K · 聚光 150%，211,304 B，32.33，0.639）、`05-photo-noir-accent150.jpg`（拍照 2.35:1 · 水印带 `… WB 4500K · ACCENT 150%`，132,761 B，25.70，0.697）、`export-he3-cryo-tank-noir-azp30.png`（1600×681 导出成片，753,028 B，32.74，0.677）。
- **回归 / 门禁**：`npm run build` 0 错（`tsc -b && vite build`）；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 353 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张（gallery 基线随面板新增展品聚光行刷新：dHash `1393534bd4307030` → `1393134bd4307030`、luma 24.93 → 25.03、contrast 29.8 → 29.78、saturation 39.11 → 39.3）→ `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15、AR 15/15、AS 15/15、AT 14/14、AU 14/14 全部 PASS（AP 脚本的面板高断言已同步为 384、AQ 放宽到 404、AR 384、AS 394、AT 398；AU 无头首跑 13/14、次跑 12/14 的两处 FAIL 经核对均为脚本等待 / 容差问题、非功能缺陷：无头 SwiftShader 帧率低导致环形组阻尼收敛慢，已改 `waitAccentPos` 轮询 + 容差 0.12；切走 NASA 视图后旧展示馆子树约 2 s 才从场景移除，已改轮询等待 `gal-accent` 清零；修正后第 3 轮与门禁链内一次均 **14/14 PASS**）。22 步门禁链（`.tmp/run-au-gates.ps1`，03:03:45 → 03:46:25 约 43 分钟）全部 exit=0。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-accent-au.mjs                               # 14 项无头验收 + 6 张截图 + 导出 PNG（约 4 分钟：SwiftShader 慢帧）
node .tmp/gallery-wb-at.mjs                                   # 阶段 AT 回归（14 项；面板高断言已同步为 <= 398）
node .tmp/gallery-shaper-dist-as.mjs                          # 阶段 AS 回归（15 项；面板高断言已同步为 <= 394）
node .tmp/gallery-shaper-elev-ar.mjs                          # 阶段 AR 回归（15 项；面板高断言已同步为 <= 384）
node .tmp/gallery-shaper-aq.mjs                               # 阶段 AQ 回归（15 项；面板高断言已同步为 <= 404）
node .tmp/gallery-dof-ap.mjs                                  # 阶段 AP 回归（14 项；面板高断言已同步为 === 384）
node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs # 阶段 AO / AN 回归（11 / 10 项）
node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs  # 阶段 AM / AL 回归（11 / 10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs       # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs       # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 展示馆「展品聚光 · 独立色温 + 独立方位」（阶段 AV · 2026-12-20）

> 触发：阶段 AU 交付后用户「继续」。补齐阶段 AU「剩余差距」里的「无展品级独立色温 / 独立方位」：在阶段 AU 的**聚光强度倍率**（0%–200% 步长 10%）之上，给选中展品的近距聚光点光 `gal-accent` 再加两项**独立、无阻尼、即时生效**的控制——**聚光色温**（`0` = 预设暖白 `#fff3da`，与阶段 AU 逐位一致；`> 0` 取 2500–10000K 步长 500K，从预设首跳更冷 6500K / 更暖 3000K）与**聚光方位**（点光绕展品本地 Y 轴旋转，`0°` = 阶段 AU 灯位 `[0, 6.4, 0.8]`，±180° 步长 15° 回绕，轨道半径恒 0.8 m、高度恒 6.4 m）。点光最终色 = `applyWhiteBalance(temp > 0 ? kelvinToHex(temp) : '#fff3da', wb)`（先色温再全局白平衡；仍是白平衡作用下的第 7 盏灯）；**顶光光锥 `LightCone` 仍取展品主题色 `asset.color`、仍在轴心竖直向下**，不随色温 / 方位变化。面板在「✦ 展品聚光」行之后新增「✦ 聚光色温」「✦ 聚光方位」两行，键盘新增 Shift 组合 `⇧R` / `⇧B`（色温）与 `⇧H` / `⇧J`（方位），深链 `?accentTemp=` `?accentAz=`；拍照水印由单项 ` · ACCENT 150%` 升级为 `formatAccentSummary(pct, az, temp)`（三项全默认仍为空串，单开强度时与阶段 AU 逐字一致）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 聚光色温 | `kelvinToHex` 原色 | 再叠 4500K 白平衡（示例） | 显示 |
| --- | --- | --- | --- |
| **0（默认）** | **`#fff3da`**（预设暖白，不换算色温） | `#ffedba`（= 阶段 AU，逐位一致） | `预设` |
| 2500K（下限） | `#ff9f46` | `#ff9b3c` | `2500K` |
| 3000K（预设 → 更暖首跳） | `#ffb16e` | `#ffac5e` | `3000K` |
| 3500K | `#ffc18d` | `#ffbc78` | `3500K` |
| 4000K | `#ffcea6` | `#ffc98e` | `4000K` |
| 4500K | `#ffdabb` | `#ffd49f` | `4500K` |
| 5000K | `#ffe4ce` | `#ffdeb0` | `5000K` |
| 5500K | `#ffedde` | `#ffe7bd` | `5500K` |
| 6000K | `#fff6ed` | `#fff0ca` | `6000K` |
| 6500K（预设 → 更冷首跳） | `#fffefa` | `#fff7d5` | `6500K` |
| 7000K | `#f3f2ff` | `#ffecd9` | `7000K` |
| 7500K | `#e6ebff` | `#ffe5d9` | `7500K` |
| 8000K | `#dde6ff` | `#fbe0d9` | `8000K` |
| 8500K | `#d7e2ff` | `#f5dcd9` | `8500K` |
| 9000K | `#d2dfff` | `#efd9d9` | `9000K` |
| 9500K | `#cddcff` | `#e9d6d9` | `9500K` |
| 10000K（上限） | `#cadaff` | `#e6d4d9` | `10000K` |

| 聚光方位（步长 15°，±180° 回绕） | 点光本地坐标 `[x, 6.4, z]`（= `[0.8·sin az, 6.4, 0.8·cos az]`） | 世界坐标（选中 `docking-collar` 时 = 本地 + `[0, 0, 5.5]`） |
| --- | --- | --- |
| **0°（默认 = 阶段 AU 灯位）** | **`[0, 6.4, 0.8]`** | **`[0, 6.4, 6.3]`** |
| ±15° | `[±0.2071, 6.4, 0.7727]` | `[±0.2071, 6.4, 6.2727]` |
| ±30° | `[±0.4, 6.4, 0.6928]` | `[±0.4, 6.4, 6.1928]` |
| ±45° | `[±0.5657, 6.4, 0.5657]` | `[±0.5657, 6.4, 6.0657]` |
| ±60° | `[±0.6928, 6.4, 0.4]` | `[±0.6928, 6.4, 5.9]` |
| ±75° | `[±0.7727, 6.4, 0.2071]` | `[±0.7727, 6.4, 5.7071]` |
| ±90° | `[±0.8, 6.4, 0]` | `[±0.8, 6.4, 5.5]` |
| ±105° | `[±0.7727, 6.4, -0.2071]` | `[±0.7727, 6.4, 5.2929]` |
| ±120° | `[±0.6928, 6.4, -0.4]` | `[±0.6928, 6.4, 5.1]` |
| ±135° | `[±0.5657, 6.4, -0.5657]` | `[±0.5657, 6.4, 4.9343]` |
| ±150° | `[±0.4, 6.4, -0.6928]` | `[±0.4, 6.4, 4.8072]` |
| ±165° | `[±0.2071, 6.4, -0.7727]` | `[±0.2071, 6.4, 4.7273]` |
| 180°（±180 同一位置；−180 归一为 +180） | `[0, 6.4, -0.8]` | `[0, 6.4, 4.7]` |

> `+15°` 为顺时针（与方位环 / 造型方位同向）：`x = 0.8·sin(az)` 在 `+az` 时为正；位置保留 4 位小数、`-0` 归一为 `+0`。`az = 0°` 与阶段 AU 灯位 `[0, 6.4, 0.8]` 逐位一致。选中第 `idx` 件展品时，展示环把展品本地系绕 Y 旋转 `θ = −idx·72°`，故世界方位角 = `az − idx·72°`（例：`he3-cryo-tank` idx 2、`accentAz = 45°` → 世界角 `−99°` → `[-0.790, 6.4, 5.375]`）。

| 键位 / 入口 | 语义 | 说明 |
| --- | --- | --- |
| 面板「✦ 聚光色温」 | `gallery-accent-temp-dec`（−500K 更暖）/ `gallery-accent-temp-value`（显示 `预设` / `6500K`，点数值复位 0）/ `gallery-accent-temp-inc`（+500K 更冷）+ 右侧 `2500–10000K` | 位于「✦ 展品聚光」之后、「✦ 聚光方位」之前；值按钮 `w-[64px]`；从预设首次 − 跳 3000K、首次 ＋ 跳 6500K（与造型灯色温同口径） |
| 面板「✦ 聚光方位」 | `gallery-accent-az-dec`（−15° 逆时针）/ `gallery-accent-az-value`（显示 `0°` / `+30°` / `-45°`，点数值复位 0）/ `gallery-accent-az-inc`（+15° 顺时针）+ 右侧 `±180°` | 值按钮 `w-[58px]`；面板 1600×900 `{top 104, h 432, w 329}`（阶段 AU 384 → AV 432，+2 行 × 24；宽 329 不变） |
| 键盘 `⇧R` / `⇧B`（大写字母） | 聚光色温 −500K 更暖 / +500K 更冷（钳 [2500, 10000]） | `handleAccentKey` 的大写分支；宽景 / 特写 / 拍照态均生效；**必须排在 `handleShaperKey` / `handleWbKey` 之前**（后两者 `toLowerCase()` 会把 `⇧R` / `⇧B` 截走当全局白平衡） |
| 键盘 `⇧H` / `⇧J`（大写字母） | 聚光方位 −15° 逆时针 / +15° 顺时针（±180° 回绕：180 +15 → −165） | 同上；不影响强度与白平衡 |
| 键盘 `h` / `j`（小写，不变） | 聚光强度 −10% / +10%（0–200%） | 阶段 AU 语义原样保留 |
| 深链 `?accentTemp=` | 有限数 → `normalizeAccentTemp`（≤ 0 / 非有限 → 0；否则钳 [2500, 10000] 按 500 取整）；`99999` → 10000K、`-5` → 预设、`abc` 忽略 | 紧接 `?accent=` 解析之后 |
| 深链 `?accentAz=` | 有限数 → `normalizeAccentAz`（= `normalizeLightAz`，归一到 (−180, 180]）；`195` → −165°、`-180` → +180、`abc` 忽略 | 同上 |
| 水印 | `formatAccentSummary(pct, az, temp)`：三项全默认（100% / 0° / 预设）→ `''`；否则 ` · ACCENT ${p}%`，色温非预设再追加 ` ${k}K`，方位非 0° 再追加 ` AZ${formatLightAz(a)}` | 顺序 强度 → 色温 → 方位；单开强度 ` · ACCENT 150%` 与阶段 AU `formatAccentTag` 逐字一致；例 ` · ACCENT 150% 5000K AZ+45°`、` · ACCENT 100% 4500K`、` · ACCENT 100% AZ+30°` |
| 探针 | `__galleryAccent`（number，原）、`__galleryAccentTemp`（number）、`__galleryAccentAz`（number） | 离馆 cleanup 一并 `delete` |
| 提示语 4 处 | 拍照控制条 `… C V 景深 · H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温 · K 造型 · N M / Q E / S D / U I / T Y`；特写顶栏 `… C V DOF · H J ACCENT · ⇧H ⇧J AZ · ⇧R ⇧B TEMP · K SHAPE N M / Q E / S D / U I / T Y · L LIGHT · P PHOTO · F / ESC EXIT`；宽景顶栏 `… R B WB · H J ACCENT · ⇧H ⇧J AZ · ⇧R ⇧B TEMP · P PHOTO`；窄铭牌 `… C V 景深 · H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温 · K 造型 · N M 造型方位 · …` | 旧子串 `/H J ACCENT/`、`/H J 聚光/`、`/N M \/ Q E \/ S D \/ U I \/ T Y/` 全部保留 |

- **`src/three/gallery-lights.ts`**：末尾追加「阶段 AV」段——常量 `GALLERY_ACCENT_TEMP_DEFAULT = 0`、`_MIN = 2500`、`_MAX = 10000`、`_STEP = 500`、`_FIRST_UP = 6500`、`_FIRST_DOWN = 3000`、`GALLERY_ACCENT_AZ_DEFAULT = 0`、`_AZ_STEP = 15`、`GALLERY_ACCENT_BASE_COLOR = '#fff3da'`、`GALLERY_ACCENT_ORBIT_RADIUS = 0.8`、`GALLERY_ACCENT_HEIGHT = 6.4`。函数：`normalizeAccentTemp(k)`（非有限或 ≤ 0 → 0；否则钳 [2500, 10000] 按 500 取整）、`stepAccentTemp(cur, dir)`（±500K；预设下 dir > 0 → 6500 / dir < 0 → 3000）、`formatAccentTemp(k)`（0 → `预设`，否则 `6500K`）、`normalizeAccentAz(deg)`（= `normalizeLightAz`）、`stepAccentAz(cur, dir)`（±15° 回绕）、`formatAccentAz(deg)`（= `formatLightAz`）、`accentAzimuthPosition(az)`（`R_y(az)·[0, 0, 0.8]` → `[0.8·sin, 6.4, 0.8·cos]`，4 位小数、`-0` → `0`）、`accentEffectiveColor(temp, wb)`（`applyWhiteBalance(temp > 0 ? kelvinToHex(temp) : '#fff3da', wb)`）、`formatAccentSummary(pct, az, temp)`（三项全默认空串；强度 → 色温 → 方位）。`formatAccentTag(pct)` 保留不动（阶段 AU 单测继续覆盖）。
- **`src/three/ModelGallery.tsx`**：`ExhibitAccent({ power, wb, color, temp, az })` → 点光 `position={accentAzimuthPosition(az)}`、`color={accentEffectiveColor(temp, wb)}`（强度仍 `accentPointIntensity(power)`、`distance 9.5`、`decay 2`）；`LightCone` 行不变（轴心 `[0, 8.6, 0]`、高 8.0、底半径 2.05、色 = `asset.color`、强度 `accentConeIntensity(power)`）。`Exhibit` 新增 `accentTemp = GALLERY_ACCENT_TEMP_DEFAULT` / `accentAz = GALLERY_ACCENT_AZ_DEFAULT` props → `<ExhibitAccent power={accentPower} wb={accentWb} temp={accentTemp} az={accentAz} color={asset.color} />`；`ModelGallery` 新增 `accentTemp` / `accentAz` props 并透传。
- **`src/App.tsx`**：import `GALLERY_ACCENT_AZ_DEFAULT`、`GALLERY_ACCENT_TEMP_DEFAULT`、`normalizeAccentAz`、`normalizeAccentTemp`；state `galleryAccentTemp`（默认 `GALLERY_ACCENT_TEMP_DEFAULT`）、`galleryAccentAz`（默认 `GALLERY_ACCENT_AZ_DEFAULT`）；深链 `?accentTemp=` / `?accentAz=` 解析（`trim() !== '' && Number.isFinite` → 归一，放在 `?accent=` 之后）；`<ModelGallery … accentTemp={galleryAccentTemp} accentAz={galleryAccentAz} />`、`<GalleryUI … accentTemp={galleryAccentTemp} onAccentTemp={setGalleryAccentTemp} accentAz={galleryAccentAz} onAccentAz={setGalleryAccentAz} />`。
- **`src/ui/GalleryUI.tsx`**：imports 增加 `GALLERY_ACCENT_AZ_DEFAULT`、`GALLERY_ACCENT_TEMP_DEFAULT / _MAX / _MIN`、`formatAccentAz`、`formatAccentSummary`、`formatAccentTemp`、`stepAccentAz`、`stepAccentTemp`（移除不再使用的 `formatAccentTag`）；props 增加 `accentTemp / onAccentTemp / accentAz / onAccentAz`；`watermarkLine2` 末尾 `${formatWbTag(wb)}${formatAccentTag(accent)}` → `${formatWbTag(wb)}${formatAccentSummary(accent, accentAz, accentTemp)}`；探针新增 `__galleryAccentTemp` / `__galleryAccentAz`（写入 + cleanup + 依赖数组）；`handleAccentKey(key)` 改为大写分支 `'H'/'J'` → `onAccentAz(stepAccentAz(accentAz, ±1))`、`'R'/'B'` → `onAccentTemp(stepAccentTemp(accentTemp, B ? +1 : −1))`、小写 `'h'/'j'` → 原强度；拍照态与常规态两处键盘处理均把 `handleAccentKey` 提到 `handleShaperKey` / `handleWbKey` 之前；灯光面板在「✦ 展品聚光」行后插入「✦ 聚光色温」「✦ 聚光方位」两行（共 6 个新 testid）；提示语 4 处追加 `⇧H ⇧J 方位/⇧H ⇧J AZ` 与 `⇧R ⇧B 色温/⇧R ⇧B TEMP`。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 `describe('galleryLights 展品聚光 · 独立色温 + 独立方位（阶段 AV）')` 8 条（83 → **91 通过**）——常量口径；`normalizeAccentTemp`（≤ 0 / 非有限 / 越界 / 取整）；`stepAccentTemp`（首跳、步进、两端钳制、NaN、步数守恒）；`formatAccentTemp`；`normalizeAccentAz` + `stepAccentAz` + `formatAccentAz`（回绕、24 步归零、带符号显示）；`accentAzimuthPosition`（0° / ±15° / ±30° / 45° / 90° / 180° / ±90° / 360° / 195°；`-0` 归一 `+0`；全周 24 档水平半径恒 0.8、高恒 6.4）；`accentEffectiveColor`（temp 0 与阶段 AU 逐位一致；2500–10000K 全 16 档与 `kelvinToHex` 对拍；色温 × 白平衡叠加：6500×4500 `#fff7d5`、5000×4500 `#ffdeb0`、4000×4500 `#ffc98e`）；`formatAccentSummary`（默认空串、单项、组合顺序、单开强度与 `formatAccentTag` 逐字一致）。全套 `npm run test` 27 文件 **361 通过**。
- **无头验收（`.tmp/gallery-accent-av.mjs`，13/13 PASS，0 error；`screenshots/av-accent/report.json`）**：全景默认（面板 `{top 104, h 432, w 329}`，两行新控件 6 个 testid 齐全，显示 `预设` / `0°`，探针 `__galleryAccent = 100` / `__galleryAccentTemp = 0` / `__galleryAccentAz = 0`；`gal-accent` 唯一 PointLight @ `[0, 6.4, 6.3]`、i=18、`#fff3da`、distance 9.5 / decay 2；docking-collar 顶光光锥 ∈ [0.76, 1.0]×0.15、色 `#7fe9ff`、轴心 `[0, 4.6, 5.5]`（LightCone mesh 位于 `8.6 − 8/2`）；6 盏全局灯 = studio 原色且强度 / 灯位与阶段 AT 回归一致）→ **色温按钮与钳制**：`＋` → 6500K / `#fffefa`，值复位 → 预设 `#fff3da`，`−` → 3000K / `#ffb16e`，`−`×6 → 2500K / `#ff9f46`（再 −×2 仍 2500K），值复位 → 预设，`＋`×8 → 10000K / `#cadaff`（再 ＋×2 仍 10000K），值复位 → 预设；全程强度 18、灯位 `[0, 6.4, 6.3]`、光锥 `#7fe9ff` ∈ [0.76, 1.0]×0.15 且轴心不变 → **色温键盘 `⇧B` / `⇧R`**：预设 `⇧B` → 6500K，`⇧B` → 7000K / `#f3f2ff`，`⇧R` → 6500K，`⇧R` → 6000K / `#fff6ed`，预设下 `⇧R` → 3000K / `#ffb16e`；全程 `__galleryWb = 6500`、6 盏灯仍 studio 原色（`⇧B` 未被全局白平衡截走）、强度 100% / 方位 0° 不变 → **方位按钮与回绕**：`＋` → +15°（`[0.207, 6.4, 6.273]`），`＋`×5 → +90°（`[0.8, 6.4, 5.5]`），`＋`×6 → +180°（`[0, 6.4, 4.7]`），再 `＋` → −165° 回绕（`[-0.207, 6.4, 4.727]`），值复位 → 0°（`[0, 6.4, 6.3]`）；光锥色 / 不透明度 / 轴心不变 → **方位键盘 `⇧J` / `⇧H`**：0 → +15° → +30°（`[0.4, 6.4, 6.193]`）→ +15° → 0° → −15°（`[-0.207, 6.4, 6.273]`），强度仍 100% / i=18、色温预设、白平衡 6500K，值复位 → 0° → **组合**（150% + 4500K + +30°）：显示 `150%` / `4500K` / `+30°`，`gal-accent` i=27、`#ffdabb`、`[0.4, 6.4, 6.193]`；光锥 ∈ [0.76, 1.0]×0.225、`#7fe9ff`、轴心不变 → **深链特写** `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&wb=4500&shaper=warm&shaperTemp=6500&shaperPower=120&accent=150&accentTemp=5000&accentAz=45&capture=1&nolock=1`：`150%` / `5000K` / `+45°`（探针 150 / 5000 / 45），`gal-accent` i=27、色 = 5000K 色温 `#ffe4ce` 再叠 4500K 白平衡 → `#ffdeb0`、世界 ≈ `[-0.790, 6.4, 5.375]`；光锥 `#8fe3ff` ∈ [0.76, 1.0]×0.225 在轴心；`gal-warm` 仍 `#fff7d5`（AT 回归）；特写居中，顶栏含 `⇧H ⇧J AZ` / `⇧R ⇧B TEMP`、铭牌含 `⇧H ⇧J 方位` / `⇧R ⇧B 色温` / `N M 造型方位` / `S D 造型距离` → **拍照模式**：水印含 `· WARM 0° 120% 6500K · WB 4500K · ACCENT 150% 5000K AZ+45°`，控制条提示含 `H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温` 与 `N M / Q E / S D / U I / T Y`；拍照态 `⇧B` → 5500K（`#ffe7bd`、水印 `ACCENT 150% 5500K AZ+45°`），`⇧J` → +60°（水印 `ACCENT 150% 5500K AZ+60°`、世界 `[-0.796, 6.4, 5.584]`），`⇧R` → 5000K，`⇧H` → +45°（#ffdeb0、水印 `ACCENT 150% 5000K AZ+45°`），`j` → 160%（i=28.8、水印 `ACCENT 160% 5000K AZ+45°`），`h` → 150%（i=27）；拍照态面板不渲染（`accentText` / `tempText` / `azText` = null）→ **拍照导出** `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**748,760 B**（> 100 KB）= `__galleryPhotoLast` → `ESC` 只退拍照（closeup=true / photo=false / 150% / 5000K / +45°，`gal-accent` i=27 仍 `#ffdeb0`、光锥 ∈ [0.76, 1.0]×0.225）→ **深链归一与容错**：`?accentTemp=99999&accentAz=195` → 10000K / `#cadaff` / −165°（`[-0.207, 6.4, 4.727]`，显示 `10000K` / `-165°`）；`?accentTemp=-5&accentAz=abc` → 预设 `#fff3da` / 0°；`?accentTemp=abc&accentAz=abc` → 预设 / 0° → **离馆清理**：gallery（`accentTemp=4500&accentAz=30`：4500K / `#ffdabb` / `[0.4, 6.4, 6.193]`）点「✦ NASA 资产」切走后 `__galleryAccentTemp` / `__galleryAccentAz` 探针为 `undefined`、相机 FOV 保持 50°（±0.2）、场景无 `gal-accent` 残留 → 控制台 0 error。
- **截图（`screenshots/av-accent/`，1600×900 JPEG q86；导出 PNG 同目录；平均亮度 / R/B 通道比 Pillow）**：`00-wide-default.jpg`（全景默认 · 100% / 预设 / 0° · 对接环组件，228,600 B，luma 25.68，R/B 0.680）、`01-wide-temp6500.jpg`（聚光色温 6500K · 中性白 `#fffefa`，228,870 B，26.00，0.671）、`02-wide-accent150-temp4500-az30.jpg`（组合 150% + 4500K + 方位 +30°，231,324 B，27.51，0.638）、`03-closeup-noir-wb4500-accent150-temp5000-az45.jpg`（特写巡检 · 冷峻 · 暖补 6500K 120% · 白平衡 4500K · 聚光 150% 5000K AZ+45°，217,836 B，32.36，0.639）、`04-photo-noir-accent150-temp5500-az60.jpg`（拍照 2.35:1 · 水印带 `… WB 4500K · ACCENT 150% 5500K AZ+60°`，134,677 B，26.62，0.678）、`export-he3-cryo-tank-noir-t5000-azp45.png`（1600×681 导出成片，748,760 B，31.94，0.687）。
- **回归 / 门禁**：`npm run build` 0 错（`tsc -b && vite build`）；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 361 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张（gallery 基线随面板新增聚光色温 / 聚光方位两行刷新：dHash `1393134bd4307030` → `1693134bd4307030`、luma 25.03 → 25.08、contrast 29.78 → 29.74、saturation 39.3 → 39.33）→ `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15、AR 15/15、AS 15/15、AT 14/14、AU 14/14、AV 13/13 全部 PASS（AP 脚本的面板高断言已同步为 432、AQ 放宽到 452、AR 432、AS 442、AT 446；AU 脚本同步为 432；AV 自测 13/13 一次通过，仅首跑时发现无头脚本把顶光光锥 mesh 世界高度误写为 8.6（实为 `8.6 − 8/2 = 4.6`）导致 3 项轴心断言 FAIL，修正锚点后重跑 13/13 + 门禁链内一次 13/13 PASS）。23 步门禁链（`.tmp/run-av-gates.ps1`，04:00:41 → 04:45:18 约 45 分钟）全部 exit=0。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`（另同步 `.tmp/` 历史无头脚本的面板高断言：AP `=== 432`、AQ `<= 452`、AR `<= 432`、AS `<= 442`、AT `<= 446`、AU `=== 432`）；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-accent-av.mjs                               # 13 项无头验收 + 5 张截图 + 导出 PNG（约 6 分钟：SwiftShader 慢帧）
node .tmp/gallery-accent-au.mjs                               # 阶段 AU 回归（14 项；面板高断言已同步为 === 432）
node .tmp/gallery-wb-at.mjs                                   # 阶段 AT 回归（14 项；面板高断言已同步为 <= 446）
node .tmp/gallery-shaper-dist-as.mjs                          # 阶段 AS 回归（15 项；面板高断言已同步为 <= 442）
node .tmp/gallery-shaper-elev-ar.mjs                          # 阶段 AR 回归（15 项；面板高断言已同步为 <= 432）
node .tmp/gallery-shaper-aq.mjs                               # 阶段 AQ 回归（15 项；面板高断言已同步为 <= 452）
node .tmp/gallery-dof-ap.mjs                                  # 阶段 AP 回归（14 项；面板高断言已同步为 === 432）
node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs # 阶段 AO / AN 回归（11 / 10 项）
node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs  # 阶段 AM / AL 回归（11 / 10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs       # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs       # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 展示馆「主光阴影 · 柔化 + 接触硬化」（阶段 AW · 2026-12-20）

> 触发：阶段 AV 交付后用户「继续」。补齐阶段 AV「剩余差距」里的「无阴影软硬度控制（软阴影 / 接触硬化）」：在阶段 AV 的 6 盏全局灯 + 展品聚光之上，给展示馆主光 `gal-key` 的 PCF 阴影加**柔化倍率**，并把 6 盏全局灯里的顶部点光 `gal-top`（`[0, 8.5, 0]`）当作**第二投影源**做「接触硬化」近似（软阴影 + 贴地硬接触暗部）。两项都是**独立、无阻尼、即时生效**的控制，默认值 = 阶段 AV 阴影状态（逐位一致，不重编译材质 / 不重建 shadow map）：
>
> - **阴影柔化 `soft`（%，0–800 步长 25，默认 100）**：主光 `gal-key.shadow.radius = 1.00 × soft / 100`（0 → 0.00 硬边；100 → 1.00 = three 默认；400 → 4.00；800 → 8.00）。`Canvas shadows="percentage"` → `THREE.PCFShadowMap`，r186 的 PCF 用 5-tap Vogel 盘、半径 = `shadowRadius × texelSize.x`（2048² 覆盖 ±9 m → 1 texel ≈ 8.8 mm，800% ≈ ±7 cm 半影）；`WebGLLights` 每帧读 `shadow.radius` → uniform，只写属性即生效。
> - **接触硬化 `contact`（%，0–100 步长 10，默认 0 = 关）**：`contact > 0` 时 `gal-top.castShadow = true`（Cube 阴影 **1024²**、PCF `radius 2`、`near 0.5 / far 22 / bias −0.002 / normalBias 0.03`），阴影浓度 `gal-top.shadow.intensity = contact / 100`（three `getPointShadow` 末尾 `mix(1.0, shadow, shadowIntensity)`）。顶光自上方投影 → 展品把手 / 支腿 / 底座贴地处出现清晰的接触暗部（近接触处硬），与主光柔化后的软阴影叠加即「软阴影 + 接触硬化」。`contact = 0` 时 `castShadow = false` → 不分配 Cube 阴影、材质不编译点光阴影分支（阶段 AV 默认像素结果逐位一致）。
>
> 不新增第 8 盏灯、不改 `shadowMap.type`、不加全局着色器补丁（拒绝 drei `SoftShadows` / PCSS：编译期常量 + 全场景重编译，SwiftShader 下过慢且会破坏 6 灯回归）；不改任何灯的颜色 / 强度 / 灯位，不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 阴影柔化（步长 25%） | `gal-key.shadow.radius` | 面板 label | 观感 |
| --- | --- | --- | --- |
| **0%（下限）** | **0.00** | `硬边` | 单 texel 硬切阴影（无半影） |
| 25% | 0.25 | `偏硬` | 轻微半影 |
| 50% | 0.50 | `偏硬` | 半影 ≈ ±4 mm |
| 75% | 0.75 | `偏硬` | 半影 ≈ ±7 mm |
| **100%（默认 = 阶段 AV）** | **1.00**（= three 默认） | `默认` | 半影 ≈ ±9 mm（1 texel） |
| 125% | 1.25 | `柔和` | 半影 ≈ ±11 mm |
| 200% | 2.00 | `柔和` | 半影 ≈ ±18 mm |
| 400% | 4.00 | `柔和` | 半影 ≈ ±35 mm |
| 800%（上限） | 8.00 | `柔和` | 半影 ≈ ±70 mm（展品自阴影明显发虚） |

| 接触硬化（步长 10%） | `gal-top.castShadow` | `gal-top.shadow.intensity` | 面板 label |
| --- | --- | --- | --- |
| **0%（默认 = 阶段 AV）** | **`false`**（不分配 Cube 阴影） | **0.00** | `关` |
| 10% | `true`（Cube 1024² · radius 2 · near 0.5 / far 22 / bias −0.002 / normalBias 0.03） | 0.10 | `轻` |
| 20% / 30% / 40% | `true` | 0.20 / 0.30 / 0.40 | `轻` |
| 50% / 60% / 70% / 80% | `true` | 0.50 / 0.60 / 0.70 / 0.80 | `中` |
| 90% / 100%（上限） | `true` | 0.90 / 1.00 | `强` |

| 键位 / 入口 | 语义 | 说明 |
| --- | --- | --- |
| 面板「✦ 阴影柔化」 | `gallery-shadow-soft-dec`（−25% 更硬）/ `gallery-shadow-soft-value`（显示 `100%`，点数值复位 100）/ `gallery-shadow-soft-inc`（+25% 更柔）+ 右侧 `gallery-shadow-soft-label`（`硬边` / `偏硬` / `默认` / `柔和`）与范围 `0–800%` | 位于「✦ 聚光方位」之后、「✦ 接触硬化」之前；值按钮 `w-[58px]`；面板 1600×900 `{top 104, h 480, w 329}`（阶段 AV 432 → AW 480，+2 行 × 24；宽 329 不变） |
| 面板「✦ 接触硬化」 | `gallery-shadow-contact-dec`（−10% 更淡）/ `gallery-shadow-contact-value`（显示 `0%`，点数值复位 0）/ `gallery-shadow-contact-inc`（+10% 更浓）+ 右侧 `gallery-shadow-contact-label`（`关` / `轻` / `中` / `强`）与范围 `0–100%` | 值按钮 `w-[58px]` |
| 键盘 `a` / `o`（小写字母） | 阴影柔化 −25% 更硬 / +25% 更柔（0–800 钳制） | `handleShadowKey` 的小写分支；宽景 / 特写 / 拍照态均生效 |
| 键盘 `⇧A` / `⇧O`（大写字母） | 接触硬化 −10% 更淡 / +10% 更浓（0–100 钳制，0 → `castShadow = false`） | `handleShadowKey` 的大写分支；排在 `handleAccentKey` 之后、`handleShaperKey` 之前（大写 `A` / `O` 不与 ⇧R⇧B / ⇧H⇧J / ⇧Q⇧E 冲突） |
| 深链 `?shadowSoft=` | 有限数 → `normalizeShadowSoft`（钳 [0, 800] 按 25 取整）；`99999` → 800、`-50` → 0、`113` → 125、`abc` 忽略 → 默认 100 | 紧接 `?accentAz=` 解析之后 |
| 深链 `?shadowContact=` | 有限数 → `normalizeShadowContact`（钳 [0, 100] 按 10 取整）；`999` → 100、`-5` → 0、`45` → 50、`abc` 忽略 → 默认 0 | 同上 |
| 水印 | `formatShadowSummary(soft, contact)`：两项全默认（100% / 0%）→ `''`；否则柔化非 100% 追加 ` · SHADOW <pct>%`，接触非 0% 追加 ` · CONTACT <pct>%` | 顺序 柔化 → 接触；接在阶段 AV `formatAccentSummary` 之后，例 ` · SHADOW 400%`、` · CONTACT 60%`、` · SHADOW 750% · CONTACT 90%`；全默认时与阶段 AV 水印逐字一致 |
| 探针 | `__galleryShadowSoft`（number）、`__galleryShadowContact`（number） | 离馆 cleanup 一并 `delete` |
| 提示语 4 处 | 拍照控制条 `… ⇧R ⇧B 色温 · A O 柔化 · ⇧A ⇧O 接触 · K 造型 · N M / Q E / S D / U I / T Y`；特写顶栏 `… ⇧R ⇧B TEMP · A O SHADOW · ⇧A ⇧O CONTACT · K SHAPE N M / Q E / S D / U I / T Y · L LIGHT · P PHOTO · F / ESC EXIT`；宽景顶栏 `… ⇧R ⇧B TEMP · A O SHADOW · ⇧A ⇧O CONTACT · P PHOTO`；窄铭牌 `… ⇧R ⇧B 色温 · A O 柔化 · ⇧A ⇧O 接触 · K 造型 · N M 造型方位 · …` | 旧子串 `/H J ACCENT/`、`/⇧H ⇧J AZ/`、`/⇧R ⇧B TEMP/`、`/H J 聚光/`、`/⇧H ⇧J 方位/`、`/⇧R ⇧B 色温/`、`/N M \/ Q E \/ S D \/ U I \/ T Y/`、`/N M 造型方位/`、`/S D 造型距离/` 全部保留 |

- **`src/three/gallery-lights.ts`**：末尾追加「阶段 AW」段——常量 `GALLERY_SHADOW_SOFT_DEFAULT = 100`、`_MIN = 0`、`_MAX = 800`、`_STEP = 25`、`GALLERY_SHADOW_RADIUS_BASE = 1`、`GALLERY_CONTACT_DEFAULT = 0`、`_MIN = 0`、`_MAX = 100`、`_STEP = 10`、`GALLERY_CONTACT_SHADOW_RADIUS = 2`、`GALLERY_CONTACT_SHADOW_MAPSIZE = 1024`。函数：`normalizeShadowSoft(pct)`（非有限 → 100；钳 [0, 800] 按 25 取整）、`stepShadowSoft(cur, dir)`（±25，两端钳制）、`formatShadowSoft(pct)`（`100%`）、`shadowSoftLabel(pct)`（0 `硬边` / 25–75 `偏硬` / 100 `默认` / ≥125 `柔和`）、`galleryShadowRadius(pct)`（`round(1 × soft / 100, 2)` → 0 → 0.00、25 → 0.25、100 → 1.00、400 → 4.00、800 → 8.00）、`normalizeShadowContact(pct)`（非有限 → 0；钳 [0, 100] 按 10 取整）、`stepShadowContact(cur, dir)`（±10，两端钳制）、`formatShadowContact(pct)`（`0%`）、`shadowContactLabel(pct)`（0 `关` / ≤40 `轻` / ≤80 `中` / ≥90 `强`）、`shadowContactIntensity(pct)`（`round(pct / 100, 2)`）、`formatShadowSummary(soft, contact)`（两项全默认空串；柔化 → 接触）。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 props `shadowSoft = GALLERY_SHADOW_SOFT_DEFAULT` / `shadowContact = GALLERY_CONTACT_DEFAULT`；`useFrame` 末尾（fov 块之后）追加 `key.current.shadow.radius = galleryShadowRadius(shadowSoft)` 与 `top.current.shadow.intensity = shadowContactIntensity(shadowContact)`；`gal-top` JSX 新增 `castShadow={normalizeShadowContact(shadowContact) > 0}`、`shadow-mapSize-width/height={GALLERY_CONTACT_SHADOW_MAPSIZE}`、`shadow-camera-near={0.5}`、`shadow-camera-far={22}`、`shadow-radius={GALLERY_CONTACT_SHADOW_RADIUS}`、`shadow-bias={-0.002}`、`shadow-normalBias={0.03}`；`ModelGallery` 新增 `shadowSoft` / `shadowContact` props 并透传。
- **`src/App.tsx`**：import `GALLERY_CONTACT_DEFAULT`、`GALLERY_SHADOW_SOFT_DEFAULT`、`normalizeShadowContact`、`normalizeShadowSoft`；state `galleryShadowSoft`（默认 100）、`galleryShadowContact`（默认 0）；深链 `?shadowSoft=` / `?shadowContact=` 解析（`trim() !== '' && Number.isFinite` → 归一，放在 `?accentAz=` 之后）；`<ModelGallery … shadowSoft={galleryShadowSoft} shadowContact={galleryShadowContact} />`、`<GalleryUI … shadowSoft={galleryShadowSoft} onShadowSoft={setGalleryShadowSoft} shadowContact={galleryShadowContact} onShadowContact={setGalleryShadowContact} />`。
- **`src/ui/GalleryUI.tsx`**：imports 增加 `GALLERY_CONTACT_DEFAULT / _MAX / _MIN`、`GALLERY_SHADOW_SOFT_DEFAULT / _MAX / _MIN`、`formatShadowContact`、`formatShadowSoft`、`formatShadowSummary`、`shadowContactLabel`、`shadowSoftLabel`、`stepShadowContact`、`stepShadowSoft`；props 增加 4 项；`watermarkLine2` 末尾追加 `${formatShadowSummary(shadowSoft, shadowContact)}`；探针新增 `__galleryShadowSoft` / `__galleryShadowContact`（写入 + cleanup + 依赖数组）；新增 `handleShadowKey(key)`（`'A'/'O'` 大写 → 接触 ∓10%；`'a'/'o'` 小写 → 柔化 ∓25%），拍照态与常规态两处键盘处理都在 `handleAccentKey` 之后、`handleShaperKey` 之前调用；灯光面板在「✦ 聚光方位」行后插入「✦ 阴影柔化」「✦ 接触硬化」两行（8 个新 testid）；提示语 4 处追加 `A O 柔化 · ⇧A ⇧O 接触` / `A O SHADOW · ⇧A ⇧O CONTACT`。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 `describe('galleryLights 主光阴影 · 柔化（软阴影）+ 接触硬化（阶段 AW）')` 8 条（91 → **99 通过**）——常量口径；`normalizeShadowSoft`（默认 / 非有限 / 越界钳制 / 25 取整）；`stepShadowSoft`（±25、两端钳制、NaN、往返）；`formatShadowSoft` + `shadowSoftLabel`（0/25/50/75/100/125/400/800）；`galleryShadowRadius`（0 → 0、25 → 0.25、100 → 1、400 → 4、800 → 8、越界 / 非有限归一）；`normalizeShadowContact` + `stepShadowContact`；`formatShadowContact` + `shadowContactLabel` + `shadowContactIntensity`（0 → 0、10 → 0.1、45 → 0.5、100 → 1）；`formatShadowSummary`（全默认空串、仅柔化、仅接触、组合顺序、× 水印与前两项拼接）。全套 `npm run test` 27 文件 **369 通过**。
- **无头验收（`.tmp/gallery-shadow-aw.mjs`，13/13 PASS，0 error；`screenshots/aw-shadow/report.json`）**：全景默认（面板 `{top 104, h 480, w 329}`，两行新控件 8 个 testid 齐全，显示 `100%` `默认` / `0%` `关`，探针 `__galleryShadowSoft = 100` / `__galleryShadowContact = 0`；`gal-key` 阴影 `castShadow=true / radius=1 / intensity=1 / mapSize 2048² / 有 map`；`gal-top` 阴影 `castShadow=false / radius=2 / intensity=0 / mapSize 1024² / 无 map（未分配）/ near 0.5 / far 22 / bias −0.002 / normalBias 0.03`；6 盏全局灯 = studio 原色 + 强度 + 灯位回归；白平衡 6500K / 聚光 100% / i=18 `#fff3da` / 光锥 ∈ [0.76, 1.0]×0.15 回归）→ **柔化按钮与钳制**：`＋` → 125% / `1.25`，`＋`×3 → 200% / `2.00`，值复位 → 100% / `默认` / `1.00`，`−` → 75% / `偏硬` / `0.75`，`−`×3 → 0% / `硬边` / `0.00`（再 − 仍 0），值复位 → 100%，`＋`×28 → 800% / `柔和` / `8.00`（再 ＋×2 仍 800，`01-wide-soft800.jpg`），值复位 → 100%；全程接触 0%（`castShadow=false / intensity=0`）、`gal-key.shadow.intensity` 仍 1 → **柔化键盘 `a` / `o`**：`o` → 125% / `1.25`，`o` → 150% / `1.50`，`a` → 125%，`a` → 100% / `1.00`，`a` → 75% / `偏硬` / `0.75`，`a` → 50% / `0.50`，值复位 → 100%；全程 `wb=6500`、`accent=100`、6 盏灯 studio 原色、接触 0% → **接触按钮与钳制**：`＋` → 10% / `轻` / `castShadow=true` / Cube map 已分配 / `0.1` / `radius 2`，`＋`×4 → 50% / `中` / `0.5`，`＋`×5 → 100% / `强` / `1.0`（再 ＋ 仍 100，`02-wide-contact100.jpg`），`−` → 90% / `强` / `0.9`，值复位 → 0% / `关` / `castShadow=false` / `0`（再 − 仍 0）；全程柔化 100% / `gal-key.radius=1` → **接触键盘 `⇧A` / `⇧O`**：`⇧O` → 10% / `0.1`，`⇧O` → 20% / `0.2`，`⇧A` → 10% / `0.1`，`⇧A` → 0% / `castShadow=false` / `0`，再 `⇧A` 仍 0% → **组合**（柔化 400% + 接触 60%）：显示 `400%` `柔和` / `60%` `中`，探针 400 / 60；`gal-key` radius `4.00`（intensity 1）；`gal-top` `castShadow=true / intensity=0.6 / radius=2 / 1024²`；复位 → 100% / 0%（`radius 1` / `castShadow false` / `intensity 0`）→ **深链特写** `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&wb=4500&shaper=warm&shaperTemp=6500&shaperPower=120&accent=150&accentTemp=5000&accentAz=45&shadowSoft=800&shadowContact=100&capture=1&nolock=1`：`800%` / `100%`，`gal-key` radius `8.00`，`gal-top` `castShadow=true / intensity=1`，`gal-accent` i=27 / `#ffdeb0` / `[-0.790, 6.4, 5.375]`、光锥 `#8fe3ff` ∈ [0.76, 1.0]×0.225、特写居中；顶栏含 `A O SHADOW` / `⇧A ⇧O CONTACT`、铭牌含 `A O 柔化` / `⇧A ⇧O 接触` → **拍照模式**：水印含 `· ACCENT 150% 5000K AZ+45° · SHADOW 800% · CONTACT 100%`，控制条提示含 `A O 柔化 · ⇧A ⇧O 接触`；`a` → 775%（`7.75`、`SHADOW 775%`）→ `a` → 750%（`7.50`、`SHADOW 750% · CONTACT 100%`）；`⇧A` → 90%（`0.9`、`CONTACT 90%`）→ `⇧A` → 80%（`0.8`、`CONTACT 80%`）→ `⇧O` → 90%；`o` → 775% → `a` → 750%（`04-photo-noir-soft750-contact90.jpg`）；拍照态面板不渲染（`softText` / `contactText` = null）→ **拍照导出** `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**760,635 B**（> 100 KB）= `__galleryPhotoLast`（水印含 `SHADOW 750%` `CONTACT 90%`）→ `ESC` 只退拍照（closeup=true / photo=false / 750% `柔和` / 90% `强`；`gal-key.radius=7.5`；`gal-top intensity=0.9 castShadow=true`；`gal-accent` 150% / 5000K / +45° 仍 `#ffdeb0` / i=27）→ **深链归一与容错**：`?shadowSoft=99999&shadowContact=999` → 800% 柔和 / 100% 强（radius 8 / intensity 1 / castShadow true / Cube map 1024²）；`?shadowSoft=-50&shadowContact=-5` → 0% 硬边 / 0% 关（radius 0 / castShadow false）；`?shadowSoft=abc&shadowContact=abc` → 100% 默认 / 0% 关（radius 1 / castShadow false）；`?shadowSoft=113&shadowContact=45` → 125% 柔和 / 50% 中（radius 1.25 / intensity 0.5）；面板高均 480 → **离馆清理**：gallery（`shadowSoft=400&shadowContact=60`）点「✦ NASA 资产」切走后 `__galleryShadowSoft` / `__galleryShadowContact` 探针为 `undefined`、相机 FOV 保持 50°（±0.2）、场景无 `gal-key` / `gal-top` 残留 → 控制台 0 error。
- **截图（`screenshots/aw-shadow/`，1600×900 JPEG q86；导出 PNG 同目录；平均亮度 / 对比度 / R/B 通道比 Pillow）**：`00-wide-default.jpg`（全景默认 · 柔化 100% 默认 / 接触 0% 关，234,319 B，luma 26.31，std 38.55，R/B 0.666）、`01-wide-soft800.jpg`（全景 · 柔化 800% / `radius 8.00`，235,726 B，26.47，38.61，0.665）、`02-wide-contact100.jpg`（全景 · 接触硬化 100% / `intensity 1.0`，235,426 B，26.39，38.56，0.666）、`03-closeup-noir-soft800-contact100.jpg`（特写巡检 · 冷峻 · 主光仰角 48° · 白平衡 4500K · 聚光 150% 5000K AZ+45° · 柔化 800% · 接触 100%，224,038 B，32.59，46.09，0.641）、`04-photo-noir-soft750-contact90.jpg`（拍照 2.35:1 · 水印带 `… WB 4500K · ACCENT 150% 5000K AZ+45° · SHADOW 750% · CONTACT 90%`，138,121 B，26.61，44.49，0.680）、`export-he3-cryo-tank-noir-soft750-contact90.png`（1600×681 导出成片，760,635 B，31.94，48.41，0.687）。
- **已知视觉局限**：展厅地板 `#070d15` 极暗、全景机位下地板阴影差异微弱（全关阴影 vs 默认的像素差在动画噪声量级），差异主要在**特写视角**可见（展品自阴影 / 把手臂 / 支腿 / 底座的接触暗部）；接触阴影的观感强度随灯光预设中 `gal-top` 的强度变化（影棚 30 / 暖金 20 / 冷峻 42 / 月面 8）；`contact` 跨 0 切换会触发一次材质重编译（点光阴影数量进入程序缓存键），SwiftShader 无头下约 3–6 s，真机 GPU 为毫秒级；`shadow.radius` / `shadow.intensity` 只写 uniform，无重编译、无阻尼即时生效。
- **回归 / 门禁**：`npm run build` 0 错（`tsc -b && vite build`）；`npm run lint` 0 error（80 warning 既有）；`npx vitest run` **27 文件 369 通过**（galleryLights 91 → 99，新增 8 条 AW）；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张（gallery 基线随面板新增阴影柔化 / 接触硬化两行刷新：dHash `1693134bd4307030` → `9693134bd4707030`、luma 25.08 → 25.05、contrast 29.74 → 29.77、saturation 39.33 → 39.29）→ `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15、AR 15/15、AS 15/15、AT 14/14、AU 14/14、AV 13/13、AW 13/13 全部 PASS（AP / AU / AV 脚本的面板高断言已同步为 480、AQ 放宽到 500、AR 480、AS 490、AT 494；AW 自测两次：首跑 10/13 —— 3 项 FAIL 均为脚本自身口径问题（柔化键盘 a→125% 步未等 `gal-key.shadow.radius` 帧同步、组合 / 离馆两项误用「接触 = 0」断言、离馆清理未等新场景替换 `__r3scene`），修正后重跑 13/13 + 门禁链内一次 13/13 PASS）。24 步门禁链（`.tmp/run-aw-gates.ps1`，05:21:16 → 06:12:12 约 51 分钟）全部 exit=0。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`（另同步 `.tmp/` 历史无头脚本的面板高断言：AP `=== 480`、AQ `<= 500`、AR `<= 480`、AS `<= 490`、AT `<= 494`、AU `=== 480`、AV `=== 480`）；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-shadow-aw.mjs                              # 13 项无头验收 + 5 张截图 + 导出 PNG（约 7 分钟：SwiftShader 慢帧 + contact 首次重编译）
node .tmp/gallery-accent-av.mjs                              # 阶段 AV 回归（13 项；面板高断言已同步为 === 480）
node .tmp/gallery-accent-au.mjs                              # 阶段 AU 回归（14 项；面板高断言已同步为 === 480）
node .tmp/gallery-wb-at.mjs                                  # 阶段 AT 回归（14 项；面板高断言已同步为 <= 494）
node .tmp/gallery-shaper-dist-as.mjs                         # 阶段 AS 回归（15 项；面板高断言已同步为 <= 490）
node .tmp/gallery-shaper-elev-ar.mjs                         # 阶段 AR 回归（15 项；面板高断言已同步为 <= 480）
node .tmp/gallery-shaper-aq.mjs                              # 阶段 AQ 回归（15 项；面板高断言已同步为 <= 500）
node .tmp/gallery-dof-ap.mjs                                 # 阶段 AP 回归（14 项；面板高断言已同步为 === 480）
node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs # 阶段 AO / AN 回归（11 / 10 项）
node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs  # 阶段 AM / AL 回归（11 / 10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs       # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs       # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 展示馆「拍照 · 超采样高清导出（1× / 2×）」（阶段 AX · 2026-12-20）

> 触发：阶段 AW 交付后用户「继续」。补齐阶段 AW「剩余差距」里的「导出仍为画布分辨率单张 PNG（无 4K 超采样）」：在阶段 AJ–AW 的拍照系统（多画幅 / 三分线 / 水印 / 曝光 / FOV / 景深 / 灯效水印）之上，新增**导出像素倍率 1× / 2×**（拍照底栏「⬆ 超采样」按钮、快捷键 `4`、深链 `?photoScale=`）。默认 1× = 画布像素直接按画幅裁剪（与阶段 AW 逐像素一致）；2× = 点「导出 PNG」的瞬间把 WebGL 渲染器像素比临时 ×2，等下一帧渲染完成（`gl.info.render.frame` 前进）再抓帧裁剪，成片宽高各 ×2（= 4 倍像素采样），随后立刻恢复原像素比。2× 时 `@react-three/postprocessing` 的 EffectComposer 会按新像素比 `composer.setSize` 重分配全部 pass——N8AO 环境光遮蔽 / Bloom 辉光 / 景深 DoF / 色调映射与抗锯齿一起在 2 倍分辨率上重算，不是把 1× 成片插值放大。
>
> - **像素倍率 `scale`**：`GalleryPhotoScale = 1 | 2`，`GALLERY_PHOTO_SCALE_ORDER = [1, 2]`、`GALLERY_PHOTO_SCALE_LABELS = { 1: '1×', 2: '2×' }`、`GALLERY_PHOTO_SCALE_DEFAULT = 1`。
> - **导出时序（`GalleryUI.exportPhoto`）**：`photoExporting` 防重入 → 取 `window.__r3gl`（`getPixelRatio / setPixelRatio / info.render.frame`）→ 1× 或缺探针时直接 `draw(1)`；2× 时记 `prev = getPixelRatio()` / `startFrame = info.render.frame`，`setPixelRatio(prev × 2)` → rAF 轮询等 `info.render.frame > startFrame`（上限 900 帧兜底）→ `try { draw(2) } finally { setPixelRatio(prev); setPhotoExporting(false) }`。导出期间按钮 `disabled` + `data-exporting="true"` + 文案 `⏳ 2× 渲染中…`，防止连点叠加像素比。像素比只影响抓帧那一帧的渲染缓冲，预览画布与面板尺寸不变（导出后实测像素比恢复 1 / 画布回 1600×900）。
> - **水印 / 文件名**：`formatPhotoScaleTag(scale)` → 2× 时水印第二行末尾追加 ` · SS 2×`（接在阶段 AW `formatShadowSummary` 之后；1× 为空串，与阶段 AW 水印逐字一致）；`photoFileName(assetId, lightId, lightAz, aspect, scale)` 2× 时在画幅后缀之后追加 `-2x`（`2.35:1` 无后缀 → `…-azp30-2x.png`；`wide` → `…-azp30-wide-2x.png`；`square` → `…-az0-square-2x.png`），1× 文件名与阶段 AK–AW 完全一致。
> - **成片尺寸 `photoOutputSize(canvasW, canvasH, aspect, scale)`**：先 `round(canvasW × scale)` / `round(canvasH × scale)` 再走 `photoCropRect` 居中裁剪（像素取整）。1600×900 画布：2.35:1 → 1× `1600×681` / 2× `3200×1362`；16:9 → `1600×900` / `3200×1800`；1:1 → `900×900` / `1800×1800`；800×450 画布 2× → `1600×681`（与 1600×900 画布 1× 同尺寸）。
> - 不新增灯、不改灯 / 材质 / GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖；非拍照态 UI 与画面零变化（视觉基线 gallery 不变）。

| 像素倍率 | 按钮（`gallery-photo-scale`） | 导出按钮文案 | 成片尺寸（1600×900 画布 · 2.35:1） | 文件名后缀 | 水印末尾 |
| --- | --- | --- | --- | --- | --- |
| **1×（默认 = 阶段 AW）** | `⬆ 超采样 1×`（`data-active=false`、`aria-pressed=false`、无 gold） | `⬇ 导出 PNG · 2.35:1` | `1600×681` | 无 | 无 `SS` |
| **2×（超采样）** | `⬆ 超采样 2×`（`holo-btn-gold`、`data-active=true`、`aria-pressed=true`） | `⬇ 导出 PNG · 2.35:1 · 2×`（导出中 `⏳ 2× 渲染中…`） | `3200×1362` | `-2x` | ` · SS 2×` |

| 画幅（2× 态） | 导出按钮文案（1600 视口画幅高 = 全画面高 / 遮幅） | 2× 成片尺寸（1600×900 画布） |
| --- | --- | --- |
| `1` cinema 2.35:1 | `⬇ 导出 PNG · 2.35:1 · 2×` · 上下遮幅 110 / 109 | `3200×1362` |
| `2` wide 16:9 | `⬇ 导出 PNG · 16:9 · 2×` · 遮幅 0 / 0 | `3200×1800` |
| `3` square 1:1 | `⬇ 导出 PNG · 1:1 · 2×` · 左右遮幅 350 / 350 | `1800×1800` |

| 键位 / 入口 | 语义 | 说明 |
| --- | --- | --- |
| 拍照底栏按钮 `gallery-photo-scale` | `⬆ 超采样 1×` ↔ `⬆ 超采样 2×`（2× 时 gold 高亮 + `data-active` / `aria-pressed`） | 位于画幅按钮组（1/2/3）与「构图线」之间；仅拍照态渲染（非拍照态 / 常规馆内不渲染 → 回归断言 `null`） |
| 键盘 `4`（拍照态） | 切换像素倍率 1× ↔ 2× | 排在 1/2/3 画幅分支之后（1/2/3 改为显式 `return`）；不劫持 `- =` 曝光、`Z X` 视场、`C V` 景深、`R B` / `⇧R ⇧B` 白平衡 / 色温、`H J` / `⇧H ⇧J` 聚光、`A O` / `⇧A ⇧O` 阴影柔化 / 接触、`K` 造型灯等既有键 |
| 深链 `?photoScale=` | 非空且 `Number` 有限 → `normalizePhotoScale`（四舍五入后钳到 `[1, 2]`）：`999` → 2、`0` → 1、`1.5` → 2、`113` → 2；`abc` / 空串忽略 → 1× | 紧接 `?photoAspect=` 分支之后解析；离开 gallery 的 cleanup effect 里复位为 `GALLERY_PHOTO_SCALE_DEFAULT`（1×）；与 `?photo=1` 可组合（`&photo=1&photoScale=2` 进馆即 2× 态） |
| 拍照底栏提示语 | `G 构图线 · W 水印 · 1/2/3 画幅 · 4 超采样 · - = 曝光 · R B 白平衡 · Z X 视场 · C V 景深 · H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温 · A O 柔化 · ⇧A ⇧O 接触 · K 造型 · N M / Q E / S D / U I / T Y` | 新增 `4 超采样`；历史子串 `/A O 柔化 · ⇧A ⇧O 接触/`、`/H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温/`、`/N M \/ Q E \/ S D \/ U I \/ T Y/` 全部保留（`innerText` 仍是全文，脚本正则兼容） |
| 探针 | `__galleryPhotoScale`（number）、`__galleryPhotoLast.scale`（1 \| 2） | `__galleryPhotoScale` 进馆即写（默认 1 / 深链值），离馆 cleanup `delete`；`__galleryPhotoLast` 在 `toBlob` 回调落盘时带 `scale` |
| 底栏布局修复 | 外层 `px-3`；panel `holo-panel holo-panel-gold flex max-w-full min-w-0 items-center gap-2 px-3 py-2`；标签 / 全部 8 个按钮 `shrink-0`；提示 span `hidden xl:block min-w-0 flex-1 truncate text-right text-xs text-ink-faint tracking-wider`（`title` 仍挂全文） | 修复阶段 AW 8 按钮底栏在 1600 视口下超宽左右溢出（把「✕ 退出拍照」挤出视口）：修复后 panel `left 12 / right 1588 / width 1576`，8 个按钮 rect 全在 `[0, 1600]` 内（`export` 1324–1451、`exit` 1459–1575，底栏顶 849 底 879）；提示语在 1600 视口截断显示（`clientWidth 693 < scrollWidth 1038`），`xl` 以上才显示 |

- **`src/ui/galleryPhoto.ts`**：末尾追加「阶段 AX」段——`GalleryPhotoScale`、`GALLERY_PHOTO_SCALE_ORDER`、`GALLERY_PHOTO_SCALE_LABELS`、`GALLERY_PHOTO_SCALE_DEFAULT`、`isGalleryPhotoScale(v)`（`v === 1 || v === 2`）、`normalizePhotoScale(v)`（number 或非空数字字符串；非有限 / 空 → 1；`Math.min(2, Math.max(1, Math.round(n))) === 2 ? 2 : 1`）、`nextGalleryPhotoScale(scale)`（1 ↔ 2）、`PhotoOutputSize`、`photoOutputSize(canvasW, canvasH, aspect = GALLERY_PHOTO_ASPECT, scale = 1)`、`formatPhotoScaleTag(scale)`（2× → `' · SS 2×'`，1× → `''`）；`photoFileName` 增加第 5 参 `scale: GalleryPhotoScale = 1`。
- **`src/App.tsx`**：import `GALLERY_PHOTO_SCALE_DEFAULT`、`normalizePhotoScale`、`type GalleryPhotoScale`；state `galleryPhotoScale`（默认 `GALLERY_PHOTO_SCALE_DEFAULT`）；深链 `?photoScale=` 解析（`trim() !== '' && Number.isFinite` → `setGalleryPhotoScale(normalizePhotoScale(n))`，位于 `?photoAspect=` 块之后）；离开 gallery 的 useEffect 追加 `setGalleryPhotoScale(GALLERY_PHOTO_SCALE_DEFAULT)`；`<GalleryUI … photoScale={galleryPhotoScale} onPhotoScale={setGalleryPhotoScale} />`。
- **`src/ui/GalleryUI.tsx`**：imports 增加 `GALLERY_PHOTO_SCALE_LABELS`、`formatPhotoScaleTag`、`nextGalleryPhotoScale`、`normalizePhotoScale`、`type GalleryPhotoScale`；props 增加 `photoScale` / `onPhotoScale`（在 `onPhotoAspect` 之后）；state `photoExporting`；`watermarkLine2` 末尾追加 `${formatPhotoScaleTag(photoScale)}`；`exportPhoto` 重写为 `if (photoExporting) return` + 内部 `draw(usedScale)`（成片按 `photoOutputSize(cw, ch, aspectRatio, usedScale)`、水印字号 / 边距按 `photoWatermarkLayout(w, h)` 以 2× 尺寸重新栅格化、`photoFileName(..., usedScale)`、`__galleryPhotoLast` 带 `scale: usedScale`）+ 2× 像素比切换 / 等帧 / `finally` 恢复；探针 effect 新增 `__galleryPhotoScale`（写入 + cleanup + deps 加 `photoScale`），`__galleryPhotoLast` 类型加 `scale`；`handlePhotoKey` 新增 `4` 分支并在 1/2/3 后加 `return`，keydown effect deps 加 `photoScale, onPhotoScale`；拍照底栏加 `gallery-photo-scale` 按钮、导出按钮加 `disabled={photoExporting}` / `data-exporting` / 2× 文案与 title。
- **单测**：`src/ui/__tests__/galleryPhoto.test.ts` 追加 `describe('gallery 拍照模式：超采样导出（阶段 AX）')` 8 条（16 → **24 通过**）——倍率表（顺序 / 标签 / 默认）；`isGalleryPhotoScale` 仅接受 1 / 2；`normalizePhotoScale`（非数字 / 空串 / 非有限 → 1，越界四舍五入后钳 [1, 2]）；`nextGalleryPhotoScale`（1 → 2 → 1，非法输入按 1 处理后 → 2）；`photoOutputSize` 1× 与 `photoCropRect` 一致 / 2× 宽高各 ×2（1600×900 → 3200×1362 / 3200×1800 / 1800×1800）；800×450 画布 2× = 1600×681 + 非法倍率按 1 兜底；`photoFileName` 2× 追加 `-2x`、1× 与旧文件名一致；`formatPhotoScaleTag`（1× 空串 / 2× ` · SS 2×` / 非法按 1 空串）。全套 `npm run test` 27 文件 **377 通过**（galleryPhoto 16 → 24，新增 8 条 AX）。
- **无头验收（`.tmp/gallery-photo-ax.mjs`，12/12 PASS，0 error；`screenshots/ax-supersample/report.json`）**：全景默认（非拍照）：面板回归 `{top 104, h 480, w 329}`、探针 `__galleryPhotoScale = 1`、8 个拍照底栏控件全部不渲染（`null`）、6 盏灯 studio 原色 + 强度 + 灯位回归 → **拍照默认 1×**（按 `p`）：`photo=true`、aspect `cinema`、倍率按钮 `⬆ 超采样 1×` / `data-active=false` / 无 gold / `aria-pressed=false`、导出按钮 `⬇ 导出 PNG · 2.35:1`、`data-exporting=false`、水印含 `MOVE MOUNTAIN · BLENDER ATELIER` 且无 `SS 2×`、提示含 `1/2/3 画幅 · 4 超采样`（1600 视口截断显示）、8 按钮全在视口内（cinema 182–235 / wide 243–287 / square 295–333 / scale 341–427 / grid 435–508 / watermark 516–591 / export 1324–1451 / exit 1459–1575，顶 849 底 879）、像素比 1 / 画布 1600×900、遮幅 110 / 109 → **按钮切 2×**：点 `gallery-photo-scale` → 探针 2、`⬆ 超采样 2×` gold + `data-active=true` + `aria-pressed=true`、导出 `⬇ 导出 PNG · 2.35:1 · 2×`、水印以 ` · SS 2×` 结尾（且只出现一次）、像素比仍 1 / 画布仍 1600×900（切倍率不动预览缓冲）；再点 → 1×（水印无 SS、导出无 `· 2×`、按钮复原）；再点 → 2× → **快捷键 `4`**：`4` → 1×（探针 1、`⬆ 超采样 1×`、无 gold、导出 `⬇ 导出 PNG · 2.35:1`、水印无 SS）；`4` → 2×（探针 2、`⬆ 超采样 2×`、gold、导出 `· 2×`、水印 ` · SS 2×`）；全程 aspect 仍 `cinema`、`photo=true`、`closeup=false`、FOV `50`、EV `0` 未被劫持 → **画幅组合（2× 态）**：`2` → wide（导出 `⬇ 导出 PNG · 16:9 · 2×`、遮幅 0/0/0/0、水印 SS 2×）；`3` → square（`⬇ 导出 PNG · 1:1 · 2×`、左右遮幅 350/350、上下 0、水印 SS 2×）；`1` → cinema（`⬇ 导出 PNG · 2.35:1 · 2×`、上下 110/109、水印 SS 2×）→ **2× 超采样导出（cinema · 对接环组件 · 影棚预设）**：`earthgame-gallery-docking-collar-studio-az0-2x.png` **IHDR 3200×1362**、**1,658,461 B**（> 1 MB；同状态 1× 为 577,619 B → 约 2.87×）、耗时 9.0 s（SwiftShader）、`__galleryPhotoLast = { name, w: 3200, h: 1362, bytes: 1,658,461, aspect: 'cinema', watermark: true, scale: 2 }`；导出后像素比恢复 1、画布回 1600×900、`data-exporting=false`、`disabled=false`、导出按钮文案 `⬇ 导出 PNG · 2.35:1 · 2×` → **1× 导出对照**：`4` → 1× 后导出 `earthgame-gallery-docking-collar-studio-az0.png` **IHDR 1600×681**（无 `-2x`）、577,619 B、耗时 5.0 s、`last.scale = 1`（证明 2× 导出后像素比已恢复，否则 1× 会得到 3200×1362）→ **深链特写组合** `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&wb=4500&shaper=warm&shaperTemp=6500&shaperPower=120&accent=150&accentTemp=5000&accentAz=45&shadowSoft=800&shadowContact=100&photo=1&photoScale=2&capture=1&nolock=1`：倍率 2×（按钮 gold、导出 `⬇ 导出 PNG · 2.35:1 · 2×`）；水印以 `· ACCENT 150% 5000K AZ+45° · SHADOW 800% · CONTACT 100% · SS 2×` 结尾；`__galleryWb=4500`、`accent=150` / `accentTemp=5000` / `accentAz=45`、`shadowSoft=800` / `shadowContact=100`；`gal-accent` 回归（`#ffdeb0` / i=27 / 世界 `[-0.790, 6.4, 5.375]` = `accentWorld(2, 45)` / owner `he3-cryo-tank` / 唯一）；光锥 `#8fe3ff` opacity 0.183 ∈ [0.76, 1.0]×0.225、锚定展品顶部；特写居中（距展品 5.519 m、投影 `(800, 450)`）；2× 导出 `earthgame-gallery-he3-cryo-tank-noir-azp30-2x.png` **IHDR 3200×1362**、**2,321,365 B**、耗时 8.0 s、`last.scale = 2`、像素比恢复 1 / 画布 1600×900 → **wide 画幅 2× 导出**：按 `2` → 遮幅 0/0、导出 `⬇ 导出 PNG · 16:9 · 2×`，`earthgame-gallery-he3-cryo-tank-noir-azp30-wide-2x.png` **IHDR 3200×1800**、**2,499,803 B**、耗时 9.5 s、`last = { w: 3200, h: 1800, aspect: 'wide', scale: 2 }` → **深链归一与容错**：`?photo=1&photoScale=999` → 2×（按钮 2× gold、导出 `· 2×`、水印 SS 2×）；`?photoScale=0` → 1×；`?photoScale=abc` → 1×；`?photoScale=1.5` → 2×（四舍五入）→ **离馆清理**：`?view=gallery&photoScale=2&photo=1`（探针 2）→ `ESC` 只退拍照（`photo=false`、倍率仍 2×、倍率按钮不渲染）→ 点「✦ NASA 资产」切走后 `__galleryPhotoScale` / `__galleryPhoto` 探针 `undefined`、无 `gallery-photo-scale`、场景无 `gal-key` / `gal-top` / `gallery-exhibit-docking-collar` 残留、相机 FOV 保持 50°（±0.2）、像素比 1 → 控制台 0 error。
- **截图与成片（`screenshots/ax-supersample/`，截图 1600×900 JPEG q86；成片 PNG；平均亮度 / 对比度 / R/B 通道比 Pillow）**：`00-photo-bar-1x.jpg`（拍照默认 1× · 2.35:1 · 底栏 8 按钮全部可见，121,402 B）、`01-photo-bar-2x.jpg`（切 2× · 按钮 gold · 导出 `· 2.35:1 · 2×` · 水印 ` · SS 2×`，123,436 B）、`02-photo-closeup-noir-2x.jpg`（深链特写 · 冷峻 · 白平衡 4500K · 聚光 150% 5000K AZ+45° · 柔化 800% · 接触 100% · 拍照 2× 态，139,184 B）、`export-docking-collar-studio-cinema-1x.png`（1× 成片 1600×681，577,619 B，luma 23.34，contrast 38.02，R/B 0.761）、`export-docking-collar-studio-cinema-2x.png`（2× 成片 3200×1362，1,658,461 B，luma 23.17，contrast 37.57，R/B 0.746——与 1× 同取景同色调）、`export-he3-cryo-tank-noir-cinema-2x.png`（特写 2× 成片 3200×1362，2,321,365 B，luma 30.65，contrast 47.92，R/B 0.681）、`export-he3-cryo-tank-noir-wide-2x.png`（16:9 2× 成片 3200×1800，2,499,803 B，luma 26.56，contrast 45.14，R/B 0.628）、`03-compare-1x-vs-2x.jpg`（同一取景区域并排：左 = 1× PNG 最近邻 ×2 显示，右 = 2× 超采样原生像素；199,687 B）、`report.json`（12 项检查明细 + 快照）、`shot-stats.json`（成片统计）。
- **已知视觉局限**：2× 只放大渲染器像素比（等效 4 倍像素采样），未提供 4× / 8×、连拍、透明底（alpha）或分通道输出；导出那一帧整条后期管线（N8AO / Bloom / 景深 / 色调映射）按 2× 分辨率重算，SwiftShader 无头下 2× 导出耗时 8.0–9.5 s（同状态 1× 约 5.0 s），真机 GPU 为百毫秒级；2× 导出时 `setPixelRatio(prev × 2)` 生效的那一帧只存在于抓帧期间，紧接着的 rAF 恢复原像素比，交互式预览分辨率不变；`toBlob` 在浏览器 `download` 事件之后异步落盘 `__galleryPhotoLast`（脚本需等探针再断言）；`photoExporting` 期间导出按钮禁用防重入，若 rAF 900 帧内渲染帧未前进（标签页不可见等）会在兜底后恢复像素比并照常导出。
- **回归 / 门禁**：`npm run build` 0 错（`tsc -b && vite build`）；`npm run lint` 0 error（80 warning 既有）；`npx vitest run` **27 文件 377 通过**（galleryPhoto 16 → 24，新增 8 条 AX）；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张（非拍照态未改 UI：gallery dHash 仍 `9693134bd4707030`，仅统计微抖动 luma 25.05 → 24.98 / contrast 29.77 → 29.78 / saturation 39.29 → 39.26，`baseline-hashes.json` 已还原 HEAD 不入 AX 提交）→ `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15、AR 15/15、AS 15/15、AT 14/14、AU 14/14、AV 13/13、AW 13/13、AX **12/12** 全部 PASS。25 步门禁链（`.tmp/run-ax-gates.ps1`，06:30:54 → 07:24:02 约 53 分钟）全部 exit=0；AX 无头脚本在门禁链内一次通过（前 7 项已验证探针一致：2× 导出 3200×1362 / 1× 1600×681 与字节级 IHDR 校验）。
- **范围**：改动 `src/ui/galleryPhoto.ts`、`src/ui/GalleryUI.tsx`、`src/App.tsx`、`src/ui/__tests__/galleryPhoto.test.ts`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 `src/three/*` / GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖；非拍照态画面与面板无变化（视觉基线 gallery 不随 AX 改动）。工作树另有一处与本阶段无关的既有未提交改动 `src/ui/GalleryFilmPlayer.tsx`（`text-[Npx]` → `text-xs`），不纳入 AX 提交。
- **复现命令**：

```powershell
node .tmp/gallery-photo-ax.mjs                               # 12 项无头验收 + 3 张截图 + 4 个导出 PNG（约 8 分钟：SwiftShader 慢帧 + 3 次 2× 导出）
node .tmp/gallery-shadow-aw.mjs                              # 阶段 AW 回归（13 项）
node .tmp/gallery-accent-av.mjs                              # 阶段 AV 回归（13 项）
node .tmp/gallery-accent-au.mjs                              # 阶段 AU 回归（14 项）
node .tmp/gallery-wb-at.mjs                                  # 阶段 AT 回归（14 项）
node .tmp/gallery-shaper-dist-as.mjs                         # 阶段 AS 回归（15 项）
node .tmp/gallery-shaper-elev-ar.mjs                         # 阶段 AR 回归（15 项）
node .tmp/gallery-shaper-aq.mjs                              # 阶段 AQ 回归（15 项）
node .tmp/gallery-dof-ap.mjs                                 # 阶段 AP 回归（14 项）
node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs # 阶段 AO / AN 回归（11 / 10 项）
node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs  # 阶段 AM / AL 回归（11 / 10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs       # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs       # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 展示馆「拍照 · 导出文件格式三选一（PNG 无损 / JPG 92% / WebP 92%）」（阶段 AY · 2026-12-20）

> 触发：阶段 AX 交付后用户「继续」。补齐阶段 AX「剩余差距」里的「仍为单张 PNG」：在阶段 AJ–AX 的拍照系统（多画幅 / 三分线 / 水印 / 曝光 / FOV / 景深 / 灯效水印 / 1×·2× 超采样）之上，新增**导出文件格式三选一**——PNG（无损，默认）/ JPG（有损，质量 0.92）/ WebP（有损，质量 0.92）。切换入口：拍照底栏「◫ 格式」按钮、快捷键 `5`、深链 `?photoFormat=`。默认 PNG 与阶段 AX 完全同路径（`toBlob('image/png')`，不传质量、扩展名 `.png`、水印 / 文案 / 文件名逐字一致）；选 JPG / WebP 时 `toBlob` 改传 `image/jpeg` / `image/webp` + 质量 `0.92`，扩展名改 `.jpg` / `.webp`，水印末尾追加 ` · JPG` / ` · WebP`，导出按钮文案改为 `⬇ 导出 JPG · …` / `⬇ 导出 WebP · …`。三者与 2× 超采样正交：2× + JPG / WebP 同样在一次 2× 重渲染后按所选 MIME 编码（如 `…-2x.jpg`、`…-wide-2x.webp`），成片宽高各 ×2。
>
> - **格式表（`src/ui/galleryPhoto.ts` 阶段 AY 段）**：`GalleryPhotoFormat = 'png' | 'jpeg' | 'webp'`；`GALLERY_PHOTO_FORMAT_ORDER = ['png', 'jpeg', 'webp']`；`GALLERY_PHOTO_FORMAT_LABELS = { png: 'PNG', jpeg: 'JPG', webp: 'WebP' }`；`GALLERY_PHOTO_FORMAT_EXTS = { png: 'png', jpeg: 'jpg', webp: 'webp' }`；`GALLERY_PHOTO_FORMAT_MIMES = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' }`；`GALLERY_PHOTO_FORMAT_QUALITY = { png: undefined, jpeg: 0.92, webp: 0.92 }`（PNG 无损 → `toBlob` 第 3 参传 `undefined`）；`GALLERY_PHOTO_FORMAT_DEFAULT = 'png'`。
> - **归一与循环**：`normalizePhotoFormat(v)` —— 非字符串 → `'png'`；trim + 小写；`'jpg'` / `'jpeg'` → `'jpeg'`；`'webp'` → `'webp'`；`'png'` → `'png'`；其他（含 `'xyz'` / 空串）→ `'png'`。`isGalleryPhotoFormat(v)` 仅接受三值；`nextGalleryPhotoFormat(cur)` 按 `ORDER` 循环 png → jpeg → webp → png（非法值按 png 处理后 → jpeg）；`photoFormatMime(fmt)` / `photoFormatExt(fmt)` / `photoFormatQuality(fmt)` 内部先归一（非法按 png）；`formatPhotoFormatTag(fmt)` → png `''`、jpeg `' · JPG'`、webp `' · WebP'`（非法按 png 返回空串）。
> - **导出（`GalleryUI.exportPhoto`）**：`const fmt = normalizePhotoFormat(photoFormat)`；文件名 `photoFileName(assetId, lightId, lightAz, aspect, scale, fmt)` 扩展名改走 `photoFormatExt(fmt)`；`out.toBlob(cb, photoFormatMime(fmt), photoFormatQuality(fmt))`；`__galleryPhotoLast` 追加 `format: fmt` 与 `mime: photoFormatMime(fmt)`（`w / h` 仍为裁剪后成片尺寸）。2× 超采样时序（`setPixelRatio(prev × 2)` → 等 `gl.info.render.frame` 前进 → `draw(2)` 抓帧裁剪 → `finally` 恢复像素比）与阶段 AX 逐行一致，仅编码参数随格式变化。
> - **水印 / 文件名**：`watermarkLine2` 末尾在 `${formatPhotoScaleTag(photoScale)}` 之后再追加 `${formatPhotoFormatTag(photoFormat)}`：1× PNG → 无后缀（= 阶段 AX）；2× PNG → ` · SS 2×`；1× JPG → ` · JPG`；2× WebP → ` · SS 2× · WebP`。文件名：1× PNG `earthgame-gallery-<资产>-<灯预设>-az<±n>.png`；1× JPG `…-az0.jpg`；1× WebP `…-az0.webp`；2× JPG `…-az0-2x.jpg`；wide 2× WebP `…-az0-wide-2x.webp`；特写 noir 2× WebP `…-azp30-2x.webp`。
> - **UI**：拍照底栏新增按钮 `gallery-photo-format`（文案 `◫ 格式 PNG` / `◫ 格式 JPG` / `◫ 格式 WebP`），插在 `gallery-photo-scale` 之后、`gallery-photo-grid-toggle` 之前，`shrink-0`，仅拍照态渲染；非 PNG 时 `data-active="true"`、`aria-pressed="true"`、`holo-btn-gold text-gold-2`，PNG 时三者复位（`false` / 无 gold）。导出按钮文案 `⬇ 导出 ${GALLERY_PHOTO_FORMAT_LABELS[fmt]} · ${画幅}${photoScale === 2 ? ' · 2×' : ''}`（PNG 默认与阶段 AX 逐字一致）；导出按钮 `title` 同步写所选格式（2× 时「…以 2× 超采样（宽高各 ×2）重新渲染一帧后导出为 JPG（不含任何 HUD / 遮幅 / 构图线），下载到本机」）。底栏提示语与 `title` 在 `4 超采样` 之后插入 ` · 5 格式`。
> - 不新增灯、不改灯 / 材质 / GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖；非拍照态 UI 与画面零变化（视觉基线 gallery 不变）。

| 导出格式 | 格式按钮（`gallery-photo-format`） | 导出按钮文案（2.35:1 · 1×） | `toBlob` MIME · 质量 | 扩展名 | 水印末尾 | 1× 成片（1600×900 画布） | 实测体积（cinema · 对接环 · studio） |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **PNG（默认 = 阶段 AX）** | `◫ 格式 PNG`（`data-active=false`、`aria-pressed=false`、无 gold） | `⬇ 导出 PNG · 2.35:1` | `image/png` · 无损 | `.png` | 无 | `1600×681`（RGBA） | **579,418 B**（基准 100%） |
| **JPG** | `◫ 格式 JPG`（gold + `data-active=true` + `aria-pressed=true`） | `⬇ 导出 JPG · 2.35:1` | `image/jpeg` · `0.92` | `.jpg` | ` · JPG` | `1600×681`（RGB） | **115,360 B**（占 PNG 19.91%） |
| **WebP** | `◫ 格式 WebP`（gold + `data-active=true` + `aria-pressed=true`） | `⬇ 导出 WebP · 2.35:1` | `image/webp` · `0.92` | `.webp` | ` · WebP` | `1600×681`（RGB） | **76,168 B**（占 PNG 13.15%） |

| 格式 × 画幅 × 倍率组合 | 导出按钮文案 | 水印末尾 | 成片文件名 |
| --- | --- | --- | --- |
| PNG · 1× · cinema | `⬇ 导出 PNG · 2.35:1` | 无后缀（= 阶段 AX） | `earthgame-gallery-docking-collar-studio-az0.png` |
| JPG · 1× · cinema | `⬇ 导出 JPG · 2.35:1` | ` · JPG` | `earthgame-gallery-docking-collar-studio-az0.jpg` |
| WebP · 1× · cinema | `⬇ 导出 WebP · 2.35:1` | ` · WebP` | `earthgame-gallery-docking-collar-studio-az0.webp` |
| JPG · 2× · cinema | `⬇ 导出 JPG · 2.35:1 · 2×` | ` · SS 2× · JPG` | `earthgame-gallery-docking-collar-studio-az0-2x.jpg` |
| WebP · 2× · wide | `⬇ 导出 WebP · 16:9 · 2×` | ` · SS 2× · WebP` | `earthgame-gallery-docking-collar-studio-az0-wide-2x.webp` |
| WebP · 2× · cinema（特写 noir） | `⬇ 导出 WebP · 2.35:1 · 2×` | `· ACCENT 150% 5000K AZ+45° · SHADOW 800% · CONTACT 100% · SS 2× · WebP` | `earthgame-gallery-he3-cryo-tank-noir-azp30-2x.webp` |

| 键位 / 入口 | 语义 | 说明 |
| --- | --- | --- |
| 拍照底栏按钮 `gallery-photo-format` | 循环 PNG → JPG → WebP → PNG（非 PNG 时 gold 高亮 + `data-active` / `aria-pressed`） | 位于「⬆ 超采样」与「▦ 三分线」之间；仅拍照态渲染（非拍照态 / 常规馆内不渲染 → 回归断言 `null`）；9 个底栏按钮 rect 全在 `[0, 1600]` 内（cinema 182–235 / wide 243–287 / square 295–333 / scale 341–427 / format 435–521 / grid 529–603 / watermark 611–685 / export 1324–1451 / exit 1459–1575，顶 849 底 879） |
| 键盘 `5`（拍照态） | 循环切换导出格式 PNG → JPG → WebP → PNG | 排在 `4`（超采样倍率）分支之后、`- =`（曝光）等既有键之前；不劫持 `- =` 曝光、`Z X` 视场、`C V` 景深、`R B` / `⇧R ⇧B` 白平衡 / 色温、`H J` / `⇧H ⇧J` 聚光、`A O` / `⇧A ⇧O` 阴影柔化 / 接触、`K` 造型灯等既有键 |
| 深链 `?photoFormat=` | 非空（trim 后非空）→ `normalizePhotoFormat(v)`：`jpg` / `jpeg` / `JPG` / `JPEG` → `jpeg`；`webp` / `WebP` → `webp`；`png` / `xyz` / 其他 → `png`；空串忽略 → 默认 PNG | 紧接 `?photoScale=` 分支之后解析；离开 gallery 的 cleanup effect 里复位为 `GALLERY_PHOTO_FORMAT_DEFAULT`（PNG）；与 `?photo=1&photoScale=2` 可组合（`&photo=1&photoScale=2&photoFormat=webp` 进馆即 WebP · 2× 态） |
| 拍照底栏提示语 | `G 构图线 · W 水印 · 1/2/3 画幅 · 4 超采样 · 5 格式 · - = 曝光 · R B 白平衡 · Z X 视场 · C V 景深 · H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温 · A O 柔化 · ⇧A ⇧O 接触 · K 造型 · N M / Q E / S D / U I / T Y` | 新增 `5 格式`（正文与 `title` 两处同步）；历史子串 `/1\/2\/3 画幅 · 4 超采样/`、`/A O 柔化 · ⇧A ⇧O 接触/`、`/H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温/`、`/N M \/ Q E \/ S D \/ U I \/ T Y/` 全部保留（1600 视口 `xl` 以上显示但 `truncate` 截断：`scrollWidth > clientWidth`） |
| 探针 | `__galleryPhotoFormat`（`'png' \| 'jpeg' \| 'webp'`）、`__galleryPhotoLast.format`、`__galleryPhotoLast.mime` | `__galleryPhotoFormat` 进馆即写（默认 `'png'` / 深链归一值），离馆 cleanup `delete`；`__galleryPhotoLast` 在 `toBlob` 回调落盘时带 `format` 与 `mime`（连同既有 `name / w / h / bytes / aspect / watermark / scale`） |

- **`src/ui/galleryPhoto.ts`**：末尾追加「阶段 AY」段——`GalleryPhotoFormat`、`GALLERY_PHOTO_FORMAT_ORDER / _LABELS / _EXTS / _MIMES / _QUALITY / _DEFAULT`、`isGalleryPhotoFormat(v)`、`normalizePhotoFormat(v)`、`nextGalleryPhotoFormat(cur)`、`photoFormatMime(fmt)`、`photoFormatExt(fmt)`、`photoFormatQuality(fmt)`、`formatPhotoFormatTag(fmt)`；`photoFileName` 增加第 6 参 `format: GalleryPhotoFormat = 'png'`（扩展名由硬编码 `png` 改为 `photoFormatExt(format)`，缺省 `'png'` 时与阶段 AK–AX 文件名逐字一致）。
- **`src/App.tsx`**：import `GALLERY_PHOTO_FORMAT_DEFAULT`、`normalizePhotoFormat`、`type GalleryPhotoFormat`；state `galleryPhotoFormat`（默认 `GALLERY_PHOTO_FORMAT_DEFAULT`，位于 `galleryPhotoScale` 之后）；深链 `?photoFormat=` 解析（`trim() !== ''` → `setGalleryPhotoFormat(normalizePhotoFormat(v))`，位于 `?photoScale=` 块之后，非法值也走归一回 `'png'`）；离开 gallery 的 useEffect 追加 `setGalleryPhotoFormat(GALLERY_PHOTO_FORMAT_DEFAULT)`；`<GalleryUI … photoFormat={galleryPhotoFormat} onPhotoFormat={setGalleryPhotoFormat} />`（在 `onPhotoScale` 之后）。
- **`src/ui/GalleryUI.tsx`**：imports 增加 `GALLERY_PHOTO_FORMAT_LABELS`、`formatPhotoFormatTag`、`nextGalleryPhotoFormat`、`normalizePhotoFormat`、`photoFormatMime`、`photoFormatQuality`、`type GalleryPhotoFormat`；props 增加 `photoFormat` / `onPhotoFormat`（在 `onPhotoScale` 之后）；`watermarkLine2` 末尾追加 `${formatPhotoFormatTag(photoFormat)}`；`exportPhoto` 取 `fmt = normalizePhotoFormat(photoFormat)`，`photoFileName(..., usedScale, fmt)`、`out.toBlob(cb, photoFormatMime(fmt), photoFormatQuality(fmt))`、`__galleryPhotoLast` 带 `format: fmt` / `mime: photoFormatMime(fmt)`；探针 effect 新增 `__galleryPhotoFormat`（写入 + cleanup `delete` + deps 加 `photoFormat`），`__galleryPhotoLast` 类型加 `format` / `mime`；拍照态 `handleKey` 新增 `5` 分支（`onPhotoFormat(nextGalleryPhotoFormat(photoFormat))`），主 keydown effect deps 加 `photoFormat, onPhotoFormat`；拍照底栏加 `gallery-photo-format` 按钮；导出按钮文案 / `title` 改用 `GALLERY_PHOTO_FORMAT_LABELS[photoFormat]`；提示语 `title` 与正文两处插入 ` · 5 格式`。
- **单测**：`src/ui/__tests__/galleryPhoto.test.ts` 追加 `describe('gallery 拍照模式：导出文件格式（阶段 AY）')` 8 条（24 → **32 通过**）——格式表（顺序 / 标签 / 扩展名 / MIME / 质量 / 默认）；`isGalleryPhotoFormat` 仅接受 `png / jpeg / webp`；`normalizePhotoFormat`（`jpg` / `JPEG` / ` WebP ` / `png` / `xyz` / 非字符串）；`nextGalleryPhotoFormat`（png → jpeg → webp → png，非法按 png → jpeg）；`photoFormatMime / Ext / Quality`（含非法按 png 兜底）；`photoFileName` 第 6 参扩展名（`.png` / `.jpg` / `.webp` × 1× / 2× / wide / square）；`formatPhotoFormatTag`（png 空串 / jpeg ` · JPG` / webp ` · WebP` / 非法空串）；水印标签组合（2× JPG、1× WebP、2× WebP、1× PNG）。全套 `npm run test` 27 文件 **385 通过**（galleryPhoto 24 → 32，新增 8 条 AY）。
- **无头验收（`.tmp/gallery-format-ay.mjs`，14/14 PASS，0 error；`screenshots/ay-format/report.json`）**：全景默认（非拍照）：面板回归 `{top 104, h 480, w 329}`、探针 `__galleryPhotoFormat = 'png'`、9 个拍照底栏控件全部不渲染（`null`）、6 盏灯 studio 原色 + 强度 + 灯位回归 → **拍照默认 PNG**（按 `p`）：`photo=true`、aspect `cinema`、格式探针 `png`、格式按钮 `◫ 格式 PNG` / `data-active=false` / 无 gold / `aria-pressed=false`、倍率 `⬆ 超采样 1×`、导出 `⬇ 导出 PNG · 2.35:1`、`data-exporting=false`、导出 title 含 `PNG` 且无 `2×`、水印含 `MOVE MOUNTAIN · BLENDER ATELIER` 且无 `JPG` / `WebP` / `SS 2×`、提示含 `1/2/3 画幅 · 4 超采样 · 5 格式`（title 同）且 1600 视口截断显示（`hintTrunc=true`）、9 按钮全在视口内（见上表）、像素比 1 / 画布 1600×900、遮幅 110 / 109 → **按钮循环 PNG → JPG → WebP → PNG**：点 `gallery-photo-format` → 探针 `jpeg`、`◫ 格式 JPG` gold + `data-active=true` + `aria-pressed=true`、导出 `⬇ 导出 JPG · 2.35:1`、title 含 `JPG`、水印以 ` · JPG` 结尾；再点 → `webp` / `◫ 格式 WebP` gold / `⬇ 导出 WebP · 2.35:1` / title 含 `WebP` / 水印以 ` · WebP` 结尾；再点 → `png` 全部复原（无 gold、导出 PNG、水印无 `JPG` / `WebP`）；全程像素比 1 / 画布 1600×900 → **快捷键 `5`**：`5` → JPG（探针 `jpeg`、gold、导出 `⬇ 导出 JPG · 2.35:1`、水印 ` · JPG`）；`5` → WebP（` · WebP`）；`5` → PNG（复原）；全程 aspect `cinema`、scale 1、`photo=true`、`closeup=false`、FOV `50`、EV `0` 未被劫持 → **PNG 1× 导出**：`earthgame-gallery-docking-collar-studio-az0.png` **PNG 魔数 · IHDR 1600×681**、**579,418 B**、耗时 5.2 s（SwiftShader）、`__galleryPhotoLast = { name, w: 1600, h: 681, bytes: 579,418, aspect: 'cinema', watermark: true, scale: 1, format: 'png', mime: 'image/png' }`；导出后像素比 1 / 画布 1600×900 / `data-exporting=false` / 文案复位 → **JPG 1× 导出**：`earthgame-gallery-docking-collar-studio-az0.jpg` **JPEG 魔数 FF D8 FF**、**115,360 B**（< 同画幅 PNG 的 19.91%）、耗时 5.6 s、`last = { w: 1600, h: 681, scale: 1, format: 'jpeg', mime: 'image/jpeg', aspect: 'cinema' }`；文案复位 `⬇ 导出 JPG · 2.35:1` → **WebP 1× 导出**：`earthgame-gallery-docking-collar-studio-az0.webp` **RIFF/WEBP 魔数**、**76,168 B**（占 PNG 13.15%）、耗时 4.5 s、`last = { w: 1600, h: 681, scale: 1, format: 'webp', mime: 'image/webp', aspect: 'cinema' }`；文案复位 `⬇ 导出 WebP · 2.35:1` → **2× + JPG**：`4` → 2×、`5` → JPG 后倍率按钮 2× gold + 格式按钮 JPG gold、导出 `⬇ 导出 JPG · 2.35:1 · 2×`、title 含 `2×` 与 `JPG`、水印以 ` · SS 2× · JPG` 结尾；导出 `earthgame-gallery-docking-collar-studio-az0-2x.jpg` **JPEG 魔数 FF D8 FF**、**308,010 B**、耗时 14.3 s、`last = { w: 3200, h: 1362, scale: 2, format: 'jpeg', mime: 'image/jpeg', aspect: 'cinema' }`；导出后像素比恢复 1 / 画布 1600×900 → **wide + 2× + WebP**：`5` → WebP、`2` → 16:9 全幅（遮幅 0/0、导出 `⬇ 导出 WebP · 16:9 · 2×`、水印 ` · SS 2× · WebP`）；导出 `earthgame-gallery-docking-collar-studio-az0-wide-2x.webp` **RIFF/WEBP**、**219,100 B**、耗时 6.7 s、`last = { w: 3200, h: 1800, aspect: 'wide', scale: 2, format: 'webp', mime: 'image/webp' }`；像素比 1 / 画布 1600×900 → **深链特写组合** `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&wb=4500&shaper=warm&shaperTemp=6500&shaperPower=120&accent=150&accentTemp=5000&accentAz=45&shadowSoft=800&shadowContact=100&photo=1&photoScale=2&photoFormat=webp&capture=1&nolock=1`：格式 WebP gold + 倍率 2× gold、导出 `⬇ 导出 WebP · 2.35:1 · 2×`；水印以 `· ACCENT 150% 5000K AZ+45° · SHADOW 800% · CONTACT 100% · SS 2× · WebP` 结尾；`__galleryWb=4500`、`accent=150` / `accentTemp=5000` / `accentAz=45`、`shadowSoft=800` / `shadowContact=100`；`gal-accent` 回归（`#ffdeb0` / i=27 / 世界 `[-0.790, 6.4, 5.375]` = `accentWorld(2, 45)` / owner `he3-cryo-tank` / 唯一）；光锥 `#8fe3ff` opacity 0.1998 ∈ [0.76, 1.0]×0.225、锚定展品顶部 `(0, 4.6, 5.5)`；特写居中（距展品 5.519 m、投影 `(800, 450)`）；导出 `earthgame-gallery-he3-cryo-tank-noir-azp30-2x.webp` **RIFF/WEBP**、**219,990 B**、耗时 7.4 s、`last = { w: 3200, h: 1362, scale: 2, format: 'webp', mime: 'image/webp', aspect: 'cinema' }` → **深链归一与容错**：`?photoFormat=jpg` → `jpeg`（按钮 JPG gold、导出 `⬇ 导出 JPG · 2.35:1`、水印 ` · JPG`）；`?photoFormat=JPEG` → `jpeg`；`?photoFormat=xyz` → `png`（复原，导出 PNG、无水印后缀）；`?photoFormat=webp` → `webp` → **离馆清理**：`?view=gallery&photo=1&photoScale=2&photoFormat=webp`（探针 `webp` / 2）→ `ESC` 只退拍照（`photo=false`、倍率仍 2×、格式仍 `webp`、按钮不渲染）→ 点「✦ NASA 资产」切走后 `__galleryPhotoFormat` / `__galleryPhotoScale` / `__galleryPhoto` 探针 `undefined`、无 `gallery-photo-format` / `gallery-photo-scale`、场景无 `gal-key` / `gal-top` / `gallery-exhibit-docking-collar` 残留、相机 FOV 保持 50°（±0.2）、像素比 1 → **Pillow 复核 6 个导出成片**（`.tmp/ay-verify-images.py`）：`cinema.png` = PNG 1600×681 RGBA / 579,418 B；`cinema.jpg` = JPEG 1600×681 RGB / 115,360 B；`cinema.webp` = WEBP 1600×681 RGB / 76,168 B；`cinema-2x.jpg` = JPEG 3200×1362 RGB / 308,010 B；`wide-2x.webp` = WEBP 3200×1800 RGB / 219,100 B；`he3-cryo-tank-noir-cinema-2x.webp` = WEBP 3200×1362 RGB / 219,990 B → 控制台 0 error。
- **截图与成片（`screenshots/ay-format/`，截图 1600×900 JPEG q86；成片 PNG / JPG / WebP；平均亮度 / 对比度 / R/B 通道比 / 拉普拉斯清晰度 Pillow）**：`00-photo-bar-png.jpg`（拍照默认 PNG · 2.35:1 · 底栏 9 按钮（含「◫ 格式 PNG」）全部可见，121,540 B）、`01-photo-bar-jpg.jpg`（点格式按钮切到 JPG · 格式按钮 gold · 导出 `⬇ 导出 JPG · 2.35:1` · 水印 ` · JPG`，122,993 B）、`02-photo-closeup-noir-webp.jpg`（深链特写 · 冷峻 · 白平衡 4500K · 聚光 150% 5000K AZ+45° · 柔化 800% · 接触 100% · 拍照 2× + WebP 态，139,861 B）、`export-docking-collar-studio-cinema.png`（PNG 1× 成片 1600×681，579,418 B）、`export-docking-collar-studio-cinema.jpg`（JPG 1× 成片 1600×681，115,360 B）、`export-docking-collar-studio-cinema.webp`（WebP 1× 成片 1600×681，76,168 B）、`export-docking-collar-studio-cinema-2x.jpg`（JPG 2× 成片 3200×1362，308,010 B）、`export-docking-collar-studio-wide-2x.webp`（WebP 16:9 2× 成片 3200×1800，219,100 B）、`export-he3-cryo-tank-noir-cinema-2x.webp`（特写 WebP 2× 成片 3200×1362，219,990 B）、`03-format-size-compare.jpg`（同一取景三格式并排 PNG / JPG / WebP + 文件体积条，179,841 B）、`report.json`（14 项检查明细 + 快照 + Pillow 复核）、`shot-stats.json`（成片统计）。
- **已知视觉局限**：JPG / WebP 质量固定 0.92（不提供可调质量滑块 / 无损 WebP）；导出仍为单张（无连拍、无 4× / 8× 倍率、无透明底 alpha 输出、无 HEIC / AVIF）；JPG / WebP 没有 alpha 通道（成片为 RGB；PNG 为 RGBA，画布 alpha 全不透明）；三张同画幅 1× 成片拍摄于不同时刻（选中展品持续自转），字节数可直接比较，逐像素 PSNR 不具可比性故未计算；SwiftShader 无头下同画幅 1× 导出 PNG 5.2 s / JPG 5.6 s / WebP 4.5 s、2× 导出 6.7–14.3 s，真机 GPU 为百毫秒级；`toBlob` 在浏览器 `download` 事件之后异步落盘 `__galleryPhotoLast`（脚本需等探针再断言）；`photoExporting` 期间导出按钮禁用防重入（与阶段 AX 相同）。
- **回归 / 门禁**：`npm run build` 0 错（`tsc -b && vite build`）；`npm run lint` 0 error（80 warning 既有）；`npx vitest run` **27 文件 385 通过**（galleryPhoto 24 → 32，新增 8 条 AY）；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张（非拍照态未改 UI：gallery dHash 仍 `9693134bd4707030`，仅统计微抖动 luma 25.05 → 25.32 / contrast 29.77 → 29.85 / saturation 39.29 → 39.33，`baseline-hashes.json` 已还原 HEAD 不入 AY 提交）→ `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15、AR 15/15、AS 15/15、AT 14/14、AU 14/14、AV 13/13、AW 13/13、AX 12/12、AY **14/14** 全部 PASS。26 步门禁链（`.tmp/run-ay-gates.ps1`，07:38:18 → 08:33:28 约 55 分钟）全部 exit=0；AY 无头脚本在门禁链内一次通过（14 项含 Pillow 复核 6 个导出成片的真实格式与像素尺寸：PNG 1600×681 / JPEG 1600×681 / WEBP 1600×681 / JPEG 3200×1362 / WEBP 3200×1800 / WEBP 3200×1362）。
- **范围**：改动 `src/ui/galleryPhoto.ts`、`src/ui/GalleryUI.tsx`、`src/App.tsx`、`src/ui/__tests__/galleryPhoto.test.ts`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 `src/three/*` / GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖；非拍照态画面与面板无变化（视觉基线 gallery 不随 AY 改动）。工作树另有一处与本阶段无关的既有未提交改动 `src/ui/GalleryFilmPlayer.tsx`（`text-[Npx]` → `text-xs`），不纳入 AY 提交。
- **复现命令**：

```powershell
node .tmp/gallery-format-ay.mjs                              # 14 项无头验收 + 3 张截图 + 6 个导出成片 + Pillow 复核（约 4 分钟；依赖 .tmp/ay-verify-images.py）
python .tmp/ay-compare.py                                    # 三格式并排体积对比图 03-format-size-compare.jpg + shot-stats.json
node .tmp/gallery-photo-ax.mjs                               # 阶段 AX 回归（12 项）
node .tmp/gallery-shadow-aw.mjs                              # 阶段 AW 回归（13 项）
node .tmp/gallery-accent-av.mjs                              # 阶段 AV 回归（13 项）
node .tmp/gallery-accent-au.mjs                              # 阶段 AU 回归（14 项）
node .tmp/gallery-wb-at.mjs                                  # 阶段 AT 回归（14 项）
node .tmp/gallery-shaper-dist-as.mjs                         # 阶段 AS 回归（15 项）
node .tmp/gallery-shaper-elev-ar.mjs                         # 阶段 AR 回归（15 项）
node .tmp/gallery-shaper-aq.mjs                              # 阶段 AQ 回归（15 项）
node .tmp/gallery-dof-ap.mjs                                 # 阶段 AP 回归（14 项）
node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs # 阶段 AO / AN 回归（11 / 10 项）
node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs  # 阶段 AM / AL 回归（11 / 10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs       # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs       # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```
