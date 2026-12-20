import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { stripExportTransmissionDirt } from '../lunaBaseMaterials'

/**
 * §BC（2026-12-20）脏导出透射剥离。
 * `nasa-hires/vab.glb` 的 8 个材质全是 transmission=1 + ior=1 + specularIntensity=0 + DoubleSide，
 * 触发 three 的 per-frame transmission pass + BackSide flip 现编卡顿；这里锁住剥离条件与边界。
 */
describe('stripExportTransmissionDirt', () => {
  it('剥离破导出签名（transmission>=1 且 ior=1 且 specularIntensity=0）并 bump version', () => {
    const mat = new THREE.MeshPhysicalMaterial({
      transmission: 1,
      ior: 1,
      specularIntensity: 0,
      side: THREE.DoubleSide,
      transparent: false,
    })
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat)
    const g = new THREE.Group()
    g.add(mesh)
    const v0 = mat.version
    stripExportTransmissionDirt(g)
    expect(mat.transmission).toBe(0)
    expect(mat.version).toBeGreaterThan(v0)
    expect(mat.side).toBe(THREE.DoubleSide) // 只动 transmission，side 保持原样
    expect(mat.ior).toBe(1)
  })

  it('真玻璃（ior≈1.5、有镜面）不受影响', () => {
    const glass = new THREE.MeshPhysicalMaterial({ transmission: 1, ior: 1.5, specularIntensity: 1 })
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), glass)
    const v0 = glass.version
    stripExportTransmissionDirt(new THREE.Group().add(mesh))
    expect(glass.transmission).toBe(1)
    expect(glass.version).toBe(v0)
  })

  it('仅 ior=1 或有透射但不满足三条件之一时都不动', () => {
    const cases = [
      new THREE.MeshPhysicalMaterial({ transmission: 1, ior: 1.5, specularIntensity: 0 }),
      new THREE.MeshPhysicalMaterial({ transmission: 1, ior: 1, specularIntensity: 1 }),
      new THREE.MeshPhysicalMaterial({ transmission: 0.5, ior: 1, specularIntensity: 0 }),
      new THREE.MeshStandardMaterial({ roughness: 0.6 }),
    ]
    const g = new THREE.Group()
    for (const m of cases) g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m))
    stripExportTransmissionDirt(g)
    expect((cases[0] as THREE.MeshPhysicalMaterial).transmission).toBe(1)
    expect((cases[1] as THREE.MeshPhysicalMaterial).transmission).toBe(1)
    expect((cases[2] as THREE.MeshPhysicalMaterial).transmission).toBe(0.5)
    expect(cases[3].type).toBe('MeshStandardMaterial')
  })

  it('支持材质数组 + 嵌套组', () => {
    const dirty = new THREE.MeshPhysicalMaterial({ transmission: 1, ior: 1, specularIntensity: 0 })
    const clean = new THREE.MeshPhysicalMaterial({ transmission: 1, ior: 1.5, specularIntensity: 1 })
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [dirty, clean])
    const inner = new THREE.Group()
    inner.add(mesh)
    const g = new THREE.Group()
    g.add(inner)
    stripExportTransmissionDirt(g)
    expect(dirty.transmission).toBe(0)
    expect(clean.transmission).toBe(1)
  })
})