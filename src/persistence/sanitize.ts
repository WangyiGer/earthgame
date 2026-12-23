/**
 * 持久化层 · 外部存档 payload 白名单清洗（纯函数，无 DOM / React / three）
 * ==================================================================
 * 背景（阶段 CU 安全取证）：
 *  - decodeSave 只校验 facilities 是数组、resources 是对象；v1/v2 裸 JSON 更是把整个顶层对象当 payload。
 *  - 恶意/手滑的导入 JSON 若塞入 settingsOpen / cinematic / gameState 等非存档字段，
 *    旧逻辑经 restoreGameState 的 `...parsed` 展开会原样注入 GameState（把游戏卡进错误过场/弹窗/异常相机）。
 *  - JSON.parse 允许 `1e999` 解析成 Infinity、`"log": 123` 导致 `.slice` TypeError 崩溃、`facilities:[null]` 产生空壳对象。
 *
 * 本模块只做三件事：白名单挑键（天然免疫 __proto__ / 原型链污染）、按字段类型与边界清洗、拒绝非有限数值。
 */
import type { GameMode } from '../game/types'
import type { SavePayload } from './schema'

type RawObj = Record<string, unknown>

/** 与 saveSlice.save 落盘的 36 个字段严格对齐（外加迁移兼容的 phase / savedAt），其余一律丢弃 */
export const SAVE_PAYLOAD_FIELDS = [
  'facilities', 'resources', 'capacities', 'day', 'phases', 'uidSeq', 'speed', 'planet', 'chapter',
  'thrust', 'escort', 'eventsEnabled', 'log', 'stats', 'mode', 'missions', 'milestones', 'activeEvents',
  'eventWarnings', 'nextEventDay', 'shipments', 'shipBuffer', 'earthSpin', 'techTree', 'rocketCargo',
  'arrivalSettled', 'buildQueue', 'buildSeq', 'starSystem', 'stress', 'dust', 'morale', 'moraleChoice',
  'moraleChoiceDay', 'dispatch', 'phase', 'savedAt',
] as const

const ARRAY_FIELDS = ['log', 'activeEvents', 'eventWarnings', 'shipments', 'buildQueue'] as const
const OBJECT_FIELDS = ['phases', 'stats', 'missions', 'milestones', 'techTree', 'capacities'] as const
const NUM_FIELDS = ['thrust', 'escort', 'nextEventDay', 'shipBuffer', 'earthSpin', 'uidSeq', 'buildSeq', 'phase', 'savedAt'] as const

function isObj(v: unknown): v is RawObj {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function isSafeNum(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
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
    facilities: (picked.facilities as unknown[]).filter((f): f is RawObj => isObj(f)).map((f) => ({ ...f })),
    resources,
  }

  for (const k of ARRAY_FIELDS) {
    const v = picked[k]
    if (Array.isArray(v)) out[k] = v
  }
  for (const k of OBJECT_FIELDS) {
    const v = picked[k]
    if (isObj(v)) out[k] = { ...v }
  }
  for (const k of NUM_FIELDS) {
    const v = picked[k]
    if (isSafeNum(v, -1e9, 1e15)) out[k] = v
  }

  // 关键标量严格收敛到合法域
  if (isSafeNum(picked.day, 1, 1e6)) out.day = Math.floor(picked.day as number)
  if (isSafeNum(picked.chapter, 1, 20)) out.chapter = Math.floor(picked.chapter as number)
  if (picked.speed === 0 || picked.speed === 1 || picked.speed === 2 || picked.speed === 4) out.speed = picked.speed
  if (picked.planet === 'luna' || picked.planet === 'earth') out.planet = picked.planet
  if (picked.mode === 'campaign' || picked.mode === 'sandbox') out.mode = picked.mode as GameMode
  if (typeof picked.eventsEnabled === 'boolean') out.eventsEnabled = picked.eventsEnabled
  if (typeof picked.arrivalSettled === 'boolean') out.arrivalSettled = picked.arrivalSettled
  if (typeof picked.starSystem === 'string' && picked.starSystem.length <= 32) out.starSystem = picked.starSystem
  if (picked.stress === null || isObj(picked.stress)) out.stress = picked.stress
  if (picked.morale === null || isSafeNum(picked.morale, 0, 1e6)) out.morale = picked.morale
  if (picked.moraleChoice === null || typeof picked.moraleChoice === 'string') out.moraleChoice = picked.moraleChoice
  if (isSafeNum(picked.moraleChoiceDay, -1, 1e6)) out.moraleChoiceDay = picked.moraleChoiceDay

  return out as SavePayload
}
