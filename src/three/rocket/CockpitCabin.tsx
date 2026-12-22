import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGame } from '../../store/useStore'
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
 *
 * §BP 环视质感：BO 环视实拍（`screenshots/bo-verify-1/a1/a2`）里 yaw ±1.85 只剩
 * 一块近乎纯色的暗蓝平板（只有一根加强筋可读）。本阶段不加新光源（点光数量变化
 * 会牵动全场材质程序变体）而是：① 舱壁换 1024×416 程序化蒙皮贴图（与 8 根加强筋
 * 同角度的肋间分缝、铆钉列、水平腰带、斑驳、喷字与警示条）；② 在 ±46° / ±62° /
 * ±90° / ±120° 四个肋间加可读的舱内设备（扶手、应急氧气瓶、侧壁设备板、盘管挂架）；
 * ③ 用低强度自发光模拟舱内灯光在漆面上的漫反射回弹，把暗部从"死黑"抬到可读。
 * 所有新增件 `raycast={() => null}`：不参与 WALK 交互探测的射线求交。
 */

/** 舱内半径 / 舱高（眼睛在几何中心） */
const R = 0.78
const H = 1.6
/** 舷窗开口角（弧度，约 68°） */
const GAP = Math.PI * 0.38
/** 开口两侧立柱的平面坐标（圆柱参数化：x=r·sinθ, z=r·cosθ） */
const POST_X = R * Math.sin(GAP / 2)
const POST_Z = -R * Math.cos(GAP / 2)

const MID = '#2c343c'
const DARK = '#1a2026'
const ACCENT = '#5fd0f0'

const DEG = Math.PI / 180
/** 舱壁圆柱的起始方位角 / 展开角（与 cylinderGeometry 的 thetaStart / thetaLength 同源） */
const THETA_START = 180 + GAP / 2 / DEG // 214.2°
const THETA_LEN = 360 - GAP / DEG // 291.6°
/** 加强筋方位（10 等分去掉舷窗开口里 2 个 → 8 根，36° 步进；0° 在 +Z 后方） */
const RIB_DEGREES = [0, 36, 72, 108, 144, 252, 288, 324]

/** 以舱体局部方位角建组：组内 +Z = 径向外（朝壁），+X = 贴壁的切向（面向壁时向右） */
function WallFrame({ theta, children }: { theta: number; children: ReactNode }) {
  return <group rotation={[0, theta * DEG, 0]}>{children}</group>
}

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

/**
 * §BP 舱壁蒙皮贴图：1024×416（周向 3.97 m / 纵向 1.6 m ≈ 258 px/m，横竖等比不拉伸）。
 * 内容：与 8 根加强筋同角度的肋间分缝 + 两侧铆钉列、上下水平腰带、漆面低频斑驳与拉丝细纹、
 * 舱段喷字（S-II CABIN / O2 SUPPLY / CAUTION 警示条）。只做 baseColor 贴图，不新增光源。
 */
