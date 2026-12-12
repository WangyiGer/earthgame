import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'

/**
 * §202e 港区街道氛围层（地球 1:1 港区岛二期）
 * ================================================================
 * 布局口径（earthPortLayout.ts）：岛局部坐标 y=0 平地、玩家出生 [0,0,0] 面朝 -Z、
 * 气闸 OBB z∈[-8,-16]、UEG 基地核心区在 -Z 纵深（checkpoint-west/east ±8,-38，
 * 指挥中心 -46,-44、机场机库 46,-46）。
 * 本组件纯视觉：零碰撞注册、raycast 关闭；灯柱避开主路中心线 ±1.2m 与全部建筑足迹。
 *
 * 三块：① 主路/基地区灯柱 + 中央引导标线；② 三块中英指示牌；
 * ③ 指挥中心门头（雨棚+发光字牌+壁灯）与机场停机坪着陆环（含风向袋）。
 */

/** 指示牌贴图：navy 底 + 暖橙描边 + 中英双行（§223 屏幕语言的地表版） */
function makeStreetSign(cn: string, en: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#132437'
  ctx.fillRect(0, 0, 512, 256)
  ctx.strokeStyle = '#ff9a4a'
  ctx.lineWidth = 10
  ctx.strokeRect(14, 14, 484, 228)
  ctx.fillStyle = '#ffd9a0'
  ctx.font = 'bold 84px Arial'
  ctx.textAlign = 'center'
  ctx.fillText(cn, 256, 120)
  ctx.fillStyle = '#8fa3b8'
  ctx.font = '44px Arial'
  ctx.fillText(en, 256, 200)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 停机坪 H 标线贴图（透明底 + 白色 H/环） */
function makeHelipadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 512, 512)
  ctx.strokeStyle = '#e8f2ff'
  ctx.lineWidth = 14
  ctx.beginPath()
  ctx.arc(256, 256, 190, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = 44
  ctx.beginPath()
  ctx.moveTo(186, 160)
  ctx.lineTo(186, 352)
  ctx.moveTo(326, 160)
  ctx.lineTo(326, 352)
  ctx.moveTo(186, 256)
  ctx.lineTo(326, 256)
  ctx.stroke()
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/* ---------------- ① 灯柱 + 引导标线 ---------------- */

const LAMP_POSITIONS: [number, number][] = [
  // 主路（出生点→气闸）：±2.5，z -2/-5.5
  [-2.5, -2], [2.5, -2], [-2.5, -5.5], [2.5, -5.5],
  // 基地纵深路（气闸→检查站豁口）：±3，z -18/-23/-28/-33
  [-3, -18], [3, -18], [-3, -23], [3, -23], [-3, -28], [3, -28], [-3, -33], [3, -33],
]

function StreetLamps() {
  const posts = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<THREE.InstancedMesh>(null)
  const arms = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const d = new THREE.Object3D()
    LAMP_POSITIONS.forEach(([x, z], i) => {
      // 灯臂朝路中心（x 符号决定方向）
      const inward = x > 0 ? -1 : 1
      d.position.set(x, 2.2, z)
      d.rotation.set(0, 0, 0)
      d.updateMatrix()
      posts.current?.setMatrixAt(i, d.matrix)
      // 灯臂：从柱顶伸向路心 0.8m
      d.position.set(x + inward * 0.4, 3.1, z)
      d.rotation.set(0, 0, inward * Math.PI / 2)
      d.updateMatrix()
      arms.current?.setMatrixAt(i, d.matrix)
      // 灯头（发光）
      d.position.set(x + inward * 0.8, 3.02, z)
      d.rotation.set(0, 0, 0)
      d.updateMatrix()
      heads.current?.setMatrixAt(i, d.matrix)
    })
    for (const m of [posts, arms, heads]) {
      if (m.current) m.current.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <group name="port-street-lamps">
      <instancedMesh ref={posts} args={[undefined, undefined, LAMP_POSITIONS.length]} raycast={() => null}>
        <cylinderGeometry args={[0.06, 0.09, 3.0, 8]} />
        <meshStandardMaterial color="#3a4652" metalness={0.7} roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={arms} args={[undefined, undefined, LAMP_POSITIONS.length]} raycast={() => null}>
        <cylinderGeometry args={[0.045, 0.045, 0.9, 6]} />
        <meshStandardMaterial color="#3a4652" metalness={0.7} roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, LAMP_POSITIONS.length]} raycast={() => null}>
        <sphereGeometry args={[0.11, 10, 8]} />
        <meshBasicMaterial color="#ffe9b8" toneMapped={false} />
      </instancedMesh>
    </group>
  )
}



/* ---------------- ② 引导标线（中央虚线段，绕开气闸 OBB） ---------------- */

