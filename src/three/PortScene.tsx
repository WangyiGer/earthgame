/**
 * PortScene —— 港区独立场景（`?view=port`）
 * =================================================================
 * 背景：`EarthPortIsland` 在源码里完整存在（10 类 1:1 GLB 建筑 + 海面/海堤/
 * 远景剪影 + 质量驱动器 + 矿运车 + 发射场），但地球宏观场景在 §245 之后
 * 只保留轨道视角，岛体没有被任何场景挂载，等于一整套内容成了死代码。
 *
 * §304 起布光为黄昏调校（冷蓝天光 + 低角度暖色主光，与 PortEnvironment 的
 * 日落天空/海面配套）；§306 起港区**只有玩家视角**：场景挂载即自动进入第一人称
 * WALK（见 PortAutoPlayerView），不再提供轨道上帝视角与切换。
 */
import { Suspense, useEffect } from 'react'
import EarthPortIsland from './EarthPortIsland'
import PortConstruction from './port/PortConstruction'
import ElevatorTether from './port/ElevatorTether'
import { SUN_POSITION } from './earth/EarthSun'
import FirstPersonController from './FirstPersonController'
import { useGame } from '../store/useStore'

/**
 * §306 港区自动进入玩家视角：挂载即 setPlayerMode(true) + enterWalk()。
 * 必须排在 FirstPersonController 之后：React 同层 effect 按树序执行，
 * 这样 registerWalkEntry 已登记第一人称入口位姿，CameraModeController 的
 * 600ms 过渡才有插值终点（相机从初始机位平滑落到眼高）。
 * 若相机状态机不在 ORBIT（例如从月面 WALK 直接点「港区」进来），
 * 保持 WALK 即可，不重复触发过渡。
 */
function PortAutoPlayerView() {
  useEffect(() => {
    const s = useGame.getState()
    s.setPlayerMode(true)
    if (s.cameraMode === 'ORBIT') s.enterWalk()
  }, [])
  return null
}

export default function PortScene() {
  return (
    <>
      <color attach="background" args={['#070f1c']} />
      <fog attach="fog" args={['#708ba0', 130, 540]} />

      {/* 极地冷晨昏布光（冰封海岸）：冷蓝天光托起雪地，低角度偏冷淡金主光拉长阴影；
          白墙/雪面在 ACES 下保持层次，不再出现暖橙黄昏的「海滨度假」感 */}
      <hemisphereLight args={['#9db8d6', '#263241', 0.74]} />
      <ambientLight intensity={0.24} color="#8aa6c4" />
      <directionalLight
        position={SUN_POSITION}
        intensity={1.85}
        color="#ffdcc0"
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
        <ElevatorTether />
        <PortConstruction />
      </Suspense>
      {/* 港区步行：area='port'，出生点岛心，E 触发发射/升降梯/施工（按 playerMode 激活） */}
      <FirstPersonController area="port" />
      {/* §306 港区只有玩家视角：挂载即进入第一人称（必须排在 FirstPersonController 之后） */}
      <PortAutoPlayerView />
    </>
  )
}
