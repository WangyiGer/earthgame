import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useGame } from '../../store/useStore'
import { BUILDING_MAP } from '../../game/constants'
import type { Facility } from '../../game/types'
import { facilityRefs } from './facilityRegistry'

/** 单次落成闪光寿命（秒）：1.2–1.6s 区间内取 1.4s，到期自卸载 */
const FLASH_LIFE = 1.4

interface Flash {
  key: string
  uid: string
  position: [number, number, number]
  scale: number
}

/**
 * 模块级闪光注册表（与 labelBus 同思路）。
 * ---------------------------------------------------------------------------
 * zustand 订阅回调里直接调 React setState 在分帧/Suspense 场景下存在提交竞态，
 * 因此订阅侧只把新闪光推入注册表；管理器在 R3F 帧循环里比对注册表长度，
 * 有变化再同步本地 state，React 状态更新走 R3F 帧节奏，提交稳定。
 */
const registry: Flash[] = []

/** 触发源与 SoundBridge 对齐：订阅 store，比较 stats.builtCount 是否增加 */
function isComplete(f: Facility): boolean {
  const def = BUILDING_MAP[f.defId]
  return f.phase >= (def?.phases ?? 1)
}

/** 单枚落成闪光：环形扩散 + 短促亮度脉冲，到期回调卸载，不播音效 */
function CompleteFlashFx({ flash, onDone }: { flash: Flash; onDone: () => void }) {
  const ringRef = useRef<THREE.Mesh>(null)
  const ringMat = useRef<THREE.MeshBasicMaterial>(null)
  const coreRef = useRef<THREE.Mesh>(null)
  const coreMat = useRef<THREE.MeshBasicMaterial>(null)
  const lightRef = useRef<THREE.PointLight>(null)
  const lifeRef = useRef(0)
  const doneRef = useRef(false)

  useFrame((_, delta) => {
    if (doneRef.current) return
    // 用 delta 累加计时，避免 clock.elapsedTime 被游戏速度 / 场景重置影响寿命
    lifeRef.current += Math.min(delta, 0.1)
    const t = lifeRef.current / FLASH_LIFE
    if (t >= 1) {
      doneRef.current = true
      onDone()
      return
    }
    // easeOutCubic：先快后慢扩散
    const e = 1 - Math.pow(1 - t, 3)
    const s = flash.scale
    const ringR = (0.5 + e * 2.0) * s
    ringRef.current?.scale.setScalar(ringR)
    coreRef.current?.scale.setScalar((1 - t * 0.6) * s)
    if (ringMat.current) ringMat.current.opacity = (1 - t) * 0.85
    if (coreMat.current) coreMat.current.opacity = (1 - t) * 0.9
    if (lightRef.current) lightRef.current.intensity = (1 - t) * 1.4
  })

  return (
    <group name="facility-complete-flash" position={flash.position}>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[0.32, 0.44, 48]} />
        <meshBasicMaterial
          ref={ringMat}
          color="#7ff3ff"
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={coreRef} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[0.05, 0.28, 32]} />
        <meshBasicMaterial
          ref={coreMat}
          color="#eafcff"
          transparent
          opacity={0.9}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <pointLight ref={lightRef} position={[0, 0.6, 0]} color="#9fe8ff" intensity={1.4} distance={6 * flash.scale} decay={2} />
    </group>
  )
}

/**
 * 落成闪光管理器（G5）
 * ---------------------------------------------------------------------------
 * 与 `SoundBridge` 用同一触发源（`stats.builtCount` 增量）：侦测到新增完工时，
 * 定位刚达标的设施，在其世界坐标放一枚一次性闪光。音效由 SoundBridge 负责，
 * 本组件只做视觉，不重复播音频。
 */
export default function CompleteFlashManager() {
  const [flashes, setFlashes] = useState<Flash[]>([])
  const flashedRef = useRef<Set<string>>(new Set())
  const lastSyncLen = useRef(-1)

  // 预置开局已完工设施，避免首次增量时把种子设施误判为新落成而闪一片
  useEffect(() => {
    const st = useGame.getState()
    for (const f of st.facilities) {
      if (isComplete(f)) flashedRef.current.add(f.uid)
    }
  }, [])

  useEffect(() => {
    const unsub = useGame.subscribe((s, p) => {
      if (s.stats.builtCount <= p.stats.builtCount) return
      const fresh: Facility[] = []
      for (const f of s.facilities) {
        if (isComplete(f) && !flashedRef.current.has(f.uid)) fresh.push(f)
      }
      if (!fresh.length) return
      for (const f of fresh) flashedRef.current.add(f.uid)

      for (const f of fresh) {
        const obj = facilityRefs.get(f.uid)
        const pos = obj
          ? (obj.getWorldPosition(new THREE.Vector3()).toArray() as [number, number, number])
          : ([0, 0, 0] as [number, number, number])
        const flash: Flash = {
          key: `${f.uid}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          uid: f.uid,
          position: pos,
          scale: f.planet === 'earth' ? 0.55 : 1.6,
        }
        registry.push(flash)
      }
    })
    return unsub
  }, [])

  // R3F 帧循环：注册表有变化才同步本地 state（订阅侧不直接碰 React state）
  useFrame(() => {
    if (registry.length !== lastSyncLen.current) {
      lastSyncLen.current = registry.length
      setFlashes([...registry])
    }
  })

  const remove = (key: string) => {
    const i = registry.findIndex((f) => f.key === key)
    if (i >= 0) registry.splice(i, 1)
    lastSyncLen.current = registry.length
    setFlashes([...registry])
  }

  // DEV 探针：暴露闪光状态供 headless 调试
  if (import.meta.env.DEV) {
    ;(window as unknown as { __completeFlash?: { flashes: number; flashed: number } }).__completeFlash = {
      flashes: flashes.length,
      flashed: flashedRef.current.size,
    }
  }

  return (
    <group name="flash-manager-group">
      {flashes.map((f) => (
        <CompleteFlashFx key={f.key} flash={f} onDone={() => remove(f.key)} />
      ))}
    </group>
  )
}
