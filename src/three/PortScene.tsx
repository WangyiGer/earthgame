/**
 * PortScene —— 港区独立观察场景（`?view=port`）
 * =================================================================
 * 背景：`EarthPortIsland` 在源码里完整存在（10 类 1:1 GLB 建筑 + 海面/海堤/
 * 远景剪影 + 质量驱动器 + 矿运车 + 发射场），但地球宏观场景在 §245 之后
 * 只保留轨道视角，岛体没有被任何场景挂载，等于一整套内容成了死代码。
 *
 * 这里给岛体一个轻量宿主：轨道相机 + 三点光（§304 起为黄昏调校的冷蓝天光 +
 * 低角度暖色主光，与 PortEnvironment 的日落天空/海面配套）。
 */
import { Suspense } from 'react'
import EarthPortIsland from './EarthPortIsland'
import PortConstruction from './port/PortConstruction'
import { SUN_POSITION } from './earth/EarthSun'
import FirstPersonController from './FirstPersonController'

export default function PortScene() {
  return (
    <>
      <color attach="background" args={['#0b1626']} />
      <fog attach="fog" args={['#3d4660', 150, 560]} />

      {/* §304 黄昏布光：冷蓝天光托暗部，低角度暖橙主光（与日落天空同一方位）；
          主光从 2.6 降到 1.7，避免白墙/停机坪在 ACES 下过曝成一片白 */}
      <hemisphereLight args={['#a6c0dd', '#2b2f3a', 0.68]} />
      <ambientLight intensity={0.27} color="#86a3c6" />
      <directionalLight
        position={SUN_POSITION}
        intensity={1.7}
        color="#ffd3a4"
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
        {/* §304 港区视图恢复完整外观：全部静态建筑（GLB）+ UEG 基地核心区；地球宏观场景仍按 §275 精简 */}
        <EarthPortIsland full />
        <PortConstruction />
      </Suspense>
      {/* 港区步行：area='port'，出生点岛心，E 触发发射/升降梯（按 playerMode 激活） */}
      <FirstPersonController area="port" />
    </>
  )
}
