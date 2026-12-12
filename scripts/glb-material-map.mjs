// 打印 GLB 每个材质 baseColorTexture 对应的 image 索引与尺寸
import fs from 'node:fs';

const file = process.argv[2];
const buf = fs.readFileSync(file);
if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not glb');
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));

const textures = json.textures ?? [];
const images = json.images ?? [];

const imgOfTex = (ti) => {
  const t = textures[ti];
  if (!t) return -1;
  if (t.source !== undefined) return t.source;
  const ext = t.extensions?.KHR_texture_basisu;
  return ext ? ext.source : -1;
};

for (const [i, m] of (json.materials ?? []).entries()) {
  const bc = m.pbrMetallicRoughness?.baseColorTexture?.index;
  const nrm = m.normalTexture?.index;
  const mr = m.pbrMetallicRoughness?.metallicRoughnessTexture?.index;
  console.log(
    `mat ${i} ${m.name ?? '(unnamed)'}  baseColors=${(m.pbrMetallicRoughness?.baseColorFactor ?? []).map((n) => n.toFixed(2)).join(',')}  baseTex=${bc ?? '-'}->img${bc !== undefined ? imgOfTex(bc) : '-'}  normal=${nrm !== undefined ? imgOfTex(nrm) : '-'}  mr=${mr !== undefined ? imgOfTex(mr) : '-'}`
  );
}
for (const [i, im] of images.entries()) {
  console.log(`image ${i}  ${im.mimeType}  ${im.name ?? ''}  bufferView=${im.bufferView ?? '-'}`);
}
