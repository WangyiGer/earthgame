import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Stars, useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import ArkUpgrade from './rocket/ArkUpgrade'
import { buildStationEnvScene } from './station/StationEnv'
import { useGame } from '../store/useStore'
import FirstPersonController from './FirstPersonController'
import RocketSequence from './RocketSequence'
import InteractionDoor from './InteractionDoor'
import AirlockDoor from './AirlockDoor'
import StationInteriorFX from './StationInteriorFX'
import { arrivalBlend, beginArrivalBlend, arrivalBlendProgress } from './stationRuntime'
import { useDisposeOnUnmount } from './useDisposeOnUnmount'
import { WALK_EYE } from './camera/groundHeight'
import { STATION_EARTH_DOOR, STATION_LUNA_DOOR } from './FirstPersonController'
import { StationToEarthLaunch, StationToLuna } from './PlayerTravel'
import { STATION_AIRLOCK_ID, STATION_AIRLOCK, STATION_RING, STATION_COLUMNS, STATION_COLUMN_SKIP } from '../game/stationLayout'
import ModelWrapper from './ModelWrapper'
import StationOutfitting from './StationOutfitting'
import StationCabins from './station/StationCabins'
import StationQuarters from './station/StationQuarters'
import ObservatoryDome from './station/ObservatoryDome'
import MossCoreBay from './station/MossCoreBay'
import MedicalCargoBay from './station/MedicalCargoBay'
import StationAstroneerKit, { ASTRO, CANOPY_BASE_Y, PIPE_R, RBox, frosted, mergedColoredRods, resin } from './station/StationAstroneerKit'
import StationWallKit from './station/StationWallKit'
import StationHallEndWall from './station/StationHallEndWall'
import StationHallCeilFloor from './station/StationHallCeilFloor'
import AirlockBulkhead from './station/AirlockBulkhead'
import { collisionRegistry } from './collisionRegistry'

/**
 * 领航员号空间站 · 内部场景（station 视图）
 * ----------------------------------------------------------------
 * GLB 高精度模型：SM_StationInterior.glb（Blender 程序化生成，8 mesh / 8 PBR 材质）
 * 保留：AirlockDoor（碰撞联动 + E 交互）、InteractionDoor ×2、FPS 控制器
 * 尺度：1 unit ≈ 6.35m，玩家眼高 0.26
 */

const RAYCAST_OFF = () => null

// ---------------------------------------------------------------------------
// CanvasTexture 工厂（AirlockDoor 装饰用）
// ---------------------------------------------------------------------------

function makeSignTexture(title: string, subtitle: string, accent: string, titlePx = 44): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 192
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#132437'
  ctx.fillRect(0, 0, 256, 192)
  ctx.strokeStyle = accent
  ctx.lineWidth = 8
  ctx.strokeRect(10, 10, 236, 172)
  ctx.strokeStyle = '#1f3a52'
  ctx.lineWidth = 2
  ctx.strokeRect(22, 22, 212, 148)
  ctx.fillStyle = accent
  ctx.font = `bold ${titlePx}px Arial`
  ctx.textAlign = 'center'
  ctx.fillText(title, 128, 92)
  ctx.fillStyle = '#8fa3b8'
  ctx.font = '26px Arial'
  ctx.fillText(subtitle, 128, 138)
  return new THREE.CanvasTexture(canvas)
}

/** §149 电影感：橙色 CAUTION stencil 警示牌（we2-film-stills/10 的橙红 stencil） */
function makeCautionTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256; c.height = 128
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 256, 128)
  ctx.fillStyle = '#ff6a1a'
  ctx.font = 'bold 52px Arial'
  ctx.textAlign = 'center'
  ctx.fillText('CAUTION', 128, 62)
  ctx.font = 'bold 30px Arial'
  ctx.fillText('气闸 · AIRLOCK', 128, 106)
  return new THREE.CanvasTexture(c)
}

/** §149 电影感：UEG 编号标识（参考帧背包/舱壁编号 stencil） */
function makeUegTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128; c.height = 128
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 128, 128)
  ctx.fillStyle = '#dfe6ee'
  ctx.font = 'bold 56px Arial'
  ctx.textAlign = 'center'
  ctx.fillText('114', 64, 62)
  ctx.fillStyle = '#1a222c'
  ctx.fillRect(24, 76, 80, 30)
  ctx.fillStyle = '#dfe6ee'
  ctx.font = 'bold 22px Arial'
  ctx.fillText('UEG', 64, 98)
  return new THREE.CanvasTexture(c)
}

/** §149 电影感：门锁状态屏（参考帧绿色 UNLOCKED 小屏） */
function makeLockTexture(unlocked: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128; c.height = 64
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#0a1410'
  ctx.fillRect(0, 0, 128, 64)
  ctx.strokeStyle = '#1f3a2a'
  ctx.lineWidth = 4
  ctx.strokeRect(4, 4, 120, 56)
  ctx.fillStyle = unlocked ? '#7cffb2' : '#ff5a3c'
  ctx.font = 'bold 24px monospace'
  ctx.textAlign = 'center'
  ctx.fillText(unlocked ? 'UNLOCKED' : 'LOCKED', 64, 40)
  return new THREE.CanvasTexture(c)
}

function useStationAssets() {
  const assets = useMemo(() => {
    const signAirlock = makeSignTexture('AIRLOCK', '气闸舱段 · 减压准备', '#ffb545')
    // 航线门目的地铭牌：中文大字 + 英文副标，与门色一致（地球青绿 / 月球亮橙 · Astroneer Token）
    const signEarth = makeSignTexture('地球', 'EARTH · 电梯下行', ASTRO.teal, 64)
    const signLuna = makeSignTexture('月球', 'LUNA · 穿梭登机', ASTRO.orange, 64)
    const caution = makeCautionTexture()
    const ueg = makeUegTexture()
    return { signAirlock, signEarth, signLuna, caution, ueg }
  }, [])
  useDisposeOnUnmount(assets.signAirlock, assets.signEarth, assets.signLuna, assets.caution, assets.ueg)
  return assets
}

// ---------------------------------------------------------------------------
// GLB 高精度站内模型
// ---------------------------------------------------------------------------

