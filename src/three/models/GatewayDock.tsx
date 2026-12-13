import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { BlinkDot, PipeRun } from './Greebles'

/**
 * 领航员号 · Gateway 高级扩展臂
 * ----------------------------------------------------------------
 * 外部资产：NASA Gateway Core（公共领域）
 *   `public/models/nasa/gateway-core.glb`（8.09 MB 压缩版，与地球轨道卫星共用缓存）
 *   HALO / I-Hab / ERMXL / 气闸 / 双机械臂 / Maxar ROSA 太阳翼。
 *
 * 该模型是真实模块化门户站，不是领航员号环形站，因此不替换主站本体；
 * 只作为「高保真扩展臂」从主环 20° 方位径向伸出：
 *   - 保留 300 m 主环 + 长脊柱 + 副环的电影剪影；
 *   - 扩展臂长 1.8 世界单位（约 77 m），径向贯穿环外空间，Gateway 的
 *     舱段、机械臂、太阳翼在正视角下能看清，而不是贴在环上的小盒子；
 *   - 内端用对接隧道 / 抱箍 / 四只夹爪 / 两条脐带管与主环连接。
 *
 * 坐标系：外层与 NavigatorArk 包装层一致，环面 XY、脊柱 ±Z。
 * 模型自身轴向：X=切向宽度，Y=径向长度，Z=垂直高度。
 */

const GLB_URL = '/models/nasa/gateway-core.glb'
/** 主环外缘半径（与 §152 实测值一致） */
const RING_RADIUS = 3.48
/** 扩展臂方位：20°，避开 0° / 90° 的真实太阳翼 */
const AZIMUTH = Math.PI / 9
const DEFAULT_LENGTH = 1.8
/** 环面外缘 + 半个臂长，保证内端正好压在环壳上 */
const DEFAULT_POSITION: [number, number, number] = [
  (RING_RADIUS + DEFAULT_LENGTH / 2) * Math.cos(AZIMUTH),
  (RING_RADIUS + DEFAULT_LENGTH / 2) * Math.sin(AZIMUTH),
  0,
]
const BASE_ROTATION: [number, number, number] = [0, 0, AZIMUTH - Math.PI / 2]

interface Props {
  /** 扩展臂中心（世界单位，环面 XY、脊柱 Z） */
  position?: [number, number, number]
  /** 径向总长（世界单位） */
  length?: number
}

