import { useMemo } from 'react'
import * as THREE from 'three'

/**
 * 深空背景幕布（《流浪地球》冷蓝色调）
 * ----------------------------------------------------------------
 * 半径 400 的 BackSide 球壳 + 程序化星云 shader：低饱和深蓝底、一条水平
 * 银河带、两重低频噪声星云团，极暗颗粒抖动防止大面积渐变色带。
 * 只画背景：depthWrite / depthTest 关闭、renderOrder -100、不参与拾取，
 * 给地球场景一个"不是纯黑"的冷色宇宙底，与冰封地球 / 蓝白喷流同色系。
 */
export default function DeepSpaceBackdrop() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float band = exp(-pow((d.y - 0.16) / 0.34, 2.0));
            float n1 = 0.5 + 0.5 * sin(d.x * 3.1 + sin(d.z * 2.3) * 1.7);
            float n2 = 0.5 + 0.5 * sin(d.z * 4.3 + d.y * 2.1 + 1.3);
            float neb = smoothstep(0.38, 1.0, n1 * 0.55 + n2 * 0.5) * band;
            // 注意：场景经 PostFX 合成后做线性→sRGB 输出编码，这里必须用线性空间暗值
            vec3 col = vec3(0.0022, 0.0045, 0.0095);
            col += vec3(0.0060, 0.0140, 0.0300) * band * 0.55;
            col += vec3(0.0100, 0.0260, 0.0500) * neb * 0.55;
            col += vec3(0.0020, 0.0055, 0.0120) * exp(-pow(d.y / 0.95, 2.0));
            float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
            col += (grain - 0.5) * 0.0012;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
        toneMapped: false,
      }),
    [],
  )
  return (
    <mesh material={material} renderOrder={-100} frustumCulled={false} raycast={() => null}>
      <sphereGeometry args={[400, 32, 24]} />
    </mesh>
  )
}