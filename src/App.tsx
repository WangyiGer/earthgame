import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { MotionConfig } from 'framer-motion'
import { useGame } from './store/useStore'
import { stepSimClock } from './game/simClock'
import BootOverlay from './ui/BootOverlay'
import { isSlowBoot } from './three/boot/flags'
import { markBootClick, resetBootTrace } from './three/boot/bootTrace'
import TopBar from './ui/TopBar'
import BuildMenu from './ui/BuildMenu'
import CornerPanels from './ui/CornerPanels'
import FacilityPanel from './ui/FacilityPanel'
import BottomBar from './ui/BottomBar'
import StartScreen from './ui/StartScreen'
import CenterHud from './ui/CenterHud'
import CinematicOverlay from './ui/CinematicOverlay'
import SceneCanvas from './three/SceneCanvas'
import LunaMinimap from './ui/LunaMinimap'
import WalkTutorial from './ui/WalkTutorial'
import EventTutorial from './ui/EventTutorial'
import SystemPanel from './ui/SystemPanel'
import EndingPanel from './ui/EndingPanel'
import ShowroomUI from './ui/ShowroomUI'
import NasaShowroomUI from './ui/NasaShowroomUI'
import GalleryUI from './ui/GalleryUI'
import {
  GALLERY_PHOTO_ASPECT_DEFAULT,
  GALLERY_PHOTO_FORMAT_DEFAULT,
  GALLERY_PHOTO_SCALE_DEFAULT,
  isGalleryPhotoAspect,
  normalizePhotoFormat,
  normalizePhotoScale,
  type GalleryPhotoAspect,
  type GalleryPhotoFormat,
  type GalleryPhotoScale,
} from './ui/galleryPhoto'
import { GALLERY_CAM_HOME, GALLERY_LOOK_HOME } from './three/gallery-assets'
import {
  GALLERY_ACCENT_AZ_DEFAULT,
  GALLERY_ACCENT_DEFAULT,
  GALLERY_ACCENT_TEMP_DEFAULT,
  GALLERY_CONTACT_DEFAULT,
  GALLERY_EXPOSURE_DEFAULT,
  GALLERY_DOF_DEFAULT,
  GALLERY_FOV_DEFAULT,
  GALLERY_KEY_AZ_DEFAULT,
  GALLERY_KEY_ELEV_DEFAULT,
  GALLERY_LIGHT_DEFAULT,
  GALLERY_SHADOW_SOFT_DEFAULT,
  GALLERY_WB_DEFAULT,
  defaultGalleryShapers,
  isGalleryLightId,
  isGalleryShaperId,
  normalizeAccentAz,
  normalizeAccentPower,
  normalizeAccentTemp,
  normalizeDof,
  normalizeExposure,
  normalizeFov,
  normalizeGalleryWb,
  normalizeKeyElev,
  normalizeLightAz,
  normalizeShadowContact,
  normalizeShadowSoft,
  normalizeShaperDist,
  normalizeShaperElev,
  normalizeShaperPower,
  normalizeShaperTemp,
  patchGalleryShaper,
  type GalleryLightId,
  type GalleryShaperId,
  type GalleryShaperTweak,
  type GalleryShaperTweaks,
} from './three/gallery-lights'
import { inRocketSequence } from './game/viewMachine'
import PolarOutpostUI from './ui/PolarOutpostUI'
import PortViewUI from './ui/PortViewUI'
import ElevatorRideButton from './ui/ElevatorRideButton'
import ElevatorRideHUD from './ui/ElevatorRideHUD'
import StationUI from './ui/StationUI'
import PlayerHUD from './ui/PlayerHUD'
import FacilityAlerts from './ui/FacilityAlerts'
import CockpitHud from './ui/CockpitHud'
import MoonFlightOverlay from './ui/MoonFlightOverlay'
import TravelOverlay from './ui/TravelOverlay'
import PauseOverlay from './ui/PauseOverlay'
import SceneTransitionOverlay from './ui/SceneTransitionOverlay'
import ApproachFlash from './ui/ApproachFlash'
import StationResumeHint from './ui/StationResumeHint'
import OfflineReportOverlay from './ui/OfflineReportOverlay'
import BuildQueuePanel from './ui/BuildQueuePanel'
import ModelResourceGuard from './ui/ModelResourceGuard'
import HoloPanel from './ui/HoloPanel'
import SoundBridge from './audio/SoundBridge'
// §167 电台叙事桥 + 字幕条（AAA 红牌7：叙事有人物）
import RadioBridge from './ui/RadioBridge'
import RadioPanel from './ui/RadioPanel'
import ChoicePanel from './ui/ChoicePanel'
import PressurePanel from './ui/PressurePanel'
// 互动效果桥（订阅桥接，同 SoundBridge 模式）：飘字 / 危险 Vignette / 模式淡入淡出
import ResourceFloaters from './ui/fx/ResourceFloaters'
import DangerVignette from './ui/fx/DangerVignette'
import ModeFadeOverlay from './ui/fx/ModeFadeOverlay'
import LaunchHaze from './ui/fx/LaunchHaze'
import CameraModeLayer from './ui/CameraModeLayer'
import AimInfoPanel from './ui/AimInfoPanel'

