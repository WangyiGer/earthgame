import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveFrameloop, resolveRenderDpr } from '../renderQuality'
import {
  getAutoQualityLevel,
  publishAutoQualityLevel,
  subscribeAutoQualityLevel,
} from '../autoQualityBus'
import { resolvePageVisible } from '../../ui/usePageVisibility'

describe('renderQuality · 后台停渲染与 auto 档 DPR 联动', () => {
  afterEach(() => {
    publishAutoQualityLevel('high')
    vi.unstubAllGlobals()
  })

  it('resolveFrameloop：页面隐藏一律停帧；未开局月面停帧；其余正常渲染', () => {
    expect(resolveFrameloop('game', true, false)).toBe('never')
    expect(resolveFrameloop('station', true, false)).toBe('never')
    expect(resolveFrameloop('gallery', false, false)).toBe('never')
    expect(resolveFrameloop('game', false, true)).toBe('never')
    expect(resolveFrameloop('game', true, true)).toBe('always')
    expect(resolveFrameloop('gallery', false, true)).toBe('always')
    expect(resolveFrameloop('port', true, true)).toBe('always')
  })

  it('resolvePageVisible 纯解析：hidden 或 visibilityState=hidden 均为不可见', () => {
    expect(resolvePageVisible(undefined)).toBe(true)
    expect(resolvePageVisible({ hidden: false, visibilityState: 'visible' })).toBe(true)
    expect(resolvePageVisible({ hidden: true, visibilityState: 'visible' })).toBe(false)
    expect(resolvePageVisible({ hidden: false, visibilityState: 'hidden' })).toBe(false)
  })

  it('手动画质档 high / medium / low 与 flightCloak 数值与原 SceneCanvas 公式 100% 一致', () => {
    for (const view of ['game', 'station', 'gallery', 'polar', 'port']) {
      for (const planet of ['luna', 'earth']) {
        for (const dpr of [1, 1.25, 1.5, 2, 2.5]) {
          const ssaaView = view === 'polar' || (view === 'game' && (planet === 'luna' || planet === 'earth'))
          const origHigh: number | [number, number] = ssaaView
            ? Math.min(dpr * 1.25, 2)
            : [1, 1.5]
          expect(resolveRenderDpr({ fxQuality: 'high', autoLevel: 'low', view, planet, flightCloak: false, devicePixelRatio: dpr })).toEqual(origHigh)
          expect(resolveRenderDpr({ fxQuality: 'medium', autoLevel: 'low', view, planet, flightCloak: false, devicePixelRatio: dpr })).toEqual([1, 1.25])
          expect(resolveRenderDpr({ fxQuality: 'low', autoLevel: 'high', view, planet, flightCloak: false, devicePixelRatio: dpr })).toEqual([0.75, 1])
          expect(resolveRenderDpr({ fxQuality: 'high', autoLevel: 'high', view, planet, flightCloak: true, devicePixelRatio: dpr })).toEqual([1, 1])
        }
      }
    }
  })

  it('auto 档 DPR 随 autoLevel 单调下降且不用 SSAA 跳变，并且 DPR 确实随档位变化', () => {
    const base = { fxQuality: 'auto' as const, view: 'game', planet: 'luna', flightCloak: false, devicePixelRatio: 2 }
    const hi = resolveRenderDpr({ ...base, autoLevel: 'high' }) as [number, number]
    const mid = resolveRenderDpr({ ...base, autoLevel: 'medium' }) as [number, number]
    const lo = resolveRenderDpr({ ...base, autoLevel: 'low' }) as [number, number]
    expect(hi).toEqual([1, 1.5])
    expect(mid).toEqual([1, 1.25])
    expect(lo).toEqual([0.75, 1])
    expect(hi[1]).toBeGreaterThan(mid[1])
    expect(mid[1]).toBeGreaterThan(lo[0])
  })

  it('autoQualityBus 只在档位真实变化时通知订阅者', () => {
    const seen: string[] = []
    const unsub = subscribeAutoQualityLevel(() => seen.push(getAutoQualityLevel()))
    expect(getAutoQualityLevel()).toBe('high')
    publishAutoQualityLevel('high') // 相同值不通知
    publishAutoQualityLevel('medium')
    publishAutoQualityLevel('medium') // 重复不通知
    publishAutoQualityLevel('low')
    expect(seen).toEqual(['medium', 'low'])
    expect(getAutoQualityLevel()).toBe('low')
    unsub()
    publishAutoQualityLevel('high')
    expect(seen).toEqual(['medium', 'low'])
    expect(getAutoQualityLevel()).toBe('high')
  })
})
