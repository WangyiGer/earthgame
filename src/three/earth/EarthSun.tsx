import { useMemo } from 'react'
import * as THREE from 'three'
import { Html } from '@react-three/drei'

/**
 * 地球正式场景 · 可见太阳
 * ----------------------------------------------------------------
 * 旧场景只有跟随相机的方向光，画面里没有太阳本体，地球像被一盏看不见的灯照亮。
 * 这里补一个固定在世界空间的太阳：核心 + 内冕 + 外冕三层 additive sprite，
 * 港区第一人称默认机位看向 -Z 时落在左上开阔天空，不需要后期 bloom。
 *
 * 注意：太阳位置与主方向光的「跟随相机补光」是两套职责：
 * - 本组件负责“看见太阳”；
 * - EarthScene 的 sunLight 从该方向补一层暖色边缘光，主方向光继续保证昼面可读。
 */
export const SUN_POSITION: [number, number, number] = [-282, 157, -292]

function makeSunTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
  g.addColorStop(0, 'rgba(255,255,252,1)')
  g.addColorStop(0.09, 'rgba(255,252,232,1)')
  g.addColorStop(0.2, 'rgba(255,229,157,0.98)')
  g.addColorStop(0.36, 'rgba(255,186,92,0.72)')
  g.addColorStop(0.6, 'rgba(255,143,52,0.26)')
  g.addColorStop(0.82, 'rgba(255,112,34,0.07)')
  g.addColorStop(1, 'rgba(255,96,24,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  return tex
}

export default function EarthSun() {
  const texture = useMemo(makeSunTexture, [])
  // 日面核心保持纯白；天空着色器负责暖色日冕，实体球负责一个稳定的白色盘面
  const sunCoreColor = useMemo(() => new THREE.Color('#fff6d6'), [])
  if (!texture) return null

  return (
    <group name="earth-sun" position={SUN_POSITION}>
      {/* 纯 DOM 日冕：作为 3D 日面的最后兜底，保证无论后处理/深度如何组合，
          天空里都有一个可读的太阳。pointer-events 关闭，不参与交互。 */}
      <Html position={[0, 0, 0]} center zIndexRange={[30, 10]} style={{ pointerEvents: 'none' }}>
        <div
          aria-hidden
          data-testid="earth-sun-disc"
          style={{
            width: 120,
            height: 120,
            borderRadius: '50%',
            background:
              'radial-gradient(circle, #fffef8 0%, #ffe9b0 10%, #ffc25e 24%, #ff8a2f 38%, rgba(255,116,28,0.42) 55%, rgba(255,96,18,0.12) 68%, transparent 76%)',
            filter: 'blur(0.4px)',
            boxShadow: '0 0 58px 26px rgba(255,150,62,0.34)',
          }}
        />
      </Html>
      {/* 实体日面：作为最后绘制的天空层，确保任何后处理/深度组合下都读得出来 */}
      <mesh raycast={() => null} renderOrder={3}>
        <sphereGeometry args={[6.4, 32, 24]} />
        <meshBasicMaterial color={sunCoreColor} toneMapped={false} fog={false} depthWrite={false} depthTest={false} />
      </mesh>
      {/* 外冕：大面积暖橙光晕，负责在深色星空里兜住太阳 */}
      <sprite scale={[44, 44, 1]} raycast={() => null}>
        <spriteMaterial
          map={texture}
          color="#ff9a52"
          transparent
          opacity={0.38}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          depthTest={false}
          fog={false}
          toneMapped={false}
        />
      </sprite>
      {/* 内冕：收紧到黄白色，模拟日面边缘的强光 */}
      <sprite scale={[20, 20, 1]} raycast={() => null}>
        <spriteMaterial
          map={texture}
          color="#ffe1a6"
          transparent
          opacity={0.9}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          depthTest={false}
          fog={false}
          toneMapped={false}
        />
      </sprite>
      {/* 日面核心：纯白过曝，任何角度都能读出“太阳”而不是一颗星 */}
      <sprite scale={[8, 8, 1]} raycast={() => null}>
        <spriteMaterial
          map={texture}
          color="#fffdf4"
          transparent
          opacity={1}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          depthTest={false}
          fog={false}
          toneMapped={false}
        />
      </sprite>
    </group>
  )
}
