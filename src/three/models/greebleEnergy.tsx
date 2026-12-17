/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * Greebles 发光/喷流件：航灯 / 辉光环 / 等离子柱 / 等离子射流 / 蒸汽 / 火花 / 城市灯点
 * 自 Greebles.tsx 拆出（2026-12-18），对外经 Greebles.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { GLASS_WARM } from './greebleCore'

/** 航灯（呼吸闪烁的红/蓝点） */
export function BlinkDot({
  position,
  color = '#ff3b30',
  size = 0.055,
  speed = 2.2,
}: {
  position: [number, number, number]
  color?: string
  size?: number
  speed?: number
}) {
  const ref = useRef<THREE.MeshBasicMaterial>(null)
  useFrame((s) => {
    if (ref.current) ref.current.opacity = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(s.clock.elapsedTime * speed))
  })
  return (
    <mesh position={position} raycast={() => null}>
      <sphereGeometry args={[size, 8, 8]} />
      <meshBasicMaterial ref={ref} color={color} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  )
}

/** 发光环（additive 圆环） */
export function GlowRing({
  radius,
  tube = 0.05,
  color,
  y = 0,
  opacity = 0.65,
  tilt = Math.PI / 2,
  arc,
}: {
  radius: number
  tube?: number
  color: string
  y?: number
  opacity?: number
  tilt?: number
  arc?: number
}) {
  return (
    <mesh position={[0, y, 0]} rotation={[tilt, 0, 0]} raycast={() => null}>
      <torusGeometry args={[radius, tube, 8, arc ? 20 : 40, arc]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  )
}

/* ---------------- 连续等离子射流纹理 ---------------- */

let plumeTex: THREE.CanvasTexture | null = null

/**
 * 连续等离子体纹理：纵向（V）连续流动的湍流，无机械分段。
 * 低分辨率 value-noise 网格双线性插值 → 平滑连续的明暗团块，
 * 再叠加纵向细丝（等离子纤维）。柱面 UV：U 绕圆周、V 沿高度。
 */
function getPlumeTexture(): THREE.CanvasTexture {
  if (plumeTex) return plumeTex
  const W = 128
  const H = 512
  // 低网格随机（value noise），网格 16 x 64
  const gw = 16
  const gh = 64
  const grid = new Float32Array(gw * gh)
  for (let i = 0; i < grid.length; i++) grid[i] = Math.random()
  const smooth = (t: number) => t * t * (3 - 2 * t)
  const sample = (x: number, y: number) => {
    const x0 = Math.floor(x) % gw
    const y0 = Math.floor(y) % gh
    const x1 = (x0 + 1) % gw
    const y1 = (y0 + 1) % gh
    const fx = smooth(x - Math.floor(x))
    const fy = smooth(y - Math.floor(y))
    const v00 = grid[y0 * gw + x0]
    const v10 = grid[y0 * gw + x1]
    const v01 = grid[y1 * gw + x0]
    const v11 = grid[y1 * gw + x1]
    return (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy
  }

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const img = ctx0(canvas)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n = sample((x / W) * gw, (y / H) * gh)
      // 纵向等离子细丝（高频细条纹）
      const fiber = 0.5 + 0.5 * Math.sin(x * 2.7 + y * 0.08)
      let v = 0.35 + n * 0.75 + fiber * 0.12
      v = Math.max(0, Math.min(1, v))
      const c = Math.round(v * 255)
      const idx = (y * W + x) * 4
      img.data[idx] = c
      img.data[idx + 1] = c
      img.data[idx + 2] = c
      img.data[idx + 3] = 255
    }
  }
  const ctx = canvas.getContext('2d')!
  ctx.putImageData(img, 0, 0)
  plumeTex = new THREE.CanvasTexture(canvas)
  plumeTex.wrapS = THREE.RepeatWrapping
  plumeTex.wrapT = THREE.RepeatWrapping
  plumeTex.colorSpace = THREE.SRGBColorSpace
  plumeTex.anisotropy = 4
  return plumeTex
}

function ctx0(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  return ctx.createImageData(canvas.width, canvas.height)
}

