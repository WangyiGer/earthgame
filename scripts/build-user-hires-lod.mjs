#!/usr/bin/env node
// 阶段 BS：重新生成「远景低模代理」public/models/user-hires-lod/u0x.glb
//
// 背景：旧低模 = 高模（150–199 万面）simplify ratio 0.07 的产物，每座仍 3.4–13.9 万面；
//       但低模只在远距离出现（档案馆 ≥26 m、建筑级高模 ≥34–36 m、极地前哨 ≥34 m），
//       在屏幕上通常只有 100–300 px 高，旧 proxy 与高模几乎同样重（7 座合计 73 万面，
//       且全部 castShadow → 主 pass + 阴影 pass 约 146 万三角形，占第一人称视角渲染量 ~65%）。
//
// 管线：读高模 → 清 NORMAL/TEXCOORD/贴图（OBJ 拆点需先清属性才能 weld）→ dedup + weld(0)
//       → meshoptimizer simplify(ratio, error) → 折痕角法线（默认 40°；--flat 退回逐面法线）
//       → prune → KHR_draco_mesh_compression 写出。材质沿用现有低模的纯色参数（无贴图）。
//
// 用法：
//   node scripts/build-user-hires-lod.mjs                      # 全部 7 座 → public/models/user-hires-lod
//   node scripts/build-user-hires-lod.mjs --ratio=0.015 --error=0.01
//   node scripts/build-user-hires-lod.mjs --only=u01 --out=.tmp/lod-cand --suffix=-r015
//   node scripts/build-user-hires-lod.mjs --flat              # 逐面平面法线（旧口径对照）
import { mkdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions'
import { dedup, weld, simplify, prune } from '@gltf-transform/functions'
import draco3d from 'draco3d'
import { MeshoptSimplifier } from 'meshoptimizer'
import * as THREE from 'three'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const ROOT = path.resolve(import.meta.dirname, '..')
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/)
    return m ? [m[1], m[2] ?? true] : [a, true]
  }),
)
const RATIO = args.ratio !== undefined ? Number(args.ratio) : 0.015
const ERROR = args.error !== undefined ? Number(args.error) : 0.01
const ONLY = typeof args.only === 'string' ? args.only.split(',') : null
const OUT_DIR = path.resolve(ROOT, typeof args.out === 'string' ? args.out : 'public/models/user-hires-lod')
const SUFFIX = typeof args.suffix === 'string' ? args.suffix : ''
const FLAT = Boolean(args.flat)
const CREASE_DEG = args.crease !== undefined ? Number(args.crease) : 40
const SRC_DIR = path.join(ROOT, 'public/models/user-hires')
const REF_DIR = path.join(ROOT, 'public/models/user-hires-lod')
const IDS = ONLY ?? ['u01', 'u02', 'u03', 'u04', 'u05', 'u06', 'u07']
const DEFAULT_MAT = { color: [0.48, 0.51, 0.54, 1], metal: 0.18, rough: 0.78 }

await MeshoptSimplifier.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(),
  'draco3d.encoder': await draco3d.createEncoderModule(),
})

function readMaterialRef(id) {
  const f = path.join(REF_DIR, `${id}.glb`)
  if (!existsSync(f)) return { ...DEFAULT_MAT }
  // 同步读取太麻烦（NodeIO 是异步），在 main 里预读
  return null
}

async function loadRefMaterial(id) {
  const f = path.join(REF_DIR, `${id}.glb`)
  if (!existsSync(f)) return { ...DEFAULT_MAT }
  try {
    const d = await io.read(f)
    const m = d.getRoot().listMaterials()[0]
    const c = m?.getBaseColorFactor() ?? DEFAULT_MAT.color
    return { color: c.slice(0, 4), metal: m?.getMetallicFactor() ?? DEFAULT_MAT.metal, rough: m?.getRoughnessFactor() ?? DEFAULT_MAT.rough }
  } catch {
    return { ...DEFAULT_MAT }
  }
}

/** 把折痕角法线写回 primitive：位置/法线非索引化（与旧口径 unweld 后顶点数一致） */
function applyCreasedNormals(doc, prim, creaseDeg) {
  const pos = prim.getAttribute('POSITION').getArray()
  const idxArr = prim.getIndices().getArray()
  const idx = idxArr instanceof Uint32Array ? idxArr : Uint32Array.from(idxArr)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3))
  geo.setIndex(new THREE.BufferAttribute(idx, 1))
  const creased = toCreasedNormals(geo, THREE.MathUtils.degToRad(creaseDeg))
  const outPos = creased.getAttribute('position').array
  const outNrm = creased.getAttribute('normal').array
  geo.dispose()
  creased.dispose()
  const oldPos = prim.getAttribute('POSITION')
  for (const sem of prim.listSemantics()) prim.setAttribute(sem, null)
  prim.setIndices(null)
  const p = doc.createAccessor().setType('VEC3').setArray(new Float32Array(outPos))
  const n = doc.createAccessor().setType('VEC3').setArray(new Float32Array(outNrm))
  prim.setAttribute('POSITION', p).setAttribute('NORMAL', n)
  oldPos.dispose()
  return { verts: p.getCount(), tris: p.getCount() / 3 }
}

