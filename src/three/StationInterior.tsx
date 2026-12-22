/* eslint-disable react-refresh/only-export-components -- 拆分入口：保留默认导出并统一再导出拆出模块 */
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Stars, useGLTF } from '@react-three/drei'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useGame } from '../store/useStore'
import FirstPersonController from './FirstPersonController'
import RocketSequence from './RocketSequence'
import { ReturnStageController, ReturnStageVisuals } from './rocket/ReturnStage'
import InteractionDoor from './InteractionDoor'
import StationInteriorFX from './StationInteriorFX'
import { STATION_EARTH_DOOR, STATION_LUNA_DOOR } from './FirstPersonController'
import { StationToEarthLaunch } from './PlayerTravel'
import { STATION_RING, STATION_COLUMNS, STATION_COLUMN_SKIP } from '../game/stationLayout'
import StationOutfitting from './StationOutfitting'
import StationCabins from './station/StationCabins'
import StationQuarters from './station/StationQuarters'
import ObservatoryDome from './station/ObservatoryDome'
import MossCoreBay from './station/MossCoreBay'
import MedicalCargoBay from './station/MedicalCargoBay'
import StationAstroneerKit, { ASTRO, RBox, frosted, mergedRBoxes, resin } from './station/StationAstroneerKit'
import { useDisposeOnUnmount } from './useDisposeOnUnmount'
import StationWallKit from './station/StationWallKit'
import StationHallEndWall from './station/StationHallEndWall'
import StationHallCeilFloor from './station/StationHallCeilFloor'
import AirlockBulkhead from './station/AirlockBulkhead'
import { AirlockGate, DoorLockScreen, RouteDoorSign, StationWindowBand, SteamVent } from './stationInteriorAirlock'
import { ArrivalCamera, StationArrivalBlend, StationArrivalGate, StationExposure } from './stationInteriorArrival'
import { RAYCAST_OFF, STATION_GLB_POS, STATION_GLB_SCALE, STATION_GLB_URL, StationEnvMap, useStationAssets } from './stationInteriorCore'
import { AtriumCoreDressing, AtriumRailing, HallDressing, StationCrew, StationDressing, StationJunctionIdentities, StationWindowISS } from './stationInteriorDressing'
import { registerAimTarget } from './facility/aimTargetRegistry'
import { STATION_EARTH_DOOR_KEY, STATION_LUNA_DOOR_KEY } from './aimStaticTargets'

