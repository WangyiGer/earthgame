import * as THREE from 'three'

/**
 * 领航员号空间站 · 专用表面贴膜
 * ----------------------------------------------------------------
 * 运行时 CanvasTexture，不依赖 CDN：
 *   - 暖骨白/浅蓝灰/石墨蓝低饱和装甲板，橙红警示块与铜色检修口
 *   - 金褐色航天器电池片，深蓝底板与银色栅线
 *   - 可贴附的舰体铭牌
 * 颜色图使用 sRGB；金属粗糙度仍由 hardSurfaceProps 的四通道贴图提供。
 * v5：贴图整体降到中灰调（参考图在太空直射光下不是纯白），并压低高光翻边与油污对比。
 * v6：舰体色板额外生成同板缝的 normal / roughness / AO，倒角高光、铆钉、
 *     检修痕和低对比 stencil 都从同一张面板布局派生，解决 512² 通用法线
 *     与 1024² 舰体色板板缝对不上的问题。仍为模块级缓存，不新增网络请求。
 */

const SIZE = 1024
/** 法线 1024、粗糙/AO 512；cleanMap 与颜色同 1024，显存增量约 9MB。 */
const NORMAL_SIZE = 1024
const DATA_SIZE = 512
/**
 * 合并盒体默认每个面 0..1；主环/装甲/表面板由 `applyHullPanelUV()` 把面 UV
 * 缩到 0.5 并按盒号错开 3×3 个裁剪窗口。这里 repeat 只做 0..1 归一化，
 * 不再用 0.9 这种非整数去切一块板。
 */
// 主环 UV 已由 applyHullPanelUV 逐盒缩放/错位；这里只负责 0..1 归一化。
const HULL_REPEAT_X = 1
const HULL_REPEAT_Y = 1

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function canvasOf(size = SIZE) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Station texture: 2D context unavailable')
  return { canvas, ctx }
}

function textureOf(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  colorSpace: THREE.ColorSpace = THREE.SRGBColorSpace,
) {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = colorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(repeatX, repeatY)
  texture.anisotropy = 8
  texture.channel = 0
  texture.needsUpdate = true
  return texture
}

const HULL_COLORS = ['#c0c0b4', '#b4bbb5', '#a5b3b6', '#87999f', '#657980', '#465861']
const SOLAR_COLORS = ['#8f6535', '#aa7e43', '#bd9758', '#6d4927', '#173448', '#20485b']
const STENCILS = ['UEG', 'ARK-03', 'MK-IV', 'A-17', 'NO STEP', 'H-02', 'SERVICE', 'L-04']

interface PanelRect {
  x: number
  y: number
  w: number
  h: number
  /** 检修口：颜色与高度场共用同一矩形，近景才有真正的凹陷与盖板。 */
  hatch?: { x: number; y: number; w: number; h: number }
  /** 通风格栅：颜色/法线/粗糙度共用。 */
  vent?: { x: number; y: number; w: number; h: number }
  /** 维修补板：后补的铝板 + 四角铆钉，颜色/法线/粗糙度共用。 */
  patch?: { x: number; y: number; w: number; h: number }
  /** 横向加强筋的 y 坐标。 */
  rib?: number
}

/**
 * 低频色块噪声：让相邻装甲板共享同一段喷涂，而不是每块独立随机。
 * 4×4 控制点 + smoothstep 插值，patches 约 1/4 贴图宽；再叠一点高频扰动，
 * 避免出现规则大色块。返回值 0..1，越大越深。
 */
function makeToneNoise(seed: number) {
  const rnd = mulberry32(seed)
  const cells = 4
  const lattice = Array.from({ length: cells * cells }, () => rnd())
  const at = (ix: number, iy: number) =>
    lattice[(((iy % cells) + cells) % cells) * cells + (((ix % cells) + cells) % cells)]
  const smooth = (t: number) => t * t * (3 - 2 * t)
  const sample = (x: number, y: number) => {
    const fx = x * cells
    const fy = y * cells
    const ix = Math.floor(fx)
    const iy = Math.floor(fy)
    const tx = smooth(fx - ix)
    const ty = smooth(fy - iy)
    const a = at(ix, iy)
    const b = at(ix + 1, iy)
    const c = at(ix, iy + 1)
    const d = at(ix + 1, iy + 1)
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty
  }
  return (x: number, y: number) => sample(x, y) * 0.78 + sample(x * 3.1 + 0.27, y * 3.1 + 0.11) * 0.22
}

/** 低频噪声 → 色板序号；阈值刻意偏亮，深色只作为局部设备区。 */
function toneToColorIndex(tone: number) {
  if (tone < 0.47) return 0
  if (tone < 0.71) return 1
  if (tone < 0.86) return 2
  if (tone < 0.945) return 3
  if (tone < 0.988) return 4
  return 5
}

export interface StationHullMaps {
  map: THREE.CanvasTexture
  /**
   * 低对比版本：同样的板缝/法线，但把深色设备口和橙红标识压淡。
   * 用在脊柱舱段、设备壳等小体量装甲上，避免 1024 色板在多个盒体上
   * 重复采样后读成迷彩；主环压力壳仍用全对比 map。
   */
  cleanMap: THREE.CanvasTexture
  normalMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  aoMap: THREE.CanvasTexture
}

// 场景反复切换时复用同一张 GPU 纹理，避免每次挂载重新画 1024² canvas 并泄漏旧纹理。
let hullMaps: StationHullMaps | null = null
let solarTexture: THREE.CanvasTexture | null = null
let windowTexture: THREE.CanvasTexture | null = null
let windowStripTexture: THREE.CanvasTexture | null = null
let decalTexture: THREE.CanvasTexture | null = null

