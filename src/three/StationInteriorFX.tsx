import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { STATION_RING, STATION_HOLO_TABLE_R } from '../game/stationLayout'
import { useDisposeOnUnmount } from './useDisposeOnUnmount'
import { registerAimTarget } from './facility/aimTargetRegistry'
import { STATION_ATRIUM_HOLO_KEY } from './aimStaticTargets'

/**
 * 站内动态叠加层 v2（电影还原 · 环形中庭构型，2026-11-14）
 * ----------------------------------------------------------------
 * 站体几何由 SM_StationInterior.glb 提供（Blender 环形中庭管线：外筒白甲板列 +
 * 通长舷窗带、内筒回廊玻璃、立柱×12、设备龛×6）。本文件只补 GLB 做不到的
 * 「动态/发光」部分，全部为零贴图依赖的 CanvasTexture + 薄几何，不注册碰撞
 * （行走域与实体道具碰撞在 src/game/stationLayout.ts 纯函数 + ModelWrapper）：
 *
 *   HolographicConsole  中庭中央：旋转全息地球 + 上升扫描环（隔着回廊玻璃看）
 *   WindowEarth         舷窗外：半径 36 的地球撑满舷窗带（张角约 61°）+ 云层 + 大气辉光
 *   RingGuide           环形回廊：地面导视光环 + 青蓝引导灯点列 + 扶手管/顶部桥架
 *   TelemetryScreens    外筒壁遥测屏 ×3（CanvasTexture 电影式数据屏）
 *   EmergencyBeacons    设备龛上沿应急红灯 ×6（缓慢脉冲，应急氛围）
 *
 * 布局真值：STATION_RING（环心 -7.38）；环廊行走带 r 3.82…7.24。
 */

const RAYCAST_OFF = () => null
// §223 Astroneer：全息/导视统一青绿 Token（替代冷青 #58c8ff）
const CYAN = '#35a8c0'

