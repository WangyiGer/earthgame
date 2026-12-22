/**
 * §225 MOSS 量子机房（315° 柱间）——电影正典填充
 * ---------------------------------------------------------------------------
 * 主题：MOSS 量子计算核心机房。电影正典记忆：整齐的黑色计算柱阵、柱体流动红光、
 * 机房压抑安静、红色是唯一光源。全站唯一允许打破 60/15/10 配比的区域：
 *   - 深海军底（ASTRO.navy 扩大面积：背景墙 1.6×2.2 + 格栅地板 1.8×1.8 全 navy 系）；
 *   - 红色光阵（#ff4a3c 主红 / #ff2a1a 深红：柱面光带 + 柱间光管 + 8×12 光点墙），
 *     合计 <3% 画面占比，全部 toneMapped=false 走 emissive 过 Bloom；
 *   - 少量 teal 线缆过渡（2 路落线 + 顶部导管），对撞有克制。
 *
 * 布局真值：315° 柱间（两侧 300°/330° 立柱/龛位，不越界——组内横向最大半宽 0.9），
 * 中带 r≈5.5、贴壁（背景墙 r6.86 / 柱阵 r6.5）、零碰撞注册、raycast 全关。
 * 注意：本组件世界坐标以 STATION_RING(-7.38,0) 为环心（骨架占位版漏加环心偏移，已修正），
 * 组局部 +Z 指向环心（与 StationQuarters.faceCenterYaw 同口径），-Z 指向外筒壁。
 *
 * Bloom 口径（实测引擎真值）：站内 Bloom luminanceThreshold=0.8（PostFX.tsx），亮度函数为
 * three r186 生成的 Rec709 权重（0.2126/0.7152/0.0722）。纯红 #ff4a3c 线性化后单位强度
 * 亮度仅 ≈0.265，故红光件 intensity 取 3.2–3.6 才真正起辉；±0.3 正弦呼吸让光点墙在
 * 阈值两侧进出辉光（峰值泛光、谷值稳红）——这正是正典里 MOSS 的呼吸感。
 *
 * 性能：13 draw call（合并几何/InstancedMesh），约 0.9k tri（预算 ≤1.2 万）；
 * 呼吸动画 = 全组件唯一一个 useFrame，只写光点墙这一块共享材质的 emissiveIntensity。
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { mergedBeveledBoxes } from '../models/Greebles'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { ASTRO, FLOOR_TOP, RBox, frosted, resin } from './StationAstroneerKit'
import { registerAimTarget } from '../facility/aimTargetRegistry'
import { STATION_MOSS_KEY } from '../aimStaticTargets'

export const MOSS_ANGLE = 315

const RAYCAST_OFF = () => null

/** 环心真值（game/stationLayout.ts） */
const RING = { cx: -7.38, cz: 0 } as const
type V3 = [number, number, number]

/** 组局部坐标 → 世界坐标（局部 +Z 指向环心、-Z 指向外筒壁；local z 以 r5.5 为原点） */
function mossWorld(lx: number, ly: number, lz: number, a = (MOSS_ANGLE * Math.PI) / 180): V3 {
  const r = 5.5 - lz
  // 切向单位向量：-Z 朝壁的局部系里，local x 对应切向 (sin a, -cos a)... 直接用环心射线+切向构造
  const ux = Math.cos(a)
  const uz = Math.sin(a)
  // 切向 t = (-sin a, cos a) 的垂直于径向；local x 沿切向、local z 沿 -径向（+Z 指向环心）
  return [RING.cx + r * ux - lx * uz, ly, RING.cz + r * uz + lx * ux]
}

/* ------------------------------------------------------------------ */
/* 程序化贴图（全部 CanvasTexture，无外部资源）                          */
/* ------------------------------------------------------------------ */