/** 舰体色板：暖骨白为底，浅蓝灰、石墨与橙红标识构成参考图的冷暖分区。 */
function drawHullColor(
  ctx: CanvasRenderingContext2D,
  rnd: () => number,
  panels: PanelRect[],
  toneAt: (x: number, y: number) => number,
) {
  ctx.fillStyle = '#9ca6a1'
  ctx.fillRect(0, 0, SIZE, SIZE)

  // 不均匀的竖向分区，再在每列内切分横板，避免正规棋盘感。
  const xs = [0, 110, 245, 376, 520, 665, 792, 910, SIZE]
  for (let column = 0; column < xs.length - 1; column++) {
    const left = xs[column]
    const width = xs[column + 1] - left
    const step = 100 + Math.floor(rnd() * 70)
    for (let y = -40; y < SIZE; y += step) {
      const height = step - 3
      // 同一个低频色块内，相邻板共享色号；轻微抖动只负责打破完全一致。
      const centerX = (left + width * 0.5) / SIZE
      const centerY = (y + height * 0.5) / SIZE
      const tone = toneAt(centerX, centerY) + (rnd() - 0.5) * 0.12
      const color = HULL_COLORS[toneToColorIndex(tone)]
      ctx.fillStyle = color
      ctx.fillRect(left + 1, y + 1, width - 2, height)
      const panel: PanelRect = { x: left + 1, y: y + 1, w: width - 2, h: height }
      panels.push(panel)

      // 同一色号内仍有极轻的批次差，避免一整片色块读成一张纯色贴纸。
      const wash = 0.025 + rnd() * 0.045
      ctx.fillStyle = rnd() > 0.5 ? `rgba(238,244,238,${wash})` : `rgba(14,26,32,${wash * 0.7})`
      ctx.fillRect(left + 2, y + 2, width - 4, height - 4)

      // 上亮下暗的薄涂层：强度和分界每块略不同，避免所有板都像同一张渐变贴纸。
      const sheenStrength = 0.55 + rnd() * 0.85
      const topSheen = (0.09 + rnd() * 0.05) * sheenStrength
      const bottomSheen = (0.08 + rnd() * 0.065) * sheenStrength
      const sheen = ctx.createLinearGradient(0, y, 0, y + height)
      sheen.addColorStop(0, `rgba(240,246,240,${topSheen})`)
      sheen.addColorStop(0.32 + rnd() * 0.26, 'rgba(255,255,255,0)')
      sheen.addColorStop(1, `rgba(6,14,20,${bottomSheen})`)
      ctx.fillStyle = sheen
      ctx.fillRect(left + 2, y + 2, width - 4, height - 4)

      // 钣金倒角：上/左受光，下/右压暗，板缝因此不是一条平线。
      ctx.fillStyle = 'rgba(232,240,234,0.20)'
      ctx.fillRect(left + 2, y + 2, width - 4, 1)
      ctx.fillRect(left + 2, y + 2, 1, height - 4)
      ctx.fillStyle = 'rgba(8,16,22,0.22)'
      ctx.fillRect(left + 2, y + height - 3, width - 4, 1)
      ctx.fillRect(left + width - 3, y + 2, 1, height - 4)

      // 批次差：少数板是后换的，冷暖略偏，但仍是整块喷涂，不回到逐板迷彩。
      if (rnd() < 0.12) {
        ctx.fillStyle = rnd() > 0.5
          ? `rgba(186,172,148,${0.08 + rnd() * 0.08})`
          : `rgba(122,142,152,${0.06 + rnd() * 0.08})`
        ctx.fillRect(left + 2, y + 2, width - 4, height - 4)
      }

      // 检修口：近景主要的信息密度，盖板/锁扣/铭文一起进入颜色与高度场。
      if (width > 100 && height > 90 && rnd() < 0.26) {
        const hw = Math.round(width * (0.22 + rnd() * 0.1))
        const hh = Math.round(height * (0.22 + rnd() * 0.1))
        const hx = Math.min(
          Math.round(left + width * (0.56 + rnd() * 0.1)),
          left + width - hw - 12,
        )
        const hy = Math.min(
          Math.round(y + height * (0.52 + rnd() * 0.1)),
          y + height - hh - 12,
        )
        panel.hatch = { x: hx, y: hy, w: hw, h: hh }
        ctx.fillStyle = 'rgba(10,18,24,0.42)'
        ctx.fillRect(hx - 2, hy - 2, hw + 4, hh + 4)
        ctx.fillStyle = '#aab3ad'
        ctx.fillRect(hx, hy, hw, hh)
        const hatchShade = ctx.createLinearGradient(0, hy, 0, hy + hh)
        hatchShade.addColorStop(0, 'rgba(238,243,236,0.12)')
        hatchShade.addColorStop(1, 'rgba(18,28,34,0.18)')
        ctx.fillStyle = hatchShade
        ctx.fillRect(hx + 2, hy + 2, hw - 4, hh - 4)
        ctx.strokeStyle = 'rgba(232,239,232,0.24)'
        ctx.lineWidth = 1
        ctx.strokeRect(hx + 0.5, hy + 0.5, hw - 1, hh - 1)
        // 左侧两点锁扣。
        ctx.fillStyle = 'rgba(22,33,40,0.72)'
        ctx.fillRect(hx + 4, hy + Math.round(hh * 0.28), 3, Math.round(hh * 0.16))
        ctx.fillRect(hx + 4, hy + Math.round(hh * 0.56), 3, Math.round(hh * 0.16))
        ctx.save()
        ctx.globalAlpha = 0.34
        ctx.fillStyle = '#e7ece5'
        ctx.font = '600 6px "Segoe UI", "Microsoft YaHei", sans-serif'
        ctx.textBaseline = 'bottom'
        ctx.fillText('ACCESS', hx + 9, hy + hh - 3)
        ctx.restore()
      }

      // 通风格栅：深色槽 + 浅色隔片，远看是小暗块，近看有方向。
      if (rnd() < 0.18) {
        const vw = Math.round(width * (0.18 + rnd() * 0.08))
        const vh = 10 + Math.round(rnd() * 4)
        const vx = Math.round(left + width * 0.1)
        const vy = Math.round(y + height * 0.14)
        if (vx + vw < left + width - 6 && vy + vh < y + height - 6) {
          panel.vent = { x: vx, y: vy, w: vw, h: vh }
          ctx.fillStyle = 'rgba(12,20,26,0.55)'
          ctx.fillRect(vx - 2, vy - 2, vw + 4, vh + 4)
          ctx.fillStyle = '#121d24'
          ctx.fillRect(vx, vy, vw, vh)
          for (let i = 0; i < 4; i++) {
            ctx.fillStyle = 'rgba(160,180,184,0.26)'
            ctx.fillRect(vx + 3 + i * ((vw - 7) / 4), vy + 2, 1, vh - 4)
          }
        }
      }

      // 横向加强筋：大板中间加一道结构线。
      if (height > 115 && rnd() < 0.4) {
        panel.rib = Math.round(y + height * 0.55)
        ctx.fillStyle = 'rgba(12,22,28,0.30)'
        ctx.fillRect(left + 2, panel.rib, width - 4, 1)
        ctx.fillStyle = 'rgba(238,244,238,0.13)'
        ctx.fillRect(left + 2, panel.rib + 1, width - 4, 1)
      }

      // 深色设备口：外框阴影 + 内凹舱 + 散热隔片 + 状态灯，避免读成一块黑胶带。
      if (rnd() < 0.14) {
        const panelW = width * (0.25 + rnd() * 0.35)
        const panelH = Math.min(height * 0.35, 34)
        const px = left + width * rnd() * 0.55
        const py = y + height * rnd() * 0.55
        ctx.fillStyle = 'rgba(6,12,16,0.50)'
        ctx.fillRect(px - 2, py - 2, panelW + 4, panelH + 4)
        ctx.fillStyle = '#223039'
        ctx.fillRect(px, py, panelW, panelH)
        ctx.strokeStyle = 'rgba(188,202,202,0.26)'
        ctx.lineWidth = 1
        ctx.strokeRect(px + 0.5, py + 0.5, panelW - 1, panelH - 1)
        const slats = 3 + Math.floor(rnd() * 3)
        for (let i = 0; i < slats; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(8,16,20,0.55)' : 'rgba(120,142,146,0.18)'
          ctx.fillRect(px + 5 + i * ((panelW - 10) / slats), py + 6, 2, panelH - 12)
        }
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(116,220,180,0.8)' : 'rgba(255,166,76,0.8)'
        ctx.fillRect(px + panelW - 5, py + 4, 2, 2)
      }
      if (rnd() < 0.13) {
        ctx.fillStyle = '#b64a1e'
        ctx.fillRect(left + 10 + rnd() * Math.max(1, width - 50), y + 10 + rnd() * Math.max(1, height - 30), 28 + rnd() * 38, 4)
      }
      if (rnd() < 0.08) {
        ctx.fillStyle = '#896543'
        ctx.fillRect(left + width - 25, y + height - 22, 16, 14)
      }

      // 维修补板：后补的铝板，四角铆钉 + 偶尔一条封边胶带。给近景一个“被修过”的故事。
      if (rnd() < 0.14) {
        const pw = Math.round(width * (0.2 + rnd() * 0.12))
        const ph = Math.round(height * (0.12 + rnd() * 0.08))
        const px = Math.round(left + width * (0.56 + rnd() * 0.12))
        const py = Math.round(y + height * (0.2 + rnd() * 0.3))
        if (px + pw < left + width - 8 && py + ph < y + height - 8) {
          panel.patch = { x: px, y: py, w: pw, h: ph }
          ctx.fillStyle = 'rgba(12,20,24,0.42)'
          ctx.fillRect(px - 2, py - 2, pw + 4, ph + 4)
          ctx.fillStyle = 'rgba(142,152,150,0.55)'
          ctx.fillRect(px, py, pw, ph)
          ctx.strokeStyle = 'rgba(22,32,38,0.45)'
          ctx.lineWidth = 1
          ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1)
          for (const [bx, by] of [
            [px + 5, py + 5],
            [px + pw - 5, py + 5],
            [px + 5, py + ph - 5],
            [px + pw - 5, py + ph - 5],
          ] as const) {
            ctx.fillStyle = 'rgba(18,28,34,0.55)'
            ctx.beginPath()
            ctx.arc(bx, by, 1.6, 0, Math.PI * 2)
            ctx.fill()
            ctx.fillStyle = 'rgba(236,242,234,0.28)'
            ctx.beginPath()
            ctx.arc(bx - 0.5, by - 0.5, 0.8, 0, Math.PI * 2)
            ctx.fill()
          }
          if (rnd() < 0.55) {
            ctx.strokeStyle = 'rgba(214,209,188,0.30)'
            ctx.lineWidth = 2
            ctx.beginPath()
            ctx.moveTo(px + 3, py + ph * 0.5)
            ctx.lineTo(px + pw - 3, py + ph * 0.5 + (rnd() - 0.5) * 4)
            ctx.stroke()
          }
          ctx.save()
          ctx.globalAlpha = 0.30
          ctx.fillStyle = '#1e2c32'
          ctx.font = '600 6px "Segoe UI", "Microsoft YaHei", sans-serif'
          ctx.textBaseline = 'bottom'
          ctx.fillText('PATCH 07', px + 5, py + ph - 4)
          ctx.restore()
        }
      }

      // 边缘铆钉排：不再只钉四角，整圈紧固件让近景有连续节奏。
      if (rnd() < 0.8) {
        const dot = (bx: number, by: number) => {
          ctx.fillStyle = 'rgba(12,20,26,0.38)'
          ctx.beginPath()
          ctx.arc(bx, by, 1.5, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = 'rgba(226,234,228,0.20)'
          ctx.beginPath()
          ctx.arc(bx - 0.7, by - 0.7, 0.65, 0, Math.PI * 2)
          ctx.fill()
        }
        for (let rx = left + 16; rx <= left + width - 10; rx += 18) {
          dot(rx, y + 7)
          dot(rx, y + height - 7)
        }
        for (let ry = y + 22; ry <= y + height - 14; ry += 22) {
          dot(left + 7, ry)
          dot(left + width - 7, ry)
        }
      }

      // 低对比 stencil：只作为近景信息密度，不抢舷窗和警示条。
      if (rnd() < 0.24) {
        ctx.save()
        ctx.globalAlpha = 0.26 + rnd() * 0.12
        ctx.fillStyle = '#eef3ec'
        ctx.font = '600 8px "Segoe UI", "Microsoft YaHei", sans-serif'
        ctx.textBaseline = 'top'
        ctx.fillText(STENCILS[Math.floor(rnd() * STENCILS.length)], left + 12, y + 14)
        if (rnd() > 0.5) ctx.fillText(STENCILS[Math.floor(rnd() * STENCILS.length)], left + 14, y + 25)
        ctx.restore()
      }

      // 少量大号舰籍标识：远看成一块浅色标牌，近看能读出站名，补足尺度参照。
      if (rnd() < 0.06 && width > 120 && height > 120) {
        ctx.save()
        ctx.globalAlpha = 0.24 + rnd() * 0.1
        ctx.fillStyle = '#edf2ea'
        ctx.textBaseline = 'top'
        ctx.font = '700 22px "Segoe UI", "Microsoft YaHei", sans-serif'
        ctx.fillText('ARK-03', left + 18, y + height * 0.34)
        ctx.font = '600 9px "Segoe UI", "Microsoft YaHei", sans-serif'
        ctx.fillText('NAVIGATOR  /  UEG', left + 20, y + height * 0.34 + 27)
        ctx.restore()
      }

      // 边缘掉漆：露出深色金属，打破整块纯色的塑料感。
      if (rnd() < 0.14) {
        ctx.fillStyle = 'rgba(35,46,54,0.55)'
        const chips = 2 + Math.floor(rnd() * 3)
        for (let i = 0; i < chips; i++) {
          const cw = 2 + rnd() * 7
          const ch = 1 + rnd() * 3
          ctx.fillRect(left + 3 + rnd() * (width - cw - 6), y + 3 + rnd() * (height - ch - 6), cw, ch)
        }
      }

      // 板缝边缘的连续磨白/掉漆：沿上、左受光边和四角随机咬边。
      if (rnd() < 0.3) {
        for (let i = 0; i < 7; i++) {
          const alongTop = rnd() < 0.5
          const bx = alongTop ? left + 4 + rnd() * (width - 10) : (rnd() < 0.5 ? left + 2 : left + width - 5)
          const by = alongTop ? (rnd() < 0.5 ? y + 2 : y + height - 4) : y + 4 + rnd() * (height - 10)
          ctx.fillStyle = rnd() > 0.45 ? 'rgba(238,243,236,0.26)' : 'rgba(46,38,30,0.30)'
          ctx.fillRect(bx, by, 2 + rnd() * 5, 1 + rnd() * 2)
        }
      }

      // 检修口/格栅下沿的流挂：深色油污顺着板面往下拖，别让硬件像贴纸。
      const dripFrom = panel.hatch ?? panel.vent
      if (dripFrom && rnd() < 0.55) {
        const dx = dripFrom.x + dripFrom.w * (0.2 + rnd() * 0.55)
        const dy = dripFrom.y + dripFrom.h
        const len = 18 + rnd() * 58
        const drip = ctx.createLinearGradient(dx, dy, dx, dy + len)
        drip.addColorStop(0, 'rgba(48,36,24,0.16)')
        drip.addColorStop(0.25, 'rgba(48,36,24,0.10)')
        drip.addColorStop(1, 'rgba(48,36,24,0)')
        ctx.fillStyle = drip
        ctx.fillRect(dx, dy, 2 + rnd() * 4, len)
      }
    }
  }

  // 板缝、翻边高光与铆钉。
  for (const x of xs) {
    ctx.fillStyle = 'rgba(12,22,28,0.40)'
    ctx.fillRect(x - 1, 0, 2, SIZE)
    ctx.fillStyle = 'rgba(226,232,226,0.12)'
    ctx.fillRect(x + 1, 0, 1, SIZE)
  }
  for (let i = 0; i < 220; i++) {
    const x = rnd() * SIZE
    const y = rnd() * SIZE
    ctx.fillStyle = 'rgba(10,18,24,0.34)'
    ctx.beginPath()
    ctx.arc(x, y, 1.4 + rnd() * 1.8, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(220,229,224,0.14)'
    ctx.beginPath()
    ctx.arc(x - 0.8, y - 0.8, 0.7, 0, Math.PI * 2)
    ctx.fill()
  }

  // 竖向油污/摩擦痕，朝一个方向轻微流挂，增加真实度。
  for (let i = 0; i < 26; i++) {
    const x = rnd() * SIZE
    const y = rnd() * SIZE
    const h = 35 + rnd() * 125
    const grad = ctx.createLinearGradient(x, y, x + 1, y + h)
    grad.addColorStop(0, 'rgba(45,37,26,0)')
    grad.addColorStop(0.25, 'rgba(45,37,26,0.14)')
    grad.addColorStop(1, 'rgba(45,37,26,0)')
    ctx.fillStyle = grad
    ctx.fillRect(x, y, 3 + rnd() * 9, h)
  }

  // 极细颗粒：提升近景的材料密度。
  for (let i = 0; i < 3200; i++) {
    ctx.globalAlpha = 0.012 + rnd() * 0.022
    ctx.fillStyle = rnd() > 0.42 ? '#dfe5dd' : '#101920'
    ctx.fillRect(rnd() * SIZE, rnd() * SIZE, 1 + rnd() * 1.5, 1 + rnd() * 1.5)
  }
  ctx.globalAlpha = 1
}

/** 与色板同一套面板矩形的高度场：板面略凸、板缝深凹、上/左翻边受光。 */
function drawHullHeight(ctx: CanvasRenderingContext2D, panels: PanelRect[], rnd: () => number) {
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, SIZE, SIZE)
  for (const p of panels) {
    const tone = 142 + Math.floor(rnd() * 20)
    ctx.fillStyle = `rgb(${tone},${tone},${tone})`
    ctx.fillRect(p.x + 2, p.y + 2, p.w - 4, p.h - 4)

    // 板缝：深凹 2px。
    ctx.fillStyle = '#3c3c3c'
    ctx.fillRect(p.x, p.y, p.w, 2)
    ctx.fillRect(p.x, p.y + p.h - 2, p.w, 2)
    ctx.fillRect(p.x, p.y, 2, p.h)
    ctx.fillRect(p.x + p.w - 2, p.y, 2, p.h)

    // 倒角：上/左凸，下/右凹。
    ctx.fillStyle = '#d0d0d0'
    ctx.fillRect(p.x + 2, p.y + 2, p.w - 4, 2)
    ctx.fillRect(p.x + 2, p.y + 2, 2, p.h - 4)
    ctx.fillStyle = '#5c5c5c'
    ctx.fillRect(p.x + 2, p.y + p.h - 4, p.w - 4, 2)
    ctx.fillRect(p.x + p.w - 4, p.y + 2, 2, p.h - 4)

    // 检修口：盖板整体略低于板面，四周一圈深凹，锁扣再凸一点。
    if (p.hatch) {
      const h = p.hatch
      ctx.fillStyle = '#4a4a4a'
      ctx.fillRect(h.x - 2, h.y - 2, h.w + 4, h.h + 4)
      ctx.fillStyle = '#8e8e8e'
      ctx.fillRect(h.x, h.y, h.w, h.h)
      ctx.fillStyle = '#6a6a6a'
      ctx.fillRect(h.x + 2, h.y + 2, h.w - 4, 2)
      ctx.fillStyle = '#d0d0d0'
      ctx.fillRect(h.x + 2, h.y + h.h - 4, h.w - 4, 2)
      ctx.fillStyle = '#dcdcdc'
      ctx.fillRect(h.x + 4, h.y + Math.round(h.h * 0.28), 3, Math.round(h.h * 0.16))
      ctx.fillRect(h.x + 4, h.y + Math.round(h.h * 0.56), 3, Math.round(h.h * 0.16))
    }

    // 通风格栅：槽底深凹，隔片保持板面高度。
    if (p.vent) {
      const v = p.vent
      ctx.fillStyle = '#4e4e4e'
      ctx.fillRect(v.x - 2, v.y - 2, v.w + 4, v.h + 4)
      ctx.fillStyle = '#383838'
      ctx.fillRect(v.x, v.y, v.w, v.h)
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = '#a8a8a8'
        ctx.fillRect(v.x + 3 + i * ((v.w - 7) / 4), v.y + 1, 1, v.h - 2)
      }
    }

    // 横向加强筋：一条压痕 + 一条下翻边高光。
    if (p.rib) {
      ctx.fillStyle = '#5a5a5a'
      ctx.fillRect(p.x + 2, p.rib, p.w - 4, 2)
      ctx.fillStyle = '#c8c8c8'
      ctx.fillRect(p.x + 2, p.rib + 2, p.w - 4, 1)
    }

    // 维修补板：比板面略高 1px，四周有压边，四角铆钉。
    if (p.patch) {
      const a = p.patch
      ctx.fillStyle = '#8e8e8e'
      ctx.fillRect(a.x - 1, a.y - 1, a.w + 2, a.h + 2)
      ctx.fillStyle = '#b6b6b6'
      ctx.fillRect(a.x, a.y, a.w, a.h)
      ctx.fillStyle = '#6c6c6c'
      ctx.fillRect(a.x, a.y, a.w, 1)
      ctx.fillRect(a.x, a.y, 1, a.h)
      ctx.fillStyle = '#d8d8d8'
      ctx.fillRect(a.x, a.y + a.h - 1, a.w, 1)
      ctx.fillRect(a.x + a.w - 1, a.y, 1, a.h)
      for (const [bx, by] of [
        [a.x + 5, a.y + 5],
        [a.x + a.w - 5, a.y + 5],
        [a.x + 5, a.y + a.h - 5],
        [a.x + a.w - 5, a.y + a.h - 5],
      ] as const) {
        ctx.fillStyle = '#e4e4e4'
        ctx.beginPath()
        ctx.arc(bx, by, 1.8, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // 边缘铆钉排：与颜色图同间距，法线里形成连续的小凸点。
    if (rnd() < 0.8) {
      const rivet = (bx: number, by: number) => {
        ctx.fillStyle = '#e2e2e2'
        ctx.beginPath()
        ctx.arc(bx, by, 2.0, 0, Math.PI * 2)
        ctx.fill()
      }
      for (let rx = p.x + 16; rx <= p.x + p.w - 10; rx += 18) {
        rivet(rx, p.y + 7)
        rivet(rx, p.y + p.h - 7)
      }
      for (let ry = p.y + 22; ry <= p.y + p.h - 14; ry += 22) {
        rivet(p.x + 7, ry)
        rivet(p.x + p.w - 7, ry)
      }
    }

    // 细划痕/凹坑：只改变法线，不新增颜色信息。
    for (let i = 0; i < 4; i++) {
      const sx = p.x + 10 + rnd() * Math.max(1, p.w - 20)
      const sy = p.y + 10 + rnd() * Math.max(1, p.h - 20)
      ctx.strokeStyle = 'rgba(52,52,52,0.45)'
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.lineTo(sx + (rnd() - 0.5) * 30, sy + (rnd() - 0.5) * 10)
      ctx.stroke()
    }
  }
}

function heightToNormal(height: HTMLCanvasElement, size: number): HTMLCanvasElement {
  const src = height.getContext('2d')!.getImageData(0, 0, size, size).data
  const out = canvasOf(size)
  const img = out.ctx.createImageData(size, size)
  const strength = 1.15
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      const xl = (x - 1 + size) % size
      const xr = (x + 1) % size
      const yu = (y - 1 + size) % size
      const yd = (y + 1) % size
      const dx = ((src[(y * size + xr) * 4] - src[(y * size + xl) * 4]) / 255) * strength
      const dy = ((src[(yd * size + x) * 4] - src[(yu * size + x) * 4]) / 255) * strength
      const nx = -dx
      const ny = -dy
      const nz = 1
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
      const o = i * 4
      img.data[o] = (nx / len * 0.5 + 0.5) * 255
      img.data[o + 1] = (ny / len * 0.5 + 0.5) * 255
      img.data[o + 2] = (nz / len * 0.5 + 0.5) * 255
      img.data[o + 3] = 255
    }
  }
  out.ctx.putImageData(img, 0, 0)
  return out.canvas
}

