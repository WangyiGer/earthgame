/**
 * 领航员号空间站内部 · 气闸门与走廊标识：AirlockGate / DoorLockScreen / SteamVent / RouteDoorSign / StationWindowBand
 * 自 StationInterior.tsx 拆出（2026-12-18），对外经 StationInterior.tsx 统一再导出。
 */

import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useFrame } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import AirlockDoor from './AirlockDoor'
import { useDisposeOnUnmount } from './useDisposeOnUnmount'
import { STATION_AIRLOCK_ID, STATION_AIRLOCK, STATION_RING } from '../game/stationLayout'
import { ASTRO, CANOPY_BASE_Y, PIPE_R, frosted, mergedColoredRods, mergedRBoxes, resin } from './station/StationAstroneerKit'
import { RAYCAST_OFF, makeLockTexture, useStationAssets } from './stationInteriorCore'
import { registerAimTarget } from './facility/aimTargetRegistry'
import { STATION_AIRLOCK_KEY } from './aimStaticTargets'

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

/** §CM 气闸舱两侧粗管线（§223）：3 段异色圆管 → 1 个顶点色合并 mesh。原在组件内每次渲染新建数组 → memo 只能空依赖；提到模块级 */
const LINK_PIPES = [
  { z: 0.74, y: 1.86, c: ASTRO.orange },
  { z: -0.74, y: 1.86, c: ASTRO.teal },
  { z: 0.74, y: 2.02, c: ASTRO.honey },
]

export function AirlockGate() {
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
  // 阶段 CD：门洞同材质的成对圆角件各并 1 mesh —— 侧墙×2+门楣 3→1、橙立柱×2 2→1、
  // 厅侧门套立柱×2+顶横梁 3→1；地面警示条正对两片 2→1（共 10 → 4）
  const gateGeos = useMemo(() => {
    const walls = mergedRBoxes([
      { p: [WALL_X, CANOPY_BASE_Y / 2, JAMB_Z], s: [0.3, CANOPY_BASE_Y, JAMB_W], rad: 0.03 },
      { p: [WALL_X, CANOPY_BASE_Y / 2, -JAMB_Z], s: [0.3, CANOPY_BASE_Y, JAMB_W], rad: 0.03 },
      { p: [STATION_AIRLOCK.x, (0.92 + topY) / 2, 0], s: [0.14, topY - 0.92, 1.7], rad: 0.03 },
    ])
    const trims = mergedRBoxes([
      { p: [WALL_X + 0.18, CANOPY_BASE_Y / 2, 0.15], s: [0.1, CANOPY_BASE_Y, 0.1], rad: 0.04 },
      { p: [WALL_X + 0.18, CANOPY_BASE_Y / 2, -0.15], s: [0.1, CANOPY_BASE_Y, 0.1], rad: 0.04 },
    ])
    const hallFrame = mergedRBoxes([
      { p: [1.54, 2.05 / 2, 0.9], s: [0.1, 2.05, 0.1], rad: 0.03 },
      { p: [1.54, 2.05 / 2, -0.9], s: [0.1, 2.05, 0.1], rad: 0.03 },
      { p: [1.54, 2.05, 0], s: [0.1, 0.1, 1.9], rad: 0.03 },
    ])
    const hz = [1, -1].map((side) => {
      const g = new THREE.PlaneGeometry(0.36, 0.1)
      g.rotateX(-Math.PI / 2)
      g.translate(WALL_X, 0.216, side * 0.86)
      return g
    })
    const hazards = mergeGeometries(hz, false) ?? new THREE.BufferGeometry()
    hz.forEach((g) => g.dispose())
    return { walls, trims, hallFrame, hazards }
  }, [JAMB_W, JAMB_Z, topY])
  useDisposeOnUnmount(gateGeos.walls, gateGeos.trims, gateGeos.hallFrame, gateGeos.hazards)
  return (
    <group ref={(g) => registerAimTarget(STATION_AIRLOCK_KEY, g)}>
      {/* 门洞腔体侧墙 + 门楣封口：暖白圆角（阶段 CD 合 1 mesh） */}
      <mesh geometry={gateGeos.walls} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </mesh>
      {/* 门洞前缘立柱：亮橙圆角（Astroneer 门框语义；阶段 CD 两柱合 1 mesh） */}
      <mesh geometry={gateGeos.trims} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.orange)} />
      </mesh>
      {/* 门洞口警示条（腔体两侧地面；阶段 CD 两片合 1 mesh） */}
      <mesh geometry={gateGeos.hazards} raycast={RAYCAST_OFF}>
        <meshBasicMaterial color={ASTRO.orange} toneMapped={false} />
      </mesh>
      <AirlockDoor
        id={STATION_AIRLOCK_ID}
        position={[STATION_AIRLOCK.x, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}
        width={1.5}
        height={0.92}
        color={ASTRO.orange}
      />
      {/* §245 到站厅隔墙开口的收口框（着色器在 x≈1.54 切开 ±0.86 / y<2.05）：
          两立柱 + 顶横梁阶段 CD 合 1 mesh */}
      <mesh geometry={gateGeos.hallFrame} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey)} />
      </mesh>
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

