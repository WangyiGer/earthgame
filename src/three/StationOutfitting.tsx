import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { STATION_RING } from '../game/stationLayout'
import { collisionRegistry } from './collisionRegistry'
import { useDisposeOnUnmount } from './useDisposeOnUnmount'
import { ASTRO, CapsulePod, RBox, frosted, mergedRBoxes, resin } from './station/StationAstroneerKit'
import { registerAimTarget } from './facility/aimTargetRegistry'
import { STATION_EXERCISE_KEY, STATION_GALLEY_KEY, STATION_SLEEP_POD_KEY } from './aimStaticTargets'

/**
 * 站内装具层（§203 电影级密度改造 · 自适应墙面版）
 * ================================================================
 * 官方美术口径（gcores 独家揭秘《流浪地球2》美术设定·月球/空间站篇）：
 *   「陈设方面则将场景密度做到最大化来着重表现生活感」「整体以写实为主」。
 * 电影基准帧（qq-elev-54 EMU 舱 / we2-film-stills/10 气闸）+ 真实 ISS 内部调研：
 *   ① 机柜墙（ISPR 标准机柜：抽屉/格栅/标签/琥珀状态灯）② 蓝色 IVA 扶手（SSP50008 蓝阳极氧化）
 *   ③ 软储物包 ④ 成束管线 + 垂落电缆 ⑤ 可见灯带（光要有来源）
 *   ⑥ 生活分区（休眠舱 / 锻炼角 / 就餐角——电影新增「食堂」与天宫六分区的缩影）。
 *
 * 几何真值（.tmp/scan-walls.mjs 对 SM_StationInterior.glb 顶点扫描，2026-11-21）：
 *   - 环廊外筒壁内表面 r≈6.92（布局常量的 7.43 是理想化假设），白甲板列呈
 *     「凸板 6.92 / 板间凹槽 7.38~7.53」的 2° 周期；本模块烘焙 RING_FACE 逐角度贴装，
 *     机柜/扶手/线缆随板列起伏 → 凹槽自然读作「设备湾」，凸板读作挂装面。
 *   - 到站厅主厅（x≥1.80）两侧是 |z|=1.92 直墙（§CL 射线复核；hallWallZ 的蜂腰只是 1.54 门洞段
 *     的行走域收口，不是几何墙）—— 厅内贴装一律按 HALL_WALL_Z / HALL_FLOOR 实景口径。
 *   - 已知债：STATION_HALL 行走域 |z|≤1.56 与蜂腰墙（1.18~1.39）不一致，玩家贴墙行走
 *     会视觉穿墙/穿柜 —— 域改分段属碰撞语义变更，遗留下一轮（详见 PROGRESS §203）。
 *
 * 纪律（与 ArkUpgrade 同款）：
 *   - 红线 4：机柜/储物/扶手/线缆全部 InstancedMesh（约 6 draw call）；
 *   - mulberry32 固定种子 → 布局确定 → e2e 截图可复现；
 *   - 全部 raycast 关闭、不注册碰撞（环廊贴装整体在行走域 rOut 6.98 的墙侧；
 *     休眠舱/锻炼角两个「生活岛」例外，注册碰撞，域内实体口径同 EMU 龛）；
 *   - 暗舱签名保护：自发光仅小面积暖橙与低亮度灯带，机柜贴图无青蓝像素
 *     （station-cine cyn<3.0 门限 2.93 近饱和），灰阶深色为主（gry<45），灯带面积极小。
 */

const RAYCAST_OFF = () => null

/** 固定种子伪随机（确定性纪律） */
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = Math.imul(t ^ (t >>> 7), 61 | t) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 布局填充器：useLayoutEffect 里逐实例 setMatrixAt + setColorAt（幂等，StrictMode 双跑安全） */
function useLayout(
  ref: React.RefObject<THREE.InstancedMesh | null>,
  count: number,
  build: (d: THREE.Object3D, c: THREE.Color, rnd: () => number, i: number) => void,
  seed = 411,
) {
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const d = new THREE.Object3D()
    const c = new THREE.Color()
    const rnd = mulberry32(seed + count)
    for (let i = 0; i < count; i++) {
      d.position.set(0, 0, 0)
      d.rotation.set(0, 0, 0)
      d.quaternion.identity()
      d.scale.set(1, 1, 1)
      build(d, c, rnd, i)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
      m.setColorAt(i, c)
    }
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [ref, count, build, seed])
}

// ---------------------------------------------------------------------------
// 墙面真值：环廊逐 2° 内表面半径（顶点扫描烘焙，null 桶已按邻值填 6.92）
// ---------------------------------------------------------------------------

