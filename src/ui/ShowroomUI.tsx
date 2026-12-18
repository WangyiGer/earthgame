import { useState } from 'react'
import { motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import { BUILDING_MAP, TIER_LABEL } from '../game/constants'
import { HIRES_ASSETS, HIRES_ASSET_MAP } from '../three/hires-assets'
import { USER_HIRES_ASSETS, USER_HIRES_ASSET_MAP } from '../three/user-hires-assets'
import { WEAPON_ASSETS, WEAPON_ASSET_MAP } from '../three/weapon-assets'
import { VEHICLE_ASSETS, VEHICLE_ASSET_MAP } from '../three/vehicle-assets'
import { EARTH_CLUSTER_DEMO_INFO } from '../three/models/EarthClusters'

const tierColor = ['var(--tx-secondary)', 'var(--color-accent)', 'var(--color-gold)']

/** 展示间分组：地球建筑 / 月球建筑 / 空间站 / 装备库 / 高保真真实资产 */
const GROUPS: { key: string; label: string; en: string; ids: string[] }[] = [
  {
    key: 'earth',
    label: '地球建筑',
    en: 'EARTH',
    ids: ['earth_engine', 'earth_steering', 'earth_elevator', 'earth_orbitalring', 'earth_smelter', 'earth_reactor', 'earth_factory', 'earth_cooling', 'earth_underground'],
  },
  {
    key: 'newcity',
    label: '地球新城',
    en: 'NEW CITY',
    ids: ['demo:earth_four_ring', 'demo:earth_twin_ring', 'demo:earth_orbital_port', 'demo:earth_launch_base', 'demo:station_base', 'demo:earth_industrial_base'],
  },
  {
    key: 'luna',
    label: '月球建筑',
    en: 'LUNA',
    ids: ['luna_excavator', 'luna_he3_refinery', 'luna_turret', 'luna_drone', 'luna_substation', 'luna_relay', 'luna_shield', 'luna_fusion', 'luna_massdriver', 'luna_shipyard', 'luna_dome', 'luna_superconductor', 'luna_engine', 'luna_solar', 'luna_battery', 'luna_habitat', 'luna_drill', 'luna_printer', 'luna_storage', 'luna_dampener'],
  },
  {
    key: 'vehicle',
    label: '月面载具',
    en: 'VEHICLES',
    ids: VEHICLE_ASSETS.map((a) => `vehicle:${a.id}`),
  },
  {
    key: 'proxima',
    label: '比邻星',
    en: 'PROXIMA',
    ids: ['earth_proxima_base', 'earth_proxima_array', 'proxima_gateway', 'proxima_pantheon'],
  },
  {
    key: 'station',
    label: '空间站',
    en: 'STATION',
    ids: ['earth_ark', 'earth_orbitalring', 'earth_elevator'],
  },
  {
    key: 'weapon',
    label: '装备库',
    en: 'ARSENAL',
    ids: WEAPON_ASSETS.map((a) => `weapon:${a.id}`),
  },
  {
    key: 'hires',
    label: '高保真',
    en: 'HI-FI',
    ids: HIRES_ASSETS.map((a) => `hires:${a.id}`),
  },
  {
    key: 'uhires',
    label: '高模档案',
    en: 'ARCHIVE 07 · MAPPED',
    ids: USER_HIRES_ASSETS.map((a) => `uhires:${a.id}`),
  },
]

interface ShowroomUIProps {
  defId: string
  onChange: (id: string) => void
  exploded: boolean
  partCount: number
  onToggleExplode: () => void
}

export default function ShowroomUI({ defId, onChange, exploded, partCount, onToggleExplode }: ShowroomUIProps) {
  const setView = useGame((s) => s.setView)
  // 直达 URL 时让目录直接落在对应分组，避免「模型是月球、目录却停在 TERRESTRIAL」
  const [group, setGroup] = useState(GROUPS.find((g) => g.ids.includes(defId))?.key ?? 'earth')

  const currentGroup = GROUPS.find((g) => g.key === group) ?? GROUPS[0]
  const isHires = defId.startsWith('hires:')
  const hires = isHires ? HIRES_ASSET_MAP[defId.slice(6)] : undefined
  const isUserHires = defId.startsWith('uhires:')
  const userHires = isUserHires ? USER_HIRES_ASSET_MAP[defId.slice(7)] : undefined
  const userBuilding = userHires ? BUILDING_MAP[userHires.buildingId] : undefined
  const isWeapon = defId.startsWith('weapon:')
  const weapon = isWeapon ? WEAPON_ASSET_MAP[defId.slice(7)] : undefined
  const isVehicle = defId.startsWith('vehicle:')
  const vehicle = isVehicle ? VEHICLE_ASSET_MAP[defId.slice(8)] : undefined
  const demo = defId.startsWith('demo:') ? EARTH_CLUSTER_DEMO_INFO[defId] : undefined
  const def = isHires || isUserHires || isWeapon || isVehicle || demo ? undefined : BUILDING_MAP[defId]
  const idx = currentGroup.ids.indexOf(defId)

  const switchGroup = (key: string) => {
    setGroup(key)
    const g = GROUPS.find((x) => x.key === key)
    if (g && !g.ids.includes(defId)) onChange(g.ids[0])
  }

  const step = (dir: number) => {
    const ids = currentGroup.ids
    const i = idx === -1 ? 0 : idx
    onChange(ids[(i + dir + ids.length) % ids.length])
  }

  return (
    <>
      {/* 顶栏：标题 + 返回游戏 */}
      <motion.div
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5 }}
        className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-4 pt-3"
      >
        <div className="holo-panel holo-corner scanlines px-4 py-2">
          <div className="holo-title">MODEL SHOWROOM · 模型展示间</div>
          <div className="text-[13px] font-bold tracking-[0.22em] text-white mt-0.5">参照《流浪地球》电影形象</div>
          <div className="text-xs text-ink-muted tracking-widest mt-0.5">
            CLICK MODEL TO EXPLODE · DRAG TO ORBIT · SCROLL TO ZOOM
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onToggleExplode}
            className={`holo-btn rounded px-4 py-2 text-xs tracking-[0.18em] ${
              exploded ? 'holo-btn-gold text-gold-2' : ''
            }`}
          >
            {exploded ? '▣ 装配复位' : '◫ 分解视图'}
            {partCount > 0 && <span className="ml-1 opacity-60">· {partCount}</span>}
          </button>
          <button
            onClick={() => setView('nasa')}
            className="holo-btn rounded px-4 py-2 text-xs tracking-[0.2em]"
          >
            ✦ NASA 真实资产
          </button>
          <button
            onClick={() => setView('gallery')}
            className="holo-btn rounded px-4 py-2 text-xs tracking-[0.2em]"
          >
            ◈ 建模展示馆
          </button>
          <button
            onClick={() => setView('game')}
            className="holo-btn holo-btn-gold rounded px-4 py-2 text-xs tracking-[0.3em]"
          >
            ← 返回游戏
          </button>
        </div>
      </motion.div>

      {/* 右侧：分组 Tab + 建筑目录 */}
      <motion.div
        initial={{ x: 60, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="absolute right-4 top-[84px] bottom-24 z-20 w-[280px] holo-panel holo-corner scanlines flex flex-col"
      >
        <div className="px-3 pt-2.5 pb-2 border-b border-accent/13">
          <div className="holo-title">建筑目录 · CATALOG</div>
          {group === 'uhires' && (
            <div className="mt-1 text-xs tracking-[0.18em] text-amber">ARCHIVE 07 · MAPPED · 7/7</div>
          )}
        </div>
        <div className="px-2 pt-2 flex flex-wrap gap-1">
          {GROUPS.map((g) => (
            <button
              key={g.key}
              onClick={() => switchGroup(g.key)}
              className={`holo-btn rounded px-1.5 py-1 text-xs tracking-widest ${group === g.key ? 'active' : ''}`}
            >
              {g.label}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1.5">
          {currentGroup.ids.map((id) => {
            const h = id.startsWith('hires:') ? HIRES_ASSET_MAP[id.slice(6)] : undefined
            const u = id.startsWith('uhires:') ? USER_HIRES_ASSET_MAP[id.slice(7)] : undefined
            const uBuilding = u ? BUILDING_MAP[u.buildingId] : undefined
            const w = id.startsWith('weapon:') ? WEAPON_ASSET_MAP[id.slice(7)] : undefined
            const v = id.startsWith('vehicle:') ? VEHICLE_ASSET_MAP[id.slice(8)] : undefined
            const d = id.startsWith('demo:') ? EARTH_CLUSTER_DEMO_INFO[id] : undefined
            const b = h || u || w || v || d ? undefined : BUILDING_MAP[id]
            return (
              <button
                key={id}
                onClick={() => onChange(id)}
                data-testid={u ? `uhires-row-${u.id}` : undefined}
                data-building-id={u?.buildingId}
                data-building-name={uBuilding?.name}
                className={`holo-btn w-full text-left rounded px-2.5 py-1.5 ${id === defId ? 'active' : ''}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold">{u ? u.name : w ? w.name : h ? h.name : v ? v.name : d ? d.name : b!.name}</span>
                  {u ? (
                    <span className="text-xs text-amber tracking-wider">高模</span>
                  ) : w ? (
                    <span className="text-xs text-gold tracking-wider">装备</span>
                  ) : h ? (
                    <span className="text-xs text-gold tracking-wider">真实</span>
                  ) : v ? (
                    <span className="text-xs text-gold tracking-wider">载具</span>
                  ) : d ? (
                    <span className="text-xs" style={{ color: tierColor[2] }}>
                      新城
                    </span>
                  ) : (
                    <span className="text-xs" style={{ color: tierColor[b!.tier] }}>
                      {TIER_LABEL[b!.tier]}
                    </span>
                  )}
                </div>
                <div className="text-xs text-ink-faint tracking-wider mt-0.5">{u ? u.enName : w ? w.enName : h ? h.enName : v ? v.enName : d ? d.enName : b!.enName}</div>
                {u && (
                  <div className="mt-1 text-xs tracking-[0.08em] text-amber">
                    → {uBuilding?.name ?? u.buildingId}
                    <span className="ml-1 text-gold-2/50">[{u.buildingId}]</span>
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </motion.div>

      {/* 底部：当前模型信息 + 上/下一个 */}
      <motion.div
        initial={{ y: 50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.2 }}
        className="absolute bottom-0 left-0 right-0 z-20 px-4 pb-4 flex justify-center"
      >
        <div className="holo-panel holo-panel-gold px-5 py-3 min-w-[430px] max-w-[580px]">
          <div className="flex items-center justify-between gap-4">
            <button onClick={() => step(-1)} className="holo-btn holo-btn-gold rounded px-4 py-2 text-sm">
              ‹ 上一个
            </button>
            <div className="text-center flex-1">
              <div className="text-[14px] font-bold tracking-[0.2em] text-white">{userHires ? userHires.name : weapon ? weapon.name : hires ? hires.name : vehicle ? vehicle.name : demo ? demo.name : def!.name}</div>
              <div className="text-xs tracking-[0.3em] text-gold mt-0.5">{userHires ? userHires.enName : weapon ? weapon.enName : hires ? hires.enName : vehicle ? vehicle.enName : demo ? demo.enName : def!.enName}</div>
              <div className="text-xs text-ink-dim mt-1 leading-relaxed">{userHires ? userHires.desc : weapon ? weapon.desc : hires ? hires.desc : vehicle ? vehicle.desc : demo ? demo.desc : def!.desc}</div>
              {userHires && userBuilding && (
                <div
                  data-testid="uhires-mapping"
                  data-building-id={userHires.buildingId}
                  data-building-name={userBuilding.name}
                  className="mt-1 text-xs tracking-[0.12em] text-amber"
                >
                  正式建筑映射 · {userBuilding.name} <span className="text-gold-2/50">[{userHires.buildingId}]</span>
                  <span className="ml-1 text-gold-2/60">· {userHires.mappingConfidence.toUpperCase()}</span>
                </div>
              )}
              {userHires && (
                <div className="text-xs text-ink-muted mt-0.5 leading-relaxed">映射说明 · {userHires.mappingNote}</div>
              )}
              <div className="text-xs tracking-[0.2em] text-ink-faint mt-1">
                {exploded ? `分解状态 · ${partCount || '—'} 个装配件` : '点击模型或右上角按钮，拆开查看组成'}
              </div>
            </div>
            <button onClick={() => step(1)} className="holo-btn holo-btn-gold rounded px-4 py-2 text-sm">
              下一个 ›
            </button>
          </div>
        </div>
      </motion.div>
    </>
  )
}
