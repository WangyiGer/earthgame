/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'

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

/** 投影暂存（避免每帧分配） */
const sunProjected = new THREE.Vector3()

/**
 * 纯 DOM 日冕光斑（原 drei `<Html center>` 的等价实现，不建 React 根）
 * ----------------------------------------------------------------
 * 之前用 drei `<Html center zIndexRange={[30,10]}>` 把 120px 的 DOM 光斑挂到太阳世界坐标。
 * 但 drei 的 Html 会在内部 `createRoot(el)`，卸载 / effect 重跑时同步 `root.unmount()`：
 * React 19 下在地球视图卸载或返回轨道时偶发
 * 「Attempted to synchronously unmount a root while React was already rendering」控制台报错
 * （阶段 CG 全链路实测命中，违反 dev 控制台 0 error 门禁）。
 * 现在改为原生 DOM 节点 + useFrame 逐帧投影定位：与 drei 同一套算法
 * （世界点 project(camera) → CSS 像素 → translate3d），视觉与层级等价，但不再创建 React 根。
 */
function SunCoronaDom({ size: px = 120 }: { size?: number }) {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const elRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const host = gl.domElement.parentNode
    if (!(host instanceof HTMLElement)) return
    const el = document.createElement('div')
    el.setAttribute('aria-hidden', 'true')
    el.dataset.testid = 'earth-sun-disc'
    el.style.cssText = [
      'position:absolute',
      'top:0',
      'left:0',
      'z-index:15',
      'pointer-events:none',
      `width:${px}px`,
      `height:${px}px`,
      `margin-left:${-px / 2}px`,
      `margin-top:${-px / 2}px`,
      'border-radius:50%',
      'background:radial-gradient(circle, #fffef8 0%, #ffe9b0 10%, #ffc25e 24%, #ff8a2f 38%, rgba(255,116,28,0.42) 55%, rgba(255,96,18,0.12) 68%, transparent 76%)',
      'filter:blur(0.4px)',
      'box-shadow:0 0 58px 26px rgba(255,150,62,0.34)',
      'will-change:transform',
    ].join(';')
    host.appendChild(el)
    elRef.current = el
    return () => {
      elRef.current = null
      el.remove()
    }
  }, [gl, px])

  useFrame(() => {
    const el = elRef.current
    if (!el) return
    camera.updateMatrixWorld()
    sunProjected.set(SUN_POSITION[0], SUN_POSITION[1], SUN_POSITION[2]).project(camera)
    // 透视投影下 z > 1 = 在相机身后（与 drei isObjectBehindCamera 等价）
    const behind = sunProjected.z > 1
    el.style.display = behind ? 'none' : 'block'
    const x = (sunProjected.x * 0.5 + 0.5) * size.width
    const y = (-sunProjected.y * 0.5 + 0.5) * size.height
    el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`
  })
  return null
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
      <SunCoronaDom />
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
