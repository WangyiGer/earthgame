/**
 * 远景光斑贴图（宏观 LOD 专用）
 * ---------------------------------------------------------------------------
 * 全部程序化生成，不引入任何图片资源：
 *   - `radialGlow()`：径向渐变，用于地面光晕 / Sprite 航灯；
 *   - `pointSprite()`：更小更硬的核心，用于灯塔中心的高亮。
 * 贴图按需创建并缓存，几十个设施共用同一份，显存成本为零。
 */

import * as THREE from 'three'

let glowTex: THREE.CanvasTexture | null = null
let coreTex: THREE.CanvasTexture | null = null

function makeCanvas(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  return { canvas, ctx }
}

/** 柔和外晕：中心实、边缘完全透明，适合 additive 叠加 */
export function radialGlowTexture(): THREE.Texture | null {
  if (glowTex) return glowTex
  const made = makeCanvas(128)
  if (!made) return null
  const { canvas, ctx } = made
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.18, 'rgba(255,255,255,0.72)')
  g.addColorStop(0.42, 'rgba(255,255,255,0.26)')
  g.addColorStop(0.7, 'rgba(255,255,255,0.06)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  glowTex = new THREE.CanvasTexture(canvas)
  glowTex.colorSpace = THREE.SRGBColorSpace
  glowTex.wrapS = THREE.ClampToEdgeWrapping
  glowTex.wrapT = THREE.ClampToEdgeWrapping
  glowTex.generateMipmaps = false
  return glowTex
}

/** 更紧的核心：灯塔中心那一点刺眼的白 */
export function pointSpriteTexture(): THREE.Texture | null {
  if (coreTex) return coreTex
  const made = makeCanvas(64)
  if (!made) return null
  const { canvas, ctx } = made
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.25, 'rgba(255,255,255,0.9)')
  g.addColorStop(0.5, 'rgba(255,255,255,0.28)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  coreTex = new THREE.CanvasTexture(canvas)
  coreTex.colorSpace = THREE.SRGBColorSpace
  coreTex.wrapS = THREE.ClampToEdgeWrapping
  coreTex.wrapT = THREE.ClampToEdgeWrapping
  coreTex.generateMipmaps = false
  return coreTex
}
