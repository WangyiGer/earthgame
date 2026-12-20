/**
 * 月面基地「一环」环道（阶段 AZ · 2026-12-20 总平面规划）
 * ================================================================
 * `LUNA_HUB`: 场坪中心 (0,-6) / 环道半径 40 / 半宽 3（车道 38.5 与 41.5）。
 * 南侧扇面（SDF 可挖作业坑 x[-16,16] z[30,62]）由 `lunaRingPath` 改为
 * 经 x=±22 / z=67 的圆角绕行段 —— 环道、路面中线、车道、虚线、边缘线全部共用同一条闭环。
 *
 * 全部为贴地带状网格（buildRibbonGeometry，2m 断面采样 heightAt，横坡自动贴合）：
 *   1. 路面（半宽 3，双车道轮迹磨耗顶点色，polygonOffset 防 z-fight）
 *   2. 内外两条路缘亮线（琥珀色细带）
 *   3. 中央虚线（2.0m 线 / 2.4m 空，沿弧长等距布设并逐段对齐切线）
 * 纯视觉层：raycast 关闭、不注册碰撞、不记入碰撞圆（车道宽度已由 layout 测试保证净空）。
 */
import { useMemo } from 'react'
import { heightAt } from './terrainMath'
import { LUNA_HUB, lunaRingCenterline } from './lunaBaseLayout'
import { buildRibbonGeometry } from './lunaRibbon'
import { brightColor, mergedBoxes, type BoxSpec } from './models/Greebles'

const HALF = LUNA_HUB.ringHalf
/** 路面中心线（r=40，2m 断面加密，闭环） */
const CENTERLINE = lunaRingCenterline(2)

const DASH_SPACING = 4.4
const DASH_LEN = 2.0
const DASH_W = 0.22

export default function LunaRingRoad() {
  const road = useMemo(() => buildRibbonGeometry(CENTERLINE, heightAt, { halfWidth: HALF, yOffset: 0.075, closed: true, maxSeg: 2, wear: true }), [])
  const edgeIn = useMemo(
    () => buildRibbonGeometry(CENTERLINE, heightAt, { halfWidth: 0.09, offset: -(HALF - 0.3), yOffset: 0.105, closed: true, maxSeg: 2 }),
    [],
  )
  const edgeOut = useMemo(
    () => buildRibbonGeometry(CENTERLINE, heightAt, { halfWidth: 0.09, offset: HALF - 0.3, yOffset: 0.105, closed: true, maxSeg: 2 }),
    [],
  )
  const dash = useMemo(() => {
    const specs: BoxSpec[] = []
    let acc = 0
    let next = DASH_SPACING / 2
    const n = CENTERLINE.length
    for (let i = 0; i < n; i++) {
      const a = CENTERLINE[i]
      const b = CENTERLINE[(i + 1) % n]
      const dx = b[0] - a[0]
      const dz = b[1] - a[1]
      const segLen = Math.hypot(dx, dz)
      if (segLen < 0.05) continue
      while (next <= acc + segLen) {
        const t = (next - acc) / segLen
        const x = a[0] + dx * t
        const z = a[1] + dz * t
        specs.push({ p: [x, heightAt(x, z) + 0.11, z], s: [DASH_W, 0.02, DASH_LEN], r: [0, Math.atan2(dx, dz), 0] })
        next += DASH_SPACING
      }
      acc += segLen
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group name="luna-ring-road">
      {/* 路面：深色压实月壤/沥青，轮迹磨耗见顶点色 */}
      <mesh geometry={road} receiveShadow raycast={() => null}>
        <meshStandardMaterial
          color="#2b323a"
          metalness={0.32}
          roughness={0.93}
          vertexColors
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
      {/* 内外路缘亮线 */}
      <mesh geometry={edgeIn} raycast={() => null}>
        <meshBasicMaterial
          color={brightColor('#ffb44a', 1.15)}
          transparent
          opacity={0.5}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-4}
          polygonOffsetUnits={-4}
        />
      </mesh>
      <mesh geometry={edgeOut} raycast={() => null}>
        <meshBasicMaterial
          color={brightColor('#ffb44a', 1.15)}
          transparent
          opacity={0.5}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-4}
          polygonOffsetUnits={-4}
        />
      </mesh>
      {/* 中央虚线 */}
      <mesh geometry={dash} raycast={() => null}>
        <meshBasicMaterial color={brightColor('#ffe0b0', 1.25)} transparent opacity={0.55} polygonOffset polygonOffsetFactor={-5} polygonOffsetUnits={-5} />
      </mesh>
    </group>
  )
}