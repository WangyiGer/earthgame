/**
 * §167 电台叙事桥 + §183 M5 密度/第二拍。
 * 章节台词轮播（每章多角色多句）；断供/损毁/坏结局触发压力反应；
 * 两难选择后 3 游戏日内播回响承认选择。只读 store + 纯函数，写 store.radio。
 */
import { useEffect, useRef } from 'react'
import { useGame } from '../store/useStore'
import { pickRadioLine, linesForChapter, pressureLine, echoLine } from '../game/radio'
import { radiationMult, microMeteorForecast } from '../game/pressure'
import { choiceRadio } from '../game/choices'

const ROTATE_MS = 9000

export default function RadioBridge() {
  const idx = useRef(0)
  const lastChapter = useRef(-1)
  const echoUntil = useRef(0)
  const echoTick = useRef(0)

  useEffect(() => {
    const show = (l: { speaker: string; role: string; text: string } | null) => {
      if (!l) return
      const cur = useGame.getState().radio
      if (cur?.text !== l.text) useGame.setState({ radio: { speaker: l.speaker, role: l.role, text: l.text } })
    }

    const check = () => {
      const g = useGame.getState()
      if (!g.started || g.view !== 'game') return

      // 压力第二拍（最高优先）：坏结局 > 损毁 > 断供
      if (g.milestones.badEnding) return show(pressureLine('bad'))
      if (g.facilities.some((f) => f.damaged)) return show(pressureLine('damage'))
      const starved = (g.stress?.[g.planet] ?? 0) > 0
      if (starved) return show(pressureLine('starve'))
      if (microMeteorForecast(g) !== null) return show(pressureLine('meteor'))
      if (radiationMult(g) < 1) return show(pressureLine('radiation'))

      // 回响第二拍：选择后 3 游戏日内承认选择
      if (g.milestones.choice) {
        if (echoUntil.current === 0) {
          echoUntil.current = g.day + 3
          return show(choiceRadio(g.milestones.choice)) // 首拍：牺牲反应
        }
        if (g.day <= echoUntil.current) {
          const l = echoLine(g.milestones.choice, echoTick.current)
          return show(l)
        }
        return // 回响期结束，保留最后一条
      }

      // 章节台词轮播
      if (g.chapter !== lastChapter.current) {
        lastChapter.current = g.chapter
        idx.current = 0
      }
      const pool = linesForChapter(g.chapter)
      if (pool.length) {
        show(pool[idx.current % pool.length])
      } else {
        show(pickRadioLine({ chapter: g.chapter, milestones: g.milestones }))
      }
    }

    check()
    const unsub = useGame.subscribe(check)
    const timer = window.setInterval(() => {
      const g = useGame.getState()
      if (!g.started || g.view !== 'game') return
      // 只在无压力/无回响时轮播章节台词
      if (g.milestones.badEnding || g.facilities.some((f) => f.damaged) || (g.stress?.[g.planet] ?? 0) > 0 || g.milestones.choice) return
      idx.current++
      echoTick.current++
      check()
    }, ROTATE_MS)
    return () => {
      unsub()
      window.clearInterval(timer)
    }
  }, [])
  return null
}