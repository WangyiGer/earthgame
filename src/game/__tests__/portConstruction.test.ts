import { beforeEach, describe, expect, it } from 'vitest'
import {
  PORT_CONSTRUCTION_CENTER,
  PORT_CONSTRUCTION_SITES,
  PORT_CONSTRUCTION_TOTAL,
  canAffordPortSite,
  portSiteCostText,
} from '../portConstruction'
import { portConstructionBus } from '../../lib/portConstructionBus'

describe('portConstruction data', () => {
  it('defines exactly three unique sockets inside the 82 m walkable island', () => {
    expect(PORT_CONSTRUCTION_TOTAL).toBe(3)
    expect(new Set(PORT_CONSTRUCTION_SITES.map((s) => s.id)).size).toBe(3)
    for (const s of PORT_CONSTRUCTION_SITES) {
      expect(Math.hypot(s.x, s.z)).toBeLessThan(82)
      expect(s.radius).toBeGreaterThan(0)
      expect(s.labelY).toBeGreaterThan(5)
    }
  })

  it('keeps the driver beam at the geometric middle of the north sockets', () => {
    const xs = PORT_CONSTRUCTION_SITES.map((s) => s.x)
    const zs = PORT_CONSTRUCTION_SITES.map((s) => s.z)
    expect(PORT_CONSTRUCTION_CENTER.x).toBeCloseTo((Math.min(...xs) + Math.max(...xs)) / 2, 5)
    expect(PORT_CONSTRUCTION_CENTER.z).toBeGreaterThanOrEqual(Math.min(...zs))
    expect(PORT_CONSTRUCTION_CENTER.z).toBeLessThanOrEqual(Math.max(...zs))
  })
})

describe('portConstruction cost (§302)', () => {
  it('gives every socket a positive one-time cost and stays within the opening stock', () => {
    // 与 constants.ts INITIAL_RESOURCES 同口径：开局 800 拨款 / 260 合金 / 60 组件
    const opening = { credits: 800, alloy: 260, components: 60 }
    const total = { credits: 0, alloy: 0, components: 0 }
    for (const s of PORT_CONSTRUCTION_SITES) {
      const c = s.cost
      for (const key of ['credits', 'alloy', 'components'] as const) {
        expect(c[key] ?? 0).toBeGreaterThanOrEqual(0)
        total[key] += c[key] ?? 0
      }
      expect((c.credits ?? 0) + (c.alloy ?? 0) + (c.components ?? 0)).toBeGreaterThan(0)
      expect(canAffordPortSite(opening, s)).toBe(true)
    }
    expect(total.credits).toBeLessThanOrEqual(opening.credits)
    expect(total.alloy).toBeLessThanOrEqual(opening.alloy)
    expect(total.components).toBeLessThanOrEqual(opening.components)
  })

  it('checks each resource independently and treats missing keys as zero', () => {
    const probe = { ...PORT_CONSTRUCTION_SITES[0], cost: { credits: 100, alloy: 50, components: 10 } }
    expect(canAffordPortSite({ credits: 100, alloy: 50, components: 10 }, probe)).toBe(true)
    expect(canAffordPortSite({ credits: 99, alloy: 50, components: 10 }, probe)).toBe(false)
    expect(canAffordPortSite({ credits: 100, alloy: 49, components: 10 }, probe)).toBe(false)
    expect(canAffordPortSite({ credits: 100, alloy: 50, components: 9 }, probe)).toBe(false)
    expect(canAffordPortSite({}, probe)).toBe(false)
    expect(canAffordPortSite({ credits: 100, alloy: 50 }, { ...probe, cost: { credits: 100, alloy: 50 } })).toBe(true)
  })

  it('formats the HUD cost line with only the non-zero parts', () => {
    const probe = { ...PORT_CONSTRUCTION_SITES[0], cost: { credits: 120, alloy: 40 } }
    expect(portSiteCostText(probe)).toBe('₵120 · 合金40')
    expect(portSiteCostText(PORT_CONSTRUCTION_SITES[1])).toBe('₵100 · 合金30 · 组件15')
    expect(portSiteCostText({ ...probe, cost: {} })).toBe('')
  })
})

describe('portConstructionBus', () => {
  beforeEach(() => portConstructionBus.reset())

  it('installs each module once and exposes progress 0→3', () => {
    expect(portConstructionBus.count).toBe(0)
    expect(portConstructionBus.allBuilt).toBe(false)
    expect(portConstructionBus.build('energy')).toBe(true)
    expect(portConstructionBus.build('energy')).toBe(false)
    expect(portConstructionBus.count).toBe(1)
    expect(portConstructionBus.isBuilt('energy')).toBe(true)
    expect(portConstructionBus.build('cooling')).toBe(true)
    expect(portConstructionBus.build('control')).toBe(true)
    expect(portConstructionBus.count).toBe(3)
    expect(portConstructionBus.allBuilt).toBe(true)
  })

  it('reset clears both state and progress', () => {
    portConstructionBus.build('control')
    expect(portConstructionBus.count).toBe(1)
    portConstructionBus.reset()
    expect(portConstructionBus.count).toBe(0)
    expect(portConstructionBus.allBuilt).toBe(false)
    expect(portConstructionBus.isBuilt('control')).toBe(false)
  })
})