function StationModel() {
  const { scene } = useGLTF(STATION_GLB_URL)
  const cloned = useMemo(() => {
    const clone = scene.clone()
    // §223 Astroneer 画风重映（方案 §1.2 GLB 8 材质表）：废弃 §149「暗舱压暗」口径——
    // 地板不再 ×0.6、HoloGlow 不再 ×0.22、DarkMetal 去近黑贴图改磨砂中灰；
    // 白甲暖白、窗带读作「窗外天光」、全息/暖光统一到青绿/蜜黄 Token。
    clone.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return
      const mesh = obj as THREE.Mesh
      mesh.castShadow = true
      mesh.receiveShadow = true
      const src = mesh.material as THREE.MeshStandardMaterial
      if (!src || !src.isMeshStandardMaterial) return
      // 逐实例克隆，避免污染 useGLTF 缓存中的原始材质
      const mat = src.clone()
      mesh.material = mat
      const envBefore = mat.envMapIntensity
      switch (mat.name) {
        case 'STA_WhiteArmor':
          // §247 电影原色：冷调浅钢灰舱壁（原片不是奶油暖白），
          // 略提金属度让顶灯在弧面上留一条硬高光，粗糙度中档保留磨砂感
          mat.color.set('#d2d8df')
          mat.metalness = 0.24
          mat.roughness = 0.52
          mat.envMapIntensity = 1.0
          mat.emissiveIntensity = 0
          break
        case 'STA_FloorPlate':
          // §247：原片地板是深色钢格栅/防滑板，不是米白地砖。
          // 压深 + 提金属度 + 降粗糙 → 能映出顶灯与全息青环的条状倒影，脚下立刻有纵深
          mat.color.set('#7d858f')
          mat.metalness = 0.4
          mat.roughness = 0.44
          mat.envMapIntensity = 1.1
          mat.emissiveIntensity = 0
          break
        case 'STA_DarkMetal':
          // 立柱/天花桁架/门洞结构：原片是比舱壁明显更深的冷灰钢，靠明度差拉开层次
          mat.map = null
          mat.color.set('#79828c')
          mat.metalness = 0.62
          mat.roughness = 0.4
          mat.envMapIntensity = 1.3
          mat.emissiveIntensity = 0
          break
        case 'STA_WindowBands':
          // §245 舷窗必须「看得见外面」：旧口径把窗带做成自发光实心板（emissive 1.3），
          // 站内所有舷窗读成一块发白墙面，窗外地球/星空全部被挡。改为低不透明度玻璃，
          // 保留冷调边缘光但不再遮景；depthWrite=false 避免与窗外远景抢深度。
          mat.color.set(ASTRO.glass)
          mat.emissive.set('#dff6ff')
          mat.emissiveIntensity = 0.18
          mat.transparent = true
          mat.opacity = 0.14
          mat.depthWrite = false
          mat.roughness = 0.08
          mat.metalness = 0
          mat.envMapIntensity = 0.5
          break
        case 'STA_HoloGlow':
          // §247：原片全息/屏幕是冷青蓝，薄荷绿偏卡通
          // §252：0.85 → 0.5。GLB 的地面灯带 / 天花滑板都挂这个材质，0.85 在 Bloom 阈值
          //       0.88 之上被烧成一片纯白青（门槛处一条 0.2 宽的过曝带），降到 0.5 才读成「灯带」。
          mat.color.set(ASTRO.teal)
          mat.emissive.set('#4fd2e8')
          mat.emissiveIntensity = 0.5
          break
        case 'STA_WarmGlow':
          mat.emissive.set('#ffb066')
          mat.emissiveIntensity = 1.0
          break
        case 'STA_WarningHazard':
          mat.emissive.set('#ff8a3d')
          mat.emissiveIntensity = 0.35
          break
        case 'STA_Beacon':
          mat.emissiveIntensity = 1.0
          break
        default:
          mat.emissiveIntensity = 0.2
      }
      // §247 修复：这一行原本无条件把 envMapIntensity 覆写成 0.75，
      // 上面每个 case 里调的 0.95 / 0.8 / 1.25 / 0.5 全部作废（§246 的反射调参其实没生效）。
      // 改为「只在没有显式设定过时兜底」。
      if (mat.envMapIntensity === envBefore) mat.envMapIntensity = 0.75
      mat.needsUpdate = true
    })

    /* §245 门洞 / 立柱让位 + 舷窗开口（着色器级）
     * ① 舷窗：原 GLB 外筒 7.43 内壁是整片实心白甲，只有 5° 一根的窄缝，站内几乎看不到窗外。
     *    在 STA_WhiteArmor 片元里按世界坐标裁掉「外筒 r>7.32 且 y 0.40…1.52」的环带；
     *    不拆几何、不改索引，切口是干净的矩形（三角形级切割会出锯齿三角窗）。
     * ② 气闸门洞：连接走道在 x≈0.12 被外筒墙带堵死、x≈-0.55 还有一道内舱壁，
     *    玩家开闸后是「穿过一堵墙」进环廊 → 按 AirlockGate 腔体尺寸切到顶。
     * ③ 0° 立柱：柱位正好落在气闸出口轴线上，玩家一开门就撞柱 → 连同柱上的橙色
     *    落管/青色屏整根让位（柱廊在入口断开是常规做法），灯具/点光按 index 跳过。
     * 地板（FloorPlate）与玻璃（WindowBands）不参与裁切，避免地面开洞、窗外被切。 */
    const SKIP_CLEAR = new Set(['STA_FloorPlate', 'STA_WindowBands'])
    /**
     * §246 画质：无贴图硬表面细节。GLB 是纯色 PBR，白甲/地板没有任何分块，
     * 大面在明暗里就是一整片塑料 —— 这里按**世界坐标**切分格（不依赖 UV），
     * 格缘压暗成细缝、每格再给 ±3% 的亮度与粗糙度随机，读起来是「拼装板」而不是一张白纸。
     * 缝宽只有 1~2 cm（世界单位 0.012），近看是接缝、远看是分块节奏。
     */
    const PANEL: Record<string, { cell: number; seam: number; dark: number; tint: number }> = {
      STA_WhiteArmor: { cell: 0.62, seam: 0.012, dark: 0.86, tint: 0.05 },
      STA_FloorPlate: { cell: 0.44, seam: 0.01, dark: 0.78, tint: 0.06 },
    }
    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh || Array.isArray(mesh.material)) return
      const mat = mesh.material as THREE.MeshStandardMaterial
      if (!mat) return
      const panel = PANEL[mat.name]
      const cut = !SKIP_CLEAR.has(mat.name)
      if (!cut && !panel) return
      const cx = STATION_RING.cx.toFixed(3)
      const cz = STATION_RING.cz.toFixed(3)
      const coreA = ((11.25 * Math.PI) / 180).toFixed(4)
      const col0 = STATION_COLUMNS[STATION_COLUMN_SKIP]
      const bandCut = mat.name === 'STA_WhiteArmor'
      // §本轮站内精修：STA_WarningHazard 网格里除了站内警示条，还带着一圈半径 ~40 的
      // **外筒外包皮**（几何包围球半径 40.9）。它没参与舷窗裁切，从 45° 舷窗望出去就是
      // 一大片带黑点的橙红曲面 —— 之前被误认成「窗外红色熔岩星球 / 姊妹站」的元凶。
      // 这里把 r > 7.16（外筒内壁之外）的片元全部裁掉：站内警示条（r<7.1）保留，外包皮消失。
      const hazardCut = mat.name === 'STA_WarningHazard'
      const panelDecl = panel
        ? `  vec3 pnlP = vWinWPos / ${panel.cell.toFixed(3)};
  vec3 pnlF = abs(fract(pnlP) - 0.5);
  float pnlSeam = smoothstep(0.0, ${panel.seam.toFixed(3)}, min(min(pnlF.x, pnlF.y), pnlF.z));
  vec3 pnlId = floor(pnlP);
  float pnlRnd = fract(sin(dot(pnlId, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  // §247 二级细分格：大板里套半格小板，缝更细更浅 —— 原片舱壁是「大分块 + 小检修板」两级节奏
  vec3 subP = vWinWPos / ${(panel.cell * 0.5).toFixed(3)};
  vec3 subF = abs(fract(subP) - 0.5);
  float subSeam = smoothstep(0.0, ${(panel.seam * 0.55).toFixed(4)}, min(min(subF.x, subF.y), subF.z));
  ${
    mat.name === 'STA_WhiteArmor'
      ? `// §247 墙脚 / 顶角压暗：原片舱壁与地板、天花的交界都是暗的，
  // 这条廉价 AO 渐变让「墙立在地上」而不是浮在一片同色里
  float junc = smoothstep(0.16, 0.66, vWinWPos.y) * (1.0 - smoothstep(1.92, 2.46, vWinWPos.y));
  float aoGrad = mix(0.72, 1.0, junc);`
      : 'float aoGrad = 1.0;'
  }`
        : ''
      // §246 关键：three 的程序缓存键默认取 onBeforeCompile 的**函数源码**，
      // 而这里所有材质共用同一个闭包 —— 白甲与地板会拿到同一个 key，
      // 于是「地板程序」被白甲复用，门洞/开窗的 discard 整段丢失（表现为中庭又变成实心墙）。
      // 必须显式把材质名 + 是否参与裁切编进 key。
      mat.customProgramCacheKey = () => `station-${mat.name}-cut${cut ? 1 : 0}-panel${panel ? 1 : 0}`
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vWinWPos;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vWinWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vWinWPos;')
          .replace(
            'void main() {',
            `void main() {
  float winR = length(vWinWPos.xz - vec2(${cx}, ${cz}));
  float winA = atan(vWinWPos.z - (${cz}), vWinWPos.x - (${cx}));
  bool inBand = vWinWPos.y > 0.40 && vWinWPos.y < 1.52 && winR > 7.32 && winR < 7.62;
  bool linkGap = vWinWPos.x > -1.4 && abs(vWinWPos.z) < 1.0; // 连接走道/气闸段不切
  bool doorway = vWinWPos.y > 0.06 && vWinWPos.y < 2.60 &&
                 vWinWPos.x > -0.72 && vWinWPos.x < 0.28 && abs(vWinWPos.z) < 0.80;
  // §245 到站厅 ↔ 气闸前室的隔墙（x≈1.54）原本是整片实心白甲，玩家出电梯后
  // 走到头是一堵墙，气闸前室成了进不去的壁橱 —— 按门洞轴线开一道带门楣的开口。
  bool hallDoor = vWinWPos.y > 0.06 && vWinWPos.y < 2.05 &&
                  abs(vWinWPos.x - 1.54) < 0.26 && abs(vWinWPos.z) < 0.86;
  bool doorColumn = vWinWPos.y > 0.06 && vWinWPos.y < 2.62 &&
                    length(vWinWPos.xz - vec2(${col0.x.toFixed(3)}, ${col0.z.toFixed(3)})) < 0.56;
  // §245 地球电梯门洞：到站厅远端 x≈3.50 是实心隔墙，原「电梯门」只是贴墙一块 0.5×0.43 的小板，
  // 门叶还朝墙里，玩家只看到一块黑板。按 1.2 宽 / 0.92 高的门洞切开，露出后面的电梯井。
  bool elevatorDoor = vWinWPos.y > 0.06 && vWinWPos.y < 1.02 &&
                      abs(vWinWPos.x - 3.50) < 0.26 && abs(vWinWPos.z) < 0.72;
  // §245 中庭内筒：r≈3.55 的白甲内衬一直砌到 1.38（≈4.6 m），眼高 0.54 平视时
  // 整个中庭被一堵白墙糊死，只有抬头才看得到全息环 —— 只留 0.42 高的实心护栏，
  // 其上交给玻璃（GLB 玻璃带本身从 0.68 起，0.42…0.70 由 AtriumRailing 补一段）。
  bool innerOpen = vWinWPos.y > 0.42 && vWinWPos.y < 1.40 &&
                   winR > 3.44 && winR < 3.68;
  // §274.2 核心舱竖向清玻窗：只在 11.25° 局部把白甲切到 1.96，让暖环从横缝提升到窗心
  bool coreWindow = vWinWPos.y > 1.40 && vWinWPos.y < 1.96 &&
                    winR > 3.44 && winR < 3.68 &&
                    abs(atan(sin(winA - ${coreA}), cos(winA - ${coreA}))) < 0.115;
${panelDecl}
  ${cut ? 'if (doorway || hallDoor || doorColumn || elevatorDoor) discard;' : ''}
  ${cut && bandCut ? 'if (inBand && !linkGap) discard;\n  if (innerOpen || coreWindow) discard;' : ''}
  ${cut && hazardCut ? 'if (winR > 7.16) discard;' : ''}`,
          )
        if (panel) {
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <color_fragment>',
              `#include <color_fragment>
  diffuseColor.rgb *= mix(${panel.dark.toFixed(3)}, 1.0, pnlSeam) * mix(0.93, 1.0, subSeam) * (1.0 + (pnlRnd - 0.5) * ${panel.tint.toFixed(3)}) * aoGrad;`,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              `#include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor * mix(1.25, 1.0, pnlSeam) * (1.0 + (pnlRnd - 0.5) * 0.4), 0.04, 1.0);`,
            )
        }
      }
      mat.needsUpdate = true
    })
    return clone
  }, [scene])
  return <primitive object={cloned} scale={STATION_GLB_SCALE} position={STATION_GLB_POS} />
}