function heightToAO(height: HTMLCanvasElement, size: number): HTMLCanvasElement {
  const src = height.getContext('2d')!.getImageData(0, 0, size, size).data
  const out = canvasOf(size)
  const img = out.ctx.createImageData(size, size)
  for (let i = 0; i < size * size; i++) {
    const h = src[i * 4] / 255
    const ao = THREE.MathUtils.clamp(0.55 + h * 0.45, 0.3, 1)
    const o = i * 4
    img.data[o] = ao * 255
    img.data[o + 1] = ao * 255
    img.data[o + 2] = ao * 255
    img.data[o + 3] = 255
  }
  out.ctx.putImageData(img, 0, 0)
  return out.canvas
}

/** 粗糙度：板面中低粗糙，板缝/油污更粗糙，掉漆处更光滑。 */
function drawHullRoughness(
  ctx: CanvasRenderingContext2D,
  panels: PanelRect[],
  rnd: () => number,
  size: number,
  toneAt: (x: number, y: number) => number,
) {
  ctx.fillStyle = '#787878'
  ctx.fillRect(0, 0, size, size)
  const s = size / SIZE
  for (const p of panels) {
    // 大区域粗糙度跟着低频色块缓慢变化，避免整块装甲同一光泽。
    const broad = toneAt((p.x + p.w * 0.5) / SIZE, (p.y + p.h * 0.5) / SIZE)
    const tone = THREE.MathUtils.clamp(104 + Math.floor(rnd() * 24) + (broad - 0.5) * 30, 88, 150)
    ctx.fillStyle = `rgb(${tone},${tone},${tone})`
    ctx.fillRect(p.x * s + 1, p.y * s + 1, Math.max(0, p.w * s - 2), Math.max(0, p.h * s - 2))
    ctx.strokeStyle = 'rgba(210,210,210,0.75)'
    ctx.lineWidth = Math.max(1, 2 * s)
    ctx.strokeRect(p.x * s, p.y * s, p.w * s, p.h * s)
    if (rnd() < 0.35) {
      ctx.fillStyle = 'rgba(160,160,160,0.32)'
      ctx.fillRect(p.x * s + 3, p.y * s + 4, Math.max(1, 2 * s), Math.max(2, (p.h - 8) * s))
    }
    // 检修口/格栅周围积灰更粗糙，边缘一圈高光更容易读出硬件轮廓。
    if (p.hatch) {
      const h = p.hatch
      ctx.fillStyle = 'rgba(168,168,168,0.22)'
      ctx.fillRect((h.x - 2) * s, (h.y - 2) * s, (h.w + 4) * s, (h.h + 4) * s)
      ctx.fillStyle = 'rgba(198,198,198,0.25)'
      ctx.fillRect(h.x * s, (h.y + h.h) * s, h.w * s, Math.max(1, 3 * s))
    }
    if (p.vent) {
      const v = p.vent
      ctx.fillStyle = 'rgba(176,176,176,0.26)'
      ctx.fillRect((v.x - 1) * s, (v.y - 1) * s, (v.w + 2) * s, (v.h + 2) * s)
    }
    // 维修补板是裸铝，比喷漆板面更光滑；边缘密封胶略粗糙。
    if (p.patch) {
      const a = p.patch
      ctx.fillStyle = 'rgba(96,96,96,0.65)'
      ctx.fillRect(a.x * s, a.y * s, a.w * s, a.h * s)
      ctx.strokeStyle = 'rgba(180,180,180,0.70)'
      ctx.lineWidth = Math.max(1, 1.5 * s)
      ctx.strokeRect(a.x * s, a.y * s, a.w * s, a.h * s)
    }
  }
  for (let i = 0; i < 180; i++) {
    ctx.globalAlpha = 0.08 + rnd() * 0.12
    ctx.fillStyle = rnd() > 0.5 ? '#d8d8d8' : '#4a4a4a'
    ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 4, 1 + rnd() * 3)
  }
  // 竖向流挂痕：与颜色图的油污方向一致，让高光沿站体长度轻微拉丝。
  for (let i = 0; i < 32; i++) {
    const x = rnd() * size
    const y = rnd() * size
    const h = (12 + rnd() * 46) * s
    ctx.globalAlpha = 0.10 + rnd() * 0.12
    ctx.fillStyle = rnd() > 0.55 ? '#d2d2d2' : '#5a5a5a'
    ctx.fillRect(x, y, Math.max(1, (2 + rnd() * 3) * s), h)
  }
  ctx.globalAlpha = 1
}

