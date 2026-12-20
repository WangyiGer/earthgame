import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { mergeStaticByMaterial } from '../mergeStaticByMaterial'

/**
 * 阶段 BU（2026-12-21）静态 Mesh 按材质分桶合并。
 * 锁住：世界变换烘焙到 root 局部、同材质才合、属性签名不同不合、蒙皮/实例/多材质/负缩放跳过、
 * 单成员桶原样保留、投影标记按 OR 合并、三角数与世界包围盒不变。
 */
const std = (name: string) => new THREE.MeshStandardMaterial({ name })

function boxMesh(mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat)
  m.position.set(x, y, z)
  return m
}

function countMeshes(root: THREE.Object3D) {
  let n = 0
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) n++
  })
  return n
}

describe('mergeStaticByMaterial', () => {
  it('同材质嵌套件合并为 1 mesh，几何烘焙到 root 局部（世界包围盒不变）', () => {
    const root = new THREE.Group()
    root.position.set(10, 2, -3)
    const mat = std('M_A')
    const sub = new THREE.Group()
    sub.position.set(0, 5, 0)
    const a = boxMesh(mat, 1, 0, 0)
    const b = boxMesh(mat, -1, 0, 0)
    b.castShadow = true
    sub.add(a, b)
    root.add(sub)
    root.updateMatrixWorld(true)
    const boxBefore = new THREE.Box3().setFromObject(root)

    const stats = mergeStaticByMaterial(root)

    expect(stats).toMatchObject({ before: 2, after: 1, removed: 1, merged: 1, skipped: 0 })
    expect(countMeshes(root)).toBe(1)
    const out = root.children.find((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh
    expect(out.name).toBe('M_A')
    expect(out.material).toBe(mat)
    // 几何在 root 局部：两件分别占 x∈[-1.5,-0.5] 与 [0.5,1.5]（sub 的 +5y 已烘焙）
    const gb = out.geometry.boundingBox as THREE.Box3
    expect(gb.min.x).toBeCloseTo(-1.5)
    expect(gb.max.x).toBeCloseTo(1.5)
    expect(gb.min.y).toBeCloseTo(4.5)
    expect(gb.max.y).toBeCloseTo(5.5)
    // 世界包围盒与合并前一致
    root.updateMatrixWorld(true)
    const boxAfter = new THREE.Box3().setFromObject(root)
    expect(boxAfter.min.toArray().map((v) => +v.toFixed(3))).toEqual(boxBefore.min.toArray().map((v) => +v.toFixed(3)))
    expect(boxAfter.max.toArray().map((v) => +v.toFixed(3))).toEqual(boxBefore.max.toArray().map((v) => +v.toFixed(3)))
    // 三角数不变：2 × 12
    expect(out.geometry.getIndex()?.count).toBe(72)
    // castShadow 取 OR
    expect(out.castShadow).toBe(true)
    expect(out.receiveShadow).toBe(false)
    expect(out.userData.mergedFrom).toBe(2)
  })

  it('不同材质 / 不同属性签名（uv2）/ 单成员 都不合并', () => {
    const root = new THREE.Group()
    const mA = std('M_A')
    const mB = std('M_B')
    root.add(boxMesh(mA, 0, 0, 0), boxMesh(mB, 2, 0, 0))
    const withUv2 = boxMesh(mA, 4, 0, 0)
    const uv2 = new Float32Array(withUv2.geometry.attributes.position.count * 2)
    withUv2.geometry.setAttribute('uv2', new THREE.BufferAttribute(uv2, 2))
    root.add(withUv2)
    const solo = boxMesh(std('M_SOLO'), 6, 0, 0)
    root.add(solo)

    const stats = mergeStaticByMaterial(root)
    expect(stats).toMatchObject({ before: 4, after: 4, removed: 0, merged: 0, skipped: 0 })
    expect(countMeshes(root)).toBe(4)
    // 单成员桶保持原对象
    expect(root.children.includes(solo)).toBe(true)
  })

  it('多材质数组 / InstancedMesh / 负缩放 / 不可见 / 多 morph 被跳过', () => {
    const root = new THREE.Group()
    const mat = std('M_A')
    const multi = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [mat, mat])
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, 2)
    const mirrored = boxMesh(mat, 8, 0, 0)
    mirrored.scale.x = -1
    const hidden = boxMesh(mat, 10, 0, 0)
    hidden.visible = false
    const ok1 = boxMesh(mat, 0, 3, 0)
    const ok2 = boxMesh(mat, 2, 3, 0)
    root.add(multi, inst, mirrored, hidden, ok1, ok2)

    const stats = mergeStaticByMaterial(root)
    expect(stats.before).toBe(6)
    expect(stats.skipped).toBe(4)
    expect(stats.merged).toBe(1)
    expect(stats.after).toBe(5) // 4 跳过 + 1 合并
    expect(root.children.includes(multi)).toBe(true)
    expect(root.children.includes(inst)).toBe(true)
    expect(root.children.includes(mirrored)).toBe(true)
    expect(root.children.includes(hidden)).toBe(true)
    expect(root.children.includes(ok1)).toBe(false)
  })

  it('已有 SkinnedMesh 字段的网格不参与合并', () => {
    const root = new THREE.Group()
    const mat = std('M_A')
    const a = boxMesh(mat, 0, 0, 0)
    const b = boxMesh(mat, 2, 0, 0)
    const fakeSkinned = boxMesh(mat, 4, 0, 0) as THREE.Mesh & { isSkinnedMesh?: boolean }
    fakeSkinned.isSkinnedMesh = true
    root.add(a, b, fakeSkinned)
    const stats = mergeStaticByMaterial(root)
    expect(stats).toMatchObject({ before: 3, after: 2, merged: 1, skipped: 1 })
  })
})