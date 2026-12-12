// 生成可平铺的工业脏污贴图（灰度，乘法叠加到 baseColor 上）
import fs from 'node:fs';
import sharp from 'sharp';

const N = 512;
const SEED = 20261212;
let s = SEED;
const rnd = () => {
  s = (s * 1103515245 + 12345) & 0x7fffffff;
  return s / 0x7fffffff;
};

// 1) 高频颗粒
const grain = new Float32Array(N * N);
for (let i = 0; i < grain.length; i++) grain[i] = rnd();

// 2) 低频污块：把颗粒降采样再放大（可平铺的简易分形）
const makeField = (size, octaves) => {
  let field = new Float32Array(size * size);
  for (let i = 0; i < field.length; i++) field[i] = rnd();
  // 平滑
  const blur = (f, radius) => {
    const out = new Float32Array(f.length);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let sum = 0;
        let cnt = 0;
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            const yy = (y + dy + size) % size;
            const xx = (x + dx + size) % size;
            sum += f[yy * size + xx];
            cnt++;
          }
        }
        out[y * size + x] = sum / cnt;
      }
    }
    return out;
  };
  let acc = field;
  let amp = 1;
  let total = 0;
  let res = new Float32Array(size * size);
  for (let o = 0; o < octaves; o++) {
    const r = Math.max(1, Math.round(size / (4 * (o + 1))));
    acc = blur(acc, r);
    for (let i = 0; i < res.length; i++) res[i] += acc[i] * amp;
    total += amp;
    amp *= 0.6;
  }
  for (let i = 0; i < res.length; i++) res[i] /= total;
  return res;
};

const low = makeField(N, 4);
const mid = makeField(N, 2);

// 3) 竖向流挂（雨水/月尘冲刷条痕）：用正弦 + 低频扰动
const out = Buffer.alloc(N * N);
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const i = y * N + x;
    const streak = 0.5 + 0.5 * Math.sin((x / N) * Math.PI * 12 + low[i] * 8);
    const streakMask = Math.pow(streak, 3) * 0.10;
    const v = 0.90 + (low[i] - 0.5) * 0.20 + (mid[i] - 0.5) * 0.10 - streakMask - (grain[i] - 0.5) * 0.035;
    const c = Math.max(0.55, Math.min(1.0, v));
    out[i] = Math.round(c * 255);
  }
}

await sharp(out, { raw: { width: N, height: N, channels: 1 } }).jpeg({ quality: 88 }).toFile(process.argv[2] ?? 'grime.jpg');
console.log('ok', process.argv[2] ?? 'grime.jpg');
