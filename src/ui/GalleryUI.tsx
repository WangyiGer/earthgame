import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import { GALLERY_ASSETS, GALLERY_TOTAL_TRIS } from '../three/gallery-assets'
import {
  GALLERY_ACCENT_AZ_DEFAULT,
  GALLERY_ACCENT_DEFAULT,
  GALLERY_ACCENT_MAX,
  GALLERY_ACCENT_MIN,
  GALLERY_ACCENT_TEMP_DEFAULT,
  GALLERY_ACCENT_TEMP_MAX,
  GALLERY_ACCENT_TEMP_MIN,
  GALLERY_CONTACT_DEFAULT,
  GALLERY_CONTACT_MAX,
  GALLERY_CONTACT_MIN,
  GALLERY_DOF_DEFAULT,
  GALLERY_EXPOSURE_DEFAULT,
  GALLERY_FOV_DEFAULT,
  GALLERY_KEY_AZ_DEFAULT,
  GALLERY_KEY_ELEV_DEFAULT,
  GALLERY_LIGHTS,
  GALLERY_LIGHT_ORDER,
  GALLERY_SHADOW_SOFT_DEFAULT,
  GALLERY_SHADOW_SOFT_MAX,
  GALLERY_SHADOW_SOFT_MIN,
  GALLERY_SHAPER_AZ_DEFAULT,
  GALLERY_SHAPER_DIST_DEFAULT,
  GALLERY_SHAPER_DIST_MAX,
  GALLERY_SHAPER_DIST_MIN,
  GALLERY_SHAPER_ELEV_DEFAULT,
  GALLERY_SHAPER_ELEV_MAX,
  GALLERY_SHAPER_ELEV_MIN,
  GALLERY_SHAPER_META,
  GALLERY_SHAPER_ORDER,
  GALLERY_SHAPER_POWER_DEFAULT,
  GALLERY_SHAPER_TEMP_DEFAULT,
  GALLERY_WB_DEFAULT,
  GALLERY_WB_MAX,
  GALLERY_WB_MIN,
  accentPowerLabel,
  dofLabel,
  formatAccentAz,
  formatAccentPower,
  formatAccentSummary,
  formatAccentTemp,
  formatDof,
  formatExposure,
  formatFocal35,
  formatFov,
  formatGalleryWb,
  formatKeyElev,
  formatLightAz,
  formatShaperDist,
  formatShaperElev,
  formatShaperPower,
  formatShaperSummary,
  formatShaperTemp,
  formatShadowContact,
  formatShadowSoft,
  formatShadowSummary,
  formatWbTag,
  nextGalleryLight,
  nextGalleryShaper,
  patchGalleryShaper,
  shaperBaseElevation,
  shaperRadius,
  shadowContactLabel,
  shadowSoftLabel,
  stepAccentAz,
  stepAccentPower,
  stepAccentTemp,
  stepDof,
  stepExposure,
  stepFov,
  stepGalleryWb,
  stepKeyAz,
  stepKeyElev,
  stepLightAz,
  stepShadowContact,
  stepShadowSoft,
  stepShaperAz,
  stepShaperDist,
  stepShaperElev,
  stepShaperPower,
  stepShaperTemp,
  wbToneLabel,
  type GalleryLightId,
  type GalleryShaperId,
  type GalleryShaperTweak,
  type GalleryShaperTweaks,
} from '../three/gallery-lights'
import GalleryFilmPlayer from './GalleryFilmPlayer'
import { GALLERY_SHOWREEL_ID, isGalleryFilmId } from './galleryFilms'
import {
  GALLERY_PHOTO_ASPECT_LABELS,
  GALLERY_PHOTO_ASPECT_ORDER,
  GALLERY_PHOTO_FORMAT_LABELS,
  GALLERY_PHOTO_SCALE_LABELS,
  formatPhotoFormatTag,
  formatPhotoScaleTag,
  nextGalleryPhotoFormat,
  nextGalleryPhotoScale,
  normalizePhotoFormat,
  normalizePhotoScale,
  photoAspectRatio,
  photoBars,
  photoCropRect,
  photoFileName,
  photoFormatMime,
  photoFormatQuality,
  photoWatermarkLayout,
  type GalleryPhotoAspect,
  type GalleryPhotoFormat,
  type GalleryPhotoScale,
} from './galleryPhoto'

/** 读取 ?film= 深链参数（?view=gallery&film=showreel 或 &film=<展品id> 直接打开放映厅） */
function readFilmParam(): string | null {
  if (typeof window === 'undefined') return null
  return new URLSearchParams(window.location.search).get('film')
}

interface GalleryUIProps {
  assetId: string
  onChange: (id: string) => void
  /** 阶段 AG：特写巡检模式（隐藏目录 / 大信息卡，只留顶部状态条与底部窄铭牌） */
  closeup: boolean
  onCloseup: (v: boolean) => void
  /** 阶段 AH：灯光预设（4 套布光方案） */
  lightPreset: GalleryLightId
  onLightPreset: (id: GalleryLightId) => void
  /** 阶段 AH：特写巡检相机自动环绕 */
  autoOrbit: boolean
  onAutoOrbit: (v: boolean) => void
  /** 阶段 AI：布光方位环角度（度）与自动旋光 */
  lightAz: number
  onLightAz: (v: number) => void
  lightSweep: boolean
  onLightSweep: (v: boolean) => void
  /** 阶段 AJ：拍照模式（隐藏全部 HUD，遮幅 + 水印 + 导出 PNG；P 进入 / ESC 退出） */
  photo: boolean
  onPhoto: (v: boolean) => void
  /** 阶段 AK：拍照画幅（2.35:1 / 16:9 / 1:1） */
  photoAspect: GalleryPhotoAspect
  onPhotoAspect: (a: GalleryPhotoAspect) => void
  /** 阶段 AX：拍照导出像素倍率（1× 画布像素 / 2× 超采样：临时代理像素比 ×2 重渲染一帧再裁剪） */
  photoScale: GalleryPhotoScale
  onPhotoScale: (s: GalleryPhotoScale) => void
  /** 阶段 AY：拍照导出文件格式（png 无损 / jpeg 0.92 / webp 0.92） */
  photoFormat: GalleryPhotoFormat
  onPhotoFormat: (f: GalleryPhotoFormat) => void
  /** 阶段 AL：主光仰角（度，15–80，默认 48 = 原灯位） */
  keyElev: number
  onKeyElev: (v: number) => void
  /** 阶段 AN：主光独立方位偏移（度，-180…180，默认 0 = 跟随方位环） */
  keyAz: number
  onKeyAz: (v: number) => void
  /** 阶段 AQ / AR / AS：当前选中的造型灯（rim / warm / back）与其 3 盏灯单灯独立参数（方位 / 仰角偏移 / 距离倍率 / 强度倍率 / 色温） */
  shaper: GalleryShaperId
  onShaper: (id: GalleryShaperId) => void
  shapers: GalleryShaperTweaks
  onShapers: (next: GalleryShaperTweaks) => void
  /** 阶段 AM：曝光补偿（EV，−2…+2，默认 0 = 基准曝光 0.78） */
  exposure: number
  onExposure: (v: number) => void
  /** 阶段 AO：镜头视场角（垂直 FOV，度，24–72，默认 50 = SceneCanvas 默认相机） */
  fov: number
  onFov: (v: number) => void
  /** 阶段 AP：景深虚化强度（0–1，默认 0 = 关闭；> 0 时焦平面 = 选中展品中心，背景按距离虚化） */
  dof: number
  onDof: (v: number) => void
  /** 阶段 AT：全局白平衡（K，2500–10000 步长 500，默认 6500 = 中性不改色） */
  wb: number
  onWb: (v: number) => void
  /** 阶段 AU：展品聚光强度倍率（%，0–200 步长 10，默认 100 = 阶段 AT 原强度；作用于选中展品的顶光光锥 + 近距点光） */
  accent: number
  onAccent: (v: number) => void
  /** 阶段 AV：展品聚光独立色温（0 = 预设暖白 #fff3da；> 0 为 2500–10000K 步长 500，默认 0；只染近距点光，光锥保持展品主题色） */
  accentTemp: number
  onAccentTemp: (v: number) => void
  /** 阶段 AV：展品聚光独立方位（度，±180° 步长 15°，默认 0 = 阶段 AU 灯位 [0, 6.4, 0.8]；近距点光绕展品本地 Y 轴旋转） */
  accentAz: number
  onAccentAz: (v: number) => void
  /** 阶段 AW：主光阴影柔化（%，0–800 步长 25，默认 100 = PCF radius 1.00 = three 默认；映射主光 gal-key.shadow.radius） */
  shadowSoft: number
  onShadowSoft: (v: number) => void
  /** 阶段 AW：接触硬化（%，0–100 步长 10，默认 0 = 关；> 0 时顶光 gal-top 开启 Cube 接触阴影，shadow.intensity = pct / 100） */
  shadowContact: number
  onShadowContact: (v: number) => void
}

/**
 * 建模展示馆 UI：右侧展品目录 + 底部工艺说明 + 上/下一个（支持 ← → 方向键）
 * 风格与 NASA 展示间（NasaShowroomUI）同源：三段式 framer-motion 入场 + holo 面板。
 * 阶段 AG：新增「◎ 特写巡检」（F 键 / ESC 退出）—— 相机飞近当前展品，
 * 拖拽绕展品旋转 / 滚轮缩放；特写态收起遮挡画面的面板，改用底部一条窄铭牌。
 */
