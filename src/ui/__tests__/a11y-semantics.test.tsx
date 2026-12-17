import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

/**
 * 阶段 6 可访问性语义回归（SSR，无新增依赖）：
 * 遮罩为原生可聚焦按钮、弹层具备 dialog 语义、暂停层无 role=button 嵌套真实按钮。
 * 用轻量 mock store 提供选择器快照，避免 node 环境下加载浏览器诊断探针。
 */

const mocks = vi.hoisted(() => ({ state: {} as Record<string, unknown> }))
vi.mock('../../store/useStore', () => ({
  useGame: (selector: (s: Record<string, unknown>) => unknown) => selector(mocks.state),
}))
vi.mock('../../audio/sound', () => ({
  isAudioMuted: () => false,
  toggleAudioMuted: () => true,
}))

import HoloPanel from '../HoloPanel'
import PauseOverlay from '../PauseOverlay'
import { Button } from '../primitives/Button'

beforeEach(() => {
  mocks.state = {
    holoPanelOpen: false,
    view: 'game',
    started: false,
    gameState: 'FPS_ACTIVE',
    setHoloPanelOpen: () => {},
    setGameState: () => {},
    save: () => {},
    setSystemOpen: () => {},
    backToTitle: () => {},
    resources: { he3: 37, alloy: 260, components: 60, power: 0, water: 0, credits: 950, crew: 6 },
    techTree: { points: 0, unlockedTechs: [] },
    facilities: [{ planet: 'earth' }, { planet: 'luna' }],
    day: 12,
  }
})

describe('UI 可访问性语义（SSR）', () => {
  it('轨道管理台：dialog 语义 + 原生遮罩按钮 + 标题关联', () => {
    mocks.state = { ...mocks.state, holoPanelOpen: true, view: 'station' }
    const html = renderToStaticMarkup(<HoloPanel />)
    expect(html).toContain('data-testid="holo-panel"')
    expect(html).toContain('role="dialog"')
    expect(html).toContain('aria-modal="true"')
    expect(html).toContain('aria-labelledby="holo-panel-title"')
    expect(html).toContain('id="holo-panel-title"')
    expect(html).toContain('<button type="button" aria-label="关闭轨道管理台"')
  })

  it('轨道管理台：关闭态不渲染', () => {
    mocks.state = { ...mocks.state, holoPanelOpen: false, view: 'station' }
    expect(renderToStaticMarkup(<HoloPanel />)).toBe('')
  })

  it('暂停层：无外层 role=button，背景继续按钮有 aria-label，保留 e2e 契约', () => {
    mocks.state = { ...mocks.state, started: true, gameState: 'PAUSED', view: 'game' }
    const html = renderToStaticMarkup(<PauseOverlay />)
    expect(html).toContain('data-testid="pause-overlay"')
    expect(html).toContain('<button type="button" aria-label="点击继续游戏"')
    expect(html).not.toContain('role="button"')
    for (const id of ['pause-save', 'pause-settings', 'pause-back-title']) {
      expect(html).toContain(`data-testid="${id}"`)
    }
  })

  it('Button 原语：默认 type=button，尺寸档位满足触控门槛', () => {
    const md = renderToStaticMarkup(<Button>确认</Button>)
    expect(md).toContain('type="button"')
    expect(md).toContain('h-10')
    expect(renderToStaticMarkup(<Button size="lg">确认</Button>)).toContain('h-12')
    expect(renderToStaticMarkup(<Button size="sm">确认</Button>)).toContain('h-8')
  })
})