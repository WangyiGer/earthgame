import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { EARTH_R } from '../earthMath'

/** 装饰件不参与拾取（与 StationInteriorFX 同口径的局部常量） */
const RAYCAST_OFF = () => null

/**
 * 地球轨道卫星群（T2-15 建，T2-28 扩展为真实 NASA 任务编队）
 * ----------------------------------------------------------------
 * 全部为 NASA-3D-Resources 公共领域资产。尺度口径（混合尺度舞台）：
 *   sizeUnits = 真实尺寸(m) × 0.004 —— ISS(100m)→0.4、TDRS(21m)→0.084、哈勃(13m)→0.052
 *   层级：地球(直径16) >> 方舟(8.5) >> ISS(0.4) >> 其余卫星 —— 大小相对关系还原。
 * 轨道：半径 1.35–2.5R、倾角各异、角速度缓慢；本体朝向地心。
 * 渲染：直接 useGLTF+clone，不进 collisionRegistry（飞行物不挡人不留假碰撞）。
 */

interface FleetSpec {
  url: string
  label: string
  /** 真实最大尺寸（米）——用于按比例还原 */
  sizeM: number
  radius: number
  speed: number
  phase: number
  incl: number
}

const NASA = '/models/nasa/'
// §202 TDRS/Juno/Parker 文件已重命名为安全文件名（无空格无括号）——
// Tauri asset 协议对带空格文件名双重编码（%2520）导致桌面版 404
const TDRS = NASA + 'tdrs-a.glb'

export const SATELLITE_FLEET: FleetSpec[] = [
  { url: NASA + 'iss-a.glb', label: '国际空间站', sizeM: 100, radius: 1.35, speed: 0.06, phase: 0.2, incl: 0.4 },
  { url: NASA + 'hubble.glb', label: '哈勃望远镜', sizeM: 13, radius: 1.42, speed: 0.055, phase: 1.4, incl: 0.28 },
  { url: NASA + 'mir.glb', label: '和平号空间站', sizeM: 40, radius: 1.52, speed: 0.05, phase: 2.6, incl: 0.51 },
  { url: NASA + 'skylab.glb', label: '天空实验室', sizeM: 25, radius: 1.62, speed: 0.046, phase: 3.4, incl: 0.2 },
  { url: NASA + 'gateway-core.glb', label: '门户空间站', sizeM: 20, radius: 1.9, speed: 0.04, phase: 4.2, incl: 0.62 },
  { url: TDRS, label: 'TDRS 中继卫星', sizeM: 21, radius: 1.7, speed: 0.043, phase: 5.0, incl: 0.12 },
  { url: TDRS, label: 'TDRS 中继卫星', sizeM: 21, radius: 2.0, speed: 0.039, phase: 0.9, incl: 0.35 },
  { url: TDRS, label: 'TDRS 中继卫星', sizeM: 21, radius: 2.2, speed: 0.036, phase: 2.0, incl: 0.55 },
  { url: NASA + 'juno-a.glb', label: '朱诺号探测器', sizeM: 11, radius: 2.4, speed: -0.03, phase: 3.1, incl: 0.7 },
  { url: NASA + 'parker-solar-probe.glb', label: '帕克太阳探测器', sizeM: 6, radius: 2.52, speed: -0.026, phase: 5.2, incl: 0.42 },
  { url: NASA + 'OSIRIS-REx.glb', label: 'OSIRIS-REx 采样器', sizeM: 8, radius: 2.28, speed: 0.034, phase: 1.0, incl: 0.66 },
  { url: NASA + 'Dawn.glb', label: '黎明号探测器', sizeM: 9, radius: 1.78, speed: -0.041, phase: 4.6, incl: 0.33 },
]

function Satellite({ spec, index }: { spec: FleetSpec; index: number }) {
  const { scene } = useGLTF(spec.url)
  const ref = useRef<THREE.Group>(null)
  const halo = useRef<THREE.Mesh>(null)
  const cloned = useMemo(() => {
    const c = scene.clone(true)
    c.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(c)
    const size = box.getSize(new THREE.Vector3())
    // 大小还原：真实米数 × 0.004（混合尺度舞台口径，见文件头）
    const scale = (spec.sizeM * 0.004) / Math.max(size.x, size.y, size.z, 1e-6)
    c.scale.setScalar(scale)
    const center = box.getCenter(new THREE.Vector3()).multiplyScalar(scale)
    c.position.set(-center.x, 0, -center.z)
    return c
  }, [scene, spec.sizeM])
  const orbitRef = useRef<THREE.Group>(null)

  useFrame(({ clock }) => {
    const a = spec.phase + clock.elapsedTime * spec.speed
    const r = EARTH_R * spec.radius
    const ox = Math.cos(a) * r
    const oz = Math.sin(a) * r
    const oy = Math.sin(a) * r * Math.sin(spec.incl)
    if (orbitRef.current) orbitRef.current.position.set(ox, oy, oz)
    if (ref.current) ref.current.lookAt(0, 0, 0)
    // E-缺陷（卫星夜半球不可见）：信标脉冲让每颗星在地球阴影里也找得到
    if (halo.current) {
      const mat = halo.current.material as THREE.MeshBasicMaterial
      mat.opacity = 0.16 + 0.22 * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 2.2 + index * 1.3))
    }
  })

  return (
    <group ref={orbitRef}>
      <group ref={ref} name={`earth-sat-${index}`}>
        <primitive object={cloned} />
      </group>
      {/* 信标灯：核心亮点 + 加色光晕（地球夜半球侧依然可见） */}
      <mesh raycast={RAYCAST_OFF}>
        <sphereGeometry args={[0.016, 8, 6]} />
        <meshBasicMaterial color="#ffd9a0" toneMapped={false} />
      </mesh>
      <mesh ref={halo} raycast={RAYCAST_OFF}>
        <sphereGeometry args={[0.05, 10, 8]} />
        <meshBasicMaterial color="#ffb545" transparent opacity={0.25} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

export default function EarthSatellites() {
  return (
    <group>
      {SATELLITE_FLEET.map((spec, i) => (
        <Satellite key={`${spec.label}-${i}`} spec={spec} index={i} />
      ))}
    </group>
  )
}