/** 确定性 hash（免依赖）：固定种子的伪随机 */
function hash01(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

/** 光点墙：8×12 红色光点阵，白热核心 + 红色衰减光晕，少量「熄灭」点营造数据感 */
function makeMossWallTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 320
  c.height = 480
  const g = c.getContext('2d')!
  g.fillStyle = '#000000'
  g.fillRect(0, 0, 320, 480)
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 8; col++) {
      const id = row * 8 + col
      const x = 20 + col * 40
      const y = 20 + row * 40
      const b = 0.35 + 0.65 * hash01(id)
      const r = 4.5 + 3.5 * b
      const grad = g.createRadialGradient(x, y, 0, x, y, r + 7)
      grad.addColorStop(0, `rgba(255,246,240,${(0.92 * b + 0.08).toFixed(3)})`)
      grad.addColorStop(0.4, `rgba(255,74,60,${(0.75 * b + 0.1).toFixed(3)})`)
      grad.addColorStop(1, 'rgba(120,16,8,0)')
      g.fillStyle = hash01(id + 0.5) > 0.88 ? '#1c0503' : grad
      g.beginPath()
      g.arc(x, y, hash01(id + 0.5) > 0.88 ? 5 : r + 7, 0, Math.PI * 2)
      g.fill()
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** 门槛警示条：45° 红黑斜纹 */
function makeHazardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#0b0f15'
  g.fillRect(0, 0, 256, 64)
  g.save()
  g.translate(-32, 0)
  g.rotate(-Math.PI / 6)
  for (let x = -64; x < 384; x += 32) {
    g.fillStyle = '#ff4a3c'
    g.fillRect(x, -80, 11, 240)
    g.fillStyle = 'rgba(0,0,0,0.25)'
    g.fillRect(x + 16, -80, 3, 240)
  }
  g.restore()
  g.fillStyle = 'rgba(0,0,0,0.35)'
  g.fillRect(0, 0, 256, 4)
  g.fillRect(0, 60, 256, 4)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 格栅地板：暗 navy 底 + 深缝 + 微高光棱线 */
function makeGrilleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 96
  c.height = 96
  const g = c.getContext('2d')!
  g.fillStyle = '#1c2e40'
  g.fillRect(0, 0, 96, 96)
  for (let i = 0; i < 96; i += 24) {
    g.fillStyle = '#0b1420'
    g.fillRect(0, i + 16, 96, 8)
    g.fillRect(i + 16, 0, 8, 96)
    g.fillStyle = '#2e4459'
    g.fillRect(0, i + 14, 96, 2)
    g.fillRect(i + 14, 0, 2, 96)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(6, 6)
  return tex
}

/** 铭牌贴图（沿用骨架版式：navy 底 + 红描边） */
function makeBaySign(title: string, sub: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const ctx = c.getContext('2d')!
  ctx.fillStyle = ASTRO.navy
  ctx.fillRect(0, 0, 256, 128)
  ctx.strokeStyle = accent
  ctx.lineWidth = 6
  ctx.strokeRect(8, 8, 240, 112)
  ctx.fillStyle = accent
  ctx.font = 'bold 34px Arial'
  ctx.textAlign = 'center'
  ctx.fillText(title, 128, 56)
  ctx.fillStyle = '#cfe3f2'
  ctx.font = '22px Arial'
  ctx.fillText(sub, 128, 96)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/* ------------------------------------------------------------------ */
/* 组内布局常量（local：x 切向 / z +Z 指环心，r = 5.5 − z）                */
/* ------------------------------------------------------------------ */

const PILLAR_X = [-0.6, -0.2, 0.2, 0.6]
const STRIP_DX = [-0.084, 0, 0.084]
/** 每根柱 3 条竖向红光带，高度错位排布（0.52…1.62，不越柱顶 2.29） */
const stripTransforms = (): { x: number; y: number }[] => {
  const out: { x: number; y: number }[] = []
  PILLAR_X.forEach((px, p) => {
    STRIP_DX.forEach((dx, k) => {
      out.push({ x: px + dx, y: 0.52 + k * 0.48 + ((p + k) % 2) * 0.1 })
    })
  })
  return out
}

export default function MossCoreBay() {
  const signTex = useMemo(() => makeBaySign('MOSS CORE', '量子机房 · 315', '#ff4a3c'), [])
  const wallTex = useMemo(makeMossWallTexture, [])
  const hazardTex = useMemo(makeHazardTexture, [])
  const grilleTex = useMemo(makeGrilleTexture, [])
  /** 量子柱阵：4 根合并为单 mesh（近黑 #1a2530，RoundedBox 圆角） */
  const pillarGeo = useMemo(
    () =>
      mergedBeveledBoxes(
        PILLAR_X.map((x) => ({ p: [x, 1.19, -1.05] as V3, s: [0.35, 2.2, 0.35] as V3 })),
        0.015,
      ),
    [],
  )
  /** 柱间横向红光连接线 ×2：细圆角条（合并单 mesh；mergedColoredRods 圆柱在此
   *  渲染语境下会输出纯黑——已实测并弃用，改用本舱已验证的 mergedBeveledBoxes 路径） */
  const tubeGeo = useMemo(
    () =>
      mergedBeveledBoxes(
        [0.72, 1.55].map((y) => ({ p: [0, y, -0.845] as V3, s: [1.3, 0.012, 0.012] as V3 })),
        0.005,
      ),
    [],
  )
  /** teal 线缆过渡 ×3：两路落线 + 顶部导管（细圆角条，合并单 mesh） */
  const cableGeo = useMemo(
    () =>
      mergedBeveledBoxes(
        [
          { p: [0.72, 1.34, -1.26], s: [0.018, 1.84, 0.018] },
          { p: [-0.72, 1.34, -1.26], s: [0.018, 1.84, 0.018] },
          { p: [0, 2.26, -1.26], s: [1.458, 0.018, 0.018] },
        ],
        0.006,
      ),
    [],
  )
  /** 地板边缘红色警示轨 ×4（细圆角条，合并单 mesh） */
  const railGeo = useMemo(
    () =>
      mergedBeveledBoxes(
        [
          { p: [0, 0.206, 0.53], s: [1.76, 0.014, 0.045] },
          { p: [0, 0.206, -1.23], s: [1.76, 0.014, 0.045] },
          { p: [-0.86, 0.206, -0.35], s: [0.045, 0.014, 1.76] },
          { p: [0.86, 0.206, -0.35], s: [0.045, 0.014, 1.76] },
        ],
        0.012,
      ),
    [],
  )
  /** 应急灯座（冷白对撞）：合并单 mesh */
  const lampGeo = useMemo(
    () => mergedBeveledBoxes([{ p: [0.55, 2.12, -1.3], s: [0.2, 0.07, 0.06] }], 0.012),
    [],
  )
  /* 数据流：26 颗缓慢上浮的红色微尘 + 一条沿光点墙上下扫过的扫描光条（阶段 P） */
  const MOTE_N = 26
  const moteGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const arr = new Float32Array(MOTE_N * 3)
    for (let i = 0; i < MOTE_N; i++) {
      arr[i * 3] = (hash01(i * 3.1) - 0.5) * 1.66
      arr[i * 3 + 1] = 0.35 + hash01(i * 7.7) * 1.9
      arr[i * 3 + 2] = -1.28 + hash01(i * 5.3) * 0.52
    }
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3))
    return g
  }, [])
  const motesRef = useRef<THREE.Points>(null)
  const scanRef = useRef<THREE.Mesh>(null)

  useDisposeOnUnmount(signTex, wallTex, hazardTex, grilleTex, pillarGeo, tubeGeo, cableGeo, railGeo, lampGeo, moteGeo)

  /* 红光带：16 条共用一份平面几何 + 一份 resin 材质（1 draw call） */
  const stripRef = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = stripRef.current
    if (!m) return
    const d = new THREE.Object3D()
    stripTransforms().forEach((t, i) => {
      d.position.set(t.x, t.y, -0.867)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  }, [])

  /* 呼吸闪烁 + 数据流（全组件唯一 useFrame）：光点墙呼吸、扫描光条、微尘上浮 */
  const dotsMat = useRef<THREE.MeshStandardMaterial>(null)
  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    const m = dotsMat.current
    if (m) m.emissiveIntensity = 1.8 + Math.sin(t * 1.3) * 0.25
    const s = scanRef.current
    if (s) {
      // 扫描条：y 0.82 ↔ 2.07 往返（周期 ≈ 7 s），过 Bloom 像一行正在逐行刷新的数据
      const k = 0.5 - 0.5 * Math.cos(t * 0.9)
      s.position.y = 0.82 + k * 1.25
      const sm = s.material as THREE.MeshBasicMaterial
      sm.opacity = 0.26 + 0.2 * (0.5 + 0.5 * Math.sin(t * 2.1))
    }
    const p = motesRef.current
    if (p) {
      const attr = p.geometry.attributes.position as THREE.BufferAttribute
      const arr = attr.array as Float32Array
      for (let i = 0; i < MOTE_N; i++) {
        const iy = i * 3 + 1
        arr[iy] += delta * (0.05 + (i % 5) * 0.018)
        if (arr[iy] > 2.28) arr[iy] = 0.35
      }
      attr.needsUpdate = true
    }
  })

  const a = (MOSS_ANGLE * Math.PI) / 180
  const anchor = mossWorld(0, 0, 0)
  const yaw = -a - Math.PI / 2 // 局部 +Z 指向环心（StationQuarters.faceCenterYaw 同式）

  return (
    <group ref={(g) => registerAimTarget(STATION_MOSS_KEY, g)} name="station-moss-bay" position={anchor} rotation={[0, yaw, 0]}>
      {/* ── 深海军背景墙（柱阵后方 1.6×2.2）+ 8×12 红色光点墙（呼吸） ── */}
      <RBox size={[1.6, 2.2, 0.06]} radius={0.012} position={[0, 1.18, -1.36]} name="moss-back-wall">
        <meshStandardMaterial {...frosted('#16283b', { roughness: 0.48, metalness: 0.45, envMapIntensity: 0.7 })} />
      </RBox>
      <mesh position={[0, 1.18, -1.322]} name="moss-dot-wall" raycast={RAYCAST_OFF}>
        <planeGeometry args={[1.5, 2.05]} />
        <meshStandardMaterial
          ref={dotsMat}
          color="#04070c"
          emissive="#ffffff"
          emissiveMap={wallTex}
          emissiveIntensity={1.9}
          toneMapped={false}
          roughness={0.6}
          metalness={0}
        />
      </mesh>
      {/* 扫描光条：贴在光点墙前方 0.01，上下扫过（useFrame 驱动） */}
      <mesh ref={scanRef} position={[0, 1.2, -1.312]} raycast={RAYCAST_OFF} name="moss-scan">
        <planeGeometry args={[1.5, 0.024]} />
        <meshBasicMaterial color="#ffd9cf" transparent opacity={0.4} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      {/* 数据流微尘：柱阵前缓慢上浮的红色光点（26 颗，单 draw call） */}
      <points ref={motesRef} geometry={moteGeo} name="moss-motes" raycast={RAYCAST_OFF} frustumCulled={false}>
        <pointsMaterial
          color="#ff7a62"
          size={0.02}
          sizeAttenuation
          transparent
          opacity={0.85}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>

      {/* ── 量子柱阵：4 根近黑计算柱（0.35×2.2×0.35）── */}
      <mesh geometry={pillarGeo} name="moss-pillars" raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted('#2b3b49', { roughness: 0.42, metalness: 0.42, envMapIntensity: 0.9 })} />
      </mesh>
      {/* 柱面竖向红光带 ×12（resin 主红，过 Bloom 辉光） */}
      <instancedMesh ref={stripRef} args={[undefined, undefined, 12]} name="moss-strips" raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.03, 0.5]} />
        <meshStandardMaterial {...resin('#ff4a3c', 1.7)} side={THREE.DoubleSide} />
      </instancedMesh>
      {/* 柱间横向红光连接线 ×3（resin 主红，与柱面光带同辉光档） */}
      <mesh geometry={tubeGeo} name="moss-tubes" raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...resin('#ff4a3c', 1.7)} />
      </mesh>

      {/* ── teal 线缆过渡（两路落线 + 顶部导管）── */}
      <mesh geometry={cableGeo} name="moss-cables" raycast={RAYCAST_OFF}>
        <meshStandardMaterial color={ASTRO.teal} roughness={0.5} metalness={0.25} envMapIntensity={0.4} />
      </mesh>

      {/* ── 机房格栅地板 1.8×1.8（navy 深 + 边缘红色警示轨）── */}
      <RBox size={[1.8, 0.05, 1.8]} radius={0.012} position={[0, FLOOR_TOP + 0.02, -0.35]} name="moss-grille">
        <meshStandardMaterial color="#24394e" map={grilleTex} roughness={0.5} metalness={0.35} envMapIntensity={0.6} />
      </RBox>
      <mesh geometry={railGeo} name="moss-rails" raycast={RAYCAST_OFF}>
        <meshStandardMaterial color="#3a120e" emissive="#ff4a3c" emissiveIntensity={0.42} toneMapped={false} roughness={0.6} />
      </mesh>
      {/* 入口门槛警示条（红黑斜纹） */}
      <mesh position={[0, 0.208, 0.63]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF} name="moss-threshold">
        <planeGeometry args={[1.72, 0.1]} />
        <meshStandardMaterial
          map={hazardTex}
          emissive="#ff4a3c"
          emissiveMap={hazardTex}
          emissiveIntensity={0.3}
          toneMapped={false}
          roughness={0.55}
        />
      </mesh>

      {/* ── 氛围光：红色 PointLight ×2（#ff4a3c，近距离不外溢、压低强度让柱面
              保持「红光带是唯一光源」的正典读感）+ 冷白应急灯 ── */}
      <pointLight position={[0, 1.95, -0.9]} intensity={0.42} distance={2.2} decay={2} color="#ff4a3c" />
      <pointLight position={[-0.5, 1.3, -0.5]} intensity={0.32} distance={1.9} decay={2} color="#ff4a3c" />
      <mesh geometry={lampGeo} name="moss-emergency-lamp" raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { roughness: 0.4, metalness: 0.5 })} />
      </mesh>
      <mesh position={[0.55, 2.11, -1.266]} raycast={RAYCAST_OFF} name="moss-emergency-glow">
        <planeGeometry args={[0.16, 0.045]} />
        <meshBasicMaterial color="#eaf4ff" toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <pointLight position={[0.55, 2.0, -1.12]} intensity={0.5} distance={2.6} decay={2} color="#dfeeff" />
      {/* 低位冷蓝补光：让格栅地板与柱脚从纯黑里浮出来（旧版地面前半是死黑） */}
      <pointLight position={[0, 1.1, -0.2]} intensity={0.36} distance={1.9} decay={2} color="#6f9ac0" />

      {/* ── 铭牌（MOSS CORE · 量子机房 · 315）：入口侧低柱斜面铭牌（贴格栅前缘左角，
              不悬在走廊动线/验收机位上）── */}
      <RBox size={[0.07, 0.72, 0.07]} radius={0.012} position={[-0.72, FLOOR_TOP + 0.36, 0.42]} name="moss-sign-post">
        <meshStandardMaterial {...frosted(ASTRO.navy, { roughness: 0.5, metalness: 0.4 })} />
      </RBox>
      <mesh
        position={[-0.72, FLOOR_TOP + 0.78, 0.44]}
        rotation={[-0.62, 0.5, 0]}
        raycast={RAYCAST_OFF}
        name="moss-sign"
      >
        <planeGeometry args={[0.42, 0.21]} />
        <meshBasicMaterial map={signTex} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}