/** 连续等离子光柱（内核白热 + 中层蓝 + 外晕，湍流纹理连续流动，无机械分段） */
export function PlumeColumn({
  height = 16,
  rBottom = 1.15,
  rTop = 0.62,
  coreColor = '#e8f6ff',
  midColor = '#80c8ff',
  haloColor = '#4aa8e8',
  origin = [0, 0, 0] as [number, number, number],
}: {
  height?: number
  rBottom?: number
  rTop?: number
  coreColor?: string
  midColor?: string
  haloColor?: string
  origin?: [number, number, number]
}) {
  const plume = useMemo(() => getPlumeTexture(), [])
  const coreRef = useRef<THREE.MeshBasicMaterial>(null)
  const midRef = useRef<THREE.MeshBasicMaterial>(null)
  const haloRef = useRef<THREE.MeshBasicMaterial>(null)

  useFrame((s, delta) => {
    const dt = Math.min(delta, 0.05)
    // 连续等离子湍流：纹理向下滚动，图案看起来自下而上连续流动
    plume.offset.y -= dt * 1.1
    // 整体轻微呼吸（保持连续，不产生分段）
    const t = 0.9 + 0.1 * Math.sin(s.clock.elapsedTime * 1.7)
    if (coreRef.current) coreRef.current.opacity = 0.92 * t
    if (midRef.current) midRef.current.opacity = 0.5 * t
    if (haloRef.current) haloRef.current.opacity = 0.24 * (0.85 + 0.15 * Math.sin(s.clock.elapsedTime * 1.1))
  })
  return (
    <group position={origin}>
      {/* 外晕：连续、宽、淡 */}
      <mesh position={[0, height / 2, 0]} raycast={() => null} userData={{ noFit: true }}>
        <cylinderGeometry args={[rBottom * 1.4, rTop * 1.75, height, 20, 1, true]} />
        <meshBasicMaterial ref={haloRef} map={plume} color={haloColor} transparent opacity={0.24} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* 中层：连续蓝色等离子 */}
      <mesh position={[0, height / 2, 0]} raycast={() => null} userData={{ noFit: true }}>
        <cylinderGeometry args={[rBottom * 0.95, rTop * 1.15, height, 18, 1, true]} />
        <meshBasicMaterial ref={midRef} map={plume} color={midColor} transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* 内核：白热连续核心（Bloom 拾取） */}
      <mesh position={[0, height / 2, 0]} raycast={() => null} userData={{ noFit: true }}>
        <cylinderGeometry args={[rBottom * 0.42, rTop * 0.5, height, 14, 1, true]} />
        <meshBasicMaterial ref={coreRef} map={plume} color={coreColor} transparent opacity={0.92} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      {/* 喷口约束环：仅底部 2 道细环（机械锚点，不形成全高分段） */}
      {[0.18, 0.5].map((f, i) => (
        <mesh key={`nozzle-ring-${i}`} position={[0, f, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
          <torusGeometry args={[rBottom * (1.05 + f * 0.3), Math.max(0.025, height * 0.012), 8, 28]} />
          <meshStandardMaterial color="#2a333d" metalness={0.85} roughness={0.4} emissive={new THREE.Color(haloColor)} emissiveIntensity={0.4} />
        </mesh>
      ))}
      {/* 底部喷口辉光盘（明亮） */}
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[rBottom * 1.05, 32]} />
        <meshBasicMaterial color={coreColor} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* 底部外晕盘 */}
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[rBottom * 0.9, rBottom * 2.6, 32]} />
        <meshBasicMaterial color={midColor} transparent opacity={0.28} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

/* ---------------- 终极等离子射流 PlasmaJet（2026-10-29 用户指令：狂暴等离子） ---------------- */

/**
 * 等离子湍流着色器：顶点热扰动（轮廓沸腾）+ 纹理双速滚动 + 噪点明暗爆闪。
 * 四层叠加（外晕/晕/中层/白热核），每层不同扰动幅度与滚动速度。
 */
