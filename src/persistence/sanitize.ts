/**
 * 持久化层 · 外部存档 payload 白名单清洗（纯函数，无 DOM / React / three）
 * ==================================================================
 * 背景（阶段 CU 安全取证 → 阶段 CX 嵌套字段深度加固）：
 *  - decodeSave 只校验 facilities 是数组、resources 是对象；v1/v2 裸 JSON 更是把整个顶层对象当 payload。
 *  - 恶意/手滑的导入 JSON 若塞入 settingsOpen / cinematic / gameState 等非存档字段，
 *    旧逻辑经 restoreGameState 的 `...parsed` 展开会原样注入 GameState。
 *  - JSON.parse 允许 `1e999` 解析成 Infinity（若 phases.luna 穿透则触发 tick `while(ph>=1)` 主线程死循环）、
 *    字符串真值（`badEnding: "false"`）污染里程碑、`missions: {}` 令 `done` 变 undefined 引发 `.includes` 崩溃、
 *    数组里的 null / 非法 endDay / Infinity workRequired 令运行期崩溃、事件永不平息或队列永久卡死。
 *
 * 本模块职责边界：
 *  1. 白名单挑键（天然免疫 __proto__ / 原型链污染）；
 *  2. 每个字段按真实运行时类型与边界深度收敛；非法字段「不写入 out」而非写入 null/脏值，交由读档底座 base 默认值兜底；
 *  3. 未注册的野建筑 defId 由 restoreGameState 在进入可运行 GameState 前剔除（本层只做结构健全与数值有限性，保持 CU 层契约）。
 */
import { BUILDING_MAP, LOG_LIMIT } from '../game/constants'
import type { GameMode } from '../game/types'
import type { SavePayload } from './schema'

type RawObj = Record<string, unknown>

/** 与 saveSlice.save 落盘字段严格对齐（外加迁移兼容的 phase / savedAt），其余一律丢弃 */
export const SAVE_PAYLOAD_FIELDS = [
  'facilities', 'resources', 'capacities', 'day', 'phases', 'uidSeq', 'speed', 'planet', 'chapter',
  'thrust', 'escort', 'eventsEnabled', 'log', 'stats', 'mode', 'missions', 'milestones', 'activeEvents',
  'eventWarnings', 'nextEventDay', 'shipments', 'shipBuffer', 'earthSpin', 'techTree', 'rocketCargo',
  'arrivalSettled', 'buildQueue', 'buildSeq', 'starSystem', 'stress', 'dust', 'morale', 'moraleChoice',
  'moraleChoiceDay', 'dispatch', 'lastImpactCycle', 'phase', 'savedAt',
] as const

const MILESTONE_BOOL_KEYS = [
  'firstIgnition', 'stoppedRotation', 'globalIgnition', 'departed', 'arrived',
  'prosperityCrew', 'prosperityBuilt', 'prosperityWealth', 'stellarNavBlocked',
  'departureWarned', 'badEnding',
] as const

function isObj(v: unknown): v is RawObj {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function isSafeNum(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
}

function isShortId(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= 64
}

function sanitizeResources(input: unknown): Record<string, number> | null {
  if (!isObj(input)) return null
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(input)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue
    // power / powerEarth 允许负值（电力赤字），但拒绝 Infinity（如 1e999）与天文溢出数
    if (isSafeNum(v, -1e12, 1e15)) out[k] = v
  }
  return out
}

function cleanMeta(input: unknown): RawObj | undefined {
  if (!isObj(input)) return undefined
  const meta: RawObj = {}
  if (input.meteorClass === 'small' || input.meteorClass === 'medium' || input.meteorClass === 'large') {
    meta.meteorClass = input.meteorClass
  }
  if (typeof input.targetUid === 'string' && input.targetUid.length > 0 && input.targetUid.length <= 128) {
    meta.targetUid = input.targetUid
  }
  return Object.keys(meta).length > 0 ? meta : undefined
}