const RING_FACE: number[] = [
  6.92, 7.42, 6.92, 6.97, 6.92, 6.92, 6.92, 6.92, 7.38, 6.92, 7.53, 6.92, 7.01, 6.92, 6.9, 6.91, 6.9, 6.92, 6.97,
  6.92, 6.92, 6.92, 6.92, 7.38, 6.92, 7.53, 6.92, 7.46, 6.92, 7.42, 6.92, 7.37, 6.92, 6.92, 6.95, 6.92, 6.92, 6.92,
  7.38, 6.92, 7.53, 6.92, 7.01, 6.92, 6.91, 6.91, 6.91, 6.92, 6.97, 6.92, 6.92, 6.92, 6.92, 7.38, 6.92, 7.53, 6.92,
  7.46, 6.92, 7.42, 6.92, 7.42, 6.92, 6.97, 6.92, 6.92, 6.92, 6.92, 7.38, 6.92, 7.53, 6.92, 7.01, 6.92, 6.91, 6.91,
  6.91, 6.92, 6.92, 6.95, 6.92, 6.92, 6.92, 7.38, 6.92, 7.53, 6.92, 7.29, 6.92, 7.25, 6.92, 7.25, 6.92, 6.97, 6.92,
  6.92, 6.92, 6.92, 7.38, 6.92, 7.53, 6.92, 7.01, 6.92, 6.91, 6.91, 6.91, 6.92, 6.97, 6.92, 6.92, 6.92, 6.92, 7.38,
  6.92, 7.53, 6.92, 7.46, 6.92, 7.42, 6.92, 7.42, 6.92, 6.92, 6.95, 6.92, 6.92, 6.92, 7.38, 6.92, 7.53, 6.92, 7.01,
  6.92, 6.91, 6.91, 6.91, 6.92, 6.97, 6.92, 6.92, 6.92, 6.92, 7.38, 6.92, 7.53, 6.92, 7.46, 6.92, 7.42, 6.92, 7.37,
  6.92, 6.97, 6.92, 6.92, 6.92, 6.92, 7.38, 6.92, 7.53, 6.92, 7.01, 6.92, 6.91, 6.91, 6.91, 6.92, 6.92, 6.95, 6.92,
  6.92, 6.92, 7.38, 6.92, 7.53, 6.92, 7.25, 6.92, 7.25,
]
/** 某角度（deg）的外筒壁内表面半径 */
function ringFace(deg: number): number {
  const d = ((Math.round(deg) % 360) + 360) % 360
  return RING_FACE[Math.floor(d / 2) % 180]
}

/** 到站厅侧墙控制点（顶点扫描，|z| 内表面；蜂腰 x1.25~2.75 ±1.18~1.39） */
/** §245 墙线已收归 `stationLayout.hallWallZ`（域判定与贴墙槽位同源，避免两套口径） */
// §CL 站内实景复核（对 SM_StationInterior.glb 逐轴射线，2026-12-21）：
//   到站厅主厅（x≥1.80）两侧是 |z|=1.92 的直墙（WhiteArmor 内表面），地板面 y=FLOOR_TOP=0.15。
//   hallWallZ 的「蜂腰」（1.18~1.39）只是 1.54 门洞段的行走域收口（credibility 测试锁定），
//   不是几何墙 —— 旧版把机柜/扶手/线缆/就餐角按蜂腰贴墙，全部悬在厅中、且 y 从 0 起算埋进
//   地板（就餐角整张桌子在地下 → §CC 的「galley 只剩水壶」）。厅内侧一律改按实景墙线贴装。

// ---------------------------------------------------------------------------
// 贴装槽位
// ---------------------------------------------------------------------------

/** 环形避让区（deg）：EMU 陈列龛 ±10°，UNITY/ZARYA 铭牌 ±4°，月球门 ±8°；
 *  P1-1 两舱门洞 ±12°（控制舱 120° / 泊位舱 240°），机柜/扶手/线缆不进舱门廊口 */
const RING_BLOCKED: [number, number][] = [
  [20, 40], [80, 100], [140, 160], [200, 220], [260, 280], [320, 340],
  [17, 25], [167, 188],
  [108, 132], [228, 252],
]
const blockedRing = (deg: number) => RING_BLOCKED.some(([a, b]) => deg >= a && b >= deg)

interface WallSlot {
  x: number
  z: number
  /** 正面(+Z)朝向的 rotY */
  rotY: number
  /** 该槽位的墙面内表面半径（环廊用，厅内不用） */
  face: number
}

/** 到站厅 · 实景侧墙内表面 |z| 与地板面（§CL 射线实测；见文件头） */
const HALL_WALL_Z = 1.92
const HALL_FLOOR = 0.15
/** 到站厅 · 挂在实墙上的装具离墙半厚（机柜深 0.09 → 中心 1.92−0.05=1.87，留 5mm 缝） */
const HALL_WALL_MOUNT = HALL_WALL_Z - 0.05
/** 到站厅 · 机柜列 x 位：-Z 侧连续 8 位（0.155 步进，读作整面设备墙） */
const HALL_RACKS_NZ = [1.88, 2.035, 2.19, 2.345, 2.5, 2.655, 2.81, 2.965]
/** +Z 侧让出就餐角（1.87~2.23）、候乘座椅（2.48~2.78）后各补 1 位 */
const HALL_RACKS_PZ = [2.36, 2.92]

