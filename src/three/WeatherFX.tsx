import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGame } from '../store/useStore'

/**
 * 环境层 · 近景暴风雪 + 体积雾 + 宏观渐进失焦（地球场景）
 * ----------------------------------------------------------------
 * 太空俯瞰保持纯净；相机拉近地表（距球心 < NEAR_R）时淡入：
 *   - 暴风雪粒子（Points，风向漂移 + 回绕，跟随相机平移）
 *   - FogExp2 冷灰雾（近地能见度衰减，营造冰原废土压迫感）
 *
 * P1-8 宏观渐进失焦（评审 §4.8 / S4，可开关样板）：
 *   机位距地心越过 MACRO_NEAR 后，雾密度随距离单调上升，雾色由近地冷灰
 *   过渡到远距大气蓝灰，远景在 3D 层渐进弱化；近景保持锐利。不引入后期
 *   DOF pass（留阶段十）；HUD / DOM 与 CSS blur 不受影响。
 *   回滚：URL 带 `?depthHaze=0` 关闭宏观失焦雾，回到只有近景风雪雾的现状。
 *
 * 全部在 useFrame 内按相机距离平滑过渡，不产生额外 Draw Call 以外的开销
 * （单 Points + 场景雾，符合 AGENTS.md 性能红线）。
 */

const COUNT = 900
const BOX = { x: 70, y: 26, z: 70 }
/** 距地心小于该值视为"近景"，启动风雪（地球 R=8） */
const NEAR_R = 15.5
const FAR_R = 19.0
/** 宏观失焦雾：MACRO_NEAR 起随距离增雾，MACRO_FAR 到全量 */
const MACRO_NEAR = 19.0
const MACRO_FAR = 36.0
const FOG_COLOR = new THREE.Color('#93a7bb')
const HAZE_COLOR = new THREE.Color('#54687e')
const FOG_MAX = 0.05
const HAZE_MAX = 0.012

/** 宏观渐进失焦开关：默认开启；`?depthHaze=0` 回滚到现状口径。 */
const DEPTH_HAZE_ENABLED =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('depthHaze') !== '0'

export default function WeatherFX() {
  const pointsRef = useRef<THREE.Points>(null)
  /** 柔边雪片贴图：替换默认方形点精灵，近地暴风雪不再读成白色纸屑 */
  const snowSprite = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 64
    const ctx = c.getContext('2d')!
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,0.95)')
    g.addColorStop(0.4, 'rgba(238,247,255,0.55)')
    g.addColorStop(1, 'rgba(225,240,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  useEffect(() => () => snowSprite.dispose(), [snowSprite])
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)

  const { positions, seeds } = useMemo(() => {
    const positions = new Float32Array(COUNT * 3)
    const seeds = new Float32Array(COUNT)
    for (let i = 0; i < COUNT; i++) {
      positions[i * 3] = (Math.random() - 0.5) * BOX.x
      positions[i * 3 + 1] = (Math.random() - 0.5) * BOX.y
      positions[i * 3 + 2] = (Math.random() - 0.5) * BOX.z
      seeds[i] = 0.6 + Math.random() * 0.8
    }
    return { positions, seeds }
  }, [])

  const sim = useRef({ t: 0, blend: 0 })

  // 卸载（切到月面 / 空间站 / 港区岛）时清掉本组件挂过的场景雾，避免污染别的场景
  useEffect(() => {
    return () => {
      if (scene.fog) scene.fog = null
    }
  }, [scene])

  useFrame((_, dt) => {
    const pts = pointsRef.current
    if (!pts) return
    // 防御性场景判定：本组件只服务地球宏观轨道视角；非地球场景 / 港区第一人称
    // 不挂任何雾（港区岛由 EarthScene 单独置 scene.fog=null，见该文件 useEffect）。
    const g = useGame.getState()
    if (g.planet !== 'earth' || g.playerMode) {
      pts.visible = false
      if (scene.fog) scene.fog = null
      return
    }
    const camWorld = camera.getWorldPosition(new THREE.Vector3())
    const camR = camWorld.length()
    // 近景权重：NEAR_R 内全开，FAR_R 外全关，中间平滑
    const w = THREE.MathUtils.clamp((FAR_R - camR) / (FAR_R - NEAR_R), 0, 1)
    sim.current.blend += (w - sim.current.blend) * Math.min(1, dt * 2.5)
    const blend = sim.current.blend
    pts.visible = blend > 0.02
    if (pts.visible) {
      // 雪：跟随相机（略前移），下落 + 风向漂移 + 盒内回绕
      sim.current.t += dt
      const t = sim.current.t
      pts.position.copy(camWorld)
      const arr = (pts.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array
      const windX = 5.5 + Math.sin(t * 0.4) * 2.0
      const windZ = 2.2 + Math.cos(t * 0.3) * 1.2
      for (let i = 0; i < COUNT; i++) {
        const s = seeds[i]
        let x = arr[i * 3] + windX * s * dt
        let y = arr[i * 3 + 1] - (3.2 + s * 2.4) * dt
        let z = arr[i * 3 + 2] + windZ * s * dt
        if (x > BOX.x / 2) x -= BOX.x
        if (y < -BOX.y / 2) y += BOX.y
        if (z > BOX.z / 2) z -= BOX.z
        arr[i * 3] = x
        arr[i * 3 + 1] = y
        arr[i * 3 + 2] = z
      }
      ;(pts.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
      const mat = pts.material as THREE.PointsMaterial
      mat.opacity = 0.75 * blend
    }

    // 宏观失焦权重：越过 MACRO_NEAR 后随地心距单调上升（smoothstep 曲线）；
    // 与近景风雪雾叠加，近景维持原 15.5→19 口径，远景渐进弱化 3D 层。
    const hazeT = DEPTH_HAZE_ENABLED
      ? THREE.MathUtils.clamp((camR - MACRO_NEAR) / (MACRO_FAR - MACRO_NEAR), 0, 1)
      : 0
    const hazeW = hazeT * hazeT * (3 - 2 * hazeT)
    const density = FOG_MAX * blend + HAZE_MAX * hazeW
    if (density > 0.0008) {
      if (!scene.fog) scene.fog = new THREE.FogExp2(FOG_COLOR, 0)
      const fog = scene.fog as THREE.FogExp2
      fog.color.copy(FOG_COLOR).lerp(HAZE_COLOR, hazeW)
      fog.density = density
    } else if (scene.fog) {
      scene.fog = null
    }
  })

  return (
    <points ref={pointsRef} frustumCulled={false} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={snowSprite}
        color="#e8f0f8"
        size={0.12}
        sizeAttenuation
        transparent
        opacity={0}
        depthWrite={false}
      />
    </points>
  )
}
