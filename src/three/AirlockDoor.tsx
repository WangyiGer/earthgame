import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { ASTRO, frosted } from './station/StationAstroneerKit'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mergedBoxes, type BoxSpec } from './models/Greebles'
import { useDisposeOnUnmount } from './useDisposeOnUnmount'
import {
  AIRLOCK_TRAVEL_SECONDS,
  AIRLOCK_PASS_THRESHOLD,
  airlock,
  airlockPassable,
  playerInDoorway,
  stationPlayer,
} from './stationRuntime'

/**
 * H1 站内气闸门 · 旋转双叶片 + 交互安全
 * ----------------------------------------------------------------
 * 与通用 InteractionDoor（平移滑开，用于地月航线门）不同，本门是铰链旋转式：
 *   左右两叶各自绕门框铰链 Y 轴摆开约 76°，progress 0→1 线性推进（1.4s）。
 *
 * 交互安全（用户 H1 硬要求）：
 *   1. progress < 0.8 时 AABB 碰撞带必须继续生效 —— 由 stationAllows(airlockPassable())
 *      判定，玩家不可能在门叶片还没让出通道时穿过去。
 *   2. 关门过程中若玩家站在门框内，强制打断：target 拉回 1、blocked=true，
 *      并把 store 的 doors[id] 同步回 true，防止 UI 与碰撞状态不一致。
 *      blocked 期间无条件放行，避免玩家被半关的门夹死在门框里。
 *   3. 门完全打开（progress≥1）后清除 blocked。
 *
 * 调试探针：window.__airlock = { progress, target, blocked, passable, open, playerInDoorway }
 */

const MAX_ANGLE = 1.32 // ≈ 75.6°，叶片贴向走廊侧壁
const RAYCAST_OFF = () => null

