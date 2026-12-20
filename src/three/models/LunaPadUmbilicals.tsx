/**
 * LunaPadUmbilicals —— 勤务塔脐带面板 / 脱落接头 / 成束线缆
 * =================================================================
 * 原文件丢失。LunarRocket 把它挂在勤务塔 group（塔柱局部原点）里，
 * 原注释：P1-5 脐带面板 / 脱落接头 / 成束线缆（挂点避开摆臂扫掠层）。
 *
 * 塔柱在局部 x=0、高 6.8；这里只在塔柱朝火箭的一侧（-X）铺三组
 * 脐带面板：低温推进剂、供电、数据，各自带一根垂下的线束和快脱接头。
 *
 * 阶段 BU：纯静态 16 mesh / 16 材质 → 按材质分桶合并 8 mesh：
 *   面板本体 ×3→1 · 快脱接头 ×3→1 · 线束 ×3→1 · 指示灯 ×3→1 · 主干线槽 1 ·
 *   三色色标条 3（各自不同自发光色，保留独立材质；仍挂在原 `umbilical-<label>` 组下）
 * 合并几何模块级缓存（确定性常量）。
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mergedBoxes, type BoxSpec } from './Greebles'

const STEEL_MID = '#5f6b75'
const STEEL_DARK = '#2f3942'
const ORANGE = '#d9622c'
const CYAN = '#35e0ff'

/** 三组脐带面板的位置与色标（塔柱局部坐标；PX 为面板朝火箭侧的偏移） */
const PX = -0.14
const PANELS = [
  { y: 1.35, z: 0.3, color: CYAN, label: 'cryo' },
  { y: 3.15, z: -0.26, color: '#ffb066', label: 'power' },
  { y: 4.95, z: 0.34, color: ORANGE, label: 'data' },
] as const

let geos: {
  bodies: THREE.BufferGeometry
  joints: THREE.BufferGeometry
  hoses: THREE.BufferGeometry
  lamps: THREE.BufferGeometry
  trunk: THREE.BufferGeometry
} | null = null

function getGeos() {
  if (geos) return geos
  // 面板本体 ×3
  const bodies = mergedBoxes(
    PANELS.map((p) => ({ p: [PX, p.y, p.z] as [number, number, number], s: [0.12, 0.42, 0.34] as [number, number, number] })),
  )
  // 快脱接头 ×3（面板局部 [-0.1,-0.16,0]）
  const joints = mergedBoxes(
    PANELS.map((p) => ({ p: [PX - 0.1, p.y - 0.16, p.z] as [number, number, number], s: [0.14, 0.18, 0.2] as [number, number, number] })),
  )
  // 主干线槽（原样 1 件）
  const trunkSpec: BoxSpec[] = [{ p: [-0.1, 3.2, 0.06], s: [0.08, 4.6, 0.1] }]
  const trunk = mergedBoxes(trunkSpec)
  // 线束 ×3：弧形软管（面板局部 [-0.02,-0.4,0] · 绕 Z 偏 -0.35）
  const hoseParts = PANELS.map((p) => {
    const g = new THREE.TorusGeometry(0.22, 0.035, 6, 12, Math.PI * 0.85)
    g.rotateZ(-0.35)
    g.translate(PX - 0.02, p.y - 0.4, p.z)
    return g
  })
  const hoses = mergeGeometries(hoseParts, false) ?? hoseParts[0]
  hoseParts.forEach((g) => g !== hoses && g.dispose())
  // 脱落指示灯 ×3（面板局部 [-0.075, 0.24, 0]）
  const lampParts = PANELS.map((p) => {
    const g = new THREE.SphereGeometry(0.02, 6, 6)
    g.translate(PX - 0.075, p.y + 0.24, p.z)
    return g
  })
  const lamps = mergeGeometries(lampParts, false) ?? lampParts[0]
  lampParts.forEach((g) => g !== lamps && g.dispose())
  geos = { bodies, joints, hoses, lamps, trunk }
  return geos
}

export default function LunaPadUmbilicals() {
  const g = getGeos()
  return (
    <group name="luna-pad-umbilicals">
      {/* 三组脐带的色标条：三色不同自发光，各自独立材质；组名保持 umbilical-<label> */}
      {PANELS.map((p) => (
        <group key={p.label} position={[PX, p.y, p.z]} name={`umbilical-${p.label}`}>
          <mesh position={[-0.065, 0, 0]} raycast={() => null}>
            <boxGeometry args={[0.015, 0.36, 0.06]} />
            <meshStandardMaterial color={p.color} emissive={p.color} emissiveIntensity={0.35} roughness={0.4} />
          </mesh>
        </group>
      ))}

      {/* 面板本体 ×3 合并（钢铁中灰） */}
      <mesh geometry={g.bodies} castShadow raycast={() => null}>
        <meshStandardMaterial color={STEEL_MID} roughness={0.6} metalness={0.45} />
      </mesh>
      {/* 快脱接头 ×3 合并（深钢 · 0.5/0.6） */}
      <mesh geometry={g.joints} castShadow raycast={() => null}>
        <meshStandardMaterial color={STEEL_DARK} roughness={0.5} metalness={0.6} />
      </mesh>
      {/* 线束 ×3 合并（深钢 · 0.7/0.3） */}
      <mesh geometry={g.hoses} raycast={() => null}>
        <meshStandardMaterial color={STEEL_DARK} roughness={0.7} metalness={0.3} />
      </mesh>
      {/* 脱落指示灯 ×3 合并 */}
      <mesh geometry={g.lamps} raycast={() => null}>
        <meshStandardMaterial color="#ff6a1a" emissive="#ff6a1a" emissiveIntensity={1.2} />
      </mesh>
      {/* 塔柱上的主干线槽：把三组脐带串成一条竖向管廊 */}
      <mesh geometry={g.trunk} raycast={() => null}>
        <meshStandardMaterial color={STEEL_DARK} roughness={0.55} metalness={0.5} />
      </mesh>
    </group>
  )
}