import { useMemo } from 'react'
import * as THREE from 'three'

interface AtmosphereProps {
  radius: number
  scale?: number
  color?: string
  power?: number
  intensity?: number
}

/** Fresnel 大气辉光球壳：边缘亮、中心透明，加法混合（移植自 solar-atlas-react） */
export default function Atmosphere({
  radius,
  scale = 1.18,
  color = '#3fdcff',
  power = 2.6,
  intensity = 1,
}: AtmosphereProps) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(color) },
          uPower: { value: power },
          uIntensity: { value: intensity },
        },
        vertexShader: /* glsl */ `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uPower;
          uniform float uIntensity;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float rim = 1.0 - abs(dot(vNormal, vViewDir));
            rim = pow(clamp(rim, 0.0, 1.0), uPower);
            gl_FragColor = vec4(uColor, rim * uIntensity);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    [color, power, intensity],
  )

  return (
    <mesh material={material} scale={scale}>
      <sphereGeometry args={[radius, 48, 48]} />
    </mesh>
  )
}
