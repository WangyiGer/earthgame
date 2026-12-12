/**
 * 音效桥（F1）
 * ---------------------------------------------------------------------------
 * 唯一职责：把「游戏状态变化」翻译成「音效」。
 * 不在 store 内部直接调 playSound 的原因：store 是纯数据 + 纯逻辑层，
 * 不能依赖 AudioContext；由这个组件统一订阅，逻辑层保持可测、可存档。
 *
 * 同时负责两件系统级的事：
 *   1. 首次用户手势解锁音频（浏览器自动播放策略）；
 *   2. 全局 UI 点击音（事件委托，避免给几十个按钮各加一行 onClick）。
 */

import { useEffect } from 'react'
import { startLunaWind, stopLunaWind, startChapterMusic, startEndingTheme, stopChapterMusic, chapterMusicSnapshot, SOUND_SPECS } from './sound'
import { useGame } from '../store/useStore'
import {
  audioSnapshot,
  isAudioMuted,
  playSound,
  resumeAudio,
  setAudioMuted,
  spatialSnapshot,
  playSoundAt,
  suspendAudio,
  unlockAudio,
  type SoundId,
} from './sound'
import { CINEMATIC_SCRIPTS, cinematicPhaseIndex, cinematicScript } from '../game/cinematics'

const countMeteorWarnings = (w: { id: string }[]) => w.filter((x) => x.id === 'meteor_rain').length
const hasMeteorActive = (a: { id: string }[]) => a.some((x) => x.id === 'meteor_rain')

export default function SoundBridge() {
  // T2-24 月面风声氛围：started + 月面游戏视图时循环（zustand subscribe 低频判定）
  useEffect(() => {
    const check = () => {
      const g = useGame.getState()
      if (g.started && g.view === 'game' && g.planet === 'luna') startLunaWind()
      else stopLunaWind()
    }
    check()
    const unsub = useGame.subscribe(check)
    return () => {
      unsub()
      stopLunaWind()
    }
  }, [])
  // §166 章节专属音乐状态：started+游戏视图时按 chapter 换调式（AAA 音频DoD）
  useEffect(() => {
    const check = () => {
      const g = useGame.getState()
      if (g.started && g.view === 'game') {
        // §173 离港演出播结局主题曲，其余按章节
        if (g.cinematic?.kind === 'departure') startEndingTheme()
        else startChapterMusic(g.chapter)
      } else stopChapterMusic()
    }
    check()
    const unsub = useGame.subscribe(check)
    return () => {
      unsub()
      stopChapterMusic()
    }
  }, [])
  useEffect(() => {
    const onGesture = () => {
      unlockAudio()
    }
    window.addEventListener('pointerdown', onGesture, { passive: true, capture: true })
    window.addEventListener('keydown', onGesture, { capture: true })

    /** 全局 UI 点击音：只在可交互元素上响，disabled 静音 */
    const onClick = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null
      if (!target) return
      const el = target.closest('button, [role="button"], [data-sound]') as HTMLElement | null
      if (!el) return
      if (el instanceof HTMLButtonElement && el.disabled) return
      if (el.getAttribute('aria-disabled') === 'true') return
      playSound('click')
    }
    window.addEventListener('pointerdown', onClick, { passive: true, capture: true })

    const onVisibility = () => {
      if (document.hidden) suspendAudio()
      else resumeAudio()
    }
    document.addEventListener('visibilitychange', onVisibility)

    const unsub = useGame.subscribe((s, p) => {
      // 1) 登舰 → 发射
      if (p.gameState !== 'ROCKET_BOARDING' && s.gameState === 'ROCKET_BOARDING') {
        playSound('launch')
      }

      // 2) 操作失败提示（装货不足/资源不足/无法…）
      if (s.playerPrompt && s.playerPrompt !== p.playerPrompt && /不足|失败|无法|损坏/.test(s.playerPrompt)) {
        playSound('error')
      }

      // 3) 建筑完工
      if (s.stats.builtCount > p.stats.builtCount) playSound('build_complete')

      // 4) 陨石预警（新增一条 meteor_rain 预警）
      if (countMeteorWarnings(s.eventWarnings) > countMeteorWarnings(p.eventWarnings)) {
        playSound('meteor_warning')
      }

      // 5) 陨石抵达：有拦截日志则放拦截声，否则放撞击声
      if (!hasMeteorActive(p.activeEvents) && hasMeteorActive(s.activeEvents)) {
        const intercepted = s.log.slice(0, 6).some((l) => /拦截/.test(l.text))
        playSound(intercepted ? 'intercept' : 'impact')
      }

      // 6) 对接成功切站
      if (p.view !== 'station' && s.view === 'station') playSound('dock')

      // 6b) §151 进入硬对接：锁定音（捕获夹爪收拢的听觉反馈）
      if (p.gameState !== 'ROCKET_DOCKING' && s.gameState === 'ROCKET_DOCKING') playSound('intercept')

      // 7) 演出开场音
      const prevKind = p.cinematic?.kind ?? null
      const nextKind = s.cinematic?.kind ?? null
      if (nextKind && nextKind !== prevKind) {
        if (nextKind === 'stop') playSound('earth_stop')
        else if (nextKind === 'global') playSound('ignition')
        else if (nextKind === 'ignition') playSound('ignition') // §166 首座点火此前无声，补三层点火音
        else if (nextKind === 'departure') playSound('warp')
      }

      // 8) 演出分幕提示音
      if (s.cinematic && s.cinematicPhase !== p.cinematicPhase) {
        const script = cinematicScript(s.cinematic.kind)
        if (script) {
          const cue = script.cues.find((c) => c.phase === s.cinematicPhase)
          if (cue) playSound(cue.sound)
        }
      }
    })

    if (import.meta.env.DEV) {
      ;(window as unknown as { __audio?: unknown }).__audio = {
        snapshot: audioSnapshot,
        play: (id: SoundId) => playSound(id),
        /** T5-04：按世界坐标播放 + 空间化读数（e2e 断言距离衰减/方位） */
        playAt: (id: SoundId, pos: [number, number, number]) => playSoundAt(id, pos),
        spatial: spatialSnapshot,
        unlock: unlockAudio,
        mute: setAudioMuted,
        muted: isAudioMuted,
        /** §166 音频DoD 探针：ignition 低/中/高三层结构 + 章节音乐状态 */
        layers: {
          ignition: {
            low: SOUND_SPECS.ignition.layers.some((l) => 'wave' in l && l.wave === 'sine'),
            mid: SOUND_SPECS.ignition.layers.some((l) => 'wave' in l && l.wave === 'sawtooth'),
            high: SOUND_SPECS.ignition.layers.some((l) => l.filter?.type === 'highpass'),
          },
        },
        music: chapterMusicSnapshot,
        /** 当前演出分幕（供 e2e 断言 UI/相机/音效共用同一条时间轴） */
        phaseOf: (kind: 'stop' | 'global' | 'departure', startedAt: number) => {
          const script = CINEMATIC_SCRIPTS[kind]
          return cinematicPhaseIndex(script, (Date.now() - startedAt) / 1000)
        },
      }
    }

    return () => {
      window.removeEventListener('pointerdown', onGesture, { capture: true } as EventListenerOptions)
      window.removeEventListener('keydown', onGesture, { capture: true } as EventListenerOptions)
      window.removeEventListener('pointerdown', onClick, { capture: true } as EventListenerOptions)
      document.removeEventListener('visibilitychange', onVisibility)
      unsub()
    }
  }, [])

  return null
}
