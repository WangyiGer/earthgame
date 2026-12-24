/**
 * 游戏引擎 · 事件与各星球结算：settlePlanet / tickEvents（与主 tick 互相调用，ESM 函数声明提升安全）
 * 自 engine.tsx 拆出（2026-12-18），对外经 engine.tsx 统一再导出。
 */

import { BUILDING_MAP, EVENT_FIRST_DAY, EVENT_GAP_MIN, EVENT_GAP_MAX, PROXIMA_PSYCH_CREW_MULT, PROXIMA_PSYCH_WONDER_RELIEF, PROXIMA_WIND_DAILY_ERODE_PCT, PROXIMA_WIND_ERODE_PCT, PROXIMA_WIND_STORAGE_ERODE_MULT } from './constants'
import { effectiveChapter } from './objectives'
import { choiceCrewMult } from './choices'
import { adjacencyMult } from './synergy'
import { transmissionEff } from './grid'
import { supplyMult, crossesDamageThreshold, dustEff, DUST_PER_DAY, DUST_MAX, moraleMult, MORALE_MAX, radiationMult, microMeteorImpact } from './pressure'
import { EVENT_MAP, activeEventIds, availableEvents, pickEvent, shieldActive, windStorageActive } from './events'
import { pickMeteorClass, pickMeteorTarget, pickSolarDamageTarget, resolveMeteorShower } from './defense'
import { crewBalance, facilityLevelMul as levelMul, isFacilityComplete as isComplete } from './workforce'
import { getMineMultiplier } from './tech'
import type { EventWarning, GameState, PlanetId, ResourceKey } from './types'
import { RES_LABEL, consumablesOk, isDaytime } from './engineKit'

