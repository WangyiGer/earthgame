import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { SOLAR_BODY_MAP, type SolarBodyId } from '../../game/solarSystem'
import { useGame } from '../../store/useStore'

/**
 * 游戏内天体天幕
 * ----------------------------------------------------------------
 * 不是独立星图页，而是直接挂在月面/地球场景里的“天空层”。
 *
 * 设计口径：
 *   1. 天幕组每帧跟随相机世界坐标，天体方向保持在世界系不动 —— 玩家转头
 *      看到的是同一片星空，走动不会把行星“拖”到地平线以下；
 *   2. 行星按真实轨道顺序、真实反照率贴图与配色排列，但仰角做了艺术化
 *      抬升（15°–60°），保证在月面/地球地表都能真正看到，而不是贴地
 *      被地形遮掉；
 *   3. 月面：太阳按 `phases.luna` 走真实月昼弧线；地球仍由 EarthSky 负责，
 *      本层只补 7 大行星 + 冥王星 + 银河带；
 *   4. 地球：太阳/月球已有专用组件，本层只补行星；港区白天把行星压暗成
 *      “白昼可见星”，太空/轨道视角恢复全亮。
 *
 * 不替代 EarthSky / Moon / EarthSun；重复天体不在此层出现。
 */

const SKY_RADIUS = 620
const MILKY_RADIUS = 780

type Observer = 'earth' | 'luna'

type Placement = {
  id: Exclude<SolarBodyId, 'sun' | 'earth'>
  /** 方位角：0° = 相机默认 -Z，正值向右（+X） */
  az: number
  /** 仰角：0° = 地平线，90° = 天顶 */
  alt: number
  /** 视觉球半径（场景单位）；不是真实比例，真实比例会小到不可见 */
  radius: number
  ring?: boolean
}

/**
 * 两套手工天幕布局：
 * - 地球：太阳在 -44°/21°（EarthSun 已有），月球在 162°/13.6°（Moon 已有），
 *   行星避让这两个方向；
 * - 月面：地球在 13°/15.5°（EarthSky 已有），太阳沿 -88°→0°→+90° 的
 *   月昼弧线走，行星避让地球和太阳正午位置。
 *
 * 真实轨道顺序从水星到冥王星保留；方位/仰角是为了“可读”而压成一条
 * 宽阔的黄道带，不声称逐日星历。
 */
const LAYOUT: Record<Observer, Placement[]> = {
  earth: [
    { id: 'mercury', az: -33, alt: 24, radius: 2.4 },
    { id: 'venus', az: -21, alt: 38, radius: 3.0 },
    { id: 'mars', az: -8, alt: 22, radius: 2.8 },
    { id: 'jupiter', az: 4, alt: 34, radius: 4.8 },
    { id: 'saturn', az: 17, alt: 26, radius: 3.8, ring: true },
    { id: 'uranus', az: 28, alt: 38, radius: 2.6 },
    { id: 'neptune', az: 36, alt: 20, radius: 2.6 },
    { id: 'pluto', az: 41, alt: 34, radius: 1.6 },
  ],
  luna: [
    { id: 'mercury', az: -38, alt: 28, radius: 2.4 },
    { id: 'venus', az: -20, alt: 38, radius: 3.0 },
    { id: 'mars', az: 0, alt: 22, radius: 2.8 },
    { id: 'jupiter', az: 22, alt: 50, radius: 4.8 },
    { id: 'saturn', az: 42, alt: 40, radius: 3.8, ring: true },
    { id: 'uranus', az: 10, alt: 60, radius: 2.6 },
    { id: 'neptune', az: 52, alt: 54, radius: 2.6 },
    { id: 'pluto', az: 65, alt: 24, radius: 1.6 },
  ],
}

function skyPosition(azDeg: number, altDeg: number, radius = SKY_RADIUS): [number, number, number] {
  const az = THREE.MathUtils.degToRad(azDeg)
  const alt = THREE.MathUtils.degToRad(altDeg)
  const h = Math.cos(alt) * radius
  return [Math.sin(az) * h, Math.sin(alt) * radius, -Math.cos(az) * h]
}

let glowTextureCache: THREE.CanvasTexture | null = null

/** 行星/太阳共用的柔光贴图；模块级缓存，避免每个天体各建一张 Canvas。 */
function glowTexture(): THREE.CanvasTexture {
  if (glowTextureCache) return glowTextureCache
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.08, 'rgba(255,255,255,0.98)')
    g.addColorStop(0.22, 'rgba(255,255,255,0.72)')
    g.addColorStop(0.45, 'rgba(255,255,255,0.22)')
    g.addColorStop(0.72, 'rgba(255,255,255,0.05)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  glowTextureCache = tex
  return tex
}