function sanitizeFacilities(input: unknown[]): RawObj[] {
  const out: RawObj[] = []
  const seenUid = new Set<string>()
  for (const item of input) {
    if (!isObj(item)) continue
    if (!isShortId(item.uid) || !isShortId(item.defId)) continue
    if (seenUid.has(item.uid)) continue
    // 坐标显式存在时必须有限且在合理网格范围内（Infinity/NaN 令 3D 矩阵污染）；字段缺省给 0 补齐（兼容结构精简档）
    if (item.gx !== undefined && !isSafeNum(item.gx, -1000, 1000)) continue
    if (item.gy !== undefined && !isSafeNum(item.gy, -1000, 1000)) continue
    seenUid.add(item.uid)
    const gx = isSafeNum(item.gx, -1000, 1000) ? item.gx : 0
    const gy = isSafeNum(item.gy, -1000, 1000) ? item.gy : 0
    const def = BUILDING_MAP[item.defId]
    const planet = def?.planet ?? (item.planet === 'earth' ? 'earth' : 'luna')
    const level = item.level === 1 || item.level === 2 || item.level === 3 ? item.level : 1
    const phase = isSafeNum(item.phase, 0, 1e6) ? item.phase : 0
    const active = typeof item.active === 'boolean' ? item.active : false
    out.push({
      uid: item.uid,
      defId: item.defId,
      planet,
      gx,
      gy,
      level,
      phase,
      active,
      ...(item.damaged === true ? { damaged: true } : {}),
    })
  }
  return out
}

function sanitizeBuildQueue(input: unknown[]): RawObj[] {
  const out: RawObj[] = []
  const seenId = new Set<string>()
  for (const item of input) {
    if (!isObj(item)) continue
    if (!isShortId(item.id) || seenId.has(item.id)) continue
    if (typeof item.facilityUid !== 'string' || item.facilityUid.length === 0 || item.facilityUid.length > 64) continue
    const planet = item.planet === 'luna' || item.planet === 'earth' ? item.planet : null
    const actionType =
      item.actionType === 'build' || item.actionType === 'upgrade' || item.actionType === 'repair'
        ? item.actionType
        : null
    const status = item.status === 'queued' || item.status === 'paused' ? item.status : null
    // workRequired 必须 >0 且有限（Infinity/NaN 会让 remain 永不归零并占死施工队列）；workDone 必须有限非负
    if (!isSafeNum(item.workRequired, 1e-6, 1e12) || !isSafeNum(item.workDone, 0, 1e15)) continue
    if (!planet || !actionType || !status) continue
    seenId.add(item.id)
    const spentRaw = isObj(item.spent) ? item.spent : {}
    const spent = {
      credits: isSafeNum(spentRaw.credits, 0, 1e15) ? spentRaw.credits : 0,
      alloy: isSafeNum(spentRaw.alloy, 0, 1e15) ? spentRaw.alloy : 0,
      components: isSafeNum(spentRaw.components, 0, 1e15) ? spentRaw.components : 0,
    }
    out.push({
      id: item.id,
      facilityUid: item.facilityUid,
      planet,
      actionType,
      targetLevel: item.targetLevel === 2 || item.targetLevel === 3 ? item.targetLevel : null,
      workDone: item.workDone,
      workRequired: item.workRequired,
      workersRequired: isSafeNum(item.workersRequired, 0, 1e6) ? item.workersRequired : 1,
      status,
      spent,
      queuedDay: isSafeNum(item.queuedDay, 0, 1e7) ? item.queuedDay : 1,
    })
  }
  return out
}

function sanitizeActiveEvents(input: unknown[]): RawObj[] {
  const out: RawObj[] = []
  for (const item of input) {
    if (!isObj(item) || !isShortId(item.id)) continue
    if (!isSafeNum(item.startDay, -1e6, 1e9) || !isSafeNum(item.endDay, -1e6, 1e9)) continue
    if (item.endDay < item.startDay) continue
    const meta = cleanMeta(item.meta)
    out.push({
      id: item.id,
      startDay: item.startDay,
      endDay: item.endDay,
      ...(meta ? { meta } : {}),
    })
  }
  return out
}

function sanitizeEventWarnings(input: unknown[]): RawObj[] {
  const out: RawObj[] = []
  for (const item of input) {
    if (!isObj(item) || !isShortId(item.id)) continue
    if (!isSafeNum(item.atDay, -1e6, 1e9)) continue
    const meta = cleanMeta(item.meta)
    out.push({
      id: item.id,
      atDay: item.atDay,
      ...(meta ? { meta } : {}),
    })
  }
  return out
}