export function createStationHullMaps(): StationHullMaps {
  if (hullMaps) return hullMaps
  const color = canvasOf(SIZE)
  const panels: PanelRect[] = []
  const toneNoise = makeToneNoise(0x544f4e45)
  drawHullColor(color.ctx, mulberry32(0x4e415649), panels, toneNoise)

  const height = canvasOf(NORMAL_SIZE)
  drawHullHeight(height.ctx, panels, mulberry32(0x48454947))

  const normal = heightToNormal(height.canvas, NORMAL_SIZE)

  const aoSource = canvasOf(DATA_SIZE)
  aoSource.ctx.drawImage(height.canvas, 0, 0, DATA_SIZE, DATA_SIZE)
  const ao = heightToAO(aoSource.canvas, DATA_SIZE)

  const roughness = canvasOf(DATA_SIZE)
  drawHullRoughness(roughness.ctx, panels, mulberry32(0x524f5547), DATA_SIZE, toneNoise)

  // 小体量舱段用的低对比色板：保留板缝/铆钉/油污和检修口，压掉深色设备口与橙红标识。
  // 跟颜色图同分辨率，避免 512 放大后在近景糊成方块。
  const clean = canvasOf(SIZE)
  clean.ctx.drawImage(color.canvas, 0, 0, SIZE, SIZE)
  clean.ctx.fillStyle = 'rgba(214,220,212,0.56)'
  clean.ctx.fillRect(0, 0, SIZE, SIZE)

  // 浅灰罩层会连板缝/铆钉一起洗掉；干净版在罩层之后补回结构线，
  // 让装甲板/设备壳近看仍有分块，而不是一块无特征的奶油色。
  const detailRnd = mulberry32(0x434c5644)
  clean.ctx.save()
  for (const p of panels) {
    clean.ctx.strokeStyle = 'rgba(32,40,38,0.30)'
    clean.ctx.lineWidth = 1
    clean.ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1)
    clean.ctx.fillStyle = 'rgba(20,28,26,0.34)'
    for (let rx = p.x + 16; rx <= p.x + p.w - 10; rx += 18) {
      clean.ctx.fillRect(rx, p.y + 3, 1.2, 1.2)
      clean.ctx.fillRect(rx, p.y + p.h - 4, 1.2, 1.2)
    }
    for (let ry = p.y + 22; ry <= p.y + p.h - 14; ry += 22) {
      clean.ctx.fillRect(p.x + 3, ry, 1.2, 1.2)
      clean.ctx.fillRect(p.x + p.w - 4, ry, 1.2, 1.2)
    }

    if (p.w > 90 && p.h > 80) {
      // 细格栅：只做低对比凹槽，避免 clean 装甲板近看是一整块空板。
      if (detailRnd() < 0.22) {
        const vw = Math.round(p.w * (0.16 + detailRnd() * 0.1))
        const vh = 8 + Math.round(detailRnd() * 4)
        const vx = Math.round(p.x + p.w * (0.1 + detailRnd() * 0.08))
        const vy = Math.round(p.y + p.h * (0.12 + detailRnd() * 0.08))
        if (vx + vw < p.x + p.w - 8 && vy + vh < p.y + p.h - 8) {
          clean.ctx.fillStyle = 'rgba(18,28,30,0.26)'
          clean.ctx.fillRect(vx - 1, vy - 1, vw + 2, vh + 2)
          clean.ctx.fillStyle = 'rgba(12,20,24,0.34)'
          clean.ctx.fillRect(vx, vy, vw, vh)
          for (let i = 0; i < 4; i++) {
            clean.ctx.fillStyle = 'rgba(206,218,212,0.20)'
            clean.ctx.fillRect(vx + 3 + i * ((vw - 7) / 4), vy + 2, 1, vh - 4)
          }
        }
      }

      // 小检修盖：盖板轮廓 + 两点锁扣，不放大块深色设备口。
      if (detailRnd() < 0.18) {
        const hw = Math.round(p.w * (0.24 + detailRnd() * 0.1))
        const hh = Math.round(p.h * (0.16 + detailRnd() * 0.08))
        const hx = Math.round(p.x + p.w * 0.6)
        const hy = Math.round(p.y + p.h * 0.58)
        if (hx + hw < p.x + p.w - 8 && hy + hh < p.y + p.h - 8) {
          clean.ctx.fillStyle = 'rgba(208,216,208,0.16)'
          clean.ctx.fillRect(hx, hy, hw, hh)
          clean.ctx.strokeStyle = 'rgba(26,36,34,0.30)'
          clean.ctx.lineWidth = 1
          clean.ctx.strokeRect(hx + 0.5, hy + 0.5, hw - 1, hh - 1)
          clean.ctx.fillStyle = 'rgba(18,28,26,0.42)'
          clean.ctx.fillRect(hx + 4, hy + 4, 1.6, 1.6)
          clean.ctx.fillRect(hx + hw - 6, hy + 4, 1.6, 1.6)
        }
      }

      // 板号：低透明度小字，近景提供“这块板有编号”的尺度参照。
      if (detailRnd() < 0.22) {
        clean.ctx.save()
        clean.ctx.globalAlpha = 0.20
        clean.ctx.fillStyle = '#39433f'
        clean.ctx.font = '600 7px "Segoe UI", "Microsoft YaHei", sans-serif'
        clean.ctx.textBaseline = 'bottom'
        clean.ctx.fillText(`D-${String(11 + Math.floor(detailRnd() * 80)).padStart(2, '0')}`, p.x + 10, p.y + p.h - 10)
        clean.ctx.restore()
      }

      // 横向加强筋：和生产色板同一套语言，但更淡。
      if (detailRnd() < 0.24) {
        const ry = Math.round(p.y + p.h * (0.55 + detailRnd() * 0.12))
        clean.ctx.fillStyle = 'rgba(20,30,28,0.22)'
        clean.ctx.fillRect(p.x + 4, ry, p.w - 8, 1)
        clean.ctx.fillStyle = 'rgba(236,242,234,0.12)'
        clean.ctx.fillRect(p.x + 4, ry + 1, p.w - 8, 1)
      }
    }
  }
  clean.ctx.restore()

  const cleanRnd = mulberry32(0x434c4541)
  for (let i = 0; i < 2600; i++) {
    clean.ctx.globalAlpha = 0.012 + cleanRnd() * 0.022
    clean.ctx.fillStyle = cleanRnd() > 0.45 ? '#eff2ea' : '#8c9894'
    clean.ctx.fillRect(cleanRnd() * SIZE, cleanRnd() * SIZE, 1 + cleanRnd() * 2, 1 + cleanRnd() * 2)
  }
  clean.ctx.globalAlpha = 1

  hullMaps = {
    map: textureOf(color.canvas, HULL_REPEAT_X, HULL_REPEAT_Y),
    cleanMap: textureOf(clean.canvas, HULL_REPEAT_X, HULL_REPEAT_Y),
    normalMap: textureOf(normal, HULL_REPEAT_X, HULL_REPEAT_Y, THREE.NoColorSpace),
    roughnessMap: textureOf(roughness.canvas, HULL_REPEAT_X, HULL_REPEAT_Y, THREE.NoColorSpace),
    aoMap: textureOf(ao, HULL_REPEAT_X, HULL_REPEAT_Y, THREE.NoColorSpace),
  }
  return hullMaps
}

