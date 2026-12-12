// 重新烘焙 baseColor 图集：脏污乘法 + 降饱和 + 压高光，保留原有细节
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const grimePath = process.argv[2];
const targets = process.argv.slice(3);
const grime = await sharp(grimePath).toBuffer();

const pad4 = (n) => (4 - (n % 4)) % 4;

for (const file of targets) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x46546c67) {
    console.log('skip', file);
    continue;
  }
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  const binLen = json.buffers?.[0]?.byteLength ?? 0;
  const bin = buf.subarray(binStart, binStart + binLen);

  // 收集被用作 baseColor 的 image 索引
  const textures = json.textures ?? [];
  const imgOfTex = (ti) => (textures[ti]?.source !== undefined ? textures[ti].source : -1);
  const used = new Set();
  for (const m of json.materials ?? []) {
    const ti = m.pbrMetallicRoughness?.baseColorTexture?.index;
    if (ti === undefined) continue;
    const im = imgOfTex(ti);
    if (im >= 0) used.add(im);
  }
  if (!used.size) {
    console.log('no basecolor image', path.basename(file));
    continue;
  }

  let extra = Buffer.alloc(0);
  let extraLen = 0;
  const repointed = [];

  for (const imIdx of used) {
    const im = json.images[imIdx];
    const bv = json.bufferViews[im.bufferView];
    const src = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
    try {
      const base = sharp(src).resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true });
      const meta = await sharp(src).metadata();
      const w = Math.min(1024, meta.width ?? 1024);
      const h = Math.min(1024, meta.height ?? 1024);
      const tiled = await sharp(grime).resize(w, h, { fit: 'fill' }).toBuffer();
      // 金属/锈蚀类图集：重压饱和，把橙锈洗成灰钢；其余图集只做轻度降饱和
      const name = (json.images[imIdx].name ?? '').toLowerCase();
      const isMetal = /metal|rust|steel|truss|iron|hazard/.test(name);
      const sat = isMetal ? 0.18 : 0.62;
      const processed = await base
        .composite([{ input: tiled, blend: 'multiply' }])
        .modulate({ saturation: sat, brightness: isMetal ? 1.06 : 1.02 })
        .linear(1.06, -8)
        .jpeg({ quality: 86 })
        .toBuffer();

      const offset = binLen + extraLen;
      const padded = pad4(processed.length);
      const chunk = Buffer.alloc(processed.length + padded);
      processed.copy(chunk, 0);
      extra = Buffer.concat([extra, chunk]);
      extraLen += chunk.length;

      const bvIndex = json.bufferViews.length;
      json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: processed.length });
      im.bufferView = bvIndex;
      im.mimeType = 'image/jpeg';
      repointed.push(imIdx);
    } catch (e) {
      console.log(`image ${imIdx} failed: ${e.message}`);
    }
  }

  if (!repointed.length) continue;

  const newBinLen = binLen + extraLen;
  const newBin = Buffer.alloc(newBinLen);
  bin.copy(newBin, 0);
  extra.copy(newBin, binLen);
  json.buffers[0].byteLength = newBinLen;

  let jsonStr = JSON.stringify(json);
  jsonStr += ' '.repeat(pad4(Buffer.byteLength(jsonStr, 'utf8')));
  const jsonBuf = Buffer.from(jsonStr, 'utf8');
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + jsonBuf.length + 8 + newBin.length, 8);
  header.writeUInt32LE(jsonBuf.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(newBin.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(file, Buffer.concat([header, jsonBuf, binHeader, newBin]));
  console.log(`${path.basename(file)}: rebaked ${repointed.length} basecolor images`);
}