/** 机柜位：环廊外筒壁一圈（随板列/凹槽起伏）+ 到站厅蜂腰墙 */
const RACK_SLOTS: WallSlot[] = (() => {
  const slots: WallSlot[] = []
  for (let deg = 0; deg < 360; deg += 2) {
    if (blockedRing(deg)) continue
    const face = ringFace(deg)
    const r = face - 0.065
    const a = (deg * Math.PI) / 180
    const x = STATION_RING.cx + r * Math.cos(a)
    const z = STATION_RING.cz + r * Math.sin(a)
    slots.push({ x, z, rotY: Math.atan2(STATION_RING.cx - x, STATION_RING.cz - z), face })
  }
  // 到站厅 ±Z 实墙（§CL：|z|=1.92 直墙，不再按蜂腰墙）
  for (const x of HALL_RACKS_PZ) {
    slots.push({ x, z: HALL_WALL_MOUNT, rotY: Math.PI, face: 0 })
  }
  for (const x of HALL_RACKS_NZ) {
    slots.push({ x, z: -HALL_WALL_MOUNT, rotY: 0, face: 0 })
  }
  return slots
})()

/** 扶手位：环廊外筒侧（随墙面起伏）+ 回廊玻璃侧 + 到站厅两侧实墙（§CL：扶手高度 0.62，墙面 1.87） */
const RAIL_SLOTS: { x: number; z: number; tangent: [number, number]; y?: number }[] = (() => {
  const slots: { x: number; z: number; tangent: [number, number]; y?: number }[] = []
  for (let deg = 0; deg < 360; deg += 2) {
    if (blockedRing(deg)) continue
    const r = ringFace(deg) - 0.095
    const a = (deg * Math.PI) / 180
    slots.push({
      x: STATION_RING.cx + r * Math.cos(a),
      z: STATION_RING.cz + r * Math.sin(a),
      tangent: [-Math.sin(a), Math.cos(a)],
    })
  }
  for (let deg = 0; deg < 360; deg += 4) {
    const a = (deg * Math.PI) / 180
    slots.push({
      x: STATION_RING.cx + 3.86 * Math.cos(a),
      z: STATION_RING.cz + 3.86 * Math.sin(a),
      tangent: [-Math.sin(a), Math.cos(a)],
    })
  }
  for (let i = 0; i < 5; i++) {
    const x = 1.88 + i * 0.26
    slots.push({ x, z: HALL_WALL_MOUNT, tangent: [1, 0], y: 0.62 })
    slots.push({ x, z: -HALL_WALL_MOUNT, tangent: [1, 0], y: 0.62 })
  }
  return slots
})()

// ---------------------------------------------------------------------------
// 贴图：机柜正面（ISPR 风格：抽屉列阵/通风栅/标签/琥珀状态灯——无青蓝像素，护 cyn 门限）
// ---------------------------------------------------------------------------