/** 门脚警示贴：深色底 + 铁锈橙斜纹 + 少量磨损，近景不再是一块纯色板 */
function makeHazardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#101519'
  ctx.fillRect(0, 0, 256, 64)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, 256, 64)
  ctx.clip()
  ctx.strokeStyle = '#b8532b'
  ctx.lineWidth = 20
  for (let x = -72; x < 320; x += 46) {
    ctx.beginPath()
    ctx.moveTo(x, 64)
    ctx.lineTo(x + 64, 0)
    ctx.stroke()
  }
  ctx.restore()
  // 上下压边 + 划痕：让贴纸有金属磨损感
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.fillRect(0, 0, 256, 5)
  ctx.fillRect(0, 59, 256, 5)
  ctx.strokeStyle = 'rgba(214,224,230,0.16)'
  ctx.lineWidth = 1
  for (let i = 0; i < 9; i += 1) {
    const y = 8 + ((i * 13) % 48)
    ctx.beginPath()
    ctx.moveTo((i * 37) % 240, y)
    ctx.lineTo((i * 37) % 240 + 10, y)
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** 观察窗厚玻璃：深青底 + 斜向反光 + 少量划痕，避免读成一块纯色发光屏 */
function makeWindowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 128, 128)
  g.addColorStop(0, '#0a1c23')
  g.addColorStop(0.42, '#1e6b7c')
  g.addColorStop(0.72, '#123c48')
  g.addColorStop(1, '#08171d')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  const h = ctx.createLinearGradient(0, 128, 128, 0)
  h.addColorStop(0.28, 'rgba(190,240,255,0)')
  h.addColorStop(0.48, 'rgba(190,240,255,0.22)')
  h.addColorStop(0.56, 'rgba(190,240,255,0.08)')
  h.addColorStop(0.7, 'rgba(190,240,255,0)')
  ctx.fillStyle = h
  ctx.fillRect(0, 0, 128, 128)
  ctx.restore()
  ctx.strokeStyle = 'rgba(190,240,255,0.12)'
  ctx.lineWidth = 1
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath()
    ctx.moveTo(18 + i * 17, 108)
    ctx.lineTo(30 + i * 17, 96)
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** 门号牌：A1 / A2 两片，深底 + 青边 + 橙色状态条 */
function makeDoorPlateTexture(label: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#0a131a'
  ctx.fillRect(0, 0, 256, 128)
  ctx.strokeStyle = '#55717f'
  ctx.lineWidth = 3
  ctx.strokeRect(4, 4, 248, 120)
  ctx.fillStyle = '#d9622c'
  ctx.fillRect(4, 4, 7, 120)
  ctx.fillStyle = '#6f9cae'
  ctx.font = '600 13px "Consolas", monospace'
  ctx.fillText('AIRLOCK 01', 24, 30)
  ctx.fillStyle = '#e2eef4'
  ctx.font = '700 54px "Consolas", monospace'
  ctx.fillText(label, 22, 88)
  ctx.fillStyle = '#b8532b'
  ctx.fillRect(24, 100, 62, 4)
  ctx.fillStyle = '#6f9cae'
  ctx.font = '10px "Consolas", monospace'
  ctx.fillText('UEG · PRESSURE DOOR', 24, 118)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** 单扇门叶（模块级定义，避免每次渲染重建组件类型导致铰链 ref 丢失） */
function Leaf({
  side,
  hingeRef,
  leafW,
  height,
  leafT,
  hazardTex,
  plateTex,
  windowTex,
}: {
  side: -1 | 1
  hingeRef: React.RefObject<THREE.Group | null>
  leafW: number
  height: number
  leafT: number
  hazardTex: THREE.Texture
  plateTex: THREE.Texture
  windowTex: THREE.Texture
}) {
  const H = height * 0.92
  const centerX = (-side * leafW) / 2
  const frontZ = leafT / 2
  const innerX = -side * (leafW - 0.012)
  const sealX = -side * (leafW - 0.03)
  const handleX = centerX - side * 0.18

  // 深色层：门缝胶条、两道横板缝、窗口暗底、踢脚板、把手凹槽
  // 正反两面都做：门打开后玩家会看到门叶背面，不能是两块纯灰板
  const darkGeo = useMemo(() => {
    const specs: BoxSpec[] = []
    for (const face of [1, -1] as const) {
      specs.push(
        { p: [sealX, height * 0.5, face * (frontZ + 0.004)], s: [0.055, H * 0.94, 0.014] },
        { p: [centerX, 0.33, face * (frontZ + 0.003)], s: [leafW - 0.11, 0.012, 0.008] },
        { p: [centerX, 0.49, face * (frontZ + 0.003)], s: [leafW - 0.11, 0.012, 0.008] },
        { p: [centerX, 0.605, face * (frontZ + 0.002)], s: [0.245, 0.195, 0.01] },
        { p: [centerX, 0.105, face * (frontZ + 0.001)], s: [leafW - 0.07, 0.085, 0.012] },
        { p: [handleX, 0.43, face * (frontZ + 0.002)], s: [0.065, 0.25, 0.012] },
      )
    }
    return mergedBoxes(specs)
  }, [centerX, frontZ, handleX, leafW, height, H, sealX])

  // 钢制层：上下压条、横肋、观察窗框、把手、铆钉；正反两面
  const steelGeo = useMemo(() => {
    const specs: BoxSpec[] = []
    for (const face of [1, -1] as const) {
      specs.push(
        { p: [centerX, 0.868, face * (frontZ + 0.004)], s: [leafW - 0.03, 0.024, 0.012] },
        { p: [centerX, height * 0.23, face * (frontZ + 0.006)], s: [leafW - 0.06, 0.032, 0.018] },
        { p: [centerX, 0.6835, face * (frontZ + 0.01)], s: [0.225, 0.018, 0.014] },
        { p: [centerX, 0.5265, face * (frontZ + 0.01)], s: [0.225, 0.018, 0.014] },
        { p: [centerX - 0.1035, 0.605, face * (frontZ + 0.01)], s: [0.018, 0.139, 0.014] },
        { p: [centerX + 0.1035, 0.605, face * (frontZ + 0.01)], s: [0.018, 0.139, 0.014] },
        { p: [handleX, 0.43, face * (frontZ + 0.024)], s: [0.028, 0.19, 0.026] },
        { p: [handleX, 0.395, face * (frontZ + 0.038)], s: [0.052, 0.008, 0.01] },
        { p: [handleX, 0.43, face * (frontZ + 0.038)], s: [0.052, 0.008, 0.01] },
        { p: [handleX, 0.465, face * (frontZ + 0.038)], s: [0.052, 0.008, 0.01] },
      )
      // 上下两排铆钉
      for (const x of [centerX - 0.27, centerX - 0.09, centerX + 0.09, centerX + 0.27]) {
        for (const y of [0.115, 0.835]) {
          specs.push({ p: [x, y, face * (frontZ + 0.013)], s: [0.011, 0.011, 0.012] })
        }
      }
      // 左右两侧各三颗
      for (const x of [centerX - (leafW / 2 - 0.055), centerX + (leafW / 2 - 0.055)]) {
        for (const y of [0.3, 0.48, 0.66]) {
          specs.push({ p: [x, y, face * (frontZ + 0.013)], s: [0.011, 0.011, 0.012] })
        }
      }
    }
    return mergedBoxes(specs)
  }, [centerX, frontZ, handleX, leafW, height])

  // 橙色层：原铰链侧警示条 + 内缘密封橙线；正反两面
  const orangeGeo = useMemo(() => {
    const specs: BoxSpec[] = []
    for (const face of [1, -1] as const) {
      specs.push(
        { p: [-side * leafW * 0.08, height / 2, face * (frontZ + 0.004)], s: [leafW * 0.16, H, 0.012] },
        { p: [innerX, height * 0.5, face * (frontZ + 0.008)], s: [0.016, H * 0.94, 0.014] },
      )
    }
    return mergedBoxes(specs)
  }, [frontZ, H, height, innerX, leafW, side])

  // 阶段 CD：正/背两面同贴图的贴片各并 1 个几何 —— 观察窗 2→1、橙黑警示贴 2→1
  const decalGeos = useMemo(() => {
    const planePair = (w: number, h: number, y: number, zOff: number) => {
      const geos = [1, -1].map((face) => {
        const g = new THREE.PlaneGeometry(w, h)
        if (face < 0) g.rotateY(Math.PI)
        g.translate(centerX, y, face * zOff)
        return g
      })
      const merged = mergeGeometries(geos, false)
      geos.forEach((g) => g.dispose())
      return merged ?? new THREE.BufferGeometry()
    }
    return {
      window: planePair(0.172, 0.12, 0.605, frontZ + 0.0105),
      hazard: planePair(leafW - 0.23, 0.06, 0.3, frontZ + 0.009),
    }
  }, [centerX, frontZ, leafW])

  useDisposeOnUnmount(darkGeo, steelGeo, orangeGeo, decalGeos.window, decalGeos.hazard)

  return (
    <group ref={hingeRef} position={[side * leafW, 0, 0]}>
      {/* 叶片本体：从铰链向门中心延伸（§223 暖白磨砂 + 亮橙中条） */}
      <mesh position={[centerX, height / 2, 0]} raycast={RAYCAST_OFF}>
        <boxGeometry args={[leafW - 0.01, H, leafT]} />
        <meshStandardMaterial {...frosted(ASTRO.warmWhite, { metalness: 0.28, roughness: 0.44 })} />
      </mesh>

      {/* 深色层：门缝胶条 / 板缝 / 窗口暗底 / 踢脚板 / 把手凹槽 */}
      <mesh geometry={darkGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial color="#141a1f" roughness={0.88} metalness={0.18} envMapIntensity={0.25} />
      </mesh>

      {/* 钢制层：压条 / 横肋 / 观察窗框 / 把手 / 铆钉 */}
      <mesh geometry={steelGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.55, roughness: 0.38 })} />
      </mesh>

      {/* 橙色层：铰链侧警示条 + 内缘密封橙线 */}
      <mesh geometry={orangeGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.orange, { metalness: 0.2, roughness: 0.5 })} />
      </mesh>

      {/* 叶片观察窗：暗底上的厚玻璃渐变 + 斜向反光；正/背两面合 1 mesh（阶段 CD） */}
      <mesh geometry={decalGeos.window} raycast={RAYCAST_OFF}>
        <meshBasicMaterial map={windowTex} toneMapped={false} />
      </mesh>

      {/* 门叶下段橙黑斜纹警示贴：抬到栏杆以上，01 近景可读；正/背两面合 1 mesh（阶段 CD） */}
      <mesh geometry={decalGeos.hazard} raycast={RAYCAST_OFF}>
        <meshStandardMaterial map={hazardTex} roughness={0.72} metalness={0.12} />
      </mesh>

      {/* 门号牌 A1 / A2 */}
      <mesh position={[centerX, 0.79, frontZ + 0.011]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.2, 0.1]} />
        <meshBasicMaterial map={plateTex} toneMapped={false} />
      </mesh>

      {/* 铰链轴 */}
      <mesh position={[0, height / 2, 0]} raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[0.045, 0.045, height, 10]} />
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.6, roughness: 0.3 })} />
      </mesh>
    </group>
  )
}