/** 向后兼容：只取颜色图的旧调用点。 */
export function createStationHullTexture() {
  return createStationHullMaps().map
}

/** 舷窗玻璃：暖色舱内光 + 顶部灯带 + 底部家具剪影，避免整块纯色发光板。 */
export function createStationWindowTexture() {
  if (windowTexture) return windowTexture
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Station window: 2D context unavailable')

  // 窗框：深色密封胶条。
  ctx.fillStyle = '#221711'
  ctx.fillRect(0, 0, 512, 256)

  // 玻璃内侧：顶部灯带最亮，向下过渡到舱内暖光。
  const glass = ctx.createLinearGradient(0, 4, 0, 252)
  glass.addColorStop(0, '#ffefd2')
  glass.addColorStop(0.28, '#f7d3a8')
  glass.addColorStop(0.72, '#d99a68')
  glass.addColorStop(1, '#a86944')
  ctx.fillStyle = glass
  ctx.fillRect(4, 4, 504, 248)

  // 顶部灯槽与底部地板压暗。
  const lamp = ctx.createLinearGradient(0, 6, 0, 30)
  lamp.addColorStop(0, 'rgba(255,255,240,0.55)')
  lamp.addColorStop(1, 'rgba(255,255,240,0)')
  ctx.fillStyle = lamp
  ctx.fillRect(6, 6, 500, 24)
  // 顶灯 fixture：几段更亮的短灯管，近景不是一条均匀亮带。
  ctx.fillStyle = 'rgba(255,246,224,0.55)'
  for (let i = 0; i < 5; i++) ctx.fillRect(36 + i * 96, 15, 34, 3)
  const floor = ctx.createLinearGradient(0, 210, 0, 250)
  floor.addColorStop(0, 'rgba(52,28,14,0)')
  floor.addColorStop(1, 'rgba(52,28,14,0.52)')
  ctx.fillStyle = floor
  ctx.fillRect(6, 210, 500, 40)

  // 舱内竖向结构柱，把长窗带切成有纵深的舱段。
  for (let i = 0; i < 7; i++) {
    const x = 34 + i * 70 + (i % 2) * 6
    ctx.fillStyle = `rgba(44,23,12,${0.20 + (i % 3) * 0.05})`
    ctx.fillRect(x, 28, i % 2 === 0 ? 4 : 3, 194)
  }

  // 舱内家具/设备的低对比剪影，给玻璃一点纵深。
  const rnd = mulberry32(0x57494e44)
  for (let i = 0; i < 12; i++) {
    const w = 18 + rnd() * 46
    const h = 14 + rnd() * 46
    const x = 18 + rnd() * (476 - w)
    ctx.fillStyle = `rgba(38,20,12,${0.28 + rnd() * 0.28})`
    ctx.fillRect(x, 196 - h + rnd() * 22, w, h)
    // 少数家具带一条受光顶边，避免剪影变成纯黑洞。
    if (i % 3 === 0) {
      ctx.fillStyle = `rgba(255,226,184,${0.12 + rnd() * 0.12})`
      ctx.fillRect(x + 2, 194 - h, w * 0.6, 1)
    }
  }
  // 水平楼层线/扶手。
  ctx.fillStyle = 'rgba(64,34,18,0.42)'
  ctx.fillRect(6, 150, 500, 2)
  ctx.fillStyle = 'rgba(255,236,204,0.22)'
  ctx.fillRect(6, 152, 500, 1)
  ctx.fillStyle = 'rgba(64,34,18,0.26)'
  ctx.fillRect(6, 182, 500, 1)

  // 斜向玻璃反光。
  ctx.save()
  ctx.translate(256, 128)
  ctx.rotate(-0.38)
  const glare = ctx.createLinearGradient(-260, 0, 260, 0)
  glare.addColorStop(0, 'rgba(255,255,255,0)')
  glare.addColorStop(0.45, 'rgba(255,255,255,0.10)')
  glare.addColorStop(0.55, 'rgba(255,255,255,0.18)')
  glare.addColorStop(0.7, 'rgba(255,255,255,0)')
  ctx.fillStyle = glare
  ctx.fillRect(-280, -120, 560, 240)
  ctx.restore()

  // 四角积灰，压住过于干净的发光边缘。
  const grime = ctx.createRadialGradient(256, 128, 90, 256, 128, 300)
  grime.addColorStop(0, 'rgba(20,12,8,0)')
  grime.addColorStop(1, 'rgba(20,12,8,0.2)')
  ctx.fillStyle = grime
  ctx.fillRect(0, 0, 512, 256)

  const texture = textureOf(canvas, 1, 1)
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  windowTexture = texture
  return windowTexture
}

