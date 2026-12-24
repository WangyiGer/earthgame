/**
 * 持久化层 · 解码与迁移（纯函数，无 IO）
 * ==================================================================
 * 负责三件事：
 *   1. encodeEnvelope：把 store.save() 的 payload 包成 v3 信封；
 *   2. decodeSave：把存储里的原始字符串解成 DecodedSave —— 兼容
 *      v3 信封 / v2 裸 JSON / v1 裸 JSON（phase 字段）/ 损坏数据；
 *   3. migratePayload：版本迁移链（以后 schema 再升级只在这里追加步骤）。
 */
import type { GameMode } from '../game/types'
import {
  SAVE_SCHEMA_VERSION,
  type DecodedSave,
  type SaveEnvelope,
  type SavePayload,
} from './schema'

type RawObj = Record<string, unknown>

function isObj(v: unknown): v is RawObj {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

/** 存档 payload 的最低合法性：设施数组 + 资源表 */
function hasCoreFields(p: RawObj): boolean {
  return Array.isArray(p.facilities) && isObj(p.resources)
}

/**
 * 阶段 CY：存档时间锚点必须是有限正毫秒时间戳。
 * JSON 数字 1e999 会被 JSON.parse 解析成 Infinity；0 / 负数则是纪元前伪时间。
 * 统一视为无效（回退 payload.savedAt 或 null → 不触发离线结算），避免 SaveMeta 泄漏 Infinity
 * 令标题屏 fmtAgo 显示「刚刚」，或 encodeEnvelope 把 Infinity 序列化成 null 造成信封对象与落盘值不一致。
 */
function isValidSavedAt(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0
}

/** v1 → v2：把单星球相位 phase 并入 phases.luna（保持旧档不丢进度） */
function migrateV1ToV2(p: SavePayload): SavePayload {
  const out: SavePayload = { ...p }
  if (out.phases == null && typeof out.phase === 'number') {
    out.phases = { luna: out.phase, earth: 0.3 }
  }
  delete out.phase
  return out
}

/**
 * 迁移链：把 fromVersion 的 payload 升到当前 SAVE_SCHEMA_VERSION。
 * v2 → v3 只是「包进 SaveEnvelope」，payload 字段本身不需要转换。
 */
export function migratePayload(payload: SavePayload, fromVersion: number): SavePayload {
  let p = payload
  if (fromVersion < 2) p = migrateV1ToV2(p)
  // 以后新增版本步骤放这里：if (fromVersion < 4) p = migrateV3ToV4(p)
  return p
}

/** 把 payload 包成当前版本的信封（savedAt 从 payload 里挪到信封顶层） */
export function encodeEnvelope(
  payload: SavePayload,
  opts: { slot?: number; savedAt?: number; mode?: GameMode } = {},
): SaveEnvelope {
  const { savedAt: payloadSavedAt, ...rest } = payload
  const savedAt = isValidSavedAt(opts.savedAt)
    ? opts.savedAt
    : isValidSavedAt(payloadSavedAt)
      ? payloadSavedAt
      : Date.now()
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAt,
    slot: opts.slot ?? 0,
    mode: opts.mode ?? (rest.mode === 'sandbox' ? 'sandbox' : 'campaign'),
    payload: rest,
  }
}

/**
 * 信封版本必须是 [1, SAVE_SCHEMA_VERSION] 内的整数：
 * 高于当前版本的存档来自更新的客户端，结构未知，盲走迁移链会写坏玩家数据；
 * 0 / 负数 / 小数属于非法值，同样拒绝。
 */
function isSupportedVersion(v: number): boolean {
  return Number.isInteger(v) && v >= 1 && v <= SAVE_SCHEMA_VERSION
}

/** 解析原始 JSON 字符串；损坏 / 非对象 / 缺核心字段 / 版本不支持 → null */
export function decodeSave(raw: string | null | undefined, slotHint = 0): DecodedSave | null {
  if (!raw) return null
  let obj: unknown
  try {
    obj = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isObj(obj)) return null

  // ① v3+ 信封
  if (typeof obj.schemaVersion === 'number' && isObj(obj.payload)) {
    const env = obj as unknown as SaveEnvelope
    // 版本超出已知范围：按「读不懂」处理（由调用方隔离备份），不做降级迁移
    if (!isSupportedVersion(env.schemaVersion)) return null
    if (!hasCoreFields(env.payload as RawObj)) return null
    const version = env.schemaVersion
    const payload = migratePayload(env.payload, version)
    const savedAt = isValidSavedAt(env.savedAt)
      ? env.savedAt
      : isValidSavedAt(payload.savedAt)
        ? payload.savedAt
        : null
    const mode: GameMode = payload.mode === 'sandbox' || env.mode === 'sandbox' ? 'sandbox' : 'campaign'
    return {
      payload,
      savedAt,
      schemaVersion: SAVE_SCHEMA_VERSION,
      source: 'envelope',
      slot: typeof env.slot === 'number' ? env.slot : slotHint,
      mode,
      migrated: version !== SAVE_SCHEMA_VERSION,
    }
  }

  // ② 旧格式：裸 GameState payload（v1 / v2）
  if (!hasCoreFields(obj)) return null
  const legacy = obj as SavePayload
  const isV1 = legacy.phases == null && typeof legacy.phase === 'number'
  const savedAt = isValidSavedAt(legacy.savedAt) ? legacy.savedAt : null
  const payload = migratePayload(legacy, isV1 ? 1 : 2)
  return {
    payload,
    savedAt,
    schemaVersion: SAVE_SCHEMA_VERSION,
    source: isV1 ? 'legacy-v1' : 'legacy-v2',
    slot: slotHint,
    mode: payload.mode === 'sandbox' ? 'sandbox' : 'campaign',
    migrated: true,
  }
}