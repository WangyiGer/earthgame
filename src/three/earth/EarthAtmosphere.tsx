import { useMemo } from 'react'
import * as THREE from 'three'
import { SHARED_SUN_DIR } from './earthDayNight'

/**
 * 地球大气辉光（双壳 · 受太阳方位调制）
 * ----------------------------------------------------------------
 * 电影《流浪地球》的太空地球只有一圈极薄的冷蓝散射边：
 * 昼侧稍亮、晨昏线带一点暖橙、夜侧几乎消失。
 * 旧版两层同材质加法壳强度相同，叠出来像霓虹描边；现在：
 *   · 内层：贴近地表的窄冷蓝 rim（功率高、半径收窄）；
 *   · 外层：更宽但极淡的散射晕（强度约为内层 1/4）；
 *   · 夜侧 alpha 压到 0.05 以下，避免整圈发光环。
 *
 * 只服务地球正式场景；月面天空的 EarthSky 继续用轻量 Atmosphere。
 */
export default function EarthAtmosphere({
  radius,
  scale = 1.045,
}: {
  radius: number
  scale?: number
}) {
  const { inner, outer } = useMemo(() => {
    const make = (uPower: number, uIntensity: number) =>
      new THREE.ShaderMaterial({
        uniforms: {
          uDayColor: { value: new THREE.Color('#78c4ff') },
          uNightColor: { value: new THREE.Color('#15305c') },
          uTermColor: { value: new THREE.Color('#ffad6a') },
          uSunDir: { value: SHARED_SUN_DIR },
          uPower: { value: uPower },
          uIntensity: { value: uIntensity },
        },
        vertexShader: /* glsl */ `
          varying vec3 vWorldNormal;
          varying vec3 vViewDir;

          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            vec4 mv = viewMatrix * worldPos;
            vViewDir = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uDayColor;
          uniform vec3 uNightColor;
          uniform vec3 uTermColor;
          uniform vec3 uSunDir;
          uniform float uPower;
          uniform float uIntensity;

          varying vec3 vWorldNormal;
          varying vec3 vViewDir;

          void main() {
            // 背面球壳：圆盘中心 dot≈-1、边缘 dot≈0 → 只有轮廓边有 rim
            float rim = 1.0 - abs(dot(vWorldNormal, vViewDir));
            rim = pow(clamp(rim, 0.0, 1.0), uPower);

            // 太阳方位：昼侧 1 → 晨昏线 0 → 夜侧 -1
            float sunSide = dot(vWorldNormal, uSunDir);
            float day = smoothstep(-0.34, 0.38, sunSide);
            float term = pow(1.0 - abs(sunSide), 9.0);

            vec3 col = mix(uNightColor, uDayColor, day);
            col = mix(col, uTermColor, term * 0.42);

            // 夜侧几乎不留辉光：电影里地球暗面直接沉入深空
            float alpha = rim * uIntensity * mix(0.05, 1.0, day);
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        depthWrite: false,
        toneMapped: false,
      })
    return { inner: make(3.6, 0.76), outer: make(2.1, 0.15) }
  }, [])

  return (
    <group name="earth-atmosphere">
      {/* 内层：贴近地表的窄冷蓝散射 */}
      <mesh material={inner} scale={scale} raycast={() => null}>
        <sphereGeometry args={[radius, 72, 48]} />
      </mesh>
      {/* 外层：更宽更淡的散射晕，只给轮廓一点空气感 */}
      <mesh material={outer} scale={scale * 1.035} raycast={() => null}>
        <sphereGeometry args={[radius, 64, 40]} />
      </mesh>
    </group>
  )
}