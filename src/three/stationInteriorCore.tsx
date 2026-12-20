/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 领航员号空间站内部 · 共享工具与全局资源：RAYCAST_OFF / 标识贴图生成 / useStationAssets / GLB 常量 / 站体环境反射贴图
 * 自 StationInterior.tsx 拆出（2026-12-18），对外经 StationInterior.tsx 统一再导出。
 */

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { buildStationEnvScene } from './station/StationEnv'
import { useDisposeOnUnmount } from './useDisposeOnUnmount'
import { ASTRO } from './station/StationAstroneerKit'

export const RAYCAST_OFF = () => null

// ---------------------------------------------------------------------------
// CanvasTexture 工厂（AirlockDoor 装饰用）
// ---------------------------------------------------------------------------

export function makeSignTexture(title: string, subtitle: string, accent: string, titlePx = 44): THREE.CanvasTexture {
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

export /** §149 电影感：门锁状态屏（参考帧绿色 UNLOCKED 小屏） */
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

export function useStationAssets() {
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

export const STATION_GLB_URL = '/models/SM_StationInterior.glb'

export const STATION_GLB_SCALE = 0.3

export /** GLB 中心对齐到站 bounds 中心（x: -19.25 ~ 4.5 → center -7.38） */
const STATION_GLB_POS: [number, number, number] = [-7.38, 0, 0]

/**
 * 程序化 envMap：站内专用小环境图（StationEnv.ts）烘成 PMREM，
 * 比 RoomEnvironment 的均匀灰盒子有方向感 —— 白甲弧面上会留一条顶灯高光、
 * 地板能映出中庭青环、暗金属有冷暖过渡色，而不是「一片哑光塑料」。
 * §187 性能：PMREM fromScene 是同步重帧（实测数百 ms），且产物与场景无关——
 * 模块级单例缓存，多次到站/换景不再重复生成；卸载时不 dispose 单例（下次直接复用）。
 */
let stationEnvCache: { texture: THREE.Texture; key: string } | null = null

/**
 * §BE 取/烘焙站内 PMREM 环境贴图（模块单例）。
 * 首烘是同步重帧（数百 ms + 自身几枚着色器），预热阶段（对接段）先调用一次，
 * 到站挂载时只做查表；`StationPrewarm` 的游离场景也要挂同一张环境图，
 * 否则 envMap 参数不一致 → 预热编出的 program cacheKey 与站内实景对不上。
 */
export function ensureStationEnv(gl: THREE.WebGLRenderer): THREE.Texture {
  const key = 'station-env-v2'
  if (stationEnvCache && stationEnvCache.key === key) return stationEnvCache.texture
  const t0 = performance.now()
  const pmrem = new THREE.PMREMGenerator(gl)
  const envScene = buildStationEnvScene()
  const texture = pmrem.fromScene(envScene, 0.03).texture
  ;(window as unknown as { __stationEnvMs?: number }).__stationEnvMs = Math.round(performance.now() - t0)
  stationEnvCache = { texture, key }
  pmrem.dispose()
  envScene.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh) {
      ;(m.geometry as THREE.BufferGeometry).dispose()
      ;(m.material as THREE.Material).dispose()
    }
  })
  return texture
}

/**
 * `scene` 可传（§BE 预热用）：StationVisuals 通过 createPortal 挂进一个游离 THREE.Scene 时，
 * `useThree()` 拿到的是宿主画布的真实 scene —— 不能往那上面写 environment（会污染对接段的月面场景），
 * 所以由调用方把目标场景显式传进来；默认仍是宿主 scene（正常站内挂载路径不变）。
 */
export function StationEnvMap({ scene: targetScene }: { scene?: THREE.Scene } = {}) {
  const { gl, scene: rootScene } = useThree()
  const scene = targetScene ?? rootScene
  useEffect(() => {
    scene.environment = ensureStationEnv(gl)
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
