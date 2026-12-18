/**
 * UEG 港区建筑冬季压顶：雪檐 + 雪堆 + 檐口冰挂
 * 电影《流浪地球》冰封海岸港区：−54℃ 下所有建筑屋顶/檐口都应有积雪与冰凌，
 * 否则纯白盒体在冰原上像新建样板房。这里用共享材质 + Instances 做轻量装饰，
 * 不带碰撞、不参与 raycast。
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { Instance, Instances } from '@react-three/drei'
import { getSnowDetailMaps, makeSculptedSnowDriftGeo, makeSnowDomeCapGeo } from './snowGeometry'
import { useDisposeOnUnmount } from './useDisposeOnUnmount'

const snowMaps = getSnowDetailMaps()
const snowMat = new THREE.MeshStandardMaterial({
  color: '#eef5fa',
  normalMap: snowMaps?.normalMap ?? null,
  normalScale: new THREE.Vector2(0.55, 0.55),
  roughnessMap: snowMaps?.roughnessMap ?? null,
  roughness: snowMaps ? 1.0 : 0.94,
  metalness: 0.02,
  emissive: '#a8c8dc',
  emissiveIntensity: 0.16,
})
const eaveDriftGeo = makeSculptedSnowDriftGeo(14, 7, 9)
const icicleMat = new THREE.MeshStandardMaterial({
  color: '#cfe8f5',
  roughness: 0.2,
  metalness: 0.08,
  emissive: '#6aa8c4',
  emissiveIntensity: 0.22,
  transparent: true,
  opacity: 0.86,
})

function hash(seed: number, i: number): number {
  const x = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** 穹顶建筑顶部积雪：贴合半球/椭球壳的波浪裙边雪帽，下缘随风起伏收薄贴壳 */
export function SnowDome({
  rx,
  ry,
  baseY,
  cap = 0.27,
  seed = 1,
}: {
  /** 穹壳 X/Z 半径 */
  rx: number
  /** 穹壳竖向半径 */
  ry: number
  /** 穹壳球心高度 */
  baseY: number
  /** 雪帽从顶点向下覆盖的角度比例（0.5 = 半个球） */
  cap?: number
  seed?: number
}) {
  const capGeo = useMemo(
    () => makeSnowDomeCapGeo(rx + 0.03, ry + 0.03, cap, 44, 14, seed),
    [rx, ry, cap, seed],
  )
  useDisposeOnUnmount(capGeo)
  return (
    <group name="ueg-snow-dome">
      <mesh position={[0, baseY, 0]} geometry={capGeo} raycast={() => null}>
        <primitive object={snowMat} attach="material" />
      </mesh>
    </group>
  )
}

export function SnowEave({
  w,
  d,
  y,
  seed = 1,
  icicles = 14,
  lumps = 5,
  side = 1,
}: {
  /** 建筑宽度（X） */
  w: number
  /** 建筑进深（Z），冰挂默认挂在正面檐口 */
  d: number
  /** 主体顶面世界高度（本地坐标） */
  y: number
  seed?: number
  icicles?: number
  lumps?: number
  /** 正面所在 Z 方向：+1 为 +Z，-1 为 -Z（部分 GLB 模型前脸朝 -Z） */
  side?: 1 | -1
}) {
  const drip = useMemo(
    () =>
      Array.from({ length: icicles }, (_, i) => {
        const t = icicles <= 1 ? 0.5 : i / (icicles - 1)
        const len = 0.22 + hash(seed, i) * 0.72
        return {
          x: -w * 0.44 + t * w * 0.88 + (hash(seed + 7, i) - 0.5) * 0.3,
          y: y + 0.02 - len / 2,
          z: side * (d / 2 + 0.08 + hash(seed + 13, i) * 0.12),
          s: [0.75 + hash(seed + 3, i) * 0.55, len, 0.75 + hash(seed + 5, i) * 0.55] as [number, number, number],
        }
      }),
    [icicles, seed, w, d, y, side],
  )
  const drift = useMemo(
    () =>
      Array.from({ length: lumps }, (_, i) => {
        const t = lumps <= 1 ? 0.5 : i / (lumps - 1)
        return {
          x: -w * 0.42 + t * w * 0.84 + (hash(seed + 21, i) - 0.5) * 0.6,
          y: y + 0.1,
          z: side * (d / 2 - 0.34 + (hash(seed + 29, i) - 0.5) * 0.1),
          s: [0.75 + hash(seed + 31, i) * 0.9, 0.26 + hash(seed + 37, i) * 0.16, 0.42] as [number, number, number],
        }
      }),
    [lumps, seed, w, d, y, side],
  )
  return (
    <group name="ueg-snow-eave">
      {/* 四边雪檐：正面更厚（迎风面积雪） */}
      <mesh position={[0, y + 0.09, side * (d / 2 - 0.15)]} material={snowMat} raycast={() => null}>
        <boxGeometry args={[w - 0.08, 0.2, 0.46]} />
      </mesh>
      <mesh position={[0, y + 0.07, -side * (d / 2 - 0.14)]} material={snowMat} raycast={() => null}>
        <boxGeometry args={[w - 0.12, 0.14, 0.38]} />
      </mesh>
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * (w / 2 - 0.14), y + 0.08, 0]} material={snowMat} raycast={() => null}>
          <boxGeometry args={[0.4, 0.16, d - 0.18]} />
        </mesh>
      ))}
      {/* 檐口雪堆（雕塑风积造型，贴屋顶檐口 y） */}
      <Instances limit={drift.length} frustumCulled={false}>
        <primitive object={eaveDriftGeo} attach="geometry" />
        <primitive object={snowMat} attach="material" />
        {drift.map((p, i) => (
          <Instance key={i} position={[p.x, y + 0.06, p.z]} scale={[p.s[0], p.s[1] * 1.35, p.s[2]]} />
        ))}
      </Instances>
      {/* 冰挂 */}
      <Instances limit={drip.length} frustumCulled={false}>
        <coneGeometry args={[0.05, 1, 5]} />
        <primitive object={icicleMat} attach="material" />
        {drip.map((p, i) => (
          <Instance key={i} position={[p.x, p.y, p.z]} scale={p.s} />
        ))}
      </Instances>
    </group>
  )
}