export function settlePlanet(
  state: GameState,
  p: PlanetId,
  dtDays: number,
  events: string[],
  activeMap: Record<string, boolean>,
  mod: { solar: number; mining: number },
) {
  const phase = state.phases[p]
  const daytime = isDaytime(p, phase)
  // 建筑表里的 produce/consume 都是「每秒」口径（UI 也显示 +x/s）；
  // dtDays 是游戏天，1 游戏天 = 2 现实秒，所以乘 2 折回秒。电力侧走 MW·天，不乘这个系数。
  const rate = dtDays * 2

  // ---- 人力 ----
  const crew = crewBalance(state, p)
  // T3-10 深空孤独症：殖民地面（earth）出勤折损 10%，事件平息自动恢复。
  // C3 二轮正反馈：每座完工比邻星奇观（万家灯火塔/比邻星之门）安抚 +0.035（封顶 0.97）
  if (p === 'earth' && activeEventIds(state).has('proxima_psych')) {
    let wonders = 0
    for (const f of state.facilities) {
      if (f.planet !== 'earth') continue
      if (f.defId !== 'proxima_pantheon' && f.defId !== 'proxima_gateway') continue
      if (isComplete(f, BUILDING_MAP[f.defId])) wonders += 1
    }
    const mult = Math.min(0.97, PROXIMA_PSYCH_CREW_MULT + wonders * PROXIMA_PSYCH_WONDER_RELIEF)
    crew.supply *= mult
    crew.ratio = Math.min(crew.ratio, mult)
  }
  // C3 二轮：恒星风活跃期间每天持续冲蚀库存氦-3/水冰（在地球面结算一次，软性衰减不进日志）
  // §153 红牌9：地下储罐（earth_underground）完工后冲蚀减半——advice 承诺的真实效果
  if (p === 'earth' && activeEventIds(state).has('proxima_wind')) {
    const erode = PROXIMA_WIND_DAILY_ERODE_PCT * (windStorageActive(state) ? PROXIMA_WIND_STORAGE_ERODE_MULT : 1)
    state.resources.he3 = Math.max(0, state.resources.he3 * (1 - erode))
    state.resources.water = Math.max(0, state.resources.water * (1 - erode))
  }
  // §174 停转窗口选择的永久后果：保地下城+15% / 保发动机−10%（未选择=1）
  if (p === 'earth') {
    const cm = choiceCrewMult(state.milestones.choice)
    crew.supply *= cm
    crew.ratio = Math.min(crew.ratio, cm)
  }
  // §180 M1-C 人事：士气→产能乘数（满士气=1，不碰基线）
  const mm = moraleMult(state)
  crew.supply *= mm
  crew.ratio = Math.min(crew.ratio, mm)
  // §189 M1-B 辐射期：月面 18–21 天 crew 产能×0.85（窗口外=1）
  if (p === 'luna') {
    const rm = radiationMult(state)
    crew.supply *= rm
    crew.ratio = Math.min(crew.ratio, rm)
  }
  state.resources.crew += crew.supply
  if (crew.demand > crew.supply && state.eventsEnabled && Math.random() < dtDays * 0.08) {
    events.push(
      `${p === 'luna' ? '月球' : '地球'}人手不足（${Math.floor(crew.supply)}/${Math.ceil(crew.demand)}），设施降载`,
    )
  }

  // ---- 电力总平衡（受损/未完工设施不发电也不耗电；耗料电厂缺料时停机） ----
  let solarSupply = 0
  let steadySupply = 0
  let demand = 0
  // 阶段 DA：耗料电厂（power<0 且带 consume）「核账即预扣、发电即记账」原子化。
  // fuelPending 累计本轮已核准发电电厂的耗料，防止 N 座电厂各自检查同一份未扣减库存后全部满发、事后却只扣一座料；
  // genFuel 记录每座核准电厂本 tick 实际应扣的冷却料，供产出循环原额入账，杜绝二次判定口径漂移（不打折、不倒扣、不漏扣）。
  const fuelPending: Partial<Record<ResourceKey, number>> = {}
  const genFuel = new Map<string, Partial<Record<ResourceKey, number>>>()
  for (const f of state.facilities) {
    if (f.planet !== p) continue
    const def = BUILDING_MAP[f.defId]
    if (!isComplete(f, def) || f.damaged) continue
    const mul = levelMul(f.level)
    if (def.power < 0) {
      // 聚变等耗料电厂：缺冷却剂就停机，不再“缺料反而白嫖发电”。
      // 耗料电厂逐座互斥核账（同 tick 产出不喂电厂，也不挪用其他已核准电厂的冷却料）；
      // 检查与实扣统一按满速率（不含 crew.ratio）计：发电量不随人力降载，冷却料消耗也绝不打折，
      // 杜绝零工位时 need=0 绕过扣料、或多厂并发核账通过却事后扣不到料的白嫖发电。
      if (def.consume) {
        if (!consumablesOk(state, def, mul, rate, fuelPending)) continue
        const used: Partial<Record<ResourceKey, number>> = {}
        for (const [k, v] of Object.entries(def.consume)) {
          const key = k as ResourceKey
          const amount = (v as number) * mul * rate
          used[key] = amount
          fuelPending[key] = (fuelPending[key] ?? 0) - amount
        }
        genFuel.set(f.uid, used)
      } else if (!consumablesOk(state, def, mul, rate, {})) {
        continue
      }
      if (def.id.includes('solar')) {
        if (daytime) solarSupply += -def.power * mul * mod.solar * dustEff(state)
      } else {
        // 地球基荷（聚变机组）吃电网冲击：地磁暴 / 比邻星耀斑按 mod.solar 降额，
        // 多建机组把损失压回来（events.planetModifiers 的 advice 承诺在这里兑现）。
        // 月球基荷不受该乘数影响（月面事件已有独立机制）。
        const gridMul = p === 'earth' ? mod.solar : 1
        steadySupply += -def.power * mul * gridMul
      }
    } else if (def.power > 0) {
      // N-12 需求侧降载：无工位（ratio=0）或按有效工位缺料的工厂整机停摆，
      // 不计入电网需求；有人但降载时，需求随实际开工率下降。
      if (crew.ratio <= 0) continue
      const effMul = mul * crew.ratio
      if (!consumablesOk(state, def, effMul, rate, {})) continue
      demand += def.power * effMul
    }
  }

  // N-02 地月电池解耦：power = 月球蓄电池组，powerEarth = 地球电网缓冲；
  // 两库独立结算，月球月夜耗尽不再误判成地球停电，地球缺口也不再透支月球电池。
  const powerKey: ResourceKey = p === 'luna' ? 'power' : 'powerEarth'
  const batteryCap = state.capacities[powerKey]
  const supply = steadySupply + solarSupply
  let powered = true
  if (supply >= demand) {
    const charge = (supply - demand) * dtDays
    state.resources[powerKey] = Math.min(batteryCap, state.resources[powerKey] + charge)
  } else {
    const gap = (demand - supply) * dtDays
    if (state.resources[powerKey] >= gap) {
      state.resources[powerKey] -= gap
    } else {
      state.resources[powerKey] = 0
      powered = false
      if (state.eventsEnabled && Math.random() < dtDays * 0.1) {
        events.push(`${p === 'luna' ? '月球' : '地球'}电网亏电，生产设施停摆`)
      }
    }
  }

  // §179 M1 断供链：累积「真实断供」天（供电健康归零）。
  // 只有储能也补不上缺口（powered=false）才计时——月夜光伏为零，电池缓冲期内 supply<demand 是常态；
  // 若按 supply<demand 计，光伏基地一入夜就进降效/损毁链，蓄电池形同虚设（2026-12-20 模拟台实测修复）。
  const stress = { ...(state.stress ?? { luna: 0, earth: 0 }) }
  const prevStress = stress[p] ?? 0
  stress[p] = powered ? 0 : prevStress + dtDays
  state.stress = stress
  if (p === 'luna') {
    state.dust = Math.min(DUST_MAX, (state.dust ?? 0) + dtDays * DUST_PER_DAY)
    // §180 M1-C 士气动态：缺员缓降、满员恢复（月球面结算一次）
    const understaffed = crew.demand > crew.supply
    state.morale = Math.max(0, Math.min(MORALE_MAX, (state.morale ?? MORALE_MAX) + (understaffed ? -2 : +1) * dtDays))
    // §189 M1-B 微陨石：可预报的耐久打击（25 天，每周期一次）
    microMeteorImpact(state, events)
  }
  // 沙盒不失败：耐久损毁是失败压力的一环，纯沙盒只降效/停摆、不损毁（与微陨石 / 坏结局同口径）。
  // 每次断供只在跨越阈值时击穿一次，抢修好的设施不会原地再坏。
  if (state.mode !== 'sandbox' && crossesDamageThreshold(prevStress, stress[p], state.day)) {
    // 阶段 DA：写时复制（COW）。严禁原地 f.damaged = true 篡改传入 prev 的设施对象，
    // 且必须替换 facilities 数组引用，确保订阅 s.facilities 的 React/zustand 组件立即重渲染、空间索引缓存安全失效。
    const hitIds = new Set<string>()
    for (const f of state.facilities) {
      if (f.planet !== p || f.damaged || !isComplete(f, BUILDING_MAP[f.defId])) continue
      const cat = BUILDING_MAP[f.defId]?.category
      if (cat === 'industry' || cat === 'mining') {
        hitIds.add(f.uid)
        events.push(`⚠ ${BUILDING_MAP[f.defId].name} 断供损毁，需紧急维修`)
      }
    }
    if (hitIds.size > 0) {
      state.facilities = state.facilities.map((f) => (hitIds.has(f.uid) ? { ...f, damaged: true } : f))
    }
  }

  // ---- 资源产出 / 消耗（rate=每游戏天的倍率；1 游戏天=2 现实秒） ----
  const delta: Partial<Record<ResourceKey, number>> = {}
  for (const f of state.facilities) {
    if (f.planet !== p) continue
    const def = BUILDING_MAP[f.defId]
    if (!isComplete(f, def)) continue
    activeMap[f.uid] = false
    if (f.damaged) continue
    // 阶段 DA：耗料电厂在上方电力核账阶段已完成「发电与燃料」原子绑定——
    // 核准发电的按 genFuel 原额扣料并置 active（电厂自保满发，不随电网断供阶梯扣料）；未核准的直接停机，绝不倒扣料。
    if (def.power < 0 && def.consume) {
      const used = genFuel.get(f.uid)
      if (!used) {
        if (state.eventsEnabled && Math.random() < dtDays * 0.06) {
          events.push(`${def.name} 原料不足，已降载`)
        }
        continue
      }
      activeMap[f.uid] = true
      for (const [k, amount] of Object.entries(used)) {
        const key = k as ResourceKey
        delta[key] = (delta[key] ?? 0) - (amount as number)
      }
      if (def.produce) {
        const genMul = levelMul(f.level)
        for (const [k, v] of Object.entries(def.produce)) {
          if (k === 'crew') continue
          const miningMul = def.category === 'mining' ? mod.mining : 1
          delta[k as ResourceKey] = (delta[k as ResourceKey] ?? 0) + (v as number) * genMul * rate * miningMul
        }
      }
      continue
    }
    // §179 断供阶梯：真实断电（powered=false）时按 0.7→0 降效/停摆；电池缓冲期内（powered=true）不降效
    if (!powered && supplyMult(state, p) <= 0) continue
    // §176 邻接加成 + §177 电网半径：位置成为真实决策（无匹配邻接/近电源=1，不碰基线）
    const baseMul = levelMul(f.level) * crew.ratio * adjacencyMult(f, state.facilities) * transmissionEff(f, state.facilities)
    // 电厂（power<0）满发不随断供降效；工业/采矿仅在真实断电时随断供阶梯 0.7→0 降效
    const mul = def.power < 0 || powered ? baseMul : baseMul * supplyMult(state, p)
    const miningMul = def.category === 'mining' ? mod.mining : 1
    if (def.consume) {
      // 原料检查前置：缺料整机停摆，产出不再照常入账（否则白嫖产出）
      if (!consumablesOk(state, def, mul, rate, delta)) {
        if (state.eventsEnabled && Math.random() < dtDays * 0.06) {
          events.push(`${def.name} 原料不足，已降载`)
        }
        continue
      }
      activeMap[f.uid] = true
      for (const [k, v] of Object.entries(def.consume)) {
        delta[k as ResourceKey] = (delta[k as ResourceKey] ?? 0) - (v as number) * mul * rate
      }
    } else {
      activeMap[f.uid] = true
    }
    if (def.produce) {
      for (const [k, v] of Object.entries(def.produce)) {
        if (k === 'crew') continue // crew 是容量型，已在 crewBalance 汇总
        // T3 luna_auto_drone：月面无人值守采掘（氦-3 / 水冰 / 合金）产出 +25%；地球侧不受益
        const autoMine = p === 'luna' && (k === 'he3' || k === 'water' || k === 'alloy') ? getMineMultiplier(state.techTree) : 1
        delta[k as ResourceKey] = (delta[k as ResourceKey] ?? 0) + (v as number) * mul * rate * miningMul * autoMine
      }
    }
  }

  for (const [k, v] of Object.entries(delta)) {
    const key = k as ResourceKey
    let next = (state.resources[key] ?? 0) + (v as number)
    const cap = state.capacities[key]
    if (key !== 'credits' && key !== 'crew' && cap !== undefined && next > cap) {
      if ((v as number) > 0 && state.eventsEnabled && Math.random() < dtDays * 0.02) {
        events.push(`${RES_LABEL[key] ?? key}仓储已满，产出暂存不下`)
      }
      next = cap
    }
    state.resources[key] = Math.max(0, next)
  }
}

