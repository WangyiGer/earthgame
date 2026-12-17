/* eslint-disable react-refresh/only-export-components -- 拆分入口：保留默认导出并统一再导出拆出模块 */
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { exposePolarDebug, polarCounts, usePolar } from './polarState'
import { ARRAY_CENTER, HIGH_DIST, HIGH_MAX, ORANGE, PROTOTYPE_LAYOUT, PYLON_POSITIONS, PolarCelestial, PolarEnvironment, PolarSky, SnowGround } from './polarKit'
import { CentralSpire, CommTower, DriftingSnow, EnergyPylon, GroundMist, LatticeTower, PolarLights, PrototypeArray, RailCorridor, Tunnel, Wreck } from './polarStructures'

export default function PolarOutpost() {
  const links = usePolar((s) => s.links)
  const pylons = usePolar((s) => s.pylons)
  const connectModel = usePolar((s) => s.connectModel)
  const togglePylon = usePolar((s) => s.togglePylon)
  const counts = polarCounts(links, pylons)
  const [highIds, setHighIds] = useState<string[]>([])
  const lastCheck = useRef(0)
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)

  useEffect(() => {
    const previous = scene.fog
    scene.fog = new THREE.FogExp2('#0b1a26', 0.0042)
    return () => {
      scene.fog = previous
    }
  }, [scene])

  useEffect(() => {
    exposePolarDebug()
    return () => {
      const w = window as unknown as { __polar?: unknown }
      delete w.__polar
    }
  }, [])

  // 近景高模导演：每 250ms 只把最近的最多 2 座换成 150 万面高模
  useFrame(() => {
    const now = performance.now()
    if (now - lastCheck.current < 250) return
    lastCheck.current = now
    camera.getWorldPosition(tmp)
    const near = PROTOTYPE_LAYOUT.map((layout) => {
      const dx = tmp.x - layout.pos[0]
      const dz = tmp.z - layout.pos[1]
      return { id: layout.asset.id, d: Math.hypot(dx, dz) }
    })
      .filter((x) => x.d < HIGH_DIST)
      .sort((a, b) => a.d - b.d)
      .slice(0, HIGH_MAX)
      .map((x) => x.id)
    setHighIds((prev) => (prev.length === near.length && prev.every((id, i) => id === near[i]) ? prev : near))
  })

  return (
    <group name="polar-outpost">
      <PolarSky />
      <PolarEnvironment />
      <PolarCelestial />
      <SnowGround />
      <RailCorridor />
      <Tunnel />
      <PolarLights />
      <LatticeTower position={[-16, 0, -18]} />
      <CommTower position={[70, 0, -56]} />
      <CentralSpire position={[38, 0, -60]} />
      <Wreck position={[-54, 0, -26]} />
      {PYLON_POSITIONS.map((p, i) => (
        <EnergyPylon
          key={i}
          index={i}
          active={!!pylons[i]}
          position={p}
          onToggle={() => togglePylon(i)}
        />
      ))}
      <PrototypeArray highIds={highIds} links={links} onConnect={connectModel} />
      <DriftingSnow />
      <GroundMist />
      {/* 完成时阵列中心的上升光柱：与 4 座等离子塔的天空光柱形成闭环 */}
      {counts.complete && (
        <group position={[ARRAY_CENTER[0], 20, ARRAY_CENTER[1]]}>
          <mesh raycast={() => null}>
            <cylinderGeometry args={[0.5, 1.1, 120, 12, 1, true]} />
            <meshBasicMaterial color={ORANGE} transparent opacity={0.18} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
          <pointLight position={[0, 18, 0]} color={ORANGE} intensity={34} distance={90} decay={1.5} />
        </group>
      )}
    </group>
  )
}

/* ---- 拆出模块统一再导出（外部 from './PolarOutpost' 导入不变） ---- */
export type { PrototypeLayout } from './polarKit'
export { ARRAY_CENTER, ARRAY_DECK_RADIUS, TUNNEL_Z, HIGH_DIST, HIGH_MAX, PROTOTYPE_LAYOUT, PYLON_POSITIONS, METAL, METAL_DARK, SNOW_WHITE, CYAN, ORANGE, lowAsset, highAsset, HighUnit, PolarEnvironment, PolarSky, PolarCelestial, SnowGround } from './polarKit'
export { RailCorridor, Tunnel, EnergyPylon, PrototypeArray, LatticeTower, CommTower, CentralSpire, Wreck, DriftingSnow, GroundMist, PolarLights } from './polarStructures'
