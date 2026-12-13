/**
 * NavigatorStationModel —— 领航员空间站 · 程序化精模（v3）
 * =================================================================
 * 原文件丢失。对接链（rocket/ApproachTarget.tsx）对它有硬约定：
 *   · 主环中心线半径 **3.12**（模型空间），环面为 XY 平面
 *   · 脊柱沿 **Z** 轴，对接面在 +Z（模型空间 z ≈ 1.29）
 *   · compact 走"普通盒"简化层，避免倒角盒的三角峰值
 * NavigatorArk.tsx 的完工态也用它（近景高模 / 远景程序化同款）。
 *
 * 组成：48 段主环 + 24 段内环 + 8 根辐条 + 中央舱 + 长脊柱 +
 * 4 片太阳翼 + 4 台姿控发动机 + 对接瓣 + 一圈舷窗灯。
 */
import { useMemo } from 'react'
import * as THREE from 'three'

const ARMOR = '#c6ccd3'
const DARK = '#39424c'
const ORANGE = '#d9622c'
const GLASS = '#bfe9ff'

const R_MAIN = 3.12
const R_INNER = 2.12

export default function NavigatorStationModel({ compact = false }: { compact?: boolean }) {
  const segMain = compact ? 24 : 48
  const segInner = compact ? 12 : 24

  const mainSegs = useMemo(() => {
    const items: { pos: [number, number, number]; rot: number }[] = []
    for (let i = 0; i < segMain; i++) {
      const a = (i / segMain) * Math.PI * 2
      items.push({ pos: [Math.cos(a) * R_MAIN, Math.sin(a) * R_MAIN, 0], rot: a })
    }
    return items
  }, [segMain])

  const innerSegs = useMemo(() => {
    const items: { pos: [number, number, number]; rot: number }[] = []
    for (let i = 0; i < segInner; i++) {
      const a = (i / segInner) * Math.PI * 2 + Math.PI / segInner
      items.push({ pos: [Math.cos(a) * R_INNER, Math.sin(a) * R_INNER, 0], rot: a })
    }
    return items
  }, [segInner])

  const spokes = useMemo(() => {
    const n = compact ? 4 : 8
    return Array.from({ length: n }, (_, i) => (i / n) * Math.PI * 2)
  }, [compact])

  const segLen = (2 * Math.PI * R_MAIN) / segMain * 1.04
  const innerLen = (2 * Math.PI * R_INNER) / segInner * 1.04

  return (
    <group name="navigator-station-v3">
      {/* 主环：48 段装甲盒，外缘橙色分缝 */}
      {mainSegs.map((s, i) => (
        <group key={`m${i}`} position={s.pos} rotation={[0, 0, s.rot]}>
          <mesh castShadow raycast={() => null}>
            <boxGeometry args={[segLen, 0.42, compact ? 0.34 : 0.5]} />
            <meshStandardMaterial color={ARMOR} roughness={0.72} metalness={0.3} />
          </mesh>
          {/* 外缘橙色饰条：只在外半圈，读作"分缝" */}
          {!compact && i % 2 === 0 ? (
            <mesh position={[0, 0.235, 0]} raycast={() => null}>
              <boxGeometry args={[segLen * 0.92, 0.06, 0.52]} />
              <meshStandardMaterial color={ORANGE} roughness={0.55} metalness={0.35} />
            </mesh>
          ) : null}
        </group>
      ))}

      {/* 内环 */}
      {innerSegs.map((s, i) => (
        <mesh key={`i${i}`} position={s.pos} rotation={[0, 0, s.rot]} raycast={() => null}>
          <boxGeometry args={[innerLen, 0.22, 0.28]} />
          <meshStandardMaterial color={DARK} roughness={0.62} metalness={0.45} />
        </mesh>
      ))}

      {/* 辐条：从内环到中央舱 */}
      {spokes.map((a, i) => (
        <mesh
          key={`s${i}`}
          position={[Math.cos(a) * R_INNER / 2, Math.sin(a) * R_INNER / 2, 0]}
          rotation={[0, 0, a]}
          raycast={() => null}
          castShadow
        >
          <boxGeometry args={[R_INNER, 0.14, 0.2]} />
          <meshStandardMaterial color={ARMOR} roughness={0.7} metalness={0.35} />
        </mesh>
      ))}

      {/* 中央舱：沿 Z 的短筒 */}
      <mesh rotation={[Math.PI / 2, 0, 0]} raycast={() => null} castShadow>
        <cylinderGeometry args={[0.86, 0.86, 2.3, 20]} />
        <meshStandardMaterial color={ARMOR} roughness={0.7} metalness={0.32} />
      </mesh>
      {/* 舷窗带：中央舱外圈 12 个青蓝灯 */}
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2
        return (
          <mesh key={`w${i}`} position={[Math.cos(a) * 0.88, Math.sin(a) * 0.88, 0.5]} rotation={[0, Math.atan2(Math.cos(a), Math.sin(a)), 0]} raycast={() => null}>
            <planeGeometry args={[0.2, 0.11]} />
            <meshStandardMaterial
              color={GLASS}
              emissive={GLASS}
              emissiveIntensity={0.4}
              roughness={0.2}
              metalness={0.1}
            />
          </mesh>
        )
      })}

      {/* 长脊柱：+Z 朝对接面、-Z 朝推进段 */}
      <mesh position={[0, 0, 0.05]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null} castShadow>
        <cylinderGeometry args={[0.27, 0.34, 5.0, 14]} />
        <meshStandardMaterial color={DARK} roughness={0.55} metalness={0.6} />
      </mesh>
      {/* 脊柱环肋 */}
      {[-2.0, -1.1, 1.1, 2.0].map((z) => (
        <mesh key={z} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
          <torusGeometry args={[0.36, 0.05, 6, 24]} />
          <meshStandardMaterial color={ORANGE} roughness={0.5} metalness={0.4} />
        </mesh>
      ))}

      {/* 对接面：环 + 4 瓣（模型空间 z ≈ 1.29） */}
      <group position={[0, 0, 1.29]}>
        <mesh raycast={() => null}>
          <torusGeometry args={[0.55, 0.06, 8, 28]} />
          <meshStandardMaterial
            color={GLASS}
            emissive={GLASS}
            emissiveIntensity={0.35}
            roughness={0.3}
            metalness={0.2}
          />
        </mesh>
        {Array.from({ length: 4 }, (_, i) => {
          const a = (i / 4) * Math.PI * 2
          return (
            <mesh key={a} position={[Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0]} rotation={[0, 0, a]} raycast={() => null}>
              <boxGeometry args={[0.26, 0.12, 0.08]} />
              <meshStandardMaterial color={ARMOR} roughness={0.65} metalness={0.3} />
            </mesh>
          )
        })}
      </group>

      {/* 太阳翼：4 片，沿 ±X/±Y 展开 */}
      {[0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((a, i) => (
        <group key={`p${i}`} position={[Math.cos(a) * 1.9, Math.sin(a) * 1.9, -0.55]} rotation={[0, 0, a]}>
          <mesh position={[0.9, 0, 0]} raycast={() => null}>
            <boxGeometry args={[1.8, 0.02, 0.7]} />
            <meshStandardMaterial
              color="#22303c"
              emissive="#0d1a26"
              roughness={0.35}
              metalness={0.65}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[0.02, 0, 0]} raycast={() => null}>
            <boxGeometry args={[0.16, 0.08, 0.16]} />
            <meshStandardMaterial color={DARK} roughness={0.5} metalness={0.6} />
          </mesh>
        </group>
      ))}

      {/* 姿控发动机：-Z 端 4 个喷口 */}
      {Array.from({ length: 4 }, (_, i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        return (
          <mesh
            key={`e${i}`}
            position={[Math.cos(a) * 0.62, Math.sin(a) * 0.62, -2.55]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={() => null}
          >
            <coneGeometry args={[0.22, 0.4, 10, 1, true]} />
            <meshStandardMaterial color={DARK} roughness={0.4} metalness={0.8} side={THREE.DoubleSide} />
          </mesh>
        )
      })}
    </group>
  )
}
