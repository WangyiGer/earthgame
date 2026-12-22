/* eslint-disable react-refresh/only-export-components -- 拆分入口：保留默认导出并统一再导出拆出模块 */
import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Grid } from '@react-three/drei'
import { PORT_BUILDINGS, PORT_GRID, PORT_LAUNCH_PAD_LOCAL, PORT_RADIUS } from './earthPortLayout'
import { collisionRegistry } from './collisionRegistry'
import PortEnvironment from './PortEnvironment'
import PortLaunchSite from './PortLaunchSite'
import PortUegBase from './PortUegBase'
import PortVegetation from './PortVegetation'
import { SUN_POSITION } from './earth/EarthSun'
import { beatPort } from './portReady'
import { portOriginBus } from '../lib/portOriginBus'
import EarthPortStreets from './earth/EarthPortStreets'
import type { OBB } from '../game/physics'
import { BuildingNode } from './portIslandBuildings'
import { PortGroundLayer } from './portIslandGround'
import FrozenDistrict from './FrozenDistrict'
import { PORT_FUNCTIONAL_BUILDINGS, SHOW_PORT_STATIC_BUILDINGS, getApronPbrMaps, getApronTex } from './portIslandKit'

/**
 * 碰撞足迹必须注册在「世界坐标」：collisionRegistry.blockedAt(x, z) 收到的是
 * PlayerController 的 player.position（scene 世界系），ModelWrapper 也用 centerW
 * 注册。岛 group 由 EarthScene 定位到 earthSpawn.position（球面锚点，非世界原点），
 * 若直接用局部 b.x/b.z 注册，查询与注册会错位：气闸挡不住、远处建筑反而误挡。
 * 故把局部足迹平移 origin 后再注册；渲染仍使用局部坐标（group 已完成定位）。
 */
function usePortCollisions(origin: [number, number, number], full = false) {
  const ox = origin[0]
  const oz = origin[2]
  useLayoutEffect(() => {
    for (const b of PORT_BUILDINGS) {
      if (!SHOW_PORT_STATIC_BUILDINGS && !full && !PORT_FUNCTIONAL_BUILDINGS.has(b.id)) continue
      const id = `port:${b.id}`
      const wx = ox + b.x
      const wz = oz + b.z
      if (b.shape === 'circle') {
        collisionRegistry.register({ id, x: wx, z: wz, r: b.size[0] / 2 })
      } else {
        const obb: OBB = {
          cx: wx,
          cz: wz,
          hw: b.size[0] / 2,
          hd: b.size[2] / 2,
          rot: b.yaw,
        }
        collisionRegistry.register({ id, x: wx, z: wz, r: b.size[0] / 2, obb })
      }
    }
    return () => {
      for (const b of PORT_BUILDINGS) collisionRegistry.unregister(`port:${b.id}`)
    }
  }, [ox, oz, full])
}

function usePortActiveProbe() {
  useLayoutEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __portActive?: boolean }).__portActive = true
    return () => {
      delete (window as unknown as { __portActive?: boolean }).__portActive
    }
  }, [])
}

/* ---------------- 主组件 ---------------- */

/**
 * 港区渲染心跳（§254）：岛体真的在出帧时每帧 beat 一次。
 * 加载期整棵岛体会被 Suspense 反复挂载—卸载，effect cleanup 的时序不可靠，
 * 用「500ms 内有没有心跳」判断它是否还在画面上，给 LoadingOverlay 兜提示。
 */
function PortHeartbeat() {
  useFrame(() => beatPort())
  return null
}

/** @param origin 岛 group 的世界坐标（EarthScene 传入 earthSpawn.position），用于碰撞足迹平移
 *  @param full §304 完整港区外观：渲染全部静态建筑（tank/dome/hangar/tower/shed）与 UEG 基地核心区；
 *              `?view=port`（PortScene）传 true，地球宏观场景沿用默认 false。 */
const PORT_ISLAND_ORIGIN: [number, number, number] = [0, 0, 0]

