import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, Line, OrbitControls, Stars, useTexture } from '@react-three/drei'
import { EffectComposer, Bloom, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import {
  bodyPositionAU,
  orbitPathAU,
  PLANETS,
  SOLAR_BODY_MAP,
  type SolarBody,
  type SolarBodyId,
} from '../../game/solarSystem'
import {
  bodyVisualRadius,
  displayPosition,
  focusCamera,
  planetVisualRadius,
  presetCamera,
  SUN_VISUAL_RADIUS,
  type SolarDistanceMode,
  type SolarSizeMode,
  type SolarViewPreset,
} from './solarScale'

interface SolarSystemSceneProps {
  date: Date
  distanceMode: SolarDistanceMode
  sizeMode: SolarSizeMode
  showOrbits: boolean
  showLabels: boolean
  selectedId: SolarBodyId
  focusId: SolarBodyId | null
  preset: SolarViewPreset
  onSelect: (id: SolarBodyId) => void
}

interface SolarSystemCanvasProps extends SolarSystemSceneProps {
  captureMode: boolean
}

/** 行星贴图使用 sRGB，星图不使用任何游戏贴图的色彩空间口径。 */
function useBodyTexture(path: string): THREE.Texture {
  const texture = useTexture(path)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** 让整个球体在太阳光下保持清晰，不把背光面压成纯黑。 */
function useHaloTexture(): THREE.Texture {
  return useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const gradient = ctx.createRadialGradient(256, 256, 8, 256, 256, 250)
      gradient.addColorStop(0, 'rgba(255,255,255,0.95)')
      gradient.addColorStop(0.18, 'rgba(255,240,205,0.58)')
      gradient.addColorStop(0.45, 'rgba(255,195,110,0.16)')
      gradient.addColorStop(1, 'rgba(255,160,60,0)')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, 512, 512)
    }
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    return texture
  }, [])
}

function Sun({
  selected,
  visible,
  showLabel,
  onSelect,
}: {
  selected: boolean
  visible: boolean
  showLabel: boolean
  onSelect: () => void
}) {
  const map = useBodyTexture(SOLAR_BODY_MAP.sun.texture)
  const glow = useHaloTexture()
  const gl = useThree((s) => s.gl)
  const core = useRef<THREE.Mesh>(null)
  useFrame((_, delta) => {
    if (core.current) core.current.rotation.y += delta * 0.007
  })
  if (!visible) {
    // 聚焦行星时隐藏日面与日冕，避免近景被太阳过曝淹没；光照仍然保留。
    return (
      <>
        <group name="solar-sun" />
        <pointLight color="#fff2db" intensity={2.5} decay={0} distance={0} />
      </>
    )
  }
  return (
    <group
      name="solar-sun"
      onClick={(event) => {
        event.stopPropagation()
        onSelect()
      }}
      onPointerOver={() => {
        gl.domElement.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        gl.domElement.style.cursor = 'default'
      }}
    >
      <mesh ref={core} name="solar-sun-core">
        <sphereGeometry args={[SUN_VISUAL_RADIUS, 64, 48]} />
        <meshBasicMaterial map={map} color="#fff3de" toneMapped={false} />
      </mesh>
      {/* 三层加色光晕，让太阳在深空里有真实的过曝核心与长尾日冕 */}
      <sprite scale={[2.6, 2.6, 1]} renderOrder={2}>
        <spriteMaterial map={glow} color="#ffe7be" transparent opacity={0.56} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </sprite>
      <sprite scale={[5.0, 5.0, 1]} renderOrder={1}>
        <spriteMaterial map={glow} color="#ffb35e" transparent opacity={0.24} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </sprite>
      <sprite scale={[8.5, 8.5, 1]} renderOrder={0}>
        <spriteMaterial map={glow} color="#ff7b32" transparent opacity={0.09} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </sprite>
      <pointLight color="#fff2db" intensity={2.5} decay={0} distance={0} />
      {showLabel && (
        <Html center position={[0, SUN_VISUAL_RADIUS + 0.8, 0]} zIndexRange={[5, 6]} style={{ pointerEvents: 'none' }}>
          <div className={`solar-label ${selected ? 'is-selected' : ''}`}>太阳</div>
        </Html>
      )}
    </group>
  )
}