export /** §149 电影感：门锁状态屏（绿 UNLOCKED / 红 LOCKED，随门态切换，参考帧左侧小屏） */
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

export /** §149 电影感：门区蒸汽氛围（Additive Points 单 draw call，缓慢升腾，参考帧左侧蒸汽） */
function SteamVent() {
  const ref = useRef<THREE.Points>(null)
  // 体积压小：60 颗 × size 0.2 在 2m 近距下每颗约 100px，叠加后读成一排镜头水渍
  const count = 38
  /** 柔边径向蒸汽贴图：替换 PointsMaterial 默认方形点精灵，避免白色方块雨 */
  const sprite = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 64
    const ctx = c.getContext('2d')!
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,0.55)')
    g.addColorStop(0.42, 'rgba(228,243,255,0.22)')
    g.addColorStop(1, 'rgba(210,232,248,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  useEffect(() => () => sprite.dispose(), [sprite])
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
      <pointsMaterial
        map={sprite}
        color="#d6ebfa"
        size={0.075}
        sizeAttenuation
        transparent
        opacity={0.12}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  )
}

// ---------------------------------------------------------------------------
// 站内独立曝光
// ---------------------------------------------------------------------------

export /**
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

const WINDOW_BAND_H = 1.12
const WINDOW_BAND_Y = 0.96

/** 舷窗带上下窗框（2 道同参圆环）→ 1 个合并几何 */
function buildWindowBandFrames(): THREE.BufferGeometry {
  const geos = [0.4, 1.52].map((y) => {
    const g = new THREE.TorusGeometry(7.43, 0.02, 6, 120)
    g.rotateX(-Math.PI / 2)
    g.translate(0, y, 0)
    return g
  })
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

/** 舷窗带竖向窗梃 ×24（同参方盒）→ 1 个合并几何（阶段 CA：27 mesh → 3） */
function buildWindowBandMullions(): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = []
  const m = new THREE.Matrix4()
  for (let i = 0; i < 24; i++) {
    const a = (Math.PI * 2 * i) / 24
    const g = new THREE.BoxGeometry(0.05, WINDOW_BAND_H, 0.07)
    m.makeRotationY(-a).setPosition(Math.cos(a) * 7.43, WINDOW_BAND_Y, Math.sin(a) * 7.43)
    g.applyMatrix4(m)
    geos.push(g)
  }
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

export /**
 * §245 舷窗玻璃带：与 StationModel 着色器裁出的开口严格对齐
 * （外筒 r=7.42、y 0.40…1.52）。只补一层极淡的玻璃反射与上下窗框，
 * 不做自发光 —— 旧版把窗带做成发光实心板，窗外景全被挡死。
 */
function StationWindowBand() {
  const framesGeo = useMemo(buildWindowBandFrames, [])
  const mullionsGeo = useMemo(buildWindowBandMullions, [])
  useDisposeOnUnmount(framesGeo, mullionsGeo)
  return (
    <group position={[STATION_RING.cx, 0, STATION_RING.cz]}>
      <mesh position={[0, WINDOW_BAND_Y, 0]} raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[7.42, 7.42, WINDOW_BAND_H, 96, 1, true]} />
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
      <mesh name="station-window-band-frames" geometry={framesGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial color="#8e99a6" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh name="station-window-band-mullions" geometry={mullionsGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial color="#8e99a6" metalness={0.5} roughness={0.45} />
      </mesh>
    </group>
  )
}
