"""
建模展示馆 · 作品集版式合成（纯 Pillow，无第三方依赖）

读取：
  .tmp/showcase/raw/<id>.png        Blender Cycles 渲染底图（render_gallery_showcase.py 产物）
  .tmp/showcase/raw/lineup.png
  .tmp/showcase/raw/lineup_layout.json
  src/three/gallery-assets.ts      展品元数据（单一事实源，正则解析）

产出：
  docs/showcase/<id>.jpg            5 张单件展示卡（1600×1200）
  docs/showcase/lineup.jpg          五件同框总览展板（1920×1080）

用法：python scripts/blender/compose_showcase.py
"""
import os
import re
import json
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops, ImageEnhance

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
RAW = os.path.join(ROOT, '.tmp', 'showcase', 'raw')
OUT = os.path.join(ROOT, 'docs', 'showcase')
TS = os.path.join(ROOT, 'src', 'three', 'gallery-assets.ts')

F_BOLD = 'C:/Windows/Fonts/msyhbd.ttc'
F_REG = 'C:/Windows/Fonts/msyh.ttc'
F_LIGHT = 'C:/Windows/Fonts/msyhl.ttc'

INK = (232, 240, 247)
MUTED = (150, 170, 188)
GOLD = (255, 196, 110)


def font(path, size):
    return ImageFont.truetype(path, size)


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def load_assets():
    text = open(TS, encoding='utf-8').read()
    out = []
    for m in re.finditer(r"\{\s*id: '([^']+)'(.*?)\n  \},", text, re.S):
        aid, block = m.group(1), m.group(2)

        def grab(key):
            mm = re.search(key + r": '((?:[^'\\]|\\.)*)'", block)
            return mm.group(1) if mm else ''

        def num(key, cast=float):
            mm = re.search(key + r': ([\d.]+)', block)
            return cast(mm.group(1)) if mm else 0

        out.append({
            'id': aid, 'name': grab('name'), 'enName': grab('enName'),
            'desc': grab('desc'), 'color': grab('color'),
            'tris': num('tris', int), 'verts': num('verts', int),
            'materials': num('materials', int), 'kb': num('kb'),
        })
    return out


# ---------------------------------------------------------------- image utils
def add_glow(img, threshold=198, radius=14, strength=2.6):
    rgb = img.convert('RGB')
    hi = ImageChops.subtract(rgb, Image.new('RGB', rgb.size, (threshold,) * 3))
    hi = ImageEnhance.Brightness(hi).enhance(strength)
    glow = hi.filter(ImageFilter.GaussianBlur(radius))
    return ImageChops.screen(rgb, glow)


def vgrad(size, a_start, a_end, y0, y1):
    w, h = size
    g = Image.new('L', (1, h))
    px = g.load()
    for y in range(h):
        if y <= y0:
            a = a_start
        elif y >= y1:
            a = a_end
        else:
            t = (y - y0) / float(y1 - y0)
            t = t * t * (3 - 2 * t)
            a = int(a_start + (a_end - a_start) * t)
        px[0, y] = a
    return g.resize((w, h))


def darken_region(img, mask, color=(2, 5, 10)):
    layer = Image.new('RGBA', img.size, color + (255,))
    layer.putalpha(mask)
    return Image.alpha_composite(img.convert('RGBA'), layer)


def draw_tracked(draw, xy, text, fnt, fill, tracking=0.0):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=fnt, fill=fill)
        x += draw.textlength(ch, font=fnt) + tracking
    return x


def corner_brackets(draw, size, accent, inset=34, length=30, width=3, alpha=165):
    w, h = size
    col = accent + (alpha,)
    for (cx, cy, sx, sy) in ((inset, inset, 1, 1), (w - inset, inset, -1, 1),
                             (inset, h - inset, 1, -1), (w - inset, h - inset, -1, -1)):
        draw.line([(cx, cy), (cx + sx * length, cy)], fill=col, width=width)
        draw.line([(cx, cy), (cx, cy + sy * length)], fill=col, width=width)