/** 中枢横向观察窗：适配 5:1 窄条，三格玻璃 + 竖向窗框 + 舱内暖光，不再是一根纯色橙条。 */
export function createStationWindowStripTexture() {
  if (windowStripTexture) return windowStripTexture
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Station window strip: 2D context unavailable')

  ctx.fillStyle = '#1b1510'
  ctx.fillRect(0, 0, 256, 64)
  const glass = ctx.createLinearGradient(0, 3, 0, 61)
  glass.addColorStop(0, '#f7e2c2')
  glass.addColorStop(0.34, '#efc99a')
  glass.addColorStop(0.78, '#c98c5f')
  glass.addColorStop(1, '#9c5f3d')
  ctx.fillStyle = glass
  ctx.fillRect(3, 3, 250, 58)

  // 顶部灯槽 / 底部窗台压暗。
  const lamp = ctx.createLinearGradient(0, 4, 0, 18)
  lamp.addColorStop(0, 'rgba(255,255,240,0.52)')
  lamp.addColorStop(1, 'rgba(255,255,240,0)')
  ctx.fillStyle = lamp
  ctx.fillRect(5, 4, 246, 14)
  const sill = ctx.createLinearGradient(0, 48, 0, 61)
  sill.addColorStop(0, 'rgba(52,28,14,0)')
  sill.addColorStop(1, 'rgba(52,28,14,0.54)')
  ctx.fillStyle = sill
  ctx.fillRect(4, 48, 248, 13)
  // 顶灯 fixture：两段短灯管，避免窄窗顶部是一条均匀亮线。
  ctx.fillStyle = 'rgba(255,246,224,0.52)'
  ctx.fillRect(22, 7, 30, 2)
  ctx.fillRect(136, 7, 26, 2)

  // 三格竖框：比整张 512×256 窗图更疏，缩小后不会糊成黑条。
  ctx.fillStyle = 'rgba(24,24,22,0.92)'
  ctx.fillRect(84, 3, 3, 58)
  ctx.fillRect(169, 3, 3, 58)
  ctx.fillStyle = 'rgba(255,240,214,0.16)'
  ctx.fillRect(87, 3, 1, 58)
  ctx.fillRect(172, 3, 1, 58)
  // 舱内两道更浅的隔断，增加前后层次。
  ctx.fillStyle = 'rgba(46,25,13,0.24)'
  ctx.fillRect(42, 8, 2, 48)
  ctx.fillRect(211, 8, 2, 48)

  // 舱内剪影/扶手，给窄窗一点纵深。
  const rnd = mulberry32(0x53545249)
  for (let i = 0; i < 5; i++) {
    const w = 10 + rnd() * 26
    const h = 9 + rnd() * 17
    ctx.fillStyle = `rgba(40,22,13,${0.22 + rnd() * 0.16})`
    ctx.fillRect(8 + rnd() * (240 - w), 47 - h + rnd() * 6, w, h)
  }
  ctx.fillStyle = 'rgba(64,34,18,0.34)'
  ctx.fillRect(4, 36, 248, 1)
  ctx.fillStyle = 'rgba(64,34,18,0.20)'
  ctx.fillRect(4, 43, 248, 1)

  // 斜向反光。
  ctx.save()
  ctx.translate(128, 32)
  ctx.rotate(-0.2)
  const glare = ctx.createLinearGradient(-150, 0, 150, 0)
  glare.addColorStop(0, 'rgba(255,255,255,0)')
  glare.addColorStop(0.45, 'rgba(255,255,255,0.10)')
  glare.addColorStop(0.58, 'rgba(255,255,255,0.18)')
  glare.addColorStop(0.72, 'rgba(255,255,255,0)')
  ctx.fillStyle = glare
  ctx.fillRect(-160, -40, 320, 80)
  ctx.restore()

  // 四角积灰。
  const grime = ctx.createRadialGradient(128, 32, 50, 128, 32, 160)
  grime.addColorStop(0, 'rgba(20,12,8,0)')
  grime.addColorStop(1, 'rgba(20,12,8,0.18)')
  ctx.fillStyle = grime
  ctx.fillRect(0, 0, 256, 64)

  const texture = textureOf(canvas, 1, 1)
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  windowStripTexture = texture
  return windowStripTexture
}

