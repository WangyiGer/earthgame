import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { COCKPIT_MOUNT, cockpitFrame } from './cockpit'

/**
 * 座舱内景（程序化几何，不进 Blender）
 * ================================================================
 * 为什么在 three 里现搭、而不是在模型里挖个洞：
 *   箭体是旋转体薄壳，挖舷窗要么改 UV/拓扑，要么加一块"假玻璃"，
 *   两条路都会牵动已经验收过的外观。这里改成"在壳内再套一层舱体"——
 *   舱壁自己带一个扇形开口当舷窗，外层的蒙皮在进舱后整片隐藏
 *   （见 LunarRocket 的 skin 处理），于是从舱内往外看就是干净的星空。
 *
 * 局部坐标系约定：**-Z 是舷窗方向**（相机落座后 local 四元数为单位阵）。
 * 座椅坐标系由 `cockpitFrame()` 给出，与 CockpitView 用同一个函数，
 * 保证舱体与人头永远对齐 —— 各算各的一定会错开半个身位。
 *
 * 亮度经验：舱内只有一盏近距离点光，**金属度必须压到 0.1 附近**。
 * 高金属度 + 无环境贴图 = 漫反射被吃掉，舱壁会变成一块纯黑的空洞，
 * 只剩仪表台的发光条在飘。
 */

/** 舱内半径 / 舱高（眼睛在几何中心） */
const R = 0.78
const H = 1.6
/** 舷窗开口角（弧度，约 68°） */
const GAP = Math.PI * 0.38
/** 开口两侧立柱的平面坐标（圆柱参数化：x=r·sinθ, z=r·cosθ） */
const POST_X = R * Math.sin(GAP / 2)
const POST_Z = -R * Math.cos(GAP / 2)

const WALL = '#3b454f'
const MID = '#2c343c'
const DARK = '#1a2026'
const ACCENT = '#5fd0f0'

/** 舷窗边缘冷凝霜/薄膜脏迹贴图：中心透明，四边结霜并带蕨状霜晶、水珠与淡擦痕 */
function makeCockpitFrostTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 256, 256)
  // 四边霜层（向内衰减）
  const edge = (x0: number, y0: number, x1: number, y1: number, rw: number, rh: number, a: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1)
    g.addColorStop(0, `rgba(222,242,252,${a})`)
    g.addColorStop(1, 'rgba(222,242,252,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, rw, rh)
  }
  edge(0, 0, 0, 78, 256, 78, 0.62)
  edge(0, 256, 0, 184, 256, 72, 0.42)
  edge(0, 0, 58, 0, 58, 256, 0.46)
  edge(256, 0, 200, 0, 56, 256, 0.5)
  let s = 0x51ed270b
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
  // 蕨状霜晶：从边缘向内生长的分叉细线
  ctx.lineCap = 'round'
  for (let i = 0; i < 42; i++) {
    const fromTop = rnd() < 0.45
    const fromLeft = !fromTop && rnd() < 0.5
    let x = fromTop ? rnd() * 256 : fromLeft ? rnd() * 26 : 230 + rnd() * 20
    let y = fromTop ? rnd() * 26 : 30 + rnd() * 200
    const dir = fromTop ? Math.PI / 2 : fromLeft ? 0 : Math.PI
    const len = 18 + rnd() * 54
    ctx.strokeStyle = `rgba(238,250,255,${0.22 + rnd() * 0.28})`
    ctx.lineWidth = 0.8 + rnd() * 0.9
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let k = 0; k < 4; k++) {
      const step = len / 4
      const ang = dir + (rnd() - 0.5) * 0.7
      x += Math.cos(ang) * step
      y += Math.sin(ang) * step
      ctx.lineTo(x, y)
      if (k < 3) {
        const bl = 5 + rnd() * 12
        const ba = ang + (rnd() < 0.5 ? 0.9 : -0.9)
        ctx.moveTo(x, y)
        ctx.lineTo(x + Math.cos(ba) * bl, y + Math.sin(ba) * bl)
        ctx.moveTo(x, y)
      }
    }
    ctx.stroke()
  }
  // 冷凝水珠与小冰晶点
  for (let i = 0; i < 70; i++) {
    const edgeBias = rnd()
    const x = edgeBias < 0.4 ? rnd() * 56 : edgeBias < 0.8 ? 200 + rnd() * 56 : rnd() * 256
    const y = rnd() < 0.35 ? rnd() * 60 : rnd() * 256
    const r = 0.7 + rnd() * 2.2
    ctx.fillStyle = `rgba(232,247,255,${0.18 + rnd() * 0.3})`
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
  }
  // 薄膜油污：几条淡淡的擦痕弧与低对比晕斑
  for (let i = 0; i < 5; i++) {
    const x = 50 + rnd() * 150
    const y = 60 + rnd() * 140
    const rr = 26 + rnd() * 36
    ctx.strokeStyle = 'rgba(196,216,228,0.08)'
    ctx.lineWidth = 2.4
    ctx.beginPath(); ctx.arc(x, y, rr, 0.3 + rnd(), 1.1 + rnd()); ctx.stroke()
  }
  // 四周羽化：把贴片外沿擦成透明，避免出现矩形贴片硬边
  ctx.globalCompositeOperation = 'destination-out'
  const feather = (x0: number, y0: number, x1: number, y1: number, rw: number, rh: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1)
    g.addColorStop(0, 'rgba(0,0,0,1)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, rw, rh)
  }
  feather(0, 0, 16, 0, 16, 256)
  feather(256, 0, 240, 0, 16, 256)
  feather(0, 0, 0, 16, 256, 16)
  feather(0, 256, 0, 240, 256, 16)
  ctx.globalCompositeOperation = 'source-over'
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
  return tex
}

