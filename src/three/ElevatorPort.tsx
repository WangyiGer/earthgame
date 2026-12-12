import { Suspense } from 'react'
import * as THREE from 'three'
import { useMemo } from 'react'
import {
  BlinkDot,
  GlowRing,
  CityLights,
  AntennaMast,
  LatticeTower,
  TrussBeam,
  WindowRow,
  mergedBoxes,
  mergedRods,
  brightColor,
  type BoxSpec,
} from './models/Greebles'
import PortProps from './PortProps'
import { surface } from './materials/palette'

/**
 * 太空电梯 · 港口地面建筑集群（地球赤道锚地港区 · 2026-10-30）
 * ----------------------------------------------------------------
 * 太空电梯港口的地面配套——货运码头 + 客运航站 + 装卸作业区。
 * 《流浪地球》式重工业港口美学：龙门吊剪影、集装箱堆场、桁架塔、
 * 重型运输车、铁轨列车、储罐区、玻璃航站楼。
 *
 * 布局（本地坐标 +Y 径向朝天，XZ 为切平面，港口中心 = 原点）：
 *   z-0.85        客运航站楼（玻璃主楼 + 登机连廊 + 雨棚）
 *   z+0.75        泊位岸线（弧形护岸 + 泊位标线 + 爬升器泊位）
 *   x+0.65        货运区（仓库×3 + 集装箱堆场 + 龙门吊×2）
 *   x-0.80        指挥控制塔（桁架塔 + 玻璃控制舱 + 雷达）
 *   x-0.75,z-0.70 储罐区（卧罐×3 + 球罐 + 管网）
 *   x轴带         铁路双轨 + 集装箱列车（机车 + 3 车皮）
 *   x+0.85,z+0.35 车辆调度场（重型运输车 + 卡车）
 *   x+0.10,z+0.45 维修车间（开敞大门 + 内部吊车）
 *
 * 全部程序化（mergedBoxes/mergedRods + Greebles），零 GLB 依赖。
 */

/* ============ 材质与纹理 ============ */

let hazardTex: THREE.CanvasTexture | null = null
function getHazardTex(): THREE.CanvasTexture {
  if (hazardTex) return hazardTex
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 16
  const ctx = c.getContext('2d')!
  for (let x = 0; x < 8; x++) {
    ctx.fillStyle = x % 2 ? '#1c2228' : '#d98a1c'
    ctx.beginPath()
    ctx.moveTo(x * 16, 0)
    ctx.lineTo(x * 16 + 16, 0)
    ctx.lineTo(x * 16 + 8, 16)
    ctx.lineTo(x * 16 - 8, 16)
    ctx.closePath()
    ctx.fill()
  }
  hazardTex = new THREE.CanvasTexture(c)
  hazardTex.wrapS = hazardTex.wrapT = THREE.RepeatWrapping
  hazardTex.colorSpace = THREE.SRGBColorSpace
  return hazardTex
}


