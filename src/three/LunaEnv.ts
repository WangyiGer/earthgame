/**
 * LunaEnv —— 月面 IBL 环境图（PMREM 的源场景）
 * =================================================================
 * 原文件丢失。LunaScene 用它喂 `PMREMGenerator.fromScene(envScene, 0.04)`，
 * 因此这里只需要"能被烘成环境贴图的一小块宇宙"：
 *   - 深空底色球（BackSide，避免相机看到内壁缺口）
 *   - 月壤反照盘（暖灰，给舱体底面一点回弹光）
 *   - 太阳光板（冷白高亮）+ 地球反照板（蓝）
 * 不放任何灯光：PMREM 只认自发光/基础色，真实灯在这里没有意义。
 */
import * as THREE from 'three'

export function buildLunarEnvScene(): THREE.Scene {
  const scene = new THREE.Scene()

  // 深空：足够大的内壁球，半径 60 保证 PMREM 的六个面都落在球内
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(60, 24, 16),
    new THREE.MeshBasicMaterial({ color: '#0a0c11', side: THREE.BackSide }),
  )
  scene.add(sky)

  // 月壤反照：一块 120m 的圆盘，颜色取月面 albedo 的暖灰
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(70, 32),
    new THREE.MeshBasicMaterial({ color: '#8b8478' }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -1.5
  scene.add(ground)

  // 太阳：低角度的大光板（月面掠射光的来源）
  const sun = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 9),
    new THREE.MeshBasicMaterial({ color: '#fff3e2', side: THREE.DoubleSide }),
  )
  sun.position.set(34, 26, -18)
  sun.lookAt(0, 0, 0)
  scene.add(sun)

  // 地球反照：蓝色球体，挂在太阳侧后方
  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(5.5, 24, 16),
    new THREE.MeshBasicMaterial({ color: '#2f5f96' }),
  )
  earth.position.set(-30, 16, 24)
  scene.add(earth)

  return scene
}