export default function GalleryUI({
  assetId,
  onChange,
  closeup,
  onCloseup,
  lightPreset,
  onLightPreset,
  autoOrbit,
  onAutoOrbit,
  lightAz,
  onLightAz,
  lightSweep,
  onLightSweep,
  photo,
  onPhoto,
  photoAspect,
  onPhotoAspect,
  photoScale,
  onPhotoScale,
  photoFormat,
  onPhotoFormat,
  keyElev,
  onKeyElev,
  keyAz,
  onKeyAz,
  shaper,
  onShaper,
  shapers,
  onShapers,
  exposure,
  onExposure,
  fov,
  onFov,
  dof,
  onDof,
  wb,
  onWb,
  accent,
  onAccent,
  accentTemp,
  onAccentTemp,
  accentAz,
  onAccentAz,
  shadowSoft,
  onShadowSoft,
  shadowContact,
  onShadowContact,
}: GalleryUIProps) {
  const setView = useGame((s) => s.setView)

  const n = GALLERY_ASSETS.length
  const idx = Math.max(
    0,
    GALLERY_ASSETS.findIndex((a) => a.id === assetId),
  )
  const asset = GALLERY_ASSETS[idx]
  const step = (dir: number) => onChange(GALLERY_ASSETS[(idx + dir + n) % n].id)
  /** 自动巡展：每 4.5 s 轮到下一件（点目录 / 点展台 / 按方向键仍可随时接管） */
  const [auto, setAuto] = useState(false)
  /** 场景短片放映厅（阶段 AA）：顶栏按钮或 ?film= 深链打开；默认播合辑 showreel */
  const [playerOpen, setPlayerOpen] = useState(() => !!readFilmParam())
  const [filmId, setFilmId] = useState(() => {
    const p = readFilmParam()
    return isGalleryFilmId(p) ? p : GALLERY_SHOWREEL_ID
  })
  /** 阶段 AK：拍照构图辅助（三分线，仅预览）与导出水印开关（开启时烧录进 PNG） */
  const [photoGrid, setPhotoGrid] = useState(true)
  const [photoWatermark, setPhotoWatermark] = useState(true)
  /** 阶段 AX：2× 超采样导出进行中（等待 EffectComposer 按 2 倍缓冲渲染出新帧；期间禁点导出按钮并显示 ⏳） */
  const [photoExporting, setPhotoExporting] = useState(false)
  /** 拍照遮幅按视口实时计算（与 photoCropRect 导出裁剪同源）；窗口尺寸变化时重算 */
  const [vp, setVp] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1600,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  }))
  useEffect(() => {
    if (!photo) return
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight })
    onResize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [photo])
  const bars = photoBars(vp.w, vp.h, photoAspectRatio(photoAspect))

  /** 阶段 AQ / AR / AS：当前选中造型灯的参数（方位 / 仰角偏移 / 距离倍率 / 强度倍率 / 色温）与不可变更新函数 */
  const shaperTweak = shapers[shaper]
  const shaperMeta = GALLERY_SHAPER_META[shaper]
  const setShaperTweak = (patch: Partial<GalleryShaperTweak>) => onShapers(patchGalleryShaper(shapers, shaper, patch))

  /** 拍照水印第二行（预览与导出 PNG 烧录同源）：阶段 AQ 在 DOF 之后追加当前选中造型灯的摘要；阶段 AT 非 6500K 时追加 ` · WB 4500K`；阶段 AU 聚光非 100% 时末尾追加 ` · ACCENT 150%`；阶段 AV 再由 formatAccentSummary 追加 ` 4500K`（聚光色温）与 ` AZ+30°`（聚光方位）；阶段 AW 末尾由 formatShadowSummary 追加 ` · SHADOW 400%`（柔化非 100%）与 ` · CONTACT 60%`（接触非 0%），两项默认全为空串；阶段 AX 末尾由 formatPhotoScaleTag 追加 ` · SS 2×`（2× 超采样导出，1× 默认空串）；阶段 AY 末尾由 formatPhotoFormatTag 追加 ` · JPG` / ` · WebP`（非 PNG 格式，PNG 默认空串） */
  const watermarkLine2 =
    `${asset.enName} · ${GALLERY_LIGHTS[lightPreset].enName} · AZ ${formatLightAz(lightAz)} · ELEV ${formatKeyElev(keyElev)} · EV ${formatExposure(exposure)} · KAZ ${formatLightAz(keyAz)} · FOV ${formatFov(fov)} · DOF ${formatDof(dof)} · ${formatShaperSummary(lightPreset, shaper, shaperTweak)}${formatWbTag(wb)}${formatAccentSummary(accent, accentAz, accentTemp)}${formatShadowSummary(shadowSoft, shadowContact)}${formatPhotoScaleTag(photoScale)}${formatPhotoFormatTag(photoFormat)}`

  useEffect(() => {
    if (!auto || playerOpen) return
    const timer = window.setTimeout(() => {
      onChange(GALLERY_ASSETS[(idx + 1) % n].id)
    }, 4500)
    return () => window.clearTimeout(timer)
  }, [auto, idx, n, onChange, playerOpen])

  /** 进入特写时停掉自动巡展（每 4.5 s 换展品会打断近距离检查） */
  const toggleCloseup = (v: boolean) => {
    if (v) setAuto(false)
    onCloseup(v)
  }

  /** 阶段 AJ：进入拍照模式时停自动巡展 / 关放映厅；退出不改动特写与灯光状态 */
  const togglePhoto = (v: boolean) => {
    if (v) {
      setAuto(false)
      setPlayerOpen(false)
    }
    onPhoto(v)
  }

  /**
   * 阶段 AJ / AK / AX / AY 拍照导出：读取展示馆 WebGL 画布当前帧（SceneCanvas 为 gallery 恒开 preserveDrawingBuffer），
   * 按当前画幅（2.35:1 / 16:9 / 1:1）居中裁剪绘制到离屏 canvas → toBlob(格式 MIME, 质量) → a[download] 触发下载。
   * 导出图不含任何 HUD / 遮幅 / 构图线；水印开关开启时把右下角水印烧录进导出图（与预览一致）。
   * 阶段 AX：倍率 2×（超采样）时临时 gl.setPixelRatio(原像素比 × 2) → 等 @react-three/postprocessing 的
   * EffectComposer 按 2 倍缓冲重渲染一帧（判据：gl.info.render.frame 前进；N8AO / Bloom / 景深 / 色调映射整条管线
   * 一起以 2 倍分辨率重算）→ 立刻抓帧裁剪 → 同一同步块内恢复像素比（画布尺寸回到导出前）；成片宽高各 × 2。
   * 阶段 AY：导出格式 PNG（无损，默认）/ JPG（0.92）/ WebP（0.92）——决定 toBlob 的 MIME 与质量、文件扩展名、水印尾部标签。
   */
  const exportPhoto = () => {
    if (photoExporting) return
    const source = document.querySelector('canvas')
    if (!source) return
    const ratio = photoAspectRatio(photoAspect)
    const fmt = normalizePhotoFormat(photoFormat)
    const draw = (usedScale: GalleryPhotoScale) => {
      const rect = photoCropRect(source.width, source.height, ratio)
      const out = document.createElement('canvas')
      out.width = rect.w
      out.height = rect.h
      const ctx = out.getContext('2d')
      if (!ctx) return
      ctx.drawImage(source, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h)
      if (photoWatermark) {
        const lay = photoWatermarkLayout(rect.w, rect.h)
        ctx.textAlign = 'right'
        ctx.textBaseline = 'alphabetic'
        ctx.shadowColor = 'rgba(0,0,0,0.85)'
        ctx.shadowBlur = 6
        ctx.fillStyle = 'rgba(255,255,255,0.86)'
        ctx.font = `600 ${lay.line1Size}px Arial, 'Microsoft YaHei', sans-serif`
        ctx.fillText('MOVE MOUNTAIN · BLENDER ATELIER', rect.w - lay.padX, lay.line1Y)
        ctx.fillStyle = 'rgba(255,255,255,0.6)'
        ctx.font = `600 ${lay.line2Size}px Arial, 'Microsoft YaHei', sans-serif`
        ctx.fillText(watermarkLine2, rect.w - lay.padX, lay.line2Y)
      }
      const name = photoFileName(asset.id, lightPreset, lightAz, photoAspect, usedScale, fmt)
      out.toBlob(
        (blob) => {
          if (!blob) return
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = name
          document.body.appendChild(a)
          a.click()
          a.remove()
          window.setTimeout(() => URL.revokeObjectURL(url), 4000)
          ;(
            window as unknown as {
              __galleryPhotoLast?: {
                name: string
                w: number
                h: number
                bytes: number
                aspect: GalleryPhotoAspect
                watermark: boolean
                scale: GalleryPhotoScale
                format: GalleryPhotoFormat
                mime: string
              }
            }
          ).__galleryPhotoLast = {
            name,
            w: rect.w,
            h: rect.h,
            bytes: blob.size,
            aspect: photoAspect,
            watermark: photoWatermark,
            scale: usedScale,
            format: fmt,
            mime: photoFormatMime(fmt),
          }
        },
        photoFormatMime(fmt),
        photoFormatQuality(fmt),
      )
    }
    const scale = normalizePhotoScale(photoScale)
    type RendererHandle = {
      getPixelRatio?: () => number
      setPixelRatio?: (v: number) => void
      info?: { render?: { frame?: number } }
    }
    const gl = (window as unknown as { __r3gl?: RendererHandle }).__r3gl
    if (
      scale === 1 ||
      !gl ||
      typeof gl.getPixelRatio !== 'function' ||
      typeof gl.setPixelRatio !== 'function' ||
      !gl.info?.render ||
      typeof gl.info.render.frame !== 'number'
    ) {
      // 1×（默认）或没有渲染器探针（非 WebGL 环境 / 单测）：直接按当前画布裁剪导出
      draw(scale)
      return
    }
    const getRatio = gl.getPixelRatio.bind(gl)
    const setRatio = gl.setPixelRatio.bind(gl)
    const readFrame = () => gl.info?.render?.frame ?? 0
    const prev = getRatio()
    const startFrame = readFrame()
    setPhotoExporting(true)
    setRatio(prev * scale)
    let tries = 0
    const tick = () => {
      tries += 1
      if (readFrame() <= startFrame && tries < 900) {
        requestAnimationFrame(tick)
        return
      }
      try {
        draw(scale)
      } finally {
        setRatio(prev)
        setPhotoExporting(false)
      }
    }
    requestAnimationFrame(tick)
  }

  // 调试 / 无头验收探针：只读标记当前是否处于特写巡检 / 拍照模式、灯光预设与拍照设置
  useEffect(() => {
    const w = window as unknown as {
      __galleryCloseup?: boolean
      __galleryLight?: GalleryLightId
      __galleryAutoOrbit?: boolean
      __galleryLightAz?: number
      __galleryLightSweep?: boolean
      __galleryPhoto?: boolean
      __galleryPhotoAspect?: GalleryPhotoAspect
      __galleryPhotoScale?: GalleryPhotoScale
      __galleryPhotoFormat?: GalleryPhotoFormat
      __galleryPhotoGrid?: boolean
      __galleryPhotoWatermark?: boolean
      __galleryPhotoLast?: { name: string; w: number; h: number; bytes: number; aspect: GalleryPhotoAspect; watermark: boolean; scale: GalleryPhotoScale; format: GalleryPhotoFormat; mime: string }
      __galleryKeyElev?: number
      __galleryExposure?: number
      __galleryKeyAz?: number
      __galleryFov?: number
      __galleryDof?: number
      __galleryShaper?: GalleryShaperId
      __galleryShapers?: GalleryShaperTweaks
      __galleryWb?: number
      __galleryAccent?: number
      __galleryAccentTemp?: number
      __galleryAccentAz?: number
      __galleryShadowSoft?: number
      __galleryShadowContact?: number
    }
    w.__galleryCloseup = closeup
    w.__galleryLight = lightPreset
    w.__galleryAutoOrbit = autoOrbit
    w.__galleryLightAz = lightAz
    w.__galleryLightSweep = lightSweep
    w.__galleryPhoto = photo
    w.__galleryPhotoAspect = photoAspect
    w.__galleryPhotoScale = photoScale
    w.__galleryPhotoFormat = photoFormat
    w.__galleryPhotoGrid = photoGrid
    w.__galleryPhotoWatermark = photoWatermark
    w.__galleryKeyElev = keyElev
    w.__galleryExposure = exposure
    w.__galleryKeyAz = keyAz
    w.__galleryFov = fov
    w.__galleryDof = dof
    w.__galleryShaper = shaper
    w.__galleryShapers = shapers
    w.__galleryWb = wb
    w.__galleryAccent = accent
    w.__galleryAccentTemp = accentTemp
    w.__galleryAccentAz = accentAz
    w.__galleryShadowSoft = shadowSoft
    w.__galleryShadowContact = shadowContact
    return () => {
      delete w.__galleryCloseup
      delete w.__galleryLight
      delete w.__galleryAutoOrbit
      delete w.__galleryLightAz
      delete w.__galleryLightSweep
      delete w.__galleryPhoto
      delete w.__galleryPhotoAspect
      delete w.__galleryPhotoScale
      delete w.__galleryPhotoFormat
      delete w.__galleryPhotoGrid
      delete w.__galleryPhotoWatermark
      delete w.__galleryPhotoLast
      delete w.__galleryKeyElev
      delete w.__galleryExposure
      delete w.__galleryKeyAz
      delete w.__galleryFov
      delete w.__galleryDof
      delete w.__galleryShaper
      delete w.__galleryShapers
      delete w.__galleryWb
      delete w.__galleryAccent
      delete w.__galleryAccentTemp
      delete w.__galleryAccentAz
      delete w.__galleryShadowSoft
      delete w.__galleryShadowContact
    }
  }, [closeup, lightPreset, autoOrbit, lightAz, lightSweep, photo, photoAspect, photoScale, photoFormat, photoGrid, photoWatermark, keyElev, exposure, keyAz, fov, dof, shaper, shapers, wb, accent, accentTemp, accentAz, shadowSoft, shadowContact])

  // 键盘：← → 切换展品，1–5 直达指定展品，F 切换特写巡检，ESC 退出特写，P 切换拍照模式
  // （本组件仅在 gallery 视图挂载，不会干扰其它视图）
  // 放映厅打开时让出键盘焦点（只保留放映厅自己的 ESC 关闭）
  useEffect(() => {
    /**
     * 阶段 AQ：造型灯快捷键（常规态与拍照态共用，键位与既有键不冲突）——
     *   K 循环切换造型灯（轮廓 → 暖补 → 后轮廓）
     *   N / M 造型灯独立方位 −15° / +15°
     *   Q / E 造型灯仰角偏移 −5°（压低）/ +5°（抬高，阶段 AR）
     *   S / D 造型灯灯位距离 −10%（收近）/ +10%（推远，阶段 AS）
     *   U / I 造型灯强度倍率 −10% / +10%
     *   T / Y 造型灯色温 −500K（更暖）/ +500K（更冷）
     * 命中返回 true（调用方 preventDefault 并 return）。
     */
    const handleShaperKey = (key: string): boolean => {
      const k = key.toLowerCase()
      if (k === 'k') {
        onShaper(nextGalleryShaper(shaper))
        return true
      }
      const cur = shapers[shaper]
      if (k === 'n' || k === 'm') {
        onShapers(patchGalleryShaper(shapers, shaper, { az: stepShaperAz(cur.az, k === 'm' ? 1 : -1) }))
        return true
      }
      if (k === 'q' || k === 'e') {
        onShapers(patchGalleryShaper(shapers, shaper, { elev: stepShaperElev(cur.elev, k === 'e' ? 1 : -1) }))
        return true
      }
      if (k === 's' || k === 'd') {
        onShapers(patchGalleryShaper(shapers, shaper, { dist: stepShaperDist(cur.dist, k === 'd' ? 1 : -1) }))
        return true
      }
      if (k === 'u' || k === 'i') {
        onShapers(patchGalleryShaper(shapers, shaper, { power: stepShaperPower(cur.power, k === 'i' ? 1 : -1) }))
        return true
      }
      if (k === 't' || k === 'y') {
        onShapers(patchGalleryShaper(shapers, shaper, { temp: stepShaperTemp(cur.temp, k === 'y' ? 1 : -1) }))
        return true
      }
      return false
    }
    /**
     * 阶段 AT：全局白平衡快捷键（常规态与拍照态共用）——
     *   R 更暖（−500K，红增蓝减）/ B 更冷（+500K，蓝增红减）
     */
    const handleWbKey = (key: string): boolean => {
      const k = key.toLowerCase()
      if (k === 'r' || k === 'b') {
        onWb(stepGalleryWb(wb, k === 'b' ? 1 : -1))
        return true
      }
      return false
    }
    /**
     * 阶段 AU / AV：展品聚光快捷键（常规态与拍照态共用）——
     *   h 减弱 −10%（点光与顶光光锥一起变暗，0% = 关闭）/ j 增强 +10%（200% 止）
     *   ⇧H / ⇧J（大写）：聚光方位 −15° / +15°（只移动近距点光 gal-accent 绕展品 Y 轴，±180° 回绕）
     *   ⇧R / ⇧B（大写）：聚光色温 −500K 更暖 / +500K 更冷（0 = 预设 #fff3da，首跳 3000K / 6500K）
     * 注意：必须整体排在 handleShaperKey / handleWbKey 之前调用 —— 后两者的 toLowerCase() 会把 ⇧R / ⇧B 截走当成全局白平衡。
     */
    const handleAccentKey = (key: string): boolean => {
      if (key === 'H' || key === 'J') {
        onAccentAz(stepAccentAz(accentAz, key === 'J' ? 1 : -1))
        return true
      }
      if (key === 'R' || key === 'B') {
        onAccentTemp(stepAccentTemp(accentTemp, key === 'B' ? 1 : -1))
        return true
      }
      if (key === 'h' || key === 'j') {
        onAccent(stepAccentPower(accent, key === 'j' ? 1 : -1))
        return true
      }
      return false
    }
    /**
     * 阶段 AW：阴影柔化 / 接触硬化快捷键（常规态与拍照态共用；字母 a / o 此前未被占用，大写 ⇧A / ⇧O 亦不与既有大写组合冲突）——
     *   a 更硬 −25% / o 更柔 +25%（阴影柔化 0–800%，100% = PCF radius 1.00 = three 默认）
     *   ⇧A / ⇧O（大写）：接触硬化 −10% / +10%（0% = 关 = gal-top 不投影，100% = 全浓）
     */
    const handleShadowKey = (key: string): boolean => {
      if (key === 'A' || key === 'O') {
        onShadowContact(stepShadowContact(shadowContact, key === 'O' ? 1 : -1))
        return true
      }
      if (key === 'a' || key === 'o') {
        onShadowSoft(stepShadowSoft(shadowSoft, key === 'o' ? 1 : -1))
        return true
      }
      return false
    }
    const onKey = (e: KeyboardEvent) => {
      if (playerOpen) return
      if (photo) {
        // 拍照模式：ESC / P 退出；G 三分构图线、W 水印、1/2/3 切画幅（2.35:1 / 16:9 / 1:1）、4 切像素倍率（1× / 2× 超采样）、5 切导出格式（PNG / JPG / WebP）
        // 其余快捷键停用，避免误切展品 / 灯光破坏构图
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          e.preventDefault()
          onPhoto(false)
          return
        }
        if (e.key === 'g' || e.key === 'G') {
          e.preventDefault()
          setPhotoGrid((v) => !v)
          return
        }
        if (e.key === 'w' || e.key === 'W') {
          e.preventDefault()
          setPhotoWatermark((v) => !v)
          return
        }
        if (e.key >= '1' && e.key <= '3') {
          const next = GALLERY_PHOTO_ASPECT_ORDER[Number(e.key) - 1]
          if (next) {
            e.preventDefault()
            onPhotoAspect(next)
          }
          return
        }
        if (e.key === '4') {
          // 阶段 AX：4 切换导出像素倍率 1× ↔ 2×（2× 超采样：导出时按 2 倍像素比重渲染一帧再裁剪）
          e.preventDefault()
          onPhotoScale(nextGalleryPhotoScale(photoScale))
          return
        }
        if (e.key === '5') {
          // 阶段 AY：5 循环切换导出格式 PNG → JPG → WebP（PNG 无损；JPG / WebP 质量 0.92）
          e.preventDefault()
          onPhotoFormat(nextGalleryPhotoFormat(photoFormat))
          return
        }
        if (e.key === '-' || e.key === '=') {
          // 阶段 AM：拍照态也能实时调曝光补偿（− / = ±0.5 EV），预览与导出 PNG 同源
          e.preventDefault()
          onExposure(stepExposure(exposure, e.key === '=' ? 1 : -1))
          return
        }
        if (e.key === 'z' || e.key === 'Z' || e.key === 'x' || e.key === 'X') {
          // 阶段 AO：拍照态也能调镜头视场（Z 长焦 −2° / X 广角 +2°），预览与导出 PNG 同源
          e.preventDefault()
          onFov(stepFov(fov, e.key === 'x' || e.key === 'X' ? 1 : -1))
          return
        }
        if (e.key === 'c' || e.key === 'C' || e.key === 'v' || e.key === 'V') {
          // 阶段 AP：拍照态也能调景深虚化（C 减 −0.1 / V 加 +0.1），预览与导出 PNG 同源
          e.preventDefault()
          onDof(stepDof(dof, e.key === 'v' || e.key === 'V' ? 1 : -1))
          return
        }
        if (handleAccentKey(e.key)) {
          // 阶段 AU / AV：拍照态也能调展品聚光（h/j 强度、⇧H/⇧J 方位、⇧R/⇧B 色温），预览与导出 PNG 同源；须排在造型灯 / 白平衡之前
          e.preventDefault()
          return
        }
        if (handleShadowKey(e.key)) {
          // 阶段 AW：拍照态也能调阴影（a 更硬 / o 更柔 ±25%、⇧A/⇧O 接触硬化 ±10%），预览与导出 PNG 同源
          e.preventDefault()
          return
        }
        if (handleShaperKey(e.key)) {
          // 阶段 AQ / AR / AS：拍照态也能调造型灯（K 切换 / N M 方位 / Q E 仰角 / S D 距离 / U I 强度 / T Y 色温），预览与导出 PNG 同源
          e.preventDefault()
          return
        }
        if (handleWbKey(e.key)) {
          // 阶段 AT：拍照态也能调全局白平衡（R 更暖 −500K / B 更冷 +500K），预览与导出 PNG 同源
          e.preventDefault()
        }
        return
      }
      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault()
        setAuto(false)
        setPlayerOpen(false)
        onPhoto(true)
        return
      }
      if (e.key === 'Escape') {
        if (closeup) {
          e.preventDefault()
          onCloseup(false)
        }
        return
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault()
        if (closeup) onCloseup(false)
        else {
          setAuto(false)
          onCloseup(true)
        }
        return
      }
      if (e.key === 'l' || e.key === 'L') {
        e.preventDefault()
        onLightPreset(nextGalleryLight(lightPreset))
        return
      }
      if (e.key === '[' || e.key === ']') {
        e.preventDefault()
        onLightAz(stepLightAz(lightAz, e.key === ']' ? 1 : -1))
        return
      }
      if (e.key === ',' || e.key === '.') {
        // 阶段 AL：主光仰角 −/＋ 5°（15°–80° 钳制）
        e.preventDefault()
        onKeyElev(stepKeyElev(keyElev, e.key === '.' ? 1 : -1))
        return
      }
      if (e.key === '-' || e.key === '=') {
        // 阶段 AM：曝光补偿 −/＋ 0.5 EV（−2…+2 钳制）
        e.preventDefault()
        onExposure(stepExposure(exposure, e.key === '=' ? 1 : -1))
        return
      }
      if (e.key === ';' || e.key === "'") {
        // 阶段 AN：主光独立方位偏移 −/＋ 15°（只转主光，±180° 回绕）
        e.preventDefault()
        onKeyAz(stepKeyAz(keyAz, e.key === "'" ? 1 : -1))
        return
      }
      if (e.key === 'z' || e.key === 'Z' || e.key === 'x' || e.key === 'X') {
        // 阶段 AO：镜头视场角 —— Z 长焦（FOV −2°，视角收窄）/ X 广角（FOV +2°，视角放宽）
        e.preventDefault()
        onFov(stepFov(fov, e.key === 'x' || e.key === 'X' ? 1 : -1))
        return
      }
      if (e.key === 'c' || e.key === 'C' || e.key === 'v' || e.key === 'V') {
        // 阶段 AP：景深虚化 —— C 更浅（−0.1，景深更浅、背景更虚）/ V 更深（+0.1，0 = 关闭）
        e.preventDefault()
        onDof(stepDof(dof, e.key === 'v' || e.key === 'V' ? 1 : -1))
        return
      }
      if (handleAccentKey(e.key)) {
        // 阶段 AU / AV：展品聚光 —— h/j 强度（−10% / +10%，0–200%）、⇧H/⇧J 方位（∓15°）、⇧R/⇧B 色温（∓500K）；须排在造型灯 / 白平衡之前
        e.preventDefault()
        return
      }
      if (handleShadowKey(e.key)) {
        // 阶段 AW：阴影 —— a/o 柔化（−25% 更硬 / +25% 更柔，0–800%）、⇧A/⇧O 接触硬化（−10% / +10%，0–100%）
        e.preventDefault()
        return
      }
      if (handleShaperKey(e.key)) {
        // 阶段 AQ / AR / AS：造型灯 —— K 切换 / N M 方位 / Q E 仰角 / S D 距离 / U I 强度 / T Y 色温
        e.preventDefault()
        return
      }
      if (handleWbKey(e.key)) {
        // 阶段 AT：全局白平衡 —— R 更暖（−500K）/ B 更冷（+500K）
        e.preventDefault()
        return
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        const dir = e.key === 'ArrowRight' ? 1 : -1
        onChange(GALLERY_ASSETS[(idx + dir + n) % n].id)
        return
      }
      if (e.key >= '1' && e.key <= '9') {
        const i = Number(e.key) - 1
        if (i < n) {
          e.preventDefault()
          onChange(GALLERY_ASSETS[i].id)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [idx, n, onChange, playerOpen, photo, onPhoto, onPhotoAspect, photoScale, onPhotoScale, photoFormat, onPhotoFormat, closeup, onCloseup, lightPreset, onLightPreset, lightAz, onLightAz, keyElev, onKeyElev, keyAz, onKeyAz, shaper, onShaper, shapers, onShapers, exposure, onExposure, fov, onFov, dof, onDof, wb, onWb, accent, onAccent, accentTemp, onAccentTemp, accentAz, onAccentAz, shadowSoft, onShadowSoft, shadowContact, onShadowContact])

  return (
    <>
      {photo ? (
        <>
          {/* 阶段 AK：拍照模式 2.0 —— 隐藏全部 HUD；按画幅实时计算四边遮幅（与导出同源）+ 三分构图线 + 水印 + 底部控制条 */}
          <div data-testid="gallery-photo-frame" className="pointer-events-none absolute inset-0 z-30">
            <div
              data-testid="gallery-photo-bar-top"
              className="absolute top-0 left-0 right-0 bg-black"
              style={{ height: bars.top }}
            />
            <div
              data-testid="gallery-photo-bar-bottom"
              className="absolute bottom-0 left-0 right-0 bg-black"
              style={{ height: bars.bottom }}
            />
            <div
              data-testid="gallery-photo-bar-left"
              className="absolute left-0 top-0 bottom-0 bg-black"
              style={{ width: bars.left }}
            />
            <div
              data-testid="gallery-photo-bar-right"
              className="absolute right-0 top-0 bottom-0 bg-black"
              style={{ width: bars.right }}
            />
            {photoGrid && (
              <div
                data-testid="gallery-photo-grid"
                className="absolute"
                style={{ left: bars.crop.x, top: bars.crop.y, width: bars.crop.w, height: bars.crop.h }}
              >
                <span
                  data-testid="gallery-photo-grid-v1"
                  className="absolute top-0 bottom-0 w-px bg-white/25"
                  style={{ left: '33.3333%' }}
                />
                <span
                  data-testid="gallery-photo-grid-v2"
                  className="absolute top-0 bottom-0 w-px bg-white/25"
                  style={{ left: '66.6667%' }}
                />
                <span
                  data-testid="gallery-photo-grid-h1"
                  className="absolute left-0 right-0 h-px bg-white/25"
                  style={{ top: '33.3333%' }}
                />
                <span
                  data-testid="gallery-photo-grid-h2"
                  className="absolute left-0 right-0 h-px bg-white/25"
                  style={{ top: '66.6667%' }}
                />
              </div>
            )}
            {photoWatermark && (
              // 2.35:1 时下黑边 109px 足够高；16:9 / 1:1 下黑边为 0，水印抬高到导出控制条上方，避免遮挡预览
              <div
                data-testid="gallery-photo-watermark"
                className="absolute text-right"
                style={{ right: bars.right + 28, bottom: Math.max(bars.bottom + 14, 70) }}
              >
                <div
                  className="text-xs tracking-[0.42em] text-white/85"
                  style={{ textShadow: '0 0 10px rgba(0,0,0,0.9)' }}
                >
                  MOVE MOUNTAIN · BLENDER ATELIER
                </div>
                <div className="text-xs tracking-[0.3em] text-white/55 mt-0.5">
                  {watermarkLine2}
                </div>
              </div>
            )}
          </div>
          <div className="absolute bottom-0 left-0 right-0 z-40 flex justify-center px-3 pb-3">
            <div className="holo-panel holo-panel-gold flex max-w-full min-w-0 items-center gap-2 px-3 py-2">
              <span className="shrink-0 text-xs tracking-[0.24em] text-gold-2 whitespace-nowrap">◉ 拍照模式 · PHOTO</span>
              {GALLERY_PHOTO_ASPECT_ORDER.map((a, i) => {
                const on = photoAspect === a
                return (
                  <button
                    key={a}
                    onClick={() => onPhotoAspect(a)}
                    title={`画幅 ${GALLERY_PHOTO_ASPECT_LABELS[a]}（快捷键 ${i + 1}）—— 预览遮幅与导出裁剪同源`}
                    data-testid={`gallery-photo-aspect-${a}`}
                    data-active={on ? 'true' : 'false'}
                    aria-pressed={on}
                    className={`holo-btn shrink-0 rounded px-2.5 py-1.5 text-xs whitespace-nowrap ${on ? 'holo-btn-gold text-gold-2' : ''}`}
                  >
                    {GALLERY_PHOTO_ASPECT_LABELS[a]}
                  </button>
                )
              })}
              <button
                onClick={() => onPhotoScale(nextGalleryPhotoScale(photoScale))}
                title={`导出像素倍率 ${GALLERY_PHOTO_SCALE_LABELS[photoScale]}（快捷键 4）—— 1× = 画布像素直接裁剪；2× 超采样 = 导出时临时把渲染器像素比 ×2 重新渲染一帧（宽高各 ×2，N8AO / Bloom / 景深一起以 2 倍分辨率重算），文件名追加 -2x，水印追加 SS 2×`}
                data-testid="gallery-photo-scale"
                data-active={photoScale === 2 ? 'true' : 'false'}
                aria-pressed={photoScale === 2}
                className={`holo-btn shrink-0 rounded px-2.5 py-1.5 text-xs whitespace-nowrap ${photoScale === 2 ? 'holo-btn-gold text-gold-2' : ''}`}
              >
                ⬆ 超采样 {GALLERY_PHOTO_SCALE_LABELS[photoScale]}
              </button>
              <button
                onClick={() => onPhotoFormat(nextGalleryPhotoFormat(photoFormat))}
                title={`导出文件格式 ${GALLERY_PHOTO_FORMAT_LABELS[photoFormat]}（快捷键 5）—— PNG 无损（默认）；JPG / WebP 以质量 0.92 有损压缩（文件小得多，便于分享），文件名扩展名改为 .jpg / .webp，水印末尾追加 · JPG / · WebP`}
                data-testid="gallery-photo-format"
                data-active={photoFormat !== 'png' ? 'true' : 'false'}
                aria-pressed={photoFormat !== 'png'}
                className={`holo-btn shrink-0 rounded px-2.5 py-1.5 text-xs whitespace-nowrap ${photoFormat !== 'png' ? 'holo-btn-gold text-gold-2' : ''}`}
              >
                ◫ 格式 {GALLERY_PHOTO_FORMAT_LABELS[photoFormat]}
              </button>
              <button
                onClick={() => setPhotoGrid((v) => !v)}
                title="三分构图辅助线（仅预览，不会进入导出图；快捷键 G）"
                data-testid="gallery-photo-grid-toggle"
                data-active={photoGrid ? 'true' : 'false'}
                aria-pressed={photoGrid}
                className={`holo-btn shrink-0 rounded px-2.5 py-1.5 text-xs whitespace-nowrap ${photoGrid ? 'holo-btn-gold text-gold-2' : ''}`}
              >
                ⊞ 三分线
              </button>
              <button
                onClick={() => setPhotoWatermark((v) => !v)}
                title="水印开关：开启时预览右下角显示水印并烧录进导出的 PNG；关闭则导出纯画面（快捷键 W）"
                data-testid="gallery-photo-watermark-toggle"
                data-active={photoWatermark ? 'true' : 'false'}
                aria-pressed={photoWatermark}
                className={`holo-btn shrink-0 rounded px-2.5 py-1.5 text-xs whitespace-nowrap ${photoWatermark ? 'holo-btn-gold text-gold-2' : ''}`}
              >
                ◈ 水印 {photoWatermark ? '开' : '关'}
              </button>
              <span className="hidden xl:block min-w-0 flex-1 truncate text-right text-xs text-ink-faint tracking-wider" title="G 构图线 · W 水印 · 1/2/3 画幅 · 4 超采样 · 5 格式 · - = 曝光 · R B 白平衡 · Z X 视场 · C V 景深 · H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温 · A O 柔化 · ⇧A ⇧O 接触 · K 造型 · N M / Q E / S D / U I / T Y">
                G 构图线 · W 水印 · 1/2/3 画幅 · 4 超采样 · 5 格式 · - = 曝光 · R B 白平衡 · Z X 视场 · C V 景深 · H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温 · A O 柔化 · ⇧A ⇧O 接触 · K 造型 · N M / Q E / S D / U I / T Y
              </span>
              <button
                onClick={exportPhoto}
                disabled={photoExporting}
                title={
                  photoScale === 2
                    ? `把当前画面按 ${GALLERY_PHOTO_ASPECT_LABELS[photoAspect]} 居中裁剪、以 2× 超采样（宽高各 ×2）重新渲染一帧后导出为 ${GALLERY_PHOTO_FORMAT_LABELS[photoFormat]}（不含任何 HUD / 遮幅 / 构图线），下载到本机`
                    : `把当前画面按 ${GALLERY_PHOTO_ASPECT_LABELS[photoAspect]} 居中裁剪导出为 ${GALLERY_PHOTO_FORMAT_LABELS[photoFormat]}（不含任何 HUD / 遮幅 / 构图线），下载到本机`
                }
                data-testid="gallery-photo-export"
                data-exporting={photoExporting ? 'true' : 'false'}
                className={`holo-btn holo-btn-gold shrink-0 rounded px-3 py-1.5 text-xs whitespace-nowrap ${photoExporting ? 'opacity-70' : ''}`}
              >
                {photoExporting
                  ? '⏳ 2× 渲染中…'
                  : `⬇ 导出 ${GALLERY_PHOTO_FORMAT_LABELS[photoFormat]} · ${GALLERY_PHOTO_ASPECT_LABELS[photoAspect]}${photoScale === 2 ? ' · 2×' : ''}`}
              </button>
              <button
                onClick={() => togglePhoto(false)}
                title="退出拍照模式，恢复展示馆界面（ESC / P）"
                data-testid="gallery-photo-exit"
                className="holo-btn shrink-0 rounded px-3 py-1.5 text-xs whitespace-nowrap"
              >
                ✕ 退出拍照 · ESC
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
      {/* 顶栏：标题 + 返回 / 切换其它展示空间 */}
      <motion.div
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5 }}
        className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-4 pt-3"
      >
        <div className="holo-panel holo-corner scanlines px-4 py-2">
          {closeup ? (
            <>
              <div className="holo-title text-accent">◉ 特写巡检 · CLOSE-UP INSPECTION</div>
              <div className="text-[13px] font-bold tracking-[0.2em] text-white mt-0.5">
                {asset.name} · <span style={{ color: asset.color }}>{asset.enName}</span>
              </div>
              <div className="text-xs text-ink-muted tracking-widest mt-0.5">
                DRAG / PINCH TO ORBIT · SCROLL ZOOM · DBL-CLICK RESET · [ ] DIR · , . ELEV · ; ' KAZ · - = EV · R B WB · Z X FOV · C V DOF · H J ACCENT · ⇧H ⇧J AZ · ⇧R ⇧B TEMP · A O SHADOW · ⇧A ⇧O CONTACT · K SHAPE N M / Q E / S D / U I / T Y · L LIGHT · P PHOTO · F / ESC EXIT
              </div>
            </>
          ) : (
            <>
              <div className="holo-title">BLENDER ATELIER · 建模展示馆</div>
              <div className="text-[13px] font-bold tracking-[0.2em] text-white mt-0.5">
                手工硬表面建模 · Blender 5.3 无头管线
              </div>
              <div className="text-xs text-ink-muted tracking-widest mt-0.5">
                CLICK / 1–5 · DRAG TO ORBIT · SCROLL ZOOM · F CLOSE-UP · L LIGHT · [ ] DIR · , . ELEV · R B WB · H J ACCENT · ⇧H ⇧J AZ · ⇧R ⇧B TEMP · A O SHADOW · ⇧A ⇧O CONTACT · P PHOTO
              </div>
            </>
          )}
        </div>
        <div className="flex gap-2">
          {closeup ? (
            <>
              <button
                onClick={() => togglePhoto(true)}
                title="拍照模式：隐藏全部界面，按画幅显示遮幅 + 三分构图线，可导出无界面 PNG（快捷键 P）"
                data-testid="gallery-photo-toggle"
                className="holo-btn rounded px-4 py-2 text-xs tracking-[0.2em]"
              >
                ◎ 拍照模式
              </button>
              <button
                onClick={() => toggleCloseup(false)}
                title="退出特写巡检，相机平滑回到全景机位（ESC / F）"
                data-testid="gallery-closeup-exit"
                className="holo-btn holo-btn-gold rounded px-4 py-2 text-xs tracking-[0.2em]"
              >
                ✕ 退出特写 · ESC
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => togglePhoto(true)}
                title="拍照模式：隐藏全部界面，按画幅显示遮幅 + 三分构图线，可导出无界面 PNG（快捷键 P）"
                data-testid="gallery-photo-toggle"
                className="holo-btn rounded px-4 py-2 text-xs tracking-[0.2em]"
              >
                ◎ 拍照模式
              </button>
              <button
                onClick={() => toggleCloseup(true)}
                title="特写巡检：相机飞近当前展品，拖拽绕展品旋转 / 滚轮缩放（快捷键 F）"
                data-testid="gallery-closeup-toggle"
                className="holo-btn rounded px-4 py-2 text-xs tracking-[0.2em]"
              >
                ◎ 特写巡检
              </button>
              <button
                onClick={() => {
                  toggleCloseup(false)
                  setPlayerOpen(true)
                }}
                title="放映厅：场景合辑 + 5 条单场景短片（含配乐 / 音效）"
                data-testid="gallery-open-player"
                className="holo-btn holo-btn-gold rounded px-4 py-2 text-xs tracking-[0.2em]"
              >
                ▶ 场景短片
              </button>
              <button
                onClick={() => setAuto((v) => !v)}
                title="每 4.5 秒自动轮到下一件展品"
                className={`holo-btn rounded px-4 py-2 text-xs tracking-[0.2em] ${auto ? 'active text-gold-2' : ''}`}
              >
                {auto ? '⏸ 停止巡展' : '▶ 自动巡展'}
              </button>
              <button
                onClick={() => setView('showroom')}
                className="holo-btn rounded px-4 py-2 text-xs tracking-[0.2em]"
              >
                ◈ 建筑展示间
              </button>
              <button
                onClick={() => setView('nasa')}
                className="holo-btn rounded px-4 py-2 text-xs tracking-[0.2em]"
              >
                ✦ NASA 资产
              </button>
              <button
                onClick={() => setView('game')}
                className="holo-btn holo-btn-gold rounded px-4 py-2 text-xs tracking-[0.3em]"
              >
                ← 返回游戏
              </button>
            </>
          )}
        </div>
      </motion.div>

      {/* 灯光预设（阶段 AH）：4 组布光方案芯片，宽景与特写都可用（L 键循环）。
          注意选中态用 holo-btn-gold 而不是 active class —— 目录项 / 放映厅检查脚本靠 .holo-btn.active 识别当前展品 */}
      <div
        data-testid="gallery-light-panel"
        className={`absolute left-5 z-20 holo-panel holo-corner scanlines flex flex-col items-stretch gap-1.5 px-2.5 py-1.5 ${
          closeup ? 'top-[148px]' : 'top-[104px]'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">灯光 · LIGHT</span>
          {GALLERY_LIGHT_ORDER.map((id) => {
            const p = GALLERY_LIGHTS[id]
            const on = lightPreset === id
            return (
              <button
                key={id}
                onClick={() => onLightPreset(id)}
                title={`${p.name} ${p.enName} — ${p.hint}（快捷键 L 循环）`}
                data-testid={`gallery-light-${id}`}
                data-active={on ? 'true' : 'false'}
                aria-pressed={on}
                className={`holo-btn rounded px-2 py-1 text-xs tracking-[0.18em] ${on ? 'holo-btn-gold text-gold-2' : ''}`}
              >
                {p.name}
              </button>
            )
          })}
        </div>
        {/* 阶段 AI：布光方位环 —— 主光 / 轮廓 / 补光灯组绕场地 Y 轴旋转（模拟转动反光板） */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">◐ 布光方位</span>
          <button
            onClick={() => onLightAz(stepLightAz(lightAz, -1))}
            title="灯组逆时针转 15°（快捷键 [）"
            data-testid="gallery-light-az-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => onLightAz(0)}
            title="点击复位到 0°（阶段 AH 原灯位）"
            data-testid="gallery-light-az-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[58px] text-center text-gold-2"
          >
            {formatLightAz(lightAz)}
          </button>
          <button
            onClick={() => onLightAz(stepLightAz(lightAz, 1))}
            title="灯组顺时针转 15°（快捷键 ]）"
            data-testid="gallery-light-az-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <button
            onClick={() => onLightSweep(!lightSweep)}
            title="自动旋光：灯组持续缓慢绕场旋转，让金属高光扫过展品（再点停止并回到设定角度）"
            data-testid="gallery-light-sweep"
            data-active={lightSweep ? 'true' : 'false'}
            aria-pressed={lightSweep}
            className={`holo-btn rounded px-2 py-0.5 text-xs leading-none ml-1 whitespace-nowrap ${lightSweep ? 'holo-btn-gold text-gold-2' : ''}`}
          >
            {lightSweep ? '⏸ 停止旋光' : '↻ 自动旋光'}
          </button>
        </div>
        {/* 阶段 AL：主光仰角 —— 单灯独立高度控制（只移动 gal-key，沿 17.5 m 半径球面抬升 / 压低） */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">☀ 主光仰角</span>
          <button
            onClick={() => onKeyElev(stepKeyElev(keyElev, -1))}
            title="主光压低 5°：更侧更低、掠射长影（快捷键 ,）"
            data-testid="gallery-key-elev-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => onKeyElev(GALLERY_KEY_ELEV_DEFAULT)}
            title="点击复位主光到默认仰角 48°（阶段 AH / AI 原灯位 [7.5, 13, 9]）"
            data-testid="gallery-key-elev-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[58px] text-center text-gold-2"
          >
            {formatKeyElev(keyElev)}
          </button>
          <button
            onClick={() => onKeyElev(stepKeyElev(keyElev, 1))}
            title="主光抬高 5°：更接近顶光、阴影更短更俯（快捷键 .）"
            data-testid="gallery-key-elev-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span className="text-xs text-ink-faint tracking-wider ml-1">15°–80° · 单灯</span>
        </div>
        {/* 阶段 AN：主光独立方位偏移 —— 只转主光（其余 3 盏造型灯仍随方位环整组旋转） */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">☀ 主光方位</span>
          <button
            onClick={() => onKeyAz(stepKeyAz(keyAz, -1))}
            title="主光独立逆时针 −15°（相对灯组方位环；其余灯不动；快捷键 ;）"
            data-testid="gallery-key-az-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => onKeyAz(GALLERY_KEY_AZ_DEFAULT)}
            title="点击复位主光独立偏移到 0°（主光重新跟随灯组方位环）"
            data-testid="gallery-key-az-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[58px] text-center text-gold-2"
          >
            {formatLightAz(keyAz)}
          </button>
          <button
            onClick={() => onKeyAz(stepKeyAz(keyAz, 1))}
            title="主光独立顺时针 +15°（相对灯组方位环；其余灯不动；快捷键 '）"
            data-testid="gallery-key-az-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span className="text-xs text-ink-faint tracking-wider ml-1">±180° · 独立</span>
        </div>
        {/* 阶段 AM：曝光补偿 —— 渲染器曝光 = 0.78 × 2^EV，实时作用于画布预览与导出 PNG */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">◉ 曝光补偿</span>
          <button
            onClick={() => onExposure(stepExposure(exposure, -1))}
            title="曝光 −0.5 EV：更暗（每 −1 EV 亮度减半；快捷键 -）"
            data-testid="gallery-exposure-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => onExposure(GALLERY_EXPOSURE_DEFAULT)}
            title="点击复位曝光到 0.0 EV（基准曝光 0.78 = 阶段 AH–AL 默认画面）"
            data-testid="gallery-exposure-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[72px] text-center text-gold-2"
          >
            {formatExposure(exposure)} EV
          </button>
          <button
            onClick={() => onExposure(stepExposure(exposure, 1))}
            title="曝光 +0.5 EV：更亮（每 +1 EV 亮度翻倍；快捷键 =）"
            data-testid="gallery-exposure-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span className="text-xs text-ink-faint tracking-wider ml-1">−2…+2 EV</span>
        </div>
        {/* 阶段 AT：全局白平衡 —— 6 盏灯整体色温偏移（2500–10000K 步长 500；6500K = 中性不改色，等效相机白平衡推拉） */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">◑ 白平衡</span>
          <button
            onClick={() => onWb(stepGalleryWb(wb, -1))}
            title={`全局白平衡 −500K（更暖：红增蓝减；${GALLERY_WB_MIN}K 止；快捷键 R）`}
            data-testid="gallery-wb-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => onWb(GALLERY_WB_DEFAULT)}
            title="点击复位全局白平衡到 6500K（中性：6 盏灯恢复预设原色）"
            data-testid="gallery-wb-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[64px] text-center text-gold-2"
          >
            {formatGalleryWb(wb)}
          </button>
          <button
            onClick={() => onWb(stepGalleryWb(wb, 1))}
            title={`全局白平衡 +500K（更冷：蓝增红减；${GALLERY_WB_MAX}K 止；快捷键 B）`}
            data-testid="gallery-wb-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span
            className="text-xs text-ink-faint tracking-wider ml-1"
            data-testid="gallery-wb-label"
            title="冷暖档位：6500K 中性 / 低于 6500K 偏暖（等效钨丝灯）/ 高于 6500K 偏冷（等效阴天）；作用于全部 6 盏灯（ambient / key / rim / top / warm / back），亮度归一不改曝光"
          >
            {wbToneLabel(wb)}
          </span>
        </div>
        {/* 阶段 AO：镜头视场角（FOV）—— 透视相机垂直视场角，数值越大越广角、越小越长焦；实时作用于画布与拍照导出 */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">◎ 镜头视场</span>
          <button
            onClick={() => onFov(stepFov(fov, -1))}
            title="镜头视场 −2°：视角收窄、长焦拉近（空间压缩感；快捷键 Z）"
            data-testid="gallery-fov-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => onFov(GALLERY_FOV_DEFAULT)}
            title="点击复位镜头视场到 50°（SceneCanvas 默认相机 FOV，全画幅等效 ≈26mm）"
            data-testid="gallery-fov-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[58px] text-center text-gold-2"
          >
            {formatFov(fov)}
          </button>
          <button
            onClick={() => onFov(stepFov(fov, 1))}
            title="镜头视场 +2°：视角放宽、广角透视（近大远小更夸张；快捷键 X）"
            data-testid="gallery-fov-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span className="text-xs text-ink-faint tracking-wider ml-1" data-testid="gallery-fov-focal" title="全画幅 35mm 等效焦距（按 24 mm 片门高：f = 12 / tan(FOV / 2)）">
            {formatFocal35(fov)}
          </span>
        </div>
        {/* 阶段 AP：景深虚化（DoF）—— 后期 DepthOfFieldEffect；焦平面自动对焦到选中展品中心，离焦的背景 / 前景按距离虚化 */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">◐ 景深虚化</span>
          <button
            onClick={() => onDof(stepDof(dof, -1))}
            title="景深 −0.1：虚化减弱（0.0 = 关闭，画面与阶段 AO 一致；快捷键 C）"
            data-testid="gallery-dof-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => onDof(GALLERY_DOF_DEFAULT)}
            title="点击复位景深到 0.0（关闭景深，卸载 DepthOfField）"
            data-testid="gallery-dof-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[58px] text-center text-gold-2"
          >
            {formatDof(dof)}
          </button>
          <button
            onClick={() => onDof(stepDof(dof, 1))}
            title="景深 +0.1：背景虚化更强（焦平面 = 选中展品中心；快捷键 V）"
            data-testid="gallery-dof-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span className="text-xs text-ink-faint tracking-wider ml-1" data-testid="gallery-dof-label" title="景深档位：关 / 弱（0.1–0.3）/ 中（0.4–0.7）/ 强（0.8–1.0）；焦平面自动对焦到选中展品中心">
            {dofLabel(dof)}
          </span>
        </div>
        {/* 阶段 AU：展品聚光 —— 选中展品专属顶光光锥 + 近距暖白点光（gal-accent）的强度倍率（0–200% 步长 10%，100% = 阶段 AT 原强度；0% = 关） */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">✦ 展品聚光</span>
          <button
            onClick={() => onAccent(stepAccentPower(accent, -1))}
            title={`展品聚光 −10%：选中展品的顶光光锥与近距点光一起变暗（${GALLERY_ACCENT_MIN}% = 关闭；快捷键 H）`}
            data-testid="gallery-accent-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => onAccent(GALLERY_ACCENT_DEFAULT)}
            title="点击复位展品聚光到 100%（阶段 AT 原强度：点光 18 / 光锥 0.15）"
            data-testid="gallery-accent-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[58px] text-center text-gold-2"
          >
            {formatAccentPower(accent)}
          </button>
          <button
            onClick={() => onAccent(stepAccentPower(accent, 1))}
            title={`展品聚光 +10%：选中展品更突出（点光 / 光锥同步增强；${GALLERY_ACCENT_MAX}% 止；快捷键 J）`}
            data-testid="gallery-accent-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span
            className="text-xs text-ink-faint tracking-wider ml-1"
            data-testid="gallery-accent-label"
            title={`聚光档位：关（0%）/ 弱（10–60%）/ 标准（70–140%）/ 强（150–200%）；作用于选中展品的顶光光锥 + 近距点光 gal-accent（点光色同受白平衡染色），随选中展品移动`}
          >
            {accentPowerLabel(accent)}
          </span>
        </div>
        {/* 阶段 AV：聚光色温 —— 0 = 预设暖白 #fff3da；2500–10000K 步长 500（⇧R 更暖 / ⇧B 更冷，首跳 3000K / 6500K）；只染近距点光 gal-accent（再叠全局白平衡），顶光光锥保持展品主题色 */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">✦ 聚光色温</span>
          <button
            onClick={() => onAccentTemp(stepAccentTemp(accentTemp, -1))}
            title={`聚光色温 −500K（更暖更黄；${GALLERY_ACCENT_TEMP_MIN}K 止；快捷键 ⇧R）；从预设首跳 3000K`}
            data-testid="gallery-accent-temp-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => onAccentTemp(GALLERY_ACCENT_TEMP_DEFAULT)}
            title="点击复位聚光色温到预设暖白 #fff3da（再叠全局白平衡；独立于造型灯色温）"
            data-testid="gallery-accent-temp-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[64px] text-center text-gold-2"
          >
            {formatAccentTemp(accentTemp)}
          </button>
          <button
            onClick={() => onAccentTemp(stepAccentTemp(accentTemp, 1))}
            title={`聚光色温 +500K（更冷更蓝；${GALLERY_ACCENT_TEMP_MAX}K 止；快捷键 ⇧B）；从预设首跳 6500K`}
            data-testid="gallery-accent-temp-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span className="text-xs text-ink-faint tracking-wider ml-1">
            {GALLERY_ACCENT_TEMP_MIN}–{GALLERY_ACCENT_TEMP_MAX}K
          </span>
        </div>
        {/* 阶段 AV：聚光方位 —— 近距点光 gal-accent 绕展品本地 Y 轴 ±180° 步长 15°（0° = 阶段 AU 灯位 [0, 6.4, 0.8]；⇧H 逆时针 / ⇧J 顺时针）；顶光光锥在轴心不随方位动 */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">✦ 聚光方位</span>
          <button
            onClick={() => onAccentAz(stepAccentAz(accentAz, -1))}
            title="聚光方位 −15°（近距点光绕展品逆时针；±180° 回绕；快捷键 ⇧H）"
            data-testid="gallery-accent-az-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => onAccentAz(GALLERY_ACCENT_AZ_DEFAULT)}
            title="点击复位聚光方位到 0°（点光灯位回到展品正前上方 [0, 6.4, 0.8]）"
            data-testid="gallery-accent-az-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[58px] text-center text-gold-2"
          >
            {formatAccentAz(accentAz)}
          </button>
          <button
            onClick={() => onAccentAz(stepAccentAz(accentAz, 1))}
            title="聚光方位 +15°（近距点光绕展品顺时针；±180° 回绕；快捷键 ⇧J）"
            data-testid="gallery-accent-az-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span className="text-xs text-ink-faint tracking-wider ml-1">±180°</span>
        </div>
        {/* 阶段 AW：阴影柔化 —— 主光 gal-key 的 PCF 阴影采样半径 radius = 1 × soft / 100（0% 硬边；100% = 1.00 three 默认；800% = 8.00 极软）；只写 uniform（shadow.radius），不重建 shadow map、不重编译材质 */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">✦ 阴影柔化</span>
          <button
            onClick={() => onShadowSoft(stepShadowSoft(shadowSoft, -1))}
            title={`阴影柔化 −25%（半影更窄更硬；${GALLERY_SHADOW_SOFT_MIN}% = 硬边止；快捷键 a）；只改主光 gal-key 的 PCF 采样半径 radius = soft / 100`}
            data-testid="gallery-shadow-soft-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => onShadowSoft(GALLERY_SHADOW_SOFT_DEFAULT)}
            title="点击复位阴影柔化到 100%（= PCF radius 1.00 = three 默认 = 阶段 AV 观感）"
            data-testid="gallery-shadow-soft-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[58px] text-center text-gold-2"
          >
            {formatShadowSoft(shadowSoft)}
          </button>
          <button
            onClick={() => onShadowSoft(stepShadowSoft(shadowSoft, 1))}
            title={`阴影柔化 +25%（半影更宽更软；${GALLERY_SHADOW_SOFT_MAX}% 止；快捷键 o）；1 radius ≈ 1 shadow texel ≈ 8.8 mm（2048² / 18 m）`}
            data-testid="gallery-shadow-soft-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span
            className="text-xs text-ink-faint tracking-wider ml-1"
            data-testid="gallery-shadow-soft-label"
            title="阴影档位：硬边（0%）/ 偏硬（25–75%）/ 默认（100%）/ 柔和（125–800%）；作用于主光 gal-key 的投影（展台 / 展品落在亮面处的半影最明显，特写里看展品自阴影）"
          >
            {shadowSoftLabel(shadowSoft)}
          </span>
        </div>
        {/* 阶段 AW：接触硬化 —— 顶光 gal-top（[0, 8.5, 0]）作为第二投影源：contact > 0 时 castShadow（Cube 1024²、PCF radius 2），shadow.intensity = contact / 100；贴地硬接触暗部 + 主光软阴影 = 接触硬化近似 */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">✦ 接触硬化</span>
          <button
            onClick={() => onShadowContact(stepShadowContact(shadowContact, -1))}
            title={`接触硬化 −10%（顶光接触阴影更淡；${GALLERY_CONTACT_MIN}% = 关；快捷键 ⇧A）`}
            data-testid="gallery-shadow-contact-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => onShadowContact(GALLERY_CONTACT_DEFAULT)}
            title="点击关闭接触硬化（0% = gal-top 不投影，与阶段 AV 逐位一致）"
            data-testid="gallery-shadow-contact-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[58px] text-center text-gold-2"
          >
            {formatShadowContact(shadowContact)}
          </button>
          <button
            onClick={() => onShadowContact(stepShadowContact(shadowContact, 1))}
            title={`接触硬化 +10%（顶光 gal-top 投影更浓：把手 / 支腿 / 底座贴地处出现清晰的接触暗部；${GALLERY_CONTACT_MAX}% 全浓；快捷键 ⇧O）`}
            data-testid="gallery-shadow-contact-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span
            className="text-xs text-ink-faint tracking-wider ml-1"
            data-testid="gallery-shadow-contact-label"
            title="接触阴影浓度：关（0%）/ 轻（10–40%）/ 中（50–80%）/ 强（90–100%）；顶光越强（影棚 / 冷峻）接触暗部越明显，月面预设最弱"
          >
            {shadowContactLabel(shadowContact)}
          </span>
        </div>
        {/* 阶段 AQ：造型灯单灯选择 —— 其余 3 盏造型灯（轮廓 rim / 暖补 warm / 后轮廓 back）各自独立方位 / 强度 / 色温（快捷键 K 循环） */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">✧ 造型灯</span>
          {GALLERY_SHAPER_ORDER.map((id) => {
            const m = GALLERY_SHAPER_META[id]
            const on = shaper === id
            return (
              <button
                key={id}
                onClick={() => onShaper(id)}
                title={`${m.name}（${m.en}）— ${m.hint}（快捷键 K 循环）`}
                data-testid={`gallery-shaper-${id}`}
                data-active={on ? 'true' : 'false'}
                aria-pressed={on}
                className={`holo-btn rounded px-2 py-1 text-xs tracking-[0.18em] ${on ? 'holo-btn-gold text-gold-2' : ''}`}
              >
                {m.name}
              </button>
            )
          })}
        </div>
        {/* 阶段 AQ：造型灯独立方位 —— 只转当前选中的那 1 盏（相对灯组方位环，±180° 回绕） */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">✧ 造型方位</span>
          <button
            onClick={() => setShaperTweak({ az: stepShaperAz(shaperTweak.az, -1) })}
            title={`「${shaperMeta.name}」独立逆时针 −15°（相对灯组方位环；其余灯不动；快捷键 N）`}
            data-testid="gallery-shaper-az-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => setShaperTweak({ az: GALLERY_SHAPER_AZ_DEFAULT })}
            title={`点击复位「${shaperMeta.name}」独立方位到 0°（重新跟随灯组方位环）`}
            data-testid="gallery-shaper-az-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[58px] text-center text-gold-2"
          >
            {formatLightAz(shaperTweak.az)}
          </button>
          <button
            onClick={() => setShaperTweak({ az: stepShaperAz(shaperTweak.az, 1) })}
            title={`「${shaperMeta.name}」独立顺时针 +15°（相对灯组方位环；其余灯不动；快捷键 M）`}
            data-testid="gallery-shaper-az-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span className="text-xs text-ink-faint tracking-wider ml-1">±180° · 单灯</span>
        </div>
        {/* 阶段 AR：造型灯仰角偏移 —— 沿等半径球面抬升 / 压低当前造型灯（−15°…+50°，0° = 原灯位仰角） */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">✧ 造型仰角</span>
          <button
            onClick={() => setShaperTweak({ elev: stepShaperElev(shaperTweak.elev, -1) })}
            title={`「${shaperMeta.name}」仰角偏移 −5°（压低更贴地掠射；最低 ${GALLERY_SHAPER_ELEV_MIN}°；快捷键 Q）`}
            data-testid="gallery-shaper-elev-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => setShaperTweak({ elev: GALLERY_SHAPER_ELEV_DEFAULT })}
            title={`点击复位「${shaperMeta.name}」仰角到原灯位（0° = 实际仰角 ${shaperBaseElevation(shaper).toFixed(1)}°）`}
            data-testid="gallery-shaper-elev-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[58px] text-center text-gold-2"
          >
            {formatShaperElev(shaperTweak.elev)}
          </button>
          <button
            onClick={() => setShaperTweak({ elev: stepShaperElev(shaperTweak.elev, 1) })}
            title={`「${shaperMeta.name}」仰角偏移 +5°（抬高更接近顶光；最高 +${GALLERY_SHAPER_ELEV_MAX}°；快捷键 E）`}
            data-testid="gallery-shaper-elev-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span className="text-xs text-ink-faint tracking-wider ml-1">−15°–+50°</span>
        </div>
        {/* 阶段 AS：造型灯灯位距离倍率 —— 沿当前方向收近 / 推远当前造型灯（50%…150%，100% = 原灯位半径） */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">✧ 造型距离</span>
          <button
            onClick={() => setShaperTweak({ dist: stepShaperDist(shaperTweak.dist, -1) })}
            title={`「${shaperMeta.name}」灯位距离 −10%（向展台收近：点光更亮更硬、明暗反差更大；最低 ${GALLERY_SHAPER_DIST_MIN}%；快捷键 S）`}
            data-testid="gallery-shaper-dist-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => setShaperTweak({ dist: GALLERY_SHAPER_DIST_DEFAULT })}
            title={`点击复位「${shaperMeta.name}」灯位距离到 100%（= 原灯位半径 ${shaperRadius(shaper).toFixed(2)} m）`}
            data-testid="gallery-shaper-dist-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[58px] text-center text-gold-2"
          >
            {formatShaperDist(shaperTweak.dist)}
          </button>
          <button
            onClick={() => setShaperTweak({ dist: stepShaperDist(shaperTweak.dist, 1) })}
            title={`「${shaperMeta.name}」灯位距离 +10%（远离展台：补光更均匀柔和；最高 ${GALLERY_SHAPER_DIST_MAX}%；快捷键 D）`}
            data-testid="gallery-shaper-dist-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span className="text-xs text-ink-faint tracking-wider ml-1">50–150%</span>
        </div>
        {/* 阶段 AQ：造型灯强度倍率 —— 实际强度 = 预设强度 × 倍率（0–200%，步长 10%） */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">✧ 造型强度</span>
          <button
            onClick={() => setShaperTweak({ power: stepShaperPower(shaperTweak.power, -1) })}
            title={`「${shaperMeta.name}」强度 −10%（0% = 熄灭该灯；快捷键 U）`}
            data-testid="gallery-shaper-power-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => setShaperTweak({ power: GALLERY_SHAPER_POWER_DEFAULT })}
            title={`点击复位「${shaperMeta.name}」强度到 100%（= 预设原始强度 ${GALLERY_LIGHTS[lightPreset][shaper].intensity}）`}
            data-testid="gallery-shaper-power-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[58px] text-center text-gold-2"
          >
            {formatShaperPower(shaperTweak.power)}
          </button>
          <button
            onClick={() => setShaperTweak({ power: stepShaperPower(shaperTweak.power, 1) })}
            title={`「${shaperMeta.name}」强度 +10%（最高 200% = 预设强度 ×2；快捷键 I）`}
            data-testid="gallery-shaper-power-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span className="text-xs text-ink-faint tracking-wider ml-1">0–200%</span>
        </div>
        {/* 阶段 AQ：造型灯色温 —— 0 = 预设原色；2500–10000 K 步长 500（T 更暖更黄 / Y 更冷更蓝） */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-ink-muted tracking-[0.22em] mr-1">✧ 造型色温</span>
          <button
            onClick={() => setShaperTweak({ temp: stepShaperTemp(shaperTweak.temp, -1) })}
            title={`「${shaperMeta.name}」色温 −500K（更暖更黄；2500K 止；快捷键 T）`}
            data-testid="gallery-shaper-temp-dec"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            −
          </button>
          <button
            onClick={() => setShaperTweak({ temp: GALLERY_SHAPER_TEMP_DEFAULT })}
            title={`点击复位「${shaperMeta.name}」色温到预设原色 ${GALLERY_LIGHTS[lightPreset][shaper].color}（不覆盖预设色）`}
            data-testid="gallery-shaper-temp-value"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none font-mono-num w-[64px] text-center text-gold-2"
          >
            {formatShaperTemp(shaperTweak.temp)}
          </button>
          <button
            onClick={() => setShaperTweak({ temp: stepShaperTemp(shaperTweak.temp, 1) })}
            title={`「${shaperMeta.name}」色温 +500K（更冷更蓝；10000K 止；快捷键 Y）`}
            data-testid="gallery-shaper-temp-inc"
            className="holo-btn rounded px-2 py-0.5 text-xs leading-none"
          >
            ＋
          </button>
          <span className="text-xs text-ink-faint tracking-wider ml-1">2500–10000K</span>
        </div>
      </div>

      {/* 特写巡检取景框（阶段 AG）：四角括号 + 顶部模式徽标，只做视觉框定，不吃指针事件 */}
      {closeup && (
        <div data-testid="gallery-closeup-frame" className="pointer-events-none absolute inset-0 z-10">
          <span className="absolute left-5 top-[96px] h-9 w-9 border-l-2 border-t-2 border-accent/45" />
          <span className="absolute right-5 top-[96px] h-9 w-9 border-r-2 border-t-2 border-accent/45" />
          <span className="absolute left-5 bottom-24 h-9 w-9 border-l-2 border-b-2 border-accent/45" />
          <span className="absolute right-5 bottom-24 h-9 w-9 border-r-2 border-b-2 border-accent/45" />
          <div
            className="absolute top-[96px] left-1/2 -translate-x-1/2 holo-panel holo-corner px-3 py-1 text-xs tracking-[0.3em] text-accent"
            style={{ textShadow: '0 0 8px rgba(53,224,255,0.55)' }}
          >
            INSPECTION VIEW · 3/4 CLOSE-UP
          </div>
        </div>
      )}

      {/* 右侧：展品目录（特写巡检时收起，给近景让出画面） */}
      {!closeup && (
      <motion.div
        initial={{ x: 60, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="absolute right-4 top-[84px] bottom-28 z-20 w-[252px] holo-panel holo-corner scanlines flex flex-col"
      >
        <div className="px-3 pt-2.5 pb-2 border-b border-accent/13">
          <div className="holo-title">展品目录 · EXHIBITS</div>
          <div className="text-xs text-ink-faint tracking-wider mt-0.5">
            scripts/blender · {n} 件 · {GALLERY_TOTAL_TRIS.toLocaleString()} tris
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1.5">
          {GALLERY_ASSETS.map((a, i) => (
            <button
              key={a.id}
              onClick={() => onChange(a.id)}
              title={`按 ${i + 1} 直达 · 点击展台也可选中`}
              className={`holo-btn w-full text-left rounded px-2.5 py-1.5 ${a.id === asset.id ? 'active' : ''}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-bold">
                  <span className="mr-1.5 font-mono-num opacity-50">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  {a.name}
                </span>
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ background: a.color, boxShadow: `0 0 6px ${a.color}` }}
                />
              </div>
              <div className="flex items-center justify-between mt-0.5">
                <span className="text-xs text-ink-faint tracking-wider">{a.enName}</span>
                <span className="text-xs text-ink-faint font-mono-num opacity-70">
                  {a.tris.toLocaleString()}
                </span>
              </div>
            </button>
          ))}
        </div>
        <div className="px-3 py-2 border-t border-accent/10 text-xs text-ink-faint leading-relaxed">
          建模 gallery_model.py → 倒角/PBR → 贴图 texture_gallery_assets.py → qa_check → GLB
        </div>
      </motion.div>
      )}

      {/* 底部：全景态 = 展品说明 + 上/下一个；特写巡检 = 一条窄铭牌（不遮挡正前方展品） */}
      {closeup ? (
        <motion.div
          key="closeup-pill"
          initial={{ y: 26, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.35, delay: 0.12 }}
          className="absolute bottom-0 left-0 right-0 z-20 px-4 pb-3 flex justify-center"
        >
          <div
            data-testid="gallery-closeup-pill"
            className="holo-panel holo-panel-gold px-4 py-2 flex items-center gap-4"
          >
            <button onClick={() => step(-1)} className="holo-btn holo-btn-gold rounded px-3 py-1.5 text-xs">
              ‹ 上一个
            </button>
            <div className="text-center">
              <div className="text-[13px] font-bold tracking-[0.18em] text-white">
                {asset.name}
                <span className="ml-2 text-xs font-normal tracking-[0.2em]" style={{ color: asset.color }}>
                  {asset.enName}
                </span>
              </div>
              <div className="text-xs text-ink-faint font-mono-num mt-0.5 tracking-wide">
                {asset.tris.toLocaleString()} tris · {asset.verts.toLocaleString()} verts · {asset.materials} 材质 ·{' '}
                {asset.maps} 贴图 · GLB {asset.kb} KB · 1024² PBR + 顶点烘焙 AO / 磨损
              </div>
              <div className="text-xs text-ink-muted mt-0.5 tracking-wider">
                拖动旋转 · 滚轮 / 双指缩放 · 双指扭动旋转 · 双击复位 · L 灯光 · [ ] 方位 · , . 仰角 · ; ' 主光方位 · - = 曝光 · R B 白平衡 · Z X 视场 · C V 景深 · H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温 · A O 柔化 · ⇧A ⇧O 接触 · K 造型 · N M 造型方位 · Q E 造型仰角 · S D 造型距离 · U I 强度 · T Y 色温 · P 拍照 · ← → / 1–5 切换 · F / ESC 退出
              </div>
            </div>
            <button
              onClick={() => onAutoOrbit(!autoOrbit)}
              title="镜头绕展品自动缓慢环绕（再点停止；拖拽 / 滚轮 / 双指仍可随时接管）"
              data-testid="gallery-auto-orbit"
              data-active={autoOrbit ? 'true' : 'false'}
              aria-pressed={autoOrbit}
              className={`holo-btn rounded px-3 py-1.5 text-xs whitespace-nowrap ${autoOrbit ? 'holo-btn-gold text-gold-2' : ''}`}
            >
              {autoOrbit ? '⏸ 停止环绕' : '⟳ 自动环绕'}
            </button>
            <button onClick={() => step(1)} className="holo-btn holo-btn-gold rounded px-3 py-1.5 text-xs whitespace-nowrap">
              下一个 ›
            </button>
          </div>
        </motion.div>
      ) : (
      <motion.div
        initial={{ y: 50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.2 }}
        className="absolute bottom-0 left-0 right-0 z-20 px-4 pb-4 flex justify-center"
      >
        <div className="holo-panel holo-panel-gold px-5 py-3 min-w-[520px] max-w-[720px]">
          <div className="flex items-center justify-between gap-4">
            <button onClick={() => step(-1)} className="holo-btn holo-btn-gold rounded px-4 py-2 text-sm">
              ‹ 上一个
            </button>
            <div className="text-center flex-1">
              <div className="text-[14px] font-bold tracking-[0.18em] text-white">{asset.name}</div>
              <div className="text-xs tracking-[0.24em] mt-0.5" style={{ color: asset.color }}>
                {asset.enName}
              </div>
              <div className="text-xs text-ink-dim mt-1 leading-relaxed">{asset.desc}</div>
              <div className="text-xs text-gold-2/70 mt-1 leading-relaxed">
                <span className="text-gold">用途 · </span>
                {asset.usage}
              </div>
              <div className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                <span className="text-gold-2/80">工艺 · </span>
                {asset.craft}
              </div>
              {asset.site && (
                <div className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                  <span className="text-gold-2/80">实景 · </span>
                  {asset.site}
                </div>
              )}
              <div className="text-xs text-ink-faint mt-0.5 font-mono-num tracking-wide">
                {asset.tris.toLocaleString()} tris · {asset.verts.toLocaleString()} verts ·{' '}
                {asset.materials} 材质 · {asset.maps} 贴图 · GLB {asset.kb} KB · QA 通过
              </div>
            </div>
            <button onClick={() => step(1)} className="holo-btn holo-btn-gold rounded px-4 py-2 text-sm">
              下一个 ›
            </button>
          </div>
        </div>
      </motion.div>
      )}

      </>
      )}

      {/* 场景短片放映厅（阶段 AA） */}
      <GalleryFilmPlayer
        open={playerOpen}
        filmId={filmId}
        onFilm={setFilmId}
        onClose={() => setPlayerOpen(false)}
        currentAssetId={asset.id}
      />
    </>
  )
}