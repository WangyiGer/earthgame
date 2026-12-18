"""建模展示馆展品 · 贴图级 PBR 细节烘焙补全（在 Blender 内运行）

对 *.tmp/blender-gallery/work/<id>_mat.blend 的每个 Principled 材质：
  1. 用 numpy 程序化生成 3 张 512² 可平铺贴图（写入 .tmp/blender-gallery/textures/<material>/）：
     - albedo.png  （sRGB：基色 × 细纹/斑驳/磨损/掉漆变化）
     - orm.png     （Non-Color：R=AO 1.0 / G=Roughness / B=Metallic —— glTF 标准 ORM 通道）
     - normal.png  （Non-Color：切线空间法线，由程序化高度场求梯度生成）
  2. 重写节点树为 glTF 导出兼容的规范接线：
     TexCoord(UV) → Mapping(Scale) → [albedo | orm | normal]
       albedo.Color → Principled.BaseColor
       orm → SeparateColor: Green → Roughness, Blue → Metallic
       normal → NormalMap → Principled.Normal
  3. 另存为 <id>_tex.blend，并打印 OBJECTS::[...] 供宿主脚本调用 export_asset。

风格由材质名子串决定：Titanium / Aluminum（拉丝金属）、Copper（锤纹 + 铜绿斑）、
Iron（铸铁砂眼）、Paint（清漆橙皮 + 划痕 + 细掉漆）、Glass（微污渍）。
"""
import hashlib
import json
import os
import sys

import bpy
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
WORK = os.path.join(ROOT, '.tmp', 'blender-gallery', 'work')
TEX_ROOT = os.path.join(ROOT, '.tmp', 'blender-gallery', 'textures')
SIZE = 512

# 风格：uv_scale（每 UV 单位平铺次数）、normal_strength（高度→法线强度）、高度幅度
# 数值取向：法线/粗糙度均为「微表面」量级 —— 金属仍有清晰镜面反射梯度，近看才见拉丝/砂眼/锤纹
STYLES = {
    'titanium': {'uv': 4.0, 'nstr': 0.075, 'hamp': 0.20},
    'aluminum': {'uv': 4.0, 'nstr': 0.065, 'hamp': 0.16},
    'copper': {'uv': 3.5, 'nstr': 0.105, 'hamp': 0.32},
    'iron': {'uv': 3.0, 'nstr': 0.100, 'hamp': 0.36},
    'paint': {'uv': 2.5, 'nstr': 0.070, 'hamp': 0.14},
    'glass': {'uv': 2.0, 'nstr': 0.028, 'hamp': 0.05},
}


def style_of(name):
    n = name.lower()
    if 'titanium' in n:
        return 'titanium'
    if 'aluminum' in n or 'aluminium' in n:
        return 'aluminum'
    if 'copper' in n:
        return 'copper'
    if 'iron' in n:
        return 'iron'
    if 'paint' in n:
        return 'paint'
    if 'glass' in n or 'chrome' in n:
        return 'glass'
    return 'titanium'


# ---------------------------------------------------------------- noise utils
def value_noise(cx, cy, size, rng):
    g = rng.random((cy, cx)).astype(np.float32)
    ys = np.linspace(0, cy, size, endpoint=False)
    xs = np.linspace(0, cx, size, endpoint=False)
    y0 = np.floor(ys).astype(int) % cy
    x0 = np.floor(xs).astype(int) % cx
    y1 = (y0 + 1) % cy
    x1 = (x0 + 1) % cx
    ty = ys - np.floor(ys); tx = xs - np.floor(xs)
    ty = ty * ty * (3 - 2 * ty); tx = tx * tx * (3 - 2 * tx)
    a = g[np.ix_(y0, x0)]; b = g[np.ix_(y0, x1)]; c = g[np.ix_(y1, x0)]; d = g[np.ix_(y1, x1)]
    top = a + (b - a) * tx[None, :]
    bot = c + (d - c) * tx[None, :]
    return top + (bot - top) * ty[:, None]