function sanitizeShipments(input: unknown[]): RawObj[] {
  const out: RawObj[] = []
  for (const item of input) {
    if (!isObj(item) || !isShortId(item.id)) continue
    if (!isSafeNum(item.amount, 0, 1e12)) continue
    if (!isSafeNum(item.departDay, -1e6, 1e9) || !isSafeNum(item.arriveDay, -1e6, 1e9)) continue
    if (item.arriveDay < item.departDay) continue
    out.push({ id: item.id, amount: item.amount, departDay: item.departDay, arriveDay: item.arriveDay })
  }
  return out
}

function sanitizeLog(input: unknown[]): RawObj[] {
  const out: RawObj[] = []
  for (const item of input) {
    if (!isObj(item) || typeof item.text !== 'string') continue
    out.push({
      t: isSafeNum(item.t, -1e6, 1e9) ? item.t : 0,
      text: item.text.slice(0, 500),
      level: item.level === 'warn' || item.level === 'event' ? item.level : 'info',
    })
  }
  return out.slice(0, LOG_LIMIT)
}

/**
 * 清洗外部/磁盘 payload：通过核心结构校验返回干净 SavePayload；核心结构非法返回 null。
 * 注意：返回类型收窄为 SavePayload（各可选字段的值已按白名单与边界筛选）。
 */