let dockPortTexture: THREE.CanvasTexture | null = null

/** 中枢对接港面：同心环 + 八组锁舌 + 中央承压盖 + 琥珀警示，替掉一块纯灰圆盘。 */
export function createStationDockPortTexture() {
  if (dockPortTexture) return dockPortTexture
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Station dock port: 2D context unavailable')
  const c = 128
  const rnd = mulberry32(0x444f434b)

  const base = ctx.createRadialGradient(c, c, 10, c, c, 128)
  base.addColorStop(0, '#6a7671')
  base.addColorStop(0.62, '#4c5855')
  base.addColorStop(1, '#2b3636')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, 256, 256)

  // 外圈承压法兰：两道环线 + 一圈铆钉。
  ctx.strokeStyle = 'rgba(176,188,180,0.42)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(c, c, 114, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(16,24,26,0.62)'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.arc(c, c, 106, 0, Math.PI * 2)
  ctx.stroke()
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    ctx.fillStyle = 'rgba(20,28,28,0.55)'
    ctx.beginPath()
    ctx.arc(c + Math.cos(a) * 101, c + Math.sin(a) * 101, 1.8, 0, Math.PI * 2)
    ctx.fill()
  }

  // 八组锁舌与径向承力肋。
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    ctx.save()
    ctx.translate(c, c)
    ctx.rotate(a)
    ctx.fillStyle = 'rgba(18,26,28,0.58)'
    ctx.fillRect(52, -4, 46, 8)
    ctx.fillStyle = 'rgba(186,196,188,0.22)'
    ctx.fillRect(52, -4, 46, 1)
    ctx.fillStyle = 'rgba(14,22,24,0.72)'
    ctx.fillRect(88, -10, 15, 20)
    ctx.strokeStyle = 'rgba(174,186,178,0.30)'
    ctx.lineWidth = 1
    ctx.strokeRect(88.5, -9.5, 14, 19)
    ctx.restore()
  }

  // 中央承压盖 + 六角螺栓。
  ctx.fillStyle = '#808c85'
  ctx.beginPath()
  ctx.arc(c, c, 36, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(14,22,24,0.70)'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.fillStyle = 'rgba(30,40,40,0.65)'
  ctx.beginPath()
  ctx.arc(c, c, 10, 0, Math.PI * 2)
  ctx.fill()
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6
    ctx.fillStyle = 'rgba(24,32,32,0.62)'
    ctx.beginPath()
    ctx.arc(c + Math.cos(a) * 24, c + Math.sin(a) * 24, 2.4, 0, Math.PI * 2)
    ctx.fill()
  }

  // 四段琥珀警示弧，方向感来自缺口而不是整圈亮线。
  ctx.strokeStyle = 'rgba(214,146,74,0.68)'
  ctx.lineWidth = 3
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    ctx.beginPath()
    ctx.arc(c, c, 70, a - 0.13, a + 0.13)
    ctx.stroke()
  }

  // 使用痕迹：细划痕与边缘积灰。
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2
    const rr = 42 + rnd() * 68
    const len = 2 + rnd() * 12
    ctx.strokeStyle = `rgba(218,226,214,${0.03 + rnd() * 0.05})`
    ctx.lineWidth = 0.7
    ctx.beginPath()
    ctx.moveTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr)
    ctx.lineTo(c + Math.cos(a + 0.08) * (rr + len), c + Math.sin(a + 0.08) * (rr + len))
    ctx.stroke()
  }
  const grime = ctx.createRadialGradient(c, c, 60, c, c, 132)
  grime.addColorStop(0, 'rgba(10,14,12,0)')
  grime.addColorStop(1, 'rgba(10,14,12,0.34)')
  ctx.fillStyle = grime
  ctx.fillRect(0, 0, 256, 256)

  ctx.save()
  ctx.globalAlpha = 0.30
  ctx.fillStyle = '#dde6dc'
  ctx.font = '600 8px "Segoe UI", "Microsoft YaHei", sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText('DOCK 03', c - 24, 213)
  ctx.restore()

  const texture = textureOf(canvas, 1, 1)
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  dockPortTexture = texture
  return dockPortTexture
}

