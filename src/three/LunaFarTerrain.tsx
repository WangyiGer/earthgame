/**
 * LunaFarTerrain —— 细地形之外的连续外圈月面
 * =================================================================
 * 原文件丢失。它在 LunaScene 里承担「§265 外圈有渲染网格」这一环：
 * 把 220m 细地形（TERRAIN_SIZE）之外的月面补成一片连续的低频起伏，
 * 与 `playerGroundLuna` 的外圈公式严格同源，玩家走出细地形不会看到"断崖/空气墙"。
 *
 * 做法：极坐标环形网格（径向 26 环 × 周向 120 段），顶点 y 直接取
 * playerGroundLuna(x, z) —— 越往外它自动切到低频 fbm 分支，所以这里不需要
 * 再写第二套噪声，天然无缝。颜色按距离压暗，远山读成剪影。
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { TERRAIN_SIZE, playerGroundLuna } from './terrainMath'

const INNER = TERRAIN_SIZE / 2 - 3
const OUTER = 980
const RINGS = 26
const SEGS = 120

export default function LunaFarTerrain() {
  const geometry = useMemo(() => {
    const positions: number[] = []
    const colors: number[] = []
    const indices: number[] = []
    const inner = new THREE.Color('#6d6a63')
    const outer = new THREE.Color('#2b2a28')
    const c = new THREE.Color()

    for (let r = 0; r <= RINGS; r++) {
      // 近处密、远处疏：t^1.7 让第一圈细节跟细地形接得上
      const t = r / RINGS
      const radius = INNER + (OUTER - INNER) * Math.pow(t, 1.7)
      for (let s = 0; s < SEGS; s++) {
        const a = (s / SEGS) * Math.PI * 2
        const x = Math.cos(a) * radius
        const z = Math.sin(a) * radius
        positions.push(x, playerGroundLuna(x, z), z)
        c.copy(inner).lerp(outer, Math.pow(t, 0.7))
        colors.push(c.r, c.g, c.b)
      }
    }

    for (let r = 0; r < RINGS; r++) {
      for (let s = 0; s < SEGS; s++) {
        const a = r * SEGS + s
        const b = r * SEGS + ((s + 1) % SEGS)
        const cc = (r + 1) * SEGS + s
        const d = (r + 1) * SEGS + ((s + 1) % SEGS)
        // 逆时针（俯视）保证法线朝上
        indices.push(a, cc, b, b, cc, d)
      }
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }, [])

  return (
    <mesh geometry={geometry} receiveShadow raycast={() => null} frustumCulled>
      <meshStandardMaterial vertexColors roughness={1} metalness={0} />
    </mesh>
  )
}
