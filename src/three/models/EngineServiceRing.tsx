/**
 * EngineServiceRing —— 行星发动机的双层维修环
 * =================================================================
 * 原文件丢失。EngineArk 的成品模型归一化后高 7.6、基座半径约 2.5，
 * 注释写明"代码原生双层维修环：把外挂机械收束成统一结构"，
 * 因此这里做两层环形检修栈道 + 立柱 + 管线，模型空间、不接收 props。
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

const SEG = 20
const R_IN = 2.85
const R_OUT = 3.45
const Y_IN = 0.34
const Y_OUT = 0.66

export function EngineServiceRing() {
  const postRef = useRef<THREE.InstancedMesh>(null)

  const { postGeo, postMat, pipeGeo, pipeMat } = useMemo(
    () => ({
      postGeo: new THREE.BoxGeometry(0.09, 0.52, 0.09),
      postMat: new THREE.MeshStandardMaterial({ color: '#8f9aa4', roughness: 0.55, metalness: 0.6 }),
      pipeGeo: new THREE.CylinderGeometry(0.04, 0.04, 0.6, 8),
      pipeMat: new THREE.MeshStandardMaterial({ color: '#3d4852', roughness: 0.55, metalness: 0.5 }),
    }),
    [],
  )

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const p = new THREE.Vector3()
    const one = new THREE.Vector3(1, 1, 1)
    const e = new THREE.Euler()
    if (postRef.current) {
      for (let i = 0; i < SEG; i++) {
        const a = (i / SEG) * Math.PI * 2
        // 内外两层的立柱交替，视觉上读成"双层"
        const r = i % 2 === 0 ? R_IN : R_OUT
        const y = i % 2 === 0 ? Y_IN + 0.26 : Y_OUT + 0.26
        p.set(Math.cos(a) * r, y, Math.sin(a) * r)
        e.set(0, -a, 0)
        q.setFromEuler(e)
        m.compose(p, q, one)
        postRef.current.setMatrixAt(i, m)
      }
      postRef.current.instanceMatrix.needsUpdate = true
      postRef.current.computeBoundingSphere()
    }
  }, [])

  return (
    <group name="engine-service-ring">
      {/* 两层栈道环面 */}
      <mesh position={[0, Y_IN, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} receiveShadow>
        <ringGeometry args={[R_IN - 0.16, R_IN + 0.16, 72]} />
        <meshStandardMaterial color="#6f7a84" roughness={0.7} metalness={0.45} />
      </mesh>
      <mesh position={[0, Y_OUT, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[R_OUT - 0.14, R_OUT + 0.14, 72]} />
        <meshStandardMaterial color="#7d8892" roughness={0.72} metalness={0.4} />
      </mesh>

      {/* 栈道边缘的橙警示带（两层） */}
      <mesh position={[0, Y_IN + 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[R_IN + 0.16, R_IN + 0.2, 72]} />
        <meshStandardMaterial color="#d9622c" roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh position={[0, Y_OUT + 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[R_OUT + 0.14, R_OUT + 0.18, 72]} />
        <meshStandardMaterial color="#d9622c" roughness={0.6} metalness={0.3} />
      </mesh>

      {/* 立柱 */}
      <instancedMesh ref={postRef} args={[postGeo, postMat, SEG]} raycast={() => null} castShadow />

      {/* 供能脐带：8 根竖管贴在内外环之间 */}
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + 0.2
        return (
          <mesh
            key={i}
            geometry={pipeGeo}
            material={pipeMat}
            position={[Math.cos(a) * (R_IN + 0.34), 0.28, Math.sin(a) * (R_IN + 0.34)]}
            raycast={() => null}
          />
        )
      })}
    </group>
  )
}