function makeRackFrontTexture(): THREE.CanvasTexture {
  // 本轮站内精修：旧的「暖白抽屉阵 + 蜜黄格栅 + 高饱和橙条」在环廊整面墙铺开读作米色积木墙，
  // 改成冷钢灰机柜（与原片舱壁同色域）：浅钢灰面板 + 石墨格栅 + 低饱和橙标 + 琥珀状态灯。
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 384
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 0, 384)
  g.addColorStop(0, '#c3cad1')
  g.addColorStop(1, '#aab3bb')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 384)
  ctx.strokeStyle = '#7f8992'
  ctx.lineWidth = 6
  ctx.strokeRect(3, 3, 250, 378)
  const rnd = mulberry32(1972)
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 4; col++) {
      const px = 10 + col * 60
      const py = 10 + row * 74
      ctx.fillStyle = '#cfd5db'
      ctx.fillRect(px, py, 54, 66)
      ctx.strokeStyle = '#8e98a1'
      ctx.lineWidth = 2
      ctx.strokeRect(px + 1, py + 1, 52, 64)
      const r = rnd()
      if (r < 0.4) {
        // 拉手槽
        ctx.fillStyle = '#79838c'
        ctx.fillRect(px + 14, py + 50, 26, 7)
        ctx.strokeStyle = '#67717a'
        ctx.lineWidth = 1
        ctx.strokeRect(px + 14, py + 50, 26, 7)
      } else if (r < 0.62) {
        // 通风格栅
        ctx.fillStyle = '#6f7982'
        for (let v = 0; v < 4; v++) ctx.fillRect(px + 8, py + 44 + v * 5, 38, 2.5)
      } else if (r < 0.82) {
        // 标签条 + 状态灯（低饱和橙标）
        ctx.fillStyle = '#b9c1c8'
        ctx.fillRect(px + 7, py + 8, 40, 9)
        ctx.fillStyle = '#b8632f'
        ctx.fillRect(px + 10, py + 11, 18 + rnd() * 10, 3)
        ctx.fillStyle = '#d9a84a'
        ctx.fillRect(px + 10, py + 52, 5, 5)
      } else {
        // 小屏（暖白读数，不引入青蓝像素）
        ctx.fillStyle = '#101c26'
        ctx.fillRect(px + 6, py + 8, 42, 30)
        ctx.fillStyle = '#d8b676'
        for (let l = 0; l < 4; l++) ctx.fillRect(px + 9, py + 13 + l * 6, 12 + rnd() * 24, 2)
      }
      ctx.fillStyle = rnd() < 0.7 ? '#d9a84a' : '#87919a'
      ctx.beginPath()
      ctx.arc(px + 47, py + 12, 2.4, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  // 底部警示带：灰底 + 低饱和橙斜纹（旧版亮橙大条去掉）
  ctx.save()
  ctx.beginPath()
  ctx.rect(10, 360, 236, 14)
  ctx.clip()
  ctx.fillStyle = '#8f989f'
  ctx.fillRect(10, 360, 236, 14)
  ctx.fillStyle = '#b8632f'
  for (let i = -2; i < 16; i++) {
    ctx.save()
    ctx.translate(10 + i * 18, 360)
    ctx.transform(1, 0, -0.5, 1, 0, 0)
    ctx.fillRect(0, 0, 7, 14)
    ctx.restore()
  }
  ctx.restore()
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** 生活分区小铭牌（休眠舱/锻炼角/就餐角） */
function makeZonePlateTexture(title: string, sub: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 96
  const ctx = c.getContext('2d')!
  ctx.fillStyle = ASTRO.navy
  ctx.fillRect(0, 0, 256, 96)
  ctx.strokeStyle = '#ffb545'
  ctx.lineWidth = 5
  ctx.strokeRect(6, 6, 244, 84)
  ctx.fillStyle = '#ffb545'
  ctx.font = 'bold 34px Arial'
  ctx.textAlign = 'center'
  ctx.fillText(title, 128, 44)
  ctx.fillStyle = '#9fb8cc'
  ctx.font = '22px Arial'
  ctx.fillText(sub, 128, 76)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

// ---------------------------------------------------------------------------
// ① 机柜墙（命令式 InstancedMesh：正面贴图 + 其余面素暗，2 draw call）
// ---------------------------------------------------------------------------

function RackWalls() {
  const tex = useMemo(makeRackFrontTexture, [])
  const count = RACK_SLOTS.length
  const mesh = useMemo(() => {
    const geo = new THREE.BoxGeometry(0.22, 0.34, 0.09)
    const side = new THREE.MeshStandardMaterial({ color: '#9aa4ad', metalness: 0.42, roughness: 0.52 })
    const front = new THREE.MeshStandardMaterial({
      map: tex,
      metalness: 0.3,
      roughness: 0.6,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: tex,
      emissiveIntensity: 0.1,
    })
    const m = new THREE.InstancedMesh(geo, [side, side, side, side, front, side], count)
    m.name = 'station-rack-wall'
    return m
  }, [tex, count])
  useDisposeOnUnmount(mesh, tex)
  const ref = useRef<THREE.InstancedMesh>(null)
  const build = (d: THREE.Object3D, c: THREE.Color, rnd: () => number, i: number) => {
    const s = RACK_SLOTS[i]
    // §CL：机柜落地起算（地板面 0.15 + 半高 0.17）—— 旧值 y=0.17 让机柜下半截埋在地板里
    d.position.set(s.x, HALL_FLOOR + 0.17, s.z)
    d.rotation.set(0, s.rotY, 0)
    d.scale.set(1, 0.97 + rnd() * 0.06, 1)
    d.rotation.y += (rnd() - 0.5) * 0.02
    const t = 0.93 + rnd() * 0.14
    c.setRGB(t, t, t)
  }
  useLayout(ref, count, build, 411)
  return <primitive object={mesh} ref={ref} raycast={RAYCAST_OFF} />
}

// ---------------------------------------------------------------------------
// ② 机柜顶软储物（ISS Velcro 文化：包/箱随手一贴）
// ---------------------------------------------------------------------------

// 本轮站内精修：旧版 5 色里橙/青各占 40%，46% 机柜顶上放鲜艳小方块 → 整面墙像乐高积木。
// 现版中性灰白为主、橙只作 1/8 点缀、铺设密度 0.46→0.3、尺寸略收。
const BAG_PALETTE = ['#c7cbd0', '#b4bbc2', '#d4d7da', '#9ca5ad', '#8e99a2', '#c7cbd0', '#b4bbc2', '#b8632f']

function StowageBags() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const slots = useMemo(() => {
    const rnd = mulberry32(907)
    return RACK_SLOTS.filter(() => rnd() < 0.3)
  }, [])
  const count = slots.length
  const build = (d: THREE.Object3D, c: THREE.Color, rnd: () => number, i: number) => {
    const s = slots[i]
    const h = 0.045 + rnd() * 0.04
    d.position.set(s.x + (rnd() - 0.5) * 0.05, HALL_FLOOR + 0.34 + h / 2, s.z + (rnd() - 0.5) * 0.05)
    d.rotation.set(0, s.rotY + (rnd() - 0.5) * 0.5, 0)
    d.scale.set(0.5 + rnd() * 0.4, h / 0.075, 0.46 + rnd() * 0.32)
    c.set(BAG_PALETTE[Math.floor(rnd() * BAG_PALETTE.length)])
  }
  useLayout(ref, count, build, 412)
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} name="station-stowage" raycast={RAYCAST_OFF}>
      <boxGeometry args={[0.15, 0.075, 0.1]} />
      <meshStandardMaterial metalness={0.1} roughness={0.85} />
    </instancedMesh>
  )
}