function SaturnRings({ body, radius }: { body: SolarBody; radius: number }) {
  const map = useBodyTexture(body.rings!.texture)
  const geometry = useMemo(() => {
    const inner = radius * body.rings!.innerRadiusRatio
    const outer = radius * body.rings!.outerRadiusRatio
    const geo = new THREE.RingGeometry(inner, outer, 160, 1)
    const position = geo.attributes.position as THREE.BufferAttribute
    const uv = geo.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i)
      const y = position.getY(i)
      const r = Math.hypot(x, y)
      uv.setXY(i, (r - inner) / Math.max(1e-6, outer - inner), 0.5)
    }
    uv.needsUpdate = true
    return geo
  }, [body.rings, radius])

  useEffect(() => () => geometry.dispose(), [geometry])

  return (
    <mesh name="solar-saturn-ring" geometry={geometry} rotation={[Math.PI / 2, 0, 0]} renderOrder={2}>
      <meshBasicMaterial map={map} transparent opacity={0.96} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  )
}

function EarthClouds({ radius }: { radius: number }) {
  const map = useBodyTexture('/textures/earth-clouds-alpha-2k.png')
  return (
    <mesh scale={1.008} renderOrder={1}>
      <sphereGeometry args={[radius, 48, 32]} />
      <meshStandardMaterial map={map} transparent opacity={0.48} alphaTest={0.01} roughness={1} metalness={0} depthWrite={false} />
    </mesh>
  )
}

function PlanetMarker({ radius, color }: { radius: number; color: string }) {
  const ref = useRef<THREE.Group>(null)
  const texture = useHaloTexture()
  const size = useThree((s) => s.size)
  const world = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }) => {
    const group = ref.current
    if (!group) return
    group.getWorldPosition(world)
    const distance = camera.position.distanceTo(world)
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 42
    const pixelsPerWorld = size.height / (2 * distance * Math.tan((fov * Math.PI) / 360))
    const apparentDiameter = radius * 2 * pixelsPerWorld
    const scale = distance * 0.009
    group.scale.set(scale, scale, 1)
    // 天体本身已经足够大时不再叠加标记，避免把木星/土星糊成一团光。
    group.visible = apparentDiameter < 16
  })
  return (
    <group ref={ref} scale={[0.001, 0.001, 0.001]}>
      <sprite renderOrder={7}>
        <spriteMaterial
          map={texture}
          color={color}
          transparent
          opacity={0.7}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </sprite>
      <sprite scale={[0.3, 0.3, 1]} renderOrder={8}>
        <spriteMaterial
          map={texture}
          color="#ffffff"
          transparent
          opacity={0.95}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </sprite>
    </group>
  )
}

function CameraFillLight({ focused }: { focused: boolean }) {
  const ref = useRef<THREE.PointLight>(null)
  const camera = useThree((s) => s.camera)
  useFrame(() => {
    if (ref.current) ref.current.position.copy(camera.position)
  })
  return (
    <pointLight
      ref={ref}
      color="#a9c8e8"
      intensity={focused ? 0.7 : 0.2}
      decay={0}
      distance={0}
    />
  )
}

function Planet({
  body,
  position,
  distanceMode,
  sizeMode,
  selected,
  showLabel,
  showMarker,
  onSelect,
}: {
  body: SolarBody
  position: [number, number, number]
  distanceMode: SolarDistanceMode
  sizeMode: SolarSizeMode
  selected: boolean
  showLabel: boolean
  showMarker: boolean
  onSelect: () => void
}) {
  const radius = planetVisualRadius(body, sizeMode)
  const map = useBodyTexture(body.texture)
  const halo = useHaloTexture()
  const gl = useThree((s) => s.gl)
  const spinner = useRef<THREE.Mesh>(null)
  const spinSpeed = useMemo(() => {
    const period = Math.abs(body.rotationHours || 24)
    const speed = Math.min(0.065, Math.max(0.004, 0.032 * (24 / period)))
    return body.rotationHours < 0 ? -speed : speed
  }, [body.rotationHours])

  useFrame((_, delta) => {
    if (spinner.current) spinner.current.rotation.y += delta * spinSpeed
  })

  return (
    <group
      name={`solar-${body.id}`}
      position={position}
      userData={{ bodyId: body.id, radiusKm: body.radiusKm }}
      onClick={(event) => {
        event.stopPropagation()
        onSelect()
      }}
      onPointerOver={() => {
        gl.domElement.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        gl.domElement.style.cursor = 'default'
      }}
    >
      <group rotation={[0, 0, THREE.MathUtils.degToRad(body.axialTiltDeg)]}>
        <mesh ref={spinner} name={`solar-${body.id}-sphere`}>
          <sphereGeometry args={[radius, body.kind === 'planet' ? 48 : 32, 32]} />
          <meshStandardMaterial
            map={map}
            roughness={body.kind === 'planet' ? 0.74 : 0.92}
            metalness={0.01}
          />
        </mesh>
        {body.id === 'earth' && <EarthClouds radius={radius} />}
        {body.rings && <SaturnRings body={body} radius={radius} />}
      </group>

      {body.haloColor && (
        <sprite scale={[radius * 4.6, radius * 4.6, 1]} renderOrder={3}>
          <spriteMaterial
            map={halo}
            color={body.haloColor}
            transparent
            opacity={body.id === 'earth' ? 0.19 : 0.11}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
      )}

      {showMarker && <PlanetMarker radius={radius} color={body.color} />}
      {showLabel && (
        <Html
          center
          position={[0, radius * 1.7 + (distanceMode === 'real' ? 0.11 : 0.16), 0]}
          zIndexRange={[4, 5]}
          style={{ pointerEvents: 'none' }}
        >
          <div className={`solar-label ${selected ? 'is-selected' : ''} ${body.id === 'earth' ? 'is-earth' : ''}`}>
          {body.name}
        </div>
        </Html>
      )}
    </group>
  )
}

