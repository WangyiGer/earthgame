// 从“代码全文.txt”还原源码树（按 header 行号切片，避免正文里的等号线误判）
import fs from 'node:fs';
import path from 'node:path';

const src = process.argv[2];
const outRoot = process.argv[3];
const text = fs.readFileSync(src, 'utf8');
const lines = text.split(/\r?\n/);
const headerRe = /█\s*(\d+)\s*\/\s*\d+\s+(.+?)\s+\((\d+)\s*行\)/;
const sepRe = /^=+$/;

const heads = [];
for (let i = 0; i < lines.length; i++) {
  const m = lines[i].match(headerRe);
  if (m) heads.push({ i, path: m[2].trim(), expect: Number(m[3]) });
}

let count = 0;
const skipped = [];
for (let k = 0; k < heads.length; k++) {
  const h = heads[k];
  const end = k + 1 < heads.length ? heads[k + 1].i : lines.length;
  let body = lines.slice(h.i + 1, end);
  // 去掉开头分隔线与空行
  while (body.length && (sepRe.test(body[0].trim()) || body[0].trim() === '')) body.shift();
  // 去掉结尾分隔线、章节横幅与空行
  const bannerRe = /^[#=]{5,}|^#\s{2,}/
  while (body.length) {
    const t = body[body.length - 1].trim()
    if (t === '' || sepRe.test(t) || bannerRe.test(body[body.length - 1])) body.pop()
    else break
  }

  if (!/\.(tsx?|jsx?|json|css|md)$/.test(h.path)) {
    skipped.push(h.path);
    continue;
  }
  if (body.length > h.expect + 3) {
    console.log('trim ' + h.path + ' ' + body.length + ' -> ' + h.expect)
    body = body.slice(0, h.expect)
  } else if (body.length < h.expect - 3) {
    console.log('short ' + h.path + ' ' + body.length + ' -> ' + h.expect)
  }
  const target = path.join(outRoot, h.path);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, body.join('\n') + '\n', 'utf8');
  count++;
}
console.log('restored', count, 'files; skipped', skipped.length);
