import { useMemo } from 'react'
import * as THREE from 'three'
import { useGame } from '../../store/useStore'
import { isReturnRoute } from './plumePalette'
import CargoPods from './CargoPods'

/**
 * 火箭实体货舱
 * ------------------------------------------------------------
 * 用户要求"星球产物也要参考做成可视化的物体"：
 * 原先货舱只是 `rocketCargo` 里的数字，发射时箭体侧面空无一物。
 * 这里按实际装载量生成实体件：
 *   · 月 → 站：金色氦-3 低温罐，青绿色受载灯带；
 *   · 站/地 → 月：暗金属合金/组件集装箱（复用 CargoPods）。
 * 挂载点是二级箱体的级间段外侧（局部 y≈4.86），
 * 分离后跟着二级走，不会留在一级旁边变成"飘在半空的箱子"。
 */
const HE3_Y = 4.86
const HE3_RADIUS = 1.16
const CRATE_Y = 4.86
const CRATE_RADIUS = 1.24

function He3Canisters({ count }: { count: number }) {
  const mats = useMemo(() => {
    const body = new THREE.MeshStandardMaterial({
      color: '#c9a45d',
      metalness: 0.74,
      roughness: 0.34,
      emissive: new THREE.Color('#2c210d'),
      emissiveIntensity: 0.28,
    })
    const band = new THREE.MeshStandardMaterial({
      color: '#dfffff',
      emissive: new THREE.Color('#7fffe0'),
      emissiveIntensity: 1.65,
      metalness: 0.2,
      roughness: 0.56,
    })
    const cap = new THREE.MeshStandardMaterial({
      color: '#8c6c3d',
      metalness: 0.8,
      roughness: 0.38,
    })
    const base = new THREE.MeshStandardMaterial({
      color: '#39424a',
      metalness: 0.7,
      roughness: 0.48,
    })
    const plate = new THREE.MeshStandardMaterial({
      color: '#162027',
      metalness: 0.55,
      roughness: 0.6,
    })
    return { body, band, cap, base, plate }
  }, [])

  return (
    <group name="cargo-he3" userData={{ cargoKind: 'he3', cargoPods: count }}>
      {/* 挂载环：把罐体读成"固定在级间段上的货架"，而不是四个飘着的瓶子 */}
      <mesh position={[0, HE3_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.plate} raycast={() => null}>
        <torusGeometry args={[HE3_RADIUS - 0.02, 0.028, 8, 36]} />
      </mesh>
      {Array.from({ length: count }).map((_, i) => {
        const a = (i / count) * Math.PI * 2 + Math.PI / 4
        return (
          <group
            key={i}
            position={[Math.cos(a) * HE3_RADIUS, HE3_Y, Math.sin(a) * HE3_RADIUS]}
            rotation={[0, -a, 0]}
          >
            {/* 罐体：胶囊几何读作"低温 Dewar"，不是普通燃料桶 */}
            <mesh material={mats.body} raycast={() => null}>
              <capsuleGeometry args={[0.15, 0.5, 5, 12]} />
            </mesh>
            {/* 受载灯带（环向） */}
            <mesh position={[0, 0.08, 0]} material={mats.band} raycast={() => null}>
              <cylinderGeometry args={[0.162, 0.162, 0.06, 14, 1, true]} />
            </mesh>
            {/* 底部法兰 */}
            <mesh position={[0, -0.34, 0]} material={mats.base} raycast={() => null}>
              <cylinderGeometry args={[0.172, 0.172, 0.08, 14]} />
            </mesh>
            {/* 顶部阀件 */}
            <mesh position={[0, 0.4, 0]} material={mats.cap} raycast={() => null}>
              <cylinderGeometry args={[0.06, 0.082, 0.09, 12]} />
            </mesh>
            {/* 面向外侧的识别铭牌 + 观察窗 */}
            <mesh position={[0.154, -0.02, 0]} material={mats.plate} raycast={() => null}>
              <boxGeometry args={[0.016, 0.2, 0.092]} />
            </mesh>
            <mesh position={[0.163, 0.14, 0]} material={mats.band} raycast={() => null}>
              <boxGeometry args={[0.008, 0.15, 0.048]} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

export default function RocketCargo() {
  const cargo = useGame((s) => s.rocketCargo)
  const route = useGame((s) => s.rocketRoute)

  const he3 = Math.floor(cargo?.he3 ?? 0)
  const alloy = Math.floor(cargo?.alloy ?? 0)
  const components = Math.floor(cargo?.components ?? 0)

  if (he3 > 0) {
    // 10t 上限 → 4 罐；1-2.5t 也至少给一罐，保证"有货"能被看见。
    const count = Math.min(4, Math.max(1, Math.ceil(he3 / 2.5)))
    return <He3Canisters count={count} />
  }

  // 去程成本里也带 components/alloy，只有返航航线才是"货"。
  if (!isReturnRoute(route)) return null
  const mass = alloy + components
  if (mass <= 0) return null

  const count = Math.min(6, Math.max(2, Math.ceil(mass / 40)))
  return <CargoPods count={count} radius={CRATE_RADIUS} y={CRATE_Y} size={0.4} />
}
