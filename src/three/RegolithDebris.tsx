import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { heightAt } from './terrainMath'

// §182 M3 月壤近景碎屑：InstancedMesh 单 draw call（红线：同类大量对象必须实例化）。
// 纯装饰：raycast off、不注册碰撞，零回归。种子随机保证每帧布局稳定。
const COUNT = 320
const SPREAD = 55

function mulberry(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export default function RegolithDebris() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const rnd = useMemo(() => mulberry(20261119), [])

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const s = new THREE.Vector3()
    const p = new THREE.Vector3()
    for (let i = 0; i < COUNT; i++) {
      const x = (rnd() - 0.5) * 2 * SPREAD
      const z = (rnd() - 0.5) * 2 * SPREAD
      const y = heightAt(x, z)
      const sc = 0.06 + rnd() * 0.22
      p.set(x, y + sc * 0.3, z)
      e.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI)
      q.setFromEuler(e)
      s.set(sc, sc * (0.6 + rnd() * 0.6), sc)
      m.compose(p, q, s)
      mesh.setMatrixAt(i, m)
    }
    mesh.instanceMatrix.needsUpdate = true
  }, [rnd])

  return (
    <instancedMesh
      ref={ref}
      name="regolith-debris"
      args={[undefined, undefined, COUNT]}
      raycast={() => null}
      frustumCulled={false}
    >
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color="#8a8d90" roughness={0.97} metalness={0} />
    </instancedMesh>
  )
}