// §174 叙事DoD（AAA 红牌7/§7.3）：至少 1 个玩家选择造成永久后果 + 1 个牺牲场景。
// CH.5 停转窗口：转向机并网功率只够保一边——地下城生命维持 vs 发动机阵列冷却。
// 纯函数，无 DOM/React/three；后果乘数在未选择时恒为 1（不碰既有经济基线）。

export type CrisisChoice = 'save-city' | 'save-engines'

export interface ChoiceOption {
  id: CrisisChoice
  title: string
  desc: string
  /** 牺牲方（永久后果文案） */
  sacrifice: string
}

export const CRISIS_CHOICE: { prompt: string; options: ChoiceOption[] } = {
  prompt: '停转窗口：转向机并网功率只够保一边。地下城生命维持，还是发动机阵列冷却？',
  options: [
    {
      id: 'save-city',
      title: '保地下城',
      desc: '生命维持优先，殖民地工位出勤 +15%。',
      sacrifice: '发动机阵列冷却降载，推力增速 −25%（永久）。',
    },
    {
      id: 'save-engines',
      title: '保发动机',
      desc: '冷却优先，推力增速 +15%。',
      sacrifice: '地下城生命维持降载，工位出勤 −10%（永久）。',
    },
  ],
}

/** 选择后的推力增速乘数（未选择=1） */
export function choiceThrustMult(choice: CrisisChoice | null | undefined): number {
  if (choice === 'save-engines') return 1.15
  if (choice === 'save-city') return 0.75
  return 1
}

/** 选择后的地球工位出勤乘数（未选择=1） */
export function choiceCrewMult(choice: CrisisChoice | null | undefined): number {
  if (choice === 'save-city') return 1.15
  if (choice === 'save-engines') return 0.9
  return 1
}

/** 选择后的电台反应（牺牲场景叙事） */
export function choiceRadio(choice: CrisisChoice): { speaker: string; role: string; text: string } {
  if (choice === 'save-city') {
    return {
      speaker: '陈屿',
      role: '行星发动机总师',
      text: '保地下城。阵列冷却降载，推力会慢下来——但人活着，才有下一台发动机。',
    }
  }
  return {
    speaker: '林晚',
    role: '月面基地指挥官',
    text: '保发动机。地下城降载……这个决定我记下了。愿牺牲不被忘记。',
  }
}