/** 单个行星：真实反照率贴图 + 行星色柔光 + 土星环。 */
function SkyPlanet({
  placement,
  dim,
}: {
  placement: Placement
  dim: boolean
}) {
  const body = SOLAR_BODY_MAP[placement.id]
  const map = useTexture(body.texture)
  const glow = glowTexture()
  const position = useMemo(() => skyPosition(placement.az, placement.alt), [placement])
  const ringRotation = useMemo<[number, number, number]>(
    () => [THREE.MathUtils.degToRad(72), 0, THREE.MathUtils.degToRad(22)],
    [],
  )

  useMemo(() => {
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
  }, [map])

  const opacity = dim ? 0.55 : 1
  const haloOpacity = dim ? 0.16 : 0.32

  return (
    <group position={position} userData={{ bodyId: placement.id }} name={`sky-${placement.id}`}>
      <mesh raycast={() => null} renderOrder={2}>
        <sphereGeometry args={[placement.radius, 32, 24]} />
        <meshBasicMaterial
          map={map}
          transparent
          opacity={opacity}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </mesh>
      <sprite scale={[placement.radius * (dim ? 2.4 : 3.2), placement.radius * (dim ? 2.4 : 3.2), 1]} raycast={() => null}>
        <spriteMaterial
          map={glow}
          color={body.color}
          transparent
          opacity={haloOpacity}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </sprite>
      {placement.ring && (
        <mesh rotation={ringRotation} raycast={() => null} renderOrder={3}>
          <ringGeometry args={[placement.radius * 1.45, placement.radius * 2.15, 40]} />
          <meshBasicMaterial
            color="#d9c7a3"
            transparent
            opacity={dim ? 0.26 : 0.55}
            side={THREE.DoubleSide}
            depthWrite={false}
            fog={false}
            toneMapped={false}
          />
        </mesh>
      )}
    </group>
  )
}

/**
 * 月面太阳：与 LunaScene.SunRig 同一条月昼弧线。
 * 相位 0 为日出、0.25 正午、0.5 日落；月夜隐藏。
 */
function LunaSun() {
  const phase = useGame((s) => s.phases.luna)
  const group = useRef<THREE.Group>(null)
  const glow = glowTexture()
  const position = useMemo(() => new THREE.Vector3(), [])

  useFrame(() => {
    if (!group.current) return
    const elev = Math.max(0, Math.sin(phase * Math.PI))
    const elevDeg = 18 + 14 * elev
    const elevRad = THREE.MathUtils.degToRad(elevDeg)
    const arc = phase * Math.PI * 2 - Math.PI / 2
    const h = Math.cos(elevRad) * SKY_RADIUS
    position.set(Math.sin(arc) * h, Math.sin(elevRad) * SKY_RADIUS, Math.cos(arc) * h)
    group.current.position.copy(position)
    group.current.visible = phase < 0.485
  })

  return (
    <group ref={group} name="sky-sun">
      <mesh raycast={() => null} renderOrder={3}>
        <sphereGeometry args={[3.1, 32, 24]} />
        <meshBasicMaterial color="#fff7d8" depthWrite={false} fog={false} toneMapped={false} />
      </mesh>
      <sprite scale={[17, 17, 1]} raycast={() => null}>
        <spriteMaterial
          map={glow}
          color="#ffe4a4"
          transparent
          opacity={0.95}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </sprite>
      <sprite scale={[42, 42, 1]} raycast={() => null}>
        <spriteMaterial
          map={glow}
          color="#ff9a43"
          transparent
          opacity={0.34}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </sprite>
    </group>
  )
}

/** 极淡的银河带：只作为月面黑色天幕的底层纹理，不抢行星。 */
function MilkyWay() {
  const map = useTexture('/textures/solar/2k_stars_milky_way.jpg')
  useMemo(() => {
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 2
  }, [map])
  return (
    <mesh rotation={[0.32, 0.5, 0.16]} renderOrder={-5} frustumCulled={false} name="sky-milkyway" raycast={() => null}>
      <sphereGeometry args={[MILKY_RADIUS, 48, 32]} />
      <meshBasicMaterial map={map} side={THREE.BackSide} transparent opacity={0.16} depthWrite={false} fog={false} />
    </mesh>
  )
}

export default function SolarSky({
  observer,
  showPlanets = true,
  showSun = false,
  showMilkyWay = false,
  dim = false,
  visible = true,
}: {
  observer: Observer
  showPlanets?: boolean
  showSun?: boolean
  showMilkyWay?: boolean
  /** 地球港区白天：行星压成白昼可见星 */
  dim?: boolean
  visible?: boolean
}) {
  const group = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const world = useMemo(() => new THREE.Vector3(), [])

  useFrame(() => {
    if (!group.current) return
    camera.getWorldPosition(world)
    group.current.position.copy(world)
  })

  return (
    <group ref={group} visible={visible} name={`solar-sky-${observer}`}>
      {showMilkyWay && observer === 'luna' && <MilkyWay />}
      {showSun && observer === 'luna' && <LunaSun />}
      {showPlanets &&
        LAYOUT[observer].map((placement) => (
          <SkyPlanet key={placement.id} placement={placement} dim={dim} />
        ))}
    </group>
  )
}