function makeCabinWallTexture(): THREE.CanvasTexture {
  const W = 1024
  const Hh = 416
  const c = document.createElement('canvas')
  c.width = W
  c.height = Hh
  const ctx = c.getContext('2d')!
  // 底：竖向渐变（顶亮底暗，模拟顶灯主光方向）
  const g = ctx.createLinearGradient(0, 0, 0, Hh)
  g.addColorStop(0, '#37414c')
  g.addColorStop(0.46, '#414d5a')
  g.addColorStop(0.8, '#343e48')
  g.addColorStop(1, '#2b333b')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, Hh)

  let s = 0x0b17a3c9
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
  /** 方位角（度）→ 贴图 x 像素（与圆柱 UV 的 u 参数化同源） */
  const xOf = (thetaDeg: number) => ((((thetaDeg - THETA_START) % 360) + 360) % 360) / THETA_LEN * W
  /** 世界 y（局部，−H/2..+H/2）→ 贴图 y 像素（canvas 顶 = 舱顶） */
  const yOf = (worldY: number) => (1 - (worldY + H / 2) / H) * Hh

  // 低频斑驳（漆面不均）与拉丝细纹
  for (let i = 0; i < 110; i++) {
    const x = rnd() * W
    const y = rnd() * Hh
    const r = 18 + rnd() * 70
    const bright = rnd() < 0.5
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r)
    rg.addColorStop(0, bright ? 'rgba(190,210,228,0.05)' : 'rgba(6,10,14,0.07)')
    rg.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = rg
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 240; i++) {
    const x = rnd() * W
    const y = rnd() * Hh
    const len = 8 + rnd() * 42
    ctx.strokeStyle = rnd() < 0.5 ? 'rgba(200,218,232,0.045)' : 'rgba(8,12,16,0.06)'
    ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y + (rnd() - 0.5) * 2); ctx.stroke()
  }

  // 肋间分缝（与加强筋同角度）：暗缝 + 右侧亮边 + 两侧铆钉列
  for (const a of RIB_DEGREES) {
    const x = xOf(a)
    if (x < 4 || x > W - 4) continue
    ctx.fillStyle = 'rgba(8,12,16,0.72)'
    ctx.fillRect(x - 1.5, 0, 3, Hh)
    ctx.fillStyle = 'rgba(190,208,222,0.15)'
    ctx.fillRect(x + 1.5, 0, 1.2, Hh)
    for (const dx of [-9, 9]) {
      for (let y = 10; y < Hh; y += 26) {
        ctx.fillStyle = 'rgba(8,12,16,0.5)'
        ctx.beginPath(); ctx.arc(x + dx + 1, y + 1, 2.1, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = 'rgba(200,218,232,0.26)'
        ctx.beginPath(); ctx.arc(x + dx, y, 1.7, 0, Math.PI * 2); ctx.fill()
      }
    }
  }
  // 上下两条水平腰带（双线 + 铆钉列）
  for (const y of [Math.round(Hh * 0.13), Math.round(Hh * 0.86)]) {
    ctx.fillStyle = 'rgba(8,12,16,0.66)'
    ctx.fillRect(0, y - 1.5, W, 3)
    ctx.fillStyle = 'rgba(190,208,222,0.13)'
    ctx.fillRect(0, y + 1.5, W, 1.2)
    for (let x = 6; x < W; x += 22) {
      ctx.fillStyle = 'rgba(8,12,16,0.45)'
      ctx.beginPath(); ctx.arc(x + 1, y - 7, 1.9, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = 'rgba(198,216,230,0.22)'
      ctx.beginPath(); ctx.arc(x, y - 8, 1.5, 0, Math.PI * 2); ctx.fill()
    }
  }

  // 喷字（带 1px 暗描边，像模板喷涂）
  const stencil = (text: string, thetaDeg: number, worldY: number, px: number, color: string, maxW = 0) => {
    ctx.font = `bold ${px}px "Microsoft YaHei", "Segoe UI", monospace`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const x = xOf(thetaDeg)
    const y = yOf(worldY)
    const w = ctx.measureText(text).width
    const sx = maxW > 0 && w > maxW ? maxW / w : 1
    ctx.save()
    ctx.translate(x, y)
    // 舱壁是 BackSide 圆柱：从舱内看，u 方向与画布 x 相反——不镜像的话喷字全是反的（BP 实拍踩过）
    ctx.scale(-sx, 1)
    ctx.fillStyle = 'rgba(8,12,16,0.55)'
    ctx.fillText(text, -1.2, 1.2)
    ctx.fillStyle = color
    ctx.fillText(text, 0, 0)
    ctx.restore()
  }
  const hazard = (thetaDeg: number, worldY: number, w: number, h: number) => {
    const x = xOf(thetaDeg) - w / 2
    const y = yOf(worldY) - h / 2
    ctx.save()
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
    ctx.fillStyle = 'rgba(18,22,26,0.55)'
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = 'rgba(224,160,52,0.62)'
    for (let i = -h; i < w + h; i += 12) {
      ctx.beginPath()
      ctx.moveTo(x + i, y + h); ctx.lineTo(x + i + 6, y + h)
      ctx.lineTo(x + i + 6 + h, y); ctx.lineTo(x + i + h, y)
      ctx.closePath(); ctx.fill()
    }
    ctx.restore()
    ctx.strokeStyle = 'rgba(8,12,16,0.6)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(x, y, w, h)
  }

  for (const side of [-1, 1]) {
    // ±54° 肋间（扶手 + 氧气瓶上方）：舱段喷字
    stencil('S-II CABIN', side * 54, 0.40, 20, 'rgba(204,220,232,0.52)', 104)
    stencil('SEC-04 · PL 2.4', side * 54, 0.27, 11, 'rgba(180,198,212,0.42)', 104)
    // ±120° 肋间（盘管上方）：供氧管路喷字 + 下方警示条
    stencil('O2 SUPPLY', side * 120, 0.40, 16, 'rgba(204,220,232,0.48)', 96)
    hazard(side * 120, -0.42, 72, 9)
    // ±90° 设备板两侧留白处的小编号
    stencil(`FR-${side > 0 ? '12' : '09'}`, side * 70, 0.55, 10, 'rgba(170,188,202,0.36)', 40)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
  tex.anisotropy = 8
  return tex
}

/** §BP 侧壁设备板（±90° 肋间）：背板 + 仪表面 + 副屏 + 拨动开关阵列 + 指示灯 + 表盘 + 按键区 */
function SideEquipment({ theta }: { theta: number }) {
  const faceR = R - 0.06
  const topR = R - 0.07
  return (
    <WallFrame theta={theta}>
      {/* 背板 */}
      <mesh position={[0, 0.02, R - 0.035]} raycast={() => null}>
        <boxGeometry args={[0.42, 0.5, 0.035]} />
        <meshStandardMaterial color={MID} metalness={0.3} roughness={0.6} emissive="#1d2832" emissiveIntensity={0.55} />
      </mesh>
      {/* 内嵌仪表面 */}
      <mesh position={[0, 0.02, faceR]} raycast={() => null}>
        <boxGeometry args={[0.36, 0.42, 0.012]} />
        <meshStandardMaterial color="#212a32" metalness={0.25} roughness={0.72} />
      </mesh>
      {/* 左上：小副屏 */}
      <mesh position={[-0.065, 0.16, topR]} raycast={() => null}>
        <boxGeometry args={[0.17, 0.085, 0.006]} />
        <meshStandardMaterial color="#0a1a20" emissive={ACCENT} emissiveIntensity={1.1} toneMapped={false} />
      </mesh>
      {/* 副屏下：四颗状态灯 */}
      {[
        { x: -0.125, c: '#7cffb2' },
        { x: -0.09, c: '#ffb066' },
        { x: -0.055, c: ACCENT },
        { x: -0.02, c: '#7cffb2' },
      ].map((l) => (
        <mesh key={l.x} position={[l.x, 0.1, topR]} raycast={() => null}>
          <boxGeometry args={[0.014, 0.01, 0.008]} />
          <meshStandardMaterial color="#0a1a20" emissive={l.c} emissiveIntensity={1.7} toneMapped={false} />
        </mesh>
      ))}
      {/* 标签条（上 / 下） */}
      <mesh position={[-0.095, 0.062, topR]} raycast={() => null}>
        <boxGeometry args={[0.15, 0.016, 0.004]} />
        <meshStandardMaterial color="#9fb0bd" metalness={0.15} roughness={0.7} emissive="#3d4a55" emissiveIntensity={0.55} />
      </mesh>
      <mesh position={[-0.095, -0.158, topR]} raycast={() => null}>
        <boxGeometry args={[0.15, 0.016, 0.004]} />
        <meshStandardMaterial color="#9fb0bd" metalness={0.15} roughness={0.7} emissive="#3d4a55" emissiveIntensity={0.55} />
      </mesh>
      {/* 左下：4×3 拨动开关阵列（略凸出仪表面） */}
      {[0, 1, 2, 3].map((col) =>
        [0, 1, 2].map((row) => (
          <mesh key={`sw-${col}-${row}`} position={[-0.148 + col * 0.036, -0.01 - row * 0.042, R - 0.076]} raycast={() => null}>
            <boxGeometry args={[0.016, 0.034, 0.02]} />
            <meshStandardMaterial color="#8f9ca8" metalness={0.6} roughness={0.35} emissive="#2a343d" emissiveIntensity={0.4} />
          </mesh>
        )),
      )}
      {/* 右上：圆形表盘 + 指针 */}
      <mesh position={[0.095, 0.12, R - 0.071]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.05, 0.05, 0.014, 18]} />
        <meshStandardMaterial color="#141c23" metalness={0.4} roughness={0.5} emissive="#0f171d" emissiveIntensity={0.5} />
      </mesh>
      <mesh position={[0.104, 0.136, R - 0.081]} rotation={[0, 0, -0.65]} raycast={() => null}>
        <boxGeometry args={[0.005, 0.036, 0.004]} />
        <meshStandardMaterial color="#0a1a20" emissive={ACCENT} emissiveIntensity={1.6} toneMapped={false} />
      </mesh>
      {/* 右下：3×3 按键区（右上角为琥珀色执行键） */}
      {[0, 1, 2].map((col) =>
        [0, 1, 2].map((row) => {
          const accent = col === 2 && row === 0
          return (
            <mesh key={`key-${col}-${row}`} position={[0.06 + col * 0.034, -0.035 - row * 0.036, R - 0.074]} raycast={() => null}>
              <boxGeometry args={[0.024, 0.02, 0.014]} />
              <meshStandardMaterial
                color={accent ? '#6b4a26' : '#3f4a55'}
                metalness={0.35}
                roughness={0.55}
                emissive={accent ? '#ffb066' : '#18212a'}
                emissiveIntensity={accent ? 0.7 : 0.4}
              />
            </mesh>
          )
        }),
      )}
      {/* 右缘竖向拉手条 */}
      <mesh position={[0.166, 0.02, R - 0.066]} raycast={() => null}>
        <boxGeometry args={[0.016, 0.24, 0.028]} />
        <meshStandardMaterial color="#5b6874" metalness={0.65} roughness={0.34} emissive="#222b33" emissiveIntensity={0.45} />
      </mesh>
    </WallFrame>
  )
}

/** §BP 应急氧气瓶（±62° 肋间）：瓶身 + 瓶肩阀 + 两道抱箍 + 弧面标签 */
function O2Bottle({ theta }: { theta: number }) {
  const br = R - 0.088
  return (
    <WallFrame theta={theta}>
      <mesh position={[0, -0.1, br]} raycast={() => null}>
        <cylinderGeometry args={[0.052, 0.052, 0.34, 14]} />
        <meshStandardMaterial color="#3e5c4d" metalness={0.45} roughness={0.5} emissive="#15251d" emissiveIntensity={0.5} />
      </mesh>
      {/* 瓶肩 + 阀杆 */}
      <mesh position={[0, 0.095, br]} raycast={() => null}>
        <cylinderGeometry args={[0.022, 0.04, 0.055, 10]} />
        <meshStandardMaterial color="#8a96a2" metalness={0.7} roughness={0.32} emissive="#2a343d" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[0, 0.138, br]} raycast={() => null}>
        <cylinderGeometry args={[0.012, 0.012, 0.04, 8]} />
        <meshStandardMaterial color="#8f9ca8" metalness={0.7} roughness={0.3} emissive="#2a343d" emissiveIntensity={0.4} />
      </mesh>
      {/* 阀手轮（横向小圆盘：哑光黄铜，不抢视线） */}
      <mesh position={[0, 0.152, br]} raycast={() => null}>
        <cylinderGeometry args={[0.03, 0.03, 0.012, 12]} />
        <meshStandardMaterial color="#9a7a45" metalness={0.5} roughness={0.45} emissive="#33260f" emissiveIntensity={0.3} />
      </mesh>
      {/* 抱箍（从壁面跨到瓶前） */}
      {[-0.02, -0.21].map((y) => (
        <mesh key={y} position={[0, y, R - 0.071]} raycast={() => null}>
          <boxGeometry args={[0.132, 0.028, 0.142]} />
          <meshStandardMaterial color="#2a333c" metalness={0.55} roughness={0.42} emissive="#151d24" emissiveIntensity={0.45} />
        </mesh>
      ))}
      {/* 弧面标签（与瓶身同轴的薄圆柱弧段，避免平面牌悬空） */}
      <mesh position={[0, -0.095, br]} raycast={() => null}>
        <cylinderGeometry args={[0.0542, 0.0542, 0.105, 10, 1, true, Math.PI - 0.58, 1.16]} />
        <meshStandardMaterial color="#c3ced6" metalness={0.1} roughness={0.68} emissive="#46535e" emissiveIntensity={0.5} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -0.128, br]} raycast={() => null}>
        <cylinderGeometry args={[0.0552, 0.0552, 0.02, 10, 1, true, Math.PI - 0.58, 1.16]} />
        <meshStandardMaterial color="#3e8f68" metalness={0.1} roughness={0.6} emissive="#1a3f2d" emissiveIntensity={0.6} side={THREE.DoubleSide} />
      </mesh>
    </WallFrame>
  )
}

