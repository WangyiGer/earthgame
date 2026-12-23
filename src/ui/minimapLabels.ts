/**
 * 月面小地图文字标签防碰撞布局（阶段 CS · 纯函数，无 DOM/React，便于单测）
 * ---------------------------------------------------------------------------
 * 统一把「分区名 + 所有地标图标包围盒 + 档案馆图标包围盒」纳入占位约束：
 * - 分区标签优先沿分区左上顶边候选右移；
 * - 地标 / 档案馆标签按「下 → 上 → 右 → 左」四候选位贪心选第一个不撞任何图标、
 *   不撞任何已放置标签、且不超出图面边界的候选；
 * - 返回每个可见标签相对 260×260 图面的精确像素左上角 (x, y)，组件在独立顶层 overlay 渲染。
 *   保证：文字 × 文字零重叠，且文字 × 图标也零重叠（图标本身永不隐藏）。
 */

export interface LabelBox {
  x: number
  y: number
  w: number
  h: number
}

export interface PlacedLabel {
  id: string
  text: string
  /** 相对图面左上角的 px 坐标（对应文字块 left / top） */
  x: number
  y: number
}

export interface LabelLayoutResult {
  zoneLabels: PlacedLabel[]
  /** id === marker.key */
  markerLabels: PlacedLabel[]
  archiveLabel: PlacedLabel | null
  /** 隐藏分区文字 id 列表（便于断言/诊断） */
  hiddenZoneIds: string[]
}

export function boxesOverlap(a: LabelBox, b: LabelBox, pad = 2): boolean {
  return a.x - pad < b.x + b.w && a.x + a.w + pad > b.x && a.y - pad < b.y + b.h && a.y + a.h + pad > b.y
}

export const LABEL_CHAR_PX = 9.5
export const LABEL_HEIGHT_PX = 11
export const LABEL_PAD_X = 2
export const MARKER_ICON_HALF = 5
export const ARCHIVE_ICON_HALF = 6

export interface LabelZoneInput {
  id: string
  x0: number
  z0: number
  x1: number
  z1: number
  label: string
}

export interface LabelMarkerInput {
  key: string
  x: number
  z: number
  label: string
}

function labelBoxAt(x: number, y: number, text: string): LabelBox {
  return { x, y, w: text.length * LABEL_CHAR_PX + LABEL_PAD_X * 2, h: LABEL_HEIGHT_PX }
}

function iconBox(px: number, py: number, half: number): LabelBox {
  // 图标可视半径 + 1px 呼吸空隙，任何文字都不压图标边缘
  return { x: px - half - 1, y: py - half - 1, w: (half + 1) * 2, h: (half + 1) * 2 }
}

function insideMap(b: LabelBox, mapPx: number): boolean {
  return b.x >= 2 && b.y >= 2 && b.x + b.w <= mapPx - 2 && b.y + b.h <= mapPx - 2
}

export function computeMinimapLabelLayout(opts: {
  mapPx: number
  halfRange: number
  zones: LabelZoneInput[]
  markers: LabelMarkerInput[]
  archiveAt?: [number, number]
  archiveLabel?: string
}): LabelLayoutResult {
  const { mapPx, halfRange, zones, markers, archiveAt, archiveLabel } = opts
  const toPx = (wx: number, wz: number): [number, number] => [
    ((wx + halfRange) / (halfRange * 2)) * mapPx,
    ((halfRange - wz) / (halfRange * 2)) * mapPx,
  ]

  // 预先登记所有图标包围盒（图标永不隐藏，文字避让图标）
  const allIconBoxes: LabelBox[] = markers.map((m) => {
    const [mx, my] = toPx(m.x, m.z)
    return iconBox(mx, my, MARKER_ICON_HALF)
  })
  if (archiveAt) {
    const [ax, ay] = toPx(archiveAt[0], archiveAt[1])
    allIconBoxes.push(iconBox(ax, ay, ARCHIVE_ICON_HALF))
  }

  const occupied: LabelBox[] = []
  const collidesAny = (box: LabelBox, iconPad = 0) =>
    occupied.some((q) => boxesOverlap(box, q, 2)) || allIconBoxes.some((ib) => boxesOverlap(box, ib, iconPad))

  const zoneLabels: PlacedLabel[] = []
  const hiddenZoneIds: string[] = []
  // 1) 分区标签：沿分区左上顶边依次尝试右移 0 / 12 / 24 / 36px
  for (const z of zones) {
    if (!z.label) continue
    const [lx] = toPx(z.x0, 0)
    const [, ty] = toPx(0, z.z1)
    let placed: PlacedLabel | null = null
    for (const shift of [2, 14, 26, 38]) {
      const box = labelBoxAt(lx + shift, ty + 2, z.label)
      if (insideMap(box, mapPx) && !collidesAny(box, 1)) {
        placed = { id: z.id, text: z.label, x: box.x, y: box.y }
        break
      }
    }
    if (placed) {
      zoneLabels.push(placed)
      occupied.push(labelBoxAt(placed.x, placed.y, placed.text))
    } else {
      hiddenZoneIds.push(z.id)
    }
  }

  // 候选相对图标中心的 (dx, dy)：下 → 上 → 右 → 左
  const placeAroundIcon = (
    id: string,
    text: string,
    cx: number,
    cy: number,
    half: number,
    w: number,
    h: number,
  ): PlacedLabel | null => {
    const candidates: [number, number][] = [
      [-w / 2, half + 3],
      [-w / 2, -half - 3 - h],
      [half + 4, -h / 2],
      [-half - 4 - w, -h / 2],
    ]
    for (const [dx, dy] of candidates) {
      const x = Math.round(cx + dx)
      const y = Math.round(cy + dy)
      const box: LabelBox = { x, y, w, h }
      if (insideMap(box, mapPx) && !collidesAny(box, 0)) {
        const placed = { id, text, x, y }
        occupied.push(labelBoxAt(x, y, text))
        return placed
      }
    }
    return null
  }

  // 2) 档案馆标签
  let archivePlaced: PlacedLabel | null = null
  if (archiveAt && archiveLabel) {
    const [ax, ay] = toPx(archiveAt[0], archiveAt[1])
    archivePlaced = placeAroundIcon(
      '__archive',
      archiveLabel,
      ax,
      ay,
      ARCHIVE_ICON_HALF,
      archiveLabel.length * LABEL_CHAR_PX + LABEL_PAD_X * 2,
      LABEL_HEIGHT_PX,
    )
  }

  // 3) 地标标签
  const markerLabels: PlacedLabel[] = []
  for (const m of markers) {
    const [mx, my] = toPx(m.x, m.z)
    const placed = placeAroundIcon(
      m.key,
      m.label,
      mx,
      my,
      MARKER_ICON_HALF,
      m.label.length * LABEL_CHAR_PX + LABEL_PAD_X * 2,
      LABEL_HEIGHT_PX,
    )
    if (placed) markerLabels.push(placed)
  }

  return { zoneLabels, markerLabels, archiveLabel: archivePlaced, hiddenZoneIds }
}
