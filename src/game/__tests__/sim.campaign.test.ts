// 远征回归：真实引擎 + 脚本玩家跑完整战役，守住三条底线——可通关、不软锁、存档始终合法。
// 2026-12-20 建立时战役连 CH.3 都过不去（地球冷启动工位死锁）；此后任何引擎改动若让这里变红，
// 说明又引入了卡章节 / 死锁 / 非法存档。种子固定（withSeed），结果可复现。
import { describe, it, expect } from 'vitest'
import { runCampaign, withSeed } from './simHarness'

const SEEDS = [1, 2, 3, 4, 5, 6]

describe('远征回归 · 脚本玩家 × 固定种子', () => {
  it(
    '六个种子都能打到 CH.10 新家园，不触发坏结局',
    () => {
      for (const seed of SEEDS) {
        const res = withSeed(seed, () => runCampaign({ maxDays: 3000, dt: 0.5 }))
        const tag = `seed ${seed}`
        expect(res.violations, `${tag} 存档不变量`).toEqual([])
        expect(res.finalChapter, `${tag} 终章`).toBe(10)
        expect(res.arrived, `${tag} 应抵达新家园`).toBe(true)
        expect(res.badEnding, `${tag} 坏结局`).toBe(false)
        expect(res.counts['坏结局'] ?? 0, `${tag} 坏结局事件`).toBe(0)
        // 防死锁补给只在引导阶段出手；反复发放说明某条链路又把玩家卡住了
        expect(res.counts['应急补给'] ?? 0, `${tag} 应急补给次数`).toBeLessThanOrEqual(3)
        for (const ch of [3, 4, 5, 6, 7, 8, 9]) {
          expect(res.chapterDay[ch], `${tag} 未到达 CH.${ch}`).toBeDefined()
        }
      }
    },
    120_000,
  )

  it(
    '开局三章有节奏上限（月面第一束光 → 首座发动机点火 ≤ 150 游戏天；2026-12-20 实测 61 天）',
    () => {
      for (const seed of SEEDS) {
        const res = withSeed(seed, () => runCampaign({ maxDays: 300, dt: 0.5 }))
        expect(res.chapterDay[4], `seed ${seed} 应在 150 天内进入 CH.4`).toBeLessThanOrEqual(150)
        expect(res.violations, `seed ${seed} 存档不变量`).toEqual([])
      }
    },
    60_000,
  )
})