export default function CockpitCabin() {
  const group = useRef<THREE.Group>(null)
  const pos = useMemo(() => new THREE.Vector3(), [])
  const quat = useMemo(() => new THREE.Quaternion(), [])
  const frostTex = useMemo(makeCockpitFrostTexture, [])
  const frostMat = useMemo(
    () => new THREE.MeshBasicMaterial({
      map: frostTex,
      color: '#e6f5ff',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    }),
    [frostTex],
  )
  useEffect(() => () => {
    frostMat.dispose()
    frostTex.dispose()
  }, [frostMat, frostTex])

  // 贴着"自己所在的那一级"落位：parent 就是 LunarRocket 里的 s2 组。
  // 用 parent 而不是外部传入的 ref —— 子组件的 layout effect 早于父组件的 ref 挂载。
  useLayoutEffect(() => {
    const stage2 = group.current?.parent ?? null
    if (!stage2 || !group.current) return
    cockpitFrame(stage2, stage2.getObjectByName(COCKPIT_MOUNT) ?? null, pos, quat)
    group.current.position.copy(pos)
    group.current.quaternion.copy(quat)
  }, [pos, quat])

  /** 舱壁加强筋：给 0.78 的球面距离一个尺度参照，否则内壁读作"远处的黑幕" */
  const ribs = useMemo(() => {
    const out: { x: number; z: number; rotY: number }[] = []
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      // 弧度差包到 [-π, π]：落在舷窗开口里的位置不放筋
      const rel = Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))
      if (Math.abs(rel) < GAP / 2 + 0.14) continue
      out.push({ x: R * Math.sin(a), z: R * Math.cos(a), rotY: a })
    }
    return out
  }, [])

  return (
    <group ref={group}>
      {/* 舱壁：整圈缺一个扇形（开口即舷窗）。BackSide 才能看到内表面 */}
      <mesh raycast={() => null}>
        <cylinderGeometry args={[R, R, H, 24, 1, true, Math.PI + GAP / 2, Math.PI * 2 - GAP]} />
        <meshStandardMaterial color={WALL} metalness={0.12} roughness={0.86} side={THREE.BackSide} />
      </mesh>

      {/* 加强筋 */}
      {ribs.map((r, i) => (
        <mesh key={i} position={[r.x * 0.99, 0, r.z * 0.99]} rotation={[0, r.rotY, 0]} raycast={() => null}>
          <boxGeometry args={[0.075, H * 0.98, 0.035]} />
          <meshStandardMaterial color={MID} metalness={0.3} roughness={0.6} />
        </mesh>
      ))}

      {/* 地板 / 天花板 */}
      <mesh position={[0, -H / 2, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[R, 24]} />
        <meshStandardMaterial color={DARK} metalness={0.2} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, H / 2, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[R, 24]} />
        <meshStandardMaterial color={DARK} metalness={0.2} roughness={0.92} side={THREE.DoubleSide} />
      </mesh>
      {/* 顶灯（面板） */}
      <mesh position={[0, H / 2 - 0.02, 0.16]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[0.15, 16]} />
        <meshStandardMaterial color="#0d171d" emissive="#bfe6ff" emissiveIntensity={1.6} toneMapped={false} />
      </mesh>

      {/* 后隔框（回头看得到）：只给一块平板会读作"贴图丢了"，加门洞与壁柜 */}
      <mesh position={[0, 0, 0.6]} raycast={() => null}>
        <boxGeometry args={[1.3, H, 0.06]} />
        <meshStandardMaterial color={MID} metalness={0.25} roughness={0.7} />
      </mesh>
      <mesh position={[0, -0.06, 0.56]} raycast={() => null}>
        <boxGeometry args={[0.52, 1.02, 0.03]} />
        <meshStandardMaterial color={DARK} metalness={0.3} roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.48, 0.55]} raycast={() => null}>
        <boxGeometry args={[0.56, 0.05, 0.05]} />
        <meshStandardMaterial color={MID} metalness={0.6} roughness={0.35} />
      </mesh>
      {[-0.46, 0.46].map((x) => (
        <mesh key={x} position={[x, 0.22, 0.555]} raycast={() => null}>
          <boxGeometry args={[0.2, 0.44, 0.04]} />
          <meshStandardMaterial color="#333c45" metalness={0.4} roughness={0.62} />
        </mesh>
      ))}
      {/* 舱内状态灯 */}
      <mesh position={[0.44, 0.5, 0.545]} raycast={() => null}>
        <boxGeometry args={[0.07, 0.02, 0.02]} />
        <meshStandardMaterial color="#0a1a20" emissive="#7cffb2" emissiveIntensity={2.2} toneMapped={false} />
      </mesh>

      {/* 舷窗框：两侧立柱 */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * POST_X, 0, POST_Z]} rotation={[0, Math.PI - s * (GAP / 2), 0]} raycast={() => null}>
          <boxGeometry args={[0.07, H * 0.96, 0.08]} />
          <meshStandardMaterial color={MID} metalness={0.55} roughness={0.42} />
        </mesh>
      ))}

      {/* 窗楣：压住开口上半段，把"整面墙的洞"收成一个窗 */}
      <mesh position={[0, 0.47, POST_Z + 0.04]} rotation={[0.2, 0, 0]} raycast={() => null}>
        <boxGeometry args={[POST_X * 2.35, 0.34, 0.16]} />
        <meshStandardMaterial color={MID} metalness={0.4} roughness={0.55} />
      </mesh>
      {/* 舷窗边缘冷凝霜与薄膜脏迹：贴左右立柱内侧与窗楣下沿，中心视线保持通透 */}
      {[-1, 1].map((s) => (
        <mesh
          key={`frost-${s}`}
          position={[s * 0.386, 0.15, -0.604]}
          rotation={[0, s * 0.52, 0]}
          material={frostMat}
          raycast={() => null}
          renderOrder={2}
        >
          <planeGeometry args={[0.1, 0.56]} />
        </mesh>
      ))}
      <mesh position={[0, 0.286, -0.585]} rotation={[-0.14, 0, 0]} material={frostMat} raycast={() => null} renderOrder={2}>
        <planeGeometry args={[0.72, 0.12]} />
      </mesh>

      {/* 遮光檐 */}
      <mesh position={[0, 0.36, POST_Z + 0.2]} rotation={[0.5, 0, 0]} raycast={() => null}>
        <boxGeometry args={[POST_X * 2.2, 0.02, 0.3]} />
        <meshStandardMaterial color={DARK} metalness={0.3} roughness={0.85} />
      </mesh>

      {/* 仪表台：从窗下沿向内伸出，占掉窗子下半段（真实座舱就是被它挡住的）。
          读数条做成**子组**：直接按世界坐标摆会陷进倾斜的台面里（第一版就是这样，
          俯视时四条发光带全都看不见）。 */}
      <group position={[0, -0.44, -0.44]} rotation={[-0.3, 0, 0]}>
        <mesh raycast={() => null}>
          <boxGeometry args={[1.06, 0.13, 0.34]} />
          <meshStandardMaterial color={MID} metalness={0.28} roughness={0.6} />
        </mesh>
        {[
          { x: -0.34, c: ACCENT, w: 0.16 },
          { x: -0.12, c: '#7cffb2', w: 0.12 },
          { x: 0.1, c: ACCENT, w: 0.14 },
          { x: 0.33, c: '#ffb066', w: 0.11 },
        ].map((d) => (
          <mesh key={d.x} position={[d.x, 0.071, 0.01]} raycast={() => null}>
            <boxGeometry args={[d.w, 0.008, 0.1]} />
            <meshStandardMaterial color="#0a1a20" emissive={d.c} emissiveIntensity={1.8} toneMapped={false} />
          </mesh>
        ))}
        {/* 台面前沿扶手 */}
        <mesh position={[0, 0.055, 0.15]} raycast={() => null}>
          <boxGeometry args={[1.08, 0.05, 0.05]} />
          <meshStandardMaterial color={DARK} metalness={0.5} roughness={0.45} />
        </mesh>
      </group>

      {/* 座椅：靠背 + 头枕 + 两侧约束杆（坐姿暗示，不挡视线） */}
      <mesh position={[0, -0.26, 0.44]} rotation={[0.16, 0, 0]} raycast={() => null}>
        <boxGeometry args={[0.54, 0.66, 0.1]} />
        <meshStandardMaterial color={MID} metalness={0.2} roughness={0.82} />
      </mesh>
      <mesh position={[0, 0.14, 0.52]} raycast={() => null}>
        <boxGeometry args={[0.34, 0.16, 0.1]} />
        <meshStandardMaterial color={DARK} metalness={0.25} roughness={0.78} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.34, -0.3, 0.2]} rotation={[0.5, 0, s * 0.2]} raycast={() => null}>
          <boxGeometry args={[0.05, 0.52, 0.05]} />
          <meshStandardMaterial color={DARK} metalness={0.55} roughness={0.4} />
        </mesh>
      ))}

      {/* 舱内照明：一盏冷白主光 + 仪表台的暖白补光。
          补光**不能**贴着台面：点光衰减是 1/d^decay，离台面 0.2 单位、强度 0.7
          就是十几倍过曝，俯视时画面中央直接烧成一团白斑（第一版踩过）。 */}
      <pointLight position={[0, 0.34, 0.12]} color="#cfe6ff" intensity={2.0} distance={3.2} decay={1.6} />
      <pointLight position={[0, -0.05, -0.12]} color="#ffca9a" intensity={0.18} distance={1.0} decay={2} />
    </group>
  )
}
