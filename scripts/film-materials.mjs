/**
 * 胶片化材质重铸：不改 UV、不改几何，只按材质名重设颜色 / 金属度 / 粗糙度 / 自发光，
 * 并摘掉明显不像样的“格子布”类底色贴图（ENG_FrozenGround 等）。
 * 用法：node scripts/film-materials.mjs <glb 路径...>
 */
import fs from 'node:fs'
import path from 'node:path'

const RULES = [
  // 混凝土 / 冰原 / 雪：先判，避免被后面的通用规则抢走
  [/Frozen|Snow|Ice|IceField/i, { color: [0.86, 0.89, 0.93, 1], metal: 0, rough: 0.92, dropBase: true }],
  [/Concrete|Wall|Rock|Regolith/i, { color: [0.62, 0.63, 0.64, 1], metal: 0.02, rough: 0.9, dropBase: true, ambient: 0.045 }],
  // 警示与灯
  [/Warning|Hazard|Stripe|Marking/i, { color: [0.82, 0.32, 0.06, 1], metal: 0.05, rough: 0.55 }],
  [/Beacon|NavLight|Alarm/i, { color: [0.9, 0.22, 0.05, 1], metal: 0, rough: 0.4, emissive: [1.0, 0.35, 0.05] }],
  [/Plasma|Glow|Thruster|Core/i, { color: [0.55, 0.82, 1, 1], metal: 0, rough: 0.2, emissive: [0.25, 0.75, 1.0] }],
  [/Window|Glass|Cockpit/i, { color: [0.06, 0.09, 0.12, 1], metal: 0.2, rough: 0.15 }],
  // 结构金属
  [/Rust/i, { color: [0.44, 0.44, 0.45, 1], metal: 0.15, rough: 0.85 }],
  [/Scorch|Burnt/i, { color: [0.3, 0.28, 0.26, 1], metal: 0.15, rough: 0.82 }],
  [/Nozzle|Engine|Thruster|Pipe|Duct/i, { color: [0.42, 0.44, 0.47, 1], metal: 0.3, rough: 0.55 }],
  [/DarkMetal|Steel|Truss|Frame|Beam|Metal/i, { color: [0.5, 0.52, 0.55, 1], metal: 0.22, rough: 0.62, ambient: 0.055 }],
  // 装甲
  [/Armor|Ceramic|Panel|Hull|Shell|White/i, { color: [0.85, 0.87, 0.86, 1], metal: 0.18, rough: 0.5 }],
]

const stats = []

function applyRule(mat) {
  const name = mat.name || ''
  for (const [re, patch] of RULES) {
    if (!re.test(name)) continue
    mat.pbrMetallicRoughness = mat.pbrMetallicRoughness || {}
    const pbr = mat.pbrMetallicRoughness
    if (patch.color) pbr.baseColorFactor = patch.color
    if (patch.metal !== undefined) pbr.metallicFactor = patch.metal
    if (patch.rough !== undefined) pbr.roughnessFactor = patch.rough
    if (patch.dropBase && pbr.baseColorTexture) delete pbr.baseColorTexture
    if (patch.ambient) {
      const a = patch.ambient
      mat.emissiveFactor = [a * 0.88, a * 0.94, a]
    }
    if (patch.emissive) {
      mat.emissiveFactor = patch.emissive
      // 让自发光压过环境光：借用 KHR_materials_emissive_strength
      mat.extensions = mat.extensions || {}
      mat.extensions.KHR_materials_emissive_strength = { emissiveStrength: 2.2 }
      return { name, rule: re.source, emissive: true }
    }
    return { name, rule: re.source }
  }
  return null
}

for (const file of process.argv.slice(2)) {
  const buf = fs.readFileSync(file)
  let off = 12
  let json = null
  let bin = null
  let jsonChunkStart = 0
  let jsonChunkLen = 0
  while (off < buf.length) {
    const len = buf.readUInt32LE(off)
    const type = buf.readUInt32LE(off + 4)
    if (type === 0x4e4f534a) {
      jsonChunkStart = off
      jsonChunkLen = len
      json = JSON.parse(buf.subarray(off + 8, off + 8 + len).toString('utf8').replace(/\0+$/, ''))
    }
    if (type === 0x004e4942) bin = buf.subarray(off + 8, off + 8 + len)
    off += 8 + len
  }

  const applied = []
  for (const mat of json.materials ?? []) {
    const r = applyRule(mat)
    if (r) applied.push(r)
  }
  if (!applied.length) continue

  // 记录用到的扩展
  json.extensionsUsed = json.extensionsUsed || []
  if (applied.some((a) => a.emissive) && !json.extensionsUsed.includes('KHR_materials_emissive_strength')) {
    json.extensionsUsed.push('KHR_materials_emissive_strength')
  }

  let jsonText = JSON.stringify(json)
  while (jsonText.length % 4 !== 0) jsonText += ' '
  const jsonBuf = Buffer.from(jsonText, 'utf8')
  const header = Buffer.alloc(12)
  header.writeUInt32LE(0x46546c67, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(12 + 8 + jsonBuf.length + (bin ? 8 + bin.length : 0), 8)
  const jsonHeader = Buffer.alloc(8)
  jsonHeader.writeUInt32LE(jsonBuf.length, 0)
  jsonHeader.writeUInt32LE(0x4e4f534a, 4)

  const parts = [header, jsonHeader, jsonBuf]
  if (bin) {
    const b = Buffer.from(bin)
    const binHeader = Buffer.alloc(8)
    binHeader.writeUInt32LE(bin.length, 0)
    binHeader.writeUInt32LE(0x004e4942, 4)
    parts.push(binHeader, b)
  }

  fs.writeFileSync(file, Buffer.concat(parts))
  stats.push({ file: path.basename(file), applied })
}

for (const s of stats) {
  console.log(`${s.file}: ${s.applied.map((a) => a.name + '→' + a.rule).join(', ')}`)
}
console.log('done', stats.length)
