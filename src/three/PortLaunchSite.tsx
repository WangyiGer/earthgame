/* eslint-disable react-refresh/only-export-components -- 拆分入口：保留默认导出并统一再导出拆出模块 */
import type { V3 } from './portLaunchKit'
import { useMats } from './portLaunchKit'
import { LaunchMount, LaunchPadEffects, LaunchVehicle, ServiceTower } from './portLaunchRocket'
import { Apron, Containers, ControlBunker, CrawlerTransporter, Floodlights, FuelFarm, LightningMasts, WaterTower } from './portLaunchSiteProps'

export default function PortLaunchSite({
  position = [18, 0, -50],
}: {
  position?: V3
}) {
  const mats = useMats()
  return (
    <group name="port-launch-site" position={position}>
      <Apron mats={mats} />
      <LaunchMount mats={mats} />
      <LaunchVehicle mats={mats} />
      <LaunchPadEffects />
      <ServiceTower mats={mats} />
      <LightningMasts mats={mats} />
      <Floodlights mats={mats} />
      <FuelFarm mats={mats} />
      <WaterTower mats={mats} />
      <ControlBunker mats={mats} />
      <CrawlerTransporter mats={mats} />
      <Containers mats={mats} />
    </group>
  )
}

/* ---- 拆出模块统一再导出（外部 from './PortLaunchSite' 导入不变） ---- */
export type { V3, Mats } from './portLaunchKit'
export { useMats, Glow, LightShaft, PUFF_COUNT, JET_COUNT, SPARK_COUNT, useSmokeTexture } from './portLaunchKit'
export { LaunchMount, LaunchVehicle, ServiceTower, LaunchPadEffects } from './portLaunchRocket'
export { Floodlights, LightningMasts, FuelFarm, WaterTower, ControlBunker, CrawlerTransporter, Containers, Apron } from './portLaunchSiteProps'
