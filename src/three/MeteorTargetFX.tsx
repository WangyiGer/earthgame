import * as THREE from 'three'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { BUILDING_MAP } from '../game/constants'
import { gridToWorld, heightAt } from './terrainMath'

/**
 * 陨石锁定演出：红色落点环 + 朝目标砸落的流星 + 防空曳光弹。
 * 只读 store；warning 消失即卸载，不产生常驻 draw call。
 */
export default function MeteorTargetFX() {
  const warnings = useGame((s) => s.eventWarnings)
  const facilities = useGame((s) => s.facilities)
  const day = useGame((s) => s.day)

  const warning = warnings.find((w) => w.id === 'meteor_rain')
  const target = warning?.meta?.targetUid
    ? facilities.find((f) => f.uid === warning.meta!.targetUid)
    : null

  const targetPos = useMemo(() => {
    if (!target) return null
    const [x, z] = gridToWorld(target.gx, target.gy)
    return new THREE.Vector3(x, heightAt(x, z) + 0.12, z)
  }, [target])

  const interceptors = useMemo(() => {
    const list: { pos: THREE.Vector3 }[] = []
    for (const f of facilities) {
      const def = BUILDING_MAP[f.defId]
      if (!def?.intercept || f.damaged || f.phase < (def.phases ?? 1) || f.planet !== 'luna') continue
      const [x, z] = gridToWorld(f.gx, f.gy)
      list.push({ pos: new THREE.Vector3(x, heightAt(x, z) + 1.7, z) })
      if (list.length >= 8) break
    }
    return list
  }, [facilities])

  const { meteorPos, meteorTrail, tracerPos } = useMemo(() => {
    const meteorPos = new Float32Array(16 * 3)
    const meteorTrail = new Float32Array(16 * 2 * 3)
    const tracerPos = new Float32Array(Math.max(1, interceptors.length) * 2 * 3)
    return { meteorPos, meteorTrail, tracerPos }
  }, [interceptors.length])

  const trailRef = useRef<THREE.LineSegments>(null)
  const headRef = useRef<THREE.Points>(null)
  const tracerRef = useRef<THREE.LineSegments>(null)
  const ringRef = useRef<THREE.MeshBasicMaterial>(null)
  const incomingMat = useRef<THREE.LineBasicMaterial>(null)

  // 曳光弹几何只在拦截器/目标变化时重算
  useLayoutEffect(() => {
    if (!targetPos || !interceptors.length) return
    const a = tracerPos
    a.fill(0)
    for (let i = 0; i < interceptors.length; i++) {
      const s = interceptors[i].pos
      const e = targetPos
      a[i * 6] = s.x
      a[i * 6 + 1] = s.y
      a[i * 6 + 2] = s.z
      a[i * 6 + 3] = e.x
      a[i * 6 + 4] = e.y + 0.5
      a[i * 6 + 5] = e.z
    }
    const g = tracerRef.current?.geometry
    if (g) g.attributes.position.needsUpdate = true
  }, [targetPos, interceptors, tracerPos])

  useFrame((s, delta) => {
    if (!warning || !targetPos) return
    const t = s.clock.elapsedTime
    const top = new THREE.Vector3(targetPos.x + 22, targetPos.y + 46, targetPos.z + 16)
    const hp = meteorPos
    const tp = meteorTrail
    for (let i = 0; i < 16; i++) {
      const p = ((t * 0.55 + i / 16) % 1)
      const x = THREE.MathUtils.lerp(top.x, targetPos.x, p)
      const y = THREE.MathUtils.lerp(top.y, targetPos.y, p * p)
      const z = THREE.MathUtils.lerp(top.z, targetPos.z, p)
      hp[i * 3] = x + Math.sin(i * 3.1) * 1.3
      hp[i * 3 + 1] = y
      hp[i * 3 + 2] = z + Math.cos(i * 2.3) * 1.3
      tp[i * 6] = hp[i * 3]
      tp[i * 6 + 1] = hp[i * 3 + 1]
      tp[i * 6 + 2] = hp[i * 3 + 2]
      tp[i * 6 + 3] = hp[i * 3] + 0.8
      tp[i * 6 + 4] = hp[i * 3 + 1] + 2.2
      tp[i * 6 + 5] = hp[i * 3 + 2] - 0.6
    }
    const headGeo = headRef.current?.geometry
    if (headGeo) headGeo.attributes.position.needsUpdate = true
    const trailGeo = trailRef.current?.geometry
    if (trailGeo) trailGeo.attributes.position.needsUpdate = true
    if (incomingMat.current) incomingMat.current.opacity = 0.5 + 0.3 * Math.sin(t * 8)
    if (ringRef.current) {
      ringRef.current.opacity = 0.35 + 0.35 * Math.abs(Math.sin(t * 7))
      ringRef.current.color.set(interceptors.length ? '#7cffb2' : '#ff4a3a')
    }
    if (tracerRef.current) {
      const m = tracerRef.current.material as THREE.LineBasicMaterial
      m.opacity = 0.35 + 0.55 * Math.abs(Math.sin(t * 20))
    }
    void delta
  })

  if (!warning || !targetPos) return null
  const remain = Math.max(0, warning.atDay - day)

  return (
    <group name="meteor-lock">
      {/* 锁定落点环 */}
      <mesh position={[targetPos.x, targetPos.y + 0.04, targetPos.z]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[1.1, 1.65, 48]} />
        <meshBasicMaterial ref={ringRef} color="#ff4a3a" transparent opacity={0.5} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>

      {/* 朝目标砸落的流星头 + 尾迹 */}
      <points ref={headRef} raycast={() => null} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[meteorPos, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#ff8a5a" size={0.42} transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation />
      </points>
      <lineSegments ref={trailRef} raycast={() => null} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[meteorTrail, 3]} />
        </bufferGeometry>
        <lineBasicMaterial ref={incomingMat} color="#ff6a3a" transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>

      {/* 拦截火力：炮塔/无人机 → 目标 */}
      {interceptors.length > 0 && (
        <lineSegments ref={tracerRef} raycast={() => null} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[tracerPos, 3]} />
          </bufferGeometry>
          <lineBasicMaterial color="#7cffb2" transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
        </lineSegments>
      )}

      {/* 落点冲击预兆：剩余最后 2 秒加亮 */}
      {remain < 2 && (
        <pointLight position={[targetPos.x, targetPos.y + 2, targetPos.z]} color="#ff6a3a" intensity={2.5} distance={10} decay={1.8} />
      )}
    </group>
  )
}

/** 陨石抵达前的轻微相机震动（放在 PlayerController 之后执行） */
export function CrisisCameraShake() {
  const { camera } = useThree()
  const fired = useRef<string | null>(null)
  const until = useRef(0)

  useFrame((s) => {
    const st = useGame.getState()
    // 只在 PlayerController 每帧重写相机时加减震；指挥视角/暂停态不做，避免相机漂移
    if (st.inputOwner !== 'player') return
    const w = st.eventWarnings.find((x) => x.id === 'meteor_rain')
    const key = w ? `${w.id}-${w.atDay}` : null
    if (w && key && st.day >= w.atDay - 0.35 && fired.current !== key) {
      fired.current = key
      until.current = s.clock.elapsedTime + 0.7
    }
    if (s.clock.elapsedTime < until.current) {
      const k = (until.current - s.clock.elapsedTime) / 0.7
      camera.position.x += Math.sin(s.clock.elapsedTime * 82) * 0.035 * k
      camera.position.y += Math.cos(s.clock.elapsedTime * 67) * 0.025 * k
    }
  })
  return null
}
