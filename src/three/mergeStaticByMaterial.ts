/**
 * mergeStaticByMaterial —— 把已加载模型里的「静态 Mesh」按材质 + 顶点属性签名分桶合并
 * =====================================================================================
 * 阶段 BU：远景 / 中景 GLB 资产（展品、机库杂项、维修臂…）常由几十个独立小件组成，
 * 每件一次 draw call（再叠加一次阴影 pass）。它们完全静态、无蒙皮、无 morph、无动画，
 * 唯一需要保留的信息是「每个材质桶的合并几何」——
 *
 *   before：beacon 20 mesh / 3 材质 → 3 个桶
 *   after ：3 个桶各 1 mesh + 桶内成员几何按 root 局部坐标烘焙 → 3 draw call
 *
 * 设计约束：
 *  - 纯 three.js 工具（不 import React / DOM），只产出 BufferGeometry / Mesh，供 ModelWrapper 在
 *    onReady 之前调用（onReady 里的月壤尘化 / 材质改写按 mesh 遍历，合并后仍然成立）。
 *  - 只动「可安全合并」的 mesh：跳过 SkinnedMesh / InstancedMesh / morph / 多材质数组 /
 *    drawRange 非全量 / 插值属性 / 负行列式（镜像会翻转绕序）/ userData.noMerge / 不可见。
 *  - 同桶要求：同材质 uuid + 完全一致的属性签名（名字 / itemSize / normalized）+ 同 indexed 标志。
 *  - 单成员桶保持原样（合并没有收益）；mergeGeometries 失败时保留原 mesh 回退。
 *  - 合并出的 mesh 命名为材质名（无名为 'merged-static'）——刻意不引入新的"看起来像发光件"的
 *    词汇，避免影响 applyLunarRegolithDust 的 skip 正则判定。
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export interface MergeStaticOptions {
  /** 桶至少要有多少成员才合并（默认 2 且下限 2） */
  minBucket?: number
}

export interface MergeStaticStats {
  /** 参与评估的静态 mesh 数（root 子树内全部 isMesh） */
  before: number
  /** 合并后静态 mesh 数（合并桶 1 + 单成员桶原样 + 跳过的） */
  after: number
  /** 省掉的 mesh 数 = before - after */
  removed: number
  /** 实际合并出的新 mesh 数（桶数） */
  merged: number
  /** 被跳过（不参与合并）的 mesh 数 */
  skipped: number
}

/** 顶点属性签名：任何一项不同都不能直接 mergeGeometries */
function attrSignature(geo: THREE.BufferGeometry): string {
  const names = Object.keys(geo.attributes).sort()
  let sig = geo.index ? 'idx|' : 'noidx|'
  for (const n of names) {
    const a = geo.attributes[n] as THREE.BufferAttribute
    sig += `${n}:${a.itemSize}:${a.normalized ? 1 : 0};`
  }
  return sig
}

function hasInterleaved(geo: THREE.BufferGeometry): boolean {
  for (const n of Object.keys(geo.attributes)) {
    const a = geo.attributes[n] as unknown as { isInterleavedBufferAttribute?: boolean }
    if (a.isInterleavedBufferAttribute) return true
  }
  return false
}

function hasMorph(geo: THREE.BufferGeometry): boolean {
  for (const arr of Object.values(geo.morphAttributes)) {
    if (arr && arr.length) return true
  }
  return false
}

/**
 * 就地把 root 子树中的静态 mesh 按材质分桶合并。
 * 合并后的 mesh 直接挂在 root 下（几何已烘焙到 root 局部坐标），源 mesh 从各自父节点移除
 * （空 group 保留，不影响引用）。原始 geometry 属于 gltf 缓存，不 dispose；只 dispose 中间克隆。
 */
export function mergeStaticByMaterial(root: THREE.Object3D, opts: MergeStaticOptions = {}): MergeStaticStats {
  const minBucket = Math.max(2, opts.minBucket ?? 2)
  root.updateMatrixWorld(true)
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert()

  const buckets = new Map<string, THREE.Mesh[]>()
  const rels = new Map<THREE.Mesh, THREE.Matrix4>()
  let before = 0
  let skipped = 0

  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    before++
    const flags = mesh as unknown as { isSkinnedMesh?: boolean; isInstancedMesh?: boolean }
    if (flags.isSkinnedMesh || flags.isInstancedMesh) {
      skipped++
      return
    }
    if (mesh.morphTargetInfluences || mesh.morphTargetDictionary || mesh.userData?.noMerge) {
      skipped++
      return
    }
    if (!mesh.visible || mesh.renderOrder !== 0) {
      skipped++
      return
    }
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined
    const geo = mesh.geometry as THREE.BufferGeometry | undefined
    if (!geo || !geo.attributes?.position || Array.isArray(mat) || !mat) {
      skipped++
      return
    }
    if (geo.drawRange && geo.drawRange.count !== Infinity) {
      skipped++
      return
    }
    if (hasMorph(geo) || hasInterleaved(geo)) {
      skipped++
      return
    }
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld)
    if (rel.determinant() < 0) {
      // 负缩放（镜像件）合并后法线/绕序会翻，单独跳过最稳
      skipped++
      return
    }
    const key = `${mat.uuid}|${attrSignature(geo)}`
    const list = buckets.get(key)
    if (list) list.push(mesh)
    else buckets.set(key, [mesh])
    rels.set(mesh, rel)
  })

  let after = skipped
  let mergedCount = 0

  for (const members of buckets.values()) {
    if (members.length < minBucket) {
      after += members.length
      continue
    }
    const geos: THREE.BufferGeometry[] = []
    let cast = false
    let recv = false
    for (const m of members) {
      const g = m.geometry.clone()
      g.applyMatrix4(rels.get(m) as THREE.Matrix4)
      g.clearGroups()
      geos.push(g)
      cast = cast || m.castShadow
      recv = recv || m.receiveShadow
    }
    const mergedGeo = mergeGeometries(geos, false)
    for (const g of geos) g.dispose()
    if (!mergedGeo) {
      // 理论上签名已保证可合；万一底层拒绝，保留原样回退
      after += members.length
      continue
    }
    mergedGeo.computeBoundingBox()
    mergedGeo.computeBoundingSphere()
    const mat = members[0].material as THREE.Material
    const out = new THREE.Mesh(mergedGeo, mat)
    out.name = mat.name || 'merged-static'
    out.castShadow = cast
    out.receiveShadow = recv
    out.userData.mergedFrom = members.length
    for (const m of members) m.removeFromParent()
    root.add(out)
    after += 1
    mergedCount++
  }

  root.updateMatrixWorld(true)
  return { before, after, removed: before - after, merged: mergedCount, skipped }
}