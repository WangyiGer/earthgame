/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * DigDust —— 挖掘尘土（单 Points draw call，256 粒环形池）
 * =================================================================
 * 原文件丢失。本版按打包产物中残留的实现重建：粒子池、重力、缩放/透明度
 * 衰减曲线、径向渐变贴图与 shader 都照原样，只是把模块级池子搬到了
 * 本文件导出，供 DigTool 调用 spawnDigDust()。
 */
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'

const POOL = 256
/** 重力（m/s²）：月面实际 1.62，但尘土要"落得住"，原实现用 2.6 */
const GRAVITY = 2.6

export interface DigParticle {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  life: number
  scale: number
}

const pool: DigParticle[] = Array.from({ length: POOL }, () => ({
  x: 0,
  y: -9999,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  age: 1,
  life: 0,
  scale: 0,
}))
let cursor = 0

/** 镐头落点喷一簇尘土；dir 为岩面法线（已朝上），count 为粒数 */
export function spawnDigDust(
  x: number,
  y: number,
  z: number,
  dirX: number,
  dirY: number,
  dirZ: number,
  count = 20,
): void {
  const len = Math.hypot(dirX, dirY, dirZ) || 1
  const dx = dirX / len
  const dy = dirY / len
  const dz = dirZ / len
  for (let k = 0; k < count; k++) {
    const p = pool[cursor]
    cursor = (cursor + 1) % POOL
    const ang = Math.random() * Math.PI * 2
    const spread = Math.sqrt(Math.random()) * 0.9
    const speed = 0.7 + Math.random() * 1.4
    p.x = x + (Math.random() - 0.5) * 0.3
    p.y = y + (Math.random() - 0.5) * 0.3
    p.z = z + (Math.random() - 0.5) * 0.3
    p.vx = dx * speed + Math.cos(ang) * spread
    p.vy = dy * speed + 0.5 + Math.random() * 0.7
    p.vz = dz * speed + Math.sin(ang) * spread
    p.age = 0
    p.life = 0.45 + Math.random() * 0.45
    p.scale = 0.1 + Math.random() * 0.16
  }
}

export function getDigParticles(): DigParticle[] {
  return pool
}

/** 64×64 径向渐变贴图 */
function dustTexture(): THREE.Texture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.44, 'rgba(255,255,255,0.5)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

const VERT = /* glsl */ `
  attribute float aScale;
  attribute float aAlpha;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aScale * (300.0 / max(0.001, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`

const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    vec4 t = texture2D(uMap, gl_PointCoord);
    if (t.a * vAlpha < 0.01) discard;
    gl_FragColor = vec4(uColor, t.a * vAlpha);
  }
`

export default function DigDust() {
  const map = useMemo(() => dustTexture(), [])
  const { geometry, posAttr, scaleAttr, alphaAttr } = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const positions = new Float32Array(POOL * 3)
    for (let i = 0; i < POOL; i++) positions[i * 3 + 1] = -9999
    const pos = new THREE.BufferAttribute(positions, 3)
    const scale = new THREE.BufferAttribute(new Float32Array(POOL), 1)
    const alpha = new THREE.BufferAttribute(new Float32Array(POOL), 1)
    pos.setUsage(THREE.DynamicDrawUsage)
    scale.setUsage(THREE.DynamicDrawUsage)
    alpha.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('position', pos)
    geo.setAttribute('aScale', scale)
    geo.setAttribute('aAlpha', alpha)
    return { geometry: geo, posAttr: pos, scaleAttr: scale, alphaAttr: alpha }
  }, [])

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: map },
          uColor: { value: new THREE.Color('#a89f8e') },
        },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
      }),
    [map],
  )

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
      map.dispose()
    },
    [geometry, material, map],
  )

  const hadLive = useRef(false)

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 1e-4), 0.05)
    const parts = pool
    const pos = posAttr.array as Float32Array
    const sizes = scaleAttr.array as Float32Array
    const alphas = alphaAttr.array as Float32Array
    let live = 0
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]
      if (p.age >= p.life) {
        if (hadLive.current) {
          alphas[i] = 0
          pos[i * 3 + 1] = -9999
        }
        continue
      }
      p.age += dt
      p.vy -= GRAVITY * dt
      const damp = Math.max(0, 1 - 1.6 * dt)
      p.vx *= damp
      p.vz *= damp
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      const t = Math.min(1, p.age / p.life)
      pos[i * 3] = p.x
      pos[i * 3 + 1] = p.y
      pos[i * 3 + 2] = p.z
      sizes[i] = p.scale * (1 + t * 1.7)
      alphas[i] = (1 - t) * 0.75
      if (p.age < p.life) live++
    }
    if (live > 0 || hadLive.current) {
      posAttr.needsUpdate = true
      scaleAttr.needsUpdate = true
      alphaAttr.needsUpdate = true
    }
    hadLive.current = live > 0
  })

  return <points geometry={geometry} material={material} frustumCulled={false} raycast={() => null} />
}