// ---------------------------------------------------------------------------
// ③ IVA 扶手（§223：ISS 蓝阳极氧化 → Astroneer 青绿 Token）+ 固定支座
// ---------------------------------------------------------------------------

const IVA_BLUE = ASTRO.teal
const UP = new THREE.Vector3(0, 1, 0)
const FWD = new THREE.Vector3(0, 0, 1)
const _tangent = new THREE.Vector3()
const _radial = new THREE.Vector3()

function IvaRails() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const count = RAIL_SLOTS.length
  const build = (d: THREE.Object3D, c: THREE.Color, _rnd: () => number, i: number) => {
    const s = RAIL_SLOTS[i]
    d.position.set(s.x, s.y ?? 0.16, s.z)
    _tangent.set(s.tangent[0], 0, s.tangent[1])
    d.quaternion.setFromUnitVectors(UP, _tangent)
    d.scale.set(1, 0.2, 1)
    c.set(IVA_BLUE)
  }
  useLayout(ref, count, build, 413)
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} name="station-iva-rail" raycast={RAYCAST_OFF}>
      <cylinderGeometry args={[0.013, 0.013, 1, 8]} />
      <meshStandardMaterial color={IVA_BLUE} metalness={0.6} roughness={0.4} emissive="#0f4a44" emissiveIntensity={0.5} />
    </instancedMesh>
  )
}

function RailStandoffs() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const slots = useMemo(() => {
    const out: { x: number; z: number; a: number; face: number }[] = []
    for (let deg = 2; deg < 360; deg += 6) {
      if (blockedRing(deg)) continue
      const a = (deg * Math.PI) / 180
      const face = ringFace(deg)
      const rm = face - 0.05
      out.push({ x: STATION_RING.cx + rm * Math.cos(a), z: STATION_RING.cz + rm * Math.sin(a), a, face })
    }
    return out
  }, [])
  const count = slots.length
  const build = (d: THREE.Object3D, c: THREE.Color, _rnd: () => number, i: number) => {
    const s = slots[i]
    d.position.set(s.x, 0.16, s.z)
    _radial.set(Math.cos(s.a), 0, Math.sin(s.a))
    d.quaternion.setFromUnitVectors(FWD, _radial)
    c.set('#d6d1c7')
  }
  useLayout(ref, count, build, 414)
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} name="station-rail-standoff" raycast={RAYCAST_OFF}>
      <boxGeometry args={[0.024, 0.024, 0.08]} />
      <meshStandardMaterial color="#d6d1c7" metalness={0.4} roughness={0.5} />
    </instancedMesh>
  )
}

// ---------------------------------------------------------------------------
// ④ 管线（§223：暗色细缆 → 亮橙/青绿/蜜黄粗缆 r 0.03，外筒壁顶部双束 + 立管垂落 + 到站厅沿墙）
// ---------------------------------------------------------------------------

const CABLE_COLORS = [ASTRO.orange, ASTRO.teal, ASTRO.honey]

