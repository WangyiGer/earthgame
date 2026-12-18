/**
 * PortEnvironment —— 港区环境壳（黄昏天空穹顶 / 海面 / 海堤 / 远景天际线）
 * =================================================================
 * EarthPortIsland 的调用契约：`<PortEnvironment sunDir={sunDir} />`（sunDir 为归一化方向）。
 *
 * §304 外观强化：原版是「纯色半球 + 纯色圆盘海 + 几何方块剪影」，读起来像一块
 * 深色幕布。现在：
 *   · 天空穹顶：ShaderMaterial 渐变（天顶深靛 → 中层蓝灰 → 地平线；朝太阳方位
 *     暖橙、背日方位冷青），叠加程序化薄云（被余晖打亮）、高空星点、日面与日晕；
 *   · 海面：同一条天空函数做菲涅尔反射 + 四组解析波法线 + 太阳高光带 + 距离雾化，
 *     太阳落点方向有一条真实的反光带；
 *   · 远景：26 组按方位角确定性摆放的工业剪影（仓库 / 烟囱 / 冷却塔 / 储罐 /
 *     门机 / 桅杆），吃场景雾做纵深；近处三座塔吊补了平衡臂与配重。
 * 全部 raycast 关闭、不参与碰撞；天空与海面不投/不收阴影。
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergedBoxes, type BoxSpec } from './models/Greebles'

const WALL = '#8fa3b2'
const FAR_SKYLINE_BASE = '#0f2032'
/** 天空穹顶半径：必须小于相机 far(900) 再留相机偏移，避免被远裁剪面切出楔形缺口 */
const SKY_RADIUS = 780
/** 海面圆盘半径：比穹顶小一圈；穹顶向下多包 0.14 rad 遮住海天之间的缝 */
const SEA_RADIUS = 762

/** 共享 GLSL：噪声 + 黄昏天空底色（天空穹顶与海面反射共用，保证水天一色） */
const SKY_COMMON = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTime;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return v;
}

/** 日落方位权重：1 = 正对太阳方位角，0 = 背对 */
float sunAzimuthWeight(vec3 dir) {
  vec2 az = normalize(dir.xz + vec2(1e-4));
  vec2 sunAz = normalize(uSunDir.xz + vec2(1e-4));
  return clamp(dot(az, sunAz) * 0.5 + 0.5, 0.0, 1.0);
}

/** 极地冷晨昏天空底色（不含云与星）。dir 需归一化。 */
vec3 skyBase(vec3 dir) {
  vec3 sunDir = normalize(uSunDir);
  float h = max(dir.y, 0.0);
  float warm = pow(sunAzimuthWeight(dir), 3.2);
  // 天顶深墨蓝 → 中层钢青 → 地平线（背日冰灰蓝 / 朝日只剩一窄条冷橙）
  vec3 zenith = vec3(0.004, 0.010, 0.030);
  vec3 mid = mix(vec3(0.035, 0.075, 0.130), vec3(0.115, 0.105, 0.125), warm);
  vec3 horizon = mix(vec3(0.255, 0.370, 0.470), vec3(0.860, 0.430, 0.230), warm * 0.70);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.15, h));
  col = mix(col, zenith, smoothstep(0.10, 0.58, h));
  // 日晕：电影极地冷晨昏里太阳只是一颗偏低的冷白/淡金圆盘
  float sd = max(dot(dir, sunDir), 0.0);
  col += vec3(1.0, 0.58, 0.30) * pow(sd, 22.0) * 0.16;
  col += vec3(1.0, 0.80, 0.58) * pow(sd, 180.0) * 0.62;
  return col;
}
`

const SKY_VERT = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const SKY_FRAG = /* glsl */ `
varying vec3 vWorldPos;
${SKY_COMMON}

