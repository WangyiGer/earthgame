import { describe, expect, it } from 'vitest'
import {
  LANDER_TOUCH_Y,
  RETURN_CRUISE_ALT_END,
  RETURN_CRUISE_ALT_START,
  RETURN_CRUISE_VEL_END,
  RETURN_CRUISE_VEL_START,
  RETURN_HANDOFF_OFFSET,
  RETURN_MOON_R,
  RETURN_SIGHT,
  RETURN_STAGE_POS,
  returnCruiseAt,
  returnDockingAt,
  returnFuelAt,
  returnStageEnabled,
  returnStageVisible,
  returnVisualDistance,
  returnZonePos,
} from '../rocket/returnDescent'

describe('returnCruiseAt（§CK 返航座舱滑行遥测）', () => {
  it('起止锚点：0 s = 32 km / 1780 m/s；12 s = 12 km / 2500 m/s（= 进近段起点，读数不跳变）', () => {
    const a = returnCruiseAt(0)
    expect(a.altitude).toBe(RETURN_CRUISE_ALT_START)
    expect(a.speed).toBe(RETURN_CRUISE_VEL_START)
    const b = returnCruiseAt(12)
    expect(b.altitude).toBeCloseTo(RETURN_CRUISE_ALT_END, 6)
    expect(b.speed).toBeCloseTo(RETURN_CRUISE_VEL_END, 6)
    expect(RETURN_CRUISE_ALT_END).toBe(12000)
    expect(RETURN_CRUISE_VEL_END).toBe(2500)
  })

  it('高度单调降、速度单调升；超出 12 s 夹在末值；负秒按 0 处理', () => {
    let prev = returnCruiseAt(0)
    for (let s = 0.5; s <= 12; s += 0.5) {
      const cur = returnCruiseAt(s)
      expect(cur.altitude).toBeLessThan(prev.altitude)
      expect(cur.speed).toBeGreaterThan(prev.speed)
      prev = cur
    }
    expect(returnCruiseAt(30)).toEqual(returnCruiseAt(12))
    expect(returnCruiseAt(-4)).toEqual(returnCruiseAt(0))
  })
})

describe('returnFuelAt（§CK 返航推进剂余量）', () => {
  it('满油出发、单调递减、34 s 见底并保 4% 底数', () => {
    expect(returnFuelAt(0, 0)).toBe(1)
    expect(returnFuelAt(12, 0)).toBeCloseTo(1 - 12 / 34, 6)
    expect(returnFuelAt(12, 15)).toBeCloseTo(1 - 27 / 34, 6)
    expect(returnFuelAt(12, 22)).toBe(0.04)
    expect(returnFuelAt(40, 40)).toBe(0.04)
  })

  it('负秒不额外耗油、不越过 1', () => {
    expect(returnFuelAt(-3, -5)).toBe(1)
    expect(returnFuelAt(0, 0.0001)).toBeLessThanOrEqual(1)
  })

  it('全程落在 [0.04, 1]（座舱 12 s + 进近 ~15 s + 对接 7 s 后 = 底数）', () => {
    for (let h = 0; h <= 12; h += 1) {
      for (let a = 0; a <= 22; a += 1) {
        const f = returnFuelAt(h, a)
        expect(f).toBeGreaterThanOrEqual(0.04)
        expect(f).toBeLessThanOrEqual(1)
      }
    }
  })
})

describe('returnVisualDistance / returnZonePos（§CK 距离压缩映射）', () => {
  it('锚点：12 km → 506；100 m → 6.2；20 m → 2.84', () => {
    expect(returnVisualDistance(12000)).toBeCloseTo(506, 6)
    expect(returnVisualDistance(100)).toBeCloseTo(6.2, 6)
    expect(returnVisualDistance(20)).toBeCloseTo(2.84, 6)
  })

  it('夹在 [20 m, 12 km] 区间、单调递增', () => {
    expect(returnVisualDistance(5)).toBe(returnVisualDistance(20))
    expect(returnVisualDistance(99999)).toBe(returnVisualDistance(12000))
    let prev = returnVisualDistance(20)
    for (let r = 100; r <= 12000; r += 100) {
      const cur = returnVisualDistance(r)
      expect(cur).toBeGreaterThan(prev)
      prev = cur
    }
  })

  it('着陆区始终落在视线基准射线上，距离 = returnVisualDistance', () => {
    const len = Math.hypot(RETURN_SIGHT[0], RETURN_SIGHT[1], RETURN_SIGHT[2])
    expect(len).toBeCloseTo(1, 6)
    for (const r of [20, 100, 1000, 12000]) {
      const p = returnZonePos(r)
      const d = Math.hypot(p[0], p[1], p[2])
      expect(d).toBeCloseTo(returnVisualDistance(r), 6)
      expect(p[0] / d).toBeCloseTo(RETURN_SIGHT[0], 6)
      expect(p[1] / d).toBeCloseTo(RETURN_SIGHT[1], 6)
      expect(p[2] / d).toBeCloseTo(RETURN_SIGHT[2], 6)
    }
  })

  it('舞台在站体之外（|Y| ≥ 400），月面球半径远大于 12 km 映射距离的一半', () => {
    expect(Math.abs(RETURN_STAGE_POS[1])).toBeGreaterThanOrEqual(400)
    expect(RETURN_MOON_R).toBeGreaterThan(returnVisualDistance(12000))
  })
})

