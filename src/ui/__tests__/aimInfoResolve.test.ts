import { describe, it, expect } from 'vitest'
import { BUILDING_MAP } from '../../game/constants'
import { STATION_AIRLOCK_KEY, staticInfoOf } from '../../three/aimStaticTargets'
import { resolveAimInfo, type AimInfoFacility } from '../aimInfoResolve'

const facilityOf = (defId: string, patch: Partial<AimInfoFacility> = {}): AimInfoFacility => ({
  uid: 'f-1',
  defId,
  phase: 1,
  level: 1,
  ...patch,
})

describe('resolveAimInfo（准星面板解析器，面板与提示条避让共用）', () => {
  it('没有目标 → null（提示条保持默认位置与文案）', () => {
    expect(resolveAimInfo(null, [])).toBeNull()
    expect(resolveAimInfo(undefined, [])).toBeNull()
  })

  it('静态目录：站内设施命中 → 文案完整、无状态行 / 操作提示；未知 id → null', () => {
    const view = resolveAimInfo({ kind: 'static', id: STATION_AIRLOCK_KEY }, [])
    expect(view).not.toBeNull()
    expect(view!.info.key).toBe(STATION_AIRLOCK_KEY)
    expect(view!.info).toBe(staticInfoOf(STATION_AIRLOCK_KEY))
    expect(view!.status).toBeNull()
    expect(view!.hint).toBeNull()

    expect(resolveAimInfo({ kind: 'static', id: 'station:nope' }, [])).toBeNull()
  })

  it('场景模型（interact）：命中目录 → 「场景模型」+ 按 E 查看完整档案；未登记标签 → null', () => {
    const view = resolveAimInfo({ kind: 'interact', label: '登月火箭' }, [])
    expect(view).not.toBeNull()
    expect(view!.info.key).toBe('登月火箭')
    expect(view!.info.categoryLabel).toBe('场景模型')
    expect(view!.info.enName).toBe('')
    expect(view!.info.attributes.length).toBeGreaterThan(0)
    expect(view!.hint).toBe('按 E 查看完整档案')
    expect(view!.status).toBeNull()

    expect(resolveAimInfo({ kind: 'interact', label: '不存在的标签' }, [])).toBeNull()
  })

  it('设施：已完工 / 受损 → 状态行；设施或定义不存在 → null', () => {
    const done = resolveAimInfo({ kind: 'facility', uid: 'f-1' }, [facilityOf('luna_solar', { level: 2 })])
    expect(done!.info.key).toBe('luna_solar')
    expect(done!.status).toBe('已完工 · 等级 L2')
    expect(done!.hint).toBeNull()

    const damaged = resolveAimInfo({ kind: 'facility', uid: 'f-1' }, [facilityOf('luna_solar', { damaged: true })])
    expect(damaged!.status).toBe('已完工 · 等级 L1 · 受损待维修')

    expect(resolveAimInfo({ kind: 'facility', uid: 'nope' }, [facilityOf('luna_solar')])).toBeNull()
    expect(resolveAimInfo({ kind: 'facility', uid: 'f-1' }, [facilityOf('no_such_def')])).toBeNull()
  })

  it('设施：多阶段建造中 → 施工进度按 phases 口径显示', () => {
    const multi = Object.values(BUILDING_MAP).find((d) => (d.phases ?? 1) > 1)!
    const view = resolveAimInfo({ kind: 'facility', uid: 'f-1' }, [facilityOf(multi.id, { phase: 1 })])
    expect(view!.status).toBe(`施工中 1/${multi.phases} · 等级 L1`)
  })
})