export default function GatewayDock({
  position = DEFAULT_POSITION,
  length = DEFAULT_LENGTH,
}: Props) {
  const { scene } = useGLTF(GLB_URL)
  const groupRef = useRef<THREE.Group>(null)

  // DEV 调试口：e2e 可临时隐藏扩展臂做同帧前后对比，验证它在画面中的实际范围。
  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __gatewayDock?: THREE.Group }).__gatewayDock = groupRef.current ?? undefined
    return () => {
      ;(window as unknown as { __gatewayDock?: THREE.Group }).__gatewayDock = undefined
    }
  }, [])

  const model = useMemo(() => {
    const cloned = skeletonClone(scene)
    cloned.updateMatrixWorld(true)

    const box = new THREE.Box3().setFromObject(cloned)
    const size = new THREE.Vector3()
    const center = new THREE.Vector3()
    box.getSize(size)
    box.getCenter(center)
    const scale = length / (Math.max(size.x, size.y, size.z) || 1)

    // 几何中心对齐原点；材质逐实例克隆，避免污染轨道卫星里的同一缓存。
    cloned.position.set(-center.x, -center.y, -center.z)
    cloned.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = false
      mesh.receiveShadow = true
      mesh.frustumCulled = true
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const next = mats.map((m) => {
        const c = m.clone() as THREE.MeshStandardMaterial
        c.envMapIntensity = 1.05
        c.roughness = Math.min(0.9, Math.max(0.35, c.roughness ?? 0.6))
        c.needsUpdate = true
        return c
      })
      mesh.material = Array.isArray(mesh.material) ? next : next[0]
    })

    const wrap = new THREE.Group()
    wrap.scale.setScalar(scale)
    wrap.add(cloned)
    return wrap
  }, [scene, length])

  return (
    <group name="ark-gateway-dock" position={position} rotation={BASE_ROTATION} ref={groupRef}>
      {/* 内端对接系统：加压隧道 + 三道加强环 + 橙色抱箍 + 四只夹爪 */}
      <group name="ark-gateway-mount">
        <mesh position={[0, -length / 2 - 0.16, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.2, 0.23, 0.34, 16]} />
          <meshStandardMaterial color="#5b666d" metalness={0.78} roughness={0.42} />
        </mesh>
        {[-0.05, -0.19, -0.31].map((y) => (
          <mesh key={y} position={[0, -length / 2 + y, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
            <torusGeometry args={[0.225, 0.018, 6, 18]} />
            <meshStandardMaterial color="#39444b" metalness={0.85} roughness={0.45} />
          </mesh>
        ))}
        <mesh position={[0, -length / 2 - 0.01, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
          <torusGeometry args={[0.285, 0.03, 8, 24]} />
          <meshStandardMaterial color="#ffb066" metalness={0.5} roughness={0.35} emissive="#ff6a1a" emissiveIntensity={0.5} />
        </mesh>
        {[
          [0.3, 0],
          [-0.3, 0],
          [0, 0.3],
          [0, -0.3],
        ].map(([x, z]) => (
          <mesh key={`${x}-${z}`} position={[x, -length / 2 + 0.03, z]} raycast={() => null}>
            <boxGeometry args={[0.1, 0.16, 0.1]} />
            <meshStandardMaterial color="#2d363d" metalness={0.88} roughness={0.4} />
          </mesh>
        ))}
        {/* 两条脐带管：从主环内端沿臂身走到中段 */}
        <PipeRun
          points={[
            [0.33, -length / 2, 0.14],
            [0.33, -0.3, 0.14],
            [0.33, length / 2 - 0.25, 0.14],
          ]}
          radius={0.018}
          color="#4a5a68"
        />
        <PipeRun
          points={[
            [-0.33, -length / 2, -0.14],
            [-0.33, -0.3, -0.14],
            [-0.33, length / 2 - 0.25, -0.14],
          ]}
          radius={0.018}
          color="#39454f"
        />
        {/* 内端左右橙色检修标记 */}
        <mesh position={[0.32, -length / 2 + 0.3, 0]} raycast={() => null}>
          <boxGeometry args={[0.035, 0.22, 0.08]} />
          <meshStandardMaterial color="#8a4a1d" metalness={0.4} roughness={0.55} emissive="#ff6a1a" emissiveIntensity={0.2} />
        </mesh>
        <mesh position={[-0.32, -length / 2 + 0.3, 0]} raycast={() => null}>
          <boxGeometry args={[0.035, 0.22, 0.08]} />
          <meshStandardMaterial color="#8a4a1d" metalness={0.4} roughness={0.55} emissive="#ff6a1a" emissiveIntensity={0.2} />
        </mesh>
        {/* 外撑桁架：从主环外缘斜拉到臂身中段，消除「细杆挑大舱」的悬空感 */}
        <PipeRun
          points={[
            [0.55, -length / 2, 0.25],
            [0.4, -length / 2 + 0.18, 0.25],
            [0.36, -0.25, 0.14],
          ]}
          radius={0.03}
          color="#4a555e"
        />
        <PipeRun
          points={[
            [-0.55, -length / 2, 0.25],
            [-0.4, -length / 2 + 0.18, 0.25],
            [-0.36, -0.25, 0.14],
          ]}
          radius={0.03}
          color="#39444b"
        />
        <PipeRun
          points={[
            [0.55, -length / 2, -0.25],
            [0.4, -length / 2 + 0.18, -0.25],
            [0.36, -0.25, -0.14],
          ]}
          radius={0.03}
          color="#39444b"
        />
        <PipeRun
          points={[
            [-0.55, -length / 2, -0.25],
            [-0.4, -length / 2 + 0.18, -0.25],
            [-0.36, -0.25, -0.14],
          ]}
          radius={0.03}
          color="#4a555e"
        />
      </group>

      <group rotation={[0, 0, 0]}>
        <primitive object={model} />
      </group>

      {/* 臂端航行灯：外端冷蓝、内端红色 */}
      <BlinkDot position={[0, length / 2 + 0.03, 0]} color="#7cc8ff" size={0.04} speed={1.7} />
      <BlinkDot position={[0, -length / 2 - 0.02, 0.31]} color="#ff3b30" size={0.032} speed={2.5} />
    </group>
  )
}
