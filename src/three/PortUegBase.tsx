/* eslint-disable react-refresh/only-export-components -- 拆分入口：保留默认导出并统一再导出拆出模块 */
import { useLayoutEffect } from 'react'
import { UEG_BASE_BUILDINGS, type UegBaseBuilding } from './earthPortLayout'
import { collisionRegistry } from './collisionRegistry'
import type { OBB } from '../game/physics'
import { Armory, Barracks, Checkpoint, CommandCenter, CommsMast, FieldHospital, GuardTower, OperationsAnnex, UegGround, UegPlaza, WaterTower } from './portUegBuildings'
import { Airfield, ContainerYard, ControlTower, FenceLine, FuelFarm, HangarBlock, Quay, Warehouse } from './portUegLogistics'

function useUegCollisions(origin: [number, number, number]) {
  const ox = origin[0]
  const oz = origin[2]
  useLayoutEffect(() => {
    for (const b of UEG_BASE_BUILDINGS) {
      const id = `ueg:${b.id}`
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
      for (const b of UEG_BASE_BUILDINGS) collisionRegistry.unregister(`ueg:${b.id}`)
    }
  }, [ox, oz])
}

function useUegProbe() {
  useLayoutEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __portUeg?: { buildings: number; present: boolean } }).__portUeg = {
      buildings: UEG_BASE_BUILDINGS.length,
      present: true,
    }
    return () => {
      delete (window as unknown as { __portUeg?: unknown }).__portUeg
    }
  }, [])
}

function find(id: string): UegBaseBuilding {
  const b = UEG_BASE_BUILDINGS.find((x) => x.id === id)
  if (!b) throw new Error(`UEG 基地缺少布局 ${id}`)
  return b
}

/* ---------------- 主组件 ---------------- */

export default function PortUegBase({ origin = [0, 0, 0] }: { origin?: [number, number, number] }) {
  useUegCollisions(origin)
  useUegProbe()

  return (
    <group name="port-ueg-base">
      <UegGround />
      <Checkpoint west={find('checkpoint-west')} east={find('checkpoint-east')} />
      <CommandCenter b={find('command')} />
      <Barracks b={find('barracks')} />
      <FieldHospital b={find('hospital')} />
      <OperationsAnnex b={find('operations')} />
      <Armory b={find('armory')} />
      <GuardTower b={find('guard-west')} />
      <GuardTower b={find('guard-east')} />
      <WaterTower b={find('water-tower')} />
      <CommsMast b={find('comms')} />
      <UegPlaza />
      <HangarBlock b={find('hangar-left')} name="ueg-hangar" big />
      <FuelFarm a={find('fuel-a')} b={find('fuel-b')} />
      <HangarBlock b={find('air-hangar')} name="ueg-air-hangar" />
      <ControlTower b={find('control-tower')} />
      <Warehouse b={find('warehouse')} />
      <Barracks b={find('barracks-right')} label="ueg-barracks-east" />
      <Airfield />
      <ContainerYard />
      <Quay />
      <FenceLine from={[-17, -34]} to={[-30, -34]} />
      <FenceLine from={[17, -34]} to={[31, -34]} />
      <FenceLine from={[32, -34]} to={[60, -34]} />
      <FenceLine from={[32, -34]} to={[32, -14]} />
    </group>
  )
}

/* ---- 拆出模块统一再导出（外部 from './PortUegBase' 导入不变） ---- */
export { MAT, getHazardMaterial, UegEmblemMaterial, FlagMaterial, SignMaterial, GlowStrip, HazardBand, Floodlight, WindowStrip, Antenna, SatelliteDish, SearchBeam, RADIAL_LINES } from './portUegKit'
export { UegGround, Checkpoint, CommandCenter, Barracks, FieldHospital, OperationsAnnex, Armory, GuardTower, WaterTower, CommsMast, UegPlaza } from './portUegBuildings'
export { HangarBlock, FuelFarm, ControlTower, Warehouse, Airfield, ContainerYard, Quay, FenceLine } from './portUegLogistics'