export /** 事件系统：预警→生效→平息 + 陨石损坏 */
function tickEvents(state: GameState, events: string[]) {
  if (!state.eventsEnabled || state.mode === 'sandbox' || !state.started) {
    if (state.activeEvents.length || state.eventWarnings.length) {
      state.activeEvents = []
      state.eventWarnings = []
    }
    return
  }

  // 预警到点 → 激活
  if (state.eventWarnings.length) {
    const stillWarn: EventWarning[] = []
    for (const w of state.eventWarnings) {
      if (state.day < w.atDay) {
        stillWarn.push(w)
        continue
      }
      const def = EVENT_MAP[w.id]
      if (!def) continue
      const meta = w.meta ? { ...w.meta } : undefined

      // N-03 日志时序：先记「已抵达」，再记其造成的损坏 / 损失，
      // 避免「陨石击中…」排在「⚠ 已抵达」之前（评审 §④-3）。
      events.push(`⚠ ${def.name} 已抵达：${def.desc}`)

      if (def.category === 'meteor') {
        const meteorClass = meta?.meteorClass ?? pickMeteorClass()
        // 预警期锁定的目标可能已被拆除：失效时重新锁定，避免“幽灵命中”
        const locked = meta?.targetUid
        const targetPlanet = def.planet
        const targetUid =
          locked && state.facilities.some((f) => f.uid === locked)
            ? locked
            : pickMeteorTarget(state, targetPlanet)
        if (meta && targetUid && meta.targetUid !== targetUid) meta.targetUid = targetUid
        if (targetUid) {
          const res = resolveMeteorShower(state, targetUid, meteorClass, targetPlanet)
          // 护盾按星球扣电：地球陨石不再白扣月球蓄电池（N-02 地月解耦）
          if (res.shieldUsed) state.resources[res.powerBank] = Math.max(0, state.resources[res.powerBank] - res.powerCost)
          if (res.resourceLoss > 0) {
            state.resources.alloy = Math.max(0, state.resources.alloy - res.resourceLoss)
          }
          for (const uid of res.hits) {
            const idx = state.facilities.findIndex((f) => f.uid === uid)
            if (idx === -1) continue
            const hit = state.facilities[idx]
            state.facilities = state.facilities.map((f, i) => (i === idx ? { ...f, damaged: true } : f))
            events.push(`陨石击中 ${BUILDING_MAP[hit.defId]?.name ?? uid}，设施损坏待维修`)
          }
          events.push(...res.logs)
        } else {
          events.push('陨石群坠入无人区，暂无设施损失')
        }
      } else if (def.category === 'solar') {
        const targetPlanet = def.planet
        const targetUid = pickSolarDamageTarget(state, targetPlanet)
        if (targetUid) {
          const idx = state.facilities.findIndex((f) => f.uid === targetUid)
          if (idx !== -1) {
            const hit = state.facilities[idx]
            state.facilities = state.facilities.map((f, i) => (i === idx ? { ...f, damaged: true } : f))
            const planetName = targetPlanet === 'luna' ? '月球' : '地球'
            events.push(`${planetName}太阳风暴击穿未防护光伏阵列：${BUILDING_MAP[hit.defId]?.name ?? targetUid} 受损`)
          }
        }
      } else if (def.category === 'flare') {
        // T3-10 红矮星耀斑：无护盾时击穿 1 座已完工设施（柔性损失，维修即恢复）；有护盾则偏转。
        // 持续期间的输出倍率由 planetModifiers 按 PROXIMA_FLARE_SOLAR_MULT[_SHIELD] 结算。
        if (shieldActive(state)) {
          events.push('磁层护盾偏转了耀斑高能辐射，设施无损')
        } else {
          const targetUid = pickMeteorTarget(state, def.planet)
          if (targetUid) {
            const idx = state.facilities.findIndex((f) => f.uid === targetUid)
            if (idx !== -1) {
              const hit = state.facilities[idx]
              state.facilities = state.facilities.map((f, i) => (i === idx ? { ...f, damaged: true } : f))
              events.push(
                `耀斑高能辐射击穿未防护设施：${BUILDING_MAP[hit.defId]?.name ?? targetUid} 受损待维修`,
              )
            }
          }
        }
      } else if (def.category === 'wind') {
        // T3-10 恒星风冲蚀：抵达瞬间一次性冲蚀库存氦-3 / 水冰（柔性损失，可再生产补回）；
        // 持续期间采矿减产由 planetModifiers 按 PROXIMA_WIND_MINING_MULT 结算。
        const he3Loss = Math.floor(state.resources.he3 * PROXIMA_WIND_ERODE_PCT)
        const waterLoss = Math.floor(state.resources.water * PROXIMA_WIND_ERODE_PCT)
        if (he3Loss > 0 || waterLoss > 0) {
          state.resources.he3 = Math.max(0, state.resources.he3 - he3Loss)
          state.resources.water = Math.max(0, state.resources.water - waterLoss)
          events.push(`恒星风冲蚀地表储罐：氦-3 −${he3Loss}t、水冰 −${waterLoss}t`)
        } else {
          events.push('恒星风掠过空储罐，几无损失')
        }
      }
      // 'psych' 无抵达效果：持续期间殖民地面出勤按 PROXIMA_PSYCH_CREW_MULT 折损（settlePlanet），
      // 平息自动恢复——柔性损失，不扣建筑不锁档（用户裁决：可持续经营）。

      state.activeEvents = [
        ...state.activeEvents,
        {
          id: def.id,
          startDay: state.day,
          endDay: state.day + def.durationDays,
          meta,
        },
      ]
    }
    state.eventWarnings = stillWarn
  }

  // 到期平息（没有到期事件时不新建数组）
  // 瞬时事件（durationDays=0）在同一 tick 抵达即到期，「已抵达」日志已足够，
  // 不再推「已平息」避免两条噪音（评审 §③-11）。
  if (state.activeEvents.some((ev) => state.day >= ev.endDay)) {
    state.activeEvents = state.activeEvents.filter((ev) => {
      if (state.day < ev.endDay) return true
      const def = EVENT_MAP[ev.id]
      if (def && def.durationDays > 0) events.push(`${def.name} 已平息`)
      return false
    })
  }

  // 新事件抽取
  if (state.day >= state.nextEventDay && !state.eventWarnings.length && !state.activeEvents.length) {
    state.nextEventDay = state.day + EVENT_GAP_MIN + Math.random() * (EVENT_GAP_MAX - EVENT_GAP_MIN)
    if (state.day >= EVENT_FIRST_DAY) {
      const def = pickEvent(availableEvents(state, effectiveChapter(state)))
      if (def) {
        const meta =
          def.category === 'meteor'
            ? {
                meteorClass: pickMeteorClass(),
                targetUid: pickMeteorTarget(state, def.planet) ?? undefined,
              }
            : undefined
        if (def.warnDays > 0) {
          state.eventWarnings = [
            ...state.eventWarnings,
            { id: def.id, atDay: state.day + def.warnDays, meta },
          ]
          const targetName = meta?.targetUid
            ? BUILDING_MAP[state.facilities.find((f) => f.uid === meta.targetUid)?.defId ?? '']?.name
            : null
          events.push(
            `⚠ 预警：${def.name} 将在 ${def.warnDays.toFixed(1)} 天后抵达 — ${def.advice}` +
              (targetName ? `（锁定：${targetName}）` : ''),
          )
        } else {
          state.activeEvents = [
            ...state.activeEvents,
            { id: def.id, startDay: state.day, endDay: state.day + def.durationDays, meta },
          ]
          events.push(`⚠ ${def.name} 已抵达：${def.desc}`)
        }
      }
    }
  }
}
