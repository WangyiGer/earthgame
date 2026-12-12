// §167 电台叙事骨架 + §183 M5 密度/第二拍。
// 纯数据，无 DOM/React/three。三个有名字、有立场的角色，在关键节点通过电台发声。
import { NARRATIVE_LINES } from './narrative'

export interface RadioLine {
  id: string
  speaker: string
  role: string
  text: string
  trigger: 'chapter' | 'firstIgnition' | 'departure' | 'pressure' | 'echo'
  chapter?: number
}

const BASE_LINES: RadioLine[] = [
  { id: 'r-luna-1', speaker: '林晚', role: '月面基地指挥官', text: '这里是广寒基地。月昼还有十四天，把第一束光点亮——地球在看着我们。', trigger: 'chapter', chapter: 1 },
  { id: 'r-luna-2', speaker: '林晚', role: '月面基地指挥官', text: '质量加速器充能完毕。每一船氦-3，都是地球多撑一天的底气。', trigger: 'chapter', chapter: 2 },
  { id: 'r-ignition', speaker: '陈屿', role: '行星发动机总师', text: '点火确认。抬头看——那道光柱会刺穿云层。我们真的推动了地球。', trigger: 'firstIgnition' },
  { id: 'r-earth-3', speaker: '陈屿', role: '行星发动机总师', text: '首座发动机并网。别停下，一万二千台的阵列在等下一个核心机组。', trigger: 'chapter', chapter: 3 },
  { id: 'r-stop-5', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '地球停转确认。海洋涌向大陆的那一刻，我才明白「移山」两个字的重量。', trigger: 'chapter', chapter: 5 },
  { id: 'r-global-6', speaker: '陈屿', role: '行星发动机总师', text: '万机同步。六座核心机组唤醒整张阵列——听，那是十二千台同时点火的低频。', trigger: 'chapter', chapter: 6 },
  { id: 'r-departure', speaker: '苏茉', role: 'UEG 领航员号舰长', text: '领航员号离港。地球在身后变成一颗蓝色弹珠。我们选择希望。', trigger: 'departure' },
]

/** 全量台词 = 基础 + M5 叙事（每章每角色≥2 + 压力/回响第二拍）。 */
export const RADIO_LINES: RadioLine[] = [...BASE_LINES, ...NARRATIVE_LINES]

/** 按当前状态取应播的电台台词（chapter 取最早达标条；里程碑优先） */
export function pickRadioLine(state: {
  chapter: number
  milestones: { firstIgnition?: boolean; departed?: boolean }
}): RadioLine | null {
  if (state.milestones.departed) return RADIO_LINES.find((l) => l.trigger === 'departure') ?? null
  if (state.milestones.firstIgnition) {
    const ign = RADIO_LINES.find((l) => l.trigger === 'firstIgnition')
    const ch = latestChapterLine(state.chapter)
    if (ign && (!ch || (ch.chapter ?? 0) <= 3)) return ign
  }
  return latestChapterLine(state.chapter)
}

function latestChapterLine(chapter: number): RadioLine | null {
  // ch5 停转是叙事锚点，优先返回停转台词；其余取最早达标条
  if (chapter === 5) return RADIO_LINES.find((l) => l.id === 'r-stop-5') ?? null
  const lines = RADIO_LINES.filter((l) => l.trigger === 'chapter' && (l.chapter ?? 0) <= chapter)
  return lines.length ? lines[0] : null
}

/** §183 M5：当前章节的全部台词（供轮播，提升密度）。 */
export function linesForChapter(chapter: number): RadioLine[] {
  return RADIO_LINES.filter((l) => l.trigger === 'chapter' && l.chapter === chapter)
}

/** 压力第二拍：断供/损毁/坏结局/辐射/微陨石时按严重度取角色反应。 */
export function pressureLine(kind: 'starve' | 'damage' | 'bad' | 'radiation' | 'meteor'): RadioLine | null {
  const map = { starve: 'p-starve-chen', damage: 'p-damage-chen', bad: 'p-bad-su', radiation: 'p-rad-lin', meteor: 'p-meteor-chen' }
  return RADIO_LINES.find((l) => l.id === map[kind]) ?? null
}

/** 回响第二拍：选择后承认你的选择（轮换角色）。 */
export function echoLine(choice: 'save-city' | 'save-engines', tick: number): RadioLine | null {
  const pool = RADIO_LINES.filter((l) => l.trigger === 'echo' && l.id.startsWith(choice === 'save-city' ? 'e-city' : 'e-eng'))
  return pool.length ? pool[tick % pool.length] : null
}