// ===== 场景懒加载：主菜单不再提前加载任何 3D 场景 chunk =====
// React.lazy 只在组件首次渲染时才拉取对应 chunk 并执行模块代码，
// 让模块顶部的 useGLTF.preload() 也在该场景真正需要时才开火。
const LunaScene = lazy(() => import('./three/LunaScene'))
const EarthScene = lazy(() => import('./three/EarthScene'))
const ModelShowroom = lazy(() => import('./three/ModelShowroom'))
const PortScene = lazy(() => import('./three/PortScene'))
const NasaShowroom = lazy(() => import('./three/NasaShowroom'))
const ModelGallery = lazy(() => import('./three/ModelGallery'))
const StationInterior = lazy(() => import('./three/StationInterior'))
const PolarOutpost = lazy(() => import('./three/polar/PolarOutpost'))

/**
 * Canvas 内的 Suspense fallback 必须是 R3F 元素：返回 DOM <div> 会让 R3F 抛
 * "Div is not part of the THREE namespace" 并整棵 Canvas 树崩溃（HMR / 冷缓存
 * 下 lazy chunk 稍慢即触发）。加载提示由 Canvas 外的 LoadingOverlay 负责。
 */
function SceneFallback() {
  return null
}

export default function App() {
  const speed = useGame((s) => s.speed)
  const advance = useGame((s) => s.advance)
  const planet = useGame((s) => s.planet)
  const setPlanet = useGame((s) => s.setPlanet)
  const view = useGame((s) => s.view)
  const setView = useGame((s) => s.setView)
  const started = useGame((s) => s.started)
  const cinematic = useGame((s) => s.cinematic)
  /** 演出期间隐藏常规经营 HUD，只留演出层与 3D */
  const cinematicActive = !!cinematic
  const rideActive = useGame((s) => s.elevatorRide)
  const playerMode = useGame((s) => s.playerMode)
  const cameraMode = useGame((s) => s.cameraMode)
  const travel = useGame((s) => s.travel)
  const moonFlight = useGame((s) => s.moonFlight)
  const gameState = useGame((s) => s.gameState)
  /** 登舰/飞行/座舱/交会/对接/换景：隐藏常规 HUD，只保留过场遮罩与座舱仪表 */
  const inFlight =
    gameState === 'ROCKET_BOARDING' ||
    gameState === 'ROCKET_FLIGHT' ||
    gameState === 'ROCKET_COCKPIT' ||
    gameState === 'ROCKET_APPROACH' ||
    gameState === 'ROCKET_DOCKING' ||
    gameState === 'SCENE_TRANSITION'
  const [showDefId, setShowDefId] = useState('earth_engine')
  const [nasaAssetId, setNasaAssetId] = useState('iss-full')
  const [galleryAssetId, setGalleryAssetId] = useState('docking-collar')
  /** 阶段 AG：展示馆「特写巡检」模式（相机飞入选中展品，拖拽旋转 / 滚轮缩放；F / ESC 切换） */
  const [galleryCloseup, setGalleryCloseup] = useState(false)
  /** 阶段 AH：展示馆灯光预设（影棚 / 暖金 / 冷峻 / 月面；?light=golden 深链直达） */
  const [galleryLight, setGalleryLight] = useState<GalleryLightId>(GALLERY_LIGHT_DEFAULT)
  /** 阶段 AH：特写巡检中相机绕展品自动环绕 */
  const [galleryAutoOrbit, setGalleryAutoOrbit] = useState(false)
  /** 阶段 AI：布光方位环角度（度，?lightAz=120 深链）与自动旋光 */
  const [galleryLightAz, setGalleryLightAz] = useState(0)
  const [galleryLightSweep, setGalleryLightSweep] = useState(false)
  /** 阶段 AJ：拍照模式（隐藏全部 HUD，只留 2.35:1 电影遮幅 + 水印，可导出无界面 PNG；?photo=1 深链） */
  const [galleryPhoto, setGalleryPhoto] = useState(false)
  /** 阶段 AK：拍照画幅（2.35:1 / 16:9 / 1:1；?photoAspect=square 深链） */
  const [galleryPhotoAspect, setGalleryPhotoAspect] = useState<GalleryPhotoAspect>(GALLERY_PHOTO_ASPECT_DEFAULT)
  /** 阶段 AX：拍照导出像素倍率（1× 画布像素 / 2× 超采样；?photoScale=2 深链） */
  const [galleryPhotoScale, setGalleryPhotoScale] = useState<GalleryPhotoScale>(GALLERY_PHOTO_SCALE_DEFAULT)
  /** 阶段 AY：拍照导出文件格式（png 无损 / jpeg 0.92 / webp 0.92；?photoFormat=webp 深链） */
  const [galleryPhotoFormat, setGalleryPhotoFormat] = useState<GalleryPhotoFormat>(GALLERY_PHOTO_FORMAT_DEFAULT)
  /** 阶段 AL：主光仰角（度，15–80，默认 48 = 原灯位；?keyElev=70 深链） */
  const [galleryKeyElev, setGalleryKeyElev] = useState(GALLERY_KEY_ELEV_DEFAULT)
  /** 阶段 AM：曝光补偿（EV，−2…+2，默认 0 = 基准曝光 0.78；?ev=0.5 深链） */
  const [galleryExposure, setGalleryExposure] = useState(GALLERY_EXPOSURE_DEFAULT)
  /** 阶段 AN：主光独立方位偏移（度，默认 0 = 跟随方位环；?keyAz=45 深链） */
  const [galleryKeyAz, setGalleryKeyAz] = useState(GALLERY_KEY_AZ_DEFAULT)
  /** 阶段 AO：镜头视场角（垂直 FOV，度，24–72，默认 50 = SceneCanvas 默认相机；?fov=30 深链） */
  const [galleryFov, setGalleryFov] = useState(GALLERY_FOV_DEFAULT)
  /** 阶段 AP：景深虚化强度（0–1，默认 0 = 关闭；?dof=0.6 深链） */
  const [galleryDof, setGalleryDof] = useState(GALLERY_DOF_DEFAULT)
  /** 阶段 AT：全局白平衡（K，2500–10000 步长 500，默认 6500 = 中性不改色；?wb=4500 深链） */
  const [galleryWb, setGalleryWb] = useState(GALLERY_WB_DEFAULT)
  /** 阶段 AU：展品聚光强度倍率（%，0–200 步长 10，默认 100 = 阶段 AT 原强度；?accent=150 深链） */
  const [galleryAccent, setGalleryAccent] = useState(GALLERY_ACCENT_DEFAULT)
  /** 阶段 AV：展品聚光独立色温（0 = 预设暖白 #fff3da；> 0 为 2500–10000K 步长 500，默认 0；?accentTemp=4500 深链） */
  const [galleryAccentTemp, setGalleryAccentTemp] = useState(GALLERY_ACCENT_TEMP_DEFAULT)
  /** 阶段 AV：展品聚光独立方位（度，±180° 步长 15°，默认 0 = 阶段 AU 灯位 [0, 6.4, 0.8]；?accentAz=45 深链） */
  const [galleryAccentAz, setGalleryAccentAz] = useState(GALLERY_ACCENT_AZ_DEFAULT)
  /** 阶段 AW：主光阴影柔化（%，0–800 步长 25，默认 100 = PCF radius 1.00 = three 默认；?shadowSoft=400 深链） */
  const [galleryShadowSoft, setGalleryShadowSoft] = useState(GALLERY_SHADOW_SOFT_DEFAULT)
  /** 阶段 AW：接触硬化（%，0–100 步长 10，默认 0 = 关 = gal-top 不投影；?shadowContact=60 深链） */
  const [galleryShadowContact, setGalleryShadowContact] = useState(GALLERY_CONTACT_DEFAULT)
  /** 阶段 AQ：3 盏造型灯（rim / warm / back）单灯独立参数（方位 / 强度倍率 / 色温；默认 0° / 100% / 预设原色） */
  const [galleryShapers, setGalleryShapers] = useState<GalleryShaperTweaks>(() => defaultGalleryShapers())
  /** 阶段 AQ：当前选中的造型灯（面板 4 行控件与键盘 K/N M/U I/T Y 都作用于它；?shaper=warm 深链） */
  const [galleryShaper, setGalleryShaper] = useState<GalleryShaperId>('rim')
  const [showExploded, setShowExploded] = useState(false)
  const [showPartCount, setShowPartCount] = useState(0)

  // 打开方式：支持 ?view=showroom&model=<defId> 直接进入工业档案，
  // 也允许 ?view=nasa / ?view=station 从外部链接落位；不改变默认标题屏流程。
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const nextView = params.get('view')
    if (nextView === 'showroom' || nextView === 'nasa' || nextView === 'gallery' || nextView === 'station' || nextView === 'polar' || nextView === 'port') {
      setView(nextView)
      // 港区是地球侧场景：planet 同步成 earth，港区方位 HUD / 侧栏才按地球口径渲染
      if (nextView === 'port') setPlanet('earth')
    }
    const nextModel = params.get('model')
    if (nextModel) setShowDefId(nextModel)
    // 建模展示馆：?view=gallery&asset=<展品id> 直达指定展品；&closeup=1 直接进入特写巡检（阶段 AG）
    const nextAsset = params.get('asset')
    if (nextAsset) setGalleryAssetId(nextAsset)
    if (params.get('closeup') === '1') setGalleryCloseup(true)
    // 阶段 AH：&light=golden 直接切到对应灯光预设（未知值忽略，回退默认影棚）
    const nextLight = params.get('light')
    if (isGalleryLightId(nextLight)) setGalleryLight(nextLight)
    // 阶段 AI：&lightAz=120 直接设定布光方位环角度（度，归一到 (-180, 180]）
    const nextAz = params.get('lightAz')
    if (nextAz !== null && nextAz.trim() !== '') {
      const azNum = Number(nextAz)
      if (Number.isFinite(azNum)) setGalleryLightAz(normalizeLightAz(azNum))
    }
    // 阶段 AJ：&photo=1 直接进入拍照模式（常与 asset / closeup / light / lightAz 组合深链出图）
    if (params.get('photo') === '1') setGalleryPhoto(true)
    // 阶段 AK：&photoAspect=wide|square 指定拍照画幅（未知值忽略，回退 2.35:1）
    const nextPhotoAspect = params.get('photoAspect')
    if (isGalleryPhotoAspect(nextPhotoAspect)) setGalleryPhotoAspect(nextPhotoAspect)
    // 阶段 AX：&photoScale=2 指定拍照导出像素倍率（2× 超采样；四舍五入后钳到 1–2，非数字忽略回退 1×）
    const nextPhotoScale = params.get('photoScale')
    if (nextPhotoScale !== null && nextPhotoScale.trim() !== '') {
      const photoScaleNum = Number(nextPhotoScale)
      if (Number.isFinite(photoScaleNum)) setGalleryPhotoScale(normalizePhotoScale(photoScaleNum))
    }
    // 阶段 AY：&photoFormat=png|jpg|jpeg|webp 指定导出格式（大小写不敏感、jpg 视作 jpeg；未知值忽略回退 PNG）
    const nextPhotoFormat = params.get('photoFormat')
    if (nextPhotoFormat !== null && nextPhotoFormat.trim() !== '') setGalleryPhotoFormat(normalizePhotoFormat(nextPhotoFormat))
    // 阶段 AL：&keyElev=70 设定主光仰角（度，钳制到 15–80；非有限数忽略）
    const nextKeyElev = params.get('keyElev')
    if (nextKeyElev !== null && nextKeyElev.trim() !== '') {
      const elevNum = Number(nextKeyElev)
      if (Number.isFinite(elevNum)) setGalleryKeyElev(normalizeKeyElev(elevNum))
    }
    // 阶段 AM：&ev=0.5 设定曝光补偿（EV，钳制到 −2…+2；非有限数忽略）
    const nextEv = params.get('ev')
    if (nextEv !== null && nextEv.trim() !== '') {
      const evNum = Number(nextEv)
      if (Number.isFinite(evNum)) setGalleryExposure(normalizeExposure(evNum))
    }
    // 阶段 AN：&keyAz=45 设定主光独立方位偏移（度，归一到 (-180, 180]；非有限数忽略）
    const nextKeyAz = params.get('keyAz')
    if (nextKeyAz !== null && nextKeyAz.trim() !== '') {
      const keyAzNum = Number(nextKeyAz)
      if (Number.isFinite(keyAzNum)) setGalleryKeyAz(normalizeLightAz(keyAzNum))
    }
    // 阶段 AO：&fov=30 设定镜头视场角（垂直 FOV，度，钳制到 24–72；非有限数忽略）
    const nextFov = params.get('fov')
    if (nextFov !== null && nextFov.trim() !== '') {
      const fovNum = Number(nextFov)
      if (Number.isFinite(fovNum)) setGalleryFov(normalizeFov(fovNum))
    }
    // 阶段 AP：&dof=0.6 设定景深虚化强度（0–1，钳制；非有限数忽略）
    const nextDof = params.get('dof')
    if (nextDof !== null && nextDof.trim() !== '') {
      const dofNum = Number(nextDof)
      if (Number.isFinite(dofNum)) setGalleryDof(normalizeDof(dofNum))
    }
    // 阶段 AT：&wb=4500 设定全局白平衡（K，钳制到 2500–10000 并按 500K 取整；非有限数忽略，默认 6500 中性）
    const nextWb = params.get('wb')
    if (nextWb !== null && nextWb.trim() !== '') {
      const wbNum = Number(nextWb)
      if (Number.isFinite(wbNum)) setGalleryWb(normalizeGalleryWb(wbNum))
    }
    // 阶段 AU：&accent=150 设定展品聚光强度倍率（%，钳制到 0–200 并按 10 取整；非有限数忽略，默认 100%）
    const nextAccent = params.get('accent')
    if (nextAccent !== null && nextAccent.trim() !== '') {
      const accentNum = Number(nextAccent)
      if (Number.isFinite(accentNum)) setGalleryAccent(normalizeAccentPower(accentNum))
    }
    // 阶段 AV：&accentTemp=4500 设定展品聚光独立色温（K，≤ 0 / 非有限数 → 预设 0；钳制到 2500–10000 并按 500K 取整）
    const nextAccentTemp = params.get('accentTemp')
    if (nextAccentTemp !== null && nextAccentTemp.trim() !== '') {
      const accentTempNum = Number(nextAccentTemp)
      if (Number.isFinite(accentTempNum)) setGalleryAccentTemp(normalizeAccentTemp(accentTempNum))
    }
    // 阶段 AV：&accentAz=45 设定展品聚光独立方位（度，归一到 (−180, 180]；非有限数忽略，默认 0°）
    const nextAccentAz = params.get('accentAz')
    if (nextAccentAz !== null && nextAccentAz.trim() !== '') {
      const accentAzNum = Number(nextAccentAz)
      if (Number.isFinite(accentAzNum)) setGalleryAccentAz(normalizeAccentAz(accentAzNum))
    }
    // 阶段 AW：&shadowSoft=400 设定主光阴影柔化（%，钳制到 0–800 并按 25 取整；非有限数忽略，默认 100%）
    const nextShadowSoft = params.get('shadowSoft')
    if (nextShadowSoft !== null && nextShadowSoft.trim() !== '') {
      const shadowSoftNum = Number(nextShadowSoft)
      if (Number.isFinite(shadowSoftNum)) setGalleryShadowSoft(normalizeShadowSoft(shadowSoftNum))
    }
    // 阶段 AW：&shadowContact=60 设定接触硬化（%，钳制到 0–100 并按 10 取整；非有限数忽略，默认 0%）
    const nextShadowContact = params.get('shadowContact')
    if (nextShadowContact !== null && nextShadowContact.trim() !== '') {
      const shadowContactNum = Number(nextShadowContact)
      if (Number.isFinite(shadowContactNum)) setGalleryShadowContact(normalizeShadowContact(shadowContactNum))
    }
    // 阶段 AQ：&shaper=warm 选中造型灯（rim / warm / back；未知值忽略，保持默认 rim）；
    // &shaperAz=30 &shaperPower=120 &shaperTemp=6500 设定「当前选中造型灯」的独立方位 / 强度倍率 / 色温；
    // 阶段 AR：&shaperElev=15 设定该灯的仰角偏移（−15…+50，0 = 原灯位仰角）
    // 阶段 AS：&shaperDist=120 设定该灯的灯位距离倍率（50…150，100 = 原灯位半径）
    const nextShaper = params.get('shaper')
    const activeShaper: GalleryShaperId = isGalleryShaperId(nextShaper) ? nextShaper : 'rim'
    if (isGalleryShaperId(nextShaper)) setGalleryShaper(nextShaper)
    {
      const patch: Partial<GalleryShaperTweak> = {}
      const nextShaperAz = params.get('shaperAz')
      if (nextShaperAz !== null && nextShaperAz.trim() !== '') {
        const n = Number(nextShaperAz)
        if (Number.isFinite(n)) patch.az = normalizeLightAz(n)
      }
      const nextShaperElev = params.get('shaperElev')
      if (nextShaperElev !== null && nextShaperElev.trim() !== '') {
        const n = Number(nextShaperElev)
        if (Number.isFinite(n)) patch.elev = normalizeShaperElev(n)
      }
      const nextShaperDist = params.get('shaperDist')
      if (nextShaperDist !== null && nextShaperDist.trim() !== '') {
        const n = Number(nextShaperDist)
        if (Number.isFinite(n)) patch.dist = normalizeShaperDist(n)
      }
      const nextShaperPower = params.get('shaperPower')
      if (nextShaperPower !== null && nextShaperPower.trim() !== '') {
        const n = Number(nextShaperPower)
        if (Number.isFinite(n)) patch.power = normalizeShaperPower(n)
      }
      const nextShaperTemp = params.get('shaperTemp')
      if (nextShaperTemp !== null && nextShaperTemp.trim() !== '') {
        const n = Number(nextShaperTemp)
        if (Number.isFinite(n)) patch.temp = normalizeShaperTemp(n)
      }
      if (Object.keys(patch).length > 0) {
        setGalleryShapers((prev) => patchGalleryShaper(prev, activeShaper, patch))
      }
    }
  }, [setView, setPlanet])

  // 离开展示馆视图时复位特写巡检（下次进馆回到全景机位）。
  // 用「上一次 view」守卫：首帧 view 可能仍是默认值，不能把 ?closeup=1 深链刚置上的状态冲掉。
  const prevViewRef = useRef(view)
  useEffect(() => {
    if (prevViewRef.current === 'gallery' && view !== 'gallery') {
      setGalleryCloseup(false)
      setGalleryAutoOrbit(false)
      setGalleryLightSweep(false)
      setGalleryPhoto(false)
      setGalleryPhotoAspect(GALLERY_PHOTO_ASPECT_DEFAULT)
      setGalleryPhotoScale(GALLERY_PHOTO_SCALE_DEFAULT)
      setGalleryPhotoFormat(GALLERY_PHOTO_FORMAT_DEFAULT)
    }
    prevViewRef.current = view
  }, [view])

  // 退出特写巡检时同时停掉自动环绕（下次进入特写默认静止，避免「一进去就自己转」）
  useEffect(() => {
    if (!galleryCloseup) setGalleryAutoOrbit(false)
  }, [galleryCloseup])

  // P1-12 进局空窗：标题屏空闲期预热月面/地球场景 chunk。
  // 用 idle 回调（降级 setTimeout）异步 import，模块顶层的 useGLTF.preload() 随之提前开火；
  // 不阻塞主菜单首屏。失败静默——预热只是优化，进局时 chunk 仍会按需拉取。
  // ?slowBoot=1 跳过预热，回到 §237 的按需懒加载旧行为（回滚对照硬约定）。
  useEffect(() => {
    if (isSlowBoot()) return
    const idle: (cb: () => void) => number =
      'requestIdleCallback' in window
        ? (cb) => window.requestIdleCallback(cb, { timeout: 1500 })
        : (cb) => window.setTimeout(cb, 1200)
    const cancel: (h: number) => void =
      'cancelIdleCallback' in window
        ? (h) => window.cancelIdleCallback(h)
        : (h) => window.clearTimeout(h)
    let alive = true
    const handle = idle(() => {
      if (!alive) return
      void Promise.allSettled([import('./three/LunaScene'), import('./three/EarthScene')])
    })
    return () => {
      alive = false
      cancel(handle)
    }
  }, [])

  // P1-12 探针：started 边沿记录点击时刻。
  // 注意：子场景 mount effect（markChunkLoaded）先于本父级 effect 执行，
  // 所以不能在进局边沿 reset（会把已记下的 chunkLoadedAt 清掉）；改为回到标题屏时清零。
  const startedRef = useRef(started)
  useEffect(() => {
    if (started) {
      if (!startedRef.current) markBootClick()
    } else if (startedRef.current) {
      resetBootTrace()
    }
    startedRef.current = started
  }, [started])

  /**
   * 游戏时钟（阶段 CT 重构）：
   *  - 真暂停：gameState === 'PAUSED'（ESC / 丢指针锁弹出的「模拟已暂停」遮罩）与 speed === 0 一样停止推进；
   *    保留 view === 'game' 门控（事件条 EventStrip 与两难 ChoicePanel 只在 game 视图渲染，切到站内不能偷跑事件让玩家盲选）。
   *  - 墙钟无漂移：rAF 按真实经过毫秒累计折算 250ms 节拍；每次仍调 advance((0.25 / 2) * speed)，
   *    与原 setInterval 保持完全相同的离散 tick 积分粒度（1 游戏天 = 2 现实秒 ÷ speed）。
   *    单次最多补 8 步，防长卡顿恢复后连续追帧雪崩。
   *  - 后台不偷跑：document.hidden 期间不推进；visibilitychange 切后台与回前台都重置时间锚点与余量，
   *    切回前台绝不会把后台停留的真实时间一次性补算。
   */
  useEffect(() => {
    if (view !== 'game' || speed === 0 || !started || cinematic || gameState === 'PAUSED') return
    let rafId = 0
    let last = performance.now()
    let accMs = 0
    const resetAnchor = () => {
      last = performance.now()
      accMs = 0
    }
    const onVisibilityChange = () => {
      resetAnchor()
    }
    const tick = (now: number) => {
      const elapsed = now - last
      last = now
      if (!document.hidden) {
        const r = stepSimClock(accMs, elapsed)
        accMs = r.nextAccMs
        for (let i = 0; i < r.steps; i++) {
          advance((0.25 / 2) * speed)
        }
      } else {
        accMs = 0
      }
      rafId = requestAnimationFrame(tick)
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [speed, advance, view, started, cinematic, gameState])

  // ESC 兜底（弹窗已由 CameraModeLayer capture 阶段拦截并 stopImmediatePropagation；
  // 月面第一人称分支已由 PlayerController 消费并 stopImmediatePropagation）。这里只补取消蓝图/选中，绝不把未锁定的 PAUSED 硬切回 FPS_ACTIVE。
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const s = useGame.getState()
      if (s.settingsOpen || s.systemOpen || s.holoPanelOpen || s.offlineReport || s.cinematic) return
      if (s.gameState === 'PAUSED') return
      if (s.view !== 'game') return
      if (s.buildDefId) s.setBuildDef(null)
      else if (s.selectedUid) s.select(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <MotionConfig reducedMotion="user">
    <div className="relative w-screen h-screen overflow-hidden bg-bg">
      {/* 模型资源缺失兜底红框（桌面成品；缺失时覆盖全屏提示） */}
      <ModelResourceGuard />
      {/* 音效桥：状态变化 → 合成音效；首次手势解锁 AudioContext */}
      <SoundBridge />
      {/* §167 电台叙事桥：章节/里程碑 → 角色台词 */}
      <RadioBridge />
      {!rideActive && !inRocketSequence(gameState) && <RadioPanel />}
      {/* §174 停转窗口两难选择（永久后果+牺牲） */}
      <ChoicePanel />
      {/* M1 相机模式：V/ESC 输入 + 顶部模式徽标 */}
      <CameraModeLayer />
      {/* 准星信息面板：步行态对准建筑模型时显示名称/用途/描述/属性（自门控，无目标即隐藏） */}
      <AimInfoPanel />
      {/* 资源增量飘字桥：资源增加 → HUD 数字处向上飘 +N（青色） */}
      <ResourceFloaters />
      {view === 'gallery' ? (
        <>
          <SceneCanvas
            cameraPosition={GALLERY_CAM_HOME}
            target={GALLERY_LOOK_HOME}
            minDistance={7}
            maxDistance={32}
            orbitEnabled={!galleryCloseup}
            orbitDefault
          >
            <Suspense fallback={<SceneFallback />}>
              <ModelGallery
                assetId={galleryAssetId}
                onChange={setGalleryAssetId}
                closeup={galleryCloseup}
                lightPreset={galleryLight}
                autoOrbit={galleryAutoOrbit}
                lightAz={galleryLightAz}
                lightSweep={galleryLightSweep}
                keyElev={galleryKeyElev}
                keyAz={galleryKeyAz}
                shapers={galleryShapers}
                exposure={galleryExposure}
                fov={galleryFov}
                dof={galleryDof}
                wb={galleryWb}
                accent={galleryAccent}
                accentTemp={galleryAccentTemp}
                accentAz={galleryAccentAz}
                shadowSoft={galleryShadowSoft}
                shadowContact={galleryShadowContact}
                photo={galleryPhoto}
              />
            </Suspense>
          </SceneCanvas>
          <GalleryUI
            assetId={galleryAssetId}
            onChange={setGalleryAssetId}
            closeup={galleryCloseup}
            onCloseup={setGalleryCloseup}
            lightPreset={galleryLight}
            onLightPreset={setGalleryLight}
            autoOrbit={galleryAutoOrbit}
            onAutoOrbit={setGalleryAutoOrbit}
            lightAz={galleryLightAz}
            onLightAz={setGalleryLightAz}
            lightSweep={galleryLightSweep}
            onLightSweep={setGalleryLightSweep}
            photo={galleryPhoto}
            onPhoto={setGalleryPhoto}
            photoAspect={galleryPhotoAspect}
            onPhotoAspect={setGalleryPhotoAspect}
            photoScale={galleryPhotoScale}
            onPhotoScale={setGalleryPhotoScale}
            photoFormat={galleryPhotoFormat}
            onPhotoFormat={setGalleryPhotoFormat}
            keyElev={galleryKeyElev}
            onKeyElev={setGalleryKeyElev}
            keyAz={galleryKeyAz}
            onKeyAz={setGalleryKeyAz}
            shaper={galleryShaper}
            onShaper={setGalleryShaper}
            shapers={galleryShapers}
            onShapers={setGalleryShapers}
            exposure={galleryExposure}
            onExposure={setGalleryExposure}
            fov={galleryFov}
            onFov={setGalleryFov}
            dof={galleryDof}
            onDof={setGalleryDof}
            wb={galleryWb}
            onWb={setGalleryWb}
            accent={galleryAccent}
            onAccent={setGalleryAccent}
            accentTemp={galleryAccentTemp}
            onAccentTemp={setGalleryAccentTemp}
            accentAz={galleryAccentAz}
            onAccentAz={setGalleryAccentAz}
            shadowSoft={galleryShadowSoft}
            onShadowSoft={setGalleryShadowSoft}
            shadowContact={galleryShadowContact}
            onShadowContact={setGalleryShadowContact}
          />
        </>
      ) : view === 'nasa' ? (
        <>
          <SceneCanvas cameraPosition={[0, 6.2, 16]} target={[0, 1.6, 0]} minDistance={5} maxDistance={48}>
            <Suspense fallback={<SceneFallback />}><NasaShowroom assetId={nasaAssetId} /></Suspense>
          </SceneCanvas>
          <NasaShowroomUI assetId={nasaAssetId} onChange={setNasaAssetId} />
        </>
      ) : view === 'showroom' ? (
        <>
          <SceneCanvas cameraPosition={[0, 4.3, 5.2]} target={[0, 2.0, 0]} minDistance={3} maxDistance={18}>
            <Suspense fallback={<SceneFallback />}>
              <ModelShowroom
                defId={showDefId}
                exploded={showExploded}
                onToggleExplode={() => setShowExploded((v) => !v)}
                onPartCount={setShowPartCount}
              />
            </Suspense>
          </SceneCanvas>
          <ShowroomUI
            defId={showDefId}
            exploded={showExploded}
            partCount={showPartCount}
            onToggleExplode={() => setShowExploded((v) => !v)}
            onChange={(id) => {
              setShowDefId(id)
              setShowExploded(false)
              setShowPartCount(0)
            }}
          />
        </>
      ) : view === 'station' ? (
        <>
          <SceneCanvas cameraPosition={[4.3, 0.26, 0]} target={[0, 0.3, 0]} minDistance={0.8} maxDistance={7}>
            <Suspense fallback={<SceneFallback />}><StationInterior /></Suspense>
          </SceneCanvas>
          {gameState === 'FPS_ACTIVE' && <StationUI />}
          <PlayerHUD />
          <StationResumeHint />
          <HoloPanel />
          {/* §CK 返航过场座舱 HUD（站内月港 → 月面基地）：CockpitHud 只在 COCKPIT / APPROACH /
              DOCKING 三态出内容，其余站内状态返回 null —— 与月面去程共用同一块仪表 */}
          <CockpitHud />
        </>
      ) : view === 'port' ? (
        <>
          <SceneCanvas cameraPosition={[64, 30, 64]} target={[6, 2, -34]} minDistance={18} maxDistance={340} far={900}>
            <Suspense fallback={<SceneFallback />}><PortScene /></Suspense>
          </SceneCanvas>
          <PortViewUI />
        </>
      ) : view === 'polar' ? (
        <>
          <SceneCanvas cameraPosition={[0, 9.5, 58]} target={[0, 4, -16]} minDistance={12} maxDistance={150}>
            <Suspense fallback={<SceneFallback />}><PolarOutpost /></Suspense>
          </SceneCanvas>
          <PolarOutpostUI />
        </>
      ) : (
        <>
          {/* T2-16 指挥官俯瞰视角：默认 42m 高 / 37° 俯角（参考城市建造类默认机位），
              缩放 14…130m——旧机位 7.5m 高 / 俯角 7.3° 读作「站在楼群里」。 */}
          {planet === 'luna' ? (
            <SceneCanvas cameraPosition={[0, 42, 54]} target={[0, 2, 0]} minDistance={14} maxDistance={130} far={14000}>
              <Suspense fallback={<SceneFallback />}><LunaScene /></Suspense>
            </SceneCanvas>
          ) : (
            <SceneCanvas key="earth" cameraPosition={[0, 8.8, 30.5]} target={[0, 1.25, 0]} minDistance={18} maxDistance={130}>
              <Suspense fallback={<SceneFallback />}><EarthScene /></Suspense>
            </SceneCanvas>
          )}
          {/* P1-12 启动遮罩：Canvas 之上 / HUD 之下，首帧后自动淡出；纯 CSS poster 兜底非黑 */}
          {started && <BootOverlay planet={planet} />}
          {!travel && !moonFlight && !inFlight && !cinematicActive && !rideActive && <TopBar />}
          {!playerMode && !cinematicActive && !rideActive && <BuildMenu />}
          {!playerMode && !cinematicActive && !rideActive && <CornerPanels />}
          {!playerMode && !cinematicActive && !rideActive && <FacilityPanel />}
          {!playerMode && !cinematicActive && !rideActive && <BuildQueuePanel />}
          {!playerMode && !cinematicActive && !rideActive && <BottomBar />}
          {!playerMode && !cinematicActive && !rideActive && <PressurePanel />}
          {/* 地球电梯建成后：乘坐太空电梯触发（乘梯过场） */}
          {!playerMode && !cinematicActive && !rideActive && <ElevatorRideButton />}
          <PlayerHUD />
          {/* 行走态设施告警：只在 cameraMode === 'WALK'（data-walk-hide 真正隐藏 CenterHud）时补精简条。
              阶段 CV：旧条件用 playerMode，但开局/续玩常见 playerMode=true 且 cameraMode='ORBIT'（CenterHud 仍可见、
              内部已流式渲染完整 <FacilityAlerts />）——固定 top-[132px] 既重复告警又会压住任务卡 stop-window-warning。 */}
          {cameraMode === 'WALK' && planet === 'luna' && !inRocketSequence(gameState) && (
            <div className="pointer-events-none absolute left-1/2 top-[132px] z-30 -translate-x-1/2">
              <FacilityAlerts compact />
            </div>
          )}
          {/* T2-15：月面小地图（第一人称下 M 键切换，四区+地标+设施+玩家朝向）；
              地球宏观视角不显示港区小地图（地球无地表第一人称，view='port' 港区另有自己的 HUD）。
              §BO 坐火箭过场期间不渲染 —— 与 FacilityAlerts 同口径；此前只靠 body.walk-mode
              隐藏，过场中 cameraMode 一旦不是 WALK（V/ESC 或非 WALK 入场）小地图就叠回座舱画面。 */}
          {playerMode && planet === 'luna' && !inRocketSequence(gameState) && <LunaMinimap planet={planet} />}
          {/* T2-18：首次 WALK 教学浮层 + 新家园纪元结算画面 */}
          {playerMode && <WalkTutorial />}
          {/* C1：首次突发事件引导浮层（战役第一次出现预警/激活事件时弹一次） */}
          <EventTutorial />
          {/* §CJ-2：新家园结算面板不再按星球门控——CH.10 在比邻星（planet='earth'）完成，
              旧写法 planet==='luna' 让「新家园纪元」结算画面在真实通关路径上永不出现（§CJ-1 实测）。 */}
          <EndingPanel />
          {/* 座舱段：速度/高度/推进剂/推力遥测 */}
          <CockpitHud />
          {moonFlight && <MoonFlightOverlay />}
          {/* 电影暗角氛围层：四周压暗聚焦中心（镜头感，不影响交互） */}
          <div className="vignette" />
          {/* 玩法层 HUD：任务面板 + 事件预警（居中列） */}
          {!travel && !inFlight && !cinematicActive && !rideActive && <CenterHud />}
          {/* 全屏过场演出：章节横幅 / 点火 / 停转 / 万机 / 启航 */}
          <CinematicOverlay />
          {/* 标题屏（盖在场景与 HUD 之上） */}
          {!started && <StartScreen />}
        </>
      )}
      {travel && <TravelOverlay />}
      {/* 乘梯过场 HUD：遥测 / 阶段字幕 / 进度 / 跳过（跨场景常驻，仅在乘梯时渲染） */}
      <ElevatorRideHUD />
      {/* 发射远景渐隐：只糊 Canvas，不糊 HUD；中心箭体保持锐利 */}
      <LaunchHaze />
      <SceneTransitionOverlay />
      {/* §201 交会白闪：月面 → 地球轨道航段转场（座舱段结束的COCKPIT→APPROACH 边沿） */}
      <ApproachFlash />
      <PauseOverlay />
      {/* T2-19：系统面板（产量统计 / 调度 / 设置 / 图鉴）——全局挂载，game 与 station 视图及暂停菜单均可打开 */}
      <SystemPanel />
      <OfflineReportOverlay />
      {/* 高危红色 Vignette 呼吸灯：陨石/电力赤字等危险态屏幕边缘红色呼吸 */}
      <DangerVignette />
      {/* 模式切换淡入淡出：MACRO↔FPS、进出 CINEMATIC 的硬切遮罩 */}
      <ModeFadeOverlay />
    </div>
    </MotionConfig>
  )
}