function GuideLines() {
  // 气闸 OBB z∈[-8,-16]：标线分两段（出生点→气闸近侧、气闸远侧→检查站豁口）
  const segments: [number, number][] = [
    [-1.2, -7.4],
    [-16.6, -35.2],
  ]
  return (
    <group name="port-guide-lines">
      {segments.map(([z0, z1], i) => {
        const len = z1 - z0
        const mid = (z0 + z1) / 2
        return (
          <mesh key={i} position={[0, 0.03, mid]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
            <planeGeometry args={[0.35, Math.abs(len)]} />
            <meshBasicMaterial color="#2fc4b2" transparent opacity={0.4} toneMapped={false} />
          </mesh>
        )
      })}
    </group>
  )
}

/* ---------------- ③ 指示牌 ×3 ---------------- */

function StreetSign({ position, yaw, cn, en }: { position: [number, number, number]; yaw: number; cn: string; en: string }) {
  const tex = useMemo(() => makeStreetSign(cn, en), [cn, en])
  return (
    <group position={position} rotation={[0, yaw, 0]} name={'port-sign-' + en}>
      {/* 单杆 */}
      <mesh position={[0, 1.35, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.05, 0.07, 2.7, 8]} />
        <meshStandardMaterial color="#3a4652" metalness={0.7} roughness={0.45} />
      </mesh>
      {/* 双面板（背对背，两个方向可读） */}
      {[0, Math.PI].map((ry, i) => (
        <mesh key={i} position={[0, 2.5, 0.06 * (i === 0 ? 1 : -1)]} rotation={[0, ry, 0]} raycast={() => null}>
          <planeGeometry args={[1.3, 0.65]} />
          <meshBasicMaterial map={tex} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}

function StreetSigns() {
  return (
    <group name="port-street-signs">
      {/* 指挥中心：检查站豁口前（两 checkpoint 之间 x∈[-5.5,5.5]） */}
      <StreetSign position={[0, 0, -35.4]} yaw={0} cn="指挥中心" en="CENTRAL COMMAND" />
      {/* 医疗：西路（医院 -70,-16 方向） */}
      <StreetSign position={[-20, 0, -14]} yaw={0.5} cn="医疗站" en="MEDICAL" />
      {/* 机场：东路（机库 46,-46 方向） */}
      <StreetSign position={[34, 0, -28]} yaw={-0.5} cn="机场停机坪" en="AIRFIELD" />
    </group>
  )
}

/* ---------------- ④ 指挥中心门头 ---------------- */

function CommandEntrance() {
  const tex = useMemo(() => makeStreetSign('UEG 指挥中心', 'CENTRAL COMMAND · GABON'), [])
  // 指挥中心 (-46,-44) size [22,10,16] yaw 0.05 —— 正面朝 +Z（近侧 z≈-36）
  return (
    <group position={[-46, 0, -35.6]} rotation={[0, 0.05, 0]} name="port-command-entrance">
      {/* 门楣雨棚（斜面） */}
      <mesh position={[0, 3.6, 1.0]} rotation={[-0.28, 0, 0]} raycast={() => null}>
        <boxGeometry args={[7, 0.16, 2.2]} />
        <meshStandardMaterial color="#26303a" metalness={0.72} roughness={0.48} />
      </mesh>
      {/* 发光字牌（雨棚下） */}
      <mesh position={[0, 3.0, 1.5]} raycast={() => null}>
        <planeGeometry args={[4.6, 1.0]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      {/* 门前壁灯 ×2（自发光暖白，不接光源） */}
      {[-3.2, 3.2].map((x) => (
        <mesh key={x} position={[x, 2.7, 0.35]} raycast={() => null}>
          <sphereGeometry args={[0.13, 12, 9]} />
          <meshBasicMaterial color="#ffe9b8" toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

/* ---------------- ⑤ 机场停机坪着陆环 + 风向袋 ---------------- */

function Helipad() {
  const tex = useMemo(() => makeHelipadTexture(), [])
  const sock = useRef<THREE.Group>(null)
  useFrame((s) => {
    if (sock.current) sock.current.rotation.y = 0.5 + Math.sin(s.clock.elapsedTime * 0.7) * 0.18
  })
  // 机场机库 (46,-46) size [20,8,12] —— 停机坪放机库前坪 (46,-38)
  return (
    <group name="port-helipad">
      {/* H 标线贴地 */}
      <mesh position={[46, 0.04, -38]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[7, 7]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} />
      </mesh>
      {/* 风向袋（杆 + 锥袋，轻摆） */}
      <group position={[51, 0, -35]} ref={sock}>
        <mesh position={[0, 1.5, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.04, 0.06, 3, 6]} />
          <meshStandardMaterial color="#3a4652" metalness={0.7} roughness={0.45} />
        </mesh>
        <mesh position={[0.45, 2.9, 0]} rotation={[0, 0, Math.PI / 2]} raycast={() => null}>
          <coneGeometry args={[0.16, 0.7, 10, 1, true]} />
          <meshStandardMaterial color="#ff9a4a" roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  )
}

/* ---------------- 主组件 ---------------- */

export default function EarthPortStreets() {
  return (
    <group name="earth-port-streets">
      <StreetLamps />
      <GuideLines />
      <StreetSigns />
      <CommandEntrance />
      <Helipad />
    </group>
  )
}
