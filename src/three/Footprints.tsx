/**
 * Footprints —— 月壤靴印（单 InstancedMesh 环形队列）
 * =================================================================
 * 原文件丢失。原实现是 §288「M3 月壤三级细节」：行走留痕、贴坡面、避铺装。
 * 本版按这三点重建：
 *   - 数据源用已有的 walkPoseBus（120 ms 节流、相机世界位姿），不新增总线；
 *   - 每走 0.45 m 落一只靴印，左右脚横向偏移 ±0.11 m，朝向取行走方向；
 *   - 用 heightAt 的有限差分求坡面法线，把印子贴到坡上而不是水平插进坡里；
 *   - 落月场坪半径 29 m 内不落印（铺装/压痕层已有自己的细节），试验块矩形内也不落。
 * 队列固定 180 只，写满覆盖最旧的一只 —— 不引 per-instance 透明度，
 * 避免为一次装饰再加一套 shader；180 只 ≈ 100 m 行走，肉眼不会察觉回收。
 */
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { heightAt } from './terrainMath'
import { DIG_SITE_BOUNDS } from './digSite'
import { walkPoseBus } from '../lib/walkPoseBus'

const MAX_PRINTS = 180
const STEP = 0.45
const PAD_CLEAR = 29
const PRINT_W = 0.17
const PRINT_L = 0.32

/** 靴底 alpha：后跟一块 + 前掌两块，中间留腰 */
function bootAlphaTexture(): THREE.Texture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, 64, 128)
    ctx.fillStyle = '#fff'
    // 前掌
    ctx.beginPath()
    ctx.ellipse(32, 36, 20, 28, 0, 0, Math.PI * 2)
    ctx.fill()
    // 后跟
    ctx.beginPath()
    ctx.ellipse(32, 104, 16, 18, 0, 0, Math.PI * 2)
    ctx.fill()
    // 横向踏纹（挖掉几条，读出"齿"）
    ctx.fillStyle = '#000'
    for (let y = 20; y < 120; y += 12) {
      ctx.fillRect(10, y, 44, 3)
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.NoColorSpace
  return tex
}

/** 坡面法线：中心差分，步长 0.35 m */
function surfaceNormal(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  const e = 0.35
  const dx = heightAt(x + e, z) - heightAt(x - e, z)
  const dz = heightAt(x, z + e) - heightAt(x, z - e)
  return out.set(-dx, 2 * e, -dz).normalize()
}

export default function Footprints() {
  const alphaMap = useMemo(() => bootAlphaTexture(), [])
  const mesh = useMemo(() => {
    const geo = new THREE.PlaneGeometry(PRINT_W, PRINT_L)
    // 平面默认朝 +Z；绕 X 转 -90° 后朝 +Y，UV 的"脚尖"落到 -Z
    geo.rotateX(-Math.PI / 2)
    const mat = new THREE.MeshStandardMaterial({
      color: '#8d8577',
      alphaMap,
      transparent: true,
      opacity: 0.72,
      roughness: 1,
      metalness: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    })
    const m = new THREE.InstancedMesh(geo, mat, MAX_PRINTS)
    m.count = MAX_PRINTS
    m.frustumCulled = false
    m.raycast = () => {}
    // 未使用的实例先塞到地下，避免首帧在原点出现一坨
    const hide = new THREE.Matrix4().makeTranslation(0, -9999, 0)
    for (let i = 0; i < MAX_PRINTS; i++) m.setMatrixAt(i, hide)
    m.instanceMatrix.needsUpdate = true
    return m
  }, [alphaMap])

  const cursor = useRef(0)
  const lastX = useRef<number | null>(null)
  const lastZ = useRef<number | null>(null)
  const foot = useRef(0)

  useEffect(
    () => () => {
      mesh.geometry.dispose()
      const mat = mesh.material as THREE.MeshStandardMaterial
      mat.dispose()
      alphaMap.dispose()
      mesh.dispose()
    },
    [mesh, alphaMap],
  )

  useEffect(() => {
    const normal = new THREE.Vector3()
    const q = new THREE.Quaternion()
    const qYaw = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const pos = new THREE.Vector3()
    const scale = new THREE.Vector3(1, 1, 1)
    const m4 = new THREE.Matrix4()

    const place = (x: number, z: number, yaw: number) => {
      if (Math.hypot(x, z) < PAD_CLEAR) return
      const b = DIG_SITE_BOUNDS
      if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return
      surfaceNormal(x, z, normal)
      q.setFromUnitVectors(up, normal)
      qYaw.setFromAxisAngle(up, yaw)
      q.multiply(qYaw)
      pos.set(x, heightAt(x, z) + 0.012, z)
      // 左右脚横向偏移
      foot.current = (foot.current + 1) % 2
      const side = foot.current === 0 ? 0.11 : -0.11
      pos.x += Math.cos(yaw) * side
      pos.z -= Math.sin(yaw) * side
      m4.compose(pos, q, scale)
      mesh.setMatrixAt(cursor.current, m4)
      mesh.instanceMatrix.needsUpdate = true
      cursor.current = (cursor.current + 1) % MAX_PRINTS
    }

    const unsub = walkPoseBus.subscribe(() => {
      const pose = walkPoseBus.getSnapshot()
      if (!pose) {
        lastX.current = null
        lastZ.current = null
        return
      }
      const yaw = Math.atan2(pose.forwardX, pose.forwardZ)
      if (lastX.current === null || lastZ.current === null) {
        lastX.current = pose.x
        lastZ.current = pose.z
        return
      }
      const dx = pose.x - lastX.current
      const dz = pose.z - lastZ.current
      const dist = Math.hypot(dx, dz)
      if (dist < STEP) {
        return
      }
      // 120 ms 内的位移可能跨过多个步长，按步长插值补齐（快走不留断痕）
      const steps = Math.min(6, Math.floor(dist / STEP))
      for (let s = 1; s <= steps; s++) {
        const t = s * STEP / dist
        place(lastX.current + dx * t, lastZ.current + dz * t, yaw)
      }
      lastX.current = pose.x
      lastZ.current = pose.z
    })

    return () => {
      unsub()
    }
  }, [mesh])

  return <primitive object={mesh} />
}