function OrbitLine({
  body,
  date,
  distanceMode,
  selected,
}: {
  body: SolarBody
  date: Date
  distanceMode: SolarDistanceMode
  selected: boolean
}) {
  const points = useMemo(
    () => orbitPathAU(body, date, 300).map((point) => displayPosition(point, distanceMode)),
    [body, date, distanceMode],
  )
  return (
    <Line
      name={`solar-orbit-${body.id}`}
      points={points}
      color={body.color}
      transparent
      opacity={selected ? 0.62 : 0.23}
      lineWidth={selected ? 1.6 : 1}
      depthWrite={false}
    />
  )
}

function seededRandom(seed: number) {
  let value = seed
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296
    return value / 4294967296
  }
}

function Belt({
  name,
  count,
  innerAU,
  outerAU,
  heightAU,
  size,
  color,
  opacity,
  distanceMode,
  seed,
}: {
  name: string
  count: number
  innerAU: number
  outerAU: number
  heightAU: number
  size: number
  color: string
  opacity: number
  distanceMode: SolarDistanceMode
  seed: number
}) {
  const positions = useMemo(() => {
    const random = seededRandom(seed)
    const array = new Float32Array(count * 3)
    for (let i = 0; i < count; i += 1) {
      const au = innerAU + random() * (outerAU - innerAU)
      const angle = random() * Math.PI * 2
      const y = (random() - 0.5) * heightAU
      const p: [number, number, number] = [Math.cos(angle) * au, y, Math.sin(angle) * au]
      const display = displayPosition(p, distanceMode)
      array[i * 3] = display[0]
      array[i * 3 + 1] = display[1]
      array[i * 3 + 2] = display[2]
    }
    return array
  }, [count, innerAU, outerAU, heightAU, distanceMode, seed])

  return (
    <points name={name}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={size}
        color={color}
        transparent
        opacity={opacity}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  )
}

function StarBackdrop() {
  const map = useBodyTexture('/textures/solar/2k_stars_milky_way.jpg')
  return (
    <mesh rotation={[0.3, 0.5, 0.15]} renderOrder={-10} frustumCulled={false} name="solar-milkyway">
      <sphereGeometry args={[760, 48, 32]} />
      <meshBasicMaterial map={map} side={THREE.BackSide} transparent opacity={0.35} depthWrite={false} toneMapped={true} />
    </mesh>
  )
}

function CameraRig({
  date,
  distanceMode,
  focusId,
  preset,
}: {
  date: Date
  distanceMode: SolarDistanceMode
  focusId: SolarBodyId | null
  preset: SolarViewPreset
}) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as unknown as OrbitControlsImpl | null

  useEffect(() => {
    if (!controls) return
    const body = focusId ? SOLAR_BODY_MAP[focusId] : null
    let target: [number, number, number] = [0, 0, 0]
    let position: [number, number, number]
    if (body) {
      const display = displayPosition(bodyPositionAU(body, date), distanceMode)
      target = display
      position = focusCamera(body, display, bodyVisualRadius(body, 'relative')).position
    } else {
      position = presetCamera(preset, distanceMode).position
    }
    camera.position.set(position[0], position[1], position[2])
    controls.target.set(target[0], target[1], target[2])
    camera.lookAt(target[0], target[1], target[2])
    controls.update()
  }, [camera, controls, date, distanceMode, focusId, preset])

  return null
}

