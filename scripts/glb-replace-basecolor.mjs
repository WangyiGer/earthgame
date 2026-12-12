// 用外部 JPEG 替换 GLB 的 baseColor 图集，保留其余 bufferView 与材质不变
import fs from 'node:fs'
import path from 'node:path'

const glbPath = process.argv[2]
const jpgPath = process.argv[3]
if (!glbPath || !jpgPath) {
  console.error('usage: node glb-replace-basecolor.mjs <model.glb> <atlas.jpg>')
  process.exit(1)
}

const pad4 = (n) => (4 - (n % 4)) % 4
const buf = fs.readFileSync(glbPath)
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
if (!json || !bin) throw new Error('missing json/bin chunk')

const textures = json.textures ?? []
const imgOfTex = (ti) => (textures[ti]?.source !== undefined ? textures[ti].source : -1)
const baseImages = new Set()
for (const m of json.materials ?? []) {
  const ti = m.pbrMetallicRoughness?.baseColorTexture?.index
  if (ti === undefined) continue
  const im = imgOfTex(ti)
  if (im >= 0) baseImages.add(im)
}
if (!baseImages.size) throw new Error('no baseColor image')

const jpg = fs.readFileSync(jpgPath)
const binLen = bin.length
const padded = pad4(jpg.length)
const chunk = Buffer.alloc(jpg.length + padded)
jpg.copy(chunk, 0)

const offset = binLen
const bvIndex = json.bufferViews.length
json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: jpg.length })
for (const imIdx of baseImages) {
  json.images[imIdx].bufferView = bvIndex
  json.images[imIdx].mimeType = 'image/jpeg'
}

const newBin = Buffer.concat([bin, chunk])
json.buffers[0].byteLength = newBin.length

let jsonStr = JSON.stringify(json)
jsonStr += ' '.repeat(pad4(Buffer.byteLength(jsonStr, 'utf8')))
const jsonBuf = Buffer.from(jsonStr, 'utf8')
const header = Buffer.alloc(20)
header.writeUInt32LE(0x46546c67, 0)
header.writeUInt32LE(2, 4)
header.writeUInt32LE(20 + jsonBuf.length + 8 + newBin.length, 8)
header.writeUInt32LE(jsonBuf.length, 12)
header.writeUInt32LE(0x4e4f534a, 16)
const binHeader = Buffer.alloc(8)
binHeader.writeUInt32LE(newBin.length, 0)
binHeader.writeUInt32LE(0x004e4942, 4)
fs.writeFileSync(glbPath, Buffer.concat([header, jsonBuf, binHeader, newBin]))
console.log(`${path.basename(glbPath)}: replaced baseColor image(s) ${[...baseImages].join(',')}`)
