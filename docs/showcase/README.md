# 建模展示馆 · 作品集（docs/showcase）

《移山计划 · 地月方舟》建模展示馆（`?view=gallery`）5 件 Blender 手工硬表面展品的棚拍展示图，
由 Blender 5.3 无头 Cycles（OptiX GPU，128 采样）直接渲染 `public/models/gallery/*.glb`
（与游戏内展示馆同一份资产），Pillow 合成中文版式与数据铭牌。

| 文件 | 内容 |
| --- | --- |
| `lineup.jpg` | 1920×1080 五件同框总览展板（01–05 金属铭牌 + 合计 45,732 tris） |
| `docking-collar.jpg` | 01 对接环组件 · 4,912 tris · 2 材质 · 116.3 KB |
| `engine-nozzle.jpg` | 02 主引擎喷口 · 11,348 tris · 3 材质 · 178.7 KB |
| `he3-cryo-tank.jpg` | 03 氦-3 低温储罐 · 10,408 tris · 3 材质 · 167.0 KB |
| `habitat-module.jpg` | 04 月面居住舱 · 12,688 tris · 4 材质 · 191.5 KB |
| `nav-beacon.jpg` | 05 导航信标塔 · 6,376 tris · 3 材质 · 118.0 KB |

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