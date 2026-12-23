import { describe, expect, it } from 'vitest'
import {
  ARCHIVE_ICON_HALF,
  LABEL_CHAR_PX,
  LABEL_HEIGHT_PX,
  LABEL_PAD_X,
  MARKER_ICON_HALF,
  boxesOverlap,
  computeMinimapLabelLayout,
  type LabelBox,
} from '../minimapLabels'

describe('minimapLabels · 小地图标签防碰撞纯函数（文字×文字 + 文字×图标）', () => {
  it('AABB 重叠判定含安全边距', () => {
    const a: LabelBox = { x: 0, y: 0, w: 20, h: 10 }
    expect(boxesOverlap(a, { x: 5, y: 5, w: 20, h: 10 })).toBe(true)
    expect(boxesOverlap(a, { x: 30, y: 0, w: 20, h: 10 })).toBe(false)
    expect(boxesOverlap(a, { x: 21, y: 0, w: 20, h: 10 }, 2)).toBe(true)
    expect(boxesOverlap(a, { x: 24, y: 0, w: 20, h: 10 }, 2)).toBe(false)
  })

  it('全部图标集中同一点时，图标不被任何文字压住，冲突文字自动不显示', () => {
    const r = computeMinimapLabelLayout({
      mapPx: 260,
      halfRange: 200,
      zones: [],
      markers: [
        { key: 'm1', x: 0, z: 0, label: '六足货运' },
        { key: 'm2', x: 0, z: 0, label: '登月火箭' },
        { key: 'm3', x: 0, z: 0, label: '运输车' },
        { key: 'm4', x: 0, z: 0, label: '电梯轿厢' },
        { key: 'm5', x: 0, z: 0, label: '管道组件' },
      ],
      archiveAt: [0, 0],
      archiveLabel: '高模档案馆',
    })
    // 同一锚点四方位最多容纳约 4 段文字，不可能全部 6 段都不重叠
    const totalLabels = r.markerLabels.length + (r.archiveLabel ? 1 : 0)
    expect(totalLabels).toBeLessThan(6)
    const centerIconBox: LabelBox = {
      x: 130 - MARKER_ICON_HALF,
      y: 130 - MARKER_ICON_HALF,
      w: MARKER_ICON_HALF * 2,
      h: MARKER_ICON_HALF * 2,
    }
    for (const l of [...r.markerLabels, ...(r.archiveLabel ? [r.archiveLabel] : [])]) {
      const box: LabelBox = {
        x: l.x,
        y: l.y,
        w: l.text.length * LABEL_CHAR_PX + LABEL_PAD_X * 2,
        h: LABEL_HEIGHT_PX,
      }
      expect(boxesOverlap(box, centerIconBox, 0)).toBe(false)
    }
  })

  it('稀疏分布时所有标签全部保留且全部在图内', () => {
    const r = computeMinimapLabelLayout({
      mapPx: 260,
      halfRange: 200,
      zones: [
        { id: 'z1', x0: -190, z0: 120, x1: -100, z1: 180, label: '测控区' },
        { id: 'z2', x0: 100, z0: -180, x1: 180, z1: -100, label: '采矿区' },
      ],
      markers: [
        { key: 'rocket', x: -50, z: -40, label: '登月火箭' },
        { key: 'pipes', x: 60, z: 50, label: '管道组件' },
      ],
      archiveAt: [120, 120],
      archiveLabel: '高模档案馆',
    })
    expect(r.zoneLabels).toHaveLength(2)
    expect(r.markerLabels).toHaveLength(2)
    expect(r.archiveLabel).not.toBeNull()
  })

  it('任意随机密集输入下：所有可见标签两两不重叠、不压任何图标、不出图界', () => {
    let seed = 20261224
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed / 2147483648
    }
    for (let iter = 0; iter < 100; iter++) {
      const zones = Array.from({ length: 6 }, (_, i) => {
        const x = (rand() - 0.5) * 260
        const z = (rand() - 0.5) * 260
        return { id: `z${i}`, x0: x - 20, z0: z - 20, x1: x + 20, z1: z + 20, label: `区域${i}` }
      })
      const markers = Array.from({ length: 6 }, (_, i) => ({
        key: `m${i}`,
        x: (rand() - 0.5) * 160,
        z: (rand() - 0.5) * 160,
        label: `地标名称${i}`,
      }))
      const archiveAt: [number, number] = [(rand() - 0.5) * 120, (rand() - 0.5) * 120]
      const archiveLabel = '高模档案馆'
      const res = computeMinimapLabelLayout({
        mapPx: 260,
        halfRange: 200,
        zones,
        markers,
        archiveAt,
        archiveLabel,
      })

      const visible: LabelBox[] = [
        ...res.zoneLabels,
        ...res.markerLabels,
        ...(res.archiveLabel ? [res.archiveLabel] : []),
      ].map((l) => ({
        x: l.x,
        y: l.y,
        w: l.text.length * LABEL_CHAR_PX + LABEL_PAD_X * 2,
        h: LABEL_HEIGHT_PX,
      }))

      for (const b of visible) {
        expect(b.x).toBeGreaterThanOrEqual(2)
        expect(b.y).toBeGreaterThanOrEqual(2)
        expect(b.x + b.w).toBeLessThanOrEqual(258)
        expect(b.y + b.h).toBeLessThanOrEqual(258)
      }
      for (let i = 0; i < visible.length; i++) {
        for (let j = i + 1; j < visible.length; j++) {
          expect(boxesOverlap(visible[i], visible[j])).toBe(false)
        }
      }
      // 与所有图标包围盒（含半尺寸无呼吸 margin 的严格盒）不重叠
      const strictIcons: LabelBox[] = [
        ...markers.map((m) => {
          const px = ((m.x + 200) / 400) * 260
          const py = ((200 - m.z) / 400) * 260
          return {
            x: px - MARKER_ICON_HALF,
            y: py - MARKER_ICON_HALF,
            w: MARKER_ICON_HALF * 2,
            h: MARKER_ICON_HALF * 2,
          }
        }),
        {
          x: ((archiveAt[0] + 200) / 400) * 260 - ARCHIVE_ICON_HALF,
          y: ((200 - archiveAt[1]) / 400) * 260 - ARCHIVE_ICON_HALF,
          w: ARCHIVE_ICON_HALF * 2,
          h: ARCHIVE_ICON_HALF * 2,
        },
      ]
      for (const b of visible) {
        for (const ib of strictIcons) {
          expect(boxesOverlap(b, ib, 0)).toBe(false)
        }
      }
    }
  })
})
