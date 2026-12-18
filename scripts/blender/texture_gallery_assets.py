"""建模展示馆展品 · 阶段 W：贴图级 PBR 重建（宿主脚本）

流程（逐资产）：
  1. 原始 GLB 备份到 .tmp/blender-gallery/backup/（只备份一次，不覆盖已有备份）
  2. Blender 无头运行 patch_gallery_textures.py：为 <id>_mat.blend 每个 Principled 材质
     生成可平铺贴图（albedo / ORM / Normal）并重接节点 → <id>_tex.blend
  3. 用 blender-skills 的 export_asset（preset=web：WEBP 内嵌 + meshopt）重新导出 GLB 覆盖
     public/models/gallery/<id>.glb
  4. 打印每个 GLB 的 summary 与实测大小；汇总写 .tmp/blender-gallery/work/gallery-texture-report.json

用法：python scripts/blender/texture_gallery_assets.py [--only id1,id2]
"""
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
import build_gallery_assets as B  # noqa: E402  复用 RUNNER / ASSETS / run()

BLENDER = r'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
PATCH = os.path.join(HERE, 'patch_gallery_textures.py')
WORK = os.path.join(ROOT, '.tmp', 'blender-gallery', 'work')
BACKUP = os.path.join(ROOT, '.tmp', 'blender-gallery', 'backup')
REPORT = os.path.join(WORK, 'gallery-texture-report.json')
IDS = ['docking-collar', 'engine-nozzle', 'he3-cryo-tank', 'habitat-module', 'nav-beacon']


def run_patch(aid):
    src = os.path.join(WORK, aid + '_mat.blend')
    proc = subprocess.run(
        [BLENDER, '-b', src, '--python', PATCH],
        capture_output=True, text=True, encoding='utf-8', errors='replace')
    out = (proc.stdout or '') + '\n' + (proc.stderr or '')
    log = os.path.join(ROOT, '.tmp', 'blender-gallery', 'tex-%s.log' % aid)
    with open(log, 'w', encoding='utf-8') as f:
        f.write(out)
    objs, meta = None, None
    for line in out.splitlines():
        if line.startswith('OBJECTS::'):
            objs = json.loads(line[len('OBJECTS::'):])
        elif line.startswith('TEXMETA::'):
            meta = json.loads(line[len('TEXMETA::'):])
    if not objs or not meta:
        tail = '\n'.join(out.splitlines()[-15:])
        raise RuntimeError('patch failed for %s (rc=%s)\n%s' % (aid, proc.returncode, tail))
    tex_blend = os.path.join(WORK, aid + '_tex.blend')
    if not os.path.exists(tex_blend):
        raise RuntimeError('missing ' + tex_blend)
    return tex_blend, objs, meta


def spec_objects(aid):
    """与 build_gallery_assets.build() 完全一致的对象清单（排除切刀 CollarBore 等辅助网格）。"""
    spec = B.ASSETS[aid]
    names = [o for g in spec['stacks'] for o in g['objects']]
    for m in spec['materials']:
        for o in m['objects']:
            if o not in names:
                names.append(o)
    for o in spec.get('extras', []):
        if o not in names:
            names.append(o)
    return names


def main(argv):
    only = []
    if '--only' in argv:
        only = [s.strip() for s in argv[argv.index('--only') + 1].split(',') if s.strip()]
    targets = [a for a in IDS if not only or a in only]
    os.makedirs(BACKUP, exist_ok=True)
    report = {}
    if os.path.exists(REPORT):
        try:
            with open(REPORT, encoding='utf-8') as f:
                report = json.load(f)
        except Exception:
            report = {}
    for aid in targets:
        glb = os.path.join(B.OUT_DIR, aid + '.glb')
        bak = os.path.join(BACKUP, aid + '.glb')
        if os.path.exists(glb) and not os.path.exists(bak):
            shutil.copy2(glb, bak)
        tex_blend, _log_objs, meta = run_patch(aid)
        objs = spec_objects(aid)
        extra = [o for o in _log_objs if o not in objs]
        if extra:
            print('[%s] skip non-spec meshes: %s' % (aid, ', '.join(extra)))
        res = B.run(['--blend', str(tex_blend), '--tool', 'export_asset', '--',
                     '--objects', *objs, '--preset', 'web', '--out', glb], aid)
        files = res.get('files') or []
        if not (res.get('ok') and files and files[0].get('ok')):
            raise RuntimeError('export failed for %s: %s' % (aid, json.dumps(res, ensure_ascii=False)[:800]))
        size = os.path.getsize(glb)
        summary = files[0].get('summary')
        report[aid] = {
            'glb': os.path.relpath(glb, ROOT).replace('\\', '/'),
            'bytes': size,
            'kb': round(size / 1024.0, 1),
            'summary': summary,
            'materials': [p['material'] + ':' + p['style'] for p in meta['patched']],
        }
        print('[%s] %.1f KB  summary=%s' % (aid, size / 1024.0, json.dumps(summary, ensure_ascii=False)))
    with open(REPORT, 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print('REPORT', REPORT)


if __name__ == '__main__':
    main(sys.argv[1:])