// ---------------------------------------------------------------------------
// 阶段 CA：电梯门套 / 月港闸墙装饰 / 廊灯灯具的匿名小件合并（29 个匿名 RBox + 11 只灯具 → 8 个网格）
// 原先每个 RBox / 胶囊各自内联 <meshStandardMaterial>，导致 1 件 = 1 draw call + 1 材质 + 1 几何；
// 这里按材质逐项复刻参数后合并（RBox 圆角由 mergedRBoxes 复刻：分段 2 / 半径钳到最短边 45% / 下限 0.002）。
// ---------------------------------------------------------------------------

const LIFT_FRAME_MAT = frosted(ASTRO.softGrey)
const TEAL_MARKER_MAT = resin(ASTRO.teal, 1.15)
const COLUMN_LAMP_MAT = resin('#dcecff', 1.5)

type RBoxSpec = Parameters<typeof mergedRBoxes>[0][number]

/** 电梯门套：两立柱 + 门楣（3 → 1） */
function buildLiftFrame(): THREE.BufferGeometry {
  return mergedRBoxes([
    { p: [3.46, 0.51, 0.66], s: [0.12, 1.02, 0.1], rad: 0.03 },
    { p: [3.46, 0.51, -0.66], s: [0.12, 1.02, 0.1], rad: 0.03 },
    { p: [3.46, 1.02, 0], s: [0.12, 0.1, 1.42], rad: 0.03 },
  ])
}

