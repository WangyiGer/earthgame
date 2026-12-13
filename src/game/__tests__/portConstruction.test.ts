import { beforeEach, describe, expect, it } from 'vitest'
import {
  PORT_CONSTRUCTION_CENTER,
  PORT_CONSTRUCTION_SITES,
  PORT_CONSTRUCTION_TOTAL,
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
