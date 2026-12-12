/**
 * StationEnv —— 空间站内部 IBL 环境图（PMREM 源场景）
 * =================================================================
 * 原文件丢失。StationInterior 用它喂 PMREMGenerator.fromScene，
 * 作用与月面的 LunaEnv 相同：给站内金属/玻璃一层"舱内反射"，
 * 否则没有 envMap 的金属在窄走廊里会渲成黑块。
 *
 * 站内比月面更暗、更冷：深蓝舱壁 + 顶部暖白灯带 + 侧舷窗的青蓝光。
 */
import * as THREE from 'three'
import { ASTRO } from './StationAstroneerKit'

export function buildStationEnvScene(): THREE.Scene {
  const scene = new THREE.Scene()

  // 舱内壳：深蓝，BackSide
  scene.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(30, 20, 14),
      new THREE.MeshBasicMaterial({ color: ASTRO.navy, side: THREE.BackSide }),
    ),
  )

  // 顶部灯带：一条水平的暖白环，烘出天花板的高光方向
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(6, 0.35, 8, 48),
    new THREE.MeshBasicMaterial({ color: ASTRO.honey }),
  )
  ring.rotation.x = Math.PI / 2
  ring.position.y = 6.5
  scene.add(ring)

  // 舷窗侧光：青蓝大板，给舱壁/扶手一条冷边
  const window = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 5),
    new THREE.MeshBasicMaterial({ color: ASTRO.glass, side: THREE.DoubleSide }),
  )
  window.position.set(-9, 3.6, 4)
  window.lookAt(0, 1.4, 0)
  scene.add(window)

  // 地板上的一点反照，避免纯黑底部把舱体下部吃掉
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(9, 24),
    new THREE.MeshBasicMaterial({ color: ASTRO.softGrey }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = 0.15
  scene.add(floor)

  return scene
}
