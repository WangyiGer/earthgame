/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * ModuleProxy —— 远景聚落低模代理（2026-12-12 重写；2026-12-21 阶段 BU 合并）
 * 用十几块 box/cylinder 拼出"连片模块群"的轮廓，供 FarCull 在远距替换真模型。
 * 阶段 BU：9 块 box 合并为 1 个几何（模块级缓存，3 个前哨共用）、材质模块级共享，
 * 每个代理 10 mesh → 2 mesh（模块群 1 + 地坪圆盘 1）。
 */
import * as THREE from 'three'
import { playerGroundLuna } from '../terrainMath'
import { mergedBoxes, type BoxSpec } from '../models/Greebles'

export interface ModuleProxyProps {
  position: [number, number]
  rotY?: number
  scale?: number
}

const PROXY_MAT = new THREE.MeshStandardMaterial({ color: '#c9cccf', roughness: 0.82, metalness: 0.08 })
const PAD_MAT = new THREE.MeshStandardMaterial({ color: '#b9bcc0', roughness: 0.95, metalness: 0 })

let proxyBoxGeo: THREE.BufferGeometry | null = null

/** 9 块模块的合并几何（确定性伪随机，与旧版逐块 box 的落点/尺寸完全一致） */
function getProxyBoxGeo(): THREE.BufferGeometry {
  if (proxyBoxGeo) return proxyBoxGeo
  const rnd = (i: number) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1
  const specs: BoxSpec[] = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2
    const r = 6 + rnd(i) * 10
    const w = 3 + rnd(i + 3) * 4
    const h = 2 + rnd(i + 7) * 5
    const d = 3 + rnd(i + 11) * 3
    return { p: [Math.cos(a) * r, h / 2, Math.sin(a) * r], s: [w, h, d] }
  })
  proxyBoxGeo = mergedBoxes(specs)
  return proxyBoxGeo
}

export default function ModuleProxy({ position, rotY = 0, scale = 1.6 }: ModuleProxyProps) {
  // 外围前哨位于细地形 ±110 之外：与远景月面同用 playerGroundLuna 贴地（AZ）
  const y = playerGroundLuna(position[0], position[1])
  return (
    <group position={[position[0], y, position[1]]} rotation={[0, rotY, 0]} scale={scale} name="module-proxy">
      <mesh geometry={getProxyBoxGeo()} material={PROXY_MAT} raycast={() => null} castShadow={false} receiveShadow />
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} material={PAD_MAT} receiveShadow raycast={() => null}>
        <circleGeometry args={[16, 24]} />
      </mesh>
    </group>
  )
}

export const moduleProxyMaterial = () =>
  new THREE.MeshStandardMaterial({ color: '#c9cccf', roughness: 0.82, metalness: 0.08 })