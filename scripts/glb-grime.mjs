// 给结构类材质挂一张平铺脏污贴图（append 到 BIN，不改动原有数据）
import fs from 'node:fs';
import path from 'node:path';

const STRUCT = /Concrete|Armor|Panel|Hull|Shell|Wall|Metal|Steel|Truss|Frame|Beam|White|Ceramic|Platform|Floor|Tower/i;

const grimePath = process.argv[2];
const targets = process.argv.slice(3);
const grimeBytes = fs.readFileSync(grimePath);

const pad4 = (n) => (4 - (n % 4)) % 4;

for (const file of targets) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x46546c67) {
    console.log('skip (not glb)', file);
    continue;
  }
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  const binLen = json.buffers?.[0]?.byteLength ?? 0;
  const bin = buf.subarray(binStart, binStart + binLen);

  const materials = json.materials ?? [];
  const hit = [];
  for (const m of materials) {
    if (!m.name) continue;
    if (!STRUCT.test(m.name)) continue;
    if (m.pbrMetallicRoughness?.baseColorTexture?.index !== undefined) continue; // 已有图集的不动
    hit.push(m);
  }
  if (!hit.length) {
    console.log('no structural material', path.basename(file));
    continue;
  }

  // 1) 追加图片
  const offset = binLen + pad4(binLen);
  const newBinLen = offset + grimeBytes.length + pad4(grimeBytes.length);
  const newBin = Buffer.alloc(newBinLen);
  bin.copy(newBin, 0);
  grimeBytes.copy(newBin, offset);

  const bvIndex = (json.bufferViews ?? []).length;
  json.bufferViews = json.bufferViews ?? [];
  json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: grimeBytes.length });

  const imgIndex = (json.images ?? []).length;
  json.images = json.images ?? [];
  json.images.push({ bufferView: bvIndex, mimeType: 'image/jpeg', name: 'ueg_surface_grime' });

  const samplerIndex = (json.samplers ?? []).length;
  json.samplers = json.samplers ?? [];
  json.samplers.push({ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 });

  const texIndex = (json.textures ?? []).length;
  json.textures = json.textures ?? [];
  json.textures.push({ sampler: samplerIndex, source: imgIndex });

  json.extensionsUsed = json.extensionsUsed ?? [];
  if (!json.extensionsUsed.includes('KHR_texture_transform')) json.extensionsUsed.push('KHR_texture_transform');

  // 2) 每个材质一个独立 UV 缩放/偏移，避免所有面脏得一模一样
  let k = 0;
  const jitter = [2.2, 3.4, 1.7, 4.1, 2.8];
  for (const m of hit) {
    const s = jitter[k % jitter.length];
    const ox = ((k * 0.37) % 1);
    const oy = ((k * 0.61) % 1);
    m.pbrMetallicRoughness = m.pbrMetallicRoughness ?? {};
    m.pbrMetallicRoughness.baseColorTexture = {
      index: texIndex,
      texCoord: 0,
      extensions: { KHR_texture_transform: { scale: [s, s], offset: [ox, oy] } },
    };
    k++;
  }

  json.buffers[0].byteLength = newBinLen;

  // 3) 重组 GLB
  let jsonStr = JSON.stringify(json);
  let jsonPad = pad4(Buffer.byteLength(jsonStr, 'utf8'));
  jsonStr += ' '.repeat(jsonPad);
  const jsonBuf = Buffer.from(jsonStr, 'utf8');
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + jsonBuf.length + 8 + newBin.length, 8);
  header.writeUInt32LE(jsonBuf.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16); // JSON
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(newBin.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4); // BIN

  fs.writeFileSync(file, Buffer.concat([header, jsonBuf, binHeader, newBin]));
  console.log(`${path.basename(file)}: grime -> ${hit.length} materials (${hit.map((m) => m.name).slice(0, 3).join(',')}${hit.length > 3 ? '...' : ''})`);
}
