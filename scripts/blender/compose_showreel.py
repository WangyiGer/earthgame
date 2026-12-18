"""
建模展示馆 · 合辑短片（场景展示 showreel，Pillow + FFmpeg）

输入：
  docs/showcase/motion/<id>.mp4    5 条 4 s 单场景动效短片（render_gallery_scenes.py --anim）
  src/three/gallery-assets.ts      展品元数据（单一事实源）
输出：
  docs/showcase/motion/showreel.mp4  1600×900 · 24 fps · H.264 + AAC 立体声 · 约 23 s（片头卡 + 5 场景 + 片尾卡，
                                     0.5 s xfade 交叉淡入淡出，每场景叠加章节 / 标题 / 说明字幕层；
                                     配乐 + 音效由 compose_showreel_audio.py 纯 NumPy 程序化合成后混流）

用法：python scripts/blender/compose_showreel.py
      （配乐合成需要 numpy：脚本会自动寻找带 numpy 的解释器，优先 Blender 5.3 自带 Python）
"""
import os
import random
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import compose_scenes as CS  # noqa: E402

ROOT = CS.ROOT
MOTION = os.path.join(ROOT, 'docs', 'showcase', 'motion')
WORK = os.path.join(ROOT, '.tmp', 'showcase', 'showreel')
OUT = os.path.join(MOTION, 'showreel.mp4')

W, H = 1600, 900
FPS = 24
TITLE_DUR = 3.0
CLIP_DUR = 4.0
OUTRO_DUR = 3.0
XFADE = 0.5

WHITE = (238, 245, 252)
GOLD = (255, 196, 110)


