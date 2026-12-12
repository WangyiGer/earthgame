import * as THREE from 'three'
import type { FitInfo } from './FitGroup'

/**
 * 影棚三灯布光（工业实用主义：灯只负责照明，不做彩色氛围）
 * ----------------------------------------------------------------
 * 暖白主光（右上，投影） + 冷白轮廓光（左后，分离背景） + 顶部白柔光，
 * 外加低强度暖色前补与中性台面反光。曝光由 StudioEnvironment 压到 0.86，
 * 这里的光强按「白色陶瓷不过曝」校准；灯光位置/阴影范围随模型拟合尺寸缩放，
 * 保证大模型（土星五号）和小模型（机智号）都有相近的光比与投影质量。
 */
export default function StudioLights({ fit }: { fit: FitInfo | null }) {
  const k = fit ? THREE.MathUtils.clamp(fit.h / 3.0, 0.7, 1.9) : 1
  const shadowR = fit ? Math.max(fit.h, fit.w) * 0.85 + 0.7 : 3.2

  return (
    <>
      <hemisphereLight args={['#9fb2c4', '#0c1216', 0.24]} />
      <ambientLight intensity={0.04} color="#aebfc9" />

      {/* 暖白主光：右上 45°，投影到台面 */}
      <directionalLight
        castShadow
        position={[3.5 * k, 5.6 * k, 4.4 * k]}
        intensity={1.3}
        color="#fff1dc"
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={0.5}
        shadow-camera-far={28 * k}
        shadow-camera-left={-shadowR}
        shadow-camera-right={shadowR}
        shadow-camera-top={shadowR}
        shadow-camera-bottom={-shadowR}
        shadow-bias={-0.00035}
        shadow-normalBias={0.02}
      />

      {/* 冷白轮廓光：左后，勾出装甲边缘 */}
      <directionalLight position={[-4.8 * k, 3.6 * k, -4.4 * k]} intensity={1.5} color="#cfe2ee" />

      {/* 顶部白柔光：勾金属/玻璃高光 */}
      <directionalLight position={[0.4 * k, 6.8 * k, 1.4 * k]} intensity={0.24} color="#eef4f8" />

      {/* 暖色前补（低强度，避免正面死黑） */}
      <pointLight position={[-2.8 * k, 1.6 * k, 3.0 * k]} intensity={2.5 * k} distance={11 * k} decay={2} color="#ffd9a0" />

      {/* 台面反光：从下往上补中性轮廓 */}
      <pointLight position={[1.6 * k, 0.9, -1.8 * k]} intensity={2.0 * k} distance={8 * k} decay={2} color="#a8bcc8" />
    </>
  )
}
