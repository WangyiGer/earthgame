import { useMemo } from 'react'
import * as THREE from 'three'
import { SHARED_SUN_DIR } from './earthDayNight'

/**
 * 地球大气辉光（双壳 · 受太阳方位调制）
 * ----------------------------------------------------------------
 * 旧版 Atmosphere 只用「视线边缘 Fresnel」，任何方向都是同一圈青色，
 * 在宏观机位下像描边贴纸。这里保留背面加法辉光，但把太阳方位带进
 * 片元：昼侧偏冷蓝、晨昏线偏暖橙、夜侧收暗，并叠一层更宽的外辉。
 *
 * 只服务地球正式场景；月面天空的 EarthSky 继续用轻量 Atmosphere，
 * 避免两套光照层语义互相污染。
 */
export default function EarthAtmosphere({
  radius,
  scale = 1.12,
}: {
  radius: number
  scale?: number
}) {
  const material = useMemo(() => {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uDayColor: { value: new THREE.Color('#79d9ff') },
        uNightColor: { value: new THREE.Color('#1e4f8e') },
        uTermColor: { value: new THREE.Color('#ff9a4e') },
        uSunDir: { value: SHARED_SUN_DIR },
        uPower: { value: 2.7 },
        uIntensity: { value: 1.18 },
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
          // 轮廓边缘：背面球壳在圆盘中心 dot≈-1、边缘 dot≈0
          float rim = 1.0 - abs(dot(vWorldNormal, vViewDir));
          rim = pow(clamp(rim, 0.0, 1.0), uPower);

          // 太阳方位：昼侧 1 → 晨昏线 0 → 夜侧 -1
          float sunSide = dot(vWorldNormal, uSunDir);
          float day = smoothstep(-0.28, 0.55, sunSide);
          float term = pow(1.0 - abs(sunSide), 7.0);

          vec3 col = mix(uNightColor, uDayColor, day);
          col = mix(col, uTermColor, term * 0.55);

          // 夜侧只留一圈很淡的冷蓝，昼侧给足散射
          float alpha = rim * uIntensity * mix(0.52, 1.0, day);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false,
    })
    return mat
  }, [])

  return (
    <group name="earth-atmosphere">
      {/* 内层：贴着地表的一圈冷蓝散射 */}
      <mesh material={material} scale={scale} raycast={() => null}>
        <sphereGeometry args={[radius, 72, 48]} />
      </mesh>
      {/* 外层：更宽更淡的日冕/散射晕，给地球轮廓一点空气感 */}
      <mesh material={material} scale={scale * 1.06} raycast={() => null}>
        <sphereGeometry args={[radius, 64, 40]} />
      </mesh>
    </group>
  )
}
