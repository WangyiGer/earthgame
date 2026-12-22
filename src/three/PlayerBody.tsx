/**
 * PlayerBody —— 第一人称"自己的身体"（低头能看到腿/手）
 * =================================================================
 * 原文件丢失。SceneCanvas 在 playerMode 时挂载它；注释写明"改成进局即挂载
 * （隐藏态 useFrame 首行就 return），让 PlayerBody 在空闲期预热"。
 *
 * 本版按这个契约重建：跟随相机、按区域眼高换算身高、只做深色舱外服 +
 * 橙色反光条。地球港区/站内是缩尺场景，直接用 WALK_EYE 的比例换算，
 * 不做第二套骨骼。头部不建（相机就在头部位置，建了会糊住视野）。
 */
import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useGame } from '../store/useStore'
import { WALK_EYE } from './camera/groundHeight'

/** §BE 导出给 StationPrewarm 的预热替身（到站前编译宇航服材质的 program；颜色变化不改 program key） */
export const PLAYER_BODY_SUIT = '#2b3846'
export const PLAYER_BODY_SUIT_DARK = '#141d26'
export const PLAYER_BODY_ACCENT = '#d9622c'
const SUIT = PLAYER_BODY_SUIT
const SUIT_DARK = PLAYER_BODY_SUIT_DARK
const ACCENT = PLAYER_BODY_ACCENT

// 每帧复用的临时对象：useFrame 里不再 new Vector3/Quaternion/Euler
const TMP_POS = new THREE.Vector3()
const TMP_QUAT = new THREE.Quaternion()
const TMP_EULER = new THREE.Euler()

type V3 = [number, number, number]
function capsule(radius: number, length: number, capSeg: number, radialSeg: number, p: V3, rz = 0): THREE.BufferGeometry {
  const g = new THREE.CapsuleGeometry(radius, length, capSeg, radialSeg)
  if (rz) g.rotateZ(rz)
  return g.translate(p[0], p[1], p[2])
}
function box(s: V3, p: V3): THREE.BufferGeometry {
  return new THREE.BoxGeometry(s[0], s[1], s[2]).translate(p[0], p[1], p[2])
}
function mergeBucket(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(list, false)
  list.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

/**
 * §BW：宇航服原来 10 个独立 <mesh>（每件一个内联材质，13 次 draw 含阴影）→ 按涂装合并为 3 个几何：
 * 主色舱外服（骨盆 + 双臂 + 双腿）· 深色件（双肩 + 双靴）· 橙色胸口反光条。
 * 件的位置 / 尺寸 / 旋转与原 JSX 一一对应，仅把同色件的 roughness / metalness 取中值统一
 * （躯干/手臂/腿 0.72–0.75 → 0.73，肩/靴 0.8–0.9 → 0.85；只在低头看自己腿脚时可见）。
 */
type BodyGeos = { suit: THREE.BufferGeometry; dark: THREE.BufferGeometry; accent: THREE.BufferGeometry }
let bodyCache: BodyGeos | null = null
function getBodyGeos(): BodyGeos {
  if (bodyCache) return bodyCache
  bodyCache = {
    suit: mergeBucket([
      capsule(0.19, 0.42, 6, 12, [0, 0.92, 0]), // 骨盆 + 躯干
      capsule(0.062, 0.42, 4, 8, [0.25, 0.9, 0], -0.08), // 右臂
      capsule(0.062, 0.42, 4, 8, [-0.25, 0.9, 0], 0.08), // 左臂
      capsule(0.082, 0.5, 4, 8, [0.105, 0.42, 0]), // 右腿
      capsule(0.082, 0.5, 4, 8, [-0.105, 0.42, 0]), // 左腿
    ]),
    dark: mergeBucket([
      capsule(0.075, 0.16, 4, 8, [0.19, 1.14, 0], -0.35), // 右肩
      capsule(0.075, 0.16, 4, 8, [-0.19, 1.14, 0], 0.35), // 左肩
      box([0.16, 0.16, 0.28], [0.105, 0.08, -0.03]), // 右靴（厚底是原片的辨识点）
      box([0.16, 0.16, 0.28], [-0.105, 0.08, -0.03]), // 左靴
    ]),
    accent: box([0.22, 0.045, 0.02], [0, 1.03, -0.185]), // 胸口反光条
  }
  return bodyCache
}

export default function PlayerBody() {
  const camera = useThree((s) => s.camera)
  const root = useRef<THREE.Group>(null)
  const cameraMode = useGame((s) => s.cameraMode)
  const planet = useGame((s) => s.planet)
  const gameState = useGame((s) => s.gameState)

  useFrame(() => {
    const g = root.current
    if (!g) return
    const walk = cameraMode === 'WALK' && gameState === 'FPS_ACTIVE'
    g.visible = walk
    if (!walk) return

    // 身高换算：眼高 1.65 是 1:1 米；站内 0.54 / 港区 0.22 是缩尺
    const eye = planet === 'luna' ? WALK_EYE.luna : planet === 'earth' ? WALK_EYE.earth : WALK_EYE.station
    const k = eye / WALK_EYE.luna
    g.scale.setScalar(k)

    const p = camera.getWorldPosition(TMP_POS)
    g.position.set(p.x, p.y - eye, p.z)
    // 只取水平朝向：pitch 时不把身体跟着仰俯，否则低头会看到自己的大腿
    const q = camera.getWorldQuaternion(TMP_QUAT)
    const e = TMP_EULER.setFromQuaternion(q, 'YXZ')
    g.rotation.set(0, e.y, 0)
  })

  const geos = getBodyGeos()

  return (
    <group ref={root} visible={false} name="player-body">
      {/* 主色舱外服：躯干 + 双臂 + 双腿（1 mesh） */}
      <mesh geometry={geos.suit} castShadow raycast={() => null}>
        <meshStandardMaterial color={SUIT} roughness={0.73} metalness={0.15} />
      </mesh>
      {/* 深色件：双肩 + 月面靴（1 mesh） */}
      <mesh geometry={geos.dark} castShadow raycast={() => null}>
        <meshStandardMaterial color={SUIT_DARK} roughness={0.85} metalness={0.075} />
      </mesh>
      {/* 胸口反光条（不投影，1 mesh） */}
      <mesh geometry={geos.accent} castShadow={false} raycast={() => null}>
        <meshStandardMaterial color={ACCENT} emissive={ACCENT} emissiveIntensity={0.25} roughness={0.5} />
      </mesh>
    </group>
  )
}