def fbm(cx, cy, size, rng, octaves=3, persist=0.5):
    out = np.zeros((size, size), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        out += amp * value_noise(cx * (2 ** o), cy * (2 ** o), size, rng)
        tot += amp
        amp *= persist
    return out / tot


def norm01(a):
    lo, hi = float(a.min()), float(a.max())
    return (a - lo) / (hi - lo + 1e-6)


def srgb(c):
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def make_style_maps(style, base_lin, rough0, metal0, seed):
    rng = np.random.default_rng(seed)
    S = SIZE
    streak = fbm(4, 96, S, rng, octaves=3)            # 细密拉丝（沿 x 拉伸 → 竖向长条？cy 大 → y 方向高频）
    streak_h = fbm(96, 4, S, rng, octaves=3)          # 水平方向拉丝
    macro = norm01(fbm(3, 3, S, rng, octaves=3))
    med = norm01(fbm(8, 8, S, rng, octaves=3))
    fine = norm01(fbm(48, 48, S, rng, octaves=2))
    grain = rng.random((S, S)).astype(np.float32)

    if style in ('titanium', 'aluminum'):
        brush = 0.55 * norm01(streak) + 0.45 * norm01(streak_h)
        # 高度场以高频拉丝为主，仅保留少量中频起伏（避免大块"锤纹"感）
        height = 0.72 * brush + 0.18 * fine + 0.10 * med
        # 稀疏划痕：极细高频阈值线
        scr = norm01(fbm(160, 12, S, rng, octaves=2))
        scratch = np.clip((scr - 0.86) / 0.14, 0.0, 1.0)
        h_norm = norm01(height)
        rough = rough0 + (brush - 0.5) * 0.07 + (med - 0.5) * 0.045 - scratch * 0.05 + (macro - 0.5) * 0.035
        var = 1.0 + (brush - 0.5) * 0.04 + (med - 0.5) * 0.035 + (macro - 0.5) * 0.03 + scratch * 0.07
        # 局部氧化暗斑（很淡）
        smudge = np.clip((macro - 0.64) / 0.36, 0.0, 1.0)
        rough = rough + smudge * 0.04
        tint = np.stack([1.0 + 0.0 * var, 1.0 - smudge * 0.02, 1.0 - smudge * 0.04], axis=-1)
    elif style == 'copper':
        hammer = 1.0 - np.abs(fbm(6, 6, S, rng, octaves=2) * 2.0 - 1.0)      # 锤纹凹坑
        hammer = norm01(hammer)
        # 锤纹只占少量权重（细密锤击），细颗粒为主
        h_norm = norm01(0.22 * hammer + 0.22 * med + 0.40 * fine + 0.16 * streak)
        # 铜绿斑（低频阈值）
        pat = fbm(7, 7, S, rng, octaves=3)
        patina = np.clip((pat - 0.60) / 0.16, 0.0, 1.0) * np.clip((med - 0.3) / 0.4, 0.0, 1.0)
        patina_s = patina * patina * (3 - 2 * patina) * 0.65
        brush = norm01(streak)
        rough = rough0 + (brush - 0.5) * 0.06 + (fine - 0.5) * 0.04 + patina_s * 0.13 + (med - 0.5) * 0.035
        var = 1.0 + (brush - 0.5) * 0.04 + (med - 0.5) * 0.04
        tint = np.stack([
            1.0 - patina_s * 0.18,
            1.0 - patina_s * 0.05,
            1.0 - patina_s * 0.20,
        ], axis=-1)
    elif style == 'iron':
        pits = np.clip((fine - 0.72) / 0.28, 0.0, 1.0)
        grain_s = norm01(fbm(128, 128, S, rng, octaves=2))
        h_norm = norm01(0.55 * grain_s + 0.30 * fine + 0.10 * med - pits * 0.18)
        rough = rough0 + (grain_s - 0.5) * 0.07 + (med - 0.5) * 0.05 + pits * 0.06 + (macro - 0.5) * 0.035
        var = 1.0 + (grain_s - 0.5) * 0.09 + (med - 0.5) * 0.06 - pits * 0.18
        tint = np.stack([1.0 - pits * 0.03, 1.0 - pits * 0.05, 1.0 - pits * 0.08], axis=-1)
    elif style == 'paint':
        peel = norm01(fbm(64, 64, S, rng, octaves=2))          # 清漆橙皮
        sweep = norm01(fbm(5, 40, S, rng, octaves=2))          # 擦拭 / 流痕
        chip_mask = fbm(26, 26, S, rng, octaves=3)
        chips = np.clip((chip_mask - 0.70) / 0.08, 0.0, 1.0) * np.clip((fine - 0.4) / 0.4, 0.0, 1.0)
        chips = chips * chips * 0.7
        h_norm = norm01(0.58 * peel + 0.14 * sweep + 0.28 * fine - chips * 0.25)
        rough = rough0 + (peel - 0.5) * 0.05 + (sweep - 0.5) * 0.055 + chips * 0.16 + (macro - 0.5) * 0.03
        var = 1.0 + (sweep - 0.5) * 0.05 + (macro - 0.5) * 0.035 - chips * 0.20
        # 掉漆处露底金属色（偏灰亮）
        tint = np.stack([
            1.0 - chips * 0.12, 1.0 - chips * 0.09, 1.0 - chips * 0.06,
        ], axis=-1)
    else:  # glass
        smear = norm01(fbm(4, 4, S, rng, octaves=2))
        h_norm = norm01(0.8 * fine + 0.2 * med)
        rough = rough0 + (smear - 0.5) * 0.04 + (fine - 0.5) * 0.015
        var = 1.0 + (smear - 0.5) * 0.035
        tint = np.ones((S, S, 3), np.float32)

    # ---- 输出数组
    base_s = srgb(base_lin).astype(np.float32)                # (3,) sRGB
    tint = tint.astype(np.float32)
    albedo = np.clip(var[..., None] * tint * base_s[None, None, :], 0.0, 1.0)

    rough = np.clip(rough, 0.045, 0.96).astype(np.float32)
    metal = np.full((S, S), float(np.clip(metal0, 0.0, 1.0)), np.float32)
    orm = np.stack([np.ones((S, S), np.float32), rough, metal], axis=-1)

    hamp = STYLES[style]['hamp']
    nstr = STYLES[style]['nstr']
    hh = (h_norm - 0.5) * hamp * 12.0
    dhdx = (np.roll(hh, -1, axis=1) - np.roll(hh, 1, axis=1)) * 0.5
    dhdy = (np.roll(hh, -1, axis=0) - np.roll(hh, 1, axis=0)) * 0.5
    nx = -dhdx * nstr
    ny = -dhdy * nstr
    nz = np.ones_like(nx)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    normal = np.stack([nx * inv, ny * inv, nz * inv], axis=-1) * 0.5 + 0.5
    return (albedo.astype(np.float32), orm.astype(np.float32), np.clip(normal, 0, 1).astype(np.float32))


def save_png(arr, path, colorspace):
    h, w, _ = arr.shape
    img = bpy.data.images.new(os.path.basename(path), w, h, alpha=False, float_buffer=False)
    img.colorspace_settings.name = colorspace
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :3] = arr
    img.pixels.foreach_set(rgba.ravel())
    img.file_format = 'PNG'
    img.filepath_raw = path
    img.save()
    bpy.data.images.remove(img)


