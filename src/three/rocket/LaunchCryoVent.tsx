import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useFrame } from '@react-three/fiber'
import { BOARD_DURATION, launchClock } from '../rocketTimeline'
import { makeSoftTexture } from './flameTexture'
import { useGame } from '../../store/useStore'

/**
 * 低温排气白雾
 * ------------------------------------------------------------
 * 点火前箭体/摆臂/贮罐会排出少量冷蒸气（液氧/甲烷），月面无空气，
 * 白雾会贴着台面缓慢铺开。这里用 96 个软点 sprite：
 *   · 只在 BOARDING 和点火后的 0.55s 内持续补充粒子；
 *   · 已有粒子继续按生命周期衰减，不随状态瞬间消失；
 *   · 一个 Points + 预生成几何，无新 pass、无逐帧 new。
 *
 * 放在固定发射台组内，坐标是台面局部坐标；故意只排气不参与碰撞。
 */
const COUNT = 96

const cryoVertex = /* glsl */ `
  attribute float aScale;
  attribute float aAlpha;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aScale * (260.0 / max(0.001, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`

const cryoFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    vec4 t = texture2D(uMap, gl_PointCoord);
    if (t.a * vAlpha < 0.01) discard;
    gl_FragColor = vec4(uColor, t.a * vAlpha);
  }
`

/** 排气口（台面局部坐标）：左侧箭体根部、右侧根部、勤务塔摆臂 */
const VENTS: [number, number, number][] = [
  [1.55, 0.72, 0.92],
  [-1.48, 0.72, 0.74],
  [2.15, 3.55, 0.1],
  [0.45, 0.82, -1.18],
]

type VentGeos = { body: THREE.BufferGeometry; cap: THREE.BufferGeometry }
let ventCache: VentGeos | null = null
/**
 * §BW：两个根部排气口的钢座 + 冷光口沿各合并为 1 个几何（4 → 2 mesh）。
 * 原 <group position={[x,y,z]} rotation={[0, ry, 0]}> 的位移 / 绕 Y 旋转烘进几何：
 * 钢座 = Ry(ry)·v + p；口沿 = Ry(ry)·(v + (0,0.16,0)) + p。
 */
function getVentGeos(): VentGeos {
  if (ventCache) return ventCache
  const body: THREE.BufferGeometry[] = []
  const cap: THREE.BufferGeometry[] = []
  VENTS.slice(0, 2).forEach(([x, y, z], i) => {
    const ry = i === 0 ? -0.8 : 0.6
    body.push(new THREE.CylinderGeometry(0.06, 0.08, 0.28, 8).rotateY(ry).translate(x, y, z))
    cap.push(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 8).translate(0, 0.16, 0).rotateY(ry).translate(x, y, z))
  })
  const merge = (list: THREE.BufferGeometry[]) => {
    const m = mergeGeometries(list, false)
    list.forEach((g) => g.dispose())
    return m ?? new THREE.BufferGeometry()
  }
  ventCache = { body: merge(body), cap: merge(cap) }
  return ventCache
}

export default function LaunchCryoVent() {
  const soft = useMemo(() => makeSoftTexture(0.5), [])
  const ventGeos = useMemo(getVentGeos, [])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: soft },
          uColor: { value: new THREE.Color('#d6ebf7') },
        },
        vertexShader: cryoVertex,
        fragmentShader: cryoFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
      }),
    [soft],
  )

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3))
    g.setAttribute('aScale', new THREE.BufferAttribute(new Float32Array(COUNT), 1))
    g.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(COUNT), 1))
    return g
  }, [])

  const parts = useMemo(
    () =>
      Array.from({ length: COUNT }, () => ({
        age: 9,
        life: 1.2 + Math.random() * 1.1,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        s0: 0.2,
        s1: 0.8,
      })),
    [],
  )

  useFrame((state, delta) => {
    const gs = useGame.getState().gameState
    const inSequence =
      gs === 'ROCKET_BOARDING' ||
      gs === 'ROCKET_FLIGHT' ||
      gs === 'ROCKET_COCKPIT' ||
      gs === 'ROCKET_APPROACH' ||
      gs === 'ROCKET_DOCKING' ||
      gs === 'SCENE_TRANSITION'
    const ft =
      launchClock.t0 === null
        ? 0
        : Math.max(0, state.clock.elapsedTime - launchClock.t0 - BOARD_DURATION)
    const venting = inSequence && (gs === 'ROCKET_BOARDING' || ft < 0.55)

    const pos = geo.attributes.position as THREE.BufferAttribute
    const scale = geo.attributes.aScale as THREE.BufferAttribute
    const alpha = geo.attributes.aAlpha as THREE.BufferAttribute
    const pa = pos.array as Float32Array
    const sa = scale.array as Float32Array
    const aa = alpha.array as Float32Array
    const d = Math.min(delta, 0.05)

    for (let i = 0; i < COUNT; i++) {
      const p = parts[i]
      p.age += d
      if (p.age > p.life) {
        if (!venting) {
          aa[i] = 0
          continue
        }
        const vent = VENTS[Math.floor(Math.random() * VENTS.length)]
        p.age = 0
        p.x = vent[0] + (Math.random() - 0.5) * 0.18
        p.y = vent[1] + (Math.random() - 0.5) * 0.1
        p.z = vent[2] + (Math.random() - 0.5) * 0.18
        const a = Math.atan2(vent[2], vent[0])
        const speed = 0.18 + Math.random() * 0.55
        p.vx = Math.cos(a) * speed + (Math.random() - 0.5) * 0.18
        p.vz = Math.sin(a) * speed + (Math.random() - 0.5) * 0.18
        p.vy = 0.06 + Math.random() * 0.22
        p.life = 1.2 + Math.random() * 1.1
        p.s0 = 0.16 + Math.random() * 0.18
        p.s1 = 0.7 + Math.random() * 0.7
      } else {
        p.x += p.vx * d
        p.y += p.vy * d
        p.z += p.vz * d
        // 真空中没有空气阻力，但排出物会快速失速，用轻阻尼让雾团留住形状
        p.vx *= 1 - 0.6 * d
        p.vz *= 1 - 0.6 * d
      }
      pa[i * 3] = p.x
      pa[i * 3 + 1] = p.y
      pa[i * 3 + 2] = p.z
      const k = Math.min(1, p.age / p.life)
      sa[i] = THREE.MathUtils.lerp(p.s0, p.s1, k)
      aa[i] = Math.min(1, p.age * 4) * Math.pow(1 - k, 1.5) * 0.26
    }
    pos.needsUpdate = true
    scale.needsUpdate = true
    alpha.needsUpdate = true
  })

  return (
    <group name="launch-cryo-vent">
      {/* 两个根部排气口（§BW：钢座 / 冷光口沿各合并为 1 mesh）：让白雾有明确来源 */}
      <mesh geometry={ventGeos.body} raycast={() => null}>
        <meshStandardMaterial color="#3c4b55" metalness={0.7} roughness={0.38} />
      </mesh>
      <mesh geometry={ventGeos.cap} raycast={() => null}>
        <meshBasicMaterial color="#9edcff" transparent opacity={0.55} toneMapped={false} />
      </mesh>
      <points name="launch-cryo-points" geometry={geo} material={material} frustumCulled={false} raycast={() => null} />
    </group>
  )
}