/** 青色树脂灯条：电梯门两侧呼梯灯 ×2 + 月港闸墙加强肋状态灯 ×2（4 → 1） */
function buildTealMarkers(): THREE.BufferGeometry {
  return mergedRBoxes([
    { p: [3.49, 0.55, 0.74], s: [0.022, 0.46, 0.03], rad: 0.006 },
    { p: [3.49, 0.55, -0.74], s: [0.022, 0.46, 0.03], rad: 0.006 },
    { p: [-14.75, 1.2, 1.12], s: [0.02, 0.9, 0.09], rad: 0.008 },
    { p: [-14.75, 1.2, -1.12], s: [0.02, 0.9, 0.09], rad: 0.008 },
  ])
}

/** 月港闸墙分格缝（2 横 + 2 竖，4 → 1） */
function buildLunaSeams(): THREE.BufferGeometry {
  return mergedRBoxes([
    { p: [-14.804, 0.82, 0], s: [0.012, 0.018, 4.5], rad: 0.004 },
    { p: [-14.804, 1.74, 0], s: [0.012, 0.018, 4.5], rad: 0.004 },
    { p: [-14.804, 1.24, 1.3], s: [0.012, 1.86, 0.018], rad: 0.004 },
    { p: [-14.804, 1.24, -1.3], s: [0.012, 1.86, 0.018], rad: 0.004 },
  ])
}

/** 月港闸墙通风格栅：两侧各 5 条横百叶（10 → 1） */
function buildLunaLouvers(): THREE.BufferGeometry {
  const items: RBoxSpec[] = []
  for (const side of [1, -1]) {
    for (let i = 0; i < 5; i++) {
      items.push({ p: [-14.8, 2.02 - i * 0.05, side * 2.12], s: [0.014, 0.022, 0.3], rad: 0.005 })
    }
  }
  return mergedRBoxes(items)
}

/** 月港闸墙两侧加强肋（2 → 1） */
function buildLunaRibs(): THREE.BufferGeometry {
  return mergedRBoxes([
    { p: [-14.84, 1.24, 1.12], s: [0.17, 1.94, 0.1], rad: 0.02 },
    { p: [-14.84, 1.24, -1.12], s: [0.17, 1.94, 0.1], rad: 0.02 },
  ])
}

