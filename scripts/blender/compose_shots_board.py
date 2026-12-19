"""
建模展示馆 · 多机位分镜板（阶段 AC）

从 docs/showcase/motion/<id>.mp4 每条短片抽取 3 个镜头中点帧
（A 远景建立 t=0.75 s / B 中景主体 t=2.25 s / C 特写细节 t=3.50 s），
排版为 5 行 × 3 列的分镜联系板：
  docs/showcase/scenes/shots-board.jpg（2400 × 约 2210，2× 超采样抽取后缩到 664×374）

用法：python scripts/blender/compose_shots_board.py
"""
import os
import subprocess
import sys

import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import compose_scenes as CS  # noqa: E402

ROOT = CS.ROOT
MOTION = os.path.join(ROOT, 'docs', 'showcase', 'motion')
WORK = os.path.join(ROOT, '.tmp', 'showcase', 'shots-board')
OUT = os.path.join(ROOT, 'docs', 'showcase', 'scenes', 'shots-board.jpg')

INK = CS.INK
MUTED = CS.MUTED
GOLD = CS.GOLD
CYAN = (127, 233, 255)

# (代号, 中文名, 时间段文案, 抽帧时间 s)
SHOTS = [
    ('A', '远景建立', '0.0 – 1.5 s', 0.75),
    ('B', '中景主体', '1.5 – 3.0 s', 2.25),
    ('C', '特写细节', '3.0 – 4.0 s', 3.50),
]


def ffmpeg_exe():
    try:
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return 'ffmpeg'


def extract_frame(sid, t, path):
    cmd = [
        ffmpeg_exe(), '-hide_banner', '-loglevel', 'error', '-y',
        '-ss', '%.2f' % t, '-i', os.path.join(MOTION, sid + '.mp4'),
        '-frames:v', '1', '-vf', 'scale=1328:747:flags=lanczos', '-q:v', '2', path,
    ]
    subprocess.run(cmd, check=True)


