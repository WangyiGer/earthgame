/**
 * PortScene —— 港区独立观察场景（`?view=port`）
 * =================================================================
 * 背景：`EarthPortIsland` 在源码里完整存在（10 类 1:1 GLB 建筑 + 海面/海堤/
 * 远景剪影 + 质量驱动器 + 矿运车 + 发射场），但地球宏观场景在 §245 之后
 * 只保留轨道视角，岛体没有被任何场景挂载，等于一整套内容成了死代码。
 *
 * 这里给岛体一个轻量宿主：轨道相机 + 三点光，不做第一人称（港区的行走
 * 控制器属于另一条待接的线，先保证"看得见、能看发射"）。
 */
import { Suspense } from 'react'
import EarthPortIsland from './EarthPortIsland'
import PortConstruction from './port/PortConstruction'
import { SUN_POSITION } from './earth/EarthSun'
import FirstPersonController from './FirstPersonController'

export default function PortScene() {
  return (
    <>
      <color attach="background" args={['#16242f']} />
      <fog attach="fog" args={['#2a3e4c', 160, 520]} />

      {/* 冷灰天光：海雾环境里阴影要软，主光偏暖模拟低角度太阳 */}
      <hemisphereLight args={['#d8e8f4', '#2a3238', 0.8]} />
      <ambientLight intensity={0.45} color="#a8c4d8" />
      <directionalLight
        position={SUN_POSITION}
        intensity={2.6}
        color="#ffe6cd"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={1}
        shadow-camera-far={260}
        shadow-camera-left={-90}
        shadow-camera-right={90}
        shadow-camera-top={90}
        shadow-camera-bottom={-90}
        shadow-bias={-0.0004}
      />

      <Suspense fallback={null}>
        <EarthPortIsland />
        <PortConstruction />
      </Suspense>
      {/* 港区步行：area='port'，出生点岛心，E 触发发射/升降梯（按 playerMode 激活） */}
      <FirstPersonController area="port" />
    </>
  )
}
