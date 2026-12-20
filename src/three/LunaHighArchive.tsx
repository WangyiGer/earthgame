import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import HiresModel from './HiresModel'
import { walkGroundLuna } from './terrainMath'
import { collisionRegistry } from './collisionRegistry'
import { BlinkDot, mergedBoxes, type BoxSpec } from './models/Greebles'
import { USER_HIRES_ASSETS } from './user-hires-assets'
import type { HiresAsset } from './hires-assets'

/**
 * 月面 · 高模档案馆（2026-11-27）
 * ----------------------------------------------------------------
 * 用户补充的 7 座高模不再只活在展示间：在工业区南侧、生活区以东的空地
 * （x 46..98 / z -96..-82）沿弧线排成一座露天档案馆。
 *
 * 性能策略：
 *   · 远景/全场永远挂 7 座离线低模代理（public/models/user-hires-lod，
 *     由 scripts/build-user-hires-lod.mjs 生成，单座约 0.18~0.68MB / 4~10 万面）；
 *   · 相机进入档案馆 26m 内时，只把「最近的最多 3 座」换成 150 万面高模，
 *     离开即卸载高模并回到低模，避免 7 座 1000 万面同时进显存；
 *   · 高模加载期间由 Suspense fallback 继续显示低模，不闪空。
 *
 * 高模本身仍是展示间同一批 Draco+WebP GLB；正式建筑映射见
 * docs/高模正式建筑映射-20261127.md，但本档案馆不替换任何玩法建筑外观。
 */

const ARCHIVE_CENTER: [number, number] = [72, -112]
const ARCHIVE_RADIUS = 30
/** 展台离地高度（模型底面落在台面） */
const PLINTH_H = 0.9
/** 展台半径 */
const PLINTH_R = 3.5
/** 进入高模切换的半径；最多同时 3 座高模 */
const HIGH_DIST = 26
const HIGH_MAX = 3

const ARC_START = 32
const ARC_END = 148

type ArchiveExhibit = {
  id: string
  name: string
  buildingId: string
  high: HiresAsset
  low: HiresAsset
  position: [number, number]
  rotY: number
}

function deg2rad(d: number): number {
  return (d * Math.PI) / 180
}

const EXHIBITS: ArchiveExhibit[] = USER_HIRES_ASSETS.map((asset, i) => {
  const t = USER_HIRES_ASSETS.length <= 1 ? 0.5 : i / (USER_HIRES_ASSETS.length - 1)
  const angle = deg2rad(ARC_START + (ARC_END - ARC_START) * t)
  const position: [number, number] = [
    ARCHIVE_CENTER[0] + ARCHIVE_RADIUS * Math.cos(angle),
    ARCHIVE_CENTER[1] + ARCHIVE_RADIUS * Math.sin(angle),
  ]
  return {
    id: asset.id,
    name: asset.name,
    buildingId: asset.buildingId,
    position,
    rotY: 0.42 + i * 0.13,
    high: { ...asset, targetSize: 8.4, rotY: 0, anchor: 'ground' },
    low: {
      ...asset,
      file: `${asset.id}.glb`,
      dir: '/models/user-hires-lod',
      targetSize: 8.4,
      rotY: 0,
      anchor: 'ground',
      draco: true,
    },
  }
})

/** 高模 wrapper：卸载时清掉 useGLTF 缓存，避免走遍 7 座后显存永久堆满 */
function HighArchiveModel({ asset }: { asset: HiresAsset }) {
  const url = `${asset.dir}/${asset.file}`
  useEffect(() => {
    return () => {
      useGLTF.clear(url)
    }
  }, [url])
  return <HiresModel asset={asset} />
}

