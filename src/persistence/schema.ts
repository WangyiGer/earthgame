/**
 * 持久化层 · Schema 与键登记（重构规划 §5.3）
 * ==================================================================
 * 本作是离线单机游戏，不引 Postgres / Supabase / SQLite：
 *   - 存档 = 版本化 JSON 信封（SaveEnvelope），当前 schemaVersion = 3；
 *   - 所有 localStorage 键在此集中登记（唯一键表），组件禁止再写裸字符串；
 *   - 读档同时兼容旧格式：裸 GameState JSON（v1 / v2）会被迁移到 v3 信封。
 */
import type { GameMode, GameState } from '../game/types'

/** 存档信封当前版本。变更 payload 结构时 +1，并在 migrations.ts 里补迁移步骤 */
export const SAVE_SCHEMA_VERSION = 3

/**
 * localStorage 键登记表。
 * 注意：save / slotPrefix / prestop / legacy 这几个值不能改——
 * 玩家已有存档与既有 e2e 语义都绑定在这些键上；改的是「值里面的结构」而不是键名。
 */
export const STORAGE_KEYS = {
  /** 默认自动存档（slot 0） */
  save: 'earthgame-save-v2',
  /** 多槽位前缀：earthgame-save-v2-slot{n}（slot 1..3） */
  slotPrefix: 'earthgame-save-v2-slot',
  /** CH.5 停转前检查点（与主存档同格式） */
  prestop: 'earthgame-save-v2-prestop',
  /** 检查点所属槽位（数字字符串） */
  prestopSlot: 'earthgame-save-v2-prestop-slot',
  /** v1 老档（只读回退，不回写） */
  legacySave: 'earthgame-save-v1',
  /** 港区巨构基座施工状态 */
  portConstruction: 'earthgame.portConstruction.v1',
  /** 远征成绩榜 Top5 */
  campaignBoard: 'eg-campaign-board',
  /** 音频静音开关 */
  audioMuted: 'earthgame-audio-muted',
  /** 主音量（0..1 数字字符串） */
  audioVolume: 'earthgame-audio-volume',
  /** 鼠标灵敏度（设置面板持久化） */
  mouseSensitivity: 'earthgame-mouse-sensitivity',
  /** 音乐音量（0..1 数字字符串） */
  musicVolume: 'earthgame-music-volume',
  /** 音效音量（0..1 数字字符串） */
  sfxVolume: 'earthgame-sfx-volume',
  /** 后效画质档（high / medium / low / auto） */
  fxQuality: 'earthgame-fx-quality',
  /** 设施标签开关（'1' / '0'） */
  labelsEnabled: 'earthgame-labels-enabled',
  /** 事件教程已读旗标 */
  eventTutorial: 'eg-event-tutorial-v1',
  /** 行走教程已读旗标 */
  walkTutorial: 'eg-walk-tutorial-v1',
} as const

export const LEGACY_SAVE_KEYS: readonly string[] = [STORAGE_KEYS.legacySave]

/** slot 0 = 默认自动存档键；slot n>0 = 独立槽位键 */
export function saveKeyForSlot(slot: number): string {
  return slot ? `${STORAGE_KEYS.slotPrefix}${slot}` : STORAGE_KEYS.save
}

/** 阶段 CU：手动覆盖 / 导入覆盖前的原档安全备份键（供「撤销上次覆盖」回滚，不参与自动存档写入） */
export function prevSaveKeyForSlot(slot: number): string {
  return `${saveKeyForSlot(slot)}.prev`
}

/** 槽位专属检查点键：slot 0（或非整数异常值）沿用历史全局键名，非 0 整数槽位独立隔离 */
export function prestopKeyForSlot(slot: number): string {
  return Number.isInteger(slot) && slot !== 0 ? `${STORAGE_KEYS.prestop}-${slot}` : STORAGE_KEYS.prestop
}

/** 槽位专属检查点归属槽键：槽 0 键名与历史 prestopSlot 完全不变 */
export function prestopSlotKeyForSlot(slot: number): string {
  return Number.isInteger(slot) && slot !== 0 ? `${STORAGE_KEYS.prestopSlot}-${slot}` : STORAGE_KEYS.prestopSlot
}

/**
 * 存档 payload：store.save() 白名单字段（不含 UI 瞬态）。
 * 旧档没有 schemaVersion，顶层就是这些字段 + savedAt（+ v1 的 phase）。
 */
export type SavePayload = Partial<GameState> & {
  savedAt?: number
  /** v1 老档的单星球相位字段，迁移时并入 phases.luna */
  phase?: number
}

/** v3 存档信封：所有键（存档 / 检查点）统一写这个结构 */
export interface SaveEnvelope {
  schemaVersion: number
  savedAt: number
  slot: number
  mode: GameMode
  payload: SavePayload
}

/** 读档结果（解码 + 迁移后的统一视图） */
export interface DecodedSave {
  payload: SavePayload
  /** 最近保存时间；旧档没有该字段时为 null（→ 不结算离线收益） */
  savedAt: number | null
  schemaVersion: number
  /** 迁移前的来源格式，仅用于诊断 */
  source: 'envelope' | 'legacy-v2' | 'legacy-v1'
  slot: number
  mode: GameMode
  /** 是否经过迁移（source 非 envelope 或版本旧） */
  migrated: boolean
}

/** 标题屏 / 系统菜单用的存档元信息 */
export interface SaveMeta {
  exists: boolean
  chapter?: number
  day?: number
  mode?: GameMode
  started?: boolean
  slot?: number
  /** 最近一次保存时间戳（v1 老档可能没有），标题屏用于「2 小时前」提示 */
  savedAt?: number
  /** 存档信封版本（读档后的当前版本） */
  schemaVersion?: number
  /** 阶段 CW：是否为坏结局（终局锁定）存档——标题屏如实标识并提供检查点/覆盖前备份自救 */
  badEnding?: boolean
}