function CableRuns() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const slots = useMemo(() => {
    const out: { x: number; y: number; z: number; tangent: [number, number]; len: number }[] = []
    for (let deg = 0; deg < 360; deg += 3) {
      if (deg > 164 && deg < 190) continue // 连廊门区已有管线夹层
      const a = (deg * Math.PI) / 180
      const t: [number, number] = [-Math.sin(a), Math.cos(a)]
      const r1 = ringFace(deg) - 0.055
      const r2 = ringFace(deg) - 0.02
      out.push({ x: STATION_RING.cx + r1 * Math.cos(a), y: 1.99, z: STATION_RING.cz + r1 * Math.sin(a), tangent: t, len: 0.36 })
      out.push({ x: STATION_RING.cx + r2 * Math.cos(a), y: 2.045, z: STATION_RING.cz + r2 * Math.sin(a), tangent: t, len: 0.34 })
    }
    // §CL：到站厅墙顶走线（实墙 1.92 内表面，y 1.72/1.76）
    for (const x of [1.9, 2.25, 2.6, 2.95]) {
      out.push({ x, y: 1.72, z: HALL_WALL_MOUNT, tangent: [1, 0], len: 0.38 })
      out.push({ x, y: 1.76, z: -HALL_WALL_MOUNT, tangent: [1, 0], len: 0.36 })
    }
    return out
  }, [])
  const count = slots.length
  const build = (d: THREE.Object3D, c: THREE.Color, _rnd: () => number, i: number) => {
    const s = slots[i]
    d.position.set(s.x, s.y, s.z)
    _tangent.set(s.tangent[0], 0, s.tangent[1])
    d.quaternion.setFromUnitVectors(UP, _tangent)
    d.scale.set(1, s.len, 1)
    c.set(CABLE_COLORS[i % CABLE_COLORS.length])
  }
  useLayout(ref, count, build, 415)
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} name="station-cable-run" raycast={RAYCAST_OFF}>
      <cylinderGeometry args={[0.03, 0.03, 1, 8]} />
      <meshStandardMaterial metalness={0.25} roughness={0.5} />
    </instancedMesh>
  )
}

function CableDrops() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const count = 12
  const build = (d: THREE.Object3D, c: THREE.Color, _rnd: () => number, i: number) => {
    const deg = i * 30 + 8
    const a = (deg * Math.PI) / 180
    const r = ringFace(deg) - 0.05
    d.position.set(STATION_RING.cx + r * Math.cos(a), 1.2, STATION_RING.cz + r * Math.sin(a))
    d.scale.set(1, 1.5, 1)
    c.set(CABLE_COLORS[(i + 1) % CABLE_COLORS.length])
  }
  useLayout(ref, count, build, 416)
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} name="station-cable-drop" raycast={RAYCAST_OFF}>
      <cylinderGeometry args={[0.028, 0.028, 1, 8]} />
      <meshStandardMaterial metalness={0.25} roughness={0.5} />
    </instancedMesh>
  )
}

// ---------------------------------------------------------------------------
// ⑤ 可见灯带 + 环廊填充光（§223 树脂发光：toneMapped=false 过 Bloom 阈值泛光）
// ---------------------------------------------------------------------------

function HallLightStrips() {
  return (
    <group>
      {[2.0, 3.9].map((x, i) => (
        <mesh key={x} name={`station-light-strip-hall-${i}`} position={[x, 2.07, 0]} raycast={RAYCAST_OFF}>
          <boxGeometry args={[1.2, 0.024, 0.1]} />
          <meshStandardMaterial {...resin(ASTRO.honey, 1.3)} />
        </mesh>
      ))}
    </group>
  )
}

function RingLightRing() {
  return (
    <mesh name="station-ring-light-ring" position={[STATION_RING.cx, 2.115, STATION_RING.cz]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
      <torusGeometry args={[5.5, 0.015, 6, 96]} />
      <meshStandardMaterial {...resin(ASTRO.honey, 1.2)} />
    </mesh>
  )
}

/** 环廊填充光 ×6（柱灯 30°k 之间 15°+60°k，消灭柱间黑洞区；§223 0.45 → 0.7 暖白） */
function RingFillLights() {
  return (
    <group>
      {[15, 75, 135, 195, 255, 315].map((deg, i) => {
        const a = (deg * Math.PI) / 180
        return (
          <pointLight
            key={deg}
            name={`station-ring-fill-light-${i}`}
            position={[STATION_RING.cx + 5.55 * Math.cos(a), 2.0, STATION_RING.cz + 5.55 * Math.sin(a)]}
            intensity={0.7}
            distance={8}
            decay={1.7}
            color="#fff1dc"
          />
        )
      })}
    </group>
  )
}

// ---------------------------------------------------------------------------
// ⑥ 生活分区（休眠舱 · 锻炼角 · 就餐角）
// ---------------------------------------------------------------------------

/** 域内生活岛碰撞注册（同 EMU 龛口径：圆形足迹，registry 侧再叠玩家身体余量） */
function useEffectCollision(id: string, x: number, z: number, r: number) {
  useLayoutEffect(() => {
    collisionRegistry.register({ id, x, z, r })
    return () => collisionRegistry.unregister(id)
  }, [id, x, z, r])
}

/** 休眠舱 ×2（§223 重塑为透明发光胶囊舱：暖白壳 + 蜜黄发光玻璃 + 青绿状态条），30° 板列前；域内实体 → 注册碰撞（id/r 不变） */
function SleepPods() {
  const angle = (30 * Math.PI) / 180
  const r = ringFace(30) - 0.18
  const x = STATION_RING.cx + r * Math.cos(angle)
  const z = STATION_RING.cz + r * Math.sin(angle)
  const rotY = Math.atan2(STATION_RING.cx - x, STATION_RING.cz - z)
  const plate = useMemo(() => makeZonePlateTexture('休眠区', 'CREW CAPSULE · 2'), [])
  useDisposeOnUnmount(plate)
  useEffectCollision('station-sleep-pod', x, z, 0.55)
  return (
    <group ref={(g) => registerAimTarget(STATION_SLEEP_POD_KEY, g)} name="station-sleep-pod" position={[x, 0, z]} rotation={[0, rotY, 0]}>
      <CapsulePod />
      <mesh position={[0.3, 0.62, 0.05]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.3, 0.112]} />
        <meshBasicMaterial map={plate} toneMapped={false} />
      </mesh>
      <pointLight position={[0.1, 0.3, 0.45]} color="#ffd166" intensity={0.6} distance={2.0} decay={1.8} />
    </group>
  )
}

