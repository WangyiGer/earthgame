/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * UEG 地球基地 · 共享材质与零件：MAT / 警示带贴图 / 标识与旗帜材质 / 泛光灯 / 窗带 / 天线 / 卫星锅 / 探照光束
 * 自 PortUegBase.tsx 拆出（2026-12-18），对外经 PortUegBase.tsx 统一再导出。
 */

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { BlinkDot } from './models/Greebles'
import { grayToTexture, hash2, heightCanvasToNormal, heightToNormalTexture, tileValueNoise } from './pbrTextures'
import { beamClock, createBeamMaterial } from './effects/volumetricBeam'

export type WeatherMaps = {
  map: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  normalMap: THREE.CanvasTexture
}

/** 从乘色贴图派生配对的凹凸/法线/粗糙度贴图：底色=高位平整漆面，锈/污/掉漆=凹陷且更光滑（湿痕感） */
function deriveReliefCanvases(src: HTMLCanvasElement): { bump: HTMLCanvasElement; rough: HTMLCanvasElement; normal: HTMLCanvasElement } {
  const w = src.width
  const h = src.height
  const data = src.getContext('2d')!.getImageData(0, 0, w, h).data
  const bump = document.createElement('canvas')
  bump.width = w
  bump.height = h
  const rough = document.createElement('canvas')
  rough.width = w
  rough.height = h
  const bctx = bump.getContext('2d')!
  const rctx = rough.getContext('2d')!
  const bimg = bctx.createImageData(w, h)
  const rimg = rctx.createImageData(w, h)
  for (let i = 0; i < data.length; i += 4) {
    const l = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
    // 高度：干净漆面 0.62，污渍/锈/掉漆按亮度差快速下沉
    const hv = Math.min(1, Math.max(0.05, 0.62 + (l - 0.96) * 2.8))
    const b8 = Math.round(hv * 255)
    bimg.data[i] = b8
    bimg.data[i + 1] = b8
    bimg.data[i + 2] = b8
    bimg.data[i + 3] = 255
    // 粗糙度乘数：干净漆面 1.0，暗色湿痕/锈斑最低约 0.76，让斜光下有干湿反光差
    const rv = Math.min(1, Math.max(0.74, 0.76 + l * 0.24))
    const r8 = Math.round(rv * 255)
    rimg.data[i] = r8
    rimg.data[i + 1] = r8
    rimg.data[i + 2] = r8
    rimg.data[i + 3] = 255
  }
  bctx.putImageData(bimg, 0, 0)
  rctx.putImageData(rimg, 0, 0)
  // 独立切线空间法线贴图：由高度场 Sobel 求梯度，替代屏幕空间导数 bump，斜光下缝/掉漆/起泡更锐利
  const normal = heightCanvasToNormal(bump, 1.25)
  return { bump, rough, normal }
}

function makeWeatherMaps(src: HTMLCanvasElement, wrap: THREE.Wrapping, repeat: number): WeatherMaps {
  const { bump, rough, normal } = deriveReliefCanvases(src)
  const map = new THREE.CanvasTexture(src)
  map.colorSpace = THREE.SRGBColorSpace
  const bumpMap = new THREE.CanvasTexture(bump)
  bumpMap.colorSpace = THREE.NoColorSpace
  const roughnessMap = new THREE.CanvasTexture(rough)
  roughnessMap.colorSpace = THREE.NoColorSpace
  const normalMap = new THREE.CanvasTexture(normal)
  normalMap.colorSpace = THREE.NoColorSpace
  for (const tex of [map, bumpMap, roughnessMap, normalMap]) {
    tex.wrapS = tex.wrapT = wrap
    tex.anisotropy = 4
    if (repeat !== 1) tex.repeat.set(repeat, repeat)
  }
  return { map, bumpMap, roughnessMap, normalMap }
}

