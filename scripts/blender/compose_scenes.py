"""
建模展示馆 · 场景展示版式合成（纯 Pillow）

读取：
  .tmp/showcase/scenes/<id>.png      Blender Cycles 场景底图（render_gallery_scenes.py，1600×900）
  src/three/gallery-assets.ts        展品元数据（单一事实源）

产出：
  docs/showcase/scenes/<id>.jpg       5 张单件场景展示卡（1600×900）
  docs/showcase/scenes-board.jpg      场景展示总览展板（2400×1136，3×2 网格）

用法：python scripts/blender/compose_scenes.py
"""
import os
import re
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops, ImageEnhance

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
RAW = os.path.join(ROOT, '.tmp', 'showcase', 'scenes')
OUT = os.path.join(ROOT, 'docs', 'showcase', 'scenes')
BOARD = os.path.join(ROOT, 'docs', 'showcase', 'scenes-board.jpg')
TS = os.path.join(ROOT, 'src', 'three', 'gallery-assets.ts')

F_BOLD = 'C:/Windows/Fonts/msyhbd.ttc'
F_REG = 'C:/Windows/Fonts/msyh.ttc'

INK = (232, 240, 247)
MUTED = (150, 170, 188)
GOLD = (255, 196, 110)

SCENES = [
    {'id': 'docking-collar', 'no': '01', 'title': '轨道港对接',
     'en': 'ORBITAL DOCKING · SPACE-ELEVATOR PORT',
     'desc': '对接环锁耳与舱段端口锁定，青色灯环亮起；太阳能阵在轨展开，地球弧线横亘左下。'},
    {'id': 'engine-nozzle', 'no': '02', 'title': '月面试车台点火',
     'en': 'LUNAR TEST STAND · MAIN ENGINE HOT-FIRE',
     'desc': '主推级喷管挂装在发射台支撑臂内，蓝白尾焰喷薄而出；塔架泛光灯与低角度晨光勾出箭体轮廓。'},
    {'id': 'he3-cryo-tank', 'no': '03', 'title': '月面采掘基地',
     'en': 'HE-3 MINING BASE · CRYO STORAGE',
     'desc': '立式低温储罐坐落发光基座，管路连向处理厂房与副罐；太阳能阵沿月壤铺开，地球悬于天际。'},
    {'id': 'habitat-module', 'no': '04', 'title': '月面常驻基地',
     'en': 'LUNAR OUTPOST · HABITAT & DOME',
     'desc': '横卧的红色居住舱与银灰穹顶舱由连廊相接，通讯天线指向地球，太阳能阵在暮色里铺开。'},
    {'id': 'nav-beacon', 'no': '05', 'title': '起降场夜航引导',
     'en': 'LANDING FIELD · NIGHT APPROACH',
     'desc': '三足信标塔的琥珀色灯芯点亮，光柱直刺星空；起降坪边灯排成弧线，着陆器静候下一班航班。'},
]


def font(path, size):
    return ImageFont.truetype(path, size)


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def load_assets():
    text = open(TS, encoding='utf-8').read()
    out = {}
    for m in re.finditer(r"\{\s*id: '([^']+)'(.*?)\n  \},", text, re.S):
        aid, block = m.group(1), m.group(2)

        def grab(key):
            mm = re.search(key + r": '((?:[^'\\]|\\.)*)'", block)
            return mm.group(1) if mm else ''

        def num(key, cast=float):
            mm = re.search(key + r': ([\d.]+)', block)
            return cast(mm.group(1)) if mm else 0

        out[aid] = {'id': aid, 'name': grab('name'), 'color': grab('color'),
                    'tris': num('tris', int), 'kb': num('kb')}
    return out


# ---------------------------------------------------------------- image utils
def add_glow(img, threshold=205, radius=12, strength=2.2):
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


