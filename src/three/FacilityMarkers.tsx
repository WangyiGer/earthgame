/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { BUILDING_MAP } from '../game/constants'
import { gridToWorld, heightAt } from './terrainMath'
import type { Facility } from '../game/types'
import { modelFor } from './models/Models'
import { enhanceLunaBaseDetail } from './studio/materialFixes'
import { isSceneClickAllowed } from './sceneGesture'
import { useDisposeOnUnmount } from './useDisposeOnUnmount'
import { registerFacilityRef } from './facility/facilityRegistry'
import LabelsProjector from './facility/LabelsProjector'
import CompleteFlashManager from './facility/CompleteFlash'

const TIER_COLOR = ['#8fb8cc', '#35e0ff', '#ffd9a0']
/** 各等级设施的选中光环半径 */
const TIER_RING = [1.5, 2.2, 3.2]

export { TIER_COLOR, TIER_RING }

/** Canvas 纹理 Sprite 标签：无 React portal、中文走系统字体、始终面向相机 */
export function LabelSprite({ text, color, y }: { text: string; color: string; y: number }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 384
    canvas.height = 96
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'rgba(3,8,14,0.62)'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = `${color}88`
    ctx.lineWidth = 3
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4)
    ctx.font = "600 34px 'Microsoft YaHei', 'PingFang SC', sans-serif"
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = color
    ctx.shadowBlur = 14
    ctx.fillStyle = color
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    return tex
  }, [text, color])

  // T6-09：text/color 变化会重建贴图，hook 追踪所有历史实例并在卸载时统一释放
  useDisposeOnUnmount(texture)

  return (
    <sprite position={[0, y, 0]} scale={[3.6, 0.9, 1]}>
      <spriteMaterial map={texture} transparent depthWrite={false} />
    </sprite>
  )
}

/**
 * 受损设施：黑烟 + 火花 + 红色脉冲环（G5：星球无关，月面 / 地球按 scale 缩放）。
 * 只在 damaged=true 时挂载；不改变建筑本体拓扑，避免影响已验收的模型。
 * scale 按设施包围盒 / 机坪尺寸取值：月面 1，地球巨构按 tier 收小。
 */
export function DamagedFX({ scale = 1 }: { scale?: number }) {
  const smokeRef = useRef<THREE.Points>(null)
  const sparkRef = useRef<THREE.Points>(null)
  const ringRef = useRef<THREE.MeshBasicMaterial>(null)
  const smokeMat = useRef<THREE.PointsMaterial>(null)
  const sparkMat = useRef<THREE.PointsMaterial>(null)
  const S = scale

  const COUNT = 16
  const { smokePos, sparkPos, seed } = useMemo(() => {
    const smokePos = new Float32Array(COUNT * 3)
    const sparkPos = new Float32Array(COUNT * 3)
    const seed = new Float32Array(COUNT * 4)
    for (let i = 0; i < COUNT; i++) {
      seed[i * 4] = Math.random()
      seed[i * 4 + 1] = Math.random() * Math.PI * 2
      seed[i * 4 + 2] = 0.25 + Math.random() * 0.5
      seed[i * 4 + 3] = 0.4 + Math.random() * 0.8
    }
    return { smokePos, sparkPos, seed }
  }, [])

  useFrame((s) => {
    const t = s.clock.elapsedTime
    const sp = smokeRef.current?.geometry.attributes.position
    const kp = sparkRef.current?.geometry.attributes.position
    if (sp) {
      const arr = sp.array as Float32Array
      for (let i = 0; i < COUNT; i++) {
        const p = (t * 0.22 + seed[i * 4]) % 1
        const a = seed[i * 4 + 1]
        arr[i * 3] = Math.cos(a) * seed[i * 4 + 2] * (0.35 + p * 1.7) * S
        arr[i * 3 + 1] = S * (1.1 + p * 2.5)
        arr[i * 3 + 2] = Math.sin(a) * seed[i * 4 + 2] * (0.35 + p * 1.7) * S
      }
      sp.needsUpdate = true
    }
    if (kp) {
      const arr = kp.array as Float32Array
      for (let i = 0; i < COUNT; i++) {
        const p = (t * 1.35 + seed[i * 4]) % 1
        const a = seed[i * 4 + 1]
        arr[i * 3] = Math.cos(a) * p * 1.5 * S
        arr[i * 3 + 1] = S * (1.0 + Math.sin(p * Math.PI) * 1.6)
        arr[i * 3 + 2] = Math.sin(a) * p * 1.5 * S
      }
      kp.needsUpdate = true
    }
    if (smokeMat.current) smokeMat.current.opacity = 0.32 + 0.06 * Math.sin(t * 1.7)
    if (sparkMat.current) sparkMat.current.opacity = 0.45 + 0.45 * Math.abs(Math.sin(t * 9))
    if (ringRef.current) ringRef.current.opacity = 0.35 + 0.35 * Math.abs(Math.sin(t * 4.2))
  })

  return (
    <group name="facility-damaged-fx">
      <points ref={smokeRef} raycast={() => null}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[smokePos, 3]} />
        </bufferGeometry>
        <pointsMaterial ref={smokeMat} color="#4a4a4a" size={1.5 * S} transparent opacity={0.35} depthWrite={false} sizeAttenuation />
      </points>
      <points ref={sparkRef} raycast={() => null}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[sparkPos, 3]} />
        </bufferGeometry>
        <pointsMaterial ref={sparkMat} color="#ff9a4a" size={0.16 * S} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation />
      </points>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.1 * S, 0]} raycast={() => null}>
        <ringGeometry args={[1.3 * S, 1.55 * S, 40]} />
        <meshBasicMaterial ref={ringRef} color="#ff3b30" transparent opacity={0.6} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <pointLight position={[0, 1.2 * S, 0]} color="#ff6a2a" intensity={0.8} distance={3.5 * S} decay={2} />
    </group>
  )
}

