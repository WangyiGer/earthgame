import * as THREE from 'three'
import { BlendFunction, Effect } from 'postprocessing'

/**
 * 阶段 BQ：升空远景渐隐（WebGL 版，完整取代 LaunchHaze.tsx 旧 DOM 叠层）
 * =================================================================
 * 旧实现是 LaunchHaze.tsx 里的一层 DOM `backdrop-filter: blur(...) saturate(0.9)`
 * + 径向 mask（每 100ms 随 lift 改 blur 半径）和一层 radial-gradient 冷雾。BQ 取证
 * （`.tmp/bq-haze.mjs` 对照实验：整层 display:none 或仅去掉 backdrop-filter，
 * FLIGHT 两处 110–125 ms 长帧都消失，而主线程 JS 全程空闲）证明：**动态改
 * backdrop-filter 半径会让合成器（GPU 进程）在 blur 起变与跨档时重做整屏遮罩模糊；
 * 去掉后又会在冷雾层首次非透明（lift 越过 4）时补一次整屏光栅化 +46–50 ms**。
 *
 * 这里把同一套视觉语义整体搬进已有的 luna EffectComposer（只多一个 Effect 合并进
 * 现有 EffectPass，不新增 pass / 渲染目标，管线组合恒定，不触发 EffectComposer 重建）：
 *   · 径向遮罩：椭圆中心 (0.5, 0.42 距顶)，farthest-corner 半径 0.7657；
 *     0–30% 透明 → 58% 处 0.55 → 84% 处 1.0（与旧 CSS mask 同口径，线性分段）；
 *   · 外围模糊：12 抽头黄金角圆盘（确定性、无噪声抖动），半径 uBlur 为 900p 设计像素；
 *   · 去饱和：按遮罩权重向亮度回落 10%（等价于旧 saturate(0.9) 只作用在四周）；
 *   · 冷雾：radial-gradient 三段色标（34% 透明 → 66% rgba(126,174,205,0.16) →
 *     100% rgba(174,214,236,0.38)）× 0.55 × uVeil，在线性 HDR 空间向雾色混合；
 *   · uAmount=0 且 uVeil=0（非过场）时直接原样输出，零额外采样。
 * uniform 由 PostFX.tsx 的 useFrame 每帧按 rocketLiftAt(ft) → flightHazeAt(lift)
 * 命令式写入：**不重建管线、不创建 DOM 层、不改 React 状态**，不会在合成器侧停顿。
 */
const fragment = /* glsl */ `
uniform float uAmount;
uniform float uBlur;
uniform float uVeil;
uniform vec2 uResolution;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (uAmount < 0.002 && uVeil < 0.002) {
    outputColor = inputColor;
    return;
  }
  // 椭圆径向距离：中心 (0.5, 0.58)（即距顶 42%），farthest-corner 半径 0.7657 → r∈[0,1]
  float r = length(vec2(uv.x - 0.5, uv.y - 0.58)) * 1.305895;
  vec3 c = inputColor.rgb;

  // —— 外围模糊 + 去饱和（旧 backdrop-filter blur + saturate(0.9) + mask） ——
  if (uAmount >= 0.002) {
    float mask = clamp((r - 0.30) / 0.28, 0.0, 1.0) * 0.55 + clamp((r - 0.58) / 0.26, 0.0, 1.0) * 0.45;
    if (mask > 0.001) {
      vec3 blurred = c;
      if (uBlur > 0.01) {
        // 900p 设计像素 → uv：x、y 用同一像素半径，圆盘在像素空间保持正圆
        vec2 unit = vec2(uResolution.y / 900.0) / uResolution;
        vec3 acc = c;
        float wsum = 1.0;
        for (int i = 0; i < 12; i++) {
          float fi = float(i);
          float a = fi * 2.39996323 + 0.7;
          float rr = sqrt((fi + 0.5) / 12.0) * uBlur;
          vec2 off = vec2(cos(a), sin(a)) * rr * unit;
          vec3 s = texture2D(inputBuffer, uv + off).rgb;
          // 亮部（尾焰/太阳/自发光）权重更高：模糊时不被暗部月壤拉灰，避免边缘发脏圈
          float w = 1.0 + dot(s, vec3(0.2126, 0.7152, 0.0722));
          acc += s * w;
          wsum += w;
        }
        blurred = acc / wsum;
      }
      c = mix(c, blurred, mask * uAmount);
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(c, vec3(luma), 0.10 * mask * uAmount);
    }
  }

  // —— 冷雾（旧 DOM radial-gradient div：opacity = veil * 0.55） ——
  if (uVeil >= 0.002) {
    float t1 = clamp((r - 0.34) / 0.32, 0.0, 1.0);
    float t2 = clamp((r - 0.66) / 0.34, 0.0, 1.0);
    float veilA = (t1 * 0.16 + t2 * 0.22) * 0.55 * uVeil;
    // sRGB 色标 → 线性：rgba(126,174,205) → (0.212,0.431,0.618)；rgba(174,214,236) → (0.431,0.680,0.843)
    vec3 veil = mix(vec3(0.212, 0.431, 0.618), vec3(0.431, 0.680, 0.843), t2);
    c = mix(c, veil, veilA);
  }

  outputColor = vec4(c, inputColor.a);
}
`

export class FlightHazeEffect extends Effect {
  constructor() {
    super('FlightHazeEffect', fragment, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ['uAmount', new THREE.Uniform(0)],
        ['uBlur', new THREE.Uniform(0)],
        ['uVeil', new THREE.Uniform(0)],
        ['uResolution', new THREE.Uniform(new THREE.Vector2(1600, 900))],
      ]),
    })
  }
}