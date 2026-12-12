/**
 * StationWallKit —— 回廊外筒壁的 greeble 密铺（§249）
 * =================================================================
 * 原文件丢失。原实现是"舱壁 greeble 密铺"：在外筒壁（r = STATION_ANNULUS.rOut）
 * 上按 12 个方位角铺面板、竖肋、屏幕与检修口，靠 InstancedMesh
 * 把 draw call 压到常数级。
 *
 * 本版恢复三件事（色板沿用 StationAstroneerKit 的 ASTRO）：
 *   ① 60 块面板（12 方位 × 5 层），一件 InstancedMesh；
 *   ② 12 根竖肋，一件 InstancedMesh；
 *   ③ 6 块冷青屏幕（小面积自发光，只做点缀）。
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { STATION_ANNULUS, STATION_RING } from '../../game/stationLayout'
import { ASTRO, FLOOR_TOP } from './StationAstroneerKit'

const SECTORS = 12
const LAYERS = 5
const PANEL_W = 0.62
const PANEL_H = 0.24
const WALL_H = 1.62

export default function StationWallKit() {
  const panels = useRef<THREE.InstancedMesh>(null)
  const ribs = useRef<THREE.InstancedMesh>(null)
  const screens = useRef<THREE.InstancedMesh>(null)

  const th = (Math.PI * 2) / SECTORS
  const radius = STATION_ANNULUS.rOut - 0.045

  const { panelGeo, ribGeo, screenGeo, panelMat, ribMat, screenMat } = useMemo(() => {
    const panelGeo = new THREE.BoxGeometry(PANEL_W, PANEL_H, 0.06)
    const ribGeo = new THREE.BoxGeometry(0.03, WALL_H, 0.1)
    const screenGeo = new THREE.PlaneGeometry(0.42, 0.2)
    const panelMat = new THREE.MeshStandardMaterial({
      color: ASTRO.warmWhite,
      roughness: 0.88,
      metalness: 0.22,
    })
    const ribMat = new THREE.MeshStandardMaterial({
      color: ASTRO.softGrey,
      roughness: 0.6,
      metalness: 0.45,
    })
    const screenMat = new THREE.MeshStandardMaterial({
      color: ASTRO.navy,
      emissive: ASTRO.teal,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.2,
    })
    return { panelGeo, ribGeo, screenGeo, panelMat, ribMat, screenMat }
  }, [])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const pos = new THREE.Vector3()
    const scale = new THREE.Vector3(1, 1, 1)
    const euler = new THREE.Euler()

    // ① 面板：每层一个高度，沿圆周排布，法线朝圆心
    if (panels.current) {
      let i = 0
      for (let s = 0; s < SECTORS; s++) {
        const a = s * th + th * 0.5
        for (let l = 0; l < LAYERS; l++) {
          const y = FLOOR_TOP + 0.16 + l * (PANEL_H + 0.045)
          pos.set(Math.cos(a) * radius, y, Math.sin(a) * radius)
          euler.set(0, -a + Math.PI, 0)
          q.setFromEuler(euler)
          m.compose(pos, q, scale)
          panels.current.setMatrixAt(i++, m)
        }
      }
      panels.current.instanceMatrix.needsUpdate = true
      panels.current.computeBoundingSphere()
    }

    // ② 竖肋：方位角边界处一根薄板
    if (ribs.current) {
      let i = 0
      for (let s = 0; s < SECTORS; s++) {
        const a = s * th
        pos.set(Math.cos(a) * (radius - 0.03), FLOOR_TOP + WALL_H * 0.5, Math.sin(a) * (radius - 0.03))
        euler.set(0, -a, 0)
        q.setFromEuler(euler)
        m.compose(pos, q, scale)
        ribs.current.setMatrixAt(i++, m)
      }
      ribs.current.instanceMatrix.needsUpdate = true
      ribs.current.computeBoundingSphere()
    }

    // ③ 屏幕：隔一个扇区一块
    if (screens.current) {
      let i = 0
      for (let s = 0; s < SECTORS; s += 2) {
        const a = s * th + th * 0.5
        pos.set(Math.cos(a) * (radius - 0.075), FLOOR_TOP + 0.52, Math.sin(a) * (radius - 0.075))
        euler.set(0, -a + Math.PI, 0)
        q.setFromEuler(euler)
        m.compose(pos, q, scale)
        screens.current.setMatrixAt(i++, m)
      }
      screens.current.instanceMatrix.needsUpdate = true
      screens.current.computeBoundingSphere()
    }
  }, [radius, th])

  return (
    <group name="station-wall-kit" position={[STATION_RING.cx, 0, STATION_RING.cz]}>
      <instancedMesh
        ref={panels}
        args={[panelGeo, panelMat, SECTORS * LAYERS]}
        raycast={() => null}
        receiveShadow
      />
      <instancedMesh ref={ribs} args={[ribGeo, ribMat, SECTORS]} raycast={() => null} castShadow />
      <instancedMesh ref={screens} args={[screenGeo, screenMat, SECTORS / 2]} raycast={() => null} />
      {/* 顶部收边条：一圈薄环，压住面板列与天花板的接缝 */}
      <mesh
        position={[0, FLOOR_TOP + WALL_H - 0.04, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={() => null}
      >
        <ringGeometry args={[STATION_ANNULUS.rOut - 0.12, STATION_ANNULUS.rOut, 72]} />
        <meshStandardMaterial color={ASTRO.orange} roughness={0.55} metalness={0.35} />
      </mesh>
    </group>
  )
}