const PLASMA_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uWobble;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float w = sin(p.y * 0.42 + uTime * 6.3) * 0.6 + sin(p.y * 1.55 - uTime * 10.7) * 0.28 + sin(p.y * 3.1 + uTime * 15.2) * 0.12;
    p.x *= 1.0 + w * uWobble;
    p.z *= 1.0 + w * uWobble;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

const PLASMA_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uSpeed;
  uniform float uOpacity;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    vec2 uv = vUv;
    uv.y -= uTime * uSpeed;
    uv.x += sin(vUv.y * 6.0 + uTime * 2.1) * 0.015;
    float n = texture2D(uMap, uv).r;
    float n2 = texture2D(uMap, uv * vec2(1.7, 0.55) + vec2(0.31, -uTime * uSpeed * 0.6)).r;
    float turb = n * 0.65 + n2 * 0.55;
    float flicker = 0.82 + 0.28 * sin(uTime * 17.0 + vUv.y * 9.0);
    vec3 col = uColor * (0.5 + turb * 1.35) * flicker;
    gl_FragColor = vec4(col, uOpacity * (0.30 + turb * 1.05) * flicker);
  }
`

function makePlasmaMat(map: THREE.Texture, color: string, opacity: number, speed: number, wobble: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: map },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uSpeed: { value: speed },
      uWobble: { value: wobble },
    },
    vertexShader: PLASMA_VERT,
    fragmentShader: PLASMA_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  })
}

/**
 * PlasmaJet — 狂暴等离子射流（发动机光柱终极版）
 * - 四层湍流柱 + 着色器热扰动（轮廓沸腾），亮度极高（toneMapped=false，Bloom 全拾取）
 * - 喷口/中段/顶部三盏点光源照亮塔身与冰面
 * - 地面蓝色反光盘（冰原大面积冷光反射）
 * - 神迹光束（God-Ray 扇）：柱体向外发散的辐射光片
 */
export function PlasmaJet({
  height = 14,
  rBottom = 0.5,
  rTop = 0.26,
  origin = [0, 0, 0] as [number, number, number],
  coreColor = '#f4fbff',
  midColor = '#8fd0ff',
  haloColor = '#3f96e8',
  calm = false,
}: {
  height?: number
  rBottom?: number
  rTop?: number
  origin?: [number, number, number]
  coreColor?: string
  midColor?: string
  haloColor?: string
  /** 电影近景克制态：四层等离子/神迹片/点光源整体降亮（默认 false 保持远景狂暴） */
  calm?: boolean
}) {
  const plume = useMemo(() => getPlumeTexture(), [])
  const dim = calm ? 0.32 : 1
  const mats = useMemo(
    () => [
      makePlasmaMat(plume, haloColor, 0.55 * dim, 0.55, 0.10), // 外晕
      makePlasmaMat(plume, midColor, 0.85 * dim, 0.95, 0.16),  // 中层
      makePlasmaMat(plume, coreColor, 1.15 * dim, 1.45, 0.07), // 白热核
      makePlasmaMat(plume, '#ffffff', 1.5 * dim, 2.1, 0.035),  // 内芯细丝
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [plume, dim],
  )
  const groundMat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({
      map: getSoftCircleTex(),
      color: new THREE.Color(midColor),
      transparent: true,
      opacity: 0.34 * dim,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
    return m
  }, [midColor, dim])

  useFrame((s, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = s.clock.elapsedTime
    for (const m of mats) {
      m.uniforms.uTime.value += dt
    }
    // 爆闪：整体亮度随机脉动（伪噪声，非正弦）
    const burst = 0.86 + 0.20 * Math.sin(t * 9.7) * Math.sin(t * 3.3 + 1.7) + 0.08 * Math.sin(t * 23.0)
    mats[3].uniforms.uOpacity.value = 1.5 * burst * dim
    mats[2].uniforms.uOpacity.value = 1.15 * (0.9 + 0.14 * Math.sin(t * 5.1)) * dim
    groundMat.opacity = (0.30 + 0.10 * Math.sin(t * 2.2)) * dim
  })

  return (
    <group position={origin}>
      {/* 四层湍流柱（半径逐层收窄，速度逐层加快） */}
      <mesh position={[0, height / 2, 0]} raycast={() => null} userData={{ noFit: true }}>
        <cylinderGeometry args={[rBottom * 1.9, rTop * 2.6, height * 1.02, 28, 24, true]} />
        <primitive object={mats[0]} attach="material" />
      </mesh>
      <mesh position={[0, height / 2, 0]} raycast={() => null} userData={{ noFit: true }}>
        <cylinderGeometry args={[rBottom * 1.12, rTop * 1.5, height * 1.01, 24, 24, true]} />
        <primitive object={mats[1]} attach="material" />
      </mesh>
      <mesh position={[0, height / 2, 0]} raycast={() => null} userData={{ noFit: true }}>
        <cylinderGeometry args={[rBottom * 0.52, rTop * 0.72, height, 18, 24, true]} />
        <primitive object={mats[2]} attach="material" />
      </mesh>
      <mesh position={[0, height / 2, 0]} raycast={() => null} userData={{ noFit: true }}>
        <cylinderGeometry args={[rBottom * 0.2, rTop * 0.3, height * 0.98, 12, 24, true]} />
        <primitive object={mats[3]} attach="material" />
      </mesh>

      {/* 喷口白热盘 + 冲击光环 */}
      <mesh position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[rBottom * 1.45, 40]} />
        <meshBasicMaterial color={coreColor} transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[rBottom * 1.2, rBottom * 4.2, 48]} />
        <meshBasicMaterial color={midColor} transparent opacity={0.32} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>

      {/* 冰面蓝色反光盘（羽化边缘，光柱照亮冰原） */}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} material={groundMat}>
        <circleGeometry args={[rBottom * 11, 48]} />
      </mesh>

      {/* 神迹光束扇（God-Ray 辐射片 x6，柔化窄片） */}
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2
        return (
          <mesh
            key={`ray-${i}`}
            position={[Math.cos(a) * rBottom * 1.9, height * 0.2, Math.sin(a) * rBottom * 1.9]}
            rotation={[0, -a + Math.PI / 2, -0.95]}
            raycast={() => null}
            userData={{ noFit: true }}
          >
            <planeGeometry args={[height * 0.55, rBottom * 1.6]} />
            <meshBasicMaterial color={haloColor} transparent opacity={0.042 * dim} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        )
      })}

      {/* 点光源：光柱照亮发动机与冰面（喷口/中段/上段） */}
      <pointLight position={[0, 1.6, 0]} color={coreColor} intensity={26 * dim} distance={34} decay={1.6} />
      <pointLight position={[0, height * 0.45, 0]} color={midColor} intensity={16 * dim} distance={26} decay={1.6} />
      <pointLight position={[0, height * 0.85, 0]} color={haloColor} intensity={10 * dim} distance={20} decay={1.6} />
    </group>
  )
}

/* ---------------- 自然飘散蒸汽 ---------------- */

let softCircleTex: THREE.CanvasTexture | null = null

/** 软圆粒子纹理：径向渐变白圆（柔和的蒸汽/烟团） */
function getSoftCircleTex(): THREE.CanvasTexture {
  if (softCircleTex) return softCircleTex
  const S =128
  const canvas = document.createElement('canvas')
  canvas.width = S
  canvas.height = S
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  g.addColorStop(0, 'rgba(255,255,255,0.9)')
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)')
  g.addColorStop(0.7, 'rgba(255,255,255,0.14)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
  softCircleTex = new THREE.CanvasTexture(canvas)
  softCircleTex.colorSpace = THREE.SRGBColorSpace
  return softCircleTex
}

/**
 * SteamPlume — 自然飘散的蒸汽/烟（一组软圆 Sprite，上升、漂移、扩大、淡出，循环）。
 * 用于冷却塔顶 / 烟囱，替代规整的静态白帽。
 */
export function SteamPlume({
  origin = [0, 0, 0] as [number, number, number],
  count = 7,
  rise = 1.3,
  size = 0.5,
  duration = 3.2,
  color = '#dfeaf2',
  drift = 0.35,
}: {
  origin?: [number, number, number]
  count?: number
  rise?: number
  size?: number
  duration?: number
  color?: string
  drift?: number
}) {
  const tex = useMemo(() => getSoftCircleTex(), [])
  // 每个 puff：Sprite（自带 material）+ 随机参数
  const puffs = useMemo(() => {
    return Array.from({ length: count }, (_, i) => {
      const mat = new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(color), transparent: true, opacity: 0, depthWrite: false })
      const sprite = new THREE.Sprite(mat)
      return {
        sprite,
        mat,
        seed: i / count,
        dx: (Math.random() - 0.5) * 2,
        dz: (Math.random() - 0.5) * 2,
        sway: Math.random() * Math.PI * 2,
      }
    })
  }, [tex, count, color])

  useFrame((s) => {
    const t = s.clock.elapsedTime
    for (const p of puffs) {
      const life = (((t / duration) + p.seed) % 1 + 1) % 1
      const ease = life * life * (3 - 2 * life)
      const swayX = Math.sin(t * 0.8 + p.sway) * drift * 0.3
      p.mat.opacity = life < 0.15 ? (life / 0.15) * 0.5 : 0.5 * (1 - Math.max(0, (life - 0.35) / 0.65))
      const sc = size * (0.4 + ease * 1.1)
      p.sprite.position.set(
        origin[0] + p.dx * drift * ease + swayX,
        origin[1] + ease * rise,
        origin[2] + p.dz * drift * ease
      )
      p.sprite.scale.set(sc, sc, 1)
    }
  })

  return (
    <group>
      {puffs.map((p, i) => (
        <primitive key={i} object={p.sprite} />
      ))}
    </group>
  )
}

/** 上升火星粒子（Points，光柱内热气流） */
export function RisingSparks({
  count = 48,
  radius = 0.9,
  height = 12,
  color = '#cfeeff',
  speed = 1.6,
  origin = [0, 0, 0] as [number, number, number],
  name,
}: {
  count?: number
  radius?: number
  height?: number
  color?: string
  speed?: number
  origin?: [number, number, number]
  name?: string
}) {
  const ref = useRef<THREE.Points>(null)
  const { positions, seeds } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const seeds = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const a = (i * 2.399) % (Math.PI * 2)
      const r = Math.sqrt((i % 17) / 17) * radius
      positions[i * 3] = Math.cos(a) * r
      positions[i * 3 + 1] = ((i * 0.618) % 1) * height
      positions[i * 3 + 2] = Math.sin(a) * r
      seeds[i] = (i * 0.7549) % 1
    }
    return { positions, seeds }
  }, [count, radius, height])

  useFrame((s) => {
    if (!ref.current) return
    const arr = ref.current.geometry.attributes.position.array as Float32Array
    const t = s.clock.elapsedTime * speed
    for (let i = 0; i < count; i++) {
      const y = (seeds[i] * height + t * (0.6 + seeds[i] * 0.8)) % height
      arr[i * 3 + 1] = y
    }
    ref.current.geometry.attributes.position.needsUpdate = true
  })

  return (
    <points ref={ref} name={name} position={origin} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial map={getSoftCircleTex()} alphaTest={0.01} color={color} size={0.07} transparent opacity={0.75} blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation />
    </points>
  )
}

/** 城市灯点阵（穹顶/居住区夜景，Points） */
export function CityLights({
  count = 72,
  radius = 1.8,
  yMin = 0.1,
  yMax = 0.9,
  color = GLASS_WARM,
  size = 0.075,
}: {
  count?: number
  radius?: number
  yMin?: number
  yMax?: number
  color?: string
  size?: number
}) {
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const a = i * 2.399
      const r = Math.sqrt((i % 23) / 23) * radius
      arr[i * 3] = Math.cos(a) * r
      arr[i * 3 + 1] = yMin + ((i * 0.382) % 1) * (yMax - yMin)
      arr[i * 3 + 2] = Math.sin(a) * r
    }
    return arr
  }, [count, radius, yMin, yMax])
  return (
    <points raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial map={getSoftCircleTex()} alphaTest={0.01} color={color} size={size} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation />
    </points>
  )
}