/** 平面法线（旧口径）：逐面法线 + 非索引化 */
function applyFlatNormals(doc, prim) {
  const pos = prim.getAttribute('POSITION').getArray()
  const idxArr = prim.getIndices().getArray()
  const idx = idxArr instanceof Uint32Array ? idxArr : Uint32Array.from(idxArr)
  const triCount = idx.length / 3
  const outPos = new Float32Array(triCount * 9)
  const outNrm = new Float32Array(triCount * 9)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), n = new THREE.Vector3()
  for (let t = 0; t < triCount; t++) {
    const i0 = idx[t * 3] * 3, i1 = idx[t * 3 + 1] * 3, i2 = idx[t * 3 + 2] * 3
    a.set(pos[i0], pos[i0 + 1], pos[i0 + 2])
    b.set(pos[i1], pos[i1 + 1], pos[i1 + 2])
    c.set(pos[i2], pos[i2 + 1], pos[i2 + 2])
    ab.subVectors(b, a); ac.subVectors(c, a); n.crossVectors(ab, ac).normalize()
    const o = t * 9
    outPos[o] = a.x; outPos[o + 1] = a.y; outPos[o + 2] = a.z
    outPos[o + 3] = b.x; outPos[o + 4] = b.y; outPos[o + 5] = b.z
    outPos[o + 6] = c.x; outPos[o + 7] = c.y; outPos[o + 8] = c.z
    for (let k = 0; k < 3; k++) { outNrm[o + k * 3] = n.x; outNrm[o + k * 3 + 1] = n.y; outNrm[o + k * 3 + 2] = n.z }
  }
  const old = prim.getAttribute('POSITION')
  for (const sem of prim.listSemantics()) prim.setAttribute(sem, null)
  prim.setIndices(null)
  const p = doc.createAccessor().setType('VEC3').setArray(outPos)
  const nr = doc.createAccessor().setType('VEC3').setArray(outNrm)
  prim.setAttribute('POSITION', p).setAttribute('NORMAL', nr)
  old.dispose()
  return { verts: p.getCount(), tris: triCount }
}

async function buildOne(id) {
  const src = path.join(SRC_DIR, `${id}.glb`)
  const dst = path.join(OUT_DIR, `${id}${SUFFIX}.glb`)
  const refMat = await loadRefMaterial(id)
  const doc = await io.read(src)
  const root = doc.getRoot()
  let srcTris = 0
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices()
      srcTris += idx ? idx.getCount() / 3 : prim.getAttribute('POSITION').getCount() / 3
      // 清 UV / 法线 / 切线 / 顶点色：OBJ 拆点 → 先清属性才能 weld 回去
      for (const sem of prim.listSemantics()) {
        if (sem !== 'POSITION') prim.setAttribute(sem, null)
      }
    }
  }
  // 旧贴图材质 → 纯色低模材质
  for (const m of root.listMaterials()) m.dispose()
  const mat = doc.createMaterial('low-proxy')
    .setBaseColorFactor(refMat.color)
    .setMetallicFactor(refMat.metal)
    .setRoughnessFactor(refMat.rough)
  for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) prim.setMaterial(mat)

  await doc.transform(
    dedup(),
    weld({ tolerance: 0 }),
    simplify({ simplifier: MeshoptSimplifier, ratio: RATIO, error: ERROR }),
    prune(),
  )

  let out = { verts: 0, tris: 0 }
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      out = FLAT ? applyFlatNormals(doc, prim) : applyCreasedNormals(doc, prim, CREASE_DEG)
    }
  }
  // 折痕法线写出后顶点是非索引的：再 weld 一次合并 bitwise 相同顶点并重建索引，
  // 否则 Draco 会跳过非索引 primitive（未压缩，文件反而变大）
  await doc.transform(weld({ tolerance: 0 }), prune())
  for (const ext of root.listExtensionsUsed()) {
    if (ext.extensionName !== 'KHR_draco_mesh_compression') ext.dispose()
  }

  doc.createExtension(KHRDracoMeshCompression).setRequired(true)
  const buf = await io.writeBinary(doc)
  writeFileSync(dst, buf)
  return { id, srcTris, outTris: Math.round(out.tris), ratio: out.tris / srcTris, bytes: buf.length, dst }
}

mkdirSync(OUT_DIR, { recursive: true })
const before = IDS.map((id) => {
  const f = path.join(REF_DIR, `${id}.glb`)
  return existsSync(f) ? statSync(f).size : 0
})
console.log(`[lod] ratio=${RATIO} error=${ERROR} normals=${FLAT ? 'flat' : `creased(${CREASE_DEG}°)`} out=${path.relative(ROOT, OUT_DIR)}`)
let totalOld = 0
let totalNew = 0
let totalOldTris = 0
let totalNewTris = 0
for (let i = 0; i < IDS.length; i++) {
  const r = await buildOne(IDS[i])
  totalOld += before[i]
  totalNew += r.bytes
  totalOldTris += r.srcTris * 0.07
  totalNewTris += r.outTris
  console.log(
    `  ${r.id}  src=${(r.srcTris / 1000).toFixed(0)}k → ${(r.outTris / 1000).toFixed(1)}k tris (${(r.ratio * 100).toFixed(2)}%)  ` +
      `${(before[i] / 1024).toFixed(0)}KB → ${(r.bytes / 1024).toFixed(0)}KB`,
  )
}
console.log(`[lod] done: ${IDS.length} files, ${(totalNew / 1024 / 1024).toFixed(2)} MB total (prev ${(totalOld / 1024 / 1024).toFixed(2)} MB)`)
void readFileSync
void readMaterialRef