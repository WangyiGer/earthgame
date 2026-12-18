import * as THREE from 'three'

/**
 * 阶段 N：Fresnel 伪体积光束（港区 SearchBeam / 冰封街区街灯光锥共用）
 * ----------------------------------------------------------------
 * 不启用高风险 GodRays：用开口圆锥/圆台 + 自定义加色 Shader 近似「光在雪雾里散射」：
 *   1) 视角衰减（Fresnel 软边）：法线越正对相机（视线穿过光束中心）越亮，轮廓边缘柔化消失；
 *   2) 纵向渐变：uv.y=0 一端为灯具（最亮）→ 沿程按幂函数衰减到 0（uInvert=1 时源端在 uv.y=1）；
 *   3) 低频滚动噪声：风雪穿过光束的流动感（两层 value-noise，沿光束向下漂移）。
 * 加色混合 + depthWrite=false：不写深度、不遮挡，仅叠加辉光；不新增贴图/依赖。
 * 约定：调用方在 useFrame 里把 beamClock.value 写成 state.clock.elapsedTime（多组件重复写同一值无害）。
 */
export const beamClock = { value: 0 }

/** 光束增益：Shader 内 core×along 平均约 0.2–0.3，乘回系数保持与原平面 opacity 观感一致 */
const BEAM_GAIN = 3.2

const BEAM_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    #ifdef USE_INSTANCING
      mat4 worldMat = modelMatrix * instanceMatrix;
      vWorldPos = (worldMat * vec4(position, 1.0)).xyz;
      vNormalW = normalize(mat3(worldMat) * normal);
    #else
      vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
      vNormalW = normalize(mat3(modelMatrix) * normal);
    #endif
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
  }
`

const BEAM_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uInvert;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying vec2 vUv;

  float beamHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float beamNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = beamHash(i);
    float b = beamHash(i + vec2(1.0, 0.0));
    float c = beamHash(i + vec2(0.0, 1.0));
    float d = beamHash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = abs(dot(normalize(vNormalW), V));
    // Fresnel 软边：中心（视线穿过光束）最亮，轮廓边缘过渡到 0
    float core = smoothstep(0.0, 0.62, ndv);
    // 纵向衰减：uv.y=0 源端（默认）→ 远端 0；uInvert=1 时源端在 uv.y=1
    float along = mix(1.0 - vUv.y, vUv.y, uInvert);
    along = pow(clamp(along, 0.0, 1.0), 1.55);
    // 风雪穿过光束：两层低频 value-noise 沿光束向下滚动
    float n1 = beamNoise(vec2(vUv.x * 5.0 + uTime * 0.22, vUv.y * 4.0 - uTime * 0.55));
    float n2 = beamNoise(vec2(vUv.x * 11.0 - uTime * 0.30, vUv.y * 9.0 - uTime * 0.85));
    float flow = 0.78 + 0.16 * n1 + 0.06 * n2;
    float alpha = uOpacity * ${BEAM_GAIN.toFixed(2)} * core * along * flow;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`

export function createBeamMaterial(color: string, opacity: number, invert = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uTime: beamClock,
      uInvert: { value: invert ? 1 : 0 },
    },
    vertexShader: BEAM_VERT,
    fragmentShader: BEAM_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })
}