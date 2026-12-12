/**
 * DestructibleChunk —— SDF 试验块（Surface Nets 网格 + 可挖球）
 * =================================================================
 * 原文件丢失。本版按打包产物中残留的组件结构重建：
 *   group.position = [x0, baseY, z0]，group.scale = voxel → wasm 的网格顶点
 *   直接是"体素坐标"，不需要在 JS 侧再做一次缩放。
 *
 * 与 LunaTerrain 的契约：地形在 DIG_SITE_BOUNDS 内 discard 片段（见
 * LunaTerrain.patchLunar），所以这里的网格必须严格盖住那块矩形。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { heightAt } from './terrainMath'
import { moonRockMaps } from './rocket/rocketTextures'
import { DIG_ORIGIN_X, DIG_ORIGIN_Z, DIG_SITE, DIG_SITE_BOUNDS, DIG_VOXEL, digBaseY, exposeDigDebug, loadDigChunk, type DigChunk, type DigMeshData } from './digSite'
import { registerDigChunk, setDigHeightsLocal, unregisterDigChunk } from './digTerrain'

export default function DestructibleChunk() {
  const [meshData, setMeshData] = useState<DigMeshData | null>(null)
  const [baseY, setBaseY] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const geometry = useMemo(() => new THREE.BufferGeometry(), [])
  const maps = useMemo(() => moonRockMaps(6), [])
  const normalScale = useMemo(() => new THREE.Vector2(0.35, 0.35), [])
  const chunkRef = useRef<DigChunk | null>(null)
  const carveCount = useRef(0)

  useEffect(() => {
    let disposed = false
    unregisterDigChunk()

    const center = heightAt(DIG_SITE.centerX, DIG_SITE.centerZ)
    const by = digBaseY(center)
    setBaseY(by)

    const res = DIG_SITE.resolution
    const heights = new Float32Array(res * res)
    for (let iz = 0; iz < res; iz++) {
      for (let ix = 0; ix < res; ix++) {
        const wx = DIG_SITE_BOUNDS.x0 + ix * DIG_VOXEL
        const wz = DIG_SITE_BOUNDS.z0 + iz * DIG_VOXEL
        // Rust 侧 clamp 到 [1, res-1]，这里先做同样的收敛，避免极端坡面把柱子顶穿
        heights[iz * res + ix] = Math.max(1, Math.min(res - 1, (heightAt(wx, wz) - by) / DIG_VOXEL))
      }
    }

    loadDigChunk(res, DIG_SITE.height, heights, DIG_VOXEL)
      .then((chunk) => {
        if (disposed) return
        chunkRef.current = chunk
        const md = chunk.readMesh()
        setMeshData(md)
        registerDigChunk(chunk, { baseY: by, heights: md.heights })

        const origin = new THREE.Vector3(DIG_ORIGIN_X, by, DIG_ORIGIN_Z)
        const carveAt = (point: THREE.Vector3Like, radius: number = DIG_SITE.digRadius, bias = 0.9): boolean => {
          const local = new THREE.Vector3(point.x, point.y, point.z).sub(origin).divideScalar(DIG_VOXEL)
          const r = Math.max(0.5, Math.min(radius, DIG_SITE.digRadius)) / DIG_VOXEL
          const { mesh, changed } = chunk.carveSphere(local.x, local.y - bias / DIG_VOXEL, local.z, r)
          if (changed <= 0) return false
          carveCount.current += 1
          setMeshData(mesh)
          setDigHeightsLocal(mesh.heights)
          return true
        }

        exposeDigDebug({
          ready: true,
          center: [DIG_SITE.centerX, by + DIG_SITE.surface * DIG_VOXEL, DIG_SITE.centerZ],
          baseY: by,
          vertexCount: md.vertexCount,
          triangleCount: md.triangleCount,
          get carveCount() {
            return carveCount.current
          },
          digAtWorld: (point, radius, bias) => carveAt(point, radius, bias),
          sdfAtWorld: (x, y, z) => {
            const local = new THREE.Vector3(x, y, z).sub(origin).divideScalar(DIG_VOXEL)
            return chunk.sdfAt(local.x, local.y, local.z)
          },
        })
      })
      .catch((e: unknown) => {
        if (!disposed) setError(e instanceof Error ? e.message : String(e))
      })

    return () => {
      disposed = true
      chunkRef.current = null
      unregisterDigChunk()
      exposeDigDebug(null)
    }
  }, [])

  useEffect(() => {
    if (!meshData) return
    geometry.setAttribute('position', new THREE.BufferAttribute(meshData.positions, 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(meshData.normals, 3))
    geometry.setAttribute('uv', new THREE.BufferAttribute(meshData.uvs, 2))
    geometry.setIndex(new THREE.BufferAttribute(meshData.indices, 1))
    geometry.computeBoundingSphere()
    geometry.computeBoundingBox()
  }, [geometry, meshData])

  if (!meshData || baseY === null) {
    // 加载失败时不要静默：地形那边已经 discard 了这块矩形，这里必须补上，
    // 否则月面会出现一个"黑洞"。失败时退化成一个混凝土色方块占位。
    if (!error) return null
    return (
      <mesh position={[DIG_SITE.centerX, heightAt(DIG_SITE.centerX, DIG_SITE.centerZ) - 1.2, DIG_SITE.centerZ]}>
        <boxGeometry args={[DIG_SITE.size, 2.4, DIG_SITE.size]} />
        <meshStandardMaterial color="#8c8378" roughness={1} />
      </mesh>
    )
  }

  return (
    <group position={[DIG_ORIGIN_X, baseY, DIG_ORIGIN_Z]} scale={[DIG_VOXEL, DIG_VOXEL, DIG_VOXEL]}>
      <mesh name="dig-chunk" geometry={geometry} castShadow receiveShadow frustumCulled>
        <meshStandardMaterial
          map={maps.map}
          normalMap={maps.normalMap}
          normalScale={normalScale}
          roughnessMap={maps.roughnessMap}
          color="#eef1f1"
          emissive="#10161a"
          emissiveIntensity={0.18}
          roughness={1}
          metalness={0}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  )
}
