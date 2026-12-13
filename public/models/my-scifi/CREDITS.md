# my-scifi 外部模型来源（Poly Pizza · 自动抓取）

## rover
- 来源: https://poly.pizza/m/WRd1piJOfh
- 文件: rover.glb · 353 KB
- 授权: Public Domain (CC0)
- 作者/标题: unknown
- 抓取日期: 2026-11-06

## command-pod
- 来源: https://poly.pizza/m/5m29ktvPyZy
- 文件: command-pod.glb · 751 KB
- 授权: CC-BY 3.0
- 作者/标题: unknown
- 抓取日期: 2026-11-06

## command-pod-b
- 来源: https://poly.pizza/m/8oI7oWBA1V8
- 文件: command-pod-b.glb · 163 KB
- 授权: CC-BY 3.0
- 作者/标题: unknown
- 抓取日期: 2026-11-06

## pipes-a
- 来源: https://poly.pizza/m/GB6AFkoiZb
- 文件: pipes-a.glb · 20 KB
- 授权: Public Domain (CC0)
- 作者/标题: unknown
- 抓取日期: 2026-11-06

## pipes-b
- 来源: https://poly.pizza/m/LqinclZKTn
- 文件: pipes-b.glb · 58 KB
- 授权: Public Domain (CC0)
- 作者/标题: unknown
- 抓取日期: 2026-11-06

## pipes-c
- 来源: https://poly.pizza/m/CpCnSuo786
- 文件: pipes-c.glb · 30 KB
- 授权: Public Domain (CC0)
- 作者/标题: unknown
- 抓取日期: 2026-11-06


## rover-hi.glb（重型运输车 · 高细节换装件）

- 文件: rover-hi.glb · 324 KB（7346 tris / 5 mesh / 独立六轮 / 1 贴图）
- 授权: Public Domain (CC0 1.0)
- 作者/标题: dook（Poly Pizza #tzOLXetacM）
- 抓取日期: 2026-11-06
- 备注: 替换 rover.glb（Quaternius 低模，文件保留可回滚）；落点/碰撞/标签不变
## __pptest
- 来源: https://poly.pizza/m/WRd1piJOfh
- 文件: __pptest.glb · 353 KB
- 授权: Public Domain (CC0)
- 作者/标题: unknown
- 抓取日期: 2026-11-06

---

## G9/G10 接入登记（2026-11-07，美术规格 §5.3 A1 · 随 `models/` 分发的署名台账）

> 本节为 **A1 交付与溯源信息**（原文件 → 部署副本映射），**不是新增作者署名条目**；
> 作者 / 许可 / 页面逐字沿用根 `CREDITS.md §8`（作者名单唯一真相源），不另造名单（B1）。
> 许可全文 https://creativecommons.org/licenses/by/3.0/；**仅重命名 + 拷贝，未修改模型文件本身**
> （不烘焙顶点色 / 不换贴图 / 不做离线 grime pass）；`manifest.json` 抓取日期 **2026-11-07**。

| 模型名 | 作者 | 许可 | 页面 | 部署副本 | 原文件 |
|---|---|---|---|---|---|
| Mech Assault Walker | Alimayo Arango | CC-BY 3.0 | https://poly.pizza/m/6s3_n8xzzvo | `public/models/my-scifi/g9-mech-walker.glb` | `reference-models/candidates-2026-11-07/mech_walker_pp.glb` |
| Robot Arm | Yali Izzo | CC-BY 3.0 | https://poly.pizza/m/1JbGi41I1l1 | `public/models/my-scifi/g9-robot-arm.glb` | `reference-models/candidates-2026-11-07/robot_arm_pp.glb` |
| Hover Fighter: Beetle | Aaron Clifford | CC-BY 3.0 | https://poly.pizza/m/9teac58P9uv | `public/models/my-scifi/g10-hover-fighter.glb` | `reference-models/candidates-2026-11-07/hover_fighter_pp.glb` |

- 抽象化：`mech_walker` 定位「工程维修机甲」（非 assault 武装语义）；`hover_fighter` 定位「救援 / 垂直起降飞行器」，沿用根 `CREDITS.md §8`「须抽象化，不照抄歼-20C 造型」——与「不使用电影同人仿制模型」红线一致。
- 接线：落点真相源 `src/three/lunaBaseLayout.ts` 的 `LUNA_LANDMARKS`；组件 `src/three/LunaBaseExternal.tsx <G9G10Assets />`。