describe('returnDockingAt（§CK 舱外着陆机位）', () => {
  it('起止姿态：p=0 悬停 5.4 / 满节流 / 无尘 / 42°；p=1 触地 0.62 / 收油 / 尘回落到 0.3 / 36°', () => {
    const a = returnDockingAt(0)
    expect(a.landerY).toBeCloseTo(5.4, 6)
    expect(a.throttle).toBe(1)
    expect(a.dust).toBe(0)
    expect(a.dustScale).toBeCloseTo(2.6, 6)
    expect(a.fov).toBe(42)
    expect(a.camPos).toEqual([9.6, 4.3, 12.6])
    expect(a.camLook).toEqual([0.3, 3.4, 0])

    const b = returnDockingAt(1)
    expect(b.landerY).toBeCloseTo(LANDER_TOUCH_Y, 6)
    expect(LANDER_TOUCH_Y).toBe(0.62)
    expect(b.throttle).toBe(0)
    expect(b.dust).toBeCloseTo(0.3, 6)
    expect(b.dustScale).toBeCloseTo(13.5, 6)
    expect(b.fov).toBe(36)
    expect(b.camPos).toEqual([7.8, 2.7, 10.2])
    expect(b.camLook).toEqual([0.0, 1.5, 0])
  })

  it('越界进度夹到 [0,1]（负 / >1 不产生越界数值）', () => {
    expect(returnDockingAt(-1)).toEqual(returnDockingAt(0))
    expect(returnDockingAt(2)).toEqual(returnDockingAt(1))
  })

  it('着陆器单调下降、焦段单调收紧、机位单调靠近；末 12% 收油', () => {
    let prev = returnDockingAt(0)
    for (let p = 0.02; p <= 1.0001; p += 0.02) {
      const cur = returnDockingAt(p)
      expect(cur.landerY).toBeLessThanOrEqual(prev.landerY)
      expect(cur.fov).toBeLessThanOrEqual(prev.fov)
      const dCur = Math.hypot(cur.camPos[0], cur.camPos[1], cur.camPos[2])
      const dPrev = Math.hypot(prev.camPos[0], prev.camPos[1], prev.camPos[2])
      expect(dCur).toBeLessThanOrEqual(dPrev + 1e-9)
      prev = cur
    }
    // 收油点之前满节流，之后单调收油
    expect(returnDockingAt(0.5).throttle).toBe(1)
    expect(returnDockingAt(0.87).throttle).toBe(1)
    expect(returnDockingAt(0.94).throttle).toBeLessThan(0.6)
    expect(returnDockingAt(0.94).throttle).toBeGreaterThan(0)
  })

  it('月尘包络：前 45% 不起尘，88% 附近见顶，触地时回落', () => {
    expect(returnDockingAt(0.3).dust).toBe(0)
    expect(returnDockingAt(0.44).dust).toBe(0)
    const peak = returnDockingAt(0.88).dust
    expect(peak).toBeCloseTo(1, 6)
    expect(returnDockingAt(0.66).dust).toBeGreaterThan(0)
    expect(returnDockingAt(0.66).dust).toBeLessThan(peak)
    expect(returnDockingAt(1).dust).toBeLessThan(peak)
  })
})

describe('returnStageEnabled / returnStageVisible（§CK 返航舞台开关）', () => {
  it('只有 station-luna 接入返航舞台', () => {
    expect(returnStageEnabled('station-luna')).toBe(true)
    for (const r of ['luna-station', 'earth-luna', 'station-earth', null, undefined, '']) {
      expect(returnStageEnabled(r)).toBe(false)
    }
  })

  it('舞台只在 COCKPIT / APPROACH / DOCKING 三个状态可见，且路线必须是 station-luna', () => {
    for (const gs of ['ROCKET_COCKPIT', 'ROCKET_APPROACH', 'ROCKET_DOCKING']) {
      expect(returnStageVisible(gs, 'station-luna')).toBe(true)
      expect(returnStageVisible(gs, 'luna-station')).toBe(false)
    }
    for (const gs of ['ROCKET_BOARDING', 'ROCKET_FLIGHT', 'SCENE_TRANSITION', 'FPS_ACTIVE', 'EVA_WALK', '']) {
      expect(returnStageVisible(gs, 'station-luna')).toBe(false)
    }
  })

  it('移交偏移：位于座椅前上方（-Z = 舷窗方向），距离 < 1 单位（落座过渡只飞最后半米）', () => {
    expect(RETURN_HANDOFF_OFFSET[2]).toBeLessThan(0)
    expect(RETURN_HANDOFF_OFFSET[1]).toBeGreaterThan(0)
    expect(Math.hypot(...RETURN_HANDOFF_OFFSET)).toBeLessThan(1)
  })
})