import { useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGame } from '../../store/useStore'
import { rocketLiftAt } from '../lunarLaunch'
import { launchFlightTime, liftTime } from '../rocketTimeline'

/**
 * 发射高度雾
 * ------------------------------------------------------------
 * 远景月面盘半径 1100。第三视角宽景在 70+ 单位高度回拉时，
 * 远端地形会以硬边/高频颗粒留在画面里，和"越飞越远"的观感打架。
 * 这里用一层 FogExp2 随箭体高度渐入：
 *   · 镜头到箭体只有几十单位，箭体本身几乎不被雾吃掉。
 * §186 视觉升级：加一层极低的基底大气密度（BASE_HAZE 0.0012）——
 *   真空里不该有雾，但完全没有空气感的月面缺少距离层次（近景与远景一样清晰）。
 *   0.0012 在 30m 行走距离只有 0.13% 影响（贴地红线不受干扰），
 *   在 200m 俯瞰约 5.6%、1100 远景环约 82%，把"灰盘"变成有纵深的地表。
 *   §265 月面可探索半径扩到 2.4km 后，0.0012 在 2.4km 处透过率只剩约 0.2%，
 *   外圈山脊会被整片雾吃掉，看起来又回到「一块平灰盘」。基底压到 0.00018，
 *   2.4km 处仍保留约 83% 地形色，近景 100m 内几乎无感。
 *   月面场景 fog 仍由本组件独占，不与 WeatherFX 抢 scene.fog。
 */
const BASE_HAZE = 0.00018

export default function LaunchFog() {
  const fog = useRef<THREE.FogExp2>(null)

  useFrame((state, delta) => {
    if (!fog.current) return
    const gs = useGame.getState().gameState
    const active = gs === 'ROCKET_BOARDING' || gs === 'ROCKET_FLIGHT'
    const lift = active
      ? rocketLiftAt(liftTime(launchFlightTime(state.clock.elapsedTime)))
      : 0
    // §201 交会/对接段零雾：真空里没有大气，12 km 外的站体与地球弧线必须全清晰
    //（旧 BASE_HAZE 0.0012 在 1420 单位距离雾化 ~94%，会把 10.5 km 站体完全吞掉）
    const vacuum = gs === 'ROCKET_APPROACH' || gs === 'ROCKET_DOCKING' || gs === 'SCENE_TRANSITION'
    const target = vacuum ? 0 : BASE_HAZE + (active ? Math.min(0.0022, Math.max(0, (lift - 12) / 60) * 0.0022) : 0)
    fog.current.density = THREE.MathUtils.damp(
      fog.current.density,
      target,
      4,
      Math.min(delta, 0.25),
    )
  })

  return <fogExp2 ref={fog} attach="fog" args={['#0a1420', 0]} />
}
