import { describe, it, expect } from 'vitest'
import {
  SWAY_IN,
  SWAY_OUT_START,
  dockingSway,
  makeDockingSway,
} from '../rocket/dockingSway'

/**
 * §BF（2026-12-20）对接段 RCS 微调姿扰动。
 * 锁住：两端严格归零（切入首帧不跳变 / 接触帧对齐）、包络单调、振幅上界（不穿帮）、
 * 非退化（中段确有相对运动）、输出容器可复用、非法输入安全。
 */
describe('dockingSway · 包络与边界', () => {
  it('p=0 / p=1 严格归零（切入首帧与接触帧都不带扰动）', () => {
    for (const t of [0, 0.7, 2.5, 5.1, 7]) {
      expect(dockingSway(0, t)).toEqual({ dx: 0, dy: 0, rx: 0, ry: 0, rz: 0 })
      expect(dockingSway(1, t)).toEqual({ dx: 0, dy: 0, rx: 0, ry: 0, rz: 0 })
    }
  })

  it('越界进度夹到 [0,1]：p<0 与 p>1 同两端；非数输入安全归零', () => {
    expect(dockingSway(-0.5, 3)).toEqual(dockingSway(0, 3))
    expect(dockingSway(1.8, 3)).toEqual(dockingSway(1, 3))
    const bad = dockingSway(Number.NaN, 3)
    expect(bad).toEqual({ dx: 0, dy: 0, rx: 0, ry: 0, rz: 0 })
    const badT = dockingSway(0.5, Number.NaN)
    expect(Number.isFinite(badT.dx) && Number.isFinite(badT.rz)).toBe(true)
  })

  it('渐入段单调放大：p∈[0,SWAY_IN] 的包络幅度随 p 递增（取同一 t 比幅）', () => {
    const t = 1.3
    let prev = 0
    for (let p = 0; p <= SWAY_IN + 1e-9; p += SWAY_IN / 20) {
      const v = Math.abs(dockingSway(p, t).dx) + Math.abs(dockingSway(p, t).dy)
      expect(v).toBeGreaterThanOrEqual(prev - 1e-12)
      prev = v
    }
    expect(prev).toBeGreaterThan(0.01)
  })

  it('收敛段：p≥0.995 时扰动已衰减到可忽略（< 1e-3 单位 / 1e-5 rad）', () => {
    for (let p = 0.995; p <= 1 + 1e-12; p += 0.001) {
      for (const t of [0.5, 2, 3.7, 5.5]) {
        const s = dockingSway(p, t)
        expect(Math.abs(s.dx)).toBeLessThan(1e-3)
        expect(Math.abs(s.dy)).toBeLessThan(1e-3)
        expect(Math.abs(s.rx)).toBeLessThan(1e-5)
        expect(Math.abs(s.ry)).toBeLessThan(1e-5)
        expect(Math.abs(s.rz)).toBeLessThan(1e-5)
      }
    }
  })
})

describe('dockingSway · 振幅上界与非退化', () => {
  it('全段细采样：不超出设计上界（横 0.15 / 垂 0.12 单位；倾角 0.0014 / 面内 0.0036 rad）', () => {
    for (let p = 0; p <= 1 + 1e-12; p += 0.01) {
      for (let t = 0; t <= 7; t += 0.05) {
        const s = dockingSway(p, t)
        expect(Math.abs(s.dx)).toBeLessThanOrEqual(0.15)
        expect(Math.abs(s.dy)).toBeLessThanOrEqual(0.12)
        expect(Math.abs(s.rx)).toBeLessThanOrEqual(0.0014)
        expect(Math.abs(s.ry)).toBeLessThanOrEqual(0.0016)
        expect(Math.abs(s.rz)).toBeLessThanOrEqual(0.0037)
      }
    }
  })

  it('中段确有相对运动（不是恒零）：p=0.5 的 7 秒窗口内 dx/dy/倾角都出现可观摆幅', () => {
    let dxMin = Infinity
    let dxMax = -Infinity
    let dyMin = Infinity
    let dyMax = -Infinity
    let tiltMax = 0
    let rzMax = 0
    for (let t = 0; t <= 7; t += 0.02) {
      const s = dockingSway(0.5, t)
      dxMin = Math.min(dxMin, s.dx)
      dxMax = Math.max(dxMax, s.dx)
      dyMin = Math.min(dyMin, s.dy)
      dyMax = Math.max(dyMax, s.dy)
      tiltMax = Math.max(tiltMax, Math.abs(s.rx), Math.abs(s.ry))
      rzMax = Math.max(rzMax, Math.abs(s.rz))
    }
    expect(dxMax - dxMin).toBeGreaterThan(0.12)
    expect(dyMax - dyMin).toBeGreaterThan(0.1)
    // 港面在站心前 DOCK_FACE_Z≈216 处：0.001 rad 量级的倾角 ≈ 0.2 单位港面摆动
    expect(tiltMax).toBeGreaterThan(0.0009)
    expect(rzMax).toBeGreaterThan(0.002)
  })

  it('输出容器可复用：传入 out 返回同一对象且值正确', () => {
    const out = makeDockingSway()
    const res = dockingSway(0.4, 2.2, out)
    expect(res).toBe(out)
    expect(res).toEqual(dockingSway(0.4, 2.2))
    // 不传 out 每次新建（不复用全局状态）
    expect(dockingSway(0.4, 2.2)).not.toBe(dockingSway(0.4, 2.2))
  })

  it('包络常量自洽：渐入终点 < 收敛段起点，且都在 (0,1) 内', () => {
    expect(SWAY_IN).toBeGreaterThan(0)
    expect(SWAY_IN).toBeLessThan(SWAY_OUT_START)
    expect(SWAY_OUT_START).toBeLessThan(1)
  })
})