/** 月港闸墙检修口盖板（2 → 1） */
function buildLunaHatches(): THREE.BufferGeometry {
  return mergedRBoxes([
    { p: [-14.8, 1.62, 1.72], s: [0.035, 0.34, 0.56], rad: 0.012 },
    { p: [-14.8, 1.62, -1.72], s: [0.035, 0.34, 0.56], rad: 0.012 },
  ])
}

/** 月港舱门门框：两立柱 + 门楣（3 → 1） */
function buildLunaDoorJamb(): THREE.BufferGeometry {
  return mergedRBoxes([
    { p: [-14.69, 0.52, 0.66], s: [0.1, 1.04, 0.12], rad: 0.03 },
    { p: [-14.69, 0.52, -0.66], s: [0.1, 1.04, 0.12], rad: 0.03 },
    { p: [-14.69, 1.0, 0], s: [0.1, 0.12, 1.44], rad: 0.03 },
  ])
}

/** 环形回廊贴壁灯灯具：立柱位均布 ×11（0° 位已为气闸出口让位，跳过 i===0）→ 1 个合并几何 */
function buildColumnFixtures(): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = []
  const m = new THREE.Matrix4()
  STATION_COLUMNS.forEach((c, i) => {
    if (i === 0) return
    const rotY = Math.atan2(STATION_RING.cx - c.x, STATION_RING.cz - c.z)
    const g = new THREE.CapsuleGeometry(0.05, 0.3, 4, 10)
    m.makeRotationY(rotY).setPosition(c.x, 1.9, c.z)
    g.applyMatrix4(m)
    geos.push(g)
  })
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

/** 电梯门套 + 月港闸墙装饰的合并网格（7 个 mesh，坐标均为站内绝对坐标；点光/门叶仍留在原组件） */
function StationDoorDressing() {
  const geos = useMemo(
    () => ({
      liftFrame: buildLiftFrame(),
      tealMarkers: buildTealMarkers(),
      lunaSeams: buildLunaSeams(),
      lunaLouvers: buildLunaLouvers(),
      lunaRibs: buildLunaRibs(),
      lunaHatches: buildLunaHatches(),
      lunaDoorJamb: buildLunaDoorJamb(),
    }),
    [],
  )
  useDisposeOnUnmount(geos.liftFrame, geos.tealMarkers, geos.lunaSeams, geos.lunaLouvers, geos.lunaRibs, geos.lunaHatches, geos.lunaDoorJamb)
  return (
    <>
      <mesh name="station-lift-frame" geometry={geos.liftFrame} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...LIFT_FRAME_MAT} />
      </mesh>
      <mesh name="station-teal-markers" geometry={geos.tealMarkers} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...TEAL_MARKER_MAT} />
      </mesh>
      <mesh name="station-luna-seams" geometry={geos.lunaSeams} raycast={RAYCAST_OFF}>
        <meshStandardMaterial color="#7f8a95" metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh name="station-luna-louvers" geometry={geos.lunaLouvers} raycast={RAYCAST_OFF}>
        <meshStandardMaterial color="#5b6672" metalness={0.45} roughness={0.5} />
      </mesh>
      <mesh name="station-luna-ribs" geometry={geos.lunaRibs} raycast={RAYCAST_OFF}>
        <meshStandardMaterial color="#aeb7bf" metalness={0.35} roughness={0.48} envMapIntensity={0.8} />
      </mesh>
      <mesh name="station-luna-hatches" geometry={geos.lunaHatches} raycast={RAYCAST_OFF}>
        <meshStandardMaterial color="#9aa4ad" metalness={0.3} roughness={0.5} envMapIntensity={0.7} />
      </mesh>
      <mesh name="station-luna-door-frame" geometry={geos.lunaDoorJamb} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...LIFT_FRAME_MAT} />
      </mesh>
    </>
  )
}

/** 环廊贴壁灯具 ×11 → 1 个合并胶囊（原 11 mesh / 11 材质 / 11 几何；点光仍在 StationVisuals 灯表内） */
function StationColumnFixtures() {
  const geo = useMemo(buildColumnFixtures, [])
  useDisposeOnUnmount(geo)
  return (
    <mesh name="station-column-fixtures" geometry={geo} raycast={RAYCAST_OFF}>
      <meshStandardMaterial {...COLUMN_LAMP_MAT} />
    </mesh>
  )
}

// ---------------------------------------------------------------------------
// 气闸门：AirlockDoor 旋转双叶（E 开启·碰撞联动）+ 门框装饰
// ---------------------------------------------------------------------------

/**
 * §BE 站内静态视觉层（模型 / 灯光 / 雾 / 陈设 / 装具）—— 纯视觉、无逻辑副作用。
 * ----------------------------------------------------------------
 * 抽出来的唯一目的：到站白幕那一下会同步编译 ~39 个着色器程序（实测单帧 16.9s）。
 * 交会/对接段由 `StationPrewarm` 把这一层经 R3F `createPortal` 挂进一个**游离的 THREE.Scene**，
 * 用同一渲染器 `compileAsync` 预热 —— 预热产物按 cacheKey 进渲染器的全局 program 表，
 * 到站真实挂载时直接命中，不再现编。
 *
 * ⚠️ 灯表必须完整留在本组件内（含 AirlockGate→AirlockDoor、InteractionDoor×2 各自的点光）：
 * three 的 program cacheKey 含 numPointLights/numDirLights/…，预热场景与站内实景差一盏灯，
 * 全部 39 个 key 都会失配（= 白预热）。加灯/删灯只改这里，不要挪进逻辑层。
 */