const STATION_GLB_URL = '/models/SM_StationInterior.glb'
const STATION_GLB_SCALE = 0.3
/** GLB 中心对齐到站 bounds 中心（x: -19.25 ~ 4.5 → center -7.38） */
const STATION_GLB_POS: [number, number, number] = [-7.38, 0, 0]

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
  ${cut && bandCut ? 'if (inBand && !linkGap) discard;\n  if (innerOpen || coreWindow) discard;' : ''}`,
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
// 气闸门：AirlockDoor 旋转双叶（E 开启·碰撞联动）+ 门框装饰
// ---------------------------------------------------------------------------

/** §269 到站厅门楣横幅：把气闸上方整片暖白墙收成一块 UEG 站牌，进门第一眼有信息焦点 */
function makeHallBannerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 256
  const ctx = c.getContext('2d')!
  const bg = ctx.createLinearGradient(0, 0, 0, 256)
  bg.addColorStop(0, '#102432')
  bg.addColorStop(1, '#050d14')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 1024, 256)
  ctx.strokeStyle = 'rgba(127,216,255,0.28)'
  ctx.lineWidth = 2
  ctx.strokeRect(8, 8, 1008, 240)
  // UEG 环形徽记
  ctx.strokeStyle = '#7fd8ff'
  ctx.lineWidth = 5
  ctx.beginPath(); ctx.arc(132, 124, 52, 0, Math.PI * 2); ctx.stroke()
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.arc(132, 124, 34, 0, Math.PI * 2); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(132, 64); ctx.lineTo(132, 184); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(72, 124); ctx.lineTo(192, 124); ctx.stroke()
  ctx.fillStyle = '#dff4ff'
  ctx.font = '600 30px "Microsoft YaHei", sans-serif'
  ctx.fillText('领航员号空间站', 228, 102)
  ctx.fillStyle = '#7fd8ff'
  ctx.font = '16px "Consolas", monospace'
  ctx.fillText('UEG · NAVIGATOR ARK · LUNAR TRANSFER STATION', 230, 132)
  ctx.fillStyle = '#8aa4b4'
  ctx.font = '13px "Consolas", monospace'
  ctx.fillText('AIRLOCK 01  ·  RING HABITAT  ·  DOCK A/B SECURED', 230, 160)
  ctx.fillStyle = '#d9622c'
  ctx.fillRect(228, 178, 620, 5)
  ctx.fillStyle = '#5d8fa6'
  ctx.font = '12px "Consolas", monospace'
  ctx.fillText('T+1D  ·  O2 20.9%  ·  PWR 96.4%  ·  SPIN 0.28 RPM', 228, 206)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function AirlockGate() {
  const { signAirlock, caution, ueg } = useStationAssets()
  const banner = useMemo(makeHallBannerTexture, [])
  useEffect(() => () => banner.dispose(), [banner])
  const handle = useRef<THREE.Group>(null)
  useFrame((_, delta) => {
    if (handle.current) handle.current.rotation.z += delta * 0.35
  })
  const topY = 0.92 * Math.cos(Math.PI / 8) * 2
  // GLB 外筒 0° 门洞的静缝只有 ±0.05 宽（Blender 双滑门板 y±1.28 内缘），
  // 玩家视觉必然穿缝。门洞腔体：两片暗金属墙贴着外筒墙带（x≈0.12）盖住白甲板
  // 与静缝，把开口视觉扩到连廊全宽（z±0.78），与 LINK 行走域（±0.72）对齐。
  const WALL_X = 0.12
  const JAMB_Z = (0.155 + 0.78) / 2
  const JAMB_W = 0.78 - 0.155
  // §223 气闸舱两侧粗管线：3 段异色圆管 → 1 个顶点色合并 mesh；管箍 → 1 个合并 mesh（共 2 draw call）
  const LINK_PIPES = [
    { z: 0.74, y: 1.86, c: ASTRO.orange },
    { z: -0.74, y: 1.86, c: ASTRO.teal },
    { z: 0.74, y: 2.02, c: ASTRO.honey },
  ]
  const linkPipeGeo = useMemo(
    () => mergedColoredRods(LINK_PIPES.map((p) => ({ from: [-0.55, p.y, p.z], to: [1.15, p.y, p.z], r: PIPE_R, color: p.c }))),
    [],
  )
  const linkClampGeo = useMemo(
    () =>
      mergedColoredRods(
        LINK_PIPES.map((p) => ({ from: [0.3, p.y, p.z], to: [0.38, p.y, p.z], r: PIPE_R + 0.025, color: '#ffffff' })),
      ),
    [],
  )
  useDisposeOnUnmount(linkPipeGeo, linkClampGeo)
  return (
    <group>
      {/* 门洞腔体侧墙：暖白圆角，收到门楣顶（1.70）让位玻璃顶盖；仍遮蔽 GLB 门缝与白甲板条 */}
      {[1, -1].map((side) => (
        <RBox key={side} size={[0.3, CANOPY_BASE_Y, JAMB_W]} radius={0.03} position={[WALL_X, CANOPY_BASE_Y / 2, side * JAMB_Z]}>
          <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
        </RBox>
      ))}
      {/* 门洞前缘立柱：亮橙圆角（Astroneer 门框语义） */}
      {[1, -1].map((side) => (
        <RBox key={'trim' + side} size={[0.1, CANOPY_BASE_Y, 0.1]} radius={0.04} position={[WALL_X + 0.18, CANOPY_BASE_Y / 2, side * 0.15]}>
          <meshStandardMaterial {...frosted(ASTRO.orange)} />
        </RBox>
      ))}
      {/* 门洞口警示条（腔体两侧地面） */}
      {[1, -1].map((side) => (
        <mesh key={'hz' + side} position={[WALL_X, 0.216, side * 0.86]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
          <planeGeometry args={[0.36, 0.1]} />
          <meshBasicMaterial color={ASTRO.orange} toneMapped={false} />
        </mesh>
      ))}
      <AirlockDoor
        id={STATION_AIRLOCK_ID}
        position={[STATION_AIRLOCK.x, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}
        width={1.5}
        height={0.92}
        color={ASTRO.orange}
      />
      {/* §245 到站厅隔墙开口的收口框（着色器在 x≈1.54 切开 ±0.86 / y<2.05）：
          不加框会读成「墙被打穿」，加了门套才像正式通道 */}
      {[1, -1].map((side) => (
        <RBox key={'halljamb' + side} size={[0.1, 2.05, 0.1]} radius={0.03} position={[1.54, 2.05 / 2, side * 0.9]}>
          <meshStandardMaterial {...frosted(ASTRO.softGrey)} />
        </RBox>
      ))}
      <RBox size={[0.1, 0.1, 1.9]} radius={0.03} position={[1.54, 2.05, 0]}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey)} />
      </RBox>
      {/* 门楣：封住门框上方（暖白圆角） */}
      <RBox size={[0.14, topY - 0.92, 1.7]} radius={0.03} position={[STATION_AIRLOCK.x, (0.92 + topY) / 2, 0]}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </RBox>
      {/* 门楣：封住门框上方（暖白圆角）；§223 玻璃顶盖由 StationAstroneerKit 统一挂载（同绝对坐标，勿重复） */}
      {/* AIRLOCK 铭牌 */}
      <mesh position={[STATION_AIRLOCK.x - 0.09, 0.98, 0]} rotation={[0, -Math.PI / 2, 0]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.66, 0.5]} />
        <meshBasicMaterial map={signAirlock} toneMapped={false} />
      </mesh>
      {/* §270 门楣站牌：原来挂在 y1.96 的空白墙上，默认平视时被顶部 HUD 盖住。
          现在下移成门楣 fascia（y1.25，落在 .92…1.70 的门楣带下部），并把牌面/背板
          抬到门楣盒前面（x0.715），进门第一眼就能读到站名，又不会和 HUD 标题打架。 */}
      <mesh position={[0.70, 1.25, 0]} raycast={RAYCAST_OFF}>
        <boxGeometry args={[0.03, 0.42, 1.58]} />
        <meshStandardMaterial color="#263540" metalness={0.5} roughness={0.42} />
      </mesh>
      <mesh position={[0.718, 1.25, 0]} rotation={[0, Math.PI / 2, 0]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[1.5, 0.375]} />
        <meshBasicMaterial map={banner} toneMapped={false} />
      </mesh>
      {/* 气闸手动阀轮：挂在门楣正面（铭牌上方），handle ref 每帧缓转（原先 ref 旋转却未挂载的死代码补实） */}
      <group position={[STATION_AIRLOCK.x - 0.1, 1.32, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <group ref={handle} name="station-airlock-valve">
          <mesh raycast={RAYCAST_OFF}>
            <torusGeometry args={[0.13, 0.022, 10, 28]} />
            <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.6, roughness: 0.35 })} />
          </mesh>
          {[0, 1, 2].map((k) => (
            <mesh key={k} rotation={[0, 0, (k * Math.PI) / 3]} raycast={RAYCAST_OFF}>
              <boxGeometry args={[0.26, 0.02, 0.02]} />
              <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.6, roughness: 0.35 })} />
            </mesh>
          ))}
          <mesh rotation={[Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
            <cylinderGeometry args={[0.035, 0.035, 0.05, 14]} />
            <meshStandardMaterial {...resin(ASTRO.orange, 0.6)} />
          </mesh>
        </group>
      </group>
      {/* §223 气闸舱两侧粗壮彩色管线（name 保留给 e2e-station-cine C1）：亮橙 / 青绿 / 蜜黄 */}
      <group name="station-link-pipes">
        <mesh geometry={linkPipeGeo} raycast={RAYCAST_OFF}>
          <meshStandardMaterial vertexColors roughness={0.5} metalness={0.25} envMapIntensity={0.5} />
        </mesh>
        <mesh geometry={linkClampGeo} raycast={RAYCAST_OFF}>
          <meshStandardMaterial vertexColors roughness={0.6} metalness={0.35} envMapIntensity={0.5} />
        </mesh>
      </group>
      {/* §149 CAUTION stencil 警示：挪到左立柱前脸，不再被门楣站牌压住 */}
      <mesh name="station-caution-sign" position={[0.815, 1.08, 1.06]} rotation={[0, Math.PI / 2, 0]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.5, 0.25]} />
        <meshBasicMaterial map={caution} transparent toneMapped={false} />
      </mesh>
      {/* §149 UEG 编号标识：右立柱前脸 */}
      <mesh name="station-ueg-mark" position={[0.815, 0.96, -1.06]} rotation={[0, Math.PI / 2, 0]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.22, 0.22]} />
        <meshBasicMaterial map={ueg} transparent toneMapped={false} />
      </mesh>
    </group>
  )
}

/** §149 电影感：门锁状态屏（绿 UNLOCKED / 红 LOCKED，随门态切换，参考帧左侧小屏） */
function DoorLockScreen() {
  const open = useGame((s) => !!s.doors[STATION_AIRLOCK_ID])
  const tex = useMemo(() => makeLockTexture(open), [open])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh
      name="station-lock-screen"
      position={[STATION_AIRLOCK.x - 0.1, 1.05, 0.55]}
      rotation={[0, -Math.PI / 2, 0]}
      raycast={RAYCAST_OFF}
    >
      <planeGeometry args={[0.3, 0.15]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  )
}

/** §149 电影感：门区蒸汽氛围（Additive Points 单 draw call，缓慢升腾，参考帧左侧蒸汽） */
function SteamVent() {
  const ref = useRef<THREE.Points>(null)
  const count = 60
  const { positions, seeds } = useMemo(() => {
    const rng = (i: number) => {
      const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
      return x - Math.floor(x)
    }
    const positions = new Float32Array(count * 3)
    const seeds = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = 0.9 + (rng(i) - 0.5) * 0.7
      positions[i * 3 + 1] = 0.2 + rng(i + 999) * 1.5
      positions[i * 3 + 2] = -0.6 + (rng(i + 500) - 0.5) * 0.6
      seeds[i] = rng(i + 2000)
    }
    return { positions, seeds }
  }, [])
  useFrame((state) => {
    if (!ref.current) return
    const t = state.clock.elapsedTime
    const arr = ref.current.geometry.attributes.position.array as Float32Array
    for (let i = 0; i < count; i++) {
      const ph = seeds[i]
      const rise = (t * 0.12 + ph) % 1
      arr[i * 3] = positions[i * 3] + Math.sin(t * 0.4 + ph * 6.28) * 0.1
      arr[i * 3 + 1] = 0.2 + rise * 1.5
      arr[i * 3 + 2] = positions[i * 3 + 2] + Math.cos(t * 0.3 + ph * 6.28) * 0.08
    }
    ref.current.geometry.attributes.position.needsUpdate = true
  })
  return (
    <points ref={ref} name="station-steam-vent" frustumCulled={false} raycast={RAYCAST_OFF}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#dff4ff" size={0.09} sizeAttenuation transparent opacity={0.18} blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>
  )
}

// ---------------------------------------------------------------------------
// 站内独立曝光
// ---------------------------------------------------------------------------

function StationExposure() {
  const gl = useThree((s) => s.gl)
  useLayoutEffect(() => {
    const prev = gl.toneMappingExposure
    // §223 Astroneer「明亮通透」：废弃 §149 暗舱口径（0.55 → 实测泊位舱 lum 43）。
    // 首轮 1.0 配环境光 0.75 实测到站厅 lum 211 整片糊白；回调到 0.82（实测 lum ≈ 160，白甲有明暗）。
    // §245 再收一档到 0.72：窗带改透明后外部星空进入画面，玩家瞳孔基准变了，
    // 0.82 时白甲/地板仍整片贴顶（lum 220+），材质细节（甲板缝、柜门、地面导视）读不出来。
    // §247 电影原色：材质整体转冷钢灰后 0.72 偏暗（舱壁读成深石板），
    // 抬到 0.88 —— 原片是「亮舱壁 + 暗结构 + 刺眼顶灯」的高对比，不是整体压暗。
    gl.toneMappingExposure = 1.15
    return () => { gl.toneMappingExposure = prev }
  }, [gl])
  return null
}

// ---------------------------------------------------------------------------
// 站内抵达释出闸门
// ---------------------------------------------------------------------------

function StationArrivalGate() {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    if (!useGame.getState().arrivalPending) return
    if (![camera.position.x, camera.position.y, camera.position.z].every(Number.isFinite)) {
      // §245 兜底机位从 4.3 收到 3.3：到站厅远端 x≈3.50 就是电梯隔墙，
      // 4.3 已经把镜头放在墙外/电梯井里，淡入首帧会穿墙。
      camera.position.set(3.3, WALK_EYE.station, 0)
      camera.lookAt(0, WALK_EYE.station, 0)
    }
    const timer = window.setTimeout(() => {
      useGame.getState().releaseArrival()
      const canvas = gl.domElement
      if (document.pointerLockElement === canvas) return
      const result = canvas.requestPointerLock() as unknown
      if (result && typeof (result as Promise<void>).catch === 'function') {
        ;(result as Promise<void>).catch(() => {})
      }
    }, 900)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}

// ---------------------------------------------------------------------------
// 乘梯到站接力运镜
// ---------------------------------------------------------------------------

function StationArrivalBlend() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const started = useRef(false)
  const from = useMemo(() => {
    // §245：起止机位都跟 WALK_EYE.station 对齐，否则落位会从 0.26 弹到 0.54（约 0.9 m 的镜头跳变）
    const eye = new THREE.Vector3(3.3, WALK_EYE.station, 0.05)
    const target = new THREE.Vector3(0.62, WALK_EYE.station, 0)
    const m = new THREE.Matrix4().lookAt(eye, target, new THREE.Vector3(0, 1, 0))
    return { position: eye, quaternion: new THREE.Quaternion().setFromRotationMatrix(m) }
  }, [])
  const to = useMemo(() => ({
    // 与 FirstPersonController.initialPlayerState('station') 同一落点，避免 600ms 结束再跳一下
    position: new THREE.Vector3(2.4, WALK_EYE.station, 0.35),
    quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.02, 1.5, 0, 'YXZ')),
  }), [])
  useLayoutEffect(() => {
    started.current = beginArrivalBlend()
    return () => { arrivalBlend.active = false }
  }, [])
  useFrame(() => {
    if (!started.current || !arrivalBlend.active) return
    const p = arrivalBlendProgress()
    camera.position.lerpVectors(from.position, to.position, p)
    camera.quaternion.slerpQuaternions(from.quaternion, to.quaternion, p)
    camera.fov = THREE.MathUtils.lerp(52, 65, p)
    camera.updateProjectionMatrix()
  })
  return null
}

// ---------------------------------------------------------------------------
// 到站运镜（!playerMode）
// ---------------------------------------------------------------------------

function ArrivalCamera() {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as { enabled?: boolean } | null
  const t0 = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (controls) controls.enabled = false
    return () => { if (controls) controls.enabled = true }
  }, [controls])
  useFrame((state) => {
    if (t0.current === null) t0.current = state.clock.elapsedTime
    const t = state.clock.elapsedTime - t0.current
    const p = THREE.MathUtils.clamp(t / 4.5, 0, 1)
    const ease = THREE.MathUtils.smoothstep(p, 0, 1)
    const camX = THREE.MathUtils.lerp(4.3, 1.7, ease)
    camera.position.set(camX, 0.24 + Math.sin(ease * Math.PI) * 0.04, THREE.MathUtils.lerp(0, 0.45, ease))
    camera.lookAt(THREE.MathUtils.lerp(1.5, 0.62, ease), 0.3, 0)
    if (p >= 1 && controls) controls.enabled = true
  })
  return null
}

/**
 * 程序化 envMap：站内专用小环境图（StationEnv.ts）烘成 PMREM，
 * 比 RoomEnvironment 的均匀灰盒子有方向感 —— 白甲弧面上会留一条顶灯高光、
 * 地板能映出中庭青环、暗金属有冷暖过渡色，而不是「一片哑光塑料」。
 * §187 性能：PMREM fromScene 是同步重帧（实测数百 ms），且产物与场景无关——
 * 模块级单例缓存，多次到站/换景不再重复生成；卸载时不 dispose 单例（下次直接复用）。
 */
let stationEnvCache: { texture: THREE.Texture; key: string } | null = null
function StationEnvMap() {
  const { gl, scene } = useThree()
  useEffect(() => {
    let texture: THREE.Texture
    const key = 'station-env-v2'
    if (stationEnvCache && stationEnvCache.key === key) {
      texture = stationEnvCache.texture
    } else {
      const pmrem = new THREE.PMREMGenerator(gl)
      const envScene = buildStationEnvScene()
      texture = pmrem.fromScene(envScene, 0.03).texture
      stationEnvCache = { texture, key }
      pmrem.dispose()
      envScene.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) {
          ;(m.geometry as THREE.BufferGeometry).dispose()
          ;(m.material as THREE.Material).dispose()
        }
      })
    }
    scene.environment = texture
    // §246：0.4 → 0.8 —— 配合白甲 roughness 0.46 / 地板 0.5，反射读得出来但不至于镜面
    scene.environmentIntensity = 0.8
    return () => {
      scene.environment = null
    }
  }, [gl, scene])
  return null
}

// ---------------------------------------------------------------------------
// UEG 工作人员（T7-05，图 24 舱内人员）
// ---------------------------------------------------------------------------

/**
 * 站内 UEG 工作人员 ×2：全息台旁 1 名 + 月球飞船舱门旁 1 名。
 * 站内微缩比例：眼高 0.26 ≈ 真实 1.65m → 1 单位 ≈ 6.35m，
 * 人高 1.7m ≈ 0.27 单位 → targetSize=0.27；地面 y=0 → yOverride={0}
 * （heightAt 是月面地形函数，站内必须覆盖）。
 * collision='none'：走廊/舱室本就狭窄，人形不额外挡路；准星可识别。
 */
function StationCrew() {
  return (
    <Suspense fallback={null}>
      {/* 工作人员 A：到站厅 · 气闸门前引导（面向气闸） */}
      <ModelWrapper
        url="/models/props/worker.glb"
        targetSize={0.27}
        position={[1.9, 0.9]}
        rotY={Math.atan2(0.62 - 1.9, 0 - 0.9)}
        assetId="crew-station-airlock"
        interactLabel="UEG 工作人员"
        collision="none"
        yOverride={0}
      />
      {/* 工作人员 B：环形回廊西段 · 登月舱门（西外墙）旁 */}
      <ModelWrapper
        url="/models/props/worker.glb"
        targetSize={0.27}
        position={[-13.75, 0.75]}
        rotY={Math.atan2(-14.72 - -13.75, 0 - 0.75)}
        assetId="crew-station-luna-door"
        interactLabel="UEG 工作人员"
        collision="none"
        yOverride={0}
      />
    </Suspense>
  )
}

/**
 * EMU 宇航服陈列龛（qq-elev-54 签名元素）。
 * 用透明底官方渲染图（astronaut.png，NASA-3D-Resources 公共领域）做背光展示面板：
 * 暗龛 + 自发光面板 + 下方 UEG 铭牌，视觉稳定且零 GLB 层级坑
 *（astronaut.glb 内含 ±37 巨幅底板网格，3D 直陈列存在归一化/锚定坑，见 §124）。
 * 碰撞：龛体圆形足迹注册（r 0.5，含玩家身体余量在 registry 判定侧叠加）。
 */
function StationEmuAlcove({ angleDeg, r }: { angleDeg: number; r: number }) {
  const texture = useMemo(() => {
    const tex = new THREE.TextureLoader().load('/models/nasa/astronaut.png')
    tex.colorSpace = THREE.SRGBColorSpace
    // 裁出服体（原图 16:9，服体位于 x 0.25…0.75）
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
    tex.repeat.set(0.5, 1)
    tex.offset.set(0.25, 0)
    return tex
  }, [])
  useDisposeOnUnmount(texture)
  const [x, z] = [
    STATION_RING.cx + r * Math.cos((angleDeg * Math.PI) / 180),
    STATION_RING.cz + r * Math.sin((angleDeg * Math.PI) / 180),
  ]
  // 面板朝向环心：plane 默认法线 +Z
  const rotY = Math.atan2(
    STATION_RING.cx - x,
    STATION_RING.cz - z,
  )
  useEffect(() => {
    const id = 'station-emu-' + angleDeg
    collisionRegistry.register({ id, x, z, r: 0.5 })
    return () => collisionRegistry.unregister(id)
  }, [angleDeg, x, z])
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      {/* 龛体：暖白圆角 + 青绿描边（贴外筒白甲内面） */}
      <RBox size={[0.66, 0.94, 0.1]} radius={0.04} position={[0, 0.52, 0.04]}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </RBox>
      <RBox size={[0.58, 0.84, 0.02]} radius={0.03} position={[0, 0.53, 0.095]}>
        <meshStandardMaterial {...frosted(ASTRO.navy, { metalness: 0.1, roughness: 0.7 })} />
      </RBox>
      {/* 背光服体面板（自发光，movie 陈列位） */}
      <mesh position={[0, 0.54, 0.1]} userData={{ interactLabel: 'UEG 舱外宇航服' }}>
        <planeGeometry args={[0.44, 0.78]} />
        <meshBasicMaterial map={texture} transparent toneMapped={false} />
      </mesh>
      {/* UEG 铭牌（亮橙） */}
      <mesh position={[0, 0.08, 0.1]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.3, 0.055]} />
        <meshBasicMaterial color={ASTRO.orange} toneMapped={false} />
      </mesh>
      {/* 陈列背光（蜜黄） */}
      <pointLight position={[0, 0.6, 0.5]} color="#ffe9c8" intensity={1.1} distance={1.8} decay={1.8} />
    </group>
  )
}

/**
 * §198 站内空间优化（用户「优化内部空间」）：
 *   1) 走廊交叉段差异化：连廊/气闸（0°）与月面门（180°）两个交叉段铺装识别环 +
 *      UNITY/ZARYA 模块铭牌——环形长廊不再"到处长一样"，交叉段成为可识别地标。
 *   2) 舷窗外 ISS：官方国际空间站模型在舷窗带外侧缓慢轨道漂移（与交会站体同源
 *      GLB 缓存共享，零额外下载），透过舷窗带周期性可见——窗外有了"这就是太空站"的实感。
 *   3) ISS 模块命名映射：交叉段铭牌采用 ISS 模块命名（UNITY 连接节点 / ZARYA 货运舱段）。
 * 暗舱口径：新增自发光均为小面积暖橙（#ffb066），签名门限（lum<120/cyn<3.0/gry<45）不受影响；
 * 落位避开立柱（30°k）与既有道具龛（EMU 90°/270°、dressing 150°/210°），识别环放 15°/165°。
 */
function StationJunctionIdentities() {
  const junctions = [
    { angle: 15, title: 'UNITY', subtitle: '连接节点 · NODE 1' },
    { angle: 165, title: 'ZARYA', subtitle: '货运对接舱段 · CARGO' },
  ]
  return (
    <group>
      {junctions.map((j) => {
        const px = STATION_RING.cx + 5.515 * Math.cos((j.angle * Math.PI) / 180)
        const pz = STATION_RING.cz + 5.515 * Math.sin((j.angle * Math.PI) / 180)
        // 铭牌偏出径向视线 6°（斜角导视牌）：舷窗径向视线留给舷窗外 ISS，不挡窗
        const signAngle = j.angle + 6
        const sx = STATION_RING.cx + 7.35 * Math.cos((signAngle * Math.PI) / 180)
        const sz = STATION_RING.cz + 7.35 * Math.sin((signAngle * Math.PI) / 180)
        const rotY = Math.atan2(STATION_RING.cx - sx, STATION_RING.cz - sz)
        return (
          <group key={j.title}>
            {/* 地面识别环：交叉段地标（y 0.035 高于 GLB 地贴花） */}
            <group position={[px, 0, pz]}>
              <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
                <torusGeometry args={[0.85, 0.02, 8, 48]} />
                <meshBasicMaterial color="#ffb066" transparent opacity={0.55} toneMapped={false} />
              </mesh>
            </group>
            {/* 模块铭牌（ISS 模块命名映射，挂外筒壁内面朝环心）+ 两条竖向暖光带 */}
            <group position={[sx, 0, sz]} rotation={[0, rotY, 0]}>
              <mesh position={[0, 0.62, 0.09]} raycast={RAYCAST_OFF}>
                <planeGeometry args={[0.42, 0.315]} />
                <meshBasicMaterial map={makeSignTexture(j.title, j.subtitle, '#ffb066')} toneMapped={false} />
              </mesh>
              <mesh position={[-0.34, 0.42, 0.06]} raycast={RAYCAST_OFF}>
                <boxGeometry args={[0.018, 0.5, 0.02]} />
                <meshBasicMaterial color="#ffb066" toneMapped={false} />
              </mesh>
              <mesh position={[0.34, 0.42, 0.06]} raycast={RAYCAST_OFF}>
                <boxGeometry args={[0.018, 0.5, 0.02]} />
                <meshBasicMaterial color="#ffb066" toneMapped={false} />
              </mesh>
            </group>
          </group>
        )
      })}
    </group>
  )
}

/**
 * §245 舷窗外邻站：官方模型实例（与交会站体共享 useGLTF 缓存，零额外下载）。
 * 旧版把 0.5×（显示半径 75.4 世界单位 ≈ 251 m）的站体放在离环心仅 18 单位处，
 * 在 15 单位见方的站内房间外形成「200 单位宽的巨壳」，直接穿过窗带与部分房间 ——
 * 玩家看到的白色无贴图大面就是它，同时也把窗外地球挤成一颗小球。
 * 现口径：按「同轨道姊妹站」处理 —— 显示半径 16.6 单位（≈55 m，ISS 量级），
 * 轨道半径 110 单位（≈370 m）、抬高 9 单位（舷窗带仰角 4° 左右才看得见；
 * 窗带下沿 y=0.40 在 2.9 单位处已经要 3° 仰角）。
 * 透过舷窗看到的是有贴图的完整站体轮廓与航行灯。
 * 不注册碰撞（域外即墙，玩家不可达）；不 castShadow（暗舱签名保护）。
 */
function StationWindowISS() {
  const { scene } = useGLTF('/models/SM_NavigatorStation.glb')
  const model = useMemo(() => {
    const wrap = new THREE.Group()
    wrap.scale.setScalar(0.11)
    wrap.add(skeletonClone(scene))
    return wrap
  }, [scene])
  const ref = useRef<THREE.Group>(null)
  useFrame((state) => {
    if (!ref.current) return
    const a = state.clock.elapsedTime * 0.008
    ref.current.position.set(
      STATION_RING.cx + Math.cos(a) * 110,
      9,
      STATION_RING.cz + Math.sin(a) * 110,
    )
    ref.current.rotation.y = -a + Math.PI / 2
    // §198 DEV 探针：舷窗取证脚本按此方位对机位
    if (import.meta.env.DEV) {
      ;(window as unknown as Record<string, unknown>).__issAz = {
        a: +a.toFixed(3),
        x: +ref.current.position.x.toFixed(2),
        z: +ref.current.position.z.toFixed(2),
      }
    }
  })
  return (
    <group ref={ref}>
      <primitive object={model} />
      {/* §200 方舟化加装（与交会站体同款）：模型空间（主环 XZ、塔 +Y）→ rotation.x=-90° 对齐轴向 */}
      {/* §245 scale 5 → 1.1：基准半径 15.08×1.1=16.6 = 站体显示半径（150.8×0.11） */}
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <ArkUpgrade scale={1.1} />
      </group>
    </group>
  )
}

/**
 * 电影化道具层（qq-elev-54 设备舱参考）：EMU 宇航服陈列 ×2 + 工业道具 ×4，
 * 全部经 ModelWrapper 默认 collision='circle' 自动注册碰撞 —— 玩家不穿模。
 * 落位避开 0° 门洞动线与立柱，贴设备龛（60°k+30°）摆放。
 */
function StationDressing() {
  const at = (angleDeg: number, r: number): [number, number] => [
    STATION_RING.cx + r * Math.cos((angleDeg * Math.PI) / 180),
    STATION_RING.cz + r * Math.sin((angleDeg * Math.PI) / 180),
  ]
  const faceCenter = (angleDeg: number) =>
    Math.atan2(-Math.cos((angleDeg * Math.PI) / 180), -Math.sin((angleDeg * Math.PI) / 180))
  return (
    <Suspense fallback={null}>
      {/* EMU 宇航服 ×2：90° / 270° 设备龛前（电影 qq-elev-54 陈列位） */}
      {[90, 270].map((a) => (
        <StationEmuAlcove key={'emu' + a} angleDeg={a} r={7.05} />
      ))}
      {/* 工业道具：油桶 ×2 / 集装箱 / 电控箱，贴其余设备龛 */}
      <ModelWrapper url="/models/props/barrel_03.glb" targetSize={0.14} position={at(150, 6.85)} rotY={faceCenter(150)} assetId="station-prop-barrel-a" yOverride={0} />
      <ModelWrapper url="/models/props/barrel_03.glb" targetSize={0.14} position={at(158, 6.55)} rotY={faceCenter(158)} assetId="station-prop-barrel-b" yOverride={0} />
      <ModelWrapper url="/models/props/container_blue.glb" targetSize={0.24} position={at(210, 6.7)} rotY={faceCenter(210)} assetId="station-prop-container" yOverride={0} />
      <ModelWrapper url="/models/props/power_box_01.glb" targetSize={0.2} position={at(330, 6.8)} rotY={faceCenter(330)} assetId="station-prop-powerbox" yOverride={0} />
    </Suspense>
  )
}

/**
 * 航线门目的地铭牌：门楣上方告知「地球·电梯下行 / 月球·穿梭登机」。
 * 门组 rotation Y=π/2，本地 +Z（门正面）朝世界 +X；铭牌同向旋转，
 * 本地 +Z 偏置移到门正面（朝向到站厅/环廊来向），与 AIRLOCK 铭牌范式一致。
 */
function RouteDoorSign({
  name,
  position,
  texture,
  rotation = [0, Math.PI / 2, 0],
  size = [0.42, 0.315],
  y = 0.62,
}: {
  name: string
  position: [number, number, number]
  texture: THREE.CanvasTexture
  rotation?: [number, number, number]
  size?: [number, number]
  y?: number
}) {
  return (
    <group position={position} rotation={rotation}>
      <mesh name={name} position={[0, y, 0.09]} raycast={RAYCAST_OFF}>
        <planeGeometry args={size} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  )
}

/**
 * §150 / §245 到站厅生活气息：座椅 / 储物柜 / 灭火器 / 顶灯 / 地面导视。
 * 贴 ±Z 墙摆放（HALL |z|≤1.56），座面高度按 1 世界单位 = 3.33 m 的人体尺度重算
 * （旧座椅座面 0.082 ≈ 0.27 m，膝高；改为 0.135 ≈ 0.45 m）。
 * 家具的矩形碰撞在 `stationLayout.STATION_HALL_FURNITURE`，与这里的尺寸一一对应。
 */
function HallDressing() {
  // 站内地板面在 y=0.15（StationAstroneerKit.FLOOR_TOP），家具必须从地板面起算 ——
  // 旧座椅座面 0.082 直接埋进地板，等于「隐形」。
  const FLOOR = 0.15
  const SEAT_Y = FLOOR + 0.135
  const bench = (x: number, z: number, width: number, dir: 1 | -1) => (
    <group name={`station-hall-bench`} position={[x, 0, z]}>
      {/* 底座（落地实体）+ 座面 + 靠背板：不做细腿 —— 细腿在 0.54 眼高、强曝光下会读成「悬空」 */}
      <RBox size={[width - 0.04, SEAT_Y - FLOOR - 0.02, 0.13]} radius={0.012} position={[0, FLOOR + (SEAT_Y - FLOOR - 0.02) / 2, 0.01]}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.35, roughness: 0.55 })} />
      </RBox>
      <RBox size={[width, 0.04, 0.17]} radius={0.014} position={[0, SEAT_Y, 0]}>
        <meshStandardMaterial {...frosted(ASTRO.honey, { roughness: 0.55 })} />
      </RBox>
      <RBox size={[width, 0.22, 0.03]} radius={0.012} position={[0, SEAT_Y + 0.12, dir * 0.085]}>
        <meshStandardMaterial {...frosted(ASTRO.teal)} />
      </RBox>
    </group>
  )
  return (
    <group>
      {/* +Z 侧候乘座椅：面向厅内（-Z），落在装具层为座椅预留的 2.5~2.78 空档 */}
      {bench(2.63, 1.09, 0.3, 1)}
      {/* -Z 侧储物柜：双门 + 亮橙把手（暖白柜体），落在厅远端电梯墙角（装具层预留的 3.2~3.8 空档） */}
      <group name="station-hall-locker" position={[3.3, FLOOR, -1.72]}>
        <RBox size={[0.6, 0.62, 0.11]} radius={0.02} position={[0, 0.31, 0]}>
          <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
        </RBox>
        {/* 两片柜门（比柜体略浅）+ 中缝 + 门把手：否则整块白板读成「冰箱」 */}
        {[-0.148, 0.148].map((dx) => (
          <RBox key={dx} size={[0.27, 0.54, 0.012]} radius={0.008} position={[dx, 0.31, 0.058]}>
            <meshStandardMaterial {...frosted('#fbf7ef', { roughness: 0.5 })} />
          </RBox>
        ))}
        {[-0.03, 0.03].map((dx) => (
          <RBox key={dx} size={[0.012, 0.06, 0.014]} radius={0.005} position={[dx, 0.36, 0.068]}>
            <meshStandardMaterial {...frosted(ASTRO.orange, { metalness: 0.2, roughness: 0.5 })} />
          </RBox>
        ))}
        <mesh position={[0, 0.58, 0.061]} raycast={RAYCAST_OFF}>
          <planeGeometry args={[0.3, 0.024]} />
          <meshStandardMaterial {...resin(ASTRO.honey, 0.8)} />
        </mesh>
      </group>
      {/* 顶灯 ×2：到站厅太暗，补两块发光天花（pointLight 已有，缺可见灯面） */}
      {[2.05, 3.05].map((x) => (
        <mesh key={x} name={`station-hall-lamp-${x}`} position={[x, 2.46, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
          <planeGeometry args={[0.62, 0.34]} />
          <meshBasicMaterial color="#fff4e2" toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {/* 地面导视：电梯 → 气闸的青色引导线（偏 -Z 走，不压在出生轴线上）；贴在 y=0.152 地板面上 */}
      <mesh name="station-hall-guide" position={[2.05, FLOOR + 0.002, -0.62]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[2.5, 0.035]} />
        <meshBasicMaterial color={ASTRO.teal} transparent opacity={0.5} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* 灭火器：连廊侧壁（亮橙瓶+柔灰管） */}
      <group name="station-link-extinguisher" position={[0.3, 0, -0.85]}>
        <mesh position={[0, 0.2, 0]} raycast={RAYCAST_OFF}>
          <cylinderGeometry args={[0.024, 0.024, 0.13, 12]} />
          <meshStandardMaterial {...frosted(ASTRO.orange, { metalness: 0.2, roughness: 0.5 })} />
        </mesh>
        <mesh position={[0, 0.275, 0]} raycast={RAYCAST_OFF}>
          <boxGeometry args={[0.02, 0.024, 0.02]} />
          <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.5, roughness: 0.4 })} />
        </mesh>
        <mesh position={[0.02, 0.24, 0]} rotation={[0, 0, -0.5]} raycast={RAYCAST_OFF}>
          <cylinderGeometry args={[0.005, 0.005, 0.07, 6]} />
          <meshStandardMaterial color={ASTRO.navy} roughness={0.6} />
        </mesh>
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
// 根组件
// ---------------------------------------------------------------------------

/**
 * §245 舷窗玻璃带：与 StationModel 着色器裁出的开口严格对齐
 * （外筒 r=7.42、y 0.40…1.52）。只补一层极淡的玻璃反射与上下窗框，
 * 不做自发光 —— 旧版把窗带做成发光实心板，窗外景全被挡死。
 */
function StationWindowBand() {
  const H = 1.12
  const Y = 0.96
  return (
    <group position={[STATION_RING.cx, 0, STATION_RING.cz]}>
      <mesh position={[0, Y, 0]} raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[7.42, 7.42, H, 96, 1, true]} />
        <meshPhysicalMaterial
          color="#cfe9ff"
          roughness={0.05}
          metalness={0}
          transparent
          opacity={0.07}
          emissive="#cfe9ff"
          emissiveIntensity={0.04}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      {[0.4, 1.52].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
          <torusGeometry args={[7.43, 0.02, 6, 120]} />
          <meshStandardMaterial color="#8e99a6" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      {Array.from({ length: 24 }, (_, i) => {
        const a = (Math.PI * 2 * i) / 24
        return (
          <mesh key={i} position={[Math.cos(a) * 7.43, Y, Math.sin(a) * 7.43]} rotation={[0, -a, 0]} raycast={RAYCAST_OFF}>
            <boxGeometry args={[0.05, H, 0.07]} />
            <meshStandardMaterial color="#8e99a6" metalness={0.5} roughness={0.45} />
          </mesh>
        )
      })}
    </group>
  )
}

/**
 * §245 中庭护栏：内筒白甲在 y 0.42 以上被着色器切开（见 StationModel.innerOpen），
 * 这里补 0.42…0.70 的一段玻璃 + 顶部扶手 + 竖向分格，让切口读成「设计好的栏杆」，
 * 与 GLB 自带的内筒玻璃带（0.68 起）对接。行走域 r≥4.05，够不到，无需碰撞。
 */
function AtriumRailing() {
  // 白甲内衬是一层 3.53…3.60 的薄壳：环廊一侧看到的是 3.60 面。
  // 玻璃/立柱压在 3.585（比墙面退 5 cm，像嵌在窗口里），
  // 扶手与踢脚压在 3.605（略凸出墙面，读成能扶的实心件）。
  const R = 3.585
  const RO = 3.605
  const Y0 = 0.42
  const Y1 = 0.70
  const H = Y1 - Y0
  const YM = (Y0 + Y1) / 2
  const railMat = { color: '#c3ccd6', metalness: 0.28, roughness: 0.55, emissive: '#5d6875', emissiveIntensity: 0.35 }
  return (
    <group name="station-atrium-railing" position={[STATION_RING.cx, 0, STATION_RING.cz]}>
      <mesh name="station-atrium-glass" position={[0, YM, 0]} raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[R, R, H, 96, 1, true]} />
        <meshPhysicalMaterial
          color="#d7ecff"
          roughness={0.06}
          metalness={0}
          transparent
          opacity={0.08}
          emissive="#d7ecff"
          emissiveIntensity={0.03}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh name="station-atrium-rail-cap" position={[0, Y0 + 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
        <torusGeometry args={[RO, 0.021, 6, 120]} />
        <meshStandardMaterial {...railMat} />
      </mesh>
      <mesh name="station-atrium-rail-top" position={[0, Y1, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
        <torusGeometry args={[R + 0.006, 0.013, 6, 120]} />
        <meshStandardMaterial {...railMat} />
      </mesh>
      {Array.from({ length: 24 }, (_, i) => {
        const a = (Math.PI * 2 * i) / 24
        return (
          <mesh key={i} name={`station-atrium-post-${i}`} position={[Math.cos(a) * R, YM, Math.sin(a) * R]} rotation={[0, -a, 0]} raycast={RAYCAST_OFF}>
            <boxGeometry args={[0.02, H, 0.05]} />
            <meshStandardMaterial {...railMat} />
          </mesh>
        )
      })}
      {/* 护栏外侧（环廊面）分格肋 + 腰线：否则 0.27 高的白壳是一整条空白鼓面 */}
      {Array.from({ length: 24 }, (_, i) => {
        const a = (Math.PI * 2 * i) / 24 + Math.PI / 24
        return (
          <mesh key={`rib-${i}`} name={`station-atrium-rib-${i}`} position={[Math.cos(a) * RO, 0.285, Math.sin(a) * RO]} rotation={[0, -a, 0]} raycast={RAYCAST_OFF}>
            <boxGeometry args={[0.028, 0.23, 0.012]} />
            <meshStandardMaterial {...railMat} />
          </mesh>
        )
      })}
      <mesh name="station-atrium-belt" position={[0, 0.285, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
        <torusGeometry args={[RO, 0.009, 5, 120]} />
        <meshStandardMaterial {...railMat} />
      </mesh>
    </group>
  )
}

/**
 * §269 中庭内筒立面：把「一整圈白墙」升级为可读的舱段立面。
 * 24 道竖向结构肋 + 三道水平缝 + 六块环形舱段信息屏，全部贴在 r≈3.6 的内筒外侧，
 * 不参与碰撞、不改变行走域；屏幕用自发光贴图，站在环廊正对时不再是一面空白。
 */
function makeAtriumPanelTexture(index: number): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 320
  c.height = 480
  const ctx = c.getContext('2d')!
  const bg = ctx.createLinearGradient(0, 0, 0, 480)
  bg.addColorStop(0, '#0a1824')
  bg.addColorStop(1, '#040b12')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 320, 480)
  // 细网格
  ctx.strokeStyle = 'rgba(84,190,220,0.12)'
  ctx.lineWidth = 1
  for (let x = 0; x <= 320; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 480); ctx.stroke() }
  for (let y = 0; y <= 480; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(320, y); ctx.stroke() }
  // 地球弧：每块屏都带一点「窗外地球」，六块连起来像环幕
  const ex = 160 + Math.sin(index * 1.7) * 74
  const ey = 372
  const er = 112
  const atm = ctx.createRadialGradient(ex, ey, er * 0.78, ex, ey, er * 1.28)
  atm.addColorStop(0, 'rgba(82,190,255,0)')
  atm.addColorStop(0.62, 'rgba(82,190,255,0.34)')
  atm.addColorStop(1, 'rgba(82,190,255,0)')
  ctx.fillStyle = atm
  ctx.beginPath(); ctx.arc(ex, ey, er * 1.28, 0, Math.PI * 2); ctx.fill()
  const globe = ctx.createRadialGradient(ex - 38, ey - 44, 12, ex, ey, er)
  globe.addColorStop(0, '#2d7fba')
  globe.addColorStop(0.55, '#14496f')
  globe.addColorStop(1, '#061a2c')
  ctx.fillStyle = globe
  ctx.beginPath(); ctx.arc(ex, ey, er, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = 'rgba(146,228,255,0.6)'
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.arc(ex, ey, er, 0, Math.PI * 2); ctx.stroke()
  // 顶部标题条
  ctx.fillStyle = 'rgba(127,216,255,0.9)'
  ctx.fillRect(24, 28, 4, 42)
  ctx.fillStyle = '#cfefff'
  ctx.font = '600 22px "Microsoft YaHei", sans-serif'
  ctx.fillText('领航员方舟', 42, 46)
  ctx.fillStyle = '#6fd0e8'
  ctx.font = '11px "Consolas", monospace'
  ctx.fillText(`RING HABITAT 0${(index % 3) + 1} · SECTOR ${String.fromCharCode(65 + index)}`, 42, 66)
  // 中部数据
  const rows = [
    ['O2', '20.9 %'],
    ['PWR', '96.4 %'],
    ['CREW', '12 / 18'],
    ['SPIN', '0.28 RPM'],
  ]
  rows.forEach(([k, v], i) => {
    const y = 108 + i * 36
    ctx.fillStyle = '#5d8fa6'
    ctx.font = '11px "Consolas", monospace'
    ctx.fillText(k, 28, y)
    ctx.fillStyle = i === 0 ? '#9fe8ff' : '#d7e9f2'
    ctx.font = '600 20px "Consolas", monospace'
    ctx.fillText(v, 92, y + 2)
  })
  // 右侧状态柱
  ctx.fillStyle = 'rgba(217,98,44,0.85)'
  ctx.fillRect(276, 96, 3, 130)
  ctx.fillStyle = 'rgba(127,216,255,0.55)'
  for (let i = 0; i < 8; i++) {
    const h = 8 + ((index * 7 + i * 13) % 20)
    ctx.fillRect(288, 214 - i * 15 - h, 10, h)
  }
  // 底部滚动条
  ctx.fillStyle = 'rgba(127,216,255,0.1)'
  ctx.fillRect(24, 434, 272, 18)
  ctx.fillStyle = '#6fd0e8'
  ctx.font = '10px "Consolas", monospace'
  ctx.fillText('DOCK A SECURED · GRAV 0.38G · T+1D · UEG NAVIGATOR ARK', 30, 447)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** §274 核心数据脊：0°/22.5° 两块端屏之间原本露出一条暗缝，
 *  把这条缝做成有框的核心舱，中间插一根竖向数据脊，暗柱不再像被劈开的墙。 */
function makeAtriumSpineTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 160
  c.height = 640
  const ctx = c.getContext('2d')!
  const bg = ctx.createLinearGradient(0, 0, 0, 640)
  bg.addColorStop(0, '#07151f')
  bg.addColorStop(0.5, '#0a1c28')
  bg.addColorStop(1, '#050d14')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 160, 640)

  // 上下橙色端帽
  ctx.fillStyle = 'rgba(217,98,44,0.9)'
  ctx.fillRect(10, 8, 140, 5)
  ctx.fillRect(10, 627, 140, 5)
  // 竖向母线
  ctx.fillStyle = 'rgba(127,216,255,0.5)'
  ctx.fillRect(14, 20, 2, 600)
  ctx.fillRect(144, 20, 2, 600)
  ctx.fillStyle = 'rgba(127,216,255,0.16)'
  for (let y = 24; y < 616; y += 8) ctx.fillRect(18, y, 124, 1)
  // 侧边刻度
  ctx.fillStyle = 'rgba(127,216,255,0.55)'
  for (let i = 0; i < 22; i += 1) {
    const y = 34 + i * 26
    ctx.fillRect(18, y, i % 5 === 0 ? 14 : 8, 2)
    ctx.fillRect(142 - (i % 5 === 0 ? 14 : 8), y, i % 5 === 0 ? 14 : 8, 2)
  }
  // 竖向标题
  ctx.save()
  ctx.translate(80, 320)
  ctx.rotate(-Math.PI / 2)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#dff7ff'
  ctx.font = '700 22px "Consolas", monospace'
  ctx.fillText('CORE SPINE', 0, -14)
  ctx.fillStyle = 'rgba(127,216,255,0.9)'
  ctx.font = '600 12px "Consolas", monospace'
  ctx.fillText('DATA BUS A/B  ·  UEG NAVIGATOR ARK', 0, 12)
  ctx.fillStyle = 'rgba(217,98,44,0.85)'
  ctx.font = '600 11px "Consolas", monospace'
  ctx.fillText('MAGLEV SYNC  ·  0.28 RPM', 0, 32)
  ctx.restore()

  // 中央能量槽与状态块
  ctx.fillStyle = 'rgba(127,216,255,0.8)'
  ctx.fillRect(76, 48, 8, 210)
  ctx.fillStyle = 'rgba(127,216,255,0.25)'
  ctx.fillRect(73, 48, 14, 210)
  ctx.fillStyle = 'rgba(217,98,44,0.8)'
  ctx.fillRect(76, 300, 8, 84)
  ctx.fillStyle = 'rgba(127,216,255,0.9)'
  for (let i = 0; i < 6; i += 1) ctx.fillRect(28, 430 + i * 22, 14 + (i % 3) * 8, 4)
  for (let i = 0; i < 6; i += 1) ctx.fillRect(118 - (i % 3) * 8, 430 + i * 22, 14 + (i % 3) * 8, 4)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function AtriumCoreDressing() {
  const panelTex = useMemo(() => Array.from({ length: 8 }, (_, i) => makeAtriumPanelTexture(i)), [])
  const spineTex = useMemo(makeAtriumSpineTexture, [])
  useEffect(() => () => {
    panelTex.forEach((t) => t.dispose())
    spineTex.dispose()
  }, [panelTex, spineTex])
  const metal = { color: '#aab6c2', metalness: 0.45, roughness: 0.42 }
  const dark = { color: '#2c3844', metalness: 0.55, roughness: 0.36 }
  const R = 3.605
  const spineA = (11.25 * Math.PI) / 180
  return (
    <group name="station-atrium-core-dressing" position={[STATION_RING.cx, 0, STATION_RING.cz]}>
      {/* 内筒壁板：24 块浅灰/深灰交替的嵌入式舱板，先把整面白墙拆成有节奏的立面 */}
      {Array.from({ length: 24 }, (_, i) => {
        const a = ((i + 0.5) * Math.PI * 2) / 24
        // 7.5° 舱板压在核心舱左缘：只保留到 y1.40，上半段让给竖向清玻窗
        const coreSide = i === 0
        return (
          <mesh key={`panel-${i}`} position={[Math.cos(a) * 3.602, coreSide ? 1.125 : 1.46, Math.sin(a) * 3.602]} rotation={[0, Math.PI / 2 - a, 0]} raycast={RAYCAST_OFF}>
            <boxGeometry args={[0.58, coreSide ? 0.55 : 1.22, 0.016]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#9aa8b4' : '#b2bdc7'} metalness={0.38} roughness={0.54} />
          </mesh>
        )
      })}
      {/* 竖向结构肋：每 15° 一道，读成拼装舱段 */}
      {Array.from({ length: 24 }, (_, i) => {
        const a = (Math.PI * 2 * i) / 24
        // 15° 竖肋落在核心窗内：同样只保留到 y1.40，避免切断暖环
        const coreRib = i === 1
        return (
          <mesh key={`rib-${i}`} position={[Math.cos(a) * R, coreRib ? 1.125 : 1.48, Math.sin(a) * R]} rotation={[0, Math.PI / 2 - a, 0]} raycast={RAYCAST_OFF}>
            <boxGeometry args={[0.042, coreRib ? 0.55 : 1.52, 0.034]} />
            <meshStandardMaterial {...metal} />
          </mesh>
        )
      })}
      {/* 三道水平缝，压住白墙的空白 */}
      {[0.98, 1.56, 2.12].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
          <torusGeometry args={[R, 0.012, 5, 96]} />
          <meshStandardMaterial {...metal} metalness={0.5} roughness={0.5} />
        </mesh>
      ))}
      {/* 八块舱段屏：6 块错位排布 + 0°/180° 两块正对轴线的端屏。
          环廊正向看中庭时，中央不再是一整面空墙，端屏直接成为视觉焦点 */}
      {panelTex.map((tex, i) => {
        const a = ([0, 180, 22.5, 82.5, 142.5, 202.5, 262.5, 322.5][i] * Math.PI) / 180
        const rr = 3.614
        const y = 1.46
        return (
          <group key={i} name={`station-atrium-screen-${i}`} position={[Math.cos(a) * rr, y, Math.sin(a) * rr]} rotation={[0, Math.PI / 2 - a, 0]} raycast={RAYCAST_OFF}>
            <mesh position={[0, 0, -0.018]} raycast={RAYCAST_OFF}>
              <boxGeometry args={[0.68, 1.0, 0.035]} />
              <meshStandardMaterial {...dark} />
            </mesh>
            <mesh position={[0, 0, 0.006]} raycast={RAYCAST_OFF}>
              <planeGeometry args={[0.6, 0.92]} />
              <meshBasicMaterial map={tex} toneMapped={false} />
            </mesh>
            {/* 屏幕下沿的橙色状态条 */}
            <mesh position={[0, -0.47, 0.02]} raycast={RAYCAST_OFF}>
              <boxGeometry args={[0.6, 0.018, 0.012]} />
              <meshBasicMaterial color="#d9622c" toneMapped={false} />
            </mesh>
          </group>
        )
      })}
      {/* §274 核心舱框 + 数据脊：填住 0°/22.5° 两块端屏之间那条被暗柱撑开的缝 */}
      <group position={[Math.cos(spineA) * 3.618, 1.40, Math.sin(spineA) * 3.618]} rotation={[0, Math.PI / 2 - spineA, 0]}>
        {[1, -1].map((side) => (
          <mesh key={`cap-${side}`} position={[0, side * 0.62, 0]} raycast={RAYCAST_OFF}>
            <boxGeometry args={[0.86, 0.055, 0.07]} />
            <meshStandardMaterial {...metal} />
          </mesh>
        ))}
        {[1, -1].map((side) => (
          <mesh key={`rail-${side}`} position={[side * 0.41, 0, 0]} raycast={RAYCAST_OFF}>
            <boxGeometry args={[0.04, 1.2, 0.07]} />
            <meshStandardMaterial {...dark} />
          </mesh>
        ))}
        {/* 清玻背板：低镀膜透明玻璃，中央留出透光区看核心环 */}
        <mesh position={[0, 0, -0.002]} name="station-atrium-core-glass" raycast={RAYCAST_OFF}>
          <planeGeometry args={[0.8, 1.16]} />
          <meshBasicMaterial color="#08141d" transparent opacity={0.14} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
        {[
          { x: -0.24, w: 0.016, o: 0.09, rot: 0.34 },
          { x: -0.02, w: 0.026, o: 0.06, rot: 0.4 },
          { x: 0.2, w: 0.012, o: 0.08, rot: 0.3 },
        ].map((g, i) => (
          <mesh key={`glass-streak-${i}`} position={[g.x, 0, 0.001]} rotation={[0, 0, g.rot]} raycast={RAYCAST_OFF}>
            <planeGeometry args={[g.w, 1.12]} />
            <meshBasicMaterial color="#bfeaff" transparent opacity={g.o} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        ))}
        {/* 左侧数据柱：保留 CORE SPINE 读数，但不挡中央观察窗 */}
        <mesh position={[-0.28, 0, 0.038]} raycast={RAYCAST_OFF}>
          <planeGeometry args={[0.22, 1.16]} />
          <meshBasicMaterial map={spineTex} toneMapped={false} />
        </mesh>
        {/* 右侧细中挺 + 上下横挺：窗框结构，给玻璃一个立面节奏 */}
        <mesh position={[0.3, 0, 0.03]} raycast={RAYCAST_OFF}>
          <boxGeometry args={[0.026, 1.16, 0.035]} />
          <meshStandardMaterial {...dark} />
        </mesh>
        {[1, -1].map((side) => (
          <mesh key={`mullion-${side}`} position={[0, side * 0.3, 0.03]} raycast={RAYCAST_OFF}>
            <boxGeometry args={[0.82, 0.016, 0.035]} />
            <meshStandardMaterial {...metal} metalness={0.55} roughness={0.38} />
          </mesh>
        ))}
        <mesh position={[-0.17, 0, 0.045]} raycast={RAYCAST_OFF}>
          <planeGeometry args={[0.007, 1.1]} />
          <meshBasicMaterial color="#9fe9ff" transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position={[0.313, 0, 0.045]} raycast={RAYCAST_OFF}>
          <planeGeometry args={[0.006, 1.1]} />
          <meshBasicMaterial color="#d9622c" transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
      </group>
      {/* 内筒顶部一圈冷光冠，把视线往上收 */}
      <mesh position={[0, 2.2, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
        <torusGeometry args={[3.606, 0.013, 5, 120]} />
        <meshBasicMaterial color="#7fd8ff" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

export default function StationInterior() {
  const playerMode = useGame((s) => s.playerMode)
  const travel = useGame((s) => s.travel)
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
          §245：0° 位立柱已为气闸出口让位（着色器裁掉柱身），灯具/点光同步跳过，避免半空一盏灯。 */}
      {STATION_COLUMNS.map((c, i) => {
        if (i === 0) return null
        // 灯具朝向环心（plane 法线 +Z），贴在立柱内侧，与点光同位形成「灯带发光」观感
        const rotY = Math.atan2(STATION_RING.cx - c.x, STATION_RING.cz - c.z)
        return (
          <group key={i}>
            <pointLight
              position={[c.x, 1.9, c.z]}
              intensity={i % 2 === 0 ? 1.15 : 0.95}
              distance={11}
              decay={1.7}
              color="#e6f0ff"
            />
            <mesh
              name={`station-column-fixture-${i}`}
              position={[c.x, 1.9, c.z]}
              rotation={[0, rotY, 0]}
              raycast={RAYCAST_OFF}
            >
              <capsuleGeometry args={[0.05, 0.3, 4, 10]} />
              <meshStandardMaterial {...resin('#dcecff', 1.5)} />
            </mesh>
          </group>
        )
      })}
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
      <StationEnvMap />
      {/* GLB 高精度站内模型 */}
      <StationModel />
      {/* §245 舷窗玻璃带 + 上下窗框（与着色器切出的开口对齐 y 0.40…1.52 / r 7.42） */}
      <StationWindowBand />
      {/* §245 中庭护栏：内筒白甲 0.42 以上切开后的玻璃接续（0.42…0.70 + 扶手） */}
      <AtriumRailing />
      <AtriumCoreDressing />
      {/* H1 动态叠加层：全息台 / 舷窗轨道视差 / 地面引导灯 / 尽头弯头 */}
      <StationInteriorFX />
      {/* §187 就绪探针：首帧渲染后置位 __stationSceneReady，供换景白幕门控 */}
      <StationReadyProbe />
      {/* 气闸门（碰撞联动 + E 交互） */}
      <AirlockGate />
      {/* §270 气闸门套：门柱/站牌收边/警戒带/光池 */}
      <AirlockBulkhead />
      {/* §149 电影感：门锁状态屏 + 门区蒸汽 */}
      <DoorLockScreen />
      <SteamVent />
      <StationExposure />
      <StationArrivalGate />
      <StationArrivalBlend />
      {/* §245 地球电梯：门叶朝厅内（原来 +π/2 是朝墙里，玩家只看到一块黑板），
          尺寸从 0.5×0.43（1.4 m 高的小舱门）放大到 1.1×0.9（≈3 m 客梯门），
          门洞由 StationModel 着色器在 x≈3.50 切开，门后是电梯井。 */}
      <InteractionDoor id="station-earth" position={[3.44, 0, 0]} rotation={[0, -Math.PI / 2, 0]} width={1.1} height={0.9} color={ASTRO.teal} leafColor={ASTRO.warmWhite} />
      {[1, -1].map((side) => (
        <RBox key={'liftjamb' + side} size={[0.12, 1.02, 0.1]} radius={0.03} position={[3.46, 0.51, side * 0.66]}>
          <meshStandardMaterial {...frosted(ASTRO.softGrey)} />
        </RBox>
      ))}
      <RBox size={[0.12, 0.1, 1.42]} radius={0.03} position={[3.46, 1.02, 0]}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey)} />
      </RBox>
      <RouteDoorSign name="station-door-sign-earth" position={STATION_EARTH_DOOR} rotation={[0, -Math.PI / 2, 0]} texture={signEarth} size={[0.5, 0.34]} y={1.32} />
      <InteractionDoor id="station-luna" position={STATION_LUNA_DOOR} rotation={[0, Math.PI / 2, 0]} width={1.1} height={0.9} color={ASTRO.orange} leafColor={ASTRO.warmWhite} />
      <RouteDoorSign name="station-door-sign-luna" position={STATION_LUNA_DOOR} texture={signLuna} />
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
      <FirstPersonController area="station" />
      <RocketSequence style="shuttle" />
      {/* 站→地球：电梯上行段（4.2s 后自动切 planet=earth + view=game） */}
      {travel === 'station-earth' && <StationToEarthLaunch />}
      {/* 站→月球：穿梭飞行段（4.5s 后自动切 planet=luna + view=game） */}
      {travel === 'station-luna' && <StationToLuna />}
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
