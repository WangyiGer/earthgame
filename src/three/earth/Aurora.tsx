/**
 * 极光（B5 地球夜景 · §142 后续）
 * ---------------------------------------------------------------------------
 * 两极各一圈「极光帷幕」：贴着极区上空的开口圆环（锥口微张），灰度帷幕贴图
 * 由材质 color 染色——太阳系=翠绿，比邻星系=红矮星橙红（耀斑活动频发的星球）。
 * 纯装饰：additive + depthWrite off，不参与拾取、不进碰撞；随 EarthRoot 自转。
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { EARTH_R } from '../earthMath'
import { useGame } from '../../store/useStore'

/** 灰度帷幕贴图：横向条纹簇（重复周期无缝）+ 纵向 alpha 包络（底部起、中上最亮、顶部收） */
function makeCurtainTexture(): THREE.CanvasTexture {
  const W = 1024
  const H = 256
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(W, H)
  // 周期噪声：三组不同频率正弦叠加（x 取模 2π 保证横向无缝）
  const wave = (x: number, f: number, p: number) => Math.sin(x * f * Math.PI * 2 + p)
  for (let x = 0; x < W; x++) {
    const u = x / W
    // 每列基础亮度：低频成「束」，高频加碎纹
    const beam = 0.55 + 0.45 * Math.max(0, wave(u, 6, 1.7) * 0.6 + wave(u, 17, 4.2) * 0.3 + wave(u, 41, 0.6) * 0.1)
    for (let y = 0; y < H; y++) {
      const v = y / H // 0=环底 → 1=环顶
      // 纵向包络：v≈0.32 处最亮，向上下两翼衰减（底缘快速收口=极光「根」）
      const env = Math.exp(-Math.pow((v - 0.32) / 0.26, 2)) * (1 - Math.pow(v, 2.6))
      // 纵向细丝抖动
      const fil = 0.78 + 0.22 * Math.sin(u * 431 + v * 9 + beam * 5)
      const a = Math.max(0, Math.min(1, beam * env * fil))
      const i = (y * W + x) * 4
      img.data[i] = 255
      img.data[i + 1] = 255
      img.data[i + 2] = 255
      img.data[i + 3] = Math.round(a * 255)
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 极光环参数：极角（纬度）+ 高度 + 两层错相 */
const RINGS: { lat: number; h: number; yOff: number; op: number; drift: number }[] = [
  { lat: 1.06, h: 2.9, yOff: 0, op: 0.34, drift: 0.006 },
  { lat: 1.0, h: 3.6, yOff: 0.35, op: 0.2, drift: -0.004 },
]

function PolarCurtain({ south }: { south: boolean }) {
  // 两层帷幕各自一张贴图实例（offset 独立漂移；clone 随卸载一并 dispose）
  const texs = useMemo(() => {
    const base = makeCurtainTexture()
    return [base, base.clone()]
  }, [])
  const matA = useRef<THREE.MeshBasicMaterial>(null)
  const matB = useRef<THREE.MeshBasicMaterial>(null)
  const groupRef = useRef<THREE.Group>(null)
  const starSystem = useGame((s) => s.starSystem)
  useEffect(
    () => () => {
      texs[0].dispose()
      texs[1].dispose()
    },
    [texs],
  )
  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    if (groupRef.current) groupRef.current.rotation.y += delta * 0.015
    if (matA.current) {
      matA.current.map!.offset.x += delta * RINGS[0].drift
      matA.current.opacity = RINGS[0].op * (0.82 + 0.18 * Math.sin(t * 0.9 + (south ? 2.1 : 0)))
    }
    if (matB.current) {
      matB.current.map!.offset.x += delta * RINGS[1].drift
      matB.current.opacity = RINGS[1].op * (0.82 + 0.18 * Math.sin(t * 1.3 + (south ? 1.3 : 3.4)))
    }
  })
  // 太阳系=冷青蓝极光（与冰封地球/喷流冷色调统一）；比邻星=红矮星耀发频发 → 橙红极光
  const color = starSystem === 'proxima' ? '#ff8a5a' : '#5fd8ff'
  const sign = south ? -1 : 1
  return (
    <group ref={groupRef} scale={[1, sign, 1]}>
      {RINGS.map((r, i) => {
        const lat = r.lat
        const y = EARTH_R * Math.sin(lat) + r.yOff
        const rad = EARTH_R * Math.cos(lat) * 1.07
        return (
          <mesh key={i} position={[0, y, 0]} raycast={() => null}>
            <cylinderGeometry args={[rad * 1.18, rad * 0.94, r.h, 96, 1, true]} />
            <meshBasicMaterial
              ref={i === 0 ? matA : matB}
              map={texs[i]}
              color={color}
              transparent
              opacity={r.op}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
        )
      })}
    </group>
  )
}

export default function Aurora() {
  return (
    <group>
      <PolarCurtain south={false} />
      <PolarCurtain south />
    </group>
  )
}