interface Props {
  id: string
  position: [number, number, number]
  rotation?: [number, number, number]
  width: number
  height: number
  color?: string
}

export default function AirlockDoor({ id, position, rotation = [0, 0, 0], width, height, color = '#ffb545' }: Props) {
  const open = useGame((s) => !!s.doors[id])
  const leftHinge = useRef<THREE.Group>(null)
  const rightHinge = useRef<THREE.Group>(null)
  const lamp = useRef<THREE.MeshStandardMaterial>(null)
  const statusMat = useRef<THREE.MeshStandardMaterial>(null)

  const hazardTex = useMemo(makeHazardTexture, [])
  const plateA1 = useMemo(() => makeDoorPlateTexture('A1'), [])
  const plateA2 = useMemo(() => makeDoorPlateTexture('A2'), [])
  const windowTex = useMemo(makeWindowTexture, [])
  useDisposeOnUnmount(hazardTex, plateA1, plateA2, windowTex)

  // 门框状态带：门楣 7 段 + 两侧竖条 + 门槛导视，共用一个发光材质
  const statusGeo = useMemo(() => {
    const specs: BoxSpec[] = []
    const count = 7
    const span = width * 0.46
    for (let i = 0; i < count; i += 1) {
      const x = -span / 2 + (span / (count - 1)) * i
      specs.push({ p: [x, height * 1.04, 0.103], s: [0.022, 0.014, 0.006] })
    }
    for (const side of [-1, 1]) {
      specs.push({ p: [side * width * 0.54, height * 0.55, 0.089], s: [0.016, height * 0.62, 0.008] })
    }
    specs.push({ p: [0, 0.158, 0.115], s: [width * 0.82, 0.012, 0.08] })
    return mergedBoxes(specs)
  }, [width, height])
  useDisposeOnUnmount(statusGeo)

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    airlock.target = open ? 1 : 0

    // —— 关门安全：仅「门正在关 / 尚未关严」且玩家占据门框时打断 ——
    // progress===0 表示门本来就关好（玩家被碰撞挡在门外），此时绝不能自动开门，
    // 否则撞门会变成开门、AABB 形同虚设。
    const occupied = stationPlayer.area === 'station' && playerInDoorway(stationPlayer.x, stationPlayer.z)
    if (airlock.target === 0 && airlock.progress > 0.001 && occupied) {
      airlock.target = 1
      airlock.blocked = true
      useGame.getState().setDoorOpen(id, true)
    } else if (airlock.target === 1 && airlock.progress >= 0.999 && !occupied) {
      // 打断标记保持到玩家离开门框；期间 airlockPassable() 无条件放行，
      // 避免玩家被半关的门夹死，也让 e2e 能稳定观测到 blocked 状态。
      airlock.blocked = false
    }

    // 固定速率推进，进度可预测（e2e 用 0.8 阈值断言）
    const dir = Math.sign(airlock.target - airlock.progress)
    if (dir !== 0) {
      airlock.progress = THREE.MathUtils.clamp(
        airlock.progress + (dir * dt) / AIRLOCK_TRAVEL_SECONDS,
        0,
        1,
      )
    }
    const p = airlock.progress

    // 双叶绕铰链旋转（末端同向摆向走廊一侧，形成折叠门）
    const angle = p * MAX_ANGLE
    if (leftHinge.current) leftHinge.current.rotation.y = -angle
    if (rightHinge.current) rightHinge.current.rotation.y = angle

    // 状态灯：红（关）→ 黄（开合中）→ 绿（可通行）
    const c = p >= AIRLOCK_PASS_THRESHOLD ? '#7cffb2' : p > 0.02 ? '#ffd166' : '#ff6b4a'
    if (lamp.current) {
      lamp.current.color.set(c)
      lamp.current.emissive.set(c)
    }
    if (statusMat.current) {
      statusMat.current.color.set(c)
      statusMat.current.emissive.set(c)
    }

    const probe = window as unknown as {
      __airlock?: {
        progress: number
        target: number
        blocked: boolean
        passable: boolean
        open: boolean
        playerInDoorway: boolean
      }
    }
    probe.__airlock = {
      progress: Number(p.toFixed(3)),
      target: airlock.target,
      blocked: airlock.blocked,
      passable: airlockPassable(),
      open,
      playerInDoorway: occupied,
    }
  })

  const leafW = width / 2
  const leafT = 0.07

  // 阶段 CD：门框（橙磨砂）两立柱 + 顶梁 3→1
  const frameGeo = useMemo(
    () =>
      mergedBoxes([
        { p: [-width * 0.54, height / 2, 0], s: [0.09, height * 1.1, 0.16] },
        { p: [width * 0.54, height / 2, 0], s: [0.09, height * 1.1, 0.16] },
        { p: [0, height * 1.04, 0], s: [width * 1.18, 0.085, 0.16] },
      ]),
    [width, height],
  )
  useDisposeOnUnmount(frameGeo)

  return (
    <group position={position} rotation={rotation}>
      {/* 注意：不要加「门后深色背板」——它不会随门打开消失，
          开门后仍是一堵黑墙，会把整条走廊一眼堵死（H1 首轮截图踩坑）。
          关闭时两片门叶本身已覆盖门洞，无需额外背板。 */}
      <Leaf side={-1} hingeRef={leftHinge} leafW={leafW} height={height} leafT={leafT} hazardTex={hazardTex} plateTex={plateA1} windowTex={windowTex} />
      <Leaf side={1} hingeRef={rightHinge} leafW={leafW} height={height} leafT={leafT} hazardTex={hazardTex} plateTex={plateA2} windowTex={windowTex} />

      {/* 门框立柱 + 顶梁（亮橙磨砂）：阶段 CD 合 1 mesh */}
      <mesh geometry={frameGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.orange, { metalness: 0.25, roughness: 0.5 })} />
      </mesh>
      {/* 门楣黄黑警示条 */}
      <mesh position={[0, height * 1.04, 0.085]} raycast={RAYCAST_OFF}>
        <boxGeometry args={[width * 0.92, 0.028, 0.012]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>

      {/* 门框状态带：暗色底槽 + 7 段发光条 + 两侧竖条 + 门槛导视 */}
      <mesh position={[0, height * 1.04, 0.092]} raycast={RAYCAST_OFF}>
        <boxGeometry args={[width * 0.56, 0.038, 0.02]} />
        <meshStandardMaterial color="#0b141a" metalness={0.45} roughness={0.45} />
      </mesh>
      <mesh geometry={statusGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial
          ref={statusMat}
          color={color}
          emissive={color}
          emissiveIntensity={1.7}
          toneMapped={false}
          metalness={0.2}
          roughness={0.3}
        />
      </mesh>

      {/* 状态灯 */}
      <mesh position={[width * 0.66, height * 0.78, 0.09]} raycast={RAYCAST_OFF}>
        <boxGeometry args={[0.07, 0.16, 0.03]} />
        <meshStandardMaterial ref={lamp} color={color} emissive={color} emissiveIntensity={2.2} toneMapped={false} />
      </mesh>
      <pointLight position={[0, height * 0.65, 0.5]} color={color} intensity={0.55} distance={3.2} />
    </group>
  )
}
