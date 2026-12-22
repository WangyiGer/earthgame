/**
 * FarCull —— 远距整组剔除（2026-12-12 重写）
 * 相机离 group 中心超过 hideDist 时，用 proxy 代替子节点，
 * 既省 draw call 又保留轮廓。
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

export interface FarCullProps {
  center: [number, number]
  hideDist: number
  enabled?: boolean
  name?: string
  proxy?: ReactNode
  children: ReactNode
}

const tmp = new THREE.Vector3()

export default function FarCull({ center, hideDist, enabled = true, name, proxy, children }: FarCullProps) {
  const [far, setFar] = useState(false)
  const ref = useRef<THREE.Group>(null)
  const last = useRef(false)

  // §CM：center 按分量取标量，数组 prop 新引用不再触发重跑；语义不变
  const cx = center[0]
  const cz = center[1]
  useEffect(() => {
    if (!enabled) {
      if (far) setFar(false)
      return
    }
    // 初始按一次距离判定，避免第一帧闪现代理
    setFar(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- far 只是防重复 setState 的读值；若进依赖，setFar(true) 之后 effect 会立刻把它重置回 false
  }, [enabled, hideDist, cx, cz])

  useFrame(({ camera }) => {
    if (!enabled) {
      if (last.current) {
        last.current = false
        setFar(false)
      }
      return
    }
    tmp.set(center[0], 0, center[1])
    const d = camera.position.distanceTo(tmp)
    const nowFar = d > hideDist
    // 加 5% 迟滞，避免边界抖动
    if (nowFar !== last.current && Math.abs(d - hideDist) > hideDist * 0.05) {
      last.current = nowFar
      setFar(nowFar)
    }
  })

  return (
    <group ref={ref} name={name}>
      {far ? proxy: children}
    </group>
  )
}
