import { describe, it, expect } from 'vitest'
import { makeOBB, rectOBB, obbOverlap, circleHitsOBB, obbContainsPoint, slideAgainstSolids, rectWalls } from '../physics'

describe('physics OBB', () => {
  it('makeOBB/rectOBB 构造', () => {
    expect(makeOBB(1, 2, 3, 4)).toEqual({ cx: 1, cz: 2, hw: 3, hd: 4, rot: 0 })
    expect(rectOBB(0, 0, 4, 6).hw).toBe(2)
    expect(rectOBB(0, 0, 4, 6).hd).toBe(3)
  })
  it('轴对齐重叠/分离', () => {
    const a = rectOBB(0, 0, 4, 4)
    expect(obbOverlap(a, rectOBB(1, 1, 4, 4))).toBe(true)
    expect(obbOverlap(a, rectOBB(10, 0, 4, 4))).toBe(false)
  })
  it('旋转 OBB 重叠', () => {
    const a = rectOBB(0, 0, 6, 2, Math.PI / 4)
    expect(obbOverlap(a, rectOBB(0, 0, 2, 6, Math.PI / 4))).toBe(true)
    expect(obbOverlap(a, rectOBB(20, 20, 2, 2))).toBe(false)
  })
  it('圆 vs OBB', () => {
    const b = rectOBB(0, 0, 4, 4)
    expect(circleHitsOBB(0, 0, 0.5, b)).toBe(true)
    expect(circleHitsOBB(5, 0, 0.5, b)).toBe(false)
    expect(circleHitsOBB(2.4, 0, 0.5, b)).toBe(true) // 边缘距0.4 < 半径0.5 → 侵入
    expect(obbContainsPoint(b, 1, 1, 0.5)).toBe(true) // 内部点+半径
    expect(obbContainsPoint(b, 9, 9, 0.5)).toBe(false)
    expect(obbContainsPoint(b, 2.4, 0, 0.5)).toBe(true) // 边界外0.4 < 0.5
  })
  it('滑墙：X 被挡 Z 继续', () => {
    const wall = rectOBB(2, 0, 0.2, 20) // 薄墙 x∈[1.9,2.1]：X+2 侵入被挡，Z+1 不侵入
    const r = slideAgainstSolids(0, 0, 2, 1, [wall], 0.5)
    expect(r.hitX).toBe(true)
    expect(r.hitZ).toBe(false)
    expect(r.x).toBe(0)
    expect(r.z).toBe(1)
  })
  it('keepInside 圆约束', () => {
    const r = slideAgainstSolids(0, 0, 5, 0, [], 0.5, [{ cx: 0, cz: 0, r: 2 }])
    expect(r.hitX).toBe(true)
    expect(r.x).toBe(0)
  })
  it('自由移动无阻挡', () => {
    const r = slideAgainstSolids(0, 0, 1, 1, [], 0.5)
    expect(r.x).toBe(1)
    expect(r.z).toBe(1)
    expect(r.hitX).toBe(false)
  })
  it('rectWalls 生成四壁', () => {
    const w = rectWalls(0, 4, 0, 4)
    expect(w.length).toBe(4)
  })
})