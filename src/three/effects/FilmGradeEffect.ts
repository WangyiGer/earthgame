import * as THREE from 'three'
import { BlendFunction, Effect } from 'postprocessing'

/**
 * 电影调色（轻量解析式 LUT）：暗部压冷青、高光偏暖白，统一月面/港区/空间站/极地/地球轨道的色彩口径。
 * 直接在线性 HDR 缓冲上做亮度分区乘色，不夹取高光，因此不会压掉 Bloom / 等离子 / 太阳亮度。
 *
 * 阶段 N 增强（仍为单个 Effect，无新增 pass / 依赖）：
 *   - 胶片 S 曲线：按感知亮度 ls=l/(1+l) 做 smoothstep 收暗提亮，暗部更沉、中间调更透（contrast 0..1）；
 *   - 静态胶片颗粒：屏幕空间哈希（不随帧抖动），暗部略强，兼作天空渐变的防色带抖动。
 */
const fragment = /* glsl */ `
uniform float intensity;
uniform vec3 shadowTint;
uniform vec3 highlightTint;
uniform float contrast;
uniform float grain;

float gradeHash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = max(inputColor.rgb, vec3(0.0));
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float ls = luma / (1.0 + luma);
  // 胶片 S 曲线：暗部按 (1-contrast) 收一点、高光保持，避免把 HDR 高光压死
  float s = smoothstep(0.0, 1.0, ls);
  float curveGain = mix(1.0, mix(ls, s, contrast) / max(ls, 1e-4), smoothstep(0.0, 0.04, ls));
  c *= clamp(curveGain, 0.5, 1.6);
  float shadow = (1.0 - smoothstep(0.02, 0.42, ls)) * intensity;
  float highlight = smoothstep(0.34, 0.92, ls) * intensity;
  c *= mix(vec3(1.0), shadowTint, shadow);
  c *= mix(vec3(1.0), highlightTint, highlight);
  // 静态胶片颗粒：固定种子屏幕空间哈希，暗部略强、亮部几乎不可见
  float g = gradeHash(floor(uv * vec2(1920.0, 1080.0))) - 0.5;
  c *= 1.0 + g * grain * (1.0 - 0.55 * smoothstep(0.0, 0.8, ls));
  outputColor = vec4(c, inputColor.a);
}
`

/** 全片共享的调色口径：冷青暗部 + 暖白高光（与《流浪地球》冰原/重工业/舱内暖灯一致） */
export const FILM_GRADE = {
  intensity: 0.55,
  shadowTint: new THREE.Vector3(0.93, 0.995, 1.045),
  highlightTint: new THREE.Vector3(1.045, 1.0, 0.94),
  /** 胶片 S 曲线强度（0=关闭，约 0.16 时暗部收 3–5%） */
  contrast: 0.16,
  /** 静态胶片颗粒幅度（相对亮度 ±grain/2） */
  grain: 0.03,
}

export class FilmGradeEffect extends Effect {
  constructor() {
    super('FilmGradeEffect', fragment, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ['intensity', new THREE.Uniform(FILM_GRADE.intensity)],
        ['shadowTint', new THREE.Uniform(FILM_GRADE.shadowTint)],
        ['highlightTint', new THREE.Uniform(FILM_GRADE.highlightTint)],
        ['contrast', new THREE.Uniform(FILM_GRADE.contrast)],
        ['grain', new THREE.Uniform(FILM_GRADE.grain)],
      ]),
    })
  }
}