export default function EarthPortIsland({
  origin = PORT_ISLAND_ORIGIN,
  full = false,
}: { origin?: [number, number, number]; full?: boolean } = {}) {
  usePortCollisions(origin, full)
  usePortActiveProbe()
  // §261 港区方位 HUD：把岛的世界落点发布给 DOM 层（纯平移，无 yaw）
  // 依赖必须拆成标量：origin 默认值是字面量数组时每次渲染都是新引用，
  // 用 [origin] 会让 publish/cleanup 每帧成对触发，DOM 侧读到的常是 null。
  // §CM：origin 拆成标量再进依赖（与旧写法语义相同，消掉 complex expression 告警）
  const originX = origin[0]
  const originZ = origin[2]
  useEffect(() => {
    portOriginBus.publish({ x: originX, z: originZ })
    return () => portOriginBus.publish(null)
  }, [originX, originZ])
  // 港区铺装：混凝土板块贴图（板块拼缝 + 污渍 + 轮胎痕），一整张贴图 = 24m
  const groundMat = useMemo(() => {
    const tex = getApronTex()
    const tile = 24
    tex.repeat.set((PORT_RADIUS * 2) / tile, (PORT_RADIUS * 2) / tile)
    const pbr = getApronPbrMaps()
    pbr.normalMap.repeat.copy(tex.repeat)
    pbr.roughnessMap.repeat.copy(tex.repeat)
    return new THREE.MeshStandardMaterial({
      map: tex,
      normalMap: pbr.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.1,
    })
  }, [])
  const sunDir = useMemo<[number, number, number]>(() => {
    const v = new THREE.Vector3(...SUN_POSITION).sub(new THREE.Vector3(...origin)).normalize()
    return [v.x, v.y, v.z]
  }, [origin])

  return (
    <group name="earth-port-island">
      <PortHeartbeat />
      {/* 环境壳：天空穹顶 / 海面 / 海堤 / 远景剪影（M2，见 PortEnvironment.tsx） */}
      <PortEnvironment sunDir={sunDir} />

      {/* 岛地面：以出生点为中心、半径 PORT_RADIUS 的圆形铺装（与海堤 r=88 及软墙同源，消除方角探出海面）。 */}
      <mesh name="build-ground-port" material={groundMat} position={[0, -0.09, 0]} receiveShadow>
        <cylinderGeometry args={[PORT_RADIUS, PORT_RADIUS, 0.2, 96]} />
      </mesh>

      {/* 港区地面层：落位坪标线 / 泛光灯塔 / 灯塔 / 货箱堆 / 桥架 / 风机 / 服务车（纯视觉） */}
      <PortGroundLayer />

      {/* §202e 港区街道氛围层：灯柱/引导标线/指示牌/指挥中心门头/停机坪（纯视觉零碰撞） */}
      <EarthPortStreets />
      {/* 建造网格（仅建造态由外部条件控制时可见；这里常驻淡网格作地面肌理，
          配合板块铺装降饱和，只保留若隐若现的工业划线感） */}
      <Grid
        position={[0, 0.02, 0]}
        cellSize={PORT_GRID}
        sectionSize={PORT_GRID * 5}
        cellColor="#182a34"
        sectionColor="#1e4653"
        cellThickness={0.35}
        sectionThickness={0.65}
        fadeDistance={70}
        fadeStrength={1.5}
        infiniteGrid
      />

      {/* 港区边缘生态：树列 / 绿篱，给硬质码头一条宜居边界 */}
      <PortVegetation />

      {PORT_BUILDINGS.filter((b) => full || SHOW_PORT_STATIC_BUILDINGS || PORT_FUNCTIONAL_BUILDINGS.has(b.id)).map((b) => (
        <BuildingNode key={b.id} b={b} />
      ))}

      {/* 南侧轨道发射工位：发射台 / 火箭 / 脐带塔 / 泛光灯 / 燃料与水塔 / 运输车 */}
      <PortLaunchSite position={[PORT_LAUNCH_PAD_LOCAL[0], 0, PORT_LAUNCH_PAD_LOCAL[1]]} />

      {/* UEG 地球基地核心区：地球宏观场景不渲染（§275）；§304 起 `?view=port` 完整港区恢复 */}
      {(full || SHOW_PORT_STATIC_BUILDINGS) && <PortUegBase origin={origin} />}
      {/* 冰封城市近景街区（东南侧翼，可步行带碰撞；`?view=port` 完整港区才挂） */}
      {full && <FrozenDistrict origin={origin} />}
    </group>
  )
}

/* ---- 拆出模块统一再导出（外部 from './EarthPortIsland' 导入不变） ---- */
export { ALLOY, ALLOY_DARK, STEEL, CYAN, GOLD, SHOW_PORT_STATIC_BUILDINGS, PORT_FUNCTIONAL_BUILDINGS, useAlloy, GlowStrip, getApronTex, getHazardTex, getPadDecalTex, HazardBand } from './portIslandKit'
export { PortGroundLayer } from './portIslandGround'
export { BuildingNode } from './portIslandBuildings'
