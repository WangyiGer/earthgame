import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'

/**
 * §196 B2 · 尺度契约探针（docs/尺度契约-v1.md §4）
 * ================================================================
 * window.__angleProbe(targetName?)：
 *   距离 = 相机到目标包围球中心；半径 = 目标包围球半径（游戏单位）；
 *   张角 = 2·arcsin(min(1, r/d))（度）。
 * 契约判据 S-1：站内舷窗地球（station-window-earth）张角 57.6° ± 20%
 * → 46.1°–69.2°（轨道摆动包络 49.8°–68.6°）。
 *
 * URL ?scaleProbe 时左上角显示实时读数（距离/张角，200ms 低频刷新）。
 * 无 URL 参数时仅注册探针（一个 window 属性），无渲染开销。
 */
export default function ScaleProbe() {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)

  useEffect(() => {
    const w = window as unknown as {
      __angleProbe?: (name?: string) => Record<string, unknown>
      __scaleOverlay?: { target: string | null }
    }
    w.__scaleOverlay = { target: null }
    w.__angleProbe = (name = 'station-window-earth') => {
      const target = scene.getObjectByName(name)
      if (!target) return { found: false, name }
      target.updateWorldMatrix(true, false)
      const sphere = new THREE.Box3().setFromObject(target).getBoundingSphere(new THREE.Sphere())
      const center = sphere.center.clone()
      if (!(camera instanceof THREE.PerspectiveCamera)) {
        return { found: false, name, note: 'camera not perspective' }
      }
      const d = camera.position.distanceTo(center)
      const r = sphere.radius
      const angleDeg = d > r ? (2 * Math.asin(Math.min(1, r / d)) * 180) / Math.PI : 180
      return {
        found: true,
        name,
        distanceUnits: +d.toFixed(3),
        radiusUnits: +r.toFixed(3),
        angleDeg: +angleDeg.toFixed(2),
        fov: +camera.fov.toFixed(1),
        worldCenter: center.toArray().map((v) => +v.toFixed(2)),
      }
    }
    return () => {
      delete w.__angleProbe
      delete w.__scaleOverlay
    }
  }, [camera, scene])

  const overlay = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('scaleProbe')
  if (!overlay) return null
  return <ScaleOverlay />
}

/** 实时读数叠加层：URL ?scaleProbe 时显示（200ms 低频刷新，不逐帧 setState） */
function ScaleOverlay() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const iv = window.setInterval(() => {
      const el = ref.current
      if (!el) return
      const w = window as unknown as { __angleProbe?: (n?: string) => Record<string, unknown>; __scaleOverlay?: { target: string | null } }
      const name = w.__scaleOverlay?.target ?? undefined
      const r = w.__angleProbe ? (w.__angleProbe(name) as { found?: boolean; name?: string; distanceUnits?: number; radiusUnits?: number; angleDeg?: number }) : null
      el.textContent =
        r && r.found
          ? `${r.name} · d=${r.distanceUnits}u · r=${r.radiusUnits}u · 张角 ${r.angleDeg}°`
          : `探针未找到目标 ${name ?? ''}`
    }, 200)
    return () => window.clearInterval(iv)
  }, [])
  return (
    <div
      ref={ref}
      className="pointer-events-none fixed left-2 top-1/3 z-[80] rounded bg-black/55 px-2 py-1 font-mono-num text-[10px] text-[#7fe9ff]"
    />
  )
}