/** 锻炼角（太空跑台 + 拉力架剪影），325°；域内实体 → 注册碰撞 */
function ExerciseNook() {
  const angle = (325 * Math.PI) / 180
  const r = 6.5
  const x = STATION_RING.cx + r * Math.cos(angle)
  const z = STATION_RING.cz + r * Math.sin(angle)
  const rotY = Math.atan2(STATION_RING.cx - x, STATION_RING.cz - z)
  const plate = useMemo(() => makeZonePlateTexture('锻炼区', 'EXERCISE'), [])
  useDisposeOnUnmount(plate)
  useEffectCollision('station-exercise', x, z, 0.6)
  // 阶段 CC：跑台双导轨（同色同参）2 → 1 mesh
  const railsGeo = useMemo(
    () =>
      mergedRBoxes([
        { p: [-0.17, 0.12, 0.02], s: [0.018, 0.018, 0.4], rad: 0.008 },
        { p: [0.17, 0.12, 0.02], s: [0.018, 0.018, 0.4], rad: 0.008 },
      ]),
    [],
  )
  useDisposeOnUnmount(railsGeo)
  return (
    <group ref={(g) => registerAimTarget(STATION_EXERCISE_KEY, g)} name="station-exercise" position={[x, 0, z]} rotation={[0, rotY, 0]}>
      <RBox size={[0.3, 0.044, 0.46]} radius={0.015} position={[0, 0.022, 0.06]}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.3, roughness: 0.6 })} />
      </RBox>
      <RBox size={[0.26, 0.17, 0.024]} radius={0.012} position={[0, 0.2, -0.24]} rotation={[-0.5, 0, 0]}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </RBox>
      <mesh position={[0, 0.212, -0.226]} rotation={[-0.5, 0, 0]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.2, 0.12]} />
        <meshStandardMaterial {...resin(ASTRO.teal, 0.9)} transparent opacity={0.85} />
      </mesh>
      <mesh name="station-exercise-rails" geometry={railsGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(IVA_BLUE, { metalness: 0.5, roughness: 0.4 })} />
      </mesh>
      <mesh position={[0.22, 0.34, -0.16]} raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[0.014, 0.014, 0.68, 8]} />
        <meshStandardMaterial {...frosted(ASTRO.orange, { metalness: 0.3, roughness: 0.5 })} />
      </mesh>
      <mesh position={[0.22, 0.62, -0.13]} raycast={RAYCAST_OFF}>
        <torusGeometry args={[0.045, 0.012, 8, 18]} />
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.5, roughness: 0.35 })} />
      </mesh>
      <mesh position={[0.22, 0.44, -0.09]} raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[0.008, 0.008, 0.2, 6]} />
        <meshStandardMaterial color={ASTRO.softGrey} roughness={0.7} />
      </mesh>
      <mesh position={[-0.26, 0.5, -0.18]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.26, 0.098]} />
        <meshBasicMaterial map={plate} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 就餐角（折叠桌 + 壶 + 杯 + 储物箱 + 铭牌 + 暖光）：§CL 重建 —— 贴到站厅 +Z 实墙（|z|=1.92），
 *  落地起算 y=FLOOR_TOP=0.15。旧版 group 落在 y=0（比地板低 0.15，整张桌子埋在地板下）且用蜂腰
 *  hallWallZ(1.3)=1.22 贴墙（实际该处是 1.54 门洞隔墙 → 整组夹在墙体里），玩家只能看到铭牌。
 *  局部坐标：+Z 朝厅内（rotY=π），x=0 对准桌心，y=0 为地板面。桌高 0.22（≈0.73 m）与候乘座椅座面 0.135 配套。 */