export function StationVisuals({ envScene }: { envScene?: THREE.Scene }) {
  const { signEarth, signLuna } = useStationAssets()
  return (
    <>
      <Stars radius={120} depth={40} count={2600} factor={2.2} saturation={0} fade speed={0.2} />
      <fogExp2 attach="fog" args={['#061019', 0.017]} />
      {/* §270 电影化光比：环境光/半球光收回，主方向光抬到 0.9，让舱板、立柱、护栏有明确的
          受光面与暗面；暖色仍只留给到站厅/工作灯，冷白顶灯负责结构，橙红只做警示点缀。 */}
      <ambientLight intensity={0.24} color="#dbe8f7" />
      <hemisphereLight intensity={0.2} color="#cfe2ff" groundColor="#3d464f" />
      {/* 站内主方向光：从舷窗上方斜射的冷白天光，给中庭鼓面 / 地板 / 立柱一条明确的光比。
          §246：不再投 1024 阴影 —— 覆盖 26 单位的阴影贴图在近景是「块状黑三角」，
          比没有阴影更伤画质；落地感交给 N8AO 的接触阴影。 */}
      <directionalLight position={[-4.4, 4.8, 3.2]} intensity={0.9} color="#e9f2ff" />
      {/* 环形回廊贴壁灯 ×12（立柱位均布）：暖白点光 + 胶囊形树脂灯具（name 保留给 e2e-station-detail S2）
          §245：0° 位立柱已为气闸出口让位（着色器裁掉柱身），灯具/点光同步跳过，避免半空一盏灯。
          阶段 CA：11 只胶囊灯具（同参内联材质）并为 1 个合并几何 station-column-fixtures（点光与顺序不动）。 */}
      {STATION_COLUMNS.map((c, i) => {
        if (i === 0) return null
        return (
          <pointLight
            key={i}
            position={[c.x, 1.9, c.z]}
            intensity={i % 2 === 0 ? 1.15 : 0.95}
            distance={11}
            decay={1.7}
            color="#e6f0ff"
          />
        )
      })}
      <StationColumnFixtures />
      {/* 到站厅：顶部主灯 ×2（暖白主导，配 OrbLamps 两颗大灯）
          §246 画质：与环境贴图叠加后整厅过曝（白墙裁到 255、地板分格全被吃掉），
          四盏点光统一降到 0.72/0.55/0.45/0.7，让 N8AO 与分格缝重新读得出来 */}
      <pointLight position={[2.0, 2.1, 0]} intensity={0.85} distance={8} color="#fff1dc" />
      <pointLight position={[3.9, 2.1, 0]} intensity={0.65} distance={7} color="#fff1dc" />
      {/* §149 暖光点缀：到站厅局部暖光（color 保留 #ffd9a0 给 e2e-station-cine C6） */}
      <pointLight name="station-hall-warm" position={[2.6, 1.5, 0.9]} intensity={0.55} distance={4} color="#ffd9a0" />
      {/* 连接走道补光（气闸区不再黑） */}
      <pointLight position={[0.6, 1.8, 0]} intensity={0.8} distance={3.5} color="#fff1dc" />
      {/* §246：气闸门洞内侧再补一盏短距暖光 —— 着色器把门洞切到顶后，
          腔体深处没有直射光，门框读成一整块黑；这盏灯只照亮门洞内壁（distance 2.2，不外溢） */}
      <pointLight position={[0.12, 1.35, 0]} intensity={0.85} distance={2.2} color="#ffe7c4" />
      {/* GLB 金属材质需要 envMap 反射；RoomEnvironment 零外部依赖（three 内置） */}
      <StationEnvMap scene={envScene} />
      {/* GLB 高精度站内模型 */}
      <StationModel />
      {/* §245 舷窗玻璃带 + 上下窗框（与着色器切出的开口对齐 y 0.40…1.52 / r 7.42） */}
      <StationWindowBand />
      {/* §245 中庭护栏：内筒白甲 0.42 以上切开后的玻璃接续（0.42…0.70 + 扶手） */}
      <AtriumRailing />
      <AtriumCoreDressing />
      {/* H1 动态叠加层：全息台 / 舷窗轨道视差 / 地面引导灯 / 尽头弯头 */}
      <StationInteriorFX />
      {/* §187 就绪探针（逻辑层，见下）：首帧渲染后置位 __stationSceneReady，供换景白幕门控 */}
      {/* 气闸门（碰撞联动 + E 交互） */}
      <AirlockGate />
      {/* §270 气闸门套：门柱/站牌收边/警戒带/光池 */}
      <AirlockBulkhead />
      {/* §149 电影感：门锁状态屏 + 门区蒸汽 */}
      <DoorLockScreen />
      <SteamVent />
      {/* §245 地球电梯：门叶朝厅内（原来 +π/2 是朝墙里，玩家只看到一块黑板），
          尺寸从 0.5×0.43（1.4 m 高的小舱门）放大到 1.1×0.9（≈3 m 客梯门），
          门洞由 StationModel 着色器在 x≈3.50 切开，门后是电梯井。 */}
      <group ref={(g) => registerAimTarget(STATION_EARTH_DOOR_KEY, g)}>
        <InteractionDoor id="station-earth" position={[3.44, 0, 0]} rotation={[0, -Math.PI / 2, 0]} width={1.1} height={0.9} color={ASTRO.teal} leafColor={ASTRO.warmWhite} leafMetalness={0.35} leafRoughness={0.45} />
      </group>
      {/* 阶段 CA：电梯门套（两立柱 + 门楣）+ 门两侧青色呼梯灯条，连同月港闸墙装饰统一由 StationDoorDressing 合并绘制 */}
      <StationDoorDressing />
      {/* 本轮站内精修：门前短距暖白灯 —— 旧版门叶是一整块深蓝黑板 */}
      <pointLight position={[3.0, 1.05, 0]} intensity={0.5} distance={2.4} decay={2} color="#fff1dc" />
      <RouteDoorSign name="station-door-sign-earth" position={STATION_EARTH_DOOR} rotation={[0, -Math.PI / 2, 0]} texture={signEarth} size={[0.5, 0.34]} y={1.32} />
      {/* 本轮站内精修：月球穿梭机舱门（环廊西端 180°）。GLB 在 180° 本身是一个大敞开窗洞
          （隔离 WhiteArmor 实拍：|z|<~1.8、全高都无壁），旧门只是悬在星空前的灰板。
          这里补一面「月港闸墙」bulkhead 把门嵌进去：暖白主墙板 + 灰钢踢脚 + 顶部收边 +
          两侧加强肋 + 青色状态灯条，门套/门楣/暖灯/门牌沿用。 */}
      <RBox size={[0.12, 2.26, 4.7]} radius={0.03} position={[-14.87, 1.23, 0]} name="luna-bulkhead">
        <meshStandardMaterial color={ASTRO.warmWhite} metalness={0.12} roughness={0.52} envMapIntensity={0.75} />
      </RBox>
      <RBox size={[0.16, 0.24, 4.7]} radius={0.02} position={[-14.85, 0.27, 0]}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { roughness: 0.55 })} />
      </RBox>
      <RBox size={[0.16, 0.1, 4.74]} radius={0.02} position={[-14.85, 2.3, 0]}>
        <meshStandardMaterial color="#3d4b5a" metalness={0.45} roughness={0.45} />
      </RBox>
      {/* 阶段 P：月港闸墙分格缝 + 侧区通风格栅（旧版是一整块无分缝的暖白大板，近景读作平板）。
          缝条贴在主墙板正面 x=−14.81 前 4 mm，避开加强肋（z=±1.12）与检修盖板（z 1.44…2.0）。
          阶段 CA：分格缝 / 百叶格栅 / 加强肋 / 青色状态灯条 / 检修盖板 / 月港门套已由 StationDoorDressing 合并绘制。 */}
      <group ref={(g) => registerAimTarget(STATION_LUNA_DOOR_KEY, g)}>
        <InteractionDoor id="station-luna" position={STATION_LUNA_DOOR} rotation={[0, Math.PI / 2, 0]} width={1.1} height={0.9} color={ASTRO.orange} lightColor="#ffe7c4" leafColor={ASTRO.warmWhite} leafMetalness={0.35} leafRoughness={0.45} />
      </group>
      {/* 本轮站内精修：月球穿梭机舱门（环廊西端 180°）原先无门套、无灯 —— 在眼高看过去
          是一块黑大板 + 两条红边。补门框（灰钢）与一盏短距暖白灯，让门叶/门牌可读；
          门洞由 StationModel 着色器 lunaDoor 裁切（x<-14.55，|z|<0.66，y 0.06…1.06）。
          门框（两立柱 + 门楣）阶段 CA 起并入 StationDoorDressing。 */}
      <pointLight position={[-13.85, 1.12, 0]} intensity={0.75} distance={2.8} decay={2} color="#ffe7c4" />
      <RouteDoorSign name="station-door-sign-luna" position={STATION_LUNA_DOOR} rotation={[0, Math.PI / 2, 0]} texture={signLuna} size={[0.5, 0.34]} y={1.32} />
      {/* UEG 工作人员（T7-05）：气闸引导 + 登月舱门旁 */}
      <StationCrew />
      {/* 电影化道具层：EMU 宇航服陈列 + 工业道具（自动碰撞） */}
      <StationDressing />
      {/* §202e 站内二期生活分区：餐饮 75° / 休眠舱区 285°（纯视觉，零碰撞） */}
      <StationQuarters />
      {/* §225 站内三期功能区：观测温室 195° / MOSS 机房 315° / 医疗·货舱 105°（纯视觉，零碰撞） */}
      <ObservatoryDome />
      <MossCoreBay />
      <MedicalCargoBay />
      {/* §198 站内空间优化：交叉段识别 + 舷窗外 ISS 漂移 */}
      <StationJunctionIdentities />
      <StationWindowISS />
      {/* §150 到站厅生活气息：座椅/储物柜/灭火器（贴墙不挡路） */}
      <HallDressing />
      {/* §249 到站厅壁面设备密铺：检修板 / 板框竖肋 / 扶手线槽 / 状态屏 / 铭牌（5 draw call） */}
      <StationWallKit />
      {/* §250 端墙（电梯侧）设备密铺：门套 / 检修板 / 线槽 / 到站信息板（5 draw call） */}
      <StationHallEndWall />
      {/* §251 到站厅天花桁架 + 甲板设备层：桁架 / 灯具格栅 / 线槽 / 检修盖板 / 排水篦子（6 draw call） */}
      <StationHallCeilFloor />
      {/* §203 电影级密度装具层：机柜墙/蓝色IVA扶手/软储物/成束管线/可见灯带/生活分区 */}
      <StationOutfitting />
      {/* §223 Astroneer 零件层：胶囊肋拱 / 粗管线 / 模块地板 / 球形灯 / 气闸玻璃顶盖 */}
      <StationAstroneerKit />
      {/* P1-1 控制舱 / 泊位舱（WP-6 · G1）：环廊外凸可走入小室 + 可达全息台 */}
      <StationCabins />
      {/* §CK 返航舞台（站内月港 → 月面基地）：座舱 + 月面着陆区 + 着陆器，常驻隐藏，返航过场点亮。
          live 仅实景为 true —— 预热门户里的副本不写句柄、不抢宿主相机。灯表 +2（见组件注释）。 */}
      <ReturnStageVisuals live={!envScene} />
    </>
  )
}

