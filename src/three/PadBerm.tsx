/**
 * PadBerm —— 降落场坪收边土坡
 * =================================================================
 * 原文件丢失。LunaScene 的注释给出了全部参数，本版按参数重建：
 * 「内 r27.5 / 脊 r30.2 / 外 r35，内趾压进地面 5cm、脊高 0.5m、6 处推刀缺口，
 *   顶点 y 以 heightAt 为基准，raycast 关闭，+1 draw call」。
 *
 * 截面是「趾 - 脊 - 外」三环两带：内带是推土机推起的斜坡，外带是自然落坡。
 * 缺口用 6 段 9° 的余弦窗把脊高压回地面，读起来像铲刀没推满。
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { heightAt } from './terrainMath'

const R_TOE = 27.5
const R_CREST = 30.2
const R_OUT = 35
const SEGS = 108
const TOE_DROP = 0.05
const CREST_H = 0.5
const NOTCHES = 6
const NOTCH_HALF = (9 * Math.PI) / 180

export default function PadBerm() {
  const geometry = useMemo(() => {
    const positions: number[] = []
    const colors: number[] = []
    const indices: number[] = []
    const toeColor = new THREE.Color('#736c60')
    const crestColor = new THREE.Color('#9a9284')

    const notch = (a: number): number => {
      // 6 个均布缺口：落在缺口中心时返回 0（脊被压平），离开缺口返回 1
      let k = 0
      for (let i = 0; i < NOTCHES; i++) {
        const center = (i / NOTCHES) * Math.PI * 2 + 0.35
        let d = Math.abs(((a - center + Math.PI) % (Math.PI * 2)) - Math.PI)
        d = Math.abs(d)
        if (d < NOTCH_HALF) {
          k = Math.max(k, 0.5 - 0.5 * Math.cos((d / NOTCH_HALF) * Math.PI))
        }
      }
      return k > 0 ? 1 - k : 1
    }

    const row = (radius: number, yOf: (x: number, z: number, a: number) => number) => {
      for (let s = 0; s < SEGS; s++) {
        const a = (s / SEGS) * Math.PI * 2
        const x = Math.cos(a) * radius
        const z = Math.sin(a) * radius
        positions.push(x, yOf(x, z, a), z)
      }
    }

    row(R_TOE, (x, z) => heightAt(x, z) - TOE_DROP)
    row(R_CREST, (x, z, a) => heightAt(x, z) + CREST_H * notch(a) - 0.02)
    row(R_OUT, (x, z) => heightAt(x, z))

    // 三环各自颜色：趾部暗、脊部亮（受光面）
    for (let i = 0; i < SEGS; i++) {
      const t = toeColor.clone().lerp(crestColor, 0.45)
      colors.push(t.r, t.g, t.b)
    }
    for (let i = 0; i < SEGS; i++) {
      colors.push(crestColor.r, crestColor.g, crestColor.b)
    }
    for (let i = 0; i < SEGS; i++) {
      const t = crestColor.clone().lerp(toeColor, 0.6)
      colors.push(t.r, t.g, t.b)
    }

    for (let s = 0; s < SEGS; s++) {
      const n = (s + 1) % SEGS
      const a0 = s
      const a1 = n
      const b0 = SEGS + s
      const b1 = SEGS + n
      const c0 = SEGS * 2 + s
      const c1 = SEGS * 2 + n
      indices.push(a0, b0, a1, a1, b0, b1)
      indices.push(b0, c0, b1, b1, c0, c1)
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }, [])

  return (
    <mesh geometry={geometry} receiveShadow castShadow raycast={() => null} frustumCulled>
      <meshStandardMaterial vertexColors roughness={1} metalness={0} />
    </mesh>
  )
}