const GALLEY_X = 2.02
function GalleyNook() {
  const plate = useMemo(() => makeZonePlateTexture('就餐区', 'GALLEY'), [])
  useDisposeOnUnmount(plate)
  // 阶段 CC：折叠桌四条腿（softGrey metal 0.4 rough 0.5）4 → 1 mesh；两只杯（#f4efe6 同参圆柱）2 → 1 mesh
  const legsGeo = useMemo(
    () =>
      mergedRBoxes(
        [
          [-0.15, 0.05],
          [0.15, 0.05],
          [-0.15, 0.21],
          [0.15, 0.21],
        ].map(([lx, lz]) => ({ p: [lx, 0.105, lz] as [number, number, number], s: [0.014, 0.21, 0.014] as [number, number, number], rad: 0.006 })),
      ),
    [],
  )
  const cupsGeo = useMemo(() => {
    const gs = [-0.02, 0.04].map((cx2) => new THREE.CylinderGeometry(0.014, 0.012, 0.024, 10).translate(cx2, 0.242, 0.15))
    const merged = mergeGeometries(gs, false)
    gs.forEach((g) => g.dispose())
    return merged ?? new THREE.BufferGeometry()
  }, [])
  useDisposeOnUnmount(legsGeo, cupsGeo)
  return (
    <group ref={(g) => registerAimTarget(STATION_GALLEY_KEY, g)} name="station-galley" position={[GALLEY_X, HALL_FLOOR, HALL_WALL_Z - 0.02]} rotation={[0, Math.PI, 0]}>
      {/* 墙上铰链横梁（折叠桌收起时的挂点） */}
      <RBox size={[0.4, 0.03, 0.025]} radius={0.008} position={[0, 0.205, 0.015]}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.45, roughness: 0.4 })} />
      </RBox>
      {/* 折叠桌面（0.34×0.24，顶面 y=0.23） */}
      <RBox size={[0.34, 0.02, 0.24]} radius={0.008} position={[0, 0.22, 0.12]}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite, { metalness: 0.2, roughness: 0.5 })} />
      </RBox>
      <mesh name="station-galley-legs" geometry={legsGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.4, roughness: 0.5 })} />
      </mesh>
      {/* 保温壶（桌面上，y=0.23 起） */}
      <mesh name="station-galley-kettle" position={[-0.09, 0.255, 0.12]} raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[0.026, 0.03, 0.05, 12]} />
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.5, roughness: 0.35 })} />
      </mesh>
      <mesh name="station-galley-cups" geometry={cupsGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted('#f4efe6', { metalness: 0.3, roughness: 0.5 })} />
      </mesh>
      {/* 餐桌下叠放的地面储物箱 ×2（青箱 + 橙箱，顶 0.18 < 桌板底 0.21；避开桌腿与 x=2.36 的机柜） */}
      <RBox size={[0.15, 0.1, 0.12]} radius={0.02} position={[-0.05, 0.05, 0.13]}>
        <meshStandardMaterial {...frosted(ASTRO.teal, { metalness: 0.2, roughness: 0.6 })} />
      </RBox>
      <RBox size={[0.13, 0.08, 0.1]} radius={0.02} position={[-0.05, 0.14, 0.13]} rotation={[0, 0.2, 0]}>
        <meshStandardMaterial {...frosted(ASTRO.orange, { metalness: 0.2, roughness: 0.6 })} />
      </RBox>
      {/* 分区铭牌（墙面 y=0.60 → 世界 0.75，高于 0.62 的 IVA 扶手线）+ 铭牌上方暖光细条 */}
      <mesh position={[0, 0.6, 0.02]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.26, 0.098]} />
        <meshBasicMaterial map={plate} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.655, 0.02]} raycast={RAYCAST_OFF}>
        <boxGeometry args={[0.3, 0.012, 0.02]} />
        <meshStandardMaterial {...resin(ASTRO.honey, 1.1)} />
      </mesh>
      <pointLight name="station-galley-warm" position={[0, 0.42, 0.25]} color="#ffd9a0" intensity={0.4} distance={1.8} decay={1.8} />
    </group>
  )
}

// ---------------------------------------------------------------------------

export default function StationOutfitting() {
  return (
    <group>
      <RackWalls />
      <StowageBags />
      <IvaRails />
      <RailStandoffs />
      <CableRuns />
      <CableDrops />
      <HallLightStrips />
      <RingLightRing />
      <RingFillLights />
      <SleepPods />
      <ExerciseNook />
      <GalleyNook />
    </group>
  )
}