def save_jpg(img, path, quality=93):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.convert('RGB').save(path, quality=quality, subsampling=0, optimize=True)
    print('[compose] wrote', os.path.relpath(path, ROOT), os.path.getsize(path) // 1024, 'KB')


# ---------------------------------------------------------------- single card
def compose_card(asset, index, total, assets_total_tris=None):
    src = os.path.join(RAW, asset['id'] + '.png')
    img = Image.open(src).convert('RGB')
    W, H = img.size
    accent = hex_rgb(asset['color'])

    img = add_glow(img, 196, 10, 2.2)
    img = add_glow(img, 210, 30, 1.5)
    # 顶部与底部压暗，给文字留出对比（底部渐变提前到 H-580 并加深，压住地面灯光倒影）
    img = darken_region(img, vgrad((W, H), 150, 0, 0, 190))
    img = darken_region(img, vgrad((W, H), 0, 242, H - 580, H - 200))
    overlay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)

    corner_brackets(d, (W, H), accent)

    # 顶部左：展馆标识 + 序号
    f_tag = font(F_BOLD, 21)
    f_num = font(F_BOLD, 21)
    dot = (64, 64)
    d.ellipse([dot[0], dot[1], dot[0] + 10, dot[1] + 10], fill=accent + (255,))
    draw_tracked(d, (86, 54), 'BLENDER ATELIER  ·  建模展示馆', f_tag, (188, 204, 218, 235), 1.6)
    tag_w = 86 + sum(d.textlength(c, font=f_tag) + 1.6 for c in 'BLENDER ATELIER  ·  建模展示馆')
    d.text((tag_w + 18, 54), '%02d / %02d' % (index + 1, total), font=f_num, fill=accent + (255,))

    # 顶部右：QA 徽标
    f_badge = font(F_BOLD, 19)
    badge_txt = 'QA PASS  ·  BLENDER 5.3  ·  GLB %.1f KB' % asset['kb']
    bw = d.textlength(badge_txt, font=f_badge)
    bx1, by0, bx0, by1 = W - 64, 46, W - 64 - bw - 40, 46 + 40
    d.rounded_rectangle([bx0, by0, bx1, by1], radius=20, fill=(4, 12, 20, 150),
                        outline=accent + (200,), width=2)
    d.text((bx0 + 20, by0 + 7), badge_txt, font=f_badge, fill=(224, 236, 245, 240))

    # 右下角巨大淡序号
    f_ghost = font(F_BOLD, 190)
    gx = W - 64 - d.textlength('%02d' % (index + 1), font=f_ghost)
    d.text((gx, H - 330), '%02d' % (index + 1), font=f_ghost, fill=(255, 255, 255, 18))

    # 底部左侧信息块
    left = 64
    stats = 'TRIS %s   ·   VERTS %s   ·   MATERIALS %d   ·   GLB %.1f KB' % (
        format(asset['tris'], ','), format(asset['verts'], ','), asset['materials'], asset['kb'])
    f_desc = font(F_REG, 24)
    f_name = font(F_BOLD, 68)
    f_en = font(F_BOLD, 25)
    f_stats = font(F_REG, 20)

    # desc 自动换行（最多两行，宽度 1000）
    max_w = 1000
    words = asset['desc']
    lines, cur = [], ''
    for ch in words:
        if d.textlength(cur + ch, font=f_desc) > max_w:
            lines.append(cur)
            cur = ch
        else:
            cur += ch
    if cur:
        lines.append(cur)
    lines = lines[:2]

    y_stats = H - 58 - 24
    y_name = y_stats - 18 - 78
    y_div = y_name - 14
    y_en = y_div - 2 - 36
    y_desc0 = y_en - 16 - len(lines) * 34
    y_top = y_desc0

    d.text((left, y_stats), stats, font=f_stats, fill=(150, 170, 188, 235))
    d.text((left, y_name), asset['name'], font=f_name, fill=INK + (255,))
    draw_tracked(d, (left + 2, y_en), asset['enName'], f_en, accent + (255,), 2.2)
    d.rectangle([left, y_div, left + 340, y_div + 2], fill=accent + (230,))
    for i, ln in enumerate(lines):
        d.text((left, y_desc0 + i * 34), ln, font=f_desc, fill=(204, 216, 228, 238))

    out = Image.alpha_composite(img.convert('RGBA'), overlay)
    save_jpg(out, os.path.join(OUT, asset['id'] + '.jpg'))