/** 建筑模型：按 defId 分发到 Models.tsx 的精模 */
function MarkerShape({ facility, color }: { facility: Facility; color: string }) {
  const Model = modelFor(facility)
  const detailRef = useRef<THREE.Group>(null)
  useEffect(() => {
    // T2-31：月面建筑精细化贴图（补 PBR 缺失通道，只增强一次）
    if (facility.planet === 'luna' && detailRef.current) enhanceLunaBaseDetail(detailRef.current)
  }, [facility.planet, facility.uid])
  return (
    <group ref={detailRef}>
      <Model facility={facility} color={color} />
    </group>
  )
}

export default function FacilityMarkers() {
  const facilities = useGame((s) => s.facilities)
  const planet = useGame((s) => s.planet)
  const selectedUid = useGame((s) => s.selectedUid)
  const select = useGame((s) => s.select)
  const focusCamera = useGame((s) => s.focusCamera)
  if (planet !== 'luna') return null

  return (
    <group>
      <LabelsProjector planet="luna" curve={{ near: 10, far: 24, hide: 30 }} />
      <CompleteFlashManager />
      {facilities
        .filter((f) => f.planet === 'luna')
        .map((f) => {
          const def = BUILDING_MAP[f.defId]
          const [wx, wz] = gridToWorld(f.gx, f.gy)
          const wy = heightAt(wx, wz)
          const color = TIER_COLOR[def.tier]
          const selected = selectedUid === f.uid
          return (
            <group
              key={f.uid}
              name={`facility-${f.uid}`}
              ref={(g) => registerFacilityRef(f.uid, g)}
              position={[wx, wy, wz]}
              onClick={(e) => {
                e.stopPropagation()
                if (!isSceneClickAllowed()) return
                select(f.uid)
                focusCamera([wx, wy + 1.1, wz])
              }}
              onPointerOver={(e) => {
                e.stopPropagation()
                document.body.style.cursor = 'pointer'
              }}
              onPointerOut={() => {
                document.body.style.cursor = 'auto'
              }}
            >
              <MarkerShape facility={f} color={color} />
              {f.damaged && <DamagedFX />}
              {f.phase < (def.phases ?? 1) && (
                <group position={[0, 0.12, 0]}>
                  <mesh rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[TIER_RING[def.tier], TIER_RING[def.tier] + 0.28, 48]} />
                    <meshBasicMaterial color="#243040" transparent opacity={0.55} side={THREE.DoubleSide} />
                  </mesh>
                  <mesh rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[TIER_RING[def.tier], TIER_RING[def.tier] + 0.28, 48, 1, 0, Math.PI * 2 * (f.phase / (def.phases ?? 1))]} />
                    <meshBasicMaterial color="#ffd9a0" transparent opacity={0.95} side={THREE.DoubleSide} />
                  </mesh>
                </group>
              )}
              {selected && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
                  <ringGeometry args={[TIER_RING[def.tier], TIER_RING[def.tier] + 0.3, 48]} />
                  <meshBasicMaterial color={color} transparent opacity={0.8} side={THREE.DoubleSide} />
                </mesh>
              )}
            </group>
          )
        })}
    </group>
  )
}
