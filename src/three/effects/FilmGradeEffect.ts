import * as THREE from 'three'
import { BlendFunction, Effect } from 'postprocessing'

/**
 * 电影调色（轻量解析式 LUT）：暗部压冷青、高光偏暖白，统一月面/港区/空间站/极地/地球轨道的色彩口径。
 * 直接在线性 HDR 缓冲上做亮度分区乘色，不夹取高光，因此不会压掉 Bloom / 等离子 / 太阳亮度。
 */
const fragment = /* glsl */ `
uniform float intensity;
uniform vec3 shadowTint;
uniform vec3 highlightTint;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = max(inputColor.rgb, vec3(0.0));
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float ls = luma / (1.0 + luma);
  float shadow = (1.0 - smoothstep(0.02, 0.42, ls)) * intensity;
  float highlight = smoothstep(0.34, 0.92, ls) * intensity;
  c *= mix(vec3(1.0), shadowTint, shadow);
  c *= mix(vec3(1.0), highlightTint, highlight);
  outputColor = vec4(c, inputColor.a);
}
`

/** 全片共享的调色口径：冷青暗部 + 暖白高光（与《流浪地球》冰原/重工业/舱内暖灯一致） */
export const FILM_GRADE = {
  intensity: 0.55,
  shadowTint: new THREE.Vector3(0.93, 0.995, 1.045),
  highlightTint: new THREE.Vector3(1.045, 1.0, 0.94),
}

export class FilmGradeEffect extends Effect {
  constructor() {
    super('FilmGradeEffect', fragment, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ['intensity', new THREE.Uniform(FILM_GRADE.intensity)],
        ['shadowTint', new THREE.Uniform(FILM_GRADE.shadowTint)],
        ['highlightTint', new THREE.Uniform(FILM_GRADE.highlightTint)],
      ]),
    })
  }
}