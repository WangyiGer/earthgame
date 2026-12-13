/**
 * DomeServiceRing —— 穹顶基座的维修服务环
 * =================================================================
 * 原文件丢失。DomeArk 的成品模型归一化后高 2.36、穹顶半径 ≈2.12，
 * 服务环挂在基座外侧：一圈检修吊臂 + 一圈供能脐带 + 储罐组。
 * 全部为模型空间坐标（DomeArk 内部 group 使用），不做世界定位。
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

const PODS = 18
const R = 2.26
const Y = 0.1

export function DomeServiceRing() {
  const podRef = useRef<THREE.InstancedMesh>(null)

  const { podGeo, podMat, tankGeo, tankMat } = useMemo(
    () => ({
      podGeo: new THREE.BoxGeometry(0.16, 0.12, 0.34),
      podMat: new THREE.MeshStandardMaterial({ color: '#b9c2cb', roughness: 0.72, metalness: 0.35 }),
      tankGeo: new THREE.CylinderGeometry(0.09, 0.09, 0.26, 10),
      tankMat: new THREE.MeshStandardMaterial({ color: '#d9622c', roughness: 0.6, metalness: 0.25 }),
    }),
    [],
  )

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const p = new THREE.Vector3()
    const one = new THREE.Vector3(1, 1, 1)
    const e = new THREE.Euler()
    if (podRef.current) {
      for (let i = 0; i < PODS; i++) {
        const a = (i / PODS) * Math.PI * 2
        p.set(Math.cos(a) * R, Y, Math.sin(a) * R)
        e.set(0, -a, 0)
        q.setFromEuler(e)
        m.compose(p, q, one)
        podRef.current.setMatrixAt(i, m)
      }
      podRef.current.instanceMatrix.needsUpdate = true
      podRef.current.computeBoundingSphere()
    }
  }, [])

  return (
    <group name="dome-service-ring">
      {/* 检修吊臂：18 个短舱沿圆周排开，法线朝外 */}
      <instancedMesh ref={podRef} args={[podGeo, podMat, PODS]} raycast={() => null} castShadow />
      {/* 环轨：一条细环 + 一条橙警示环 */}
      <mesh position={[0, Y + 0.075, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[R - 0.05, R + 0.05, 64]} />
        <meshStandardMaterial color="#8b949c" roughness={0.5} metalness={0.7} />
      </mesh>
      <mesh position={[0, Y + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[R + 0.13, R + 0.17, 64]} />
        <meshStandardMaterial color="#d9622c" roughness={0.6} metalness={0.3} />
      </mesh>
      {/* 储罐组：6 只橙白罐，交错插在吊臂之间 */}
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + 0.26
        return (
          <mesh
            key={i}
            geometry={tankGeo}
            material={tankMat}
            position={[Math.cos(a) * (R - 0.12), Y + 0.13, Math.sin(a) * (R - 0.12)]}
            raycast={() => null}
            castShadow
          />
        )
      })}
    </group>
  )
}
