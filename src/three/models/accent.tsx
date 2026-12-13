/**
 * accent —— 建筑模型的高亮色注入
 * =================================================================
 * 原文件丢失。Models.tsx 的挂载表用它把"同一个模型组件"染成不同设施色：
 *   luna_solar: withAccent(SolarBlanketArkRef, MODEL_ACCENTS.solar)
 * 语义：调用方给了 color 就用调用方的，没给（或为空串）才回落到该设施
 * 的专属强调色。这样展示间按设施染色、游戏内按阵营色染色互不打架。
 */
import type { ReactElement } from 'react'
import type { ModelProps } from './Models'

/** 九类设施的代表色（取自 UEG 白橙工业风 + 各设施的功能色） */
export const MODEL_ACCENTS = {
  /** 太阳能帆板：暖橙反光 */
  solar: '#ffb347',
  /** 月壤打印机：冷白金属 */
  printer: '#c9d4dd',
  /** 月面阻尼器：橙红警示 */
  dampener: '#ff7a3d',
  /** 拦截机库：冷蓝跑道灯 */
  interceptor: '#8fd0ff',
  /** 变电中继：琥珀电光 */
  substation: '#ffd166',
  /** 货运中继：青蓝信标 */
  relay: '#63e6ff',
  /** 比邻星基地：暖白舱体 */
  proxima: '#ffefe0',
  /** 聚变阵列：等离子青 */
  fusion: '#9fe8ff',
  /** 万神殿：金色礼光 */
  pantheon: '#ffcf8a',
} as const

export type AccentName = keyof typeof MODEL_ACCENTS

/**
 * 包一层强调色。返回仍是 ModelComponent 形状（facility + color），
 * 因此可以直接塞进 Models.tsx 的 MODEL_MAP。
 */
export function withAccent(
  Comp: (props: ModelProps) => ReactElement,
  accent: string,
): (props: ModelProps) => ReactElement {
  return function Accented(props: ModelProps): ReactElement {
    const color = props.color && props.color.length > 0 ? props.color : accent
    return <Comp {...props} color={color} />
  }
}
