/**
 * NavigatorStationModel —— 领航员空间站 · 程序化精模（v4）
 * =================================================================
 * 对接链（rocket/ApproachTarget.tsx）的硬约定（不要改）：
 *   · 主环中心线半径 **3.12**（模型空间），环面为 XY 平面
 *   · 脊柱沿 **Z** 轴，对接面在 +Z 平面 z = **1.285**（× V3_MODEL_SCALE = DOCK_FACE_Z）
 *   · +Z 方向任何几何都不得越过 z ≈ 1.305（否则近距对接会穿进船头）
 *   · compact 走"实例化简化层"，避开高细分倒角盒的三角峰值
 * NavigatorArk.tsx / ModelShowroom.tsx 也用同一组件（按包围盒归一化）。
 *
 * 阶段 P（v4）重做要点：
 *   1) 对接端重排 —— 旧版脊柱筒一直伸到 z=+2.55（×168.4 = 429 单位），
 *      DOCK_FACE_Z（216）整段埋在脊柱筒里，交会近景只看到一堵灰墙。
 *      现改为：中央舱（z −0.79…+0.66）→ 锥形过渡（+0.66…+1.02）→ 对接颈筒
 *      （+1.02…+1.22）→ 对接法兰 / 舱门盘（前端面 z=1.285）。
 *   2) 主环不再是大平板 —— 模块盒 + 腹板 + 外缘轨 + 橙色识别条 + 3 排舷窗灯带 +
 *      逐段确定性杂件（InstancedMesh），远看是带层次的巨环而不是一圈灰砖。
 *   3) 材质带环境反射（envMap 由 ApproachTarget 统一注入；本组件保持纯几何）。
 *   4) 色彩层级：冷白装甲 / 深钢结构 / 橙识别条 / 青蓝舷窗暖白窗灯。
 */
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'

const ARMOR = '#b4bcc5'
const ARMOR_D = '#8c96a1'
const DARK = '#3a444f'
const STEEL = '#5d6875'
const ORANGE = '#d9622c'

/** 主环中心线半径（对接链硬约定） */
const R_MAIN = 3.12
/** 内环中心线半径 */
const R_INNER = 2.18
/** 对接面 z（模型空间）＝ DOCK_FACE_Z / V3_MODEL_SCALE */
const DOCK_Z = 1.285

type Vec3 = [number, number, number]

interface InstItem {
  p: Vec3
  r?: Vec3
  s: Vec3
  c?: string
}

/** 固定种子伪随机（确定性纪律：同种子 → 同布局 → e2e 截图可复现） */
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 实例化批次：items 逐实例写 matrix / color（幂等，StrictMode 双跑安全） */
function InstancedBlocks({ items, children }: { items: InstItem[]; children: ReactNode }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const d = new THREE.Object3D()
    const col = new THREE.Color()
    for (let i = 0; i < items.length; i++) {
      const it = items[i]
      d.position.set(it.p[0], it.p[1], it.p[2])
      d.rotation.set(it.r?.[0] ?? 0, it.r?.[1] ?? 0, it.r?.[2] ?? 0)
      d.scale.set(it.s[0], it.s[1], it.s[2])
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
      if (it.c) m.setColorAt(i, col.set(it.c))
    }
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.computeBoundingSphere()
  }, [items])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} raycast={() => null}>
      {children}
    </instancedMesh>
  )
}

/** 窗灯配色：冷白为主、少量暖白与暗窗（确定性索引，不随机） */
function windowColor(i: number): string {
  const lit = ['#e6f4ff', '#c4e2f2', '#a7cfe2', '#d8ecf8', '#f5f0e2', '#ffe2b8']
  const dim = ['#4b6b80', '#3f5a6c', '#5a7a8e']
  const k = (i * 7919 + 13) % 17
  if (k % 6 === 0) return dim[k % dim.length]
  if (k % 7 === 3) return lit[5]
  return lit[k % 4 === 0 ? 4 : k % 4] ?? lit[0]
}

/** 环面切向摆放：角度 a 处的径向位置 r */
function ringPos(a: number, r: number, z = 0): Vec3 {
  return [Math.cos(a) * r, Math.sin(a) * r, z]
}