export function sanitizeSavePayload(input: unknown): SavePayload | null {
  if (!isObj(input)) return null
  if (!Array.isArray(input.facilities) || !isObj(input.resources)) return null
  const resources = sanitizeResources(input.resources)
  if (!resources || Object.keys(resources).length === 0) return null

  // 只从固定白名单键中取值（绝不把 input 直接展开，杜绝 __proto__ 与非存档 UI 字段混入）
  const picked: RawObj = {}
  for (const key of SAVE_PAYLOAD_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(input, key)) picked[key] = input[key]
  }

  const out: RawObj = {
    facilities: sanitizeFacilities(picked.facilities as unknown[]),
    resources,
  }

  // ---- 数组字段：逐项元素级清洗，拒绝 null / 非有限数值 / 非法枚举 ----
  if (Array.isArray(picked.log)) out.log = sanitizeLog(picked.log)
  if (Array.isArray(picked.activeEvents)) out.activeEvents = sanitizeActiveEvents(picked.activeEvents)
  if (Array.isArray(picked.eventWarnings)) out.eventWarnings = sanitizeEventWarnings(picked.eventWarnings)
  if (Array.isArray(picked.shipments)) out.shipments = sanitizeShipments(picked.shipments)
  if (Array.isArray(picked.buildQueue)) out.buildQueue = sanitizeBuildQueue(picked.buildQueue)

  // ---- 嵌套对象字段：按内部结构精确收敛 ----
  if (isObj(picked.capacities)) {
    const caps: Record<string, number> = {}
    for (const [k, v] of Object.entries(picked.capacities)) {
      if (k !== '__proto__' && k !== 'constructor' && isSafeNum(v, 0, 1e15)) caps[k] = v
    }
    out.capacities = caps
  }
  if (isObj(picked.phases)) {
    const luna = picked.phases.luna
    const earth = picked.phases.earth
    if (isSafeNum(luna, 0, 1) && isSafeNum(earth, 0, 1)) {
      out.phases = { luna, earth }
    }
  }
  if (isObj(picked.missions)) {
    const m = picked.missions
    const done = Array.isArray(m.done) ? m.done.filter((x): x is string => typeof x === 'string').slice(0, 500) : []
    const emergencyGranted = Array.isArray(m.emergencyGranted)
      ? m.emergencyGranted.filter((x): x is number => isSafeNum(x, 0, 1e6)).slice(0, 500)
      : []
    out.missions = {
      done,
      emergencyGranted,
      ...(isSafeNum(m.emergencyDay, 0, 1e7) ? { emergencyDay: m.emergencyDay } : {}),
    }
  }
  if (isObj(picked.milestones)) {
    const src = picked.milestones
    const m: RawObj = {}
    for (const k of MILESTONE_BOOL_KEYS) {
      if (typeof src[k] === 'boolean') m[k] = src[k]
    }
    if (src.choice === 'save-city' || src.choice === 'save-engines' || src.choice === null) {
      m.choice = src.choice
    }
    out.milestones = m
  }
  if (isObj(picked.techTree)) {
    const tt = picked.techTree
    // unlockedTechs 显式存在但非数组（如 123）属结构损坏 → 整体不写入，由 base.techTree 兜底防 .includes 崩溃
    if (tt.unlockedTechs === undefined || Array.isArray(tt.unlockedTechs)) {
      const unlocked = Array.isArray(tt.unlockedTechs)
        ? [...new Set(tt.unlockedTechs.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 64))]
        : []
      out.techTree = {
        unlockedTechs: unlocked,
        points: isSafeNum(tt.points, 0, 1e9) ? tt.points : 0,
      }
    }
  }
  if (isObj(picked.stats)) {
    const s = picked.stats
    const stats: RawObj = {}
    if (isSafeNum(s.he3Shipped, 0, 1e15)) stats.he3Shipped = s.he3Shipped
    if (isSafeNum(s.builtCount, 0, 1e9)) stats.builtCount = s.builtCount
    if (isSafeNum(s.travelCount, 0, 1e9)) stats.travelCount = s.travelCount
    if (Object.keys(stats).length > 0) out.stats = stats
  }
  if (isObj(picked.stress)) {
    const s = picked.stress
    out.stress = {
      luna: isSafeNum(s.luna, 0, 1e6) ? s.luna : 0,
      earth: isSafeNum(s.earth, 0, 1e6) ? s.earth : 0,
    }
  }
  if (isObj(picked.rocketCargo)) {
    const r = picked.rocketCargo
    if (isSafeNum(r.he3, 0, 1e12) && isSafeNum(r.components, 0, 1e12) && isSafeNum(r.alloy, 0, 1e12)) {
      out.rocketCargo = { he3: r.he3, components: r.components, alloy: r.alloy }
    }
  }

  // ---- 通用数值字段（各自按业务真实值域设定上下限，拒绝 Infinity 与天文溢出） ----
  const numRanges: Record<string, [number, number]> = {
    thrust: [0, 1e6],
    escort: [0, 1e6],
    nextEventDay: [0, 1e8],
    shipBuffer: [0, 1e12],
    earthSpin: [0, 1],
    uidSeq: [1, 1e9],
    buildSeq: [1, 1e9],
    phase: [0, 1],
    savedAt: [0, 1e15],
  }
  for (const [k, [min, max]] of Object.entries(numRanges)) {
    if (k === 'uidSeq' || k === 'buildSeq') {
      if (Number.isInteger(picked[k]) && isSafeNum(picked[k], min, max)) out[k] = picked[k]
    } else if (isSafeNum(picked[k], min, max)) {
      out[k] = picked[k]
    }
  }

  // ---- 关键标量严格收敛到合法域（非法一律不写入 out，绝不写入 null 覆盖 base 默认值） ----
  if (isSafeNum(picked.day, 1, 1e6)) out.day = Math.floor(picked.day as number)
  if (isSafeNum(picked.chapter, 1, 20)) out.chapter = Math.floor(picked.chapter as number)
  if (picked.speed === 0 || picked.speed === 1 || picked.speed === 2 || picked.speed === 4) out.speed = picked.speed
  if (picked.planet === 'luna' || picked.planet === 'earth') out.planet = picked.planet
  if (picked.mode === 'campaign' || picked.mode === 'sandbox') out.mode = picked.mode as GameMode
  if (typeof picked.eventsEnabled === 'boolean') out.eventsEnabled = picked.eventsEnabled
  if (typeof picked.arrivalSettled === 'boolean') out.arrivalSettled = picked.arrivalSettled
  if (picked.starSystem === 'sol' || picked.starSystem === 'proxima') out.starSystem = picked.starSystem
  if (isSafeNum(picked.dust, 0, 1)) out.dust = picked.dust
  if (isSafeNum(picked.morale, 0, 100)) out.morale = picked.morale
  if (
    picked.moraleChoice === 'overtime' ||
    picked.moraleChoice === 'evacuate' ||
    picked.moraleChoice === 'sacrifice' ||
    picked.moraleChoice === null
  ) {
    out.moraleChoice = picked.moraleChoice
  }
  if (isSafeNum(picked.moraleChoiceDay, 0, 1e7)) out.moraleChoiceDay = picked.moraleChoiceDay
  if (Number.isInteger(picked.lastImpactCycle) && isSafeNum(picked.lastImpactCycle, 0, 1e6)) {
    out.lastImpactCycle = picked.lastImpactCycle
  }

  return out as SavePayload
}
