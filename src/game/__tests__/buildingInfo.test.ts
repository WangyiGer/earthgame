import { describe, it, expect } from 'vitest'
import { BUILDING_MAP } from '../constants'
import { buildingInfoOf, CATEGORY_LABEL, TIER_LABEL } from '../buildingInfo'

describe('建筑信息视图模型', () => {
  it('设施：名称 / 用途 / 描述 / 预设属性齐备，且与定义同源', () => {
    const info = buildingInfoOf('luna_solar')
    expect(info).not.toBeNull()
    const def = BUILDING_MAP.luna_solar
    expect(info!.name).toBe(def.name)
    expect(info!.enName).toBe(def.enName)
    expect(info!.desc).toBe(def.desc)
    expect(info!.categoryLabel).toBe(CATEGORY_LABEL[def.category])
    expect(info!.tierLabel).toBe(TIER_LABEL[def.tier])
    expect(info!.purpose.length).toBeGreaterThan(0)
    const labels = info!.attributes.map((a) => a.label)
    expect(labels).toContain('造价')
    expect(labels).toContain('电力')
    expect(labels).toContain('占地')
    expect(labels).toContain('解锁')
  })

  it('用途体现主要效果：发电设施写发电量，居住设施写工位', () => {
    const solar = buildingInfoOf('luna_solar')!
    expect(solar.purpose).toContain('供能设施')
    expect(solar.purpose).toMatch(/发电|储能/)

    const habitat = buildingInfoOf('luna_habitat')!
    expect(habitat.purpose).toContain('提供 6 工位')
  })

  it('未知 defId（坏存档里的野建筑）返回 null，不显示面板', () => {
    expect(buildingInfoOf('not_a_building')).toBeNull()
  })

  it('全部设施定义都能生成信息（不会因为字段缺失误报）', () => {
    for (const id of Object.keys(BUILDING_MAP)) {
      const info = buildingInfoOf(id)
      expect(info, id).not.toBeNull()
      expect(info!.name.length, id).toBeGreaterThan(0)
      expect(info!.attributes.length, id).toBeGreaterThan(0)
    }
  })
})