/** §BP 竖向扶手（±46° 肋间）：圆杆 + 上下两个径向支座 */
function GrabRail({ theta }: { theta: number }) {
  const rr = R - 0.085
  return (
    <WallFrame theta={theta}>
      <mesh position={[0, 0.02, rr]} raycast={() => null}>
        <cylinderGeometry args={[0.015, 0.015, 0.6, 10]} />
        <meshStandardMaterial color="#59646e" metalness={0.7} roughness={0.32} emissive="#222b33" emissiveIntensity={0.45} />
      </mesh>
      {[-0.26, 0.26].map((dy) => (
        <mesh key={dy} position={[0, 0.02 + dy, R - 0.043]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.012, 0.012, 0.088, 8]} />
          <meshStandardMaterial color="#4a5560" metalness={0.65} roughness={0.38} emissive="#1e262e" emissiveIntensity={0.45} />
        </mesh>
      ))}
    </WallFrame>
  )
}

/** §BP 盘管挂架（±120° 肋间）：挂板 + 两圈软管 + 喷嘴头 */
function HoseCoil({ theta }: { theta: number }) {
  const hr = R - 0.04
  return (
    <WallFrame theta={theta}>
      <mesh position={[0, -0.02, R - 0.014]} raycast={() => null}>
        <boxGeometry args={[0.24, 0.24, 0.024]} />
        <meshStandardMaterial color={MID} metalness={0.25} roughness={0.7} emissive="#1a242d" emissiveIntensity={0.5} />
      </mesh>
      <mesh position={[0, -0.02, hr]} raycast={() => null}>
        <torusGeometry args={[0.082, 0.015, 10, 26]} />
        <meshStandardMaterial color="#5a4636" metalness={0.15} roughness={0.8} emissive="#241a12" emissiveIntensity={0.45} />
      </mesh>
      <mesh position={[0.008, -0.012, hr - 0.02]} raycast={() => null}>
        <torusGeometry args={[0.07, 0.013, 9, 24]} />
        <meshStandardMaterial color="#4f3d2f" metalness={0.15} roughness={0.82} emissive="#1f1710" emissiveIntensity={0.45} />
      </mesh>
      <mesh position={[0.066, 0.052, hr - 0.012]} rotation={[0, 0, -0.7]} raycast={() => null}>
        <cylinderGeometry args={[0.011, 0.014, 0.05, 8]} />
        <meshStandardMaterial color="#8f9ca8" metalness={0.7} roughness={0.3} emissive="#2a343d" emissiveIntensity={0.4} />
      </mesh>
    </WallFrame>
  )
}