/** 墙面风化乘色贴图：白底 + 灰褐雨雪流痕 + 锈斑 + 底部结霜（Each face UV 0..1，算作单面独立风化） */
function makeWallWeatherMaps(): WeatherMaps {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!
  // 绘制坐标沿用 256 逻辑空间，画布放大到 512 提升近景清晰度
  ctx.scale(2, 2)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 256, 256)
  let s = 0x9e3779b9
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
  // 屋面檐口下方压暗与积灰
  const top = ctx.createLinearGradient(0, 0, 0, 34)
  top.addColorStop(0, 'rgba(74,76,70,0.2)')
  top.addColorStop(1, 'rgba(74,76,70,0)')
  ctx.fillStyle = top
  ctx.fillRect(0, 0, 256, 34)
  // 纵向雨雪流痕：长短/粗细随机的灰褐色垂线
  for (let i = 0; i < 34; i++) {
    const x = rnd() * 256
    const y0 = rnd() * 120
    const len = 50 + rnd() * 150
    const w = 1 + rnd() * 6
    const a = 0.05 + rnd() * 0.13
    const g = ctx.createLinearGradient(0, y0, 0, Math.min(256, y0 + len))
    g.addColorStop(0, `rgba(86,82,72,${a})`)
    g.addColorStop(0.7, `rgba(96,90,78,${a * 0.6})`)
    g.addColorStop(1, 'rgba(96,90,78,0)')
    ctx.fillStyle = g
    ctx.fillRect(x, y0, w, len)
  }
  // 掉漆/锈斑团
  for (let i = 0; i < 20; i++) {
    const x = rnd() * 256
    const y = rnd() * 220
    const r = 4 + rnd() * 20
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(104,86,66,${0.07 + rnd() * 0.1})`)
    g.addColorStop(1, 'rgba(104,86,66,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // 结构板缝 + 缝边渗锈：三道竖向压型缝与两道腰梁（低对比，避免抢立面分格）
  const seamXs = [62, 128, 194]
  ctx.fillStyle = 'rgba(62,60,54,0.15)'
  for (const sx of seamXs) ctx.fillRect(sx - 0.5, 0, 1, 256)
  ctx.fillStyle = 'rgba(255,255,255,0.1)'
  for (const sx of seamXs) ctx.fillRect(sx + 0.9, 0, 0.7, 256)
  for (const sy of [96, 164]) {
    ctx.fillStyle = 'rgba(62,60,54,0.12)'
    ctx.fillRect(0, sy - 0.5, 256, 1)
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    ctx.fillRect(0, sy + 0.7, 256, 0.7)
  }
  for (const sx of seamXs) {
    for (let y = 10; y < 250; y += 14) {
      ctx.fillStyle = 'rgba(64,60,52,0.12)'
      ctx.beginPath(); ctx.arc(sx, y, 0.6, 0, Math.PI * 2); ctx.fill()
    }
    // 沿竖缝向下渗出的锈水：窄而淡，上浓下淡
    for (let k = 0; k < 4; k++) {
      const y0 = 20 + rnd() * 166
      const len = 16 + rnd() * 46
      const w = 0.8 + rnd() * 1.8
      const ox = -0.8 + rnd() * 1.6
      const g = ctx.createLinearGradient(0, y0, 0, y0 + len)
      g.addColorStop(0, 'rgba(120,72,42,0.3)')
      g.addColorStop(0.3, 'rgba(126,80,48,0.16)')
      g.addColorStop(1, 'rgba(126,80,48,0)')
      ctx.fillStyle = g
      ctx.fillRect(sx + ox - w / 2, y0, w, len)
      ctx.fillStyle = 'rgba(106,60,34,0.3)'
      ctx.beginPath(); ctx.arc(sx + ox, y0 + 0.5, 0.7 + rnd() * 0.7, 0, Math.PI * 2); ctx.fill()
    }
  }
  // 腰梁下沿短锈痕
  for (const sy of [96, 164]) {
    for (let k = 0; k < 6; k++) {
      const x = 8 + rnd() * 240
      const len = 8 + rnd() * 18
      const g = ctx.createLinearGradient(0, sy, 0, sy + len)
      g.addColorStop(0, 'rgba(114,68,40,0.2)')
      g.addColorStop(1, 'rgba(122,76,44,0)')
      ctx.fillStyle = g
      ctx.fillRect(x, sy, 0.6 + rnd() * 1.2, len)
    }
  }
  // 局部掉漆：成簇的细碎漆皮剥落（浅色底漆唇边 + 露出的深色金属面 + 细锈水），不是大块黑斑
  for (let i = 0; i < 6; i++) {
    const cx = 18 + rnd() * 220
    const cy = 88 + rnd() * 92
    const chips = 5 + Math.floor(rnd() * 5)
    const spread = 3 + rnd() * 4
    let bottom = cy
    // 剥落簇底部的淡色旧漆/底漆晕（把碎漆片粘连成一整块旧斑）
    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, spread * 2.1)
    halo.addColorStop(0, 'rgba(176,162,142,0.2)')
    halo.addColorStop(0.65, 'rgba(156,140,120,0.11)')
    halo.addColorStop(1, 'rgba(156,140,120,0)')
    ctx.fillStyle = halo
    ctx.fillRect(cx - spread * 2.4, cy - spread * 1.8, spread * 4.8, spread * 3.6)
    for (let c = 0; c < chips; c++) {
      const px = cx + (rnd() - 0.5) * spread * 1.8
      const py = cy + (rnd() - 0.5) * spread * 1.1
      const r = 1.2 + rnd() * 2.4
      const n = 5 + Math.floor(rnd() * 3)
      const pts: [number, number][] = []
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2 + rnd() * 0.35
        const rr = r * (0.55 + rnd() * 0.6)
        pts.push([px + Math.cos(ang) * rr * 1.35, py + Math.sin(ang) * rr * 0.72])
      }
      // 浅色底漆边缘（略大于金属露底）
      ctx.beginPath()
      pts.forEach(([qx, qy], k) => {
        const ex = px + (qx - px) * 1.22
        const ey = py + (qy - py) * 1.22
        if (k === 0) ctx.moveTo(ex, ey); else ctx.lineTo(ex, ey)
      })
      ctx.closePath()
      ctx.fillStyle = `rgba(224,216,200,${0.15 + rnd() * 0.12})`
      ctx.fill()
      ctx.beginPath()
      pts.forEach(([qx, qy], k) => (k === 0 ? ctx.moveTo(qx, qy) : ctx.lineTo(qx, qy)))
      ctx.closePath()
      ctx.fillStyle = `rgba(${94 + Math.floor(rnd() * 20)},${72 + Math.floor(rnd() * 16)},${50 + Math.floor(rnd() * 12)},${0.24 + rnd() * 0.16})`
      ctx.fill()
      const rim = pts[Math.floor(rnd() * n)]
      ctx.strokeStyle = 'rgba(72,54,38,0.16)'
      ctx.lineWidth = 0.5
      ctx.beginPath(); ctx.moveTo(rim[0], rim[1]); ctx.lineTo(rim[0] + 1.0, rim[1] + 0.5); ctx.stroke()
      if (py + r > bottom) bottom = py + r
    }
    // 掉漆簇底部 1–2 条细锈水
    const drips = 1 + Math.floor(rnd() * 2)
    for (let d = 0; d < drips; d++) {
      const dx = cx + (rnd() - 0.5) * spread * 1.4
      const y0 = bottom - 1
      const len = 7 + rnd() * 20
      const g = ctx.createLinearGradient(0, y0, 0, y0 + len)
      g.addColorStop(0, 'rgba(120,70,38,0.28)')
      g.addColorStop(1, 'rgba(126,78,44,0)')
      ctx.fillStyle = g
      ctx.fillRect(dx, y0, 0.7 + rnd() * 1.2, len)
    }
  }
  // 零散漆皮起泡点与微小掉漆（很淡）
  for (let i = 0; i < 22; i++) {
    const x = 12 + rnd() * 232
    const y = 70 + rnd() * 120
    const r = 0.6 + rnd() * 1.5
    ctx.fillStyle = `rgba(132,112,92,${0.12 + rnd() * 0.14})`
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = 'rgba(248,244,232,0.14)'
    ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.45, 0, Math.PI * 2); ctx.fill()
  }
  // 近地结霜：底部冷白霜层 + 霜晶颗粒
  const frost = ctx.createLinearGradient(0, 166, 0, 256)
  frost.addColorStop(0, 'rgba(214,234,248,0)')
  frost.addColorStop(0.65, 'rgba(214,234,248,0.3)')
  frost.addColorStop(1, 'rgba(226,242,252,0.62)')
  ctx.fillStyle = frost
  ctx.fillRect(0, 166, 256, 90)
  for (let i = 0; i < 120; i++) {
    const x = rnd() * 256
    const y = 172 + rnd() * 84
    const r = 0.6 + rnd() * 2.2
    ctx.fillStyle = `rgba(242,252,255,${0.16 + rnd() * 0.34})`
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
  }
  return makeWeatherMaps(c, THREE.ClampToEdgeWrapping, 1)
}

const wallWeatherMaps = typeof document !== 'undefined' ? makeWallWeatherMaps() : null

/** 供 UEG 箱体复用的墙面风化成套贴图（map + bumpMap + roughnessMap） */
export function getWallWeatherMaps(): WeatherMaps | null {
  return wallWeatherMaps
}

/** 兼容旧调用：只取乘色贴图 */
export function getWallWeatherTexture(): THREE.CanvasTexture | null {
  return wallWeatherMaps?.map ?? null
}

let glbWeatherMaps: WeatherMaps | null = null

/**
 * GLB 建筑专用可平铺风化贴图组：GLB 的 TEXCOORD_0 是米制局部投影（有负值、非 0..1），
 * 因此不复用 UEG 的檐口/地面渐变贴图，而是做一张左右无缝的「灰褐雨痕 + 锈斑 + 掉漆」平铺贴图，
 * 并派生配对的凹凸/粗糙度贴图（repeat 0.68 同步）。
 */
export function getGlbWeatherMaps(): WeatherMaps | null {
  if (glbWeatherMaps) return glbWeatherMaps
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.scale(2, 2)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 256, 256)
  let s = 0x7f4a7c15
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
  const wrapX = (x: number, fn: (dx: number) => void) => {
    fn(x)
    if (x < 64) fn(x + 256)
    else if (x > 192) fn(x - 256)
  }
  // 低对比结构板缝（水平 2 道 + 竖向 2 道，让大面机库/气闸白墙不再是一块平滑纸板）
  ctx.fillStyle = 'rgba(78,86,92,0.12)'
  for (const py of [84, 172]) ctx.fillRect(0, py, 256, 1.5)
  ctx.fillStyle = 'rgba(255,255,255,0.10)'
  for (const py of [85.5, 173.5]) ctx.fillRect(0, py, 256, 1.0)
  ctx.fillStyle = 'rgba(78,86,92,0.10)'
  for (const px of [64, 192]) ctx.fillRect(px, 0, 1.2, 256)
  // 纵向拉伸灰褐水渍云斑（用扁椭圆拉伸取代正圆，消除墙面「圆斑气泡」感）
  for (let i = 0; i < 16; i++) {
    const x = rnd() * 256
    const y = rnd() * 256
    const rx = 14 + rnd() * 24
    const ry = 34 + rnd() * 68
    const a = 0.045 + rnd() * 0.065
    wrapX(x, (dx) => {
      ctx.save()
      ctx.translate(dx, y)
      ctx.scale(rx / ry, 1)
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry)
      g.addColorStop(0, `rgba(92,86,74,${a})`)
      g.addColorStop(0.55, `rgba(92,86,74,${a * 0.45})`)
      g.addColorStop(1, 'rgba(92,86,74,0)')
      ctx.fillStyle = g
      ctx.fillRect(-ry, -ry, ry * 2, ry * 2)
      ctx.restore()
    })
  }
  // 纵向雨雪流痕（上下两端渐隐、长度 70–210px、粗细 1.5–7px）
  for (let i = 0; i < 52; i++) {
    const x = rnd() * 256
    const y0 = rnd() * 200 - 30
    const len = 70 + rnd() * 140
    const w = 1.2 + rnd() * 4.2
    const a = 0.09 + rnd() * 0.14
    wrapX(x, (dx) => {
      const g = ctx.createLinearGradient(0, y0, 0, y0 + len)
      g.addColorStop(0, 'rgba(72,72,68,0)')
      g.addColorStop(0.22, `rgba(72,72,68,${a})`)
      g.addColorStop(0.72, `rgba(92,88,78,${a * 0.7})`)
      g.addColorStop(1, 'rgba(92,88,78,0)')
      ctx.fillStyle = g
      ctx.fillRect(dx, y0, w, len)
    })
  }
  // 细碎锈蚀麻点与风蚀冰盐粒（缩小半径为 0.6–1.6px，避免派生法线成圆坑）
  for (let i = 0; i < 110; i++) {
    const x = rnd() * 256
    const y = rnd() * 256
    const w = 0.8 + rnd() * 1.8
    const h = 0.6 + rnd() * 1.2
    const cool = rnd() < 0.35
    const col = cool ? `rgba(214,236,250,${0.12 + rnd() * 0.18})` : `rgba(86,70,52,${0.1 + rnd() * 0.16})`
    wrapX(x, (dx) => {
      ctx.fillStyle = col
      ctx.fillRect(dx, y, w, h)
    })
  }
  // 细擦痕：短促斜线
  ctx.lineCap = 'round'
  for (let i = 0; i < 16; i++) {
    const x = rnd() * 256
    const y = rnd() * 256
    const l = 14 + rnd() * 34
    const ang = -0.5 + rnd() * 1.0
    ctx.strokeStyle = `rgba(82,82,76,${0.08 + rnd() * 0.12})`
    ctx.lineWidth = 0.8 + rnd() * 1.4
    wrapX(x, (dx) => {
      ctx.beginPath(); ctx.moveTo(dx, y); ctx.lineTo(dx + Math.cos(ang) * l, y + Math.sin(ang) * l); ctx.stroke()
    })
  }
  // 局部掉漆簇（浅色漆皮下露深褐金属/锈底）+ 细锈水：按 wrapX 环绕平铺，左右接缝处不截断
  for (let i = 0; i < 6; i++) {
    const cx = rnd() * 256
    const cy = 34 + rnd() * 186
    const spread = 3 + rnd() * 6
    const chips = 5 + Math.floor(rnd() * 5)
    const haloR = spread * 2.6
    wrapX(cx, (dx) => {
      const halo = ctx.createRadialGradient(dx, cy, 0, dx, cy, haloR)
      halo.addColorStop(0, 'rgba(172,156,136,0.16)')
      halo.addColorStop(1, 'rgba(172,156,136,0)')
      ctx.fillStyle = halo
      ctx.fillRect(dx - haloR, cy - haloR, haloR * 2, haloR * 2)
    })
    for (let c = 0; c < chips; c++) {
      const px = cx + (rnd() - 0.5) * spread * 1.8
      const py = cy + (rnd() - 0.5) * spread * 1.2
      const r = 1.1 + rnd() * 2.8
      const n = 5 + Math.floor(rnd() * 3)
      const pts: [number, number][] = []
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2 + rnd() * 0.4
        const rr = r * (0.55 + rnd() * 0.6)
        pts.push([Math.cos(ang) * rr * 1.35, Math.sin(ang) * rr * 0.75])
      }
      const fillA = 0.26 + rnd() * 0.18
      const edgeA = 0.16 + rnd() * 0.12
      const chipCol = `rgba(${92 + Math.floor(rnd() * 18)},${72 + Math.floor(rnd() * 14)},${52 + Math.floor(rnd() * 12)},${fillA})`
      wrapX(px, (dx) => {
        ctx.beginPath()
        pts.forEach(([qx, qy], k) => {
          const ex = dx + qx * 1.24
          const ey = py + qy * 1.24
          if (k === 0) ctx.moveTo(ex, ey); else ctx.lineTo(ex, ey)
        })
        ctx.closePath()
        ctx.fillStyle = `rgba(228,222,208,${edgeA})`
        ctx.fill()
        ctx.beginPath()
        pts.forEach(([qx, qy], k) => (k === 0 ? ctx.moveTo(dx + qx, py + qy) : ctx.lineTo(dx + qx, py + qy)))
        ctx.closePath()
        ctx.fillStyle = chipCol
        ctx.fill()
      })
    }
    // 掉漆簇底部的细锈流挂
    const drips = 1 + Math.floor(rnd() * 2)
    for (let d = 0; d < drips; d++) {
      const dx0 = cx + (rnd() - 0.5) * spread * 1.5
      const y0 = cy + spread * 0.7 + rnd() * 3
      const len = 12 + rnd() * 30
      const w = 0.8 + rnd() * 1.8
      const g = ctx.createLinearGradient(0, y0, 0, y0 + len)
      g.addColorStop(0, 'rgba(118,68,36,0.34)')
      g.addColorStop(0.4, 'rgba(126,78,44,0.18)')
      g.addColorStop(1, 'rgba(126,78,44,0)')
      wrapX(dx0, (dx) => {
        ctx.fillStyle = g
        ctx.fillRect(dx, y0, w, len)
      })
    }
  }
  // 细长锈水流痕（沿墙面向下，宽度 0.7–2px）
  for (let i = 0; i < 14; i++) {
    const x = rnd() * 256
    const y0 = 10 + rnd() * 170
    const len = 28 + rnd() * 80
    const w = 0.7 + rnd() * 1.6
    const a = 0.12 + rnd() * 0.14
    const g = ctx.createLinearGradient(0, y0, 0, Math.min(256, y0 + len))
    g.addColorStop(0, `rgba(116,68,38,${a})`)
    g.addColorStop(0.5, `rgba(124,78,46,${a * 0.55})`)
    g.addColorStop(1, 'rgba(124,78,46,0)')
    wrapX(x, (dx) => {
      ctx.fillStyle = g
      ctx.fillRect(dx, y0, w, len)
    })
  }
  glbWeatherMaps = makeWeatherMaps(c, THREE.RepeatWrapping, 0.68)
  return glbWeatherMaps
}

/** 兼容旧调用：只取 GLB 乘色贴图 */
export function getGlbWeatherTexture(): THREE.CanvasTexture | null {
  return getGlbWeatherMaps()?.map ?? null
}

function wallPbr(normalScale: number) {
  return wallWeatherMaps
    ? {
        map: wallWeatherMaps.map,
        normalMap: wallWeatherMaps.normalMap,
        normalScale: new THREE.Vector2(normalScale, normalScale),
        roughnessMap: wallWeatherMaps.roughnessMap,
      }
    : {}
}

/* ---------------- 通用平铺细节 PBR：混凝土 / 深色钢（给无贴图纯色共享材质补微表面法线与粗糙度） ---------------- */

type TiledDetailMaps = { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture }

function makeTiledDetailMaps(seed: number, kind: 'concrete' | 'steel'): TiledDetailMaps {
  const size = 256
  const hc = document.createElement('canvas')
  hc.width = hc.height = size
  const rc = document.createElement('canvas')
  rc.width = rc.height = size
  const hctx = hc.getContext('2d')!
  const rctx = rc.getContext('2d')!
  const himg = hctx.createImageData(size, size)
  const rimg = rctx.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const i = (y * size + x) * 4
      let hv: number
      let rv: number
      if (kind === 'concrete') {
        // 混凝土：多频浆面起伏 + 稀疏气孔（凹）/ 骨料凸点（亮）
        const n =
          tileValueNoise(u, v, 5, 5, seed) * 0.45 +
          tileValueNoise(u, v, 14, 14, seed + 1) * 0.33 +
          tileValueNoise(u, v, 40, 40, seed + 2) * 0.22
        const pore = hash2(x, y, seed + 7)
        hv = 0.5 + (n - 0.5) * 0.42 + (pore > 0.94 ? -0.12 : 0) + (pore < 0.05 ? 0.08 : 0)
        rv = Math.min(0.98, Math.max(0.74, 0.88 + (n - 0.5) * 0.16 - (pore > 0.94 ? 0.06 : 0)))
      } else {
        // 深色钢：横向拉丝纹（u 方向低频、v 方向高频）+ 细颗粒
        const streak = tileValueNoise(u, v, 3, 36, seed)
        const n = tileValueNoise(u, v, 8, 8, seed + 1) * 0.5 + streak * 0.5
        hv = 0.5 + (streak - 0.5) * 0.22 + (n - 0.5) * 0.2
        rv = Math.min(0.9, Math.max(0.5, 0.66 + (streak - 0.5) * 0.24 + (n - 0.5) * 0.12))
      }
      hv = Math.min(0.95, Math.max(0.05, hv))
      const h8 = Math.round(hv * 255)
      const r8 = Math.round(rv * 255)
      himg.data[i] = himg.data[i + 1] = himg.data[i + 2] = h8
      himg.data[i + 3] = 255
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = r8
      rimg.data[i + 3] = 255
    }
  }
  hctx.putImageData(himg, 0, 0)
  rctx.putImageData(rimg, 0, 0)
  const normalMap = heightToNormalTexture(hc, kind === 'concrete' ? 1.1 : 0.8, THREE.RepeatWrapping, 4)
  normalMap.repeat.set(2, 2)
  const roughnessMap = grayToTexture(rc, THREE.RepeatWrapping, 4)
  roughnessMap.repeat.set(2, 2)
  return { normalMap, roughnessMap }
}

const concreteDetailMaps = typeof document !== 'undefined' ? makeTiledDetailMaps(0x4b2d, 'concrete') : null
const steelDarkDetailMaps = typeof document !== 'undefined' ? makeTiledDetailMaps(0x8e71, 'steel') : null

function tilePbr(maps: TiledDetailMaps | null, normalScale: number) {
  return maps
    ? {
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(normalScale, normalScale),
        roughnessMap: maps.roughnessMap,
      }
    : {}
}

export const MAT = {
  concrete: new THREE.MeshStandardMaterial({ color: '#7b837f', roughness: 1.0, metalness: 0.08, ...tilePbr(concreteDetailMaps, 0.75) }),
  concreteLight: new THREE.MeshStandardMaterial({ color: '#b1b4aa', roughness: 0.9, metalness: 0.06, ...wallPbr(0.9) }),
  concreteDark: new THREE.MeshStandardMaterial({ color: '#535b5a', roughness: 1.0, metalness: 0.08, ...tilePbr(concreteDetailMaps, 0.8) }),
  asphalt: new THREE.MeshStandardMaterial({ color: '#343c42', roughness: 0.97, metalness: 0.04 }),
  steel: new THREE.MeshStandardMaterial({ color: '#39444b', roughness: 0.7, metalness: 0.58, ...wallPbr(0.7) }),
  steelDark: new THREE.MeshStandardMaterial({ color: '#242d33', roughness: 1.0, metalness: 0.52, ...tilePbr(steelDarkDetailMaps, 0.55) }),
  white: new THREE.MeshStandardMaterial({ color: '#d6d9d1', roughness: 0.78, metalness: 0.16, ...wallPbr(0.8) }),
  red: new THREE.MeshStandardMaterial({ color: '#a73a2e', roughness: 0.78, metalness: 0.18, ...wallPbr(0.85) }),
  olive: new THREE.MeshStandardMaterial({ color: '#4b564a', roughness: 0.88, metalness: 0.1, ...wallPbr(0.9) }),
  glass: new THREE.MeshStandardMaterial({
    color: '#17313c',
    roughness: 0.24,
    metalness: 0.4,
    emissive: '#0a1c24',
    emissiveIntensity: 0.3,
  }),
  lineYellow: new THREE.MeshBasicMaterial({ color: '#b99b4b', transparent: true, opacity: 0.85 }),
  lineWhite: new THREE.MeshBasicMaterial({ color: '#cdd4cf', transparent: true, opacity: 0.8 }),
  glowWarm: new THREE.MeshBasicMaterial({
    color: '#ffd59a',
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
  glowRed: new THREE.MeshBasicMaterial({
    color: '#ff4a36',
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
  glowCyan: new THREE.MeshBasicMaterial({
    color: '#7fe9ff',
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
}

/* ---------------- 共享纹理（懒创建，避免每个建筑重复 canvas） ---------------- */

let hazardTexture: THREE.CanvasTexture | null = null

let hazardMaterial: THREE.MeshStandardMaterial | null = null

export function getHazardMaterial(): THREE.MeshStandardMaterial {
  if (hazardMaterial) return hazardMaterial
  if (!hazardTexture) {
    const c = document.createElement('canvas')
    c.width = 128
    c.height = 32
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#d9d9cf'
    ctx.fillRect(0, 0, 128, 32)
    ctx.fillStyle = '#a43b2f'
    for (let x = -16; x < 144; x += 32) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x + 16, 0)
      ctx.lineTo(x + 32, 32)
      ctx.lineTo(x + 16, 32)
      ctx.closePath()
      ctx.fill()
    }
    hazardTexture = new THREE.CanvasTexture(c)
    hazardTexture.wrapS = hazardTexture.wrapT = THREE.RepeatWrapping
    hazardTexture.repeat.set(3, 1)
    hazardTexture.colorSpace = THREE.SRGBColorSpace
    hazardTexture.anisotropy = 4
  }
  hazardMaterial = new THREE.MeshStandardMaterial({
    map: hazardTexture,
    roughness: 0.8,
    metalness: 0.15,
  })
  return hazardMaterial
}

let signTexture: THREE.CanvasTexture | null = null

function getSignTexture(): THREE.CanvasTexture {
  if (signTexture) return signTexture
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 1024, 256)
  ctx.fillStyle = '#e5e8e1'
  ctx.font = 'bold 116px Arial, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText('UEG', 28, 116)
  ctx.fillStyle = '#ad3b2e'
  ctx.fillRect(268, 36, 9, 128)
  ctx.fillStyle = '#e5e8e1'
  ctx.font = 'bold 48px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.fillText('加蓬联合实验基地', 302, 94)
  ctx.fillStyle = '#97a4a0'
  ctx.font = '24px Arial, sans-serif'
  ctx.fillText('JOINT EXPERIMENTAL BASE  ·  LIBREVILLE', 304, 144)
  ctx.fillStyle = '#c7a75a'
  ctx.font = '22px "Microsoft YaHei", sans-serif'
  ctx.fillText('地球联合政府 · 太空电梯 / 行星发动机一号机', 304, 188)
  signTexture = new THREE.CanvasTexture(c)
  signTexture.colorSpace = THREE.SRGBColorSpace
  signTexture.anisotropy = 8
  return signTexture
}

let emblemTexture: THREE.CanvasTexture | null = null

function getEmblemTexture(): THREE.CanvasTexture {
  if (emblemTexture) return emblemTexture
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 512, 512)
  ctx.strokeStyle = '#d9ded4'
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.arc(256, 256, 190, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.ellipse(256, 256, 190, 74, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(256, 256, 74, 190, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(256, 66)
  ctx.lineTo(256, 446)
  ctx.moveTo(66, 256)
  ctx.lineTo(446, 256)
  ctx.stroke()
  ctx.fillStyle = '#e5e8e1'
  ctx.font = 'bold 88px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('UEG', 256, 256)
  ctx.font = 'bold 28px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.fillStyle = '#b23e31'
  ctx.fillText('地球联合政府', 256, 352)
  emblemTexture = new THREE.CanvasTexture(c)
  emblemTexture.colorSpace = THREE.SRGBColorSpace
  emblemTexture.anisotropy = 8
  return emblemTexture
}

let flagTexture: THREE.CanvasTexture | null = null

function getFlagTexture(): THREE.CanvasTexture {
  if (flagTexture) return flagTexture
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#e7e9e2'
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = '#a93a2e'
  ctx.fillRect(0, 184, 512, 72)
  ctx.fillStyle = '#2b3c44'
  ctx.font = 'bold 96px Arial, sans-serif'
  ctx.fillText('UEG', 38, 126)
  ctx.fillStyle = '#2b3c44'
  ctx.font = 'bold 26px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.fillText('地球联合政府', 300, 92)
  ctx.fillStyle = '#67756f'
  ctx.font = '18px Arial, sans-serif'
  ctx.fillText('UNITED EARTH GOVERNMENT', 302, 126)
  flagTexture = new THREE.CanvasTexture(c)
  flagTexture.colorSpace = THREE.SRGBColorSpace
  flagTexture.anisotropy = 4
  return flagTexture
}

export function UegEmblemMaterial() {
  const tex = useMemo(() => getEmblemTexture(), [])
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    [tex],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return <primitive object={mat} attach="material" />
}

export function FlagMaterial() {
  const tex = useMemo(() => getFlagTexture(), [])
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false }),
    [tex],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return <primitive object={mat} attach="material" />
}

export function SignMaterial() {
  const tex = useMemo(() => getSignTexture(), [])
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [tex],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return <primitive object={mat} attach="material" />
}

/* ---------------- 小部件 ---------------- */

export function GlowStrip({
  position,
  size,
  material = MAT.glowWarm,
}: {
  position: [number, number, number]
  size: [number, number, number]
  material?: THREE.Material
}) {
  return (
    <mesh position={position} material={material} raycast={() => null}>
      <boxGeometry args={size} />
    </mesh>
  )
}

export function HazardBand({
  position,
  size,
}: {
  position: [number, number, number]
  size: [number, number, number]
}) {
  const mat = useMemo(() => getHazardMaterial(), [])
  return (
    <mesh position={position} material={mat} raycast={() => null}>
      <boxGeometry args={size} />
    </mesh>
  )
}

export function Floodlight({
  position,
  height = 9,
  light = true,
}: {
  position: [number, number, number]
  height?: number
  light?: boolean
}) {
  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.14, height, 6]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0, height + 0.15, 0]} rotation={[0, 0.55, 0]}>
        <boxGeometry args={[1.2, 0.32, 0.45]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      {light && (
        <mesh position={[0, height + 0.18, 0.24]} rotation={[0, 0.55, 0]} material={MAT.glowWarm} raycast={() => null}>
          <boxGeometry args={[0.98, 0.1, 0.08]} />
        </mesh>
      )}
      <BlinkDot position={[0, height + 0.36, 0]} color="#ff3b30" size={0.08} speed={2.4} />
    </group>
  )
}

export function WindowStrip({
  position,
  size,
}: {
  position: [number, number, number]
  size: [number, number, number]
}) {
  return (
    <mesh position={position} material={MAT.glass} raycast={() => null}>
      <boxGeometry args={size} />
    </mesh>
  )
}

export function Antenna({
  position,
  height = 5,
}: {
  position: [number, number, number]
  height?: number
}) {
  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.06, 0.1, height, 6]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0, height * 0.72, 0]} rotation={[0.35, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.35, 0.05, 0.3, 10]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <BlinkDot position={[0, height, 0]} color="#ff3b30" size={0.1} speed={2.8} />
    </group>
  )
}

export function SatelliteDish({
  position,
  radius = 1.2,
  yaw = 0,
}: {
  position: [number, number, number]
  radius?: number
  yaw?: number
}) {
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <mesh position={[0, 1.1, 0]} rotation={[0, 0, -0.28]} castShadow>
        <cylinderGeometry args={[0.08, 0.12, 2.2, 6]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <group position={[0, 2.2, 0]} rotation={[-0.45, 0, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} castShadow>
          <sphereGeometry args={[radius, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#d6d9d1" roughness={0.55} metalness={0.25} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.08, 0.9]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 1.9, 6]} />
          <primitive object={MAT.steelDark} attach="material" />
        </mesh>
      </group>
      <BlinkDot position={[0, 3.1, 0]} color="#ff4a36" size={0.1} speed={2.6} />
    </group>
  )
}

export function SearchBeam({
  position,
  rotation,
  height = 20,
  radius = 2.4,
  color = '#dff6ff',
  opacity = 0.07,
}: {
  position: [number, number, number]
  rotation: [number, number, number]
  height?: number
  radius?: number
  color?: string
  opacity?: number
}) {
  /** 阶段 N：Fresnel 软边 + 纵向衰减 + 风雪滚动噪声的伪体积光束（替代原平面圆柱贴片） */
  const mat = useMemo(() => createBeamMaterial(color, opacity), [color, opacity])
  useEffect(() => () => mat.dispose(), [mat])
  useFrame((state) => {
    beamClock.value = state.clock.elapsedTime
  })
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, height / 2, 0]} material={mat} raycast={() => null} frustumCulled={false}>
        <cylinderGeometry args={[radius, 0.12, height, 20, 1, true]} />
      </mesh>
    </group>
  )
}

/* ---------------- 地面：场坪 / 道路 / 七向母题 ---------------- */

export const RADIAL_LINES = Array.from({ length: 7 }, (_, i) => {
  const a = (i / 7) * Math.PI * 2
  const r = 7.4
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, yaw: -a }
})