/** 单个展台：台座 + 发光环 + 低模/高模切换 */
function Exhibit({
  exhibit,
  index,
  active,
}: {
  exhibit: ArchiveExhibit
  index: number
  active: boolean
}) {
  const [x, z] = exhibit.position
  const y = walkGroundLuna(x, z)
  const top = y + PLINTH_H
  const numberGeo = useMemo(
    () =>
      mergedBoxes(
        Array.from({ length: index + 1 }, (_, i) => ({
          p: [-1.2 + i * 0.34, PLINTH_H * 0.55, PLINTH_R * 0.9] as [number, number, number],
          s: [0.12, 0.12, 0.03] as [number, number, number],
        })),
      ),
    [index],
  )

  return (
    <group
      position={[x, y, z]}
      name={`uhires-archive-${exhibit.id}`}
      userData={{ buildingId: exhibit.buildingId }}
    >
      {/* 深色金属展台 */}
      <mesh position={[0, PLINTH_H / 2, 0]} castShadow receiveShadow raycast={() => null}>
        <cylinderGeometry args={[PLINTH_R * 0.94, PLINTH_R, PLINTH_H, 24]} />
        <meshStandardMaterial color="#2a3540" metalness={0.72} roughness={0.42} />
      </mesh>
      {/* 台面发光环：档案馆的视觉识别 */}
      <mesh position={[0, PLINTH_H + 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[PLINTH_R * 0.82, PLINTH_R * 0.98, 48]} />
        <meshBasicMaterial
          color="#7fe9ff"
          transparent
          opacity={0.62}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      {/* 台座编号灯（不依赖字体）——阶段 BU：(index+1) 颗小方块合并为 1 mesh */}
      <mesh geometry={numberGeo} raycast={() => null}>
        <meshBasicMaterial color="#ffd9a0" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <group position={[0, top, 0]} rotation={[0, exhibit.rotY, 0]}>
        <Suspense fallback={<HiresModel asset={exhibit.low} />}>
          {active ? <HighArchiveModel asset={exhibit.high} /> : <HiresModel asset={exhibit.low} />}
        </Suspense>
      </group>
      <BlinkDot position={[0, PLINTH_H + 0.35, PLINTH_R * 0.9]} color="#39ff9e" size={0.07} speed={2.4} />
    </group>
  )
}

/** 档案馆局部投光：南侧远离基地主光，给展台补冷白轮廓，避免高模只剩黑剪影。
 *  §258：由 `LunaBaseExternal` 挂在 FarCull **之外**常驻——原来跟着馆体一起被远距剔除，
 *  灯数 26→22 会让 three 把全场材质重编一遍（分离那一帧 6s）。 */
export function ArchiveLights() {
  return (
    <>
      <pointLight position={[52, 8.5, -90]} intensity={55} distance={46} decay={1.35} color="#cfeeff" />
      <pointLight position={[72, 11, -83]} intensity={65} distance={52} decay={1.3} color="#e8f6ff" />
      <pointLight position={[92, 8.5, -90]} intensity={55} distance={46} decay={1.35} color="#cfeeff" />
      <pointLight position={[72, 4.5, -72]} intensity={28} distance={30} decay={1.4} color="#7fe9ff" />
    </>
  )
}

/** 入口门架：从基地一侧看过去的「档案馆」剪影 */
function ArchiveGate() {  const x = 72
  const z = -72
  const y = walkGroundLuna(x, z)
  return (
    <group position={[x, y, z]} name="uhires-archive-gate">
      {[-8.5, 8.5].map((dx) => (
        <group key={dx} position={[dx, 0, 0]}>
          <mesh position={[0, 2.6, 0]} castShadow raycast={() => null}>
            <boxGeometry args={[0.55, 5.2, 0.55]} />
            <meshStandardMaterial color="#2a3540" metalness={0.78} roughness={0.36} />
          </mesh>
          <mesh position={[0, 2.6, 0.29]} raycast={() => null}>
            <boxGeometry args={[0.12, 4.2, 0.035]} />
            <meshBasicMaterial color="#7fe9ff" transparent opacity={0.75} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 5.15, 0]} castShadow raycast={() => null}>
        <boxGeometry args={[18, 0.42, 0.52]} />
        <meshStandardMaterial color="#2a3540" metalness={0.78} roughness={0.36} />
      </mesh>
      <mesh position={[0, 5.15, 0.27]} raycast={() => null}>
        <boxGeometry args={[14, 0.09, 0.035]} />
        <meshBasicMaterial color="#7fe9ff" transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  )
}

/** 弧线步道 + 入口引导线（合并为单 mesh，避免几十个 draw call） */
function ArchiveFloor() {
  const geometry = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i <= 44; i++) {
      const t = i / 44
      const angle = deg2rad(ARC_START + (ARC_END - ARC_START) * t)
      const x = ARCHIVE_CENTER[0] + (ARCHIVE_RADIUS + 4.2) * Math.cos(angle)
      const z = ARCHIVE_CENTER[1] + (ARCHIVE_RADIUS + 4.2) * Math.sin(angle)
      specs.push({ p: [x, walkGroundLuna(x, z) + 0.035, z], s: [1.6, 0.045, 0.7] })
    }
    // 入口引道：从门架到弧线中点
    for (let i = 0; i <= 12; i++) {
      const t = i / 12
      const x = 72 + (t - 0.5) * 0.9
      const z = -72 - t * 9.6
      specs.push({ p: [x, walkGroundLuna(x, z) + 0.035, z], s: [3.2, 0.045, 0.7] })
    }
    return mergedBoxes(specs)
  }, [])
  return (
    <mesh geometry={geometry} raycast={() => null}>
      <meshStandardMaterial color="#38464f" metalness={0.55} roughness={0.55} />
    </mesh>
  )
}