export default function CockpitCabin({ lights = true }: { lights?: boolean } = {}) {
  const group = useRef<THREE.Group>(null)
  /** §BV：舱内几何（全部 mesh）挂在这个内层组下，按过场状态整体切 visible */
  const body = useRef<THREE.Group>(null)
  const pos = useMemo(() => new THREE.Vector3(), [])
  const quat = useMemo(() => new THREE.Quaternion(), [])
  const frostTex = useMemo(makeCockpitFrostTexture, [])
  const wallTex = useMemo(makeCabinWallTexture, [])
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
    wallTex.dispose()
  }, [frostMat, frostTex, wallTex])

  // 贴着"自己所在的那一级"落位：parent 就是 LunarRocket 里的 s2 组。
  // 用 parent 而不是外部传入的 ref —— 子组件的 layout effect 早于父组件的 ref 挂载。
  useLayoutEffect(() => {
    const stage2 = group.current?.parent ?? null
    if (!stage2 || !group.current) return
    cockpitFrame(stage2, stage2.getObjectByName(COCKPIT_MOUNT) ?? null, pos, quat)
    group.current.position.copy(pos)
    group.current.quaternion.copy(quat)
  }, [pos, quat])

  /**
   * §BV：舱内内景只在「座舱 / 交会」两态（相机已在舱内，或正从舱外飞向座位）才绘制。
   * 其余全部状态（月面自由行动、登舰、点火升空、对接舱外机位、出舱 EVA、空间站）
   * 二级蒙皮 rl2_* 是完整封闭外壳，座舱被整片包在里面，从外面根本看不到 ——
   * 但此前这 135 个 mesh 每帧都在画（133 个内联材质实例 = 133 个 draw call）。
   * 与 LunarRocket 的 skin 开关同一口径：coasting（COCKPIT | APPROACH）。
   * · 不订阅 store（用 getState 在 useFrame 里读）：状态切换那一刻不重渲染 135 个元素，
   *   避免在移交帧制造新的长帧；
   * · 两盏 pointLight 留在外层常驻组里（不随内景隐藏）：灯数一变 three 会按新灯数
   *   重编整场受光材质（§257 的教训）；
   * · 材质/几何仍然挂载（只是 visible=false）：warmPrograms 的 scene.traverse 依旧
   *   能把它们预热进 program cache，进舱首帧不现编。
   */
  useFrame(() => {
    const node = body.current
    if (!node) return
    const gs = useGame.getState().gameState
    const on = gs === 'ROCKET_COCKPIT' || gs === 'ROCKET_APPROACH'
    if (node.visible !== on) node.visible = on
  })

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
      {/* §BV 内景几何整体成组：位置/朝向跟随外层组，可见性由上面的 useFrame 按过场状态切 */}
      <group ref={body} visible={false}>
      {/* 舱壁：整圈缺一个扇形（开口即舷窗）。BackSide 才能看到内表面。
          §BP：贴程序化蒙皮贴图 + 低强度自发光做"舱内灯光回弹"（不加新光源） */}
      <mesh raycast={() => null}>
        <cylinderGeometry args={[R, R, H, 24, 1, true, Math.PI + GAP / 2, Math.PI * 2 - GAP]} />
        <meshStandardMaterial
          map={wallTex}
          color="#ffffff"
          metalness={0.12}
          roughness={0.86}
          side={THREE.BackSide}
          emissive="#26333f"
          emissiveIntensity={0.55}
        />
      </mesh>

      {/* 加强筋 */}
      {ribs.map((r, i) => (
        <mesh key={i} position={[r.x * 0.99, 0, r.z * 0.99]} rotation={[0, r.rotY, 0]} raycast={() => null}>
          <boxGeometry args={[0.075, H * 0.98, 0.035]} />
          <meshStandardMaterial color={MID} metalness={0.3} roughness={0.6} emissive="#1c2731" emissiveIntensity={0.5} />
        </mesh>
      ))}

      {/* §BP 环视设备：左右镜像四组（可见扇区覆盖 yaw ±1.85 的全部视野） */}
      {[-1, 1].map((side) => (
        <GrabRail key={`rail-${side}`} theta={side * 46} />
      ))}
      {[-1, 1].map((side) => (
        <O2Bottle key={`o2-${side}`} theta={side * 62} />
      ))}
      {[-1, 1].map((side) => (
        <SideEquipment key={`eq-${side}`} theta={side * 90} />
      ))}
      {[-1, 1].map((side) => (
        <HoseCoil key={`hose-${side}`} theta={side * 120} />
      ))}

      {/* 地板 / 天花板 */}
      <mesh position={[0, -H / 2, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[R, 24]} />
        <meshStandardMaterial color={DARK} metalness={0.2} roughness={0.9} emissive="#0f161d" emissiveIntensity={0.6} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, H / 2, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[R, 24]} />
        <meshStandardMaterial color="#1f2831" metalness={0.2} roughness={0.9} emissive="#1a2430" emissiveIntensity={0.75} side={THREE.DoubleSide} />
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

      {/* 遮光檐（§BP：抬色 + 底面加三道加强条，仰视不再是一块纯黑板） */}
      <group position={[0, 0.36, POST_Z + 0.2]} rotation={[0.5, 0, 0]}>
        <mesh raycast={() => null}>
          <boxGeometry args={[POST_X * 2.2, 0.02, 0.3]} />
          <meshStandardMaterial color="#232c35" metalness={0.3} roughness={0.82} emissive="#1a2530" emissiveIntensity={0.5} />
        </mesh>
        {[-0.3, 0, 0.3].map((k) => (
          <mesh key={k} position={[k * POST_X * 1.6, -0.013, 0]} raycast={() => null}>
            <boxGeometry args={[0.018, 0.012, 0.28]} />
            <meshStandardMaterial color={DARK} metalness={0.45} roughness={0.5} emissive="#141c24" emissiveIntensity={0.5} />
          </mesh>
        ))}
      </group>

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
      </group>

      {/* 舱内照明（§BV：不放进内景组 —— 灯常驻，灯数不随过场变）：一盏冷白主光 + 仪表台的暖白补光。
          补光**不能**贴着台面：点光衰减是 1/d^decay，离台面 0.2 单位、强度 0.7
          就是十几倍过曝，俯视时画面中央直接烧成一团白斑（第一版踩过）。
          §CK：站内返航舞台（ReturnStageVisuals）复用本组件时传 lights={false}，
          两盏同规格常驻灯改由舞台挂在 StationVisuals 灯表里（避免灯数抖动重编站内材质）。 */}
      {lights && (
        <>
          <pointLight position={[0, 0.34, 0.12]} color="#cfe6ff" intensity={2.0} distance={3.2} decay={1.6} />
          <pointLight position={[0, -0.05, -0.12]} color="#ffca9a" intensity={0.18} distance={1.0} decay={2} />
        </>
      )}
    </group>
  )
}