/** 金褐/深蓝交错电池片，带银栅线与铜互连条，直接读取小卫星的真实分格节奏。 */
export function createStationSolarTexture() {
  if (solarTexture) return solarTexture
  const { canvas, ctx } = canvasOf()
  const rnd = mulberry32(0x534f4c41)
  ctx.fillStyle = '#07131e'
  ctx.fillRect(0, 0, SIZE, SIZE)
  const cols = 12
  const rows = 16
  const cellW = SIZE / cols
  const cellH = SIZE / rows
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < cols; column++) {
      const x = column * cellW
      const y = row * cellH
      const color = SOLAR_COLORS[Math.floor(rnd() * SOLAR_COLORS.length)]
      ctx.fillStyle = '#06111c'
      ctx.fillRect(x + 3, y + 3, cellW - 6, cellH - 6)
      ctx.fillStyle = color
      ctx.fillRect(x + 5, y + 5, cellW - 10, cellH - 10)
      const gradient = ctx.createLinearGradient(x, y, x, y + cellH)
      gradient.addColorStop(0, 'rgba(255,232,172,0.10)')
      gradient.addColorStop(0.5, 'rgba(255,255,255,0)')
      gradient.addColorStop(1, 'rgba(0,0,0,0.24)')
      ctx.fillStyle = gradient
      ctx.fillRect(x + 5, y + 5, cellW - 10, cellH - 10)
      // 银色栅线 + 铜色互连条。
      ctx.strokeStyle = 'rgba(172,188,190,0.44)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x + cellW / 2, y + 5)
      ctx.lineTo(x + cellW / 2, y + cellH - 5)
      ctx.moveTo(x + 5, y + cellH / 2)
      ctx.lineTo(x + cellW - 5, y + cellH / 2)
      ctx.stroke()
      ctx.fillStyle = 'rgba(151,104,57,0.52)'
      ctx.fillRect(x + 5, y + cellH - 8, cellW - 10, 2)
    }
  }
  for (let i = 0; i < 450; i++) {
    ctx.globalAlpha = 0.02 + rnd() * 0.05
    ctx.fillStyle = rnd() > 0.5 ? '#d9e7e4' : '#071019'
    ctx.fillRect(rnd() * SIZE, rnd() * SIZE, 1 + rnd() * 3, 1 + rnd() * 2)
  }
  ctx.globalAlpha = 1
  solarTexture = textureOf(canvas, 1, 1)
  return solarTexture
}

/** 舰体铭牌：暖白字 + 橙红细框 + 深石墨底，贴在主环外缘。 */
export function createStationDecalTexture() {
  if (decalTexture) return decalTexture
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 288
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Station decal: 2D context unavailable')
  ctx.clearRect(0, 0, 1024, 288)
  ctx.fillStyle = '#121d26'
  ctx.fillRect(8, 8, 1008, 272)
  ctx.strokeStyle = '#c9541e'
  ctx.lineWidth = 8
  ctx.strokeRect(16, 16, 992, 256)
  // 铭牌四角的小紧固件，近景不至于是一块纯色贴片。
  ctx.fillStyle = '#5f7781'
  for (const [x, y] of [[34, 34], [990, 34], [34, 254], [990, 254]]) {
    ctx.beginPath()
    ctx.arc(x, y, 5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#f1f3ef'
  ctx.font = '700 94px "Microsoft YaHei", "Segoe UI", sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText('领航员号', 52, 116)
  ctx.font = '600 48px "Segoe UI", sans-serif'
  ctx.fillStyle = '#b8cbd0'
  ctx.fillText('NAVIGATOR ARK  /  ARK-03', 54, 212)
  ctx.font = '500 21px "Segoe UI", sans-serif'
  ctx.fillStyle = '#7f99a3'
  ctx.fillText('UEG · DEEP SPACE PROGRAM', 54, 250)
  ctx.fillStyle = '#d85b24'
  ctx.fillRect(852, 76, 16, 136)
  ctx.fillRect(884, 76, 16, 136)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  texture.needsUpdate = true
  decalTexture = texture
  return texture
}