/**
 * 高模档案馆主组件。
 * 只负责「摆哪、什么时候换高模」，不依赖任何经济/建筑 ID。
 */
export default function LunaHighArchive() {
  const camera = useThree((s) => s.camera)
  const [activeIds, setActiveIds] = useState<string[]>([])
  const lastCheck = useRef(0)
  const tmp = useMemo(() => new THREE.Vector3(), [])

  // 展台碰撞：7 个圆 + 门架两根柱；卸载时全部注销（HMR 安全）
  useEffect(() => {
    const ids = EXHIBITS.map((e) => `uhires-archive-${e.id}`)
    ids.forEach((id, i) => {
      const e = EXHIBITS[i]
      collisionRegistry.register({ id, x: e.position[0], z: e.position[1], r: PLINTH_R + 0.15 })
    })
    collisionRegistry.register({ id: 'uhires-archive-gate-l', x: 63.5, z: -72, r: 0.7 })
    collisionRegistry.register({ id: 'uhires-archive-gate-r', x: 80.5, z: -72, r: 0.7 })
    return () => {
      ids.forEach((id) => collisionRegistry.unregister(id))
      collisionRegistry.unregister('uhires-archive-gate-l')
      collisionRegistry.unregister('uhires-archive-gate-r')
    }
  }, [])

  useFrame(() => {
    const now = performance.now()
    if (now - lastCheck.current < 320) return
    lastCheck.current = now
    camera.getWorldPosition(tmp)
    const near = EXHIBITS.map((e) => ({
      id: e.id,
      d: Math.hypot(tmp.x - e.position[0], tmp.z - e.position[1]),
    }))
      .filter((e) => e.d <= HIGH_DIST)
      .sort((a, b) => a.d - b.d)
      .slice(0, HIGH_MAX)
      .map((e) => e.id)
    const changed = near.length !== activeIds.length || near.some((id, i) => id !== activeIds[i])
    if (changed) setActiveIds(near)
    if (import.meta.env.DEV) {
      ;(window as unknown as { __highArchive?: unknown }).__highArchive = {
        activeIds: near,
        camera: [Number(tmp.x.toFixed(1)), Number(tmp.z.toFixed(1))],
        exhibits: EXHIBITS.map((e) => ({ id: e.id, x: Number(e.position[0].toFixed(1)), z: Number(e.position[1].toFixed(1)) })),
      }
    }
  })

  return (
    <group name="luna-high-archive">
      <ArchiveFloor />
      <ArchiveGate />
      {EXHIBITS.map((e, i) => (
        <Exhibit key={e.id} exhibit={e} index={i} active={activeIds.includes(e.id)} />
      ))}
    </group>
  )
}