def patch_material(mat):
    nt = mat.node_tree
    if nt is None:
        return None
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        return None
    style = style_of(mat.name)
    base_lin = tuple(bsdf.inputs['Base Color'].default_value[:3])
    rough0 = float(bsdf.inputs['Roughness'].default_value)
    metal0 = float(bsdf.inputs['Metallic'].default_value)
    seed = int(hashlib.md5(mat.name.encode()).hexdigest()[:8], 16) % (2 ** 31)
    albedo, orm, normal = make_style_maps(style, base_lin, rough0, metal0, seed)

    tdir = os.path.join(TEX_ROOT, mat.name)
    os.makedirs(tdir, exist_ok=True)
    pa = os.path.join(tdir, 'albedo.png')
    po = os.path.join(tdir, 'orm.png')
    pn = os.path.join(tdir, 'normal.png')
    save_png(albedo, pa, 'sRGB')
    save_png(orm, po, 'Non-Color')
    save_png(normal, pn, 'Non-Color')

    # ---- 重写节点树（保留 Principled 其余输入：IOR / Coat / Emission 等）
    for n in list(nt.nodes):
        if n.type not in ('BSDF_PRINCIPLED', 'OUTPUT_MATERIAL'):
            nt.nodes.remove(n)

    def add_img(path, colorspace, label, loc):
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.name = label
        tex.label = label
        tex.location = loc
        im = bpy.data.images.load(path, check_existing=False)
        im.colorspace_settings.name = colorspace
        tex.image = im
        return tex

    tc = nt.nodes.new('ShaderNodeTexCoord'); tc.location = (-1080, 0)
    mp = nt.nodes.new('ShaderNodeMapping'); mp.location = (-880, 0)
    uv_scale = STYLES[style]['uv']
    mp.inputs['Scale'].default_value = (uv_scale, uv_scale, 1.0)
    nt.links.new(tc.outputs['UV'], mp.inputs['Vector'])

    ta = add_img(pa, 'sRGB', 'TEX_Albedo', (-560, 320))
    to = add_img(po, 'Non-Color', 'TEX_ORM', (-560, 40))
    tn = add_img(pn, 'Non-Color', 'TEX_Normal', (-560, -240))
    for t in (ta, to, tn):
        nt.links.new(mp.outputs['Vector'], t.inputs['Vector'])

    sep = nt.nodes.new('ShaderNodeSeparateColor'); sep.location = (-240, 40)
    nt.links.new(to.outputs['Color'], sep.inputs['Color'])
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.location = (-240, -240)
    nm.inputs['Strength'].default_value = 1.0
    nt.links.new(tn.outputs['Color'], nm.inputs['Color'])

    for l in list(nt.links):
        if l.to_node == bsdf and l.to_socket.name in ('Base Color', 'Roughness', 'Metallic', 'Normal'):
            nt.links.remove(l)
    nt.links.new(ta.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.location = (120, 80)
    out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None)
    if out:
        out.location = (420, 80)
    print('[tex] patched %-18s style=%-8s base=%s rough=%.2f metal=%.2f uv=x%.1f' % (
        mat.name, style, tuple(round(c, 2) for c in base_lin), rough0, metal0, uv_scale))
    return {'material': mat.name, 'style': style, 'uv_scale': uv_scale,
            'rough0': round(rough0, 3), 'metal0': round(metal0, 3),
            'albedo': pa, 'orm': po, 'normal': pn}


def main():
    asset_id = os.path.splitext(os.path.basename(bpy.data.filepath))[0]
    if asset_id.endswith('_mat'):
        asset_id = asset_id[:-4]
    patched = []
    for m in list(bpy.data.materials):
        info = patch_material(m)
        if info:
            patched.append(info)
    if not patched:
        print('[tex] WARNING no Principled materials patched in', asset_id, [m.name for m in bpy.data.materials])
    objs = sorted(o.name for o in bpy.data.objects if o.type == 'MESH')
    out_blend = os.path.join(WORK, asset_id + '_tex.blend')
    try:
        bpy.ops.wm.save_as_mainfile(filepath=out_blend)
    except Exception as exc:
        print('[tex] save_as failed:', exc)
        out_blend = bpy.data.filepath
        bpy.ops.wm.save_mainfile()
    print('[tex] SAVED', out_blend)
    print('TEXMETA::' + json.dumps({'asset': asset_id, 'patched': patched}))
    print('OBJECTS::' + json.dumps(objs))


if __name__ == '__main__':
    main()