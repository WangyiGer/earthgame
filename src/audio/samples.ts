/**
 * 真实采样音源映射（T5-03）
 * ---------------------------------------------------------------------------
 * 纯数据层：SoundId -> 样本 URL + 增益微调（相对 SOUND_SPECS.gain 的倍率）。
 * sound.ts 的 playSound 优先走采样；解码失败/未就绪时回退程序合成（SOUND_SPECS.layers）。
 *
 * 素材：Kenney CC0（Interface Sounds / Sci-Fi Sounds 两包，OGA 镜像）
 * https://opengameart.org/content/interface-sounds
 * https://opengameart.org/content/sci-fi-sounds
 * 许可全文见 public/audio/LICENSE-CC0.txt。
 *
 * 未映射的 id（如 meteor_warning）继续走程序合成——三连警报音的合成效果
 * 已贴合预警语义，且没有等价样本，不做替换。
 */
import type { SoundId } from './sound'

export interface SampleDef {
  /** public/ 下的绝对路径 */
  url: string
  /** 相对该音效 SOUND_SPECS.gain 的倍率（Kenney 样本偏响，统一压低） */
  gainMul: number
}

/** 10/11 个音效有真实采样；无条目 = 程序合成 */
export const SAMPLE_MAP: Partial<Record<SoundId, SampleDef>> = {
  click: { url: '/audio/click.ogg', gainMul: 0.8 },
  error: { url: '/audio/error.ogg', gainMul: 0.8 },
  build_complete: { url: '/audio/build_complete.ogg', gainMul: 0.8 },
  intercept: { url: '/audio/intercept.ogg', gainMul: 0.7 },
  impact: { url: '/audio/impact.ogg', gainMul: 0.8 },
  launch: { url: '/audio/launch.ogg', gainMul: 0.8 },
  dock: { url: '/audio/dock.ogg', gainMul: 0.8 },
  ignition: { url: '/audio/ignition.ogg', gainMul: 0.8 },
  earth_stop: { url: '/audio/earth_stop.ogg', gainMul: 0.85 },
  warp: { url: '/audio/warp.ogg', gainMul: 0.8 },
}