export function SolarSystemScene({
  date,
  distanceMode,
  sizeMode,
  showOrbits,
  showLabels,
  selectedId,
  focusId,
  preset,
  onSelect,
}: SolarSystemSceneProps) {
  const planetPositions = useMemo(
    () =>
      PLANETS.map((body) => ({
        body,
        position: displayPosition(bodyPositionAU(body, date), distanceMode),
      })),
    [date, distanceMode],
  )

  return (
    <>
      <StarBackdrop />
      <Stars radius={680} depth={120} count={5600} factor={5} saturation={0} fade speed={0.35} />
      <ambientLight intensity={0.16} color="#8faecb" />
      <CameraFillLight focused={focusId !== null} />
      <Sun
        selected={selectedId === 'sun'}
        visible={focusId === null || focusId === 'sun'}
        showLabel={selectedId === 'sun' || preset === 'inner'}
        onSelect={() => onSelect('sun')}
      />

      {showOrbits &&
        focusId === null &&
        PLANETS.map((body) => (
          <OrbitLine
            key={`orbit-${body.id}`}
            body={body}
            date={date}
            distanceMode={distanceMode}
            selected={selectedId === body.id}
          />
        ))}

      <Belt
        name="solar-asteroid-belt"
        count={2600}
        innerAU={2.08}
        outerAU={3.32}
        heightAU={0.16}
        size={distanceMode === 'real' ? 0.038 : 0.026}
        color="#8f8069"
        opacity={distanceMode === 'real' ? 0.42 : 0.52}
        distanceMode={distanceMode}
        seed={20261125}
      />
      <Belt
        name="solar-kuiper-belt"
        count={1800}
        innerAU={30}
        outerAU={50}
        heightAU={1.1}
        size={distanceMode === 'real' ? 0.1 : 0.034}
        color="#5a6c92"
        opacity={0.34}
        distanceMode={distanceMode}
        seed={20261126}
      />

      {planetPositions.map(({ body, position }) => (
        <Planet
          key={body.id}
          body={body}
          position={position}
          distanceMode={distanceMode}
          sizeMode={sizeMode}
          selected={selectedId === body.id}
          showLabel={
            showLabels &&
            (preset === 'inner' ||
              selectedId === body.id ||
              (body.orbit?.semiMajorAxisAU ?? 0) > 1.6)
          }
          showMarker={focusId === null}
          onSelect={() => onSelect(body.id)}
        />
      ))}

      <CameraRig date={date} distanceMode={distanceMode} focusId={focusId} preset={preset} />

      <EffectComposer multisampling={0}>
        <Bloom intensity={0.62} luminanceThreshold={0.58} luminanceSmoothing={0.34} mipmapBlur />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </>
  )
}

/**
 * 太阳系星图的独立 Canvas。与游戏的 SceneCanvas 解耦：
 * 游戏用 MapControls 做经营视角，这里需要 360° 轨道观察、可拉远到柯伊伯带。
 */
export function SolarSystemCanvas({
  captureMode,
  ...sceneProps
}: SolarSystemCanvasProps) {
  return (
    <div className="absolute inset-0 z-0">
      <Canvas
        camera={{ position: [0, 40, 52], fov: 42, near: 0.01, far: 2400 }}
        dpr={[1, 1.5]}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: captureMode,
        }}
        onCreated={({ gl, scene, camera }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping
          gl.toneMappingExposure = 1.12
          ;(window as unknown as { __solarScene: THREE.Scene }).__solarScene = scene
          ;(window as unknown as { __solarCamera: THREE.Camera }).__solarCamera = camera
          ;(window as unknown as { __solarInfo: () => { bodies: number; orbits: number; labels: number } }).__solarInfo = () => {
            let bodies = 0
            let orbits = 0
            for (const id of Object.keys(SOLAR_BODY_MAP)) {
              if (scene.getObjectByName(`solar-${id}`)) bodies += 1
              if (scene.getObjectByName(`solar-orbit-${id}`)) orbits += 1
            }
            return { bodies, orbits, labels: document.querySelectorAll('.solar-label').length }
          }
        }}
      >
        <color attach="background" args={['#02040a']} />
        <Suspense fallback={null}>
          <SolarSystemScene {...sceneProps} />
        </Suspense>
        <OrbitControls
          makeDefault
          enablePan
          enableDamping
          dampingFactor={0.075}
          minDistance={0.35}
          maxDistance={1000}
          minPolarAngle={0.04}
          maxPolarAngle={Math.PI - 0.04}
          target={[0, 0, 0]}
        />
      </Canvas>
    </div>
  )
}