void main() {
  vec3 dir = normalize(vWorldPos - cameraPosition);
  float h = dir.y;
  vec3 col = skyBase(dir);

  // 低空薄云带：朝日一侧被余晖打亮成暖橙，背日一侧压成蓝灰。
  // 用「方位角 × 仰角」采样而非透视投影 dir.xz/(h+0.22)：后者近地平线被强透视拉伸，
  // 会在天空切出斜向浅色长条（读作镜头反光/灯柱而非云）。现在云层沿水平方向成层状卷云。
  float band = smoothstep(0.012, 0.07, h) * (1.0 - smoothstep(0.20, 0.44, h));
  if (band > 0.001) {
    float az = atan(dir.z, dir.x);
    vec2 cuv = vec2(az * 1.35 + uTime * 0.003, h * 8.5);
    float c1 = fbm(cuv * vec2(1.4, 1.0) + vec2(0.0, 3.1));
    float c2 = fbm(cuv * vec2(3.6, 2.1) - vec2(uTime * 0.006, 1.7));
    float dens = smoothstep(0.43, 0.74, c1) * (0.55 + 0.45 * c2);
    float glow = pow(sunAzimuthWeight(dir), 2.6);
    vec3 lit = mix(vec3(0.075, 0.115, 0.175), vec3(0.86, 0.42, 0.24), glow * 0.85);
    lit = mix(lit, vec3(0.92, 0.76, 0.62), pow(sunAzimuthWeight(dir), 10.0) * 0.42);
    col = mix(col, lit, clamp(dens * band * 0.78, 0.0, 1.0));
  }

  // 高空星点：只在高仰角且远离太阳处若隐若现
  float starFade = smoothstep(0.26, 0.68, h) * (1.0 - 0.85 * pow(max(dot(dir, normalize(uSunDir)), 0.0), 24.0));
  if (starFade > 0.001) {
    vec3 g = floor(dir * 340.0);
    float r = hash21(g.xy + g.z * 7.13);
    float tw = 0.72 + 0.28 * sin(uTime * 1.6 + r * 43.0);
    float star = smoothstep(0.9974, 0.9996, r) * tw;
    col += vec3(0.78, 0.86, 1.0) * star * starFade * 0.9;
  }

  // 日面（极地冷晨昏：略微收小的冷白/淡金圆盘）
  float sd = dot(dir, normalize(uSunDir));
  col = mix(col, vec3(1.36, 1.12, 0.86), smoothstep(0.99962, 0.99982, sd));

  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

const SEA_FRAG = /* glsl */ `
varying vec3 vWorldPos;
${SKY_COMMON}

/**
 * 冰封海面（《流浪地球》港区外海全部冻成冰原）：
 *   · fbm 生成冰层深浅 + 积雪斑块；
 *   · ridged fbm 生成冰裂线（深色细缝）；
 *   · 掠射角轻微天空反射 + 落雪上的低角度日光高光；
 *   · 远处融进冷雾，与天际线剪影衔接。
 */
void main() {
  vec3 toCam = cameraPosition - vWorldPos;
  float dist = length(toCam);
  vec3 viewDir = toCam / max(dist, 1e-4);
  vec2 p = vWorldPos.xz;

  float detail = clamp(exp(-dist * 0.006), 0.0, 1.0);
  float n1 = fbm(p * 0.045);
  float n2 = fbm(p * 0.17 + vec2(11.3, 4.7));
  float n3 = fbm(p * 0.62 + vec2(3.1, 9.4));
  float snow = smoothstep(0.40, 0.68, n1 * 0.62 + n2 * 0.28 + n3 * 0.10);
  float ridge = 1.0 - abs(fbm(p * 0.085 + vec2(4.2, 1.6)) * 2.0 - 1.0);
  float crack = smoothstep(0.90, 0.985, ridge) * smoothstep(0.35, 0.55, n2) * detail;
  // 冰脊压痕：高频噪声拉出风吹雪纹
  float sastrugi = (fbm(vec2(p.x * 0.55 + p.y * 0.12, p.y * 0.12)) - 0.5) * 0.10 * detail;

  vec3 iceDeep = vec3(0.080, 0.155, 0.235);
  vec3 iceMid = vec3(0.215, 0.330, 0.435);
  vec3 snowCol = vec3(0.690, 0.790, 0.865);
  vec3 col = mix(iceDeep, iceMid, clamp(n2 * 1.15 + n3 * 0.2, 0.0, 1.0));
  col = mix(col, snowCol, clamp(snow * 0.88 + sastrugi, 0.0, 1.0));
  col = mix(col, vec3(0.030, 0.060, 0.095), crack * 0.72);

  // 掠射角天空反射（冰面比海水弱很多）
  vec3 refl = reflect(-viewDir, vec3(0.0, 1.0, 0.0));
  float fres = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 5.0);
  col = mix(col, skyBase(normalize(refl)) * 0.82, fres * 0.34);

  // 低角度日光在雪斑上的暖色碎光
  vec3 hv = normalize(viewDir + normalize(uSunDir));
  float glint = pow(max(hv.y, 0.0), 70.0) * 0.45 + pow(max(hv.y, 0.0), 420.0) * 0.8;
  col += vec3(1.0, 0.70, 0.42) * glint * snow * 0.55 * detail;

  // 远处雾化到地平线色
  vec3 haze = skyBase(normalize(vec3(-viewDir.x, 0.018, -viewDir.z)));
  float fogF = 1.0 - exp(-dist * 0.0016);
  col = mix(col, haze * 0.84, clamp(fogF, 0.0, 1.0) * 0.88);

  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

/* ---------------- 远景天际线（确定性摆放，纯低面数剪影） ---------------- */

interface FarPiece {
  a: number
  r: number
  kind: number
  w: number
  h: number
  yaw: number
}

/** 26 组：kind 0 仓库 / 1 烟囱 / 2 冷却塔 / 3 储罐 / 4 门机 / 5 桅杆塔 */
const FAR_SKYLINE: FarPiece[] = Array.from({ length: 26 }, (_, i) => {
  const kind = i % 6
  const a = (i / 26) * Math.PI * 2 + 0.13 + ((i * 13) % 7) * 0.012
  const r = 330 + ((i * 37) % 80)
  const w = 18 + ((i * 11) % 22)
  const h =
    kind === 1
      ? 46 + ((i * 7) % 26)
      : kind === 2
        ? 24 + ((i * 5) % 8)
        : kind === 5
          ? 50 + ((i * 9) % 20)
          : 12 + ((i * 7) % 14)
  return { a, r, kind, w, h, yaw: -a + ((i % 3) - 1) * 0.18 }
})

/** §304b 岸线剪影群：每个地标周围 4–8 个低矮厂房方块（确定性抖动），实例化渲染 */
interface BeltBox {
  x: number
  z: number
  w: number
  d: number
  h: number
  yaw: number
}
const FAR_BELT: BeltBox[] = (() => {
  const out: BeltBox[] = []
  FAR_SKYLINE.forEach((p, i) => {
    const n = 4 + ((i * 7) % 5)
    for (let k = 0; k < n; k++) {
      const a2 = p.a + ((((i * 31 + k * 17) % 100) / 100) - 0.5) * 0.12
      const r2 = p.r + ((((i * 13 + k * 29) % 60) / 60) - 0.5) * 66
      out.push({
        x: Math.cos(a2) * r2,
        z: Math.sin(a2) * r2,
        w: 10 + ((i * 7 + k * 11) % 16),
        d: 12,
        h: 4 + ((i * 5 + k * 13) % 13),
        yaw: -a2 + ((k % 3) - 1) * 0.22,
      })
    }
  })
  return out
})()

/* ---------------- 冰封城市地标剪影（半埋冰雪，只做远景氛围，无碰撞） ---------------- */

/** 极坐标 → 世界 XZ（a 为弧度，r 为离岛心距离） */
const polarXZ = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r]

/** 远景幕墙贴图参数（128×256 程序化立面：窗格 + 层间梁 + 冰霜流痕） */
type FacadeKind = 'glass' | 'steel' | 'pearl' | 'block'

const FACADE_PRESETS: Record<
  FacadeKind,
  { base: string; panes: [string, string, string]; spandrel: string; mullion: string; cols: number; rows: number; lit: number; frost: number }
> = {
  glass: {
    base: '#0e2134',
    panes: ['#18324a', '#1d3b55', '#22445f'],
    spandrel: '#091725',
    mullion: '#0a1724',
    cols: 8,
    rows: 20,
    lit: 0.035,
    frost: 0.35,
  },
  steel: {
    base: '#12273b',
    panes: ['#1b3850', '#21425c', '#173247'],
    spandrel: '#0b1b2b',
    mullion: '#0c1c2c',
    cols: 7,
    rows: 12,
    lit: 0.03,
    frost: 0.5,
  },
  pearl: {
    base: '#133049',
    panes: ['#234560', '#2b536f', '#1b3a53'],
    spandrel: '#0c2136',
    mullion: '#10283d',
    cols: 10,
    rows: 9,
    lit: 0.05,
    frost: 0.25,
  },
  block: {
    base: '#172d41',
    panes: ['#213d54', '#28485f', '#1c374c'],
    spandrel: '#0d1e2e',
    mullion: '#12263a',
    cols: 6,
    rows: 7,
    lit: 0.035,
    frost: 0.55,
  },
}

function facadeRnd(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * 生成一张冰封摩天楼幕墙贴图：暗蓝玻璃窗格 + 层间梁 + 少量应急冷/暖灯 +
 * 斜向冰霜流痕。贴到远景盒体/球体的标准 UV 上（每面 1 张），远看比纯色积木
 * 多出窗格节奏与结冰方向性；配色压得很暗，逆光下仍是剪影。
 */
function makeFacadeMaterial(kind: FacadeKind, seed: number): THREE.MeshBasicMaterial {
  const p = FACADE_PRESETS[kind]
  const W = 128
  const H = 256
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  const rnd = facadeRnd(seed)
  if (ctx) {
    ctx.fillStyle = p.base
    ctx.fillRect(0, 0, W, H)
    const cw = W / p.cols
    const ch = H / p.rows
    for (let r = 0; r < p.rows; r++) {
      for (let c = 0; c < p.cols; c++) {
        const x = c * cw + cw * 0.13
        const y = r * ch + ch * 0.16
        const w = cw * 0.74
        const h = ch * 0.52
        const roll = rnd()
        if (roll < p.lit) {
          // 零星应急灯：冷青为主、暖橙为辅（模拟冰封城市里未熄灭的应急照明）
          ctx.fillStyle = rnd() < 0.72 ? 'rgba(143,195,220,0.62)' : 'rgba(214,160,99,0.5)'
        } else {
          ctx.fillStyle = p.panes[Math.floor(rnd() * p.panes.length)]
        }
        ctx.fillRect(x, y, w, h)
        // 窗内顶部压暗，模拟积雪/阴影
        ctx.fillStyle = 'rgba(4,12,22,0.28)'
        ctx.fillRect(x, y, w, h * 0.28)
      }
      // 层间梁（深色横带）
      ctx.fillStyle = p.spandrel
      ctx.fillRect(0, (r + 1) * ch - ch * 0.27, W, ch * 0.27)
    }
    // 竖向窗框
    ctx.fillStyle = p.mullion
    for (let c = 0; c <= p.cols; c++) ctx.fillRect(c * cw - 0.6, 0, 1.2, H)
    // 斜向冰霜流痕：细长半透明白蓝条，方向统一（风从海面吹来）
    for (let i = 0; i < 9; i++) {
      const fx = rnd() * W
      const fy = rnd() * H
      const len = 26 + rnd() * 64
      const thick = 2 + rnd() * 7
      const grad = ctx.createLinearGradient(0, 0, 0, len)
      grad.addColorStop(0, 'rgba(190,220,238,0)')
      grad.addColorStop(0.45, `rgba(190,220,238,${0.1 + 0.14 * p.frost})`)
      grad.addColorStop(1, 'rgba(190,220,238,0)')
      ctx.save()
      ctx.translate(fx, fy)
      ctx.rotate(-0.32)
      ctx.fillStyle = grad
      ctx.fillRect(-thick * 0.5, 0, thick, len)
      ctx.restore()
    }
    // 底部结霜/积雪堆积
    const frostGrad = ctx.createLinearGradient(0, H * 0.72, 0, H)
    frostGrad.addColorStop(0, 'rgba(200,224,240,0)')
    frostGrad.addColorStop(1, 'rgba(200,224,240,0.26)')
    ctx.fillStyle = frostGrad
    ctx.fillRect(0, H * 0.72, W, H * 0.28)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.anisotropy = 4
  return new THREE.MeshBasicMaterial({ map: tex })
}

const CITY_RIBS = (() => {
  // 把局部坐标 (lx,ly,lz) 绕 Y 旋转 rot 后加到建筑局部原点 (px,py,pz)
  const put = (out: BoxSpec[], px: number, py: number, pz: number, rot: number, lx: number, ly: number, lz: number, sx: number, sy: number, sz: number) => {
    const c = Math.cos(rot)
    const s = Math.sin(rot)
    out.push({ p: [px + lx * c + lz * s, py + ly, pz - lx * s + lz * c], s: [sx, sy, sz], r: [0, rot, 0] })
  }
  // 上海中心四段扭转体量：竖向窗框肋 + 层间钢腰线 + 腰线下的垂冰
  const shRibs: BoxSpec[] = []
  const shIce: BoxSpec[] = []
  const shSegs = [
    { x: 0, y: 24, z: 0, w: 11, h: 28, rot: 0.12 },
    { x: 1.4, y: 48, z: 0.6, w: 9, h: 22, rot: 0.26 },
    { x: 3.2, y: 67, z: 1.2, w: 7, h: 18, rot: 0.4 },
    { x: 4.6, y: 79, z: 1.8, w: 4, h: 8, rot: 0.52 },
  ]
  let seed = 0x2441a7c9
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  shSegs.forEach((sg, si) => {
    const hw = sg.w * 0.5
    // 四角竖向钢肋
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      put(shRibs, sg.x, sg.y, sg.z, sg.rot, sx * (hw - 0.14), 0, sz * (hw - 0.14), 0.36, sg.h * 0.98, 0.36)
    }
    // 四面窗间竖框（每面 2 条）
    for (const s of [-1, 1]) {
      for (const f of [-0.24, 0.24]) {
        put(shRibs, sg.x, sg.y, sg.z, sg.rot, f * sg.w, 0, s * (hw + 0.08), 0.28, sg.h * 0.96, 0.2)
        put(shRibs, sg.x, sg.y, sg.z, sg.rot, s * (hw + 0.08), 0, f * sg.w, 0.2, sg.h * 0.96, 0.28)
      }
    }
    // 层间腰线（约每 5.2m 一圈）
    const bands: number[] = []
    for (let yy = -sg.h * 0.5 + 4.6; yy < sg.h * 0.5 - 2.2; yy += 5.2) bands.push(yy)
    bands.forEach((yy) => {
      for (const s of [-1, 1]) {
        put(shRibs, sg.x, sg.y, sg.z, sg.rot, 0, yy, s * (hw + 0.06), sg.w + 0.34, 0.26, 0.22)
        put(shRibs, sg.x, sg.y, sg.z, sg.rot, s * (hw + 0.06), yy, 0, 0.22, 0.26, sg.w + 0.34)
      }
      // 腰线下沿垂冰：前后/左右各挂 1–2 根
      for (let k = 0; k < 2; k++) {
        if (rnd() < 0.3) continue
        const len = 1.4 + rnd() * 1.6
        const side = rnd() < 0.5 ? -1 : 1
        const along = (rnd() - 0.5) * sg.w * 0.72
        if (rnd() < 0.5) put(shIce, sg.x, sg.y, sg.z, sg.rot, along, yy - 0.13 - len * 0.5, side * (hw + 0.1), 0.17, len, 0.17)
        else put(shIce, sg.x, sg.y, sg.z, sg.rot, side * (hw + 0.1), yy - 0.13 - len * 0.5, along, 0.17, len, 0.17)
      }
    })
    // 段顶檐口下的短垂冰（收分处）
    const topY = sg.h * 0.5 - 0.55
    for (let k = 0; k < 3; k++) {
      const len = 1.2 + rnd() * 1.4
      const along = (rnd() - 0.5) * sg.w * 0.8
      put(shIce, sg.x, sg.y, sg.z, sg.rot, along, topY - len * 0.5, hw + 0.12, 0.16, len, 0.16)
      put(shIce, sg.x, sg.y, sg.z, sg.rot, hw + 0.12, topY - len * 0.5, along * 0.9, 0.16, len, 0.16)
    }
    void si
  })
  // 央视门楼：两条斜塔腿的层间腰线 + 正面竖框
  const cctvRibs: BoxSpec[] = []
  cctvRibs.length = 0
  const legs = [
    { x: -8, tilt: 0.12 },
    { x: 8, tilt: -0.12 },
  ]
  for (const leg of legs) {
    const sinT = Math.sin(leg.tilt)
    const cosT = Math.cos(leg.tilt)
    for (const yy of [9, 14.5, 20, 25.5, 31, 36.5, 42]) {
      const dy = yy - 26
      cctvRibs.push({ p: [leg.x - sinT * dy, yy, 0], s: [8.7, 0.36, 9.0], r: [0, 0, leg.tilt] })
    }
    for (const sx of [-2.4, 0, 2.4]) {
      for (const sz of [-4.28, 4.28]) {
        cctvRibs.push({ p: [leg.x + sx * cosT, 26 + sx * sinT, sz], s: [0.34, 40, 0.22], r: [0, 0, leg.tilt] })
      }
    }
  }
  // 三座残楼：四角外露钢柱 + 两道楼层钢腰线（跟随倾斜）
  const residual = [
    { w: 13, h: 46, lean: 0.26 },
    { w: 10, h: 38, lean: -0.34 },
    { w: 15, h: 52, lean: 0.18 },
  ].map((b) => {
    const out: BoxSpec[] = []
    const cy = b.h * 0.42
    const cosL = Math.cos(b.lean)
    const sinL = Math.sin(b.lean)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const lx = sx * (b.w * 0.5 - 0.26)
      out.push({ p: [lx * cosL, cy + lx * sinL, sz * (b.w * 0.43 - 0.26)], s: [0.55, b.h * 0.94, 0.55], r: [0, 0, b.lean] })
    }
    for (const dy of [-b.h * 0.18, b.h * 0.16]) {
      out.push({ p: [-sinL * dy, cy + cosL * dy, 0], s: [b.w + 0.55, 0.46, b.w * 0.86 + 0.55], r: [0, 0, b.lean] })
    }
    return out
  })
  return {
    shRibs: mergedBoxes(shRibs),
    shIce: mergedBoxes(shIce),
    cctv: mergedBoxes(cctvRibs),
    residual: residual.map((s) => mergedBoxes(s)),
  }
})()

/**
 * 冰封上海 / 北京地标群：东方明珠（双球塔）、上海中心（扭转收分塔）、央视大楼（门形环）、
 * 若干倾斜半埋的残楼与雪丘。摆在朝向太阳的冷橙地平线方位（a≈-2.34 rad），
 * 逆光下暗色剪影 + 程序化幕墙（窗格/冰霜流痕）+ 积雪帽；全部 raycast 关闭，吃场景雾自然退远。
 */
/* ---------------- 阶段 I：冰封城市远景信标（6 处地标顶部，缓慢呼吸 + 偶发短闪） ---------------- */

function makeBeaconTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')
  if (!ctx) return null
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.22, 'rgba(255,255,255,0.96)')
  g.addColorStop(0.5, 'rgba(255,255,255,0.42)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.generateMipmaps = false
  return t
}

type BeaconItem = { p: [number, number, number]; color: string; size: number; opacity: number; speed: number; phase: number }

// 残楼为带倾角的盒体，信标放在倾斜后最高角（不为 0.85h 的雪帽位置，那会被楼体斜角遮挡）
const RESIDUAL_BEACON = [
  { a: -2.34, r: 384, x: -12.2, y: 44.6 },
  { a: -2.72, r: 360, x: 11.05, y: 36.8 },
  { a: -1.86, r: 378, x: -12.0, y: 50.1 },
]

/** 远景城市信标：上海中心桅杆顶 / 东方明珠天线顶 / 央视桅杆顶 / 三座残楼断顶（其中残楼 2 为冷白，其余暖红） */
function FrozenCityBeacons() {
  const tex = useMemo(() => makeBeaconTexture(), [])
  const items = useMemo(() => {
    const out: BeaconItem[] = []
    const add = (
      a: number,
      r: number,
      lx: number,
      ly: number,
      lz: number,
      yaw: number,
      color: string,
      size: number,
      opacity: number,
      speed: number,
      phase: number,
    ) => {
      const c = Math.cos(yaw)
      const s = Math.sin(yaw)
      out.push({ p: [Math.cos(a) * r + lx * c + lz * s, ly, Math.sin(a) * r - lx * s + lz * c], color, size, opacity, speed, phase })
    }
    // 与 FrozenCity 内地标组（position polarXZ(a,r) + rotation [0,-a,0]）的局部坐标对齐；360m 外 5–6.5m 光晕≈18–22px
    add(-2.58, 372, 4.9, 98.8, 1.9, 2.58, '#ff4a2c', 6.4, 0.9, 0.55, 0.0) // 上海中心桅杆
    add(-2.2, 386, 0, 86.4, 0, 2.2, '#ff4a2c', 6.0, 0.86, 0.48, 1.9) // 东方明珠天线
    add(-2.02, 362, 7.5, 65.4, 0, 2.02, '#ff5a34', 5.6, 0.84, 0.6, 3.4) // 央视桅杆
    RESIDUAL_BEACON.forEach((b, i) => {
      const cool = i === 1
      add(b.a, b.r, b.x, b.y, 0, 0.35 - b.a, cool ? '#cfe4f4' : '#ff4a2c', cool ? 5.4 : 5.6, cool ? 0.82 : 0.84, 0.42 + i * 0.09, 0.7 + i * 1.3)
    })
    return out
  }, [])
  const mats = useMemo(
    () =>
      items.map(
        (it) =>
          new THREE.SpriteMaterial({
            map: tex ?? undefined,
            color: it.color,
            transparent: true,
            opacity: it.opacity,
            depthWrite: false,
            fog: false,
          }),
      ),
    [items, tex],
  )
  useEffect(
    () => () => {
      mats.forEach((m) => m.dispose())
      tex?.dispose()
    },
    [mats, tex],
  )
  const refs = useRef<(THREE.Sprite | null)[]>([])
  useFrame((state) => {
    const t = state.clock.elapsedTime
    for (let i = 0; i < items.length; i++) {
      const sp = refs.current[i]
      if (!sp) continue
      const it = items[i]
      const mat = sp.material as THREE.SpriteMaterial
      const slow = 0.5 + 0.5 * Math.sin(t * it.speed + it.phase)
      const flash = Math.pow(Math.max(0, Math.sin(t * it.speed * 0.65 + it.phase * 2.3)), 14)
      mat.opacity = Math.min(1, it.opacity * (0.45 + 0.4 * slow + 0.35 * flash))
      const sc = it.size * (0.9 + 0.12 * flash + 0.05 * slow)
      sp.scale.set(sc, sc, 1)
    }
  })
  return (
    <group name="frozen-city-beacons">
      {items.map((it, i) => (
        <sprite
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          position={it.p}
          scale={[it.size, it.size, 1]}
          material={mats[i]}
          renderOrder={1}
          raycast={() => null}
        />
      ))}
    </group>
  )
}

function FrozenCity({ snowMat }: { snowMat: THREE.Material }) {
  // 四套幕墙材质：玻璃塔 / 钢构塔与立柱 / 球体环带 / 低层裙楼与残楼
  const mats = useMemo(
    () => ({
      glass: makeFacadeMaterial('glass', 0x51a7),
      steel: makeFacadeMaterial('steel', 0x7c13),
      pearl: makeFacadeMaterial('pearl', 0x2291),
      block: makeFacadeMaterial('block', 0x9b45),
      rib: new THREE.MeshStandardMaterial({ color: '#2c4152', roughness: 0.62, metalness: 0.42 }),
    }),
    [],
  )
  useEffect(
    () => () => {
      Object.values(mats).forEach((m) => {
        m.map?.dispose()
        m.dispose()
      })
    },
    [mats],
  )
  const { glass, steel, pearl, block, rib } = mats
  const spots: { a: number; r: number }[] = [
    { a: -2.58, r: 372 }, // 上海中心
    { a: -2.2, r: 386 }, // 东方明珠
    { a: -2.02, r: 362 }, // 央视门楼
    { a: -2.34, r: 384 }, // 残楼 1
    { a: -2.72, r: 360 }, // 残楼 2
    { a: -1.86, r: 378 }, // 残楼 3
  ]
  return (
    <group name="port-frozen-city">
      {/* 上海中心（扭转收分）：阶梯基座 + 3 段错位扭转塔身 + 塔冠 */}
      <group position={[polarXZ(spots[0].a, spots[0].r)[0], 0, polarXZ(spots[0].a, spots[0].r)[1]]} rotation={[0, -spots[0].a, 0]}>
        <mesh position={[0, 4, 0]} material={glass} raycast={() => null}>
          <boxGeometry args={[18, 8, 15]} />
        </mesh>
        <mesh position={[0, 8.6, 0]} material={snowMat} raycast={() => null}>
          <boxGeometry args={[18.8, 1.2, 15.8]} />
        </mesh>
        <mesh position={[0, 24, 0]} rotation={[0, 0.12, 0]} material={glass} raycast={() => null}>
          <boxGeometry args={[11, 28, 11]} />
        </mesh>
        <mesh position={[1.4, 48, 0.6]} rotation={[0, 0.26, 0]} material={glass} raycast={() => null}>
          <boxGeometry args={[9, 22, 9]} />
        </mesh>
        <mesh position={[3.2, 67, 1.2]} rotation={[0, 0.4, 0]} material={glass} raycast={() => null}>
          <boxGeometry args={[7, 18, 7]} />
        </mesh>
        <mesh position={[4.6, 79, 1.8]} rotation={[0, 0.52, 0]} material={glass} raycast={() => null}>
          <boxGeometry args={[4, 8, 4]} />
        </mesh>
        <mesh position={[4.9, 83.4, 1.9]} rotation={[0, 0.52, 0]} material={snowMat} raycast={() => null}>
          <boxGeometry args={[4.4, 1.1, 4.4]} />
        </mesh>
        {/* 塔冠桅杆 + 冻在顶端的雪帽：打破平顶剪影 */}
        <mesh position={[4.9, 92, 1.9]} material={steel} raycast={() => null}>
          <cylinderGeometry args={[0.16, 0.5, 9, 6]} />
        </mesh>
        <mesh position={[4.9, 96.6, 1.9]} scale={[1, 0.7, 1]} material={snowMat} raycast={() => null}>
          <sphereGeometry args={[0.75, 8, 6]} />
        </mesh>
        {/* 塔身腰线：三段扭转体量的收分处加钢环梁，远看有层级而非直筒 */}
        {[
          { y: 38.2, s: 11.6, r: 0.19 },
          { y: 59.2, s: 9.6, r: 0.33 },
          { y: 76.2, s: 7.4, r: 0.46 },
        ].map((t, i) => (
          <mesh key={`sh-ring-${i}`} position={[i * 1.6, t.y, i * 0.6]} rotation={[0, t.r, 0]} material={steel} raycast={() => null}>
            <boxGeometry args={[t.s, 0.7, t.s]} />
          </mesh>
        ))}
        {/* 3D 窗框肋 / 层间腰线 + 腰线下垂冰（合并几何，2 draw call） */}
        <mesh geometry={CITY_RIBS.shRibs} material={rib} raycast={() => null} />
        <mesh geometry={CITY_RIBS.shIce} material={snowMat} raycast={() => null} />
      </group>

      {/* 东方明珠：基座 + 下球 + 立柱 + 上球 + 太空舱 + 天线 */}
      <group position={[polarXZ(spots[1].a, spots[1].r)[0], 0, polarXZ(spots[1].a, spots[1].r)[1]]} rotation={[0, -spots[1].a, 0]}>
        <mesh position={[0, 3, 0]} material={steel} raycast={() => null}>
          <boxGeometry args={[15, 6, 15]} />
        </mesh>
        <mesh position={[0, 3.7, 0]} material={snowMat} raycast={() => null}>
          <boxGeometry args={[15.8, 1.1, 15.8]} />
        </mesh>
        <mesh position={[0, 15, 0]} material={pearl} raycast={() => null}>
          <sphereGeometry args={[7.2, 14, 10]} />
        </mesh>
        <mesh position={[0, 26, 0]} material={steel} raycast={() => null}>
          <cylinderGeometry args={[2.4, 3.2, 18, 10]} />
        </mesh>
        <mesh position={[0, 21.4, 0]} scale={[1, 0.34, 1]} material={snowMat} raycast={() => null}>
          <sphereGeometry args={[4.6, 12, 8]} />
        </mesh>
        <mesh position={[0, 43, 0]} material={pearl} raycast={() => null}>
          <sphereGeometry args={[4.8, 12, 10]} />
        </mesh>
        <mesh position={[0, 46.9, 0]} scale={[1, 0.32, 1]} material={snowMat} raycast={() => null}>
          <sphereGeometry args={[4.9, 12, 8]} />
        </mesh>
        <mesh position={[0, 56, 0]} material={steel} raycast={() => null}>
          <cylinderGeometry args={[1.3, 1.9, 18, 8]} />
        </mesh>
        <mesh position={[0, 66, 0]} material={pearl} raycast={() => null}>
          <sphereGeometry args={[2.3, 10, 8]} />
        </mesh>
        <mesh position={[0, 76, 0]} material={steel} raycast={() => null}>
          <cylinderGeometry args={[0.45, 0.9, 18, 6]} />
        </mesh>
        {/* 球体赤道加劲环：让双球有结构环带而不是贴图球 */}
        <mesh position={[0, 15, 0]} rotation={[Math.PI / 2, 0, 0]} material={rib} raycast={() => null}>
          <torusGeometry args={[7.36, 0.28, 6, 20]} />
        </mesh>
        <mesh position={[0, 43, 0]} rotation={[Math.PI / 2, 0, 0]} material={rib} raycast={() => null}>
          <torusGeometry args={[4.96, 0.24, 6, 18]} />
        </mesh>
      </group>

      {/* 央视大楼：两座倾斜塔腿 + 顶部悬臂 + 底座，门形环半埋雪中 */}
      <group position={[polarXZ(spots[2].a, spots[2].r)[0], 0, polarXZ(spots[2].a, spots[2].r)[1]]} rotation={[0, -spots[2].a, 0]}>
        <mesh position={[0, 4, 0]} material={block} raycast={() => null}>
          <boxGeometry args={[26, 8, 11]} />
        </mesh>
        <mesh position={[0, 8.6, 0]} material={snowMat} raycast={() => null}>
          <boxGeometry args={[26.8, 1.1, 11.8]} />
        </mesh>
        <mesh position={[-8, 26, 0]} rotation={[0, 0, 0.12]} material={steel} raycast={() => null}>
          <boxGeometry args={[8, 40, 8.5]} />
        </mesh>
        <mesh position={[8, 26, 0]} rotation={[0, 0, -0.12]} material={steel} raycast={() => null}>
          <boxGeometry args={[8, 40, 8.5]} />
        </mesh>
        <mesh position={[0, 48, 0]} material={block} raycast={() => null}>
          <boxGeometry args={[24, 8, 9]} />
        </mesh>
        <mesh position={[0, 52.7, 0]} material={snowMat} raycast={() => null}>
          <boxGeometry args={[24.6, 1.1, 9.6]} />
        </mesh>
        {/* 门洞内交叉钢撑：把「两块斜塔腿」读成有结构的门形环 */}
        <mesh position={[0, 28, 0]} rotation={[0, 0, 0.42]} material={steel} raycast={() => null}>
          <boxGeometry args={[0.8, 42, 0.8]} />
        </mesh>
        <mesh position={[0, 28, 0]} rotation={[0, 0, -0.42]} material={steel} raycast={() => null}>
          <boxGeometry args={[0.8, 42, 0.8]} />
        </mesh>
        <mesh position={[0, 17, 0]} material={block} raycast={() => null}>
          <boxGeometry args={[15, 0.9, 7.2]} />
        </mesh>
        <mesh position={[0, 39, 0]} material={block} raycast={() => null}>
          <boxGeometry args={[15, 0.9, 7.2]} />
        </mesh>
        {/* 屋顶天线桅杆与斜撑 */}
        <mesh position={[7.5, 58.5, 0]} material={steel} raycast={() => null}>
          <cylinderGeometry args={[0.15, 0.45, 11, 6]} />
        </mesh>
        <mesh position={[5.2, 55.2, 0]} rotation={[0, 0, -0.5]} material={steel} raycast={() => null}>
          <boxGeometry args={[0.35, 9, 0.35]} />
        </mesh>
        {/* 塔腿层间腰线与正面窗框肋（合并几何） */}
        <mesh geometry={CITY_RIBS.cctv} material={rib} raycast={() => null} />
      </group>

      {/* 三座倾斜残楼（半埋、不同倾角），顶面压雪 */}
      {([
        { ...spots[3], w: 13, h: 46, lean: 0.26, snow: 0.8 },
        { ...spots[4], w: 10, h: 38, lean: -0.34, snow: 0.7 },
        { ...spots[5], w: 15, h: 52, lean: 0.18, snow: 0.75 },
      ] as const).map((b, i) => {
        const [x, z] = polarXZ(b.a, b.r)
        return (
          <group key={i} position={[x, 0, z]} rotation={[0, -b.a + 0.35, 0]}>
            <mesh position={[0, b.h * 0.42, 0]} rotation={[0, 0, b.lean]} material={block} raycast={() => null}>
              <boxGeometry args={[b.w, b.h, b.w * 0.86]} />
            </mesh>
            <mesh position={[b.lean * -b.h * 0.38, b.h * 0.85, 0]} rotation={[0, 0, b.lean]} material={snowMat} raycast={() => null}>
              <boxGeometry args={[b.w * 0.9, b.snow, b.w * 0.78]} />
            </mesh>
            {/* 断顶外露钢骨架：参差钢筋/梁柱从残楼顶伸出，强化「冰封废墟」剪影 */}
            {[
              { x: -0.3, z: -0.22, len: 7.5 },
              { x: 0.12, z: 0.16, len: 11 },
              { x: 0.34, z: -0.1, len: 5.5 },
            ].map((s, k) => (
              <mesh
                key={`rebar-${k}`}
                position={[s.x * b.w + b.lean * -b.h * 0.42, b.h * 0.9 + s.len * 0.32, s.z * b.w]}
                rotation={[0.08 * (k - 1), 0, b.lean * 1.35]}
                material={steel}
                raycast={() => null}
              >
                <boxGeometry args={[0.5, s.len, 0.5]} />
              </mesh>
            ))}
            <mesh
              position={[b.lean * -b.h * 0.45, b.h * 0.9 + 2.6, 0]}
              rotation={[0.15, 0.2, b.lean * 1.2 + 0.5]}
              material={steel}
              raycast={() => null}
            >
              <boxGeometry args={[b.w * 0.72, 0.45, 0.45]} />
            </mesh>
            {/* 四角外露钢柱 + 两道倾斜楼层腰线（合并几何） */}
            <mesh geometry={CITY_RIBS.residual[i]} material={rib} raycast={() => null} />
          </group>
        )
      })}

      {/* 冰封塔吊：竖桅 + 吊臂 + 平衡臂 + 拉索 + 垂吊钢索，在楼群之间补一条工程机械剪影 */}
      <group
        position={[polarXZ(-2.46, 368)[0], 0, polarXZ(-2.46, 368)[1]]}
        rotation={[0, 2.34, 0]}
      >
        <mesh position={[0, 1, 0]} material={block} raycast={() => null}>
          <boxGeometry args={[4, 2, 4]} />
        </mesh>
        <mesh position={[0, 21, 0]} material={steel} raycast={() => null}>
          <boxGeometry args={[1.5, 42, 1.5]} />
        </mesh>
        {/* 标准节横撑（每 7m 一道，远看剪影呈桁架节奏） */}
        {[8, 15, 22, 29, 36].map((y) => (
          <mesh key={`crane-ring-${y}`} position={[0, y, 0]} material={steel} raycast={() => null}>
            <boxGeometry args={[2.2, 0.4, 0.5]} />
          </mesh>
        ))}
        <mesh position={[7.5, 41.6, 0]} rotation={[0, 0, -0.045]} material={steel} raycast={() => null}>
          <boxGeometry args={[27, 1.0, 1.0]} />
        </mesh>
        <mesh position={[-4.2, 41.4, 0]} material={steel} raycast={() => null}>
          <boxGeometry args={[8.5, 0.9, 1.1]} />
        </mesh>
        <mesh position={[1.4, 37.6, 0]} material={block} raycast={() => null}>
          <boxGeometry args={[2.4, 2.2, 2.4]} />
        </mesh>
        {/* 斜拉索与吊钩垂索 */}
        <mesh position={[0, 46.2, 0]} rotation={[0, 0, -0.33]} material={steel} raycast={() => null}>
          <cylinderGeometry args={[0.09, 0.09, 26, 5]} />
        </mesh>
        <mesh position={[-3.4, 45.2, 0]} rotation={[0, 0, 0.52]} material={steel} raycast={() => null}>
          <cylinderGeometry args={[0.08, 0.08, 12, 5]} />
        </mesh>
        <mesh position={[17, 33, 0]} material={steel} raycast={() => null}>
          <cylinderGeometry args={[0.08, 0.08, 15, 5]} />
        </mesh>
        <mesh position={[17, 25.1, 0]} material={block} raycast={() => null}>
          <boxGeometry args={[1.8, 1.4, 1.8]} />
        </mesh>
        <mesh position={[0, 42.6, 0]} scale={[1, 0.8, 1]} material={snowMat} raycast={() => null}>
          <sphereGeometry args={[1.7, 8, 6]} />
        </mesh>
      </group>

      {/* 地标脚下的冰原雪丘 / 冰封裙楼（压扁半椭球 + 低矮雪檐方块） */}
      {[
        { a: -2.48, r: 360, s: [30, 6, 20] },
        { a: -2.1, r: 372, s: [24, 5, 18] },
        { a: -2.3, r: 350, s: [36, 4.5, 16] },
        { a: -1.94, r: 366, s: [22, 4, 15] },
      ].map((d, i) => {
        const [x, z] = polarXZ(d.a, d.r)
        return (
          <mesh
            key={`drift-${i}`}
            position={[x, d.s[1] * 0.22, z]}
            scale={[d.s[0] * 0.5, d.s[1] * 0.5, d.s[2] * 0.5]}
            rotation={[0, -d.a, 0]}
            material={snowMat}
            raycast={() => null}
          >
            <sphereGeometry args={[1, 14, 8]} />
          </mesh>
        )
      })}
      {/* 阶段 I：远景地标顶部信标光点（6 个，呼吸 + 偶发短闪，不吃场景雾，不改轮廓遮挡） */}
      <FrozenCityBeacons />
    </group>
  )
}

/* ---------------- 港区地面薄霜贴片（西南弧段） ---------------- */

// 取景相机站在半径 ≈82m 的西南弧段，薄霜贴片必须落在它前方 84–87m 的堤脚带
const FROST_PATCHES: { a: number; r: number; w: number; d: number }[] = [
  { a: -2.44, r: 85, w: 9, d: 5 },
  { a: -2.405, r: 86.5, w: 10, d: 5 },
  { a: -2.385, r: 84.5, w: 8, d: 4.5 },
  { a: -2.355, r: 86.2, w: 11, d: 5 },
  { a: -2.33, r: 85, w: 9, d: 4.5 },
  { a: -2.30, r: 86, w: 10, d: 5 },
]

/**
 * 软边霜斑：复用径向渐变贴图做低透明度白色贴片，像薄雪被风吹散后残留在
 * 混凝土上的霜膜；中心实、边缘完全淡出，不会出现硬边「白纸」。
 */
function PortFrostPatches() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        alphaMap: radialFrostTexture(),
        color: '#dce9f3',
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    [],
  )
  useEffect(() => () => mat.dispose(), [mat])
  useLayoutEffect(() => {
    const im = ref.current
    if (!im) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0))
    const pos = new THREE.Vector3()
    const scl = new THREE.Vector3()
    FROST_PATCHES.forEach((f, i) => {
      const [x, z] = polarXZ(f.a, f.r)
      // UEG 基地地坪顶面在 y≈0.14（ueg-ground 两层板块），霜斑必须压在它上方才不会被埋掉
      pos.set(x, 0.152, z)
      scl.set(f.w, f.d, 1)
      m.compose(pos, q, scl)
      im.setMatrixAt(i, m)
    })
    im.instanceMatrix.needsUpdate = true
  }, [])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, FROST_PATCHES.length]} material={mat} raycast={() => null} renderOrder={1} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
    </instancedMesh>
  )
}

let frostTex: THREE.CanvasTexture | null = null
/** 软边径向贴图：中心 alpha 0.9 → 边缘 0，叠 2 个小扰动营造结霜边缘 */
function radialFrostTexture(): THREE.Texture | null {
  if (frostTex) return frostTex
  if (typeof document === 'undefined') return null
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  // 灰度遮罩（alphaMap 读绿色通道）：中心白 1 → 边缘黑 0
  g.addColorStop(0, '#ffffff')
  g.addColorStop(0.42, '#b8b8b8')
  g.addColorStop(0.72, '#5a5a5a')
  g.addColorStop(1, '#000000')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  frostTex = new THREE.CanvasTexture(canvas)
  frostTex.wrapS = THREE.ClampToEdgeWrapping
  frostTex.wrapT = THREE.ClampToEdgeWrapping
  frostTex.generateMipmaps = false
  return frostTex
}

function FarSkyline() {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: FAR_SKYLINE_BASE }), [])
  const snowMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#aebfcd' }), [])
  const beltRef = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const im = beltRef.current
    if (!im) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const pos = new THREE.Vector3()
    const scl = new THREE.Vector3()
    FAR_BELT.forEach((b, i) => {
      e.set(0, b.yaw, 0)
      q.setFromEuler(e)
      pos.set(b.x, b.h / 2, b.z)
      scl.set(b.w, b.h, b.d)
      m.compose(pos, q, scl)
      im.setMatrixAt(i, m)
    })
    im.instanceMatrix.needsUpdate = true
  }, [])
  useEffect(() => () => {
    mat.dispose()
    snowMat.dispose()
  }, [mat, snowMat])
  return (
    <group name="port-far-skyline">
      <FrozenCity snowMat={snowMat} />
      {/* §304b 剪影群：在 26 个地标剪影周围各撒 4–8 个低矮厂房方块（InstancedMesh，1 draw call），
          让天际线从「孤立的几何贴片」变成一条连续有起伏的工业岸线 */}
      <instancedMesh ref={beltRef} args={[undefined, undefined, FAR_BELT.length]} material={mat} raycast={() => null} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      {FAR_SKYLINE.map((p, i) => {
        const x = Math.cos(p.a) * p.r
        const z = Math.sin(p.a) * p.r
        switch (p.kind) {
          case 1: // 烟囱
            return (
              <mesh key={i} position={[x, p.h / 2, z]} material={mat} raycast={() => null}>
                <cylinderGeometry args={[1.4, 2.3, p.h, 8]} />
              </mesh>
            )
          case 2: // 冷却塔（上窄下宽）
            return (
              <mesh key={i} position={[x, p.h / 2, z]} material={mat} raycast={() => null}>
                <cylinderGeometry args={[p.w * 0.32, p.w * 0.5, p.h, 14]} />
              </mesh>
            )
          case 3: {
            // 储罐：筒身 + 锥顶（不做半球顶，远景里半球顶容易被近景建筑遮住筒身后误读成「漂浮」）
            const r = p.w * 0.42
            const bodyH = p.h * 0.80
            return (
              <group key={i} position={[x, 0, z]} rotation={[0, p.yaw, 0]}>
                <mesh position={[0, bodyH / 2, 0]} material={mat} raycast={() => null}>
                  <cylinderGeometry args={[r, r, bodyH, 16]} />
                </mesh>
                <mesh position={[0, bodyH + r * 0.34, 0]} material={mat} raycast={() => null}>
                  <coneGeometry args={[r, r * 0.68, 16]} />
                </mesh>
              </group>
            )
          }
          case 4: {
            // 门机：双腿 + 横梁 + 前伸臂
            const legH = p.h + 14
            const span = p.w * 0.55
            return (
              <group key={i} position={[x, 0, z]} rotation={[0, p.yaw, 0]}>
                <mesh position={[-span / 2, legH / 2, 0]} material={mat} raycast={() => null}>
                  <boxGeometry args={[1.1, legH, 1.1]} />
                </mesh>
                <mesh position={[span / 2, legH / 2, 0]} material={mat} raycast={() => null}>
                  <boxGeometry args={[1.1, legH, 1.1]} />
                </mesh>
                <mesh position={[0, legH, 0]} material={mat} raycast={() => null}>
                  <boxGeometry args={[span + 6, 1.3, 1.3]} />
                </mesh>
                <mesh position={[span * 0.5 + 7, legH + 0.8, 0]} material={mat} raycast={() => null}>
                  <boxGeometry args={[15, 0.9, 0.9]} />
                </mesh>
              </group>
            )
          }
          case 5: // 桅杆塔：细身 + 顶部横担
            return (
              <group key={i} position={[x, 0, z]} rotation={[0, p.yaw, 0]}>
                <mesh position={[0, p.h / 2, 0]} material={mat} raycast={() => null}>
                  <boxGeometry args={[p.w * 0.22, p.h, p.w * 0.22]} />
                </mesh>
                <mesh position={[0, p.h * 0.72, 0]} material={mat} raycast={() => null}>
                  <boxGeometry args={[p.w * 0.5, 1.2, p.w * 0.3]} />
                </mesh>
              </group>
            )
          default: // 仓库 / 厂房
            return (
              <mesh key={i} position={[x, p.h / 2, z]} rotation={[0, p.yaw, 0]} material={mat} raycast={() => null}>
                <boxGeometry args={[p.w, p.h, 14]} />
              </mesh>
            )
        }
      })}
    </group>
  )
}

export default function PortEnvironment({ sunDir }: { sunDir: [number, number, number] }) {
  const sunVec = useMemo(() => new THREE.Vector3(...sunDir).normalize(), [sunDir])
  const skyRef = useRef<THREE.Mesh>(null)
  const craneMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#122335' }), [])

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uSunDir: { value: sunVec }, uTime: { value: 0 } },
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [sunVec],
  )
  const seaMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uSunDir: { value: sunVec }, uTime: { value: 0 } },
        vertexShader: SKY_VERT,
        fragmentShader: SEA_FRAG,
        fog: false,
      }),
    [sunVec],
  )
  useEffect(
    () => () => {
      skyMat.dispose()
      seaMat.dispose()
    },
    [skyMat, seaMat],
  )
  useEffect(() => () => craneMat.dispose(), [craneMat])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    skyMat.uniforms.uTime.value = t
    seaMat.uniforms.uTime.value = t
    // 天空穹顶跟随相机水平移动：走远后地平线仍保持在无穷远
    if (skyRef.current) skyRef.current.position.set(state.camera.position.x, 0, state.camera.position.z)
  })

  return (
    <group name="port-environment">
      {/* 天空穹顶：向下多包 0.14 rad，遮住海面边缘与地平线之间的缝 */}
      <mesh ref={skyRef} material={skyMat} raycast={() => null} frustumCulled={false}>
        <sphereGeometry args={[SKY_RADIUS, 48, 28, 0, Math.PI * 2, 0, Math.PI / 2 + 0.14]} />
      </mesh>

      {/* 海面：半径 762 的圆盘，着色器内做天空反射 + 解析波法线 + 太阳高光 */}
      <mesh position={[0, -1.6, 0]} rotation={[-Math.PI / 2, 0, 0]} material={seaMat} raycast={() => null}>
        <circleGeometry args={[SEA_RADIUS, 128]} />
      </mesh>

      {/* 海堤：一圈半环，只保留朝海一侧（弧段 210°）；堤顶再压一圈积雪，让冰封天际线脚下
          有一条连续的白色雪堤，而不是一条生硬的深蓝金属带 */}
      <mesh position={[0, 0.4, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[88, 1.4, 6, 96, Math.PI * 1.15]} />
        <meshStandardMaterial color={WALL} roughness={0.9} metalness={0.1} />
      </mesh>
      <mesh position={[0, 1.45, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[88, 1.02, 8, 96, Math.PI * 1.15]} />
        <meshStandardMaterial color="#dbe8f2" roughness={0.94} metalness={0.02} emissive="#93b4c8" emissiveIntensity={0.12} />
      </mesh>
      <PortFrostPatches />

      {/* 远景天际线：26 组工业剪影，吃场景雾做纵深 */}
      <FarSkyline />

      {/* 近景三座塔吊：塔身 + 起重臂 + 平衡臂 + 配重 + 塔帽。
          §304 从 r=120 外推到 r=232：原半径离轨道机位 [64,30,64] 只有 35 m，60 m 塔身像一张
          贴在镜头前的「T」形剪纸；外推后落进远景雾带，成为天际线上的塔吊剪影 */}
      {[0.6, 2.4, 4.4].map((a, i) => (
        <group key={a} position={[Math.cos(a) * 232, 0, Math.sin(a) * 232]} rotation={[0, -a, 0]}>
          {/* 混凝土墩台：让塔吊站在海上平台而不是直接插进海面 */}
          <mesh position={[0, 0.6, 0]} raycast={() => null} material={craneMat}>
            <boxGeometry args={[11, 4.4, 11]} />
          </mesh>
          <mesh position={[0, 30, 0]} raycast={() => null} material={craneMat}>
            <boxGeometry args={[2.2, 60, 2.2]} />
          </mesh>
          <mesh position={[9 - i * 3, 58.6, 0]} rotation={[0, 0, 0.05]} raycast={() => null} material={craneMat}>
            <boxGeometry args={[30, 1.4, 1.8]} />
          </mesh>
          <mesh position={[-6.4, 57.6, 0]} raycast={() => null} material={craneMat}>
            <boxGeometry args={[9, 1.5, 2]} />
          </mesh>
          <mesh position={[-10.8, 55.4, 0]} raycast={() => null} material={craneMat}>
            <boxGeometry args={[2.2, 3.4, 2.2]} />
          </mesh>
          <mesh position={[0, 61.6, 0]} raycast={() => null} material={craneMat}>
            <boxGeometry args={[1.2, 3.2, 1.2]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
