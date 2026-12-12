import fs from 'node:fs'
import path from 'node:path'

const file = process.argv[2]
const outDir = process.argv[3] ?? 'C:/Users/WYG/DoubaoWork/earthgame-recovery/texdump'
fs.mkdirSync(outDir, { recursive: true })

const buf = fs.readFileSync(file)
if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not glb')
let off = 12
let json = null
let bin = null
while (off < buf.length) {
  const len = buf.readUInt32LE(off)
  const type = buf.readUInt32LE(off + 4)
  const data = buf.subarray(off + 8, off + 8 + len)
  if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8').replace(/\0+$/, ''))
  if (type === 0x004e4942) bin = data
  off += 8 + len
}
const bv = json.bufferViews ?? []
let n = 0
for (const [i, img] of (json.images ?? []).entries()) {
  if (img.bufferView == null) { console.log(`image ${i} external: ${img.uri}`); continue }
  const v = bv[img.bufferView]
  const bytes = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)
  const ext = img.mimeType === 'image/jpeg' ? 'jpg' : 'png'
  const p = path.join(outDir, `img_${i}.${ext}`)
  fs.writeFileSync(p, bytes)
  console.log(`image ${i} -> ${p} (${(bytes.length / 1024).toFixed(0)}KB, ${img.mimeType})`)
  n++
}
const mats = json.materials ?? []
console.log('materials:', mats.map((m) => m.name ?? '(unnamed)').join(', '))
for (const [i, m] of mats.entries()) {
  const pbr = m.pbrMetallicRoughness ?? {}
  console.log(
    `mat ${i} ${m.name ?? ''} base=${pbr.baseColorFactor ?? '-'} metal=${pbr.metallicFactor ?? '-'} rough=${pbr.roughnessFactor ?? '-'} baseTex=${pbr.baseColorTexture?.index ?? '-'} normalTex=${m.normalTexture?.index ?? '-'} mrTex=${pbr.metallicRoughnessTexture?.index ?? '-'}`,
  )
}
console.log('dumped', n)
