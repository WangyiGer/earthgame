# 太阳系星图贴图授权与来源

本目录只存放太阳系星图使用的反照率、行星环与星空背景贴图。行星本体由 `src/three/solar/SolarSystemScene.tsx` 以程序化球体生成，没有使用第三方行星 GLB。

## Solar System Scope — CC BY 4.0

来源：<https://www.solarsystemscope.com/textures/>
许可：Creative Commons Attribution 4.0 International（<https://creativecommons.org/licenses/by/4.0/>）
获取日期：2026-11-25
署名：**Planet textures © Solar System Scope (solarsystemscope.com), CC BY 4.0.**

| 文件 | 用途 |
| --- | --- |
| `2k_mercury.jpg` | 水星反照率 |
| `2k_venus_atmosphere.jpg` | 金星大气反照率 |
| `2k_mars.jpg` | 火星反照率 |
| `2k_jupiter.jpg` | 木星反照率 |
| `2k_saturn.jpg` | 土星反照率 |
| `2k_saturn_ring_alpha.png` | 土星环径向透明度/颜色 |
| `2k_uranus.jpg` | 天王星反照率 |
| `2k_neptune.jpg` | 海王星反照率 |
| `2k_sun.jpg` | 太阳日面 |
| `2k_stars_milky_way.jpg` | 银河背景球 |

处理方式：仅在 GPU 内做 mipmap、UV 重映射和色彩空间转换；未把贴图用于训练或再分发。CC BY 4.0 要求保留上述署名与许可链接。

## NASA / JHUAPL / SwRI — 冥王星

| 文件 | 来源 |
| --- | --- |
| `pluto-color-map.jpg` | NASA/JHUAPL/SwRI，New Horizons 冥王星增强色图；<https://assets.science.nasa.gov/dynamicimage/assets/science/psd/solar/2023/09/p/l/pluto_color_mapmosaic_preview.jpg?w=1400&h=700&fit=clip> |

NASA 图像通常为公共领域；本图按 NASA 媒体使用规范保留 `NASA/JHUAPL/SwRI` 署名。

## 地球贴图

| 文件 | 说明 |
| --- | --- |
| `../earth_day_natural_2048.jpg` | 仓库原有地球日面贴图，本轮未替换 |
| `../earth-clouds-alpha-2k.png` | 仓库原有地球云层 alpha 贴图，本轮未替换 |

这两张是项目早期资产，仓库内没有记录原始下载 URL；在对外商业分发前应补充核对原始来源与许可。本轮只读取，不重新分发。

## 未采用 / 已删除

- `2k_pluto_fictional.jpg`：Solar System Scope 对应文件返回 404，未使用。
- `pluto-nasa.jpg`：`photojournal.jpl.nasa.gov` 直链返回 HTML 错误页，已删除。
