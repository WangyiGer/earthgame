import { describe, it, expect } from 'vitest'
import {
  AIM_INFO_MAX_RANGE,
  AIM_INFO_RANGE,
  aimRangeFor,
  pickShape,
  rayHitShape,
  sameAimTarget,
  type AimRay,
  type AimShape,
} from '../aimShapes'

/** 站在 (0,1.6,0) 朝 -Z 看 */
const forward = (dx = 0, dy = 0, dz = -1): AimRay => ({ ox: 0, oy: 1.6, oz: 0, dx, dy, dz })

const box = (over: Partial<AimShape> = {}): AimShape => ({
  id: 'box',
  kind: 'box',
  x: 0,
  z: -10,
  yaw: 0,
  halfW: 2,
  halfD: 2,
  y0: 0,
  y1: 5,
  ...over,
})

describe('准星命中 · 解析包围体', () => {
  it('正对盒体：命中距离 = 相机到近侧面的距离', () => {
    expect(rayHitShape(forward(), box())).toBeCloseTo(8, 6)
  })

  it('准星偏出盒体两侧 / 高出顶面 → 未命中', () => {
    expect(rayHitShape(forward(0.5, 0, -0.866), box())).toBeNull()
    expect(rayHitShape(forward(0, 0.8, -0.6), box())).toBeNull()
  })

  it('盒体带 yaw：命中判定随旋转改变（不是轴对齐近似）', () => {
    // 细长盒体偏离视线轴：未旋转时沿 X 方向长（±6），视线仍落在其宽度内 → 命中
    const long = box({ x: 4, z: -10, halfW: 6, halfD: 0.5 })
    expect(rayHitShape(forward(), long)).toBeCloseTo(9.5, 6)
    // 旋转 90° 后长边转到 Z 方向，X 方向只剩 ±0.5，视线从侧面擦过 → 未命中
    const rotated = box({ x: 4, z: -10, halfW: 6, halfD: 0.5, yaw: Math.PI / 2 })
    expect(rayHitShape(forward(), rotated)).toBeNull()
  })

  it('竖直圆柱：侧面命中；俯视时从顶盖命中', () => {
    const cyl: AimShape = { id: 'c', kind: 'cylinder', x: 0, z: -10, yaw: 0, radius: 2, y0: 0, y1: 8 }
    expect(rayHitShape(forward(), cyl)).toBeCloseTo(8, 6)
    // 从正上方俯视：侧面求交不成立，走顶盖
    const down: AimRay = { ox: 0, oy: 20, oz: -10, dx: 0, dy: -1, dz: 0 }
    expect(rayHitShape(down, cyl)).toBeCloseTo(12, 6)
    // 偏出半径
    const side: AimRay = { ox: 5, oy: 20, oz: -10, dx: 0, dy: -1, dz: 0 }
    expect(rayHitShape(side, cyl)).toBeNull()
  })

  it('零尺寸形状不命中（脏数据防御）', () => {
    expect(rayHitShape(forward(), box({ halfW: 0 }))).toBeNull()
    expect(rayHitShape(forward(), { id: 'c', kind: 'cylinder', x: 0, z: -5, yaw: 0, radius: 0, y0: 0, y1: 3 })).toBeNull()
  })
})

describe('准星命中 · 交互距离与最近目标', () => {
  it('交互距离：默认 30m，随包围半径放大并封顶', () => {
    expect(aimRangeFor(null)).toBe(AIM_INFO_RANGE)
    expect(aimRangeFor(0)).toBe(AIM_INFO_RANGE)
    expect(aimRangeFor(4)).toBe(AIM_INFO_RANGE)
    expect(aimRangeFor(20)).toBe(50)
    expect(aimRangeFor(1000)).toBe(AIM_INFO_MAX_RANGE)
  })

  it('多个形状重叠在视线上时取最近的一个', () => {
    const near = box({ id: 'near', z: -6 })
    const far = box({ id: 'far', z: -12 })
    expect(pickShape(forward(), [far, near])).toEqual({ id: 'near', t: expect.any(Number) })
  })

  it('超出交互距离的形状视为未命中（离开范围自动隐藏）', () => {
    const far = box({ id: 'far', z: -200 })
    expect(pickShape(forward(), [far])).toBeNull()
  })
})

describe('准星目标比较', () => {
  it('同目标不重复写 store；不同建筑互不混淆', () => {
    expect(sameAimTarget(null, null)).toBe(true)
    expect(sameAimTarget({ kind: 'facility', uid: 'f1' }, { kind: 'facility', uid: 'f1' })).toBe(true)
    expect(sameAimTarget({ kind: 'facility', uid: 'f1' }, { kind: 'facility', uid: 'f2' })).toBe(false)
    expect(sameAimTarget({ kind: 'static', id: 'port:tower' }, { kind: 'static', id: 'port:tower' })).toBe(true)
    expect(sameAimTarget({ kind: 'static', id: 'port:tower' }, { kind: 'static', id: 'port:shed' })).toBe(false)
    // interactLabel 目标（登月火箭 / G9 …）
    expect(sameAimTarget({ kind: 'interact', label: '登月火箭' }, { kind: 'interact', label: '登月火箭' })).toBe(true)
    expect(sameAimTarget({ kind: 'interact', label: '登月火箭' }, { kind: 'interact', label: '六足货运底盘' })).toBe(false)
    // 同 id 不同类型（理论上不会发生）也视为不同目标
    expect(sameAimTarget({ kind: 'facility', uid: 'x' }, { kind: 'static', id: 'x' })).toBe(false)
    expect(sameAimTarget({ kind: 'interact', label: 'x' }, { kind: 'static', id: 'x' })).toBe(false)
    expect(sameAimTarget({ kind: 'facility', uid: 'f1' }, null)).toBe(false)
  })
})
