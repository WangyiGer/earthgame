// §175 单测共享最小 GameState 工厂（纯数据，供各核心模块单测复用）
import type { Facility, GameState, PlanetId } from '../types'
import { BUILDING_MAP } from '../constants'

export const fac = (defId: string, planet: PlanetId = 'luna', over: Partial<Facility> = {}): Facility =>
  ({
    uid: `${defId}-${planet}-${Math.random().toString(36).slice(2, 7)}`,
    defId,
    planet,
    gx: 0,
    gy: 0,
    level: 1,
    phase: BUILDING_MAP[defId]?.phases ?? 1,
    active: true,
    ...over,
  }) as Facility

export function mkState(over: Partial<GameState> = {}): GameState {
  const resources = {
    power: 100, powerEarth: 100, he3: 50, water: 50, alloy: 500, components: 200, crew: 20, credits: 5000,
  }
  return {
    resources,
    capacities: { power: 200, powerEarth: 200, he3: 120, water: 100, alloy: 1500, components: 400, crew: 0, credits: 0 },
    facilities: [],
    day: 1,
    phases: { luna: 0.2, earth: 0.3 },
    uidSeq: 100,
    speed: 1,
    planet: 'luna',
    chapter: 1,
    thrust: 0,
    escort: 0,
    eventsEnabled: false,
    buildDefId: null,
    selectedUid: null,
    log: [],
    stats: { he3Shipped: 0, builtCount: 0, travelCount: 0 },
    started: true,
    mode: 'campaign',
    missions: { done: [], emergencyGranted: [] },
    milestones: {
      firstIgnition: false, stoppedRotation: false, globalIgnition: false,
      departed: false, arrived: false, prosperityCrew: false, prosperityBuilt: false,
      prosperityWealth: false, stellarNavBlocked: false,
    },
    activeEvents: [],
    eventWarnings: [],
    nextEventDay: 99,
    shipments: [],
    shipBuffer: 0,
    earthSpin: 1,
    starSystem: 'sol',
    fxQuality: 'high',
    techTree: { unlockedTechs: [], points: 0 },
    rocketCargo: null,
    arrivalSettled: true,
    buildQueue: [],
    buildSeq: 1,
    offlineReport: null,
    ...over,
  } as GameState
}