def tracked_width(draw, text, fnt, tracking=0.0):
    return sum(draw.textlength(c, font=fnt) + tracking for c in text)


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
    print('[compose-scenes] wrote', os.path.relpath(path, ROOT), os.path.getsize(path) // 1024, 'KB')


def wrap_text(draw, text, fnt, max_w, max_lines=2):
    lines, cur = [], ''
    for ch in text:
        if draw.textlength(cur + ch, font=fnt) > max_w:
            lines.append(cur)
            cur = ch
        else:
            cur += ch
    if cur:
        lines.append(cur)
    return lines[:max_lines]


# ---------------------------------------------------------------- scene card
def compose_card(sc, asset, index, total):
    raw = os.path.join(RAW, sc['id'] + '.png')
    img = Image.open(raw).convert('RGB')
    W, H = img.size
    accent = hex_rgb(asset['color'])

    img = add_glow(img, 204, 10, 2.0)
    img = add_glow(img, 216, 30, 1.35)
    img = darken_region(img, vgrad((W, H), 208, 0, 0, 236))
    img = darken_region(img, vgrad((W, H), 0, 240, H - 450, H - 120))
    # 左下角局部加深，保证标题/说明对比度
    side = Image.new('L', (W, H), 0)
    sp = side.load()
    for yy in range(H - 300, H):
        t = (yy - (H - 300)) / 300.0
        for xx in range(0, 1120, 4):
            s = max(0.0, 1.0 - xx / 1120.0) ** 1.4
            v = int(110 * t * s)
            for k in range(4):
                if xx + k < W:
                    sp[xx + k, yy] = v
    img = darken_region(img, side)

    overlay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    corner_brackets(d, (W, H), accent)

    # 顶部左：展馆标识 + SCENE 序号
    f_tag = font(F_BOLD, 21)
    f_no = font(F_BOLD, 21)
    d.ellipse([64, 62, 74, 72], fill=accent + (255,))
    tag = 'BLENDER ATELIER  ·  场景展示'
    scene_no = 'SCENE %s / %02d' % (sc['no'], total)
    tag_w = 88 + tracked_width(d, tag, f_tag, 1.6) + 18 + d.textlength(scene_no, font=f_no)
    d.rounded_rectangle([74, 44, tag_w + 14, 86], radius=18, fill=(4, 10, 18, 150))
    draw_tracked(d, (88, 52), tag, f_tag, (188, 204, 218, 235), 1.6)
    tw = 88 + tracked_width(d, tag, f_tag, 1.6)
    d.text((tw + 18, 52), scene_no, font=f_no, fill=accent + (255,))

    # 顶部右：展品徽标
    f_badge = font(F_BOLD, 19)
    badge = '展品 %s · %s · %s TRIS' % (sc['no'], asset['name'], format(asset['tris'], ','))
    bw = d.textlength(badge, font=f_badge)
    bx1, by0 = W - 64, 44
    bx0, by1 = bx1 - bw - 40, by0 + 40
    d.rounded_rectangle([bx0, by0, bx1, by1], radius=20, fill=(4, 12, 20, 165),
                        outline=accent + (210,), width=2)
    d.text((bx0 + 20, by0 + 7), badge, font=f_badge, fill=(228, 238, 246, 245))

    # 右下巨型淡序号
    f_ghost = font(F_BOLD, 170)
    gx = W - 64 - d.textlength(sc['no'], font=f_ghost)
    d.text((gx, H - 292), sc['no'], font=f_ghost, fill=(255, 255, 255, 20))

    # 底部左侧信息块
    left = 64
    f_en = font(F_BOLD, 24)
    f_title = font(F_BOLD, 66)
    f_desc = font(F_REG, 23)
    f_meta = font(F_REG, 19)
    lines = wrap_text(d, sc['desc'], f_desc, 1000, 2)

    y_meta = H - 54 - 22
    y_title = y_meta - 16 - 74
    y_div = y_title - 12
    y_en = y_div - 2 - 34
    y_desc0 = y_en - 14 - len(lines) * 33

    d.text((left, y_meta), 'CYCLES 160 SPP  ·  BLENDER 5.3 无头管线  ·  %s TRIS' % format(asset['tris'], ','),
           font=f_meta, fill=(142, 162, 180, 230))
    d.text((left, y_title), sc['title'], font=f_title, fill=INK + (255,))
    d.rectangle([left, y_div, left + 320, y_div + 2], fill=accent + (235,))
    draw_tracked(d, (left + 2, y_en), sc['en'], f_en, accent + (255,), 2.0)
    for i, ln in enumerate(lines):
        d.text((left, y_desc0 + i * 33), ln, font=f_desc, fill=(206, 218, 230, 240))

    out = Image.alpha_composite(img.convert('RGBA'), overlay)
    save_jpg(out, os.path.join(OUT, sc['id'] + '.jpg'))


# ---------------------------------------------------------------- overview board
def compose_board(assets):
    W, H = 2400, 1136
    base = Image.new('RGBA', (W, H), (5, 8, 15, 255))
    # 微弱顶部光晕
    glow = Image.new('L', (1, 420))
    gp = glow.load()
    for y in range(420):
        gp[0, y] = int(26 * (1 - y / 420.0) ** 1.6)
    layer = Image.new('RGBA', (W, 420), (40, 110, 190, 20))
    layer.putalpha(glow.resize((W, 420)).point(lambda v: min(255, v * 9)))
    base.alpha_composite(layer, (0, 0))
    d = ImageDraw.Draw(base)

    # 顶栏
    f_tag = font(F_BOLD, 22)
    f_title = font(F_BOLD, 68)
    f_title_en = font(F_BOLD, 32)
    f_sub = font(F_REG, 24)
    draw_tracked(d, (86, 52), '移山计划 · 地月方舟  /  EARTHGAME', f_tag, GOLD + (240,), 2.0)
    d.rectangle([78, 92, 84, 172], fill=GOLD + (255,))
    d.text((104, 86), '场景展示', font=f_title, fill=INK + (255,))
    tw = d.textlength('场景展示', font=f_title)
    draw_tracked(d, (104 + tw + 28, 122), 'SCENE SHOWCASE', f_title_en, (127, 233, 255, 235), 4.0)
    d.text((106, 180), '5 件展品回到各自的规划用途  ·  Blender 5.3 无头管线（bpy 程序化场景 + Cycles OptiX GPU，160 SPP）',
           font=f_sub, fill=(172, 188, 204, 240))

    margin, gap = 48, 28
    cols, rows = 3, 2
    cw = (W - 2 * margin - (cols - 1) * gap) // cols
    ch = round(cw * 9 / 16)
    top = 246
    for i, sc in enumerate(SCENES):
        col, row = i % cols, i // cols
        x = margin + col * (cw + gap)
        y = top + row * (ch + 24)
        a = assets[sc['id']]
        accent = hex_rgb(a['color'])
        thumb = Image.open(os.path.join(RAW, sc['id'] + '.png')).convert('RGB').resize((cw, ch), Image.LANCZOS)
        thumb = add_glow(thumb, 206, 6, 1.8)
        tmask = vgrad((cw, ch), 0, 228, ch - 150, ch - 40)
        thumb = darken_region(thumb, tmask)
        base.alpha_composite(thumb.convert('RGBA'), (x, y))
        dd = ImageDraw.Draw(base)
        dd.rectangle([x, y, x + cw - 1, y + ch - 1], outline=accent + (110,), width=2)
        f_no = font(F_BOLD, 20)
        f_nm = font(F_BOLD, 30)
        f_en = font(F_REG, 15)
        dd.rectangle([x + 18, y + ch - 62, x + 64, y + ch - 57], fill=accent + (255,))
        dd.text((x + 18, y + ch - 48), sc['no'], font=f_no, fill=accent + (255,))
        dd.text((x + 60, y + ch - 54), sc['title'], font=f_nm, fill=INK + (255,))
        dd.text((x + 20, y + 14), sc['en'], font=f_en, fill=(215, 228, 240, 205))
        # 右上角展品名
        f_chip = font(F_REG, 16)
        chip_txt = '%s  ·  %s TRIS' % (a['name'], format(a['tris'], ','))
        cwid = dd.textlength(chip_txt, font=f_chip)
        dd.rounded_rectangle([x + cw - cwid - 32, y + 12, x + cw - 14, y + 42], radius=15,
                             fill=(4, 10, 18, 170), outline=accent + (170,), width=1)
        dd.text((x + cw - cwid - 23, y + 17), chip_txt, font=f_chip, fill=(226, 236, 245, 240))

    # 第 6 格：信息面板
    x = margin + 2 * (cw + gap)
    y = top + (ch + 24)
    dd = ImageDraw.Draw(base)
    dd.rounded_rectangle([x, y, x + cw, y + ch], radius=10, fill=(8, 14, 24, 255),
                         outline=(127, 233, 255, 130), width=2)
    f_k = font(F_BOLD, 20)
    f_big = font(F_BOLD, 40)
    f_p = font(F_REG, 19)
    draw_tracked(dd, (x + 28, y + 24), '5 EXHIBITS  ·  5 SCENES  ·  45,732 TRIS', f_k, GOLD + (240,), 1.6)
    dd.text((x + 28, y + 54), '场景即用途', font=f_big, fill=INK + (255,))
    yy = y + 118
    for sc in SCENES:
        a = assets[sc['id']]
        ac = hex_rgb(a['color'])
        dd.ellipse([x + 30, yy + 10, x + 40, yy + 20], fill=ac + (255,))
        f_n = font(F_BOLD, 20)
        dd.text((x + 50, yy), sc['no'], font=f_n, fill=ac + (255,))
        dd.text((x + 90, yy - 1), a['name'], font=font(F_BOLD, 21), fill=INK + (240,))
        w1 = dd.textlength(a['name'], font=font(F_BOLD, 21))
        dd.text((x + 90 + w1 + 12, yy + 2), '→  ' + sc['title'], font=f_p, fill=(160, 178, 196, 235))
        yy += 39
    dd.line([(x + 28, y + ch - 58), (x + cw - 28, y + ch - 58)], fill=(90, 110, 130, 110), width=1)
    dd.text((x + 28, y + ch - 44), 'Blender 5.3 无头 Cycles  ·  RTX 5060 OptiX  ·  160 SPP  ·  AgX',
            font=font(F_REG, 17), fill=(132, 150, 168, 235))

    save_jpg(base.convert('RGB'), BOARD, quality=94)


def main():
    assets = load_assets()
    os.makedirs(OUT, exist_ok=True)
    for i, sc in enumerate(SCENES):
        if os.path.exists(os.path.join(RAW, sc['id'] + '.png')):
            compose_card(sc, assets[sc['id']], i, len(SCENES))
        else:
            print('[compose-scenes] skip (missing raw):', sc['id'])
    if all(os.path.exists(os.path.join(RAW, sc['id'] + '.png')) for sc in SCENES):
        compose_board(assets)


if __name__ == '__main__':
    main()