function mergeAndDispose(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

/** 全息地球：径向渐变球 + 经纬网格 + 扫描亮带 + 角标遥测 */
function makeHoloTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 512, 512)
  const g = ctx.createRadialGradient(256, 256, 40, 256, 256, 220)
  g.addColorStop(0, 'rgba(60,150,220,0.55)')
  g.addColorStop(0.7, 'rgba(30,90,160,0.28)')
  g.addColorStop(1, 'rgba(20,60,120,0)')
  ctx.fillStyle = g
  ctx.beginPath(); ctx.arc(256, 256, 220, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = 'rgba(110,220,255,0.75)'
  ctx.lineWidth = 2
  for (let i = 1; i < 8; i++) {
    ctx.beginPath()
    ctx.ellipse(256, 256, 220 * Math.cos((i / 8) * Math.PI * 0.5), 220, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  for (let i = 0; i <= 6; i++) {
    const y = 256 - 220 + (i * 440) / 6
    ctx.beginPath()
    ctx.ellipse(256, y, Math.sqrt(Math.max(0, 220 * 220 - (y - 256) ** 2)), 26, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  const scan = ctx.createLinearGradient(0, 120, 0, 400)
  scan.addColorStop(0, 'rgba(140,240,255,0)')
  scan.addColorStop(0.5, 'rgba(140,240,255,0.9)')
  scan.addColorStop(1, 'rgba(140,240,255,0)')
  ctx.fillStyle = scan
  ctx.fillRect(60, 120, 392, 280)
  ctx.fillStyle = 'rgba(140,240,255,0.85)'
  ctx.font = 'bold 26px monospace'
  ctx.fillText('EARTH · ARK STATUS', 26, 44)
  ctx.fillText('ORBIT SYNC  ▸ LOCKED', 26, 486)
  return new THREE.CanvasTexture(c)
}

/** 电影式遥测屏纹理：轨道参数 / 姿态数据 / 系统状态 */
function makeTelemetryTexture(title: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 288
  const ctx = c.getContext('2d')!
  // §223 Astroneer：深海军底 + 青绿/天蓝字（小面积屏幕，保留全息可读性）
  ctx.fillStyle = '#0d1a26'
  ctx.fillRect(0, 0, 512, 288)
  ctx.strokeStyle = '#1f3a52'
  ctx.lineWidth = 6
  ctx.strokeRect(8, 8, 496, 272)
  ctx.fillStyle = '#8fdcf0'
  ctx.font = 'bold 26px monospace'
  ctx.fillText(title, 28, 46)
  ctx.strokeStyle = 'rgba(95,224,208,0.4)'
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(24, 60); ctx.lineTo(488, 60); ctx.stroke()
  ctx.font = '20px monospace'
  ctx.fillStyle = '#bfe9ff'
  const rows = [
    'ALT   412.5 km   ▸ NOMINAL',
    'VEL   7.66 km/s  ▸ NOMINAL',
    'RING  SPIN 0.28 rpm',
    'DOCK  PORT A ▸ SECURED',
    'O2    20.9%   ▸ NOMINAL',
    'PWR   RING BUS 96%',
  ]
  rows.forEach((r, i) => ctx.fillText(r, 28, 100 + i * 32))
  ctx.fillStyle = '#d9622c'
  ctx.fillText('UEG · NAVIGATOR ARK', 28, 272)
  return new THREE.CanvasTexture(c)
}

/** 中央全息台：旋转全息地球（交叉双平面）+ 上升扫描环 —— 站在环廊隔着回廊玻璃看 */
function HolographicConsole() {
  const holo = useMemo(makeHoloTexture, [])
  useDisposeOnUnmount(holo)
  const globe = useRef<THREE.Group>(null)
  const scan = useRef<THREE.Mesh>(null)
  const ring = useRef<THREE.Mesh>(null)
  const orbit = useRef<THREE.Group>(null)
  const cx = STATION_RING.cx

  // 阶段 CA：吊装投影器 6 只灯座（圆柱）+ 6 只下投光锥 → 各 1 个合并几何；轨道环 3 → 2（同参数的两圈弱环并 1）
  const consoleGeos = useMemo(() => {
    const lamps: THREE.BufferGeometry[] = []
    const cones: THREE.BufferGeometry[] = []
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      const px = Math.cos(a) * 0.92
      const pz = Math.sin(a) * 0.92
      const lamp = new THREE.CylinderGeometry(0.045, 0.06, 0.12, 10)
      lamp.translate(px, -0.05, pz)
      lamps.push(lamp)
      const cone = new THREE.ConeGeometry(0.11, 0.92, 12, 1, true)
      cone.translate(px, -0.55, pz)
      cones.push(cone)
    }
    const orbitTorus = (r: number, tube: number, rot: [number, number, number]) => {
      const g = new THREE.TorusGeometry(r, tube, 6, 40)
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])))
      return g
    }
    return {
      lamps: mergeAndDispose(lamps),
      cones: mergeAndDispose(cones),
      orbitDim: mergeAndDispose([
        orbitTorus(0.5, 0.008, [Math.PI / 2, 0, 0]),
        orbitTorus(0.44, 0.008, [Math.PI / 2.1, -Math.PI / 3, Math.PI / 7]),
      ]),
      orbitBright: orbitTorus(0.6, 0.012, [Math.PI / 2.8, Math.PI / 5, 0]),
    }
  }, [])
  useDisposeOnUnmount(consoleGeos.lamps, consoleGeos.cones, consoleGeos.orbitDim, consoleGeos.orbitBright)

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    if (globe.current) {
      globe.current.rotation.y += delta * 0.4
      globe.current.position.y = 1.62 + Math.sin(t * 1.1) * 0.03
    }
    if (orbit.current) orbit.current.rotation.y += delta * 0.18
    if (ring.current) ring.current.rotation.z += delta * 0.5
    if (scan.current) {
      const p = (t * 0.35) % 1
      scan.current.position.y = 0.3 + p * 0.95
      ;(scan.current.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - Math.abs(p - 0.5) * 1.4)
    }
  })

  return (
    <group ref={(g) => registerAimTarget(STATION_ATRIUM_HOLO_KEY, g)}>
      {/* 基座光环（全息台台面） */}
      <mesh position={[cx, 0.66, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
        <ringGeometry args={[STATION_HOLO_TABLE_R - 0.24, STATION_HOLO_TABLE_R - 0.16, 40]} />
        <meshBasicMaterial color="#7fd8ff" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <group ref={globe} position={[cx, 1.62, 0]}>
        {[0, Math.PI / 2].map((ry, i) => (
          <mesh key={ry} rotation={[0, ry, 0]} raycast={RAYCAST_OFF}>
            <planeGeometry args={[0.62, 0.62]} />
            <meshBasicMaterial map={holo} transparent opacity={i === 0 ? 0.7 : 0.5} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        ))}
      </group>
      {/* §267 中庭全息核心：给地球全息加轨道环与顶部投影器，隔着内筒玻璃也有可读的中心 */}
      <group ref={orbit} position={[cx, 1.62, 0]}>
        <mesh geometry={consoleGeos.orbitDim} raycast={RAYCAST_OFF}>
          <meshBasicMaterial color={CYAN} transparent opacity={0.38} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh geometry={consoleGeos.orbitBright} raycast={RAYCAST_OFF}>
          <meshBasicMaterial color="#9fe8ff" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
      </group>
      {/* 全息投影锥：从台面到地球底部的弱光柱 */}
      <mesh position={[cx, 1.06, 0]} raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[0.12, 0.52, 1.12, 28, 1, true]} />
        <meshBasicMaterial color="#4fbfe0" transparent opacity={0.05} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* 天花板投影器：一圈吊装环 + 六只下投光锥（灯座/光锥已各并 1 个合并几何） */}
      <group position={[cx, 2.14, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
          <torusGeometry args={[0.92, 0.026, 7, 40]} />
          <meshBasicMaterial color={CYAN} transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh geometry={consoleGeos.lamps} raycast={RAYCAST_OFF}>
          <meshStandardMaterial color="#5c686f" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh geometry={consoleGeos.cones} raycast={RAYCAST_OFF}>
          <meshBasicMaterial color="#6fd8ec" transparent opacity={0.05} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
      </group>
      <mesh ref={scan} position={[cx, 0.5, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
        <ringGeometry args={[0.5, 0.54, 32]} />
        <meshBasicMaterial color="#8fe8ff" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh ref={ring} position={[cx, 0.34, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
        <ringGeometry args={[0.86, 0.9, 6]} />
        <meshBasicMaterial color="#54d8ff" transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      {/* 全息青蓝补光：照亮中庭玻璃带（§149 收敛，青蓝只作局部光源） */}
      <pointLight position={[cx, 1.1, 0]} color="#7fd8ff" intensity={0.5} distance={3.2} decay={1.7} />
    </group>
  )
}

/**
 * §245 舷窗外景：轨道高度上的地球应当「撑满舷窗」，而不是窗外 5 个单位漂一颗小球。
 * 旧版 scale=2.7 的球挂在离窗 2.5 单位处（张角 ~25°，且被站外旧站体巨壳挡住）。
 * 现口径：半径 36、球心 70 单位（≈230 m 外），张角 ≈ 61°（尺度契约 S-1 57.6°±20% 内），
 * 近表面离窗 34 单位 —— 既不会穿墙，也落在星空层（r=80…120）之前，不会被星点遮住。
 * 材质改为自发光 Basic：轨道尺度下地球由太阳照亮，站内点光源照不到 70 单位外。
 */
function WindowEarth() {
  const earth = useRef<THREE.Mesh>(null)
  const clouds = useRef<THREE.Mesh>(null)
  // §150 真实化；§156 起与正式地球同源，舷窗/月面天空/轨道场景保持同一颗地球
  const [dayMap, cloudMap, cloudAlpha] = useTexture([
    '/textures/earth-day-frozen-4k.jpg',
    '/textures/earth-clouds-4k-hi.jpg',
    '/textures/earth-clouds-alpha-2k.png',
  ])
  useEffect(() => {
    dayMap.colorSpace = THREE.SRGBColorSpace
    dayMap.anisotropy = 4
    cloudMap.colorSpace = THREE.SRGBColorSpace
    cloudAlpha.colorSpace = THREE.NoColorSpace
  }, [dayMap, cloudMap, cloudAlpha])
  useFrame((_state, delta) => {
    if (earth.current) earth.current.rotation.y += delta * 0.006
    if (clouds.current) clouds.current.rotation.y += delta * 0.009
  })
  return (
    <group position={[-7.38, 1.0, -70]}>
      <mesh ref={earth} name="station-window-earth" scale={36} raycast={RAYCAST_OFF}>
        <sphereGeometry args={[1, 96, 64]} />
        {/* 自发光：地球在轨道尺度由太阳照明，站内灯光到不了 70 单位外 */}
        <meshBasicMaterial map={dayMap} color="#dfe9f6" toneMapped={false} />
      </mesh>
      {/* 云层：独立慢转，贴在球面外 1.2%，叠在日面上形成立体感 */}
      <mesh ref={clouds} name="station-window-clouds" scale={36.42} raycast={RAYCAST_OFF}>
        <sphereGeometry args={[1, 64, 48]} />
        <meshBasicMaterial
          map={cloudMap}
          alphaMap={cloudAlpha}
          color="#ffffff"
          transparent
          opacity={0.5}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {/* 大气辉光：贴着球缘的一圈青蓝，读作大气层而不是整片泛蓝 */}
      <mesh scale={37.6} raycast={RAYCAST_OFF}>
        <sphereGeometry args={[1, 32, 24]} />
        <meshBasicMaterial color="#63b6ff" transparent opacity={0.28} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.BackSide} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 环形回廊导视：地面导视光环 + 引导灯点列 + 回廊扶手管 + 顶部桥架 */
function RingGuide() {
  const cx = STATION_RING.cx
  // 阶段 CA：24 枚引导灯点（原 24 mesh / 24 内联同参材质）合并为 1；2 道地面导视光环（同参）合并为 1
  const guideGeos = useMemo(() => {
    const dots: THREE.BufferGeometry[] = []
    const rings: THREE.BufferGeometry[] = []
    for (let i = 0; i < 24; i++) {
      const a = (Math.PI * 2 * i) / 24
      const g = new THREE.BoxGeometry(0.26, 0.012, 0.05)
      g.translate(cx + 5.5 * Math.cos(a), 0.218, STATION_RING.cz + 5.5 * Math.sin(a))
      dots.push(g)
    }
    for (const r of [3.92, 6.98]) {
      const g = new THREE.TorusGeometry(r, 0.014, 6, 96)
      g.rotateX(-Math.PI / 2)
      g.translate(cx, 0.212, STATION_RING.cz)
      rings.push(g)
    }
    return { dots: mergeAndDispose(dots), rings: mergeAndDispose(rings) }
  }, [cx])
  useDisposeOnUnmount(guideGeos.dots, guideGeos.rings)
  return (
    <group>
      {/* 地面导视光环：内缘贴回廊玻璃 / 外缘贴白甲墙（青绿树脂光，§223 0.12 → 0.4） */}
      <mesh name="station-ring-guide-rings" geometry={guideGeos.rings} raycast={RAYCAST_OFF}>
        <meshBasicMaterial color={CYAN} transparent opacity={0.4} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* 引导灯点列（立柱间均布；青绿树脂灯点）→ 1 个合并几何 */}
      <mesh name="station-ring-guide-dots" geometry={guideGeos.dots} raycast={RAYCAST_OFF}>
        <meshStandardMaterial color={CYAN} emissive={CYAN} emissiveIntensity={1.2} toneMapped={false} />
      </mesh>
      {/* 回廊扶手管（贴回廊玻璃一侧，高 0.85）：薄环管，过门洞/立柱不遮视线 */}
      <mesh position={[cx, 0.85, STATION_RING.cz]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
        <torusGeometry args={[3.7, 0.02, 8, 96]} />
        <meshStandardMaterial color="#35a8c0" metalness={0.6} roughness={0.4} emissive="#0d3a48" emissiveIntensity={0.5} />
      </mesh>
      {/* 顶部桥架管（环廊正上方） */}
      <mesh position={[cx, 2.18, STATION_RING.cz]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
        <torusGeometry args={[5.5, 0.045, 8, 96]} />
        <meshStandardMaterial color="#b8bfc7" metalness={0.4} roughness={0.5} />
      </mesh>
    </group>
  )
}

/** 外筒壁遥测屏 ×3（电影式数据屏，贴外筒白甲内面，设备龛之间空档） */
function TelemetryScreens() {
  const screens = useMemo(() => {
    const titles = ['ORBIT / TRACK', 'RING / STATUS', 'LIFE SUPPORT']
    return [60, 180, 300].map((deg, i) => {
      const a = (deg * Math.PI) / 180
      return {
        title: titles[i],
        x: STATION_RING.cx + 7.36 * Math.cos(a),
        z: STATION_RING.cz + 7.36 * Math.sin(a),
        // 平面默认法线 +Z；旋转后需指向环心
        ry: Math.atan2(STATION_RING.cx - (STATION_RING.cx + 7.36 * Math.cos(a)), STATION_RING.cz - (STATION_RING.cz + 7.36 * Math.sin(a))),
      }
    })
  }, [])
  const textures = useMemo(() => screens.map((s) => makeTelemetryTexture(s.title)), [screens])
  useDisposeOnUnmount(textures)
  // 阶段 CA：3 块屏框（同参数平面）合并为 1 个几何
  const frameGeo = useMemo(() => {
    const geos = screens.map((s) => {
      const g = new THREE.PlaneGeometry(0.98, 0.58)
      g.translate(0, 0, -0.012)
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(s.ry).setPosition(s.x, 1.45, s.z))
      return g
    })
    return mergeAndDispose(geos)
  }, [screens])
  useDisposeOnUnmount(frameGeo)
  // E-缺陷（§124.4 遥测屏静态）：扫描亮带逐行下扫 + 屏面补光呼吸，屏幕「活」起来
  const sweeps = useRef<THREE.Mesh[]>([])
  const lights = useRef<THREE.PointLight[]>([])
  useFrame((state) => {
    const t = state.clock.elapsedTime
    sweeps.current.forEach((m, i) => {
      if (!m) return
      const p = (t * 0.22 + i * 0.37) % 1
      m.position.y = -0.26 + p * 0.52
      ;(m.material as THREE.MeshBasicMaterial).opacity = 0.16 * Math.sin(p * Math.PI)
    })
    lights.current.forEach((l, i) => {
      if (l) l.intensity = 0.2 + 0.08 * Math.sin(t * 2.1 + i * 2.0)
    })
  })
  return (
    <group>
      {/* 屏框（柔灰）：3 块并 1 */}
      <mesh name="station-telemetry-frames" geometry={frameGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial color="#b8bfc7" metalness={0.3} roughness={0.6} />
      </mesh>
      {screens.map((s, i) => (
        <group key={i} position={[s.x, 1.45, s.z]} rotation={[0, s.ry, 0]}>
          <mesh raycast={RAYCAST_OFF}>
            <planeGeometry args={[0.92, 0.52]} />
            <meshBasicMaterial map={textures[i]} toneMapped={false} />
          </mesh>
          {/* 扫描亮带（加色混合，往返逐行） */}
          <mesh
            ref={(m) => { if (m) sweeps.current[i] = m }}
            position={[0, 0, 0.006]}
            raycast={RAYCAST_OFF}
          >
            <planeGeometry args={[0.88, 0.09]} />
            <meshBasicMaterial color="#9fe8ff" transparent opacity={0.14} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
          <pointLight
            ref={(l) => { if (l) lights.current[i] = l }}
            position={[0, 0, 0.4]}
            color="#6fd8ff"
            intensity={0.5}
            distance={1.8}
            decay={1.8}
          />
        </group>
      ))}
    </group>
  )
}

/** 设备龛上沿应急红灯 ×6（缓慢脉冲，电影应急氛围） */
function EmergencyBeacons() {
  const lights = useRef<THREE.Mesh[]>([])
  const spill = useRef<THREE.PointLight>(null)
  useFrame((state) => {
    const t = state.clock.elapsedTime
    lights.current.forEach((m, i) => {
      if (!m) return
      const mat = m.material as THREE.MeshBasicMaterial
      mat.opacity = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.6 + i * 1.05))
    })
    // §150 应急红灯溢光：随信标脉冲把红光洒到舱壁（暗舱里唯一的红，电影应急氛围）
    if (spill.current) spill.current.intensity = 0.12 + 0.3 * (0.5 + 0.5 * Math.sin(t * 1.6))
  })
  const beaconAngles = useMemo(() => Array.from({ length: 6 }, (_, k) => (Math.PI * 2 * k) / 6 + Math.PI / 6), [])
  return (
    <group>
      <pointLight
        ref={spill}
        name="station-emergency-spill"
        position={[STATION_RING.cx + 7.0, 1.1, STATION_RING.cz]}
        color="#ff3b30"
        intensity={0.2}
        distance={4}
        decay={1.8}
      />
      {beaconAngles.map((a, i) => (
        <mesh
          key={i}
          ref={(m) => { if (m) lights.current[i] = m }}
          position={[STATION_RING.cx + 7.08 * Math.cos(a), 1.06, STATION_RING.cz + 7.08 * Math.sin(a)]}
          raycast={RAYCAST_OFF}
        >
          <sphereGeometry args={[0.035, 10, 8]} />
          <meshBasicMaterial color="#ff5a3c" transparent opacity={0.8} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

/**
 * 站内漂浮尘埃（单 draw call Points，符合「大量同类对象用 Points」红线）：
 * 环廊 + 到站厅上空缓慢漂移的微尘，Additive 冷蓝，掩盖 GLB 边缘塑料感、加生活气息。
 * 不注册碰撞、raycast 关闭，纯氛围层。
 */
/** 微尘柔边贴图：径向渐变圆点，替换 PointsMaterial 默认方块点精灵 */
function makeMoteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 32
  c.height = 32
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, 'rgba(255,255,255,0.6)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 32, 32)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function StationDustMotes() {
  const ref = useRef<THREE.Points>(null)
  const moteTex = useMemo(() => makeMoteTexture(), [])
  useEffect(() => () => moteTex.dispose(), [moteTex])
  const count = 260
  const { positions, seeds } = useMemo(() => {
    const rng = (i: number) => {
      const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
      return x - Math.floor(x)
    }
    const positions = new Float32Array(count * 3)
    const seeds = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      if (i < count * 0.7) {
        // 环廊上空：环心半径 4.2…6.8 的环带
        const a = rng(i) * Math.PI * 2
        const r = 4.2 + rng(i + 999) * 2.6
        positions[i * 3] = STATION_RING.cx + r * Math.cos(a)
        positions[i * 3 + 2] = STATION_RING.cz + r * Math.sin(a)
      } else {
        // 到站厅上空
        positions[i * 3] = 0.8 + rng(i) * 3.0
        positions[i * 3 + 2] = (rng(i + 999) - 0.5) * 2.8
      }
      positions[i * 3 + 1] = 0.3 + rng(i + 500) * 1.8
      seeds[i] = rng(i + 2000) * Math.PI * 2
    }
    return { positions, seeds }
  }, [])
  const base = useMemo(() => positions.slice(), [positions])
  useFrame((state) => {
    if (!ref.current) return
    const t = state.clock.elapsedTime
    const arr = ref.current.geometry.attributes.position.array as Float32Array
    for (let i = 0; i < count; i++) {
      const ph = seeds[i]
      arr[i * 3] = base[i * 3] + Math.sin(t * 0.1 + ph) * 0.18
      arr[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.06 + ph * 2.0) * 0.12
      arr[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 0.08 + ph) * 0.18
    }
    ref.current.geometry.attributes.position.needsUpdate = true
  })
  return (
    <points ref={ref} name="station-dust-motes" frustumCulled={false} raycast={RAYCAST_OFF}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={moteTex}
        color="#9fc6e8"
        size={0.02}
        sizeAttenuation
        transparent
        opacity={0.3}
        alphaTest={0.01}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  )
}

/** 站内体积光：顶灯下锥形光柱，纹理自上而下淡出，只做氛围不写深度 */
function makeShaftTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 256
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 0, 256)
  g.addColorStop(0, 'rgba(222,240,255,0.72)')
  g.addColorStop(0.28, 'rgba(206,232,255,0.30)')
  g.addColorStop(0.72, 'rgba(190,220,248,0.10)')
  g.addColorStop(1, 'rgba(180,210,240,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 256)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

type ShaftSpec = { x: number; z: number; r: number; h: number; o: number }

/** 把多根光柱烘焙进同一几何：每根锥体按原位置平移，逐顶点写入 aOpacity（原 uniform 不透明度） */
function buildShaftGeometry(shafts: ShaftSpec[]): THREE.BufferGeometry | null {
  const geos: THREE.BufferGeometry[] = []
  for (const s of shafts) {
    const g = new THREE.ConeGeometry(s.r, s.h, 24, 1, true)
    g.translate(s.x, 2.27 - s.h / 2, s.z)
    const n = g.attributes.position.count
    g.setAttribute('aOpacity', new THREE.BufferAttribute(new Float32Array(n).fill(s.o), 1))
    geos.push(g)
  }
  const merged = mergeGeometries(geos, false)
  for (const g of geos) g.dispose()
  return merged
}

/** 单材质体积光：用视角菲涅尔把锥体边缘淡掉，避免近距离看到硬三角边（10 根光柱共用一份 shader） */
function StationLightShafts() {
  const shaftTex = useMemo(makeShaftTexture, [])
  useDisposeOnUnmount(shaftTex)
  const specs = useMemo(() => {
    const hall: (ShaftSpec & { emitter?: boolean })[] = [
      { x: 2.0, z: 0, r: 0.9, h: 1.92, o: 0.62 },
      { x: 3.9, z: 0, r: 0.76, h: 1.82, o: 0.5 },
      // §270 气闸门前新增一道顶灯光柱：原来两道光柱都在玩家背后，进门第一眼没有体积光
      { x: 1.2, z: -0.48, r: 0.58, h: 2.08, o: 0.34, emitter: true },
    ]
    const ring: ShaftSpec[] = [30, 90, 150, 210, 270, 330].map((deg) => {
      const a = (deg * Math.PI) / 180
      return { x: STATION_RING.cx + 5.15 * Math.cos(a), z: STATION_RING.cz + 5.15 * Math.sin(a), r: 0.54, h: 1.82, o: 0.34 }
    })
    return { all: [...hall, ...ring] as ShaftSpec[], emitter: hall.find((s) => s.emitter) }
  }, [])
  const geo = useMemo(() => buildShaftGeometry(specs.all), [specs])
  useDisposeOnUnmount(geo)
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: shaftTex },
          uColor: { value: new THREE.Color('#cfe8ff') },
        },
        vertexShader: `
          attribute float aOpacity;
          varying vec2 vUv;
          varying vec3 vN;
          varying vec3 vV;
          varying float vO;
          void main() {
            vUv = uv;
            vO = aOpacity;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vN = normalize(mat3(modelMatrix) * normal);
            vV = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap;
          uniform vec3 uColor;
          varying vec2 vUv;
          varying vec3 vN;
          varying vec3 vV;
          varying float vO;
          void main() {
            float texA = texture2D(uMap, vUv).a;
            float facing = abs(dot(normalize(vN), normalize(vV)));
            float soft = pow(facing, 1.25);
            gl_FragColor = vec4(uColor, texA * soft * vO);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [shaftTex],
  )
  useDisposeOnUnmount(material)
  return (
    <group name="station-light-shafts">
      {geo && <mesh geometry={geo} material={material} raycast={RAYCAST_OFF} />}
      {specs.emitter && (
        <mesh position={[specs.emitter.x, 2.245, specs.emitter.z]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
          <ringGeometry args={[0.1, 0.18, 24]} />
          <meshBasicMaterial color="#fff4e2" transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  )
}

/** 中央结构柱的全息包络：一条缓慢转动的扫描套筒，把灰色柱身变成中庭的数据核心 */
function makeCoreSleeveTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 512
  const ctx = c.getContext('2d')!
  const fade = ctx.createLinearGradient(0, 0, 0, 512)
  fade.addColorStop(0, 'rgba(110,220,255,0)')
  fade.addColorStop(0.18, 'rgba(110,220,255,0.45)')
  fade.addColorStop(0.82, 'rgba(110,220,255,0.45)')
  fade.addColorStop(1, 'rgba(110,220,255,0)')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 256, 512)
  // 横向扫描线
  ctx.fillStyle = 'rgba(190,245,255,0.5)'
  for (let y = 20; y < 512; y += 12) ctx.fillRect(0, y, 256, 1)
  // 竖向数据带
  ctx.fillStyle = 'rgba(127,216,255,0.28)'
  ctx.fillRect(28, 0, 3, 512)
  ctx.fillRect(225, 0, 2, 512)
  ctx.fillStyle = 'rgba(217,98,44,0.55)'
  ctx.fillRect(230, 96, 4, 140)
  // 环向文字
  ctx.save()
  ctx.translate(128, 256)
  ctx.rotate(-Math.PI / 2)
  ctx.fillStyle = 'rgba(220,250,255,0.8)'
  ctx.font = '600 20px "Consolas", monospace'
  ctx.textAlign = 'center'
  ctx.fillText('ATRIUM CORE  ·  DATA SPINE  ·  UEG', 0, 7)
  ctx.restore()
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  return tex
}

function CoreHoloSleeve() {
  const tex = useMemo(makeCoreSleeveTexture, [])
  useDisposeOnUnmount(tex)
  const sleeve = useRef<THREE.Mesh>(null)
  useFrame((_, delta) => {
    if (sleeve.current) sleeve.current.rotation.y += delta * 0.12
  })
  return (
    <mesh ref={sleeve} position={[STATION_RING.cx, 1.38, 0]} raycast={RAYCAST_OFF}>
      <cylinderGeometry args={[0.38, 0.38, 1.55, 28, 1, true]} />
      <meshBasicMaterial
        map={tex}
        color="#8fe8ff"
        transparent
        opacity={0.34}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        side={THREE.DoubleSide}
        toneMapped={false}
      />
    </mesh>
  )
}

/** 绕台环幕：r3.45 的 360° 暖橙数据带，套在全息台外侧，从核心舱竖向清玻窗透出 */
function CoreHoloHalo() {
  const ring = useRef<THREE.Mesh>(null)
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  // 阶段 CA：8 主刻度 / 56 细刻度（原 64 mesh · 64 材质 · 64 几何）各并 1；上下两道描边环（同参）并 1 → 66 mesh → 3
  const haloGeos = useMemo(() => {
    const buildTicks = (major: boolean) => {
      const geos: THREE.BufferGeometry[] = []
      const m = new THREE.Matrix4()
      for (let i = 0; i < 64; i++) {
        if ((i % 8 === 0) !== major) continue
        const a = (i / 64) * Math.PI * 2
        const g = new THREE.BoxGeometry(major ? 0.014 : 0.006, major ? 0.22 : 0.11, major ? 0.05 : 0.026)
        m.makeRotationY(-a).setPosition(Math.cos(a) * 3.455, 0, Math.sin(a) * 3.455)
        g.applyMatrix4(m)
        geos.push(g)
      }
      return mergeAndDispose(geos)
    }
    const trim = [1, -1].map((side) => {
      const g = new THREE.TorusGeometry(3.45, 0.008, 6, 96)
      g.rotateX(-Math.PI / 2)
      g.translate(0, side * 0.09, 0)
      return g
    })
    return { major: buildTicks(true), minor: buildTicks(false), trim: mergeAndDispose(trim) }
  }, [])
  useDisposeOnUnmount(haloGeos.major, haloGeos.minor, haloGeos.trim)
  useFrame((state, delta) => {
    if (ring.current) ring.current.rotation.y += delta * 0.035
    if (mat.current) mat.current.opacity = 0.62 + Math.sin(state.clock.elapsedTime * 0.8) * 0.06
  })
  return (
    <group position={[STATION_RING.cx, 1.52, STATION_RING.cz]}>
      {/* 连续暖光底带 */}
      <mesh raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[3.448, 3.448, 0.15, 96, 1, true]} />
        <meshBasicMaterial
          color="#ff7a33"
          transparent
          opacity={0.26}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={ring} name="station-atrium-halo" raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[3.45, 3.45, 0.16, 96, 1, true]} />
        <meshBasicMaterial
          ref={mat}
          color="#ff9a5a"
          transparent
          opacity={0.5}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
      {/* 环向刻度：8 个主节点 + 56 根细刻度，给暖环数据脊的机械节奏 → 各 1 个合并几何 */}
      <mesh name="station-atrium-halo-ticks-major" geometry={haloGeos.major} raycast={RAYCAST_OFF}>
        <meshBasicMaterial color="#ffd0a8" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh name="station-atrium-halo-ticks-minor" geometry={haloGeos.minor} raycast={RAYCAST_OFF}>
        <meshBasicMaterial color="#ff9a5a" transparent opacity={0.45} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh name="station-atrium-halo-trim" geometry={haloGeos.trim} raycast={RAYCAST_OFF}>
        <meshBasicMaterial color="#ffc79a" transparent opacity={0.65} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

export default function StationInteriorFX() {
  return (
    <group>
      <HolographicConsole />
      <CoreHoloSleeve />
      <CoreHoloHalo />
      <WindowEarth />
      <RingGuide />
      <TelemetryScreens />
      <EmergencyBeacons />
      <StationDustMotes />
      <StationLightShafts />
    </group>
  )
}
