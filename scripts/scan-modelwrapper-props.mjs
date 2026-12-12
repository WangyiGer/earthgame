// 扫描所有 <ModelWrapper .../> 的属性名
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2];
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.tsx?$/.test(e.name)) files.push(p);
  }
})(root);

const props = new Map();
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  let i = 0;
  while ((i = s.indexOf('<ModelWrapper', i)) >= 0) {
    const end = s.indexOf('/>', i);
    if (end < 0) break;
    const block = s.slice(i, end);
    for (const m of block.matchAll(/\s([A-Za-z_][\w-]*)=/g)) {
      const n = m[1];
      props.set(n, (props.get(n) ?? 0) + 1);
    }
    i = end;
  }
}
console.log([...props.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join('  '));