# ---------------------------------------------------------------- helpers
def space_bg(seed=7, tint_top=(14, 26, 46), tint_bot=(2, 4, 9)):
    """深空渐变底 + 蓝金径向光晕 + 稀疏星点 + 暗角。"""
    rng = random.Random(seed)
    base = Image.new('RGB', (W, H), tint_bot)
    px = base.load()
    for y in range(H):
        t = y / float(H - 1)
        c = tuple(int(tint_top[i] + (tint_bot[i] - tint_top[i]) * (t ** 0.8)) for i in range(3))
        for x in range(W):
            px[x, y] = c
    # 冷蓝光晕（中上）+ 暖金微光（左下）
    glow_blue = Image.new('L', (W // 4, H // 4), 0)
    gd = ImageDraw.Draw(glow_blue)
    gd.ellipse([60, -40, W // 4 - 20, 150], fill=120)
    glow_blue = glow_blue.resize((W, H)).filter(ImageFilter.GaussianBlur(140))
    blue_layer = Image.new('RGB', (W, H), (26, 74, 132))
    base = Image.composite(blue_layer, base, glow_blue.point(lambda v: int(v * 0.42)))
    glow_gold = Image.new('L', (W // 4, H // 4), 0)
    gd = ImageDraw.Draw(glow_gold)
    gd.ellipse([-90, 150, 140, H // 4 + 40], fill=150)
    glow_gold = glow_gold.resize((W, H)).filter(ImageFilter.GaussianBlur(170))
    gold_layer = Image.new('RGB', (W, H), (92, 56, 20))
    base = Image.composite(gold_layer, base, glow_gold.point(lambda v: int(v * 0.45)))
    # 星点
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for _ in range(180):
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        r = rng.choice([0.5, 0.6, 0.8, 0.9, 1.1, 1.5])
        a = int(rng.uniform(40, 165))
        col = rng.choice([(255, 255, 255), (200, 222, 255), (255, 232, 198)])
        d.ellipse([x - r, y - r, x + r, y + r], fill=col + (a,))
    # 暗角
    vig = CS.vgrad((W, H), 70, 0, 0, 190)
    vig2 = CS.vgrad((W, H), 0, 120, H - 260, H)
    base = CS.darken_region(base, vig, (0, 0, 0))
    base = CS.darken_region(base, vig2, (0, 0, 0))
    return Image.alpha_composite(base.convert('RGBA'), ov)


def save_png_rgba(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path)


def star_mark(d, x, y, r, col):
    d.ellipse([x - r, y - r, x + r, y + r], fill=col)


# ---------------------------------------------------------------- title card
def make_title_card(total_tris):
    img = space_bg(seed=11)
    d = ImageDraw.Draw(img)
    CS.corner_brackets(d, (W, H), GOLD, inset=46, length=44, width=3, alpha=190)

    # 眉标
    f_eyebrow = CS.font(CS.F_BOLD, 22)
    star_mark(d, 116, 132, 6, GOLD + (255,))
    CS.draw_tracked(d, (136, 118), '移山计划 · 地月方舟', f_eyebrow, (210, 224, 238, 235), 3.0)
    eyebrow_w = CS.tracked_width(d, '移山计划 · 地月方舟', f_eyebrow, 3.0)
    CS.draw_tracked(d, (136 + eyebrow_w + 22, 118), '/  EARTHGAME', f_eyebrow, GOLD + (240,), 3.0)

    # 主标题
    f_big = CS.font(CS.F_BOLD, 104)
    f_en = CS.font(CS.F_BOLD, 30)
    title = '建模展示馆'
    tw = CS.tracked_width(d, title, f_big, 10.0)
    draw_x = (W - tw) / 2.0
    CS.draw_tracked(d, (draw_x + 3, 306), title, f_big, (0, 0, 0, 120), 10.0)
    CS.draw_tracked(d, (draw_x, 302), title, f_big, WHITE + (255,), 10.0)
    en = 'B L E N D E R   A T E L I E R   ·   S C E N E   S H O W R E E L'
    ew = d.textlength(en, font=f_en)
    d.text(((W - ew) / 2.0, 456), en, font=f_en, fill=GOLD + (255,))

    # 金色分隔线
    d.rectangle([W / 2 - 190, 512, W / 2 + 190, 514], fill=GOLD + (230,))

    # 副标
    f_sub = CS.font(CS.F_REG, 26)
    sub = '5 件手工硬表面展品  ·  5 个规划场景  ·  %s 三角面' % format(total_tris, ',')
    sw = d.textlength(sub, font=f_sub)
    d.text(((W - sw) / 2.0, 540), sub, font=f_sub, fill=(208, 220, 234, 240))

    # 底部标签胶囊
    f_chip = CS.font(CS.F_REG, 19)
    chips = ['贴图级 PBR 展品', '真体积尾焰 / 光柱 · 4D 湍流', '地球自转 · 云层漂移', '景深跟焦 · 配乐音效']
    widths = [d.textlength(c, font=f_chip) + 40 for c in chips]
    gap = 16
    total = sum(widths) + gap * (len(chips) - 1)
    x = (W - total) / 2.0
    y = 636
    for c, cw in zip(chips, widths):
        d.rounded_rectangle([x, y, x + cw, y + 40], radius=20, fill=(6, 14, 26, 150),
                            outline=(120, 156, 190, 150), width=1)
        d.text((x + 20, y + 6), c, font=f_chip, fill=(196, 212, 228, 235))
        x += cw + gap

    # 底部小字
    f_foot = CS.font(CS.F_REG, 17)
    foot = 'BLENDER 5.3 无头 Cycles 管线  ·  1600×900  ·  24 FPS  ·  2026.12'
    fw = d.textlength(foot, font=f_foot)
    d.text(((W - fw) / 2.0, 796), foot, font=f_foot, fill=(128, 148, 168, 220))
    return img.convert('RGB')


# ---------------------------------------------------------------- outro card
def make_outro_card(total_tris, total_maps):
    img = space_bg(seed=23)
    d = ImageDraw.Draw(img)
    CS.corner_brackets(d, (W, H), GOLD, inset=46, length=44, width=3, alpha=190)

    f_eyebrow = CS.font(CS.F_BOLD, 22)
    star_mark(d, 116, 132, 6, GOLD + (255,))
    CS.draw_tracked(d, (136, 118), '移山计划 · 地月方舟  /  EARTHGAME', f_eyebrow, (210, 224, 238, 235), 3.0)

    f_big = CS.font(CS.F_BOLD, 78)
    CS.draw_tracked(d, (104, 196), '建模展示馆 · 场景展示', f_big, WHITE + (255,), 4.0)
    d.rectangle([106, 310, 106 + 240, 313], fill=GOLD + (235,))
    f_en = CS.font(CS.F_BOLD, 24)
    CS.draw_tracked(d, (108, 330), 'BLENDER ATELIER  ·  SCENE SHOWCASE', f_en, GOLD + (250,), 2.4)

    # 数据条
    f_num = CS.font(CS.F_BOLD, 52)
    f_lab = CS.font(CS.F_REG, 19)
    stats = [
        (str(5), 'EXHIBITS / 展品'),
        (str(5), 'SCENES / 场景'),
        (format(total_tris, ','), 'TRIS / 三角面'),
        (str(total_maps), 'PBR MAPS / 贴图'),
    ]
    x = 106
    for i, (num, lab) in enumerate(stats):
        d.text((x, 436), num, font=f_num, fill=WHITE + (255,))
        nw = d.textlength(num, font=f_num)
        d.text((x, 508), lab, font=f_lab, fill=(150, 170, 190, 235))
        x += max(nw, 172) + 74
        if i < len(stats) - 1:
            d.rectangle([x - 40, 446, x - 39, 528], fill=(96, 118, 140, 110))

    # 说明
    f_p = CS.font(CS.F_REG, 24)
    lines = [
        '5 件贴图级 PBR 展品（512² BaseColor / ORM / Normal 内嵌 WebP）放回各自规划用途的月面与轨道场景。',
        '真体积尾焰与光柱含 4D 湍流扰动；地球自转、云层独立漂移，相机景深跟焦主体。',
        '本片由 5 条 4 秒单场景动效短片经 0.5 s 交叉转场剪辑而成，含片头卡、章节字幕与片尾卡。',
    ]
    for i, ln in enumerate(lines):
        d.text((106, 600 + i * 40), ln, font=f_p, fill=(204, 216, 230, 240))

    f_foot = CS.font(CS.F_REG, 17)
    d.text((106, 804), 'RENDER: Blender 5.3 无头 Cycles (OptiX GPU)  ·  COMPOSE: Pillow + FFmpeg  ·  SCORE: NumPy 程序化合成  ·  2026.12',
           font=f_foot, fill=(128, 148, 168, 220))
    return img.convert('RGB')


# ---------------------------------------------------------------- scene overlay
def make_scene_overlay(sc, asset, index, total):
    accent = CS.hex_rgb(asset['color'])
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    # 顶部 / 底部渐变压暗（与场景展示卡同款，保证字幕可读）
    img = CS.darken_region(img, CS.vgrad((W, H), 190, 0, 0, 190))
    img = CS.darken_region(img, CS.vgrad((W, H), 0, 232, H - 400, H - 110))
    side = Image.new('L', (W, H), 0)
    sp = side.load()
    for yy in range(H - 290, H):
        t = (yy - (H - 290)) / 290.0
        for xx in range(0, 1040, 4):
            s = max(0.0, 1.0 - xx / 1040.0) ** 1.5
            v = int(104 * t * s)
            for k in range(4):
                if xx + k < W:
                    sp[xx + k, yy] = v
    img = CS.darken_region(img, side)

    d = ImageDraw.Draw(img)
    CS.corner_brackets(d, (W, H), accent, inset=34, length=30, width=3, alpha=165)

    # 顶部左：章节胶囊
    f_tag = CS.font(CS.F_BOLD, 20)
    f_no = CS.font(CS.F_BOLD, 20)
    d.ellipse([64, 62, 74, 72], fill=accent + (255,))
    tag = 'BLENDER ATELIER  ·  场景展示'
    scene_no = 'SCENE %s / %02d' % (sc['no'], total)
    tag_w = 88 + CS.tracked_width(d, tag, f_tag, 1.6) + 18 + d.textlength(scene_no, font=f_no)
    d.rounded_rectangle([74, 44, tag_w + 14, 86], radius=18, fill=(4, 10, 18, 155))
    CS.draw_tracked(d, (88, 52), tag, f_tag, (188, 204, 218, 235), 1.6)
    tw = 88 + CS.tracked_width(d, tag, f_tag, 1.6)
    d.text((tw + 18, 52), scene_no, font=f_no, fill=accent + (255,))

    # 顶部右：展品徽标
    f_badge = CS.font(CS.F_BOLD, 18)
    badge = '展品 %s · %s · %s TRIS' % (sc['no'], asset['name'], format(asset['tris'], ','))
    bw = d.textlength(badge, font=f_badge)
    bx1, by0 = W - 56, 44
    bx0, by1 = bx1 - bw - 40, by0 + 40
    d.rounded_rectangle([bx0, by0, bx1, by1], radius=20, fill=(4, 12, 20, 165),
                        outline=accent + (210,), width=2)
    d.text((bx0 + 20, by0 + 8), badge, font=f_badge, fill=(228, 238, 246, 245))

    # 底部左侧字幕块
    left = 64
    f_en = CS.font(CS.F_BOLD, 21)
    f_title = CS.font(CS.F_BOLD, 58)
    f_desc = CS.font(CS.F_REG, 22)
    lines = CS.wrap_text(d, sc['desc'], f_desc, 980, 2)

    y_title = H - 210
    y_div = y_title - 14
    y_en = y_div - 30
    for i, ln in enumerate(lines):
        d.text((left, H - 106 + i * 32), ln, font=f_desc, fill=(206, 218, 230, 240))
    d.text((left, y_title), sc['title'], font=f_title, fill=WHITE + (255,))
    d.rectangle([left, y_div, left + 300, y_div + 2], fill=accent + (235,))
    CS.draw_tracked(d, (left + 2, y_en), sc['en'], f_en, accent + (255,), 2.0)

    # 右下淡序号
    f_ghost = CS.font(CS.F_BOLD, 132)
    gx = W - 58 - d.textlength(sc['no'], font=f_ghost)
    d.text((gx, H - 180), sc['no'], font=f_ghost, fill=(255, 255, 255, 30))
    return img


# ---------------------------------------------------------------- ffmpeg assembly
def ffmpeg_exe():
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def find_numpy_python():
    """找一个能 import numpy 的解释器来跑配乐合成：环境变量 → 当前解释器 → Blender 自带 Python。"""
    import glob
    cands = [os.environ.get('SHOWREEL_NUMPY_PY'), sys.executable]
    cands += sorted(glob.glob('C:/Program Files/Blender Foundation/Blender 5.*/*/python/bin/python.exe'), reverse=True)
    for py in cands:
        if not py or not os.path.exists(py):
            continue
        try:
            r = subprocess.run([py, '-c', 'import numpy'], capture_output=True, timeout=30)
            if r.returncode == 0:
                return py
        except Exception:
            continue
    return None


def build_score(wav_path):
    """调用 compose_showreel_audio.py 生成 23.00 s 立体声配乐 WAV；返回 wav 路径或 None。"""
    py = find_numpy_python()
    if not py:
        print('[showreel] WARN: 未找到带 numpy 的 Python，跳过配乐（输出无声版）')
        return None
    script = os.path.join(HERE, 'compose_showreel_audio.py')
    r = subprocess.run([py, script, '--out', wav_path], capture_output=True, text=True,
                       encoding='utf-8', errors='replace')
    if r.returncode != 0 or not os.path.exists(wav_path):
        print(r.stdout[-600:])
        print(r.stderr[-1200:])
        print('[showreel] WARN: 配乐合成失败，跳过音轨')
        return None
    for ln in (r.stdout or '').splitlines():
        print(ln)
    return wav_path


def build_showreel(overlays):
    os.makedirs(WORK, exist_ok=True)
    title_png = os.path.join(WORK, 'title.png')
    outro_png = os.path.join(WORK, 'outro.png')
    assets_meta = CS.load_assets()
    total_tris = sum(a['tris'] for a in assets_meta.values())
    # maps 字段不在 compose_scenes.load_assets() 的解析范围里，这里直接从元数据文件数
    import re
    ts_text = open(CS.TS, encoding='utf-8').read()
    total_maps = sum(int(m) for m in re.findall(r'maps: (\d+)', ts_text)) or 45
    make_title_card(total_tris).save(title_png)
    make_outro_card(total_tris, total_maps).save(outro_png)

    args = [ffmpeg_exe(), '-y', '-hide_banner', '-loglevel', 'error']
    # 0 片头卡（3 s 循环静止图）
    args += ['-loop', '1', '-framerate', str(FPS), '-t', str(TITLE_DUR), '-i', title_png]
    # 1..5 五条场景短片
    for sc in CS.SCENES:
        args += ['-i', os.path.join(MOTION, sc['id'] + '.mp4')]
    # 6 片尾卡（3 s 循环静止图）
    args += ['-loop', '1', '-framerate', str(FPS), '-t', str(OUTRO_DUR), '-i', outro_png]
    # 7..11 五张字幕叠加层（RGBA PNG，4 s）
    for i, ov in enumerate(overlays):
        p = os.path.join(WORK, 'overlay_%s.png' % CS.SCENES[i]['id'])
        ov.save(p)
        args += ['-loop', '1', '-framerate', str(FPS), '-t', str(CLIP_DUR), '-i', p]

    fc = []
    norm = 'fps=%d,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS' % FPS
    fc.append('[0:v]%s,fade=t=in:st=0:d=0.5[t0]' % norm)
    for i in range(5):
        clip_idx = 1 + i
        ov_idx = 7 + i
        fc.append('[%d:v]%s[c%d]' % (clip_idx, norm, i + 1))
        fc.append('[%d:v]fps=%d,format=rgba,settb=AVTB,setpts=PTS-STARTPTS[ov%d]' % (ov_idx, FPS, i + 1))
        fc.append('[c%d][ov%d]overlay=0:0:shortest=1,format=yuv420p,fps=%d,settb=AVTB,setpts=PTS-STARTPTS[o%d]'
                  % (i + 1, i + 1, FPS, i + 1))
    fc.append('[6:v]%s,fade=t=out:st=%.2f:d=0.5[t1]' % (norm, OUTRO_DUR - 0.5))

    # xfade 链：offset 按累计输出时长递推
    cur_label = 't0'
    cur_dur = TITLE_DUR
    chain = ['o1', 'o2', 'o3', 'o4', 'o5', 't1']
    for k, nxt in enumerate(chain):
        out_lab = 'x%d' % (k + 1) if k < len(chain) - 1 else 'vout'
        offset = cur_dur - XFADE
        fc.append('[%s][%s]xfade=transition=fade:duration=%.2f:offset=%.2f[%s]' % (cur_label, nxt, XFADE, offset, out_lab))
        nxt_dur = OUTRO_DUR if nxt == 't1' else CLIP_DUR
        cur_dur = offset + nxt_dur
        cur_label = out_lab
    total_dur = cur_dur

    # 配乐（输入索引 12，追加在 5 张字幕层之后）
    score_wav = build_score(os.path.join(WORK, 'score.wav'))
    if score_wav:
        args += ['-i', score_wav]

    args += ['-filter_complex', ';'.join(fc), '-map', '[vout]']
    if score_wav:
        args += ['-map', '12:a', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2']
    args += ['-r', str(FPS),
             '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p',
             '-movflags', '+faststart', '-t', '%.2f' % total_dur, OUT]
    print('[showreel] ffmpeg filter_complex: %d nodes, target %.2f s, audio: %s'
          % (len(fc), total_dur, 'AAC 192k stereo' if score_wav else 'none'))
    proc = subprocess.run(args, capture_output=True, text=True, encoding='utf-8', errors='replace')
    if proc.returncode not in (0, 1) or not os.path.exists(OUT):
        print(proc.stderr[-1200:])
        raise SystemExit('ffmpeg failed for showreel')
    print('[showreel] wrote', os.path.relpath(OUT, ROOT), os.path.getsize(OUT) // 1024, 'KB',
          'duration %.2f s' % total_dur)


def main():
    assets = CS.load_assets()
    overlays = []
    for i, sc in enumerate(CS.SCENES):
        overlays.append(make_scene_overlay(sc, assets[sc['id']], i + 1, len(CS.SCENES)))
    build_showreel(overlays)


if __name__ == '__main__':
    main()