let slabTex: THREE.CanvasTexture | null = null
/** 港区混凝土板块铺装（板缝 + 色差 + 污渍，宏观夜景基调）；一整张贴图 = 2.0 局部单位 */
function getSlabTex(): THREE.CanvasTexture {
  if (slabTex) return slabTex
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#252f38'
  ctx.fillRect(0, 0, 512, 512)
  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) {
      const t = ((gx * 7 + gy * 13) % 4) * 3
      ctx.fillStyle = `rgb(${38 + t},${48 + t},${57 + t})`
      ctx.fillRect(gx * 256 + 2, gy * 256 + 2, 252, 252)
    }
  }
  ctx.strokeStyle = '#161e26'
  ctx.lineWidth = 5
  ctx.beginPath()
  for (let i = 0; i <= 2; i++) {
    ctx.moveTo(i * 256 + 0.5, 0)
    ctx.lineTo(i * 256 + 0.5, 512)
    ctx.moveTo(0, i * 256 + 0.5)
    ctx.lineTo(512, i * 256 + 0.5)
  }
  ctx.stroke()
  let seed = 314159
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 24; i++) {
    const x = rnd() * 512
    const y = rnd() * 512
    const r = 8 + rnd() * 56
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(8,12,16,${(0.05 + rnd() * 0.1).toFixed(3)})`)
    g.addColorStop(1, 'rgba(8,12,16,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  for (let i = 0; i < 7; i++) {
    ctx.strokeStyle = `rgba(120,134,146,${(0.05 + rnd() * 0.05).toFixed(3)})`
    ctx.lineWidth = 2 + rnd() * 4
    ctx.beginPath()
    const x0 = rnd() * 512
    const y0 = rnd() * 512
    ctx.moveTo(x0, y0)
    ctx.lineTo(x0 + (rnd() - 0.5) * 280, y0 + (rnd() - 0.5) * 280)
    ctx.stroke()
  }
  slabTex = new THREE.CanvasTexture(c)
  slabTex.wrapS = slabTex.wrapT = THREE.RepeatWrapping
  slabTex.colorSpace = THREE.SRGBColorSpace
  return slabTex
}

const berthDecalCache = new Map<string, THREE.CanvasTexture>()
/** 泊位/落位编号贴图：双圈标线 + 编号（透明底，贴地平面；模块级缓存防重复建纹理） */
function getBerthDecalTex(label: string): THREE.CanvasTexture {
  const hit = berthDecalCache.get(label)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 512, 512)
  const cx = 256
  ctx.strokeStyle = '#e8d24a'
  ctx.lineWidth = 12
  ctx.beginPath()
  ctx.arc(cx, cx, 226, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.arc(cx, cx, 150, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([20, 16])
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.arc(cx, cx, 188, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = '#e8d24a'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 118px Arial'
  ctx.fillText(label, cx, cx)
  ctx.font = '34px Arial'
  ctx.fillStyle = '#9fb4c4'
  ctx.fillText('CLIMBER BERTH', cx, cx + 84)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  berthDecalCache.set(label, tex)
  return tex
}

/* ============ 集装箱 ============ */

function Container({
  position,
  rotY = 0,
  color = '#3a5a72',
  h = 0.105,
}: {
  position: [number, number, number]
  rotY?: number
  color?: string
  h?: number
}) {
  const geo = useMemo(() => {
    const s: BoxSpec[] = []
    const L = 0.24
    const W = 0.105
    // 箱体
    s.push({ p: [0, h / 2, 0], s: [L, h, W] })
    // 波纹压条（横向 5 道）
    for (let i = 0; i < 5; i++) {
      s.push({ p: [-L / 2 + 0.028 + i * 0.046, h / 2, W / 2 + 0.002], s: [0.018, h * 0.92, 0.004] })
      s.push({ p: [-L / 2 + 0.028 + i * 0.046, h / 2, -W / 2 - 0.002], s: [0.018, h * 0.92, 0.004] })
    }
    // 角件
    for (const dx of [-L / 2 + 0.012, L / 2 - 0.012])
      for (const dz of [-W / 2 + 0.01, W / 2 - 0.01]) s.push({ p: [dx, h / 2, dz], s: [0.024, h + 0.012, 0.02] })
    return mergedBoxes(s)
  }, [h])
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh geometry={geo} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} color={color} />
      </mesh>
    </group>
  )
}

/* ============ 龙门吊（港口标志性高大剪影） ============ */

function GantryCrane({
  position,
  rotY = 0,
  span = 0.78,
  height = 0.62,
}: {
  position: [number, number, number]
  rotY?: number
  span?: number
  height?: number
}) {
  const legs = useMemo(() => {
    const s: BoxSpec[] = []
    // 4 条 A 形支腿（带斜撑）
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        s.push({ p: [sx * (span / 2), height / 2, sz * 0.16], s: [0.032, height, 0.032], r: [sz * 0.045, 0, -sx * 0.05] })
      }
      // 横向联系梁
      s.push({ p: [sx * (span / 2), height * 0.55, 0], s: [0.026, 0.026, 0.36] })
      s.push({ p: [sx * (span / 2), height * 0.28, 0], s: [0.022, 0.022, 0.32] })
    }
    // 底部横梁（轨行机构）
    for (const sz of [-1, 1]) {
      s.push({ p: [0, 0.035, sz * 0.16], s: [span + 0.12, 0.05, 0.05] })
      // 行走轮
      for (const sx of [-1, 1]) s.push({ p: [sx * (span / 2 + 0.03), 0.018, sz * 0.16], s: [0.055, 0.036, 0.04] })
    }
    return mergedBoxes(s)
  }, [span, height])

  const trolley = useMemo(() => {
    const s: BoxSpec[] = []
    // 吊具小车
    s.push({ p: [0, 0, 0], s: [0.11, 0.05, 0.15] })
    // 吊具（伸缩梁）
    s.push({ p: [0, -0.075, 0], s: [0.2, 0.02, 0.028] })
    s.push({ p: [0, -0.075, 0.062], s: [0.2, 0.02, 0.024] })
    s.push({ p: [0, -0.075, -0.062], s: [0.2, 0.02, 0.024] })
    // 缆绳
    s.push({ p: [-0.035, -0.038, 0.062], s: [0.006, 0.08, 0.006] })
    s.push({ p: [0.035, -0.038, 0.062], s: [0.006, 0.08, 0.006] })
    s.push({ p: [-0.035, -0.038, -0.062], s: [0.006, 0.08, 0.006] })
    s.push({ p: [0.035, -0.038, -0.062], s: [0.006, 0.08, 0.006] })
    return mergedBoxes(s)
  }, [])

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* 支腿 + 轨行机构 */}
      <mesh geometry={legs} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {/* 主梁（桁架） */}
      <group position={[0, height + 0.045, 0]}>
        <TrussBeam length={span + 0.18} height={0.11} width={0.1} segments={5} color="#35455a" />
      </group>
      {/* 主梁上方走道栏杆 */}
      <mesh position={[0, height + 0.12, 0.06]} raycast={() => null}>
        <boxGeometry args={[span + 0.16, 0.012, 0.008]} />
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      {/* 吊具小车（悬于主梁下） */}
      <group position={[span * 0.12, height - 0.02, 0]}>
        <mesh geometry={trolley} raycast={() => null}>
          <meshStandardMaterial {...surface('steelMid')} />
        </mesh>
      </group>
      {/* 驾驶舱 */}
      <mesh position={[span / 2 - 0.06, height - 0.09, 0.12]} raycast={() => null}>
        <boxGeometry args={[0.09, 0.08, 0.075]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh position={[span / 2 - 0.06, height - 0.09, 0.159]} raycast={() => null}>
        <planeGeometry args={[0.075, 0.055]} />
        <meshBasicMaterial color={brightColor('#bfefff', 1.5)} transparent opacity={0.75} />
      </mesh>
      {/* 航灯 */}
      <BlinkDot position={[span / 2 + 0.03, height + 0.14, 0]} color="#ff6a1a" size={0.02} speed={1.8} />
      <BlinkDot position={[-span / 2 - 0.03, height + 0.14, 0]} color="#ff3b30" size={0.02} speed={1.5} />
    </group>
  )
}

/* ============ 客运航站楼 ============ */

function PassengerTerminal({ position, rotY = 0 }: { position: [number, number, number]; rotY?: number }) {
  const body = useMemo(() => {
    const s: BoxSpec[] = []
    // 主楼（长条，两层）
    s.push({ p: [0, 0.115, 0], s: [0.72, 0.22, 0.3] })
    // 二层退台
    s.push({ p: [0, 0.265, -0.03], s: [0.58, 0.09, 0.22] })
    // 屋顶机房
    s.push({ p: [0.16, 0.335, -0.03], s: [0.14, 0.055, 0.14] })
    // 入口雨棚（悬挑）
    s.push({ p: [0, 0.16, 0.21], s: [0.4, 0.025, 0.16] })
    // 雨棚支柱
    for (const dx of [-0.16, 0, 0.16]) s.push({ p: [dx, 0.08, 0.27], s: [0.022, 0.16, 0.022] })
    // 端部塔楼
    s.push({ p: [-0.42, 0.155, 0], s: [0.12, 0.3, 0.24] })
    s.push({ p: [-0.42, 0.335, 0], s: [0.09, 0.06, 0.18] })
    return mergedBoxes(s)
  }, [])

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh geometry={body} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      {/* 玻璃幕墙（双层窗带） */}
      <WindowRow count={12} spacing={0.058} y={0.115} z={0.152} w={0.042} h={0.13} color="#bfefff" opacity={0.82} />
      <WindowRow count={10} spacing={0.055} y={0.265} z={0.082} w={0.038} h={0.055} color="#bfefff" opacity={0.7} />
      <group position={[-0.42, 0, 0]}>
        <WindowRow count={4} spacing={0.03} y={0.155} z={0.122} w={0.022} h={0.2} color="#bfefff" opacity={0.8} />
      </group>
      {/* 登机连廊 ×2（伸向泊位方向 +Z） */}
      {[0.18, -0.1].map((dx, i) => (
        <group key={i} position={[dx, 0.135, 0.32]}>
          <mesh raycast={() => null}>
            <boxGeometry args={[0.075, 0.075, 0.36]} />
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
          {/* 连廊窗带 */}
          <mesh position={[0, 0.012, 0.182]} raycast={() => null}>
            <planeGeometry args={[0.055, 0.035]} />
            <meshBasicMaterial color={brightColor('#bfefff', 1.4)} transparent opacity={0.7} />
          </mesh>
          {/* 连廊支撑柱 */}
          <mesh position={[0, -0.115, 0.3]} raycast={() => null}>
            <boxGeometry args={[0.03, 0.16, 0.03]} />
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
          {/* 廊桥端头（对接舱门） */}
          <mesh position={[0, 0, 0.2]} raycast={() => null}>
            <boxGeometry args={[0.1, 0.1, 0.07]} />
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
        </group>
      ))}
      {/* 屋顶天线 */}
      <AntennaMast position={[0.16, 0.365, -0.03]} height={0.16} dishes={1} color="#8fa0b4" />
      {/* 入口暖光 */}
      <mesh position={[0, 0.168, 0.292]} rotation={[0, 0, 0]} raycast={() => null}>
        <planeGeometry args={[0.36, 0.02]} />
        <meshBasicMaterial color={brightColor('#ffd9a0', 1.6)} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <BlinkDot position={[-0.42, 0.375, 0]} color="#7fe9ff" size={0.024} speed={1.4} />
    </group>
  )
}

/* ============ 货运仓库 ============ */

function Warehouse({ position, rotY = 0, w = 0.46 }: { position: [number, number, number]; rotY?: number; w?: number }) {
  const body = useMemo(() => {
    const s: BoxSpec[] = []
    s.push({ p: [0, 0.095, 0], s: [w, 0.18, 0.28] })
    // 波纹屋顶（微拱）
    s.push({ p: [0, 0.195, 0], s: [w + 0.03, 0.035, 0.3] })
    // 屋脊压条
    s.push({ p: [0, 0.215, 0], s: [w + 0.035, 0.012, 0.03] })
    // 装卸门（凸出）
    s.push({ p: [0, 0.08, 0.152], s: [0.17, 0.15, 0.035] })
    // 侧窗条
    s.push({ p: [w / 2 + 0.002, 0.12, 0], s: [0.004, 0.035, 0.22] })
    return mergedBoxes(s)
  }, [w])
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh geometry={body} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      {/* 装卸门发光条 */}
      <mesh position={[0, 0.16, 0.171]} raycast={() => null}>
        <planeGeometry args={[0.15, 0.012]} />
        <meshBasicMaterial color={brightColor('#7fe9ff', 1.5)} transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* 侧面窗带 */}
      <WindowRow count={4} spacing={0.075} y={0.12} z={0.142} w={0.05} h={0.028} color="#bfefff" opacity={0.65} />
    </group>
  )
}

/* ============ 指挥控制塔 ============ */

function ControlTower({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* 桁架塔身 */}
      <LatticeTower height={0.82} baseR={0.1} topR={0.055} color="#39454f" />
      {/* 控制舱（玻璃八角舱） */}
      <mesh position={[0, 0.87, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.135, 0.115, 0.115, 8]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {/* 玻璃观察带 */}
      <mesh position={[0, 0.885, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.138, 0.138, 0.055, 8, 1, true]} />
        <meshBasicMaterial color={brightColor('#bfefff', 1.6)} transparent opacity={0.6} side={THREE.DoubleSide} />
      </mesh>
      {/* 舱顶平台 */}
      <mesh position={[0, 0.945, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.15, 0.15, 0.022, 8]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {/* 雷达/天线 */}
      <AntennaMast position={[0, 0.955, 0]} height={0.3} dishes={2} color="#8fa0b4" />
      {/* 旋转雷达罩 */}
      <mesh position={[0.12, 0.99, 0]} raycast={() => null}>
        <sphereGeometry args={[0.045, 10, 8]} />
        <meshStandardMaterial {...surface('steelLight')} />
      </mesh>
      {/* 航灯（红白双闪） */}
      <BlinkDot position={[0, 1.115, 0]} color="#ff3b30" size={0.028} speed={2.2} />
      <BlinkDot position={[0.1, 0.945, 0.1]} color="#ffd9a0" size={0.018} speed={1.3} />
    </group>
  )
}

/* ============ 储罐区（卧罐×3 + 球罐） ============ */

function PortTankFarm({ position, rotY = 0 }: { position: [number, number, number]; rotY?: number }) {
  const pipeGeo = useMemo(
    () =>
      mergedRods([
        { from: [-0.3, 0.09, 0.12], to: [0.3, 0.09, 0.12], radius: 0.016 },
        { from: [-0.3, 0.09, -0.12], to: [0.3, 0.09, -0.12], radius: 0.016 },
        { from: [-0.3, 0.09, 0.12], to: [-0.3, 0.09, -0.12], radius: 0.016 },
        { from: [0.3, 0.09, 0.12], to: [0.3, 0.09, -0.12], radius: 0.016 },
        { from: [0, 0.09, 0.12], to: [0, 0.22, 0.12], radius: 0.014 },
      ]),
    [],
  )
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* 卧式储罐 ×3 */}
      {[-0.11, 0, 0.11].map((dz, i) => (
        <group key={i} position={[0, 0, dz]}>
          <mesh position={[0, 0.095, 0]} rotation={[0, 0, Math.PI / 2]} raycast={() => null}>
            <cylinderGeometry args={[0.078, 0.078, 0.5, 12]} />
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
          <mesh position={[0.252, 0.095, 0]} rotation={[0, 0, Math.PI / 2]} raycast={() => null}>
            <sphereGeometry args={[0.078, 10, 8]} />
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
          {/* 警示箍 */}
          <mesh position={[0, 0.095, 0]} rotation={[0, 0, Math.PI / 2]} raycast={() => null}>
            <torusGeometry args={[0.08, 0.008, 6, 16]} />
            <meshStandardMaterial color="#6a5a3a" metalness={0.5} roughness={0.6} />
          </mesh>
        </group>
      ))}
      {/* 球罐 ×1（LPG 式） */}
      <group position={[0.36, 0, -0.05]}>
        <mesh position={[0, 0.185, 0]} raycast={() => null}>
          <sphereGeometry args={[0.105, 14, 10]} />
          <meshStandardMaterial {...surface('steelMid')} />
        </mesh>
        {/* 支腿 */}
        {([0, 1, 2, 3] as const).map((i) => {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4
          return (
            <mesh key={i} position={[Math.cos(a) * 0.075, 0.065, Math.sin(a) * 0.075]} raycast={() => null}>
              <boxGeometry args={[0.022, 0.13, 0.022]} />
              <meshStandardMaterial {...surface('steelDark')} />
            </mesh>
          )
        })}
        <BlinkDot position={[0, 0.3, 0]} color="#ff6a1a" size={0.018} speed={1.7} />
      </group>
      {/* 管网 */}
      <mesh geometry={pipeGeo} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      {/* 消防/警示 */}
      <BlinkDot position={[-0.25, 0.18, 0.12]} color="#ff3b30" size={0.016} speed={2.0} />
    </group>
  )
}

/* ============ 铁路 + 集装箱列车 ============ */

function RailLine({ z }: { z: number }) {
  const railGeo = useMemo(() => {
    const s: BoxSpec[] = []
    // 两条钢轨
    s.push({ p: [0, 0.022, -0.042], s: [2.6, 0.018, 0.012] })
    s.push({ p: [0, 0.022, 0.042], s: [2.6, 0.018, 0.012] })
    // 枕木
    for (let i = 0; i < 32; i++) {
      s.push({ p: [-1.25 + i * 0.081, 0.01, 0], s: [0.018, 0.012, 0.115] })
    }
    return mergedBoxes(s)
  }, [])
  return (
    <mesh geometry={railGeo} position={[0, 0, z]} raycast={() => null}>
      <meshStandardMaterial {...surface('steelDark')} />
    </mesh>
  )
}

function CargoTrain({ position }: { position: [number, number, number] }) {
  const loco = useMemo(() => {
    const s: BoxSpec[] = []
    s.push({ p: [0, 0.062, 0], s: [0.3, 0.1, 0.13] }) // 车身
    s.push({ p: [0.1, 0.145, 0], s: [0.13, 0.075, 0.12] }) // 驾驶室
    s.push({ p: [-0.08, 0.135, 0], s: [0.14, 0.055, 0.11] }) // 机械间
    s.push({ p: [0.175, 0.155, 0], s: [0.015, 0.015, 0.06] }) // 排障器灯
    // 转向架
    for (const dx of [-0.11, 0.11]) s.push({ p: [dx, 0.022, 0], s: [0.075, 0.028, 0.11] })
    return mergedBoxes(s)
  }, [])
  return (
    <group position={position}>
      {/* 机车 */}
      <mesh geometry={loco} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh position={[0.168, 0.145, 0.061]} raycast={() => null}>
        <planeGeometry args={[0.055, 0.045]} />
        <meshBasicMaterial color={brightColor('#bfefff', 1.5)} transparent opacity={0.7} />
      </mesh>
      <BlinkDot position={[0.175, 0.155, 0]} color="#ffd9a0" size={0.012} speed={1.2} />
      {/* 集装箱平车 ×3 */}
      {[1, 2, 3].map((i) => (
        <group key={i} position={[-0.36 * i + 0.02, 0, 0]}>
          {/* 平车底盘 */}
          <mesh position={[0, 0.055, 0]} raycast={() => null}>
            <boxGeometry args={[0.32, 0.035, 0.13]} />
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
          {/* 转向架 */}
          {[-0.11, 0.11].map((dx) => (
            <mesh key={dx} position={[dx, 0.022, 0]} raycast={() => null}>
              <boxGeometry args={[0.065, 0.028, 0.11]} />
              <meshStandardMaterial {...surface('steelDark')} />
            </mesh>
          ))}
          {/* 载箱 */}
          <Container position={[0, 0.073, 0]} color={i % 2 ? '#3a5a72' : '#6a4a32'} h={0.1} />
        </group>
      ))}
    </group>
  )
}

/* ============ 重型运输车（爬行运输车） ============ */

function CrawlerTransporter({ position, rotY = 0 }: { position: [number, number, number]; rotY?: number }) {
  const geo = useMemo(() => {
    const s: BoxSpec[] = []
    // 平台
    s.push({ p: [0, 0.105, 0], s: [0.42, 0.06, 0.24] })
    // 驾驶室
    s.push({ p: [0.185, 0.175, 0], s: [0.1, 0.09, 0.2] })
    // 载货甲板护栏
    for (const sz of [-0.115, 0.115]) s.push({ p: [-0.06, 0.155, sz], s: [0.3, 0.035, 0.014] })
    // 履带 ×2
    for (const sz of [-0.155, 0.155]) {
      s.push({ p: [0, 0.045, sz], s: [0.44, 0.075, 0.06] })
      // 负重轮
      for (let i = 0; i < 5; i++) s.push({ p: [-0.17 + i * 0.085, 0.045, sz * 1.02], s: [0.055, 0.055, 0.025] })
    }
    return mergedBoxes(s)
  }, [])
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh geometry={geo} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh position={[0.238, 0.175, 0]} raycast={() => null}>
        <planeGeometry args={[0.02, 0.055]} />
        <meshBasicMaterial color={brightColor('#bfefff', 1.4)} transparent opacity={0.65} />
      </mesh>
      <BlinkDot position={[0.185, 0.225, 0]} color="#ff6a1a" size={0.014} speed={1.9} />
    </group>
  )
}

/* ============ 维修车间 ============ */

function Workshop({ position, rotY = 0 }: { position: [number, number, number]; rotY?: number }) {
  const body = useMemo(() => {
    const s: BoxSpec[] = []
    s.push({ p: [0, 0.11, 0], s: [0.38, 0.21, 0.3] })
    s.push({ p: [0, 0.235, 0], s: [0.4, 0.035, 0.32] })
    // 开敞大门（凸出门框）
    s.push({ p: [0, 0.1, 0.162], s: [0.2, 0.19, 0.03] })
    s.push({ p: [0, 0.205, 0.162], s: [0.24, 0.03, 0.035] })
    // 侧窗条
    s.push({ p: [0.192, 0.13, 0], s: [0.004, 0.04, 0.24] })
    return mergedBoxes(s)
  }, [])
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh geometry={body} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      {/* 大门内暖光 */}
      <mesh position={[0, 0.1, 0.178]} raycast={() => null}>
        <planeGeometry args={[0.185, 0.175]} />
        <meshBasicMaterial color={brightColor('#ffd9a0', 1.3)} transparent opacity={0.28} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* 内部行车（横梁） */}
      <mesh position={[0, 0.185, 0]} raycast={() => null}>
        <boxGeometry args={[0.32, 0.018, 0.028]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <WindowRow count={5} spacing={0.072} y={0.13} z={0.152} w={0.045} h={0.03} color="#bfefff" opacity={0.7} />
      {/* 屋顶排气墩 */}
      {[-0.1, 0.02, 0.14].map((dx, i) => (
        <mesh key={i} position={[dx, 0.265, -0.06]} raycast={() => null}>
          <boxGeometry args={[0.055, 0.035, 0.08]} />
          <meshStandardMaterial {...surface('steelDark')} />
        </mesh>
      ))}
    </group>
  )
}

/* ============ 泊位岸线（弧形护岸 + 泊位标线） ============ */

function BerthQuay() {
  const quayGeo = useMemo(() => {
    const s: BoxSpec[] = []
    // 弧形护岸（12 段折线近似）
    const R = 0.92
    for (let i = 0; i < 12; i++) {
      const a = -0.75 + (i / 11) * 1.5 // 约 86° 弧
      const x = Math.cos(a + Math.PI / 2) * R
      const z = Math.sin(a + Math.PI / 2) * R + 0.15
      s.push({ p: [x, 0.055, z], s: [0.26, 0.11, 0.075], r: [0, -a - Math.PI / 2, 0] })
    }
    return mergedBoxes(s)
  }, [])
  const markGeo = useMemo(() => {
    const s: BoxSpec[] = []
    // 泊位标线（3 个泊位）
    for (let i = 0; i < 3; i++) {
      const x = -0.5 + i * 0.5
      s.push({ p: [x, 0.012, 0.78], s: [0.028, 0.008, 0.3] })
      s.push({ p: [x, 0.012, 0.63], s: [0.18, 0.008, 0.022] })
    }
    return mergedBoxes(s)
  }, [])
  return (
    <group name="port-berth-quay">
      {/* 护岸 */}
      <mesh geometry={quayGeo} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {/* 护岸警示带 */}
      <mesh position={[0, 0.115, 0.88]} raycast={() => null}>
        <boxGeometry args={[1.7, 0.016, 0.05]} />
        <meshStandardMaterial map={getHazardTex()} roughness={0.78} metalness={0.12} />
      </mesh>
      {/* 泊位标线（发光） */}
      <mesh geometry={markGeo} raycast={() => null}>
        <meshBasicMaterial color={brightColor('#7fe9ff', 1.6)} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* 爬升器泊位剪影 ×2（系泊的方舱） */}
      {[-0.28, 0.28].map((x, i) => (
        <group key={i} position={[x, 0, 0.82]}>
          <mesh position={[0, 0.065, 0]} raycast={() => null}>
            <boxGeometry args={[0.16, 0.12, 0.1]} />
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
          <mesh position={[0, 0.135, 0]} raycast={() => null}>
            <boxGeometry args={[0.12, 0.025, 0.08]} />
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
          {/* 舷窗 */}
          <mesh position={[0, 0.075, 0.051]} raycast={() => null}>
            <planeGeometry args={[0.1, 0.03]} />
            <meshBasicMaterial color={brightColor('#bfefff', 1.5)} transparent opacity={0.65} />
          </mesh>
          <BlinkDot position={[0, 0.155, 0]} color="#7fe9ff" size={0.014} speed={1.5 + i * 0.3} />
        </group>
      ))}
      {/* 系缆桩 */}
      {[-0.55, -0.2, 0.2, 0.55].map((x, i) => (
        <mesh key={i} position={[x, 0.06, 0.66]} raycast={() => null}>
          <cylinderGeometry args={[0.018, 0.022, 0.075, 8]} />
          <meshStandardMaterial {...surface('steelDark')} />
        </mesh>
      ))}
    </group>
  )
}

/* ============ 泊位舷梯 + 护栏（登船仪式感） ============ */

/** 舷梯：泊位方舱前的五级踏步 + 双侧扶手（贴地，纯视觉） */
function BerthGangway({ x }: { x: number }) {
  const geo = useMemo(() => {
    const s: BoxSpec[] = []
    // 五级踏步（自 apron y0.02 升至泊位甲板 y0.1）
    for (let i = 0; i < 5; i++) {
      const z = 0.76 - i * 0.03
      const y = 0.024 + (4 - i) * 0.018
      s.push({ p: [0, y, z], s: [0.1, 0.014, 0.026] })
    }
    // 双侧扶手（斜置横杆 + 立柱）
    for (const sx of [-0.055, 0.055]) {
      s.push({ p: [sx, 0.085, 0.685], s: [0.008, 0.008, 0.17], r: [-0.42, 0, 0] })
      for (const sz of [0.62, 0.75]) s.push({ p: [sx, 0.05, sz], s: [0.007, 0.09, 0.007] })
    }
    return mergedBoxes(s)
  }, [])
  return (
    <group position={[x, 0, 0]}>
      <mesh geometry={geo} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      {/* 踏步端头警示条 */}
      <mesh position={[0, 0.112, 0.762]} raycast={() => null}>
        <boxGeometry args={[0.09, 0.008, 0.018]} />
        <meshStandardMaterial map={getHazardTex()} roughness={0.8} />
      </mesh>
    </group>
  )
}

/** 岸线护栏：泊位两侧双横杆立柱段（剪影级） */
function QuayRailing({ x0, x1 }: { x0: number; x1: number }) {
  const geo = useMemo(() => {
    const s: BoxSpec[] = []
    const len = x1 - x0
    const cx = (x0 + x1) / 2
    s.push({ p: [cx, 0.095, 0], s: [len, 0.008, 0.01] })
    s.push({ p: [cx, 0.068, 0], s: [len, 0.006, 0.008] })
    const posts = Math.max(2, Math.round(len / 0.09))
    for (let i = 0; i <= posts; i++) {
      s.push({ p: [x0 + (i / posts) * len, 0.055, 0], s: [0.008, 0.09, 0.008] })
    }
    return mergedBoxes(s)
  }, [x0, x1])
  return (
    <group position={[0, 0, 0.9]}>
      <mesh geometry={geo} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
    </group>
  )
}

/* ============ 泛光灯塔（宏观夜景：emissive 灯头 + 假光锥，不加真实光源） ============ */

function PortFloodTower({ position, rotY = 0 }: { position: [number, number, number]; rotY?: number }) {
  const beamMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffe9c8',
        transparent: true,
        opacity: 0.1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  )
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* 配重基座 + 警示条 */}
      <mesh position={[0, 0.02, 0]} raycast={() => null}>
        <boxGeometry args={[0.075, 0.03, 0.075]} />
        <meshStandardMaterial map={getHazardTex()} roughness={0.8} metalness={0.1} />
      </mesh>
      {/* 杆身（两段） */}
      <mesh position={[0, 0.19, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.008, 0.014, 0.34, 6]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh position={[0, 0.42, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.006, 0.008, 0.14, 6]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {/* 灯头横臂 + 双灯面板 */}
      <mesh position={[0, 0.5, -0.02]} raycast={() => null}>
        <boxGeometry args={[0.11, 0.026, 0.02]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {[-0.036, 0.036].map((dx) => (
        <mesh key={dx} position={[dx, 0.5, -0.034]} raycast={() => null}>
          <planeGeometry args={[0.032, 0.02]} />
          <meshBasicMaterial color="#ffe9c0" toneMapped={false} />
        </mesh>
      ))}
      {/* 假光锥（夜景泛光氛围） */}
      {[-0.036, 0.036].map((dx) => (
        <mesh
          key={dx}
          position={[dx, 0.42, -0.06]}
          rotation={[0.5, 0, 0]}
          raycast={() => null}
        >
          <coneGeometry args={[0.045, 0.22, 10, 1, true]} />
          <primitive object={beamMat} attach="material" />
        </mesh>
      ))}
      {/* 顶部航标 */}
      <mesh position={[0, 0.51, 0]} raycast={() => null}>
        <sphereGeometry args={[0.007, 6, 6]} />
        <meshBasicMaterial color="#ff3b30" />
      </mesh>
    </group>
  )
}

/* ============ 主组件：港口建筑集群 ============ */

export default function ElevatorPort() {
  /* 港区铺装 */
  const apron = useMemo(() => {
    const s: BoxSpec[] = []
    // 滑行道标线块（黄色虚线段）
    for (let i = 0; i < 14; i++) {
      s.push({ p: [-1.2 + i * 0.185, 0.012, -0.28], s: [0.11, 0.006, 0.02] })
    }
    return mergedBoxes(s)
  }, [])
  /* 混凝土板块铺装（板缝贴图，一整张贴图 = 2.0 局部单位） */
  const slabMat = useMemo(() => {
    const tex = getSlabTex()
    tex.repeat.set(1.45, 1.15)
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0.1 })
  }, [])
  /* 仓库装卸位沿警示带纹理（沿长度 6 组斜纹） */
  const dockTex = useMemo(() => {
    const t = getHazardTex().clone()
    t.needsUpdate = true
    t.repeat.set(2, 1)
    return t
  }, [])

  return (
    <group name="elevator-port">
      {/* ===== 港区铺装（混凝土板块停机坪：拼缝 + 污渍） ===== */}
      <mesh name="ep-apron" position={[0, 0.008, 0]} raycast={() => null}>
        <boxGeometry args={[2.9, 0.016, 2.3]} />
        <meshStandardMaterial {...slabMat} />
      </mesh>
      {/* 铺装边缘警示线 */}
      <mesh position={[0, 0.018, 0]} raycast={() => null}>
        <boxGeometry args={[2.92, 0.012, 2.32]} />
        <meshStandardMaterial map={getHazardTex()} roughness={0.8} metalness={0.12} wireframe={false} transparent opacity={0.0} />
      </mesh>
      <mesh geometry={apron} raycast={() => null}>
        <meshBasicMaterial color={brightColor('#c9a23a', 1.2)} transparent opacity={0.6} />
      </mesh>
      {/* 边缘警示条（4 边） */}
      {[
        { p: [0, 0.02, 1.165] as [number, number, number], s: [2.92, 0.018, 0.05] as [number, number, number] },
        { p: [0, 0.02, -1.165] as [number, number, number], s: [2.92, 0.018, 0.05] as [number, number, number] },
        { p: [1.465, 0.02, 0] as [number, number, number], s: [0.05, 0.018, 2.32] as [number, number, number] },
        { p: [-1.465, 0.02, 0] as [number, number, number], s: [0.05, 0.018, 2.32] as [number, number, number] },
      ].map((e, i) => (
        <mesh key={i} position={e.p} raycast={() => null}>
          <boxGeometry args={e.s} />
          <meshStandardMaterial map={getHazardTex()} roughness={0.78} metalness={0.12} />
        </mesh>
      ))}

      {/* ===== 客运航站楼（北侧） ===== */}
      <PassengerTerminal position={[-0.15, 0, -0.82]} rotY={0.08} />

      {/* ===== 泊位岸线（南侧） ===== */}
      <BerthQuay />
      {/* 泊位编号环 + 舷梯 + 岸线护栏（登船仪式感；爬升器方舱停在编号环上）。
          组名 ep-enhance-v2 供验收脚本做改前/改后现场切换 */}
      <group name="ep-enhance-v2">
        {[
          { x: -0.28, label: 'E-01' },
          { x: 0.28, label: 'E-02' },
        ].map((b) => (
          <group key={b.label}>
            <mesh position={[b.x, 0.021, 0.82]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
              <planeGeometry args={[0.3, 0.3]} />
              <meshBasicMaterial
                map={getBerthDecalTex(b.label)}
                transparent
                opacity={0.85}
                toneMapped={false}
                depthWrite={false}
                polygonOffset
                polygonOffsetFactor={-2}
              />
            </mesh>
            <BerthGangway x={b.x} />
          </group>
        ))}
        <QuayRailing x0={-0.85} x1={-0.42} />
        <QuayRailing x0={0.42} x1={0.85} />
      </group>

      {/* ===== 货运区：仓库 + 集装箱 + 龙门吊（东侧） ===== */}
      <Warehouse position={[0.72, 0, -0.52]} rotY={-0.12} w={0.42} />
      <Warehouse position={[0.72, 0, -0.1]} rotY={-0.12} w={0.38} />
      <Warehouse position={[0.72, 0, 0.3]} rotY={-0.12} w={0.36} />
      {/* 集装箱堆场（3 行） */}
      {[0, 1, 2].map((row) =>
        [0, 1, 2, 3].map((col) => (
          <Container
            key={`${row}-${col}`}
            position={[1.22 + row * 0.135, col > 1 ? 0.108 : 0.008, -0.62 + col * 0.28]}
            rotY={Math.PI / 2 + (col % 2 ? 0.06 : -0.04)}
            color={['#3a5a72', '#6a4a32', '#3a6a52', '#5a4a6a'][(row + col) % 4]}
            h={col > 1 ? 0.095 : 0.105}
          />
        )),
      )}
      {/* 龙门吊 ×2（跨堆场） */}
      <GantryCrane position={[1.28, 0, -0.62]} rotY={Math.PI / 2} span={0.85} height={0.66} />
      <GantryCrane position={[1.28, 0, 0.32]} rotY={Math.PI / 2} span={0.85} height={0.6} />

      {/* 泛光灯塔 ×2 + 仓库装卸位道具（组名 ep-enhance-v2-b，同验收切换用） */}
      <group name="ep-enhance-v2-b">
        <PortFloodTower position={[-0.62, 0, 0.05]} rotY={2.1} />
        <PortFloodTower position={[1.05, 0, -0.85]} rotY={-2.6} />
        {/* 仓库装卸位：码头沿警示带 + 南侧补充货箱堆 ×3 */}
        <mesh position={[1.12, 0.02, 0.17]} rotation={[0, Math.PI / 2, 0]} raycast={() => null}>
          <boxGeometry args={[0.34, 0.016, 0.02]} />
          <meshStandardMaterial map={dockTex} roughness={0.8} metalness={0.12} />
        </mesh>
        <Container position={[1.02, 0.008, -0.46]} rotY={Math.PI / 2} color="#3a5a72" h={0.1} />
        <Container position={[1.02, 0.108, -0.46]} rotY={Math.PI / 2 + 0.04} color="#6a4a32" h={0.095} />
        <Container position={[1.02, 0.008, -0.7]} rotY={Math.PI / 2 - 0.05} color="#3a6a52" h={0.1} />
      </group>

      {/* ===== 指挥控制塔（西北） ===== */}
      <ControlTower position={[-0.98, 0, 0.32]} />

      {/* ===== 储罐区（西南） ===== */}
      <PortTankFarm position={[-0.88, 0, -0.78]} rotY={0.25} />

      {/* ===== 铁路双轨 + 集装箱列车 ===== */}
      <RailLine z={-0.28} />
      <RailLine z={-0.14} />
      <CargoTrain position={[-0.25, 0, -0.21]} />

      {/* ===== 车辆调度场（东南） ===== */}
      <mesh position={[0.92, 0.022, 0.72]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[0.85, 0.55]} />
        <meshStandardMaterial {...surface('paintDark', { roughness: 0.9, metalness: 0.08 })} />
      </mesh>
      <CrawlerTransporter position={[0.82, 0.022, 0.68]} rotY={-0.3} />
      {/* 卡车 ×2 */}
      {[
        { p: [1.18, 0.022, 0.82] as [number, number, number], r: 0.5 },
        { p: [1.02, 0.022, 0.52] as [number, number, number], r: -1.1 },
      ].map((t, i) => (
        <group key={i} position={t.p} rotation={[0, t.r, 0]}>
          <mesh raycast={() => null}>
            <boxGeometry args={[0.17, 0.024, 0.062]} />
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
          <mesh position={[0.055, 0.035, 0]} raycast={() => null}>
            <boxGeometry args={[0.05, 0.032, 0.058]} />
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
          <mesh position={[-0.035, 0.032, 0]} raycast={() => null}>
            <boxGeometry args={[0.1, 0.028, 0.062]} />
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
        </group>
      ))}

      {/* ===== 维修车间（中南） ===== */}
      <Workshop position={[0.08, 0, 0.48]} rotY={Math.PI} />

      {/* ===== 成品道具接入（Poly Haven/OGA，2026-10-31 批次；局部边界防 suspend 冒泡挂起整树） ===== */}
      <Suspense fallback={null}>
        <PortProps />
      </Suspense>

      {/* ===== 基础设施：管网 + 灯光 ===== */}
      {/* 主管廊（南北向） */}
      <mesh geometry={useMemo(() => mergedRods([
        { from: [-1.3, 0.045, -1.0], to: [-1.3, 0.045, 1.0], radius: 0.018 },
        { from: [-1.22, 0.045, -1.0], to: [-1.22, 0.045, 1.0], radius: 0.014 },
        { from: [-1.3, 0.045, -1.0], to: [-0.88, 0.045, -0.78], radius: 0.014 },
      ]), [])} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      {/* 照明灯杆 ×5 */}
      {[
        [-1.25, 0.9],
        [-1.25, -0.95],
        [0.5, 1.02],
        [1.38, -1.02],
        [0.2, -1.02],
      ].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.36, 0]} raycast={() => null}>
            <cylinderGeometry args={[0.014, 0.02, 0.72, 8]} />
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
          {/* 灯臂 + 灯头 */}
          <mesh position={[0.06, 0.71, 0]} raycast={() => null}>
            <boxGeometry args={[0.13, 0.014, 0.014]} />
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
          <mesh position={[0.115, 0.7, 0]} raycast={() => null}>
            <boxGeometry args={[0.032, 0.016, 0.045]} />
            <meshBasicMaterial color={brightColor('#ffd9a0', 1.8)} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <BlinkDot position={[0, 0.74, 0]} color="#ff6a1a" size={0.012} speed={0} />
        </group>
      ))}
      {/* 港区发光标识（入口光环） */}
      <group position={[-1.15, 0, 0.05]}>
        <GlowRing radius={0.22} tube={0.014} color="#35e0ff" y={0.03} opacity={0.5} />
      </group>
      {/* 城市灯点（港区夜光氛围） */}
      <CityLights count={40} radius={1.42} yMin={0.02} yMax={0.16} color="#ffd9a0" size={0.045} />
      {/* 信标 */}
      <BlinkDot position={[0, 0.42, -1.12]} color="#ff6a1a" size={0.024} speed={1.8} />
      <BlinkDot position={[1.42, 0.32, 1.08]} color="#ff3b30" size={0.02} speed={2.1} />
    </group>
  )
}