export default function NavigatorStationModel({ compact = false }: { compact?: boolean }) {
  const segMain = compact ? 24 : 48
  const segInner = compact ? 12 : 24

  /** ── 主环：模块盒 / 腹板 / 外缘轨 / 橙条 ─────────────────────────── */
  const ring = useMemo(() => {
    const segLen = ((2 * Math.PI * R_MAIN) / segMain) * 1.03
    const modules: InstItem[] = []
    const bellies: InstItem[] = []
    const rails: InstItem[] = []
    const accents: InstItem[] = []
    for (let i = 0; i < segMain; i++) {
      const a = (i / segMain) * Math.PI * 2
      const rz: Vec3 = [0, 0, a]
      const c = i % 9 === 4 ? STEEL : i % 3 === 1 ? ARMOR_D : ARMOR
      modules.push({ p: ringPos(a, 3.1), r: rz, s: [segLen * 0.95, 0.34, 0.36], c })
      bellies.push({ p: ringPos(a, 2.915), r: rz, s: [segLen * 0.9, 0.06, 0.3], c: DARK })
      rails.push({ p: ringPos(a, 3.33), r: rz, s: [segLen * 1.0, 0.065, 0.26], c: STEEL })
      if (i % 2 === 0) {
        accents.push({ p: ringPos(a, 3.385), r: rz, s: [segLen * 0.62, 0.05, 0.4], c: ORANGE })
      }
    }
    return { modules, bellies, rails, accents }
  }, [segMain])

  /** ── 主环舷窗灯带（前/后）+ 外缘航标灯 ───────────────────────────── */
  const ringLights = useMemo(() => {
    const segLen = ((2 * Math.PI * R_MAIN) / segMain) * 1.03
    const items: InstItem[] = []
    for (let i = 0; i < segMain; i++) {
      const a = (i / segMain) * Math.PI * 2
      const rz: Vec3 = [0, 0, a]
      // 正面长窗带 + 小方窗
      items.push({ p: ringPos(a, 3.135, 0.181), r: rz, s: [segLen * 0.58, 0.05, 0.016], c: windowColor(i) })
      items.push({ p: ringPos(a, 3.04, 0.181), r: rz, s: [segLen * 0.2, 0.045, 0.016], c: windowColor(i + 31) })
      // 背面长窗带
      items.push({ p: ringPos(a, 3.135, -0.181), r: rz, s: [segLen * 0.58, 0.05, 0.016], c: windowColor(i + 57) })
      // 外缘航标（每 3 段一颗，橙/青交替）
      if (i % (compact ? 3 : 6) === 0) {
        items.push({
          p: ringPos(a, 3.352, 0.14),
          r: rz,
          s: [0.09, 0.04, 0.04],
          c: (i / (compact ? 3 : 6)) % 2 === 0 ? '#ffb066' : '#7fe9ff',
        })
      }
    }
    return items
  }, [segMain, compact])

  /** ── 主环杂件（逐段确定性散布的小设备盒）────────────────────────── */
  const ringGreebles = useMemo(() => {
    const segLen = ((2 * Math.PI * R_MAIN) / segMain) * 1.03
    const rnd = mulberry32(4703 + segMain)
    const cols = [STEEL, ARMOR_D, DARK, '#87919b', '#727d88']
    const items: InstItem[] = []
    for (let i = 0; i < segMain; i++) {
      const a = (i / segMain) * Math.PI * 2
      const rz: Vec3 = [0, 0, a]
      for (const zFace of [1, -1] as const) {
        const n = zFace > 0 ? 2 : 1
        for (let k = 0; k < n; k++) {
          const w = 0.08 + rnd() * 0.12
          const h = 0.05 + rnd() * 0.08
          const d = 0.03 + rnd() * 0.035
          const tang = (rnd() - 0.5) * (segLen - w) * 0.8
          const rad = 3.1 + (rnd() - 0.5) * 0.2
          const ca = Math.cos(a)
          const sa = Math.sin(a)
          items.push({
            p: [ca * rad - sa * tang, sa * rad + ca * tang, zFace * (0.18 + d / 2)],
            r: rz,
            s: [w, h, d],
            c: cols[Math.floor(rnd() * cols.length)],
          })
        }
      }
    }
    return items
  }, [segMain])

  /** ── 内环模块 + 橙标 ─────────────────────────────────────────────── */
  const inner = useMemo(() => {
    const len = ((2 * Math.PI * R_INNER) / segInner) * 1.03
    const mods: InstItem[] = []
    const marks: InstItem[] = []
    for (let i = 0; i < segInner; i++) {
      const a = ((i + 0.5) / segInner) * Math.PI * 2
      const rz: Vec3 = [0, 0, a]
      mods.push({ p: ringPos(a, R_INNER), r: rz, s: [len * 0.92, 0.2, 0.24], c: i % 2 === 0 ? ARMOR_D : STEEL })
      if (i % 2 === 0) marks.push({ p: ringPos(a, R_INNER + 0.115), r: rz, s: [len * 0.34, 0.045, 0.27], c: ORANGE })
    }
    return { mods, marks }
  }, [segInner])

  /** ── 辐条：中央舱 → 内环；内环 → 主环（交错半格）────────────────── */
  const spokes = useMemo(() => {
    const n = compact ? 6 : 12
    const toInner: InstItem[] = []
    const toMain: InstItem[] = []
    const lenIn = R_INNER - 0.74
    const lenOut = 2.93 - R_INNER
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      toInner.push({
        p: ringPos(a, 0.74 + lenIn / 2),
        r: [0, 0, a],
        s: [lenIn, 0.11, 0.15],
        c: i % 2 === 0 ? STEEL : '#6c7784',
      })
      const b = a + Math.PI / n
      toMain.push({
        p: ringPos(b, R_INNER + lenOut / 2),
        r: [0, 0, b],
        s: [lenOut, 0.08, 0.12],
        c: DARK,
      })
    }
    return { toInner, toMain }
  }, [compact])

  /** ── 中央舱舷窗带（12 个青蓝窗 + 2 颗暖灯）──────────────────────── */
  const hubWindows = useMemo(() => {
    const items: InstItem[] = []
    const n = 12
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.13
      items.push({
        p: [Math.cos(a) * 0.777, Math.sin(a) * 0.777, 0.5],
        r: [0, 0, a],
        s: [0.02, 0.15, 0.06],
        c: i === 2 || i === 8 ? '#ffd9a0' : i % 3 === 0 ? '#7fc7de' : '#c8ecfa',
      })
    }
    return items
  }, [])

  /** ── 对接尖塔上的 4 颗导引灯 + 4 瓣（几何按飞船尺度：单位 = 游戏单位 ÷ V3_MODEL_SCALE，
   *  即 1 模型单位 ≈ 168 游戏单位；导引灯 0.0016 ≈ 0.27 单位 ≈ 2.7 m）───────────── */
  const dockLights = useMemo(() => {
    const items: InstItem[] = []
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4
      items.push({ p: [Math.cos(a) * 0.0084, Math.sin(a) * 0.0084, DOCK_Z - 0.0012], r: [0, 0, a], s: [0.0016, 0.0016, 0.0009], c: '#7fe9ff' })
    }
    return items
  }, [])

  const petals = useMemo(() => {
    const items: InstItem[] = []
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2
      items.push({ p: [Math.cos(a) * 0.0062, Math.sin(a) * 0.0062, DOCK_Z - 0.002], r: [0, 0, a], s: [0.005, 0.0016, 0.0012], c: ARMOR })
    }
    return items
  }, [])

  /** ── 中央舱正面端面细节：同心环肋 + 8 条辐向肋 + 一圈端面灯（远距背板的主体）───── */
  const hubFaceRibs = useMemo(() => {
    const items: InstItem[] = []
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8
      items.push({ p: [Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.668], r: [0, 0, a], s: [0.46, 0.03, 0.035], c: i % 2 === 0 ? STEEL : DARK })
    }
    return items
  }, [])

  const hubFaceLights = useMemo(() => {
    const items: InstItem[] = []
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      items.push({
        p: [Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.671],
        r: [0, 0, a],
        s: [0.05, 0.022, 0.012],
        c: windowColor(i + 5),
      })
    }
    return items
  }, [])

  return (
    <group name="navigator-station-v3">
      {/* ═══ 主环 ═══ */}
      <InstancedBlocks items={ring.bellies}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" metalness={0.55} roughness={0.5} />
      </InstancedBlocks>
      <InstancedBlocks items={ring.modules}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" metalness={0.32} roughness={0.56} />
      </InstancedBlocks>
      <InstancedBlocks items={ring.rails}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" metalness={0.62} roughness={0.42} />
      </InstancedBlocks>
      <InstancedBlocks items={ring.accents}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" metalness={0.35} roughness={0.45} emissive="#d9622c" emissiveIntensity={0.12} />
      </InstancedBlocks>
      <InstancedBlocks items={ringGreebles}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" metalness={0.55} roughness={0.5} />
      </InstancedBlocks>
      <InstancedBlocks items={ringLights}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} fog={false} />
      </InstancedBlocks>

      {/* ═══ 内环 + 辐条 ═══ */}
      <InstancedBlocks items={spokes.toMain}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" metalness={0.55} roughness={0.5} />
      </InstancedBlocks>
      <InstancedBlocks items={spokes.toInner}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" metalness={0.55} roughness={0.46} />
      </InstancedBlocks>
      <InstancedBlocks items={inner.mods}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" metalness={0.42} roughness={0.52} />
      </InstancedBlocks>
      <InstancedBlocks items={inner.marks}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" metalness={0.35} roughness={0.45} emissive="#d9622c" emissiveIntensity={0.14} />
      </InstancedBlocks>

      {/* ═══ 中央舱：主鼓（r0.78 × 1.45，z −0.785…+0.665）═══ */}
      <mesh position={[0, 0, -0.06]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.78, 0.78, 1.45, compact ? 20 : 32]} />
        <meshStandardMaterial color={ARMOR} metalness={0.34} roughness={0.52} />
      </mesh>
      {/* 主鼓钢箍 ×2 + 橙色识别环 */}
      <mesh position={[0, 0, -0.3]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.8, 0.8, 0.2, compact ? 20 : 32]} />
        <meshStandardMaterial color={STEEL} metalness={0.6} roughness={0.42} />
      </mesh>
      <mesh position={[0, 0, 0.34]} raycast={() => null}>
        <torusGeometry args={[0.79, 0.032, 6, compact ? 28 : 40]} />
        <meshStandardMaterial color={ORANGE} metalness={0.35} roughness={0.45} emissive="#d9622c" emissiveIntensity={0.12} />
      </mesh>
      <mesh position={[0, 0, -0.12]} raycast={() => null}>
        <torusGeometry args={[0.79, 0.028, 6, compact ? 28 : 40]} />
        <meshStandardMaterial color={ORANGE} metalness={0.35} roughness={0.45} emissive="#d9622c" emissiveIntensity={0.12} />
      </mesh>
      {/* 主鼓背盖（封住 −Z 端） */}
      <mesh position={[0, 0, -0.8]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.62, 0.78, 0.05, compact ? 20 : 32]} />
        <meshStandardMaterial color={DARK} metalness={0.55} roughness={0.5} />
      </mesh>
      {/* 中央舱舷窗带 */}
      <InstancedBlocks items={hubWindows}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} fog={false} />
      </InstancedBlocks>

      {/* ═══ 中央舱正面端面（z=0.665 端盖 + 同心环肋 + 辐向肋 + 端面灯）═══ */}
      <mesh position={[0, 0, 0.655]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.775, 0.79, 0.03, compact ? 20 : 32]} />
        <meshStandardMaterial color={ARMOR_D} metalness={0.42} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.668]} raycast={() => null}>
        <torusGeometry args={[0.3, 0.022, 6, compact ? 26 : 36]} />
        <meshStandardMaterial color={DARK} metalness={0.6} roughness={0.42} />
      </mesh>
      <mesh position={[0, 0, 0.668]} raycast={() => null}>
        <torusGeometry args={[0.52, 0.024, 6, compact ? 30 : 44]} />
        <meshStandardMaterial color={STEEL} metalness={0.6} roughness={0.42} />
      </mesh>
      <mesh position={[0, 0, 0.668]} raycast={() => null}>
        <torusGeometry args={[0.7, 0.03, 6, compact ? 30 : 44]} />
        <meshStandardMaterial color={ORANGE} metalness={0.35} roughness={0.45} emissive="#d9622c" emissiveIntensity={0.12} />
      </mesh>
      <InstancedBlocks items={hubFaceRibs}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" metalness={0.56} roughness={0.48} />
      </InstancedBlocks>
      <InstancedBlocks items={hubFaceLights}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} fog={false} />
      </InstancedBlocks>

      {/* ═══ 对接尖塔（阶段 P 重做）：从中央舱端面中心伸出的细长尖塔，向前逐级收细到对接面。
          旧版把脊柱筒伸到 z=+2.55（×168=429 单位），DOCK_FACE_Z（216）整段埋在筒里；
          现在 +Z 方向最前端就是 DOCK_Z 的舱门盘，近距交会能看见完整的对接端口。
            基锥 z 0.66→0.80：r 0.18→0.07（≈ 30→12 单位）
            中锥 z 0.80→1.02：r 0.07→0.03（≈ 12→5 单位）
            颈筒 z 1.02→1.20：r 0.03→0.014（≈ 5→2.4 单位）
            端口 z 1.20→1.285：r 0.013（≈ 2.2 单位 ≈ 22 m 对接口径，匹配 105 m 飞船）═══ */}
      <mesh position={[0, 0, 0.73]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.07, 0.18, 0.14, compact ? 16 : 24]} />
        <meshStandardMaterial color={STEEL} metalness={0.6} roughness={0.42} />
      </mesh>
      <mesh position={[0, 0, 0.672]} raycast={() => null}>
        <torusGeometry args={[0.2, 0.016, 6, compact ? 24 : 32]} />
        <meshStandardMaterial color={DARK} metalness={0.6} roughness={0.42} />
      </mesh>
      <mesh position={[0, 0, 0.91]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.03, 0.07, 0.22, compact ? 14 : 20]} />
        <meshStandardMaterial color={STEEL} metalness={0.62} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0, 0.802]} raycast={() => null}>
        <torusGeometry args={[0.078, 0.008, 5, 20]} />
        <meshStandardMaterial color={ORANGE} metalness={0.35} roughness={0.45} emissive="#d9622c" emissiveIntensity={0.16} />
      </mesh>
      <mesh position={[0, 0, 1.02]} raycast={() => null}>
        <torusGeometry args={[0.034, 0.006, 5, 18]} />
        <meshStandardMaterial color={DARK} metalness={0.6} roughness={0.42} />
      </mesh>
      <mesh position={[0, 0, 1.11]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.014, 0.03, 0.18, compact ? 12 : 16]} />
        <meshStandardMaterial color={ARMOR_D} metalness={0.45} roughness={0.46} />
      </mesh>
      <mesh position={[0, 0, 1.2]} raycast={() => null}>
        <torusGeometry args={[0.02, 0.005, 5, 18]} />
        <meshStandardMaterial color={ORANGE} metalness={0.35} roughness={0.45} emissive="#d9622c" emissiveIntensity={0.2} />
      </mesh>
      {/* 4 根斜撑：尖塔中段（r0.05, z0.98）→ 中央舱端面外圈（r0.62, z0.68） */}
      {[0, 1, 2, 3].map((i) => (
        <group key={`st${i}`} rotation={[0, 0, (i / 4) * Math.PI * 2 + Math.PI / 4]}>
          <mesh position={[0.335, 0, 0.83]} rotation={[0, 0.485, 0]} raycast={() => null}>
            <boxGeometry args={[0.644, 0.014, 0.014]} />
            <meshStandardMaterial color={DARK} metalness={0.6} roughness={0.42} />
          </mesh>
        </group>
      ))}

      {/* ═══ 对接端口（z 1.20…DOCK_Z=1.285）：颈箍 / 法兰 / 舱门盘 / 目标灯环 / 瓣 / 导引灯 ═══ */}
      <mesh position={[0, 0, 1.235]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.013, 0.014, 0.06, compact ? 12 : 16]} />
        <meshStandardMaterial color={DARK} metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0, 1.272]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.015, 0.013, 0.02, compact ? 14 : 18]} />
        <meshStandardMaterial color={STEEL} metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0, DOCK_Z - 0.003]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.0076, 0.0076, 0.006, compact ? 14 : 18]} />
        <meshStandardMaterial color={ARMOR} metalness={0.35} roughness={0.5} />
      </mesh>
      {/* 对接目标灯环（青蓝自发光：r 0.0038 ≈ 0.64 单位 ≈ 6.4 m） */}
      <mesh position={[0, 0, DOCK_Z + 0.0004]} raycast={() => null}>
        <torusGeometry args={[0.0038, 0.0008, 5, 20]} />
        <meshStandardMaterial
          color="#bfe9ff"
          emissive="#7fe9ff"
          emissiveIntensity={1.4}
          roughness={0.3}
          metalness={0.2}
          toneMapped={false}
          fog={false}
        />
      </mesh>
      {/* 4 瓣 + 4 导引灯 */}
      <InstancedBlocks items={petals}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" metalness={0.35} roughness={0.48} />
      </InstancedBlocks>
      <InstancedBlocks items={dockLights}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} fog={false} />
      </InstancedBlocks>

      {/* ═══ 尾段脊柱（z −0.8 … −2.89）+ 环肋 + 推进喷口 ═══ */}
      <mesh position={[0, 0, -1.845]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.3, 0.42, 2.1, compact ? 14 : 20]} />
        <meshStandardMaterial color={STEEL} metalness={0.62} roughness={0.42} />
      </mesh>
      {[-1.2, -1.78, -2.36].map((z, i) => (
        <mesh key={z} position={[0, 0, z]} raycast={() => null}>
          <torusGeometry args={[0.4 + i * 0.02, 0.045, 6, compact ? 22 : 30]} />
          <meshStandardMaterial color={i === 1 ? ORANGE : DARK} metalness={0.55} roughness={0.45} emissive={i === 1 ? '#d9622c' : '#000000'} emissiveIntensity={i === 1 ? 0.12 : 0} />
        </mesh>
      ))}
      {/* 尾端 4 台姿控发动机 + 中央主喷口 */}
      {Array.from({ length: 4 }, (_, i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        return (
          <mesh key={`e${i}`} position={[Math.cos(a) * 0.64, Math.sin(a) * 0.64, -2.98]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
            <coneGeometry args={[0.22, 0.42, 10, 1, true]} />
            <meshStandardMaterial color={DARK} roughness={0.4} metalness={0.8} side={THREE.DoubleSide} />
          </mesh>
        )
      })}
      <mesh position={[0, 0, -3.1]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <coneGeometry args={[0.3, 0.5, 14, 1, true]} />
        <meshStandardMaterial color={DARK} roughness={0.38} metalness={0.82} side={THREE.DoubleSide} />
      </mesh>

      {/* ═══ 太阳能翼 ×4：挂在尾段两侧（z −1.25，半径 1.0→2.05）═══ */}
      {[0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((a, i) => (
        <group key={`p${i}`} position={[Math.cos(a) * 1.02, Math.sin(a) * 1.02, -1.25]} rotation={[0, 0, a]}>
          <mesh position={[0.54, 0, 0]} raycast={() => null}>
            <boxGeometry args={[1.05, 0.02, 0.56]} />
            <meshStandardMaterial
              color="#1d2c3c"
              emissive="#0b1824"
              emissiveIntensity={0.4}
              roughness={0.3}
              metalness={0.62}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* 板面横梁（三条桁条） */}
          <mesh position={[0.54, 0.015, 0.28]} raycast={() => null}>
            <boxGeometry args={[1.05, 0.02, 0.025]} />
            <meshStandardMaterial color={STEEL} metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[0.54, 0.015, -0.28]} raycast={() => null}>
            <boxGeometry args={[1.05, 0.02, 0.025]} />
            <meshStandardMaterial color={STEEL} metalness={0.6} roughness={0.4} />
          </mesh>
          {/* 翼根支臂 */}
          <mesh position={[-0.28, 0, 0]} raycast={() => null}>
            <boxGeometry args={[0.56, 0.05, 0.08]} />
            <meshStandardMaterial color={DARK} metalness={0.6} roughness={0.42} />
          </mesh>
        </group>
      ))}
    </group>
  )
}