def vgrad_alpha(size, a_start, a_end, y0, y1):
    w, h = size
    m = Image.new('L', (w, h), 0)
    px = m.load()
    for y in range(h):
        if y < y0:
            a = a_start
        elif y > y1:
            a = a_end
        else:
            k = (y - y0) / float(y1 - y0)
            a = a_start + (a_end - a_start) * k
        for x in range(w):
            px[x, y] = int(a)
    return m


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def main():
    os.makedirs(WORK, exist_ok=True)
    assets = CS.load_assets()
    frames = {}
    for sc in CS.SCENES:
        sid = sc['id']
        for code, _, _, t in SHOTS:
            p = os.path.join(WORK, '%s_%s.jpg' % (sid, code))
            extract_frame(sid, t, p)
            frames[(sid, code)] = p

    W = 2400
    margin = 44
    left_w = 334
    gap_x = 16
    row_gap = 18
    cw = (W - margin * 2 - left_w - gap_x * 3) // 3
    ch = round(cw * 9 / 16)
    header_h = 212
    footer_h = 58
    H = header_h + len(CS.SCENES) * (ch + row_gap) - row_gap + footer_h

    base = Image.new('RGBA', (W, H), (5, 8, 15, 255))
    # 顶部微弱光晕（与 scenes-board 同风格）
    glow = Image.new('L', (1, 420))
    gp = glow.load()
    for y in range(420):
        gp[0, y] = int(26 * (1 - y / 420.0) ** 1.6)
    layer = Image.new('RGBA', (W, 420), (40, 110, 190, 20))
    layer.putalpha(glow.resize((W, 420)).point(lambda v: min(255, v * 9)))
    base.alpha_composite(layer, (0, 0))
    d = ImageDraw.Draw(base)

    # ---------------------------------------------------------------- 顶栏
    f_tag = CS.font(CS.F_BOLD, 22)
    f_title = CS.font(CS.F_BOLD, 62)
    f_title_en = CS.font(CS.F_BOLD, 30)
    f_sub = CS.font(CS.F_REG, 22)
    CS.draw_tracked(d, (margin + 38, 46), '移山计划 · 地月方舟  /  EARTHGAME', f_tag, GOLD + (240,), 2.0)
    d.rectangle([margin + 30, 86, margin + 36, 166], fill=GOLD + (255,))
    d.text((margin + 56, 80), '场景分镜 · 多机位', font=f_title, fill=INK + (255,))
    tw = d.textlength('场景分镜 · 多机位', font=f_title)
    CS.draw_tracked(d, (margin + 56 + tw + 26, 114), 'STORYBOARD · 5 SCENES × 3 SHOTS',
                    f_title_en, CYAN + (235,), 3.6)
    d.text((margin + 58, 168),
           '每场景 4.0 s 三段硬切：A 远景建立（0:00–1.5）→ B 中景主体（0:01.5–3.0）→ C 特写细节（0:03.0–4.0）  ·  '
           'Blender 5.3 无头 Cycles 40 SPP · 1600×900 · 24 fps',
           font=f_sub, fill=(172, 188, 204, 240))

    # 右上图例（A/B/C）
    f_leg = CS.font(CS.F_BOLD, 18)
    lx = W - margin - 44
    for code, label, rng, _ in reversed(SHOTS):
        txt = '%s  %s' % (code, label)
        wid = d.textlength(txt, font=f_leg)
        lx -= int(wid + 36)
        d.rounded_rectangle([lx, 92, lx + wid + 24, 128], radius=18, fill=(6, 12, 22, 220),
                            outline=(CYAN + (140,)) if code != 'B' else (GOLD + (160,)), width=1)
        d.ellipse([lx + 10, 104, lx + 20, 114], fill=(CYAN if code != 'B' else GOLD) + (255,))
        d.text((lx + 28, 96), txt, font=f_leg, fill=(226, 236, 245, 240))
        lx -= 10
    f_leg2 = CS.font(CS.F_REG, 15)
    leg2 = '镜头切换点：1.50 s（帧 37） / 3.00 s（帧 73） · 时间线标记绑定三机位'
    d.text((W - margin - d.textlength(leg2, font=f_leg2), 140), leg2,
           font=f_leg2, fill=(130, 150, 170, 225))

    # ---------------------------------------------------------------- 5 行 × 3 列
    f_no = CS.font(CS.F_BOLD, 50)
    f_nm = CS.font(CS.F_BOLD, 29)
    f_en = CS.font(CS.F_REG, 12)
    f_ex = CS.font(CS.F_BOLD, 19)
    f_meta = CS.font(CS.F_REG, 14)
    f_chip = CS.font(CS.F_BOLD, 17)
    f_ts = CS.font(CS.F_BOLD, 15)

    for i, sc in enumerate(CS.SCENES):
        sid = sc['id']
        a = assets[sid]
        accent = hex_rgb(a['color'])
        y = header_h + i * (ch + row_gap)

        # 左侧行头
        d.rectangle([margin, y + 6, margin + 6, y + ch - 6], fill=accent + (255,))
        d.text((margin + 18, y - 2), sc['no'], font=f_no, fill=accent + (255,))
        tx = margin + 96
        d.text((tx, y + 4), sc['title'], font=f_nm, fill=INK + (255,))
        d.text((tx, y + 46), sc['en'].split(' · ')[0], font=f_en, fill=(158, 178, 196, 235))
        d.text((tx, y + 74), a['name'], font=f_ex, fill=(232, 240, 247, 245))
        d.text((tx, y + 102), '%s TRIS  ·  4.0 s  ·  3 镜头' % format(a['tris'], ','),
               font=f_meta, fill=(140, 158, 176, 235))
        d.text((tx, y + 124), '硬切 1.50 s / 3.00 s', font=f_meta, fill=(120, 140, 160, 225))
        # 三段比例条（1.5 / 1.5 / 1.0 s）
        bar_y = y + ch - 34
        bar_w = left_w - 40
        bx = margin + 22
        segs = [('A', 1.5 / 4.0, CYAN), ('B', 1.5 / 4.0, GOLD), ('C', 1.0 / 4.0, accent)]
        for k, (code, frac, col) in enumerate(segs):
            sw = int(bar_w * frac) - (3 if k < 2 else 0)
            d.rounded_rectangle([bx, bar_y, bx + sw, bar_y + 10], radius=4, fill=col + (215,))
            bx += sw + 3
        d.text((margin + 22, bar_y + 16), '0:00        0:01.5        0:03        0:04',
               font=CS.font(CS.F_REG, 12), fill=(120, 140, 160, 220))

        # 三格镜头
        for ci, (code, label, rng, t) in enumerate(SHOTS):
            x = margin + left_w + ci * (cw + gap_x)
            im = Image.open(frames[(sid, code)]).convert('RGB').resize((cw, ch), Image.LANCZOS)
            # 轻微提亮 / 锐化，保证缩略图清晰
            im = im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=65, threshold=2))
            base.alpha_composite(im.convert('RGBA'), (x, y))
            dd = ImageDraw.Draw(base)
            dd.rectangle([x, y, x + cw - 1, y + ch - 1], outline=accent + (120,), width=2)
            # 左上镜头徽标
            badge = '%s · %s' % (code, label)
            bw = int(dd.textlength(badge, font=f_chip))
            dd.rounded_rectangle([x + 12, y + 12, x + 12 + bw + 26, y + 46], radius=17,
                                 fill=(4, 10, 18, 190), outline=accent + (170,), width=1)
            dd.ellipse([x + 21, y + 24, x + 33, y + 36], fill=accent + (255,))
            dd.text((x + 40, y + 20), badge, font=f_chip, fill=(232, 240, 247, 245))
            # 右上帧号
            idx_txt = '%s-%s' % (sc['no'], code)
            iw = int(dd.textlength(idx_txt, font=f_ts))
            dd.rounded_rectangle([x + cw - iw - 32, y + 12, x + cw - 12, y + 42], radius=15,
                                 fill=(4, 10, 18, 170), outline=(120, 140, 160, 130), width=1)
            dd.text((x + cw - iw - 22, y + 17), idx_txt, font=f_ts, fill=(214, 226, 238, 240))
            # 左下时间区间 + 右下抽帧时刻（距底边留 22 px 安全距）
            dd.text((x + 16, y + ch - 46), rng, font=CS.font(CS.F_BOLD, 16), fill=(238, 245, 252, 238))
            dd.text((x + cw - 132, y + ch - 43), 'frame @ %.2f s' % t,
                    font=CS.font(CS.F_REG, 14), fill=(196, 210, 224, 225))

    # ---------------------------------------------------------------- 底栏
    fy = H - 42
    d.line([(margin, fy - 10), (W - margin, fy - 10)], fill=(90, 110, 130, 90), width=1)
    d.text((margin, fy), 'STAGE AD · 多机位硬切（1.5 s / 3.0 s）+ EVA 宇航员角色动画 · 分镜帧抽取自 docs/showcase/motion/*.mp4 · '
                         '每场景 3 台相机（同一时间线标记硬切） · 合成：Pillow + FFmpeg',
           font=CS.font(CS.F_REG, 17), fill=(138, 156, 174, 235))
    right_txt = 'EARTHGAME  ·  MODEL GALLERY  ·  2026.12'
    f_right = CS.font(CS.F_BOLD, 16)
    d.text((W - margin - d.textlength(right_txt, font=f_right), fy), right_txt,
           font=f_right, fill=GOLD + (225,))

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    base.convert('RGB').save(OUT, quality=93, optimize=True)
    print('[shots-board] ->', OUT, base.size)


if __name__ == '__main__':
    main()