/**
 * 领航员号空间站内部 = 静态视觉层（`StationVisuals`，可被预热门户单独挂载）+ 逻辑层（本组件下方）。
 * 逻辑层组件不产灯、不产程序（FirstPersonController / RocketSequence / 抵达闸门等均为纯控制器）。
 */
export default function StationInterior() {
  const playerMode = useGame((s) => s.playerMode)
  const travel = useGame((s) => s.travel)
  return (
    <>
      <StationVisuals />
      {/* §187 就绪探针：首帧渲染后置位 __stationSceneReady，供换景白幕门控 */}
      <StationReadyProbe />
      <StationExposure />
      <StationArrivalGate />
      <StationArrivalBlend />
      <FirstPersonController area="station" />
      <RocketSequence style="shuttle" />
      {/* §CK 返航舞台控制器：返航（station-luna）过场的座舱 / 进近 / 舱外着陆机位导演 */}
      <ReturnStageController />
      {/* 站→地球：电梯上行段（4.2s 后自动切 planet=earth + view=game） */}
      {travel === 'station-earth' && <StationToEarthLaunch />}
      {/* §CM 站→月球不再走 travel==='station-luna'（§CK 起改由 RocketSequence + ReturnStage 的
          station-luna 过场演出负责），旧 StationToLuna 纯运镜分支已删 */}
      {!playerMode && <ArrivalCamera />}
    </>
  )
}

/**
 * §187 换景就绪探针：场景首帧渲染后置位 window.__stationSceneReady，
 * 供 SceneTransitionOverlay 的白幕做「等新场景真的画出来再揭开」门控。
 * 卸载时清零，下一次到站重新计时。
 */
function StationReadyProbe() {
  const fired = useRef(false)
  useFrame(() => {
    if (fired.current) return
    fired.current = true
    ;(window as unknown as Record<string, unknown>).__stationSceneReady = performance.now()
  })
  useEffect(() => {
    return () => {
      ;(window as unknown as Record<string, unknown>).__stationSceneReady = 0
    }
  }, [])
  return null
}

/* ---- 拆出模块统一再导出（外部 from './StationInterior' 导入不变） ---- */
export { RAYCAST_OFF, makeSignTexture, makeLockTexture, useStationAssets, STATION_GLB_URL, STATION_GLB_SCALE, STATION_GLB_POS, StationEnvMap } from './stationInteriorCore'
export { AirlockGate, DoorLockScreen, SteamVent, RouteDoorSign, StationWindowBand } from './stationInteriorAirlock'
export { StationCrew, StationJunctionIdentities, StationWindowISS, StationDressing, HallDressing, AtriumRailing, AtriumCoreDressing } from './stationInteriorDressing'
export { StationExposure, StationArrivalGate, StationArrivalBlend, ArrivalCamera } from './stationInteriorArrival'