# ---------------------------------------------------------------- lineup board
def compose_lineup(assets):
    raw = os.path.join(RAW, 'lineup.png')
    layout = json.load(open(os.path.join(RAW, 'lineup_layout.json'), encoding='utf-8'))
    img = Image.open(raw).convert('RGB')
    W, H = img.size
    accent = hex_rgb('#7fe9ff')

    img = add_glow(img, 196, 10, 2.2)
    img = add_glow(img, 210, 32, 1.5)
    img = darken_region(img, vgrad((W, H), 178, 0, 0, 250))
    img = darken_region(img, vgrad((W, H), 0, 232, H - 300, H - 70))

    overlay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    corner_brackets(d, (W, H), accent, inset=40, length=36, width=3, alpha=150)

    # 顶栏
    f_small = font(F_BOLD, 22)
    f_title = font(F_BOLD, 76)
    f_sub = font(F_REG, 25)
    draw_tracked(d, (86, 62), '移山计划 · 地月方舟  /  EARTHGAME', f_small, GOLD + (240,), 2.0)
    # 金色小竖条 + 标题
    d.rectangle([78, 104, 84, 196], fill=GOLD + (255,))
    d.text((104, 96), '建模展示馆', font=f_title, fill=INK + (255,))
    tw = d.textlength('建模展示馆', font=f_title)
    f_title_en = font(F_BOLD, 34)
    draw_tracked(d, (104 + tw + 30, 136), 'BLENDER ATELIER', f_title_en, accent + (235,), 4.0)
    total_tris = sum(a['tris'] for a in assets)
    sub = 'Blender 5.3 无头管线  ·  %d 件手工硬表面展品  ·  %s 三角面  ·  5/5 QA 通过' % (
        len(assets), format(total_tris, ','))
    d.text((106, 206), sub, font=f_sub, fill=(178, 194, 210, 240))

    # 右上角徽标
    f_badge = font(F_BOLD, 20)
    badge = 'HAND-MODELLED PBR  ·  bpy / bmesh  ·  CYCLES'
    bw = d.textlength(badge, font=f_badge)
    bx1, by0 = W - 78, 60
    bx0, by1 = bx1 - bw - 44, by0 + 42
    d.rounded_rectangle([bx0, by0, bx1, by1], radius=21, fill=(4, 12, 20, 150),
                        outline=accent + (190,), width=2)
    d.text((bx0 + 22, by0 + 8), badge, font=f_badge, fill=(224, 236, 245, 240))

    # 底部五枚铭牌（按 lineup_layout.json 的投影 x 定位）
    f_idx = font(F_BOLD, 22)
    f_name = font(F_BOLD, 30)
    f_meta = font(F_REG, 18)
    label_y = H - 92
    for i, a in enumerate(assets):
        ac = hex_rgb(a['color'])
        cx = int(layout[a['id']]['x'] * W)
        cx = max(150, min(W - 150, cx))
        # 高亮小横条
        d.rectangle([cx - 26, label_y - 16, cx + 26, label_y - 12], fill=ac + (255,))
        idx_txt = '%02d' % (i + 1)
        name = a['name']
        w_idx = d.textlength(idx_txt, font=f_idx)
        w_name = d.textlength(name, font=f_name)
        total = w_idx + 10 + w_name
        x0 = cx - total * 0.5
        d.text((x0, label_y), idx_txt, font=f_idx, fill=ac + (255,))
        d.text((x0 + w_idx + 10, label_y - 5), name, font=f_name, fill=INK + (255,))
        meta = '%s TRIS' % format(a['tris'], ',')
        mw = d.textlength(meta, font=f_meta)
        d.text((cx - mw * 0.5, label_y + 38), meta, font=f_meta, fill=(150, 170, 188, 235))

    out = Image.alpha_composite(img.convert('RGBA'), overlay)
    save_jpg(out, os.path.join(OUT, 'lineup.jpg'), quality=94)


def main():
    assets = load_assets()
    if len(assets) != 5:
        raise SystemExit('expected 5 gallery assets, parsed %d' % len(assets))
    for i, a in enumerate(assets):
        if os.path.exists(os.path.join(RAW, a['id'] + '.png')):
            compose_card(a, i, len(assets))
        else:
            print('[compose] skip (missing raw):', a['id'])
    if os.path.exists(os.path.join(RAW, 'lineup.png')) and os.path.exists(
            os.path.join(RAW, 'lineup_layout.json')):
        compose_lineup(assets)
    else:
        print('[compose] skip lineup (raw missing)')


if __name__ == '__main__':
    main()