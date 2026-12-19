"""建模展示馆展品 · 贴图级 PBR 细节烘焙补全（在 Blender 内运行）

对 *.tmp/blender-gallery/work/<id>_mat.blend 的每个 Principled 材质：
  1. 用 numpy 程序化生成 3 张 1024² 可平铺贴图（写入 .tmp/blender-gallery/textures/<material>/）：
     - albedo.png  （sRGB：基色 × 细纹/斑驳/磨损/掉漆变化；非中性材质 ×1/0.92 预补偿顶点色）
     - orm.png     （Non-Color：R=AO 1.0 / G=Roughness / B=Metallic —— glTF 标准 ORM 通道）
     - normal.png  （Non-Color：切线空间法线，由程序化高度场求梯度生成）
  2. 重写节点树为 glTF 导出兼容的规范接线：
     TexCoord(UV) → Mapping(Scale) → [albedo | orm | normal]
       albedo.Color → Principled.BaseColor
       orm → SeparateColor: Green → Roughness, Blue → Metallic
       normal → NormalMap → Principled.Normal
  3. 【阶段 AF】几何烘焙顶点遮罩（无 Cycles、纯 BVH 光线采样）：
     对全部带材质的展品网格（排除 CollarBore 切刀等无材质辅助件）合并世界空间 BVH：
       - AO   ：每顶点绕法线余弦半球 20 条射线（距离 0.18×包围盒对角线，0.14–0.55 m），
                近距命中权重更高，得到缝隙/凹腔遮挡 0.60–1.0
       - 曲率 ：邻接边 ridge = mean(dot(n_v, (p_v-p_nb)/|..|))，正值=凸棱（倒角棱边），
                负值=凹缝；按对象 97/96 分位自适应阈值 smoothstep
       - 磨损 ：凸棱 × 世界坐标高频划痕噪声（边缘掉漆/抛光露底）
       - 积垢 ：凹缝 × 中频噪声，暖褐色偏暗
     按材质风格合成最终线性乘数（基础 0.92，凸棱最多 +0.10~0.13，AO 向下压暗，
     凹缝暖色积垢），写入 FLOAT_COLOR 点域属性 "Col"（glTF COLOR_0，乘 baseColor）。
     玻璃 / 自发光灯芯为中性 (1,1,1) 不参与调制。
  4. 另存为 <id>_tex.blend，并打印 OBJECTS::[...] 供宿主脚本调用 export_asset。

风格由材质名子串决定：Titanium / Aluminum（拉丝金属）、Copper（锤纹 + 铜绿斑）、
Iron（铸铁砂眼）、Paint（清漆橙皮 + 划痕 + 细掉漆）、Glass（微污渍）。
宿主导出需带 `--set export_vertex_color=ACTIVE` 才会把 Col 写进 GLB 的 COLOR_0。
"""
import hashlib
import json
import math
import os
import sys

import bpy
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
WORK = os.path.join(ROOT, '.tmp', 'blender-gallery', 'work')
TEX_ROOT = os.path.join(ROOT, '.tmp', 'blender-gallery', 'textures')
SIZE = 1024

# 顶点遮罩合成常量（albedo 按 1/FLAT 预补偿，平坦面 net = FLAT×BOOST = 1.0）
FLAT = 0.92
ALBEDO_BOOST = 1.0 / FLAT
AO_MIN = 0.66
AO_RAYS = 20

# 风格：uv_scale（每 UV 单位平铺次数）、normal_strength（高度→法线强度）、高度幅度
# 数值取向：法线/粗糙度均为「微表面」量级 —— 金属仍有清晰镜面反射梯度，近看才见拉丝/砂眼/锤纹
# wear = 凸棱磨损提亮增益；dirt = 凹缝积垢强度
STYLES = {
    'titanium': {'uv': 4.0, 'nstr': 0.075, 'hamp': 0.20, 'wear': 0.10, 'dirt': 0.50},
    'aluminum': {'uv': 4.0, 'nstr': 0.065, 'hamp': 0.16, 'wear': 0.09, 'dirt': 0.44},
    'copper': {'uv': 3.5, 'nstr': 0.105, 'hamp': 0.32, 'wear': 0.09, 'dirt': 0.50},
    'iron': {'uv': 3.0, 'nstr': 0.100, 'hamp': 0.36, 'wear': 0.10, 'dirt': 0.90},
    'paint': {'uv': 2.5, 'nstr': 0.070, 'hamp': 0.14, 'wear': 0.13, 'dirt': 0.80},
    'glass': {'uv': 2.0, 'nstr': 0.028, 'hamp': 0.05, 'wear': 0.0, 'dirt': 0.0},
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


def make_style_maps(style, base_lin, rough0, metal0, seed, boost=1.0):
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
    base_s = np.clip(srgb(base_lin) * float(boost), 0.0, 1.0).astype(np.float32)  # (3,) sRGB（含顶点色预补偿）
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
    emit_s = float(bsdf.inputs['Emission Strength'].default_value) if 'Emission Strength' in bsdf.inputs else 0.0
    # 玻璃 / 自发光灯芯：不做顶点色调制，也不做 albedo 预补偿
    neutral = style == 'glass' or emit_s > 1.0
    boost = 1.0 if neutral else ALBEDO_BOOST
    seed = int(hashlib.md5(mat.name.encode()).hexdigest()[:8], 16) % (2 ** 31)
    albedo, orm, normal = make_style_maps(style, base_lin, rough0, metal0, seed, boost)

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
    print('[tex] patched %-18s style=%-8s base=%s rough=%.2f metal=%.2f uv=x%.1f boost=%.2f neutral=%s' % (
        mat.name, style, tuple(round(c, 2) for c in base_lin), rough0, metal0, uv_scale, boost, neutral))
    return {'material': mat.name, 'style': style, 'uv_scale': uv_scale,
            'rough0': round(rough0, 3), 'metal0': round(metal0, 3), 'neutral': bool(neutral),
            'size': SIZE,
            'albedo': pa, 'orm': po, 'normal': pn}


# ---------------------------------------------------------------- 阶段 AF：几何烘焙顶点遮罩
def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (max(e1 - e0, 1e-6)), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def bake_vertex_masks(patched):
    """逐顶点烘焙 AO / 曲率（凸棱+凹缝）/ 磨损 / 积垢 → FLOAT_COLOR 点域属性 Col（线性乘数，glTF COLOR_0）。

    直接写 mesh 数据 API（无需切换编辑模式 / 渲染引擎）；世界空间 BVH 覆盖全部带材质的展品网格。
    """
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree

    info_by_mat = {p['material']: p for p in patched}
    meshes = []
    for o in bpy.data.objects:
        if o.type != 'MESH':
            continue
        me = o.data
        if not len(me.polygons) or not len(me.vertices):
            continue
        if not any(m is not None for m in me.materials):
            continue  # 无材质辅助件（CollarBore 切刀等）不参与烘焙、也不做遮挡体
        meshes.append(o)
    if not meshes:
        return {'objects': 0, 'verts': 0}

    # ---- 合并世界空间三角形 → BVH
    co_all = []
    tris = []
    for o in meshes:
        mw = o.matrix_world
        me = o.data
        base = len(co_all)
        for v in me.vertices:
            co_all.append(mw @ v.co)
        for p in me.polygons:
            vs = p.vertices
            for i in range(1, len(vs) - 1):
                tris.append((base + vs[0], base + vs[i], base + vs[i + 1]))
    if not tris:
        return {'objects': 0, 'verts': 0}
    bvh = BVHTree.FromPolygons(co_all, tris, epsilon=0.0)

    xs = [c.x for c in co_all]; ys = [c.y for c in co_all]; zs = [c.z for c in co_all]
    diag = math.sqrt((max(xs) - min(xs)) ** 2 + (max(ys) - min(ys)) ** 2 + (max(zs) - min(zs)) ** 2)
    ao_dist = max(0.05, min(0.22, diag * 0.065))   # 局部接触遮挡尺度：0.12–0.19 m，薄壁/细杆不被误判全黑
    eps = max(0.0006, diag * 0.0007)

    # 余弦加权半球采样（Malley 方法，K 条固定局部方向；每顶点绕法线随机旋 phase）
    K = AO_RAYS
    idx = np.arange(K, dtype=np.float64)
    rr = np.sqrt((idx + 0.5) / K)
    ph = idx * 2.399963229728653
    lx = rr * np.cos(ph); ly = rr * np.sin(ph); lz = np.sqrt(np.maximum(0.0, 1.0 - rr * rr))

    dirt_col = np.array([0.74, 0.67, 0.58], np.float32)       # 暖褐月尘/油泥积垢
    stats = {'objects': len(meshes), 'verts': 0, 'ao_dist': round(ao_dist, 3), 'size': SIZE, 'per': {}}

    for oi, o in enumerate(meshes):
        me = o.data
        mw = o.matrix_world
        rot = mw.to_3x3()
        nv = len(me.vertices)
        mat = next((m for m in me.materials if m is not None), None)
        info = info_by_mat.get(mat.name if mat else '', {})
        style = info.get('style', 'titanium')
        neutral = bool(info.get('neutral', False)) or style == 'glass'

        pw = [mw @ v.co for v in me.vertices]
        nw = []
        for v in me.vertices:
            n = rot @ v.normal
            l = n.length
            nw.append(n / l if l > 1e-8 else Vector((0.0, 0.0, 1.0)))

        # ---- 曲率：邻接边 ridge（正=凸棱，负=凹缝）
        adj = [[] for _ in range(nv)]
        for e in me.edges:
            a, b = e.vertices
            adj[a].append(b)
            adj[b].append(a)
        ridge = np.zeros(nv, np.float32)
        for i in range(nv):
            nb = adj[i]
            if not nb:
                continue
            p = pw[i]; n = nw[i]
            s = 0.0
            for j in nb:
                d = p - pw[j]
                ld = d.length
                if ld > 1e-9:
                    s += n.dot(d) / ld
            ridge[i] = s / len(nb)

        # ---- AO：绕法线余弦半球射线
        ao = np.ones(nv, np.float32)
        for i in range(nv):
            p = pw[i]; n = nw[i]
            hx, hy, hz = (0.0, 0.0, 1.0) if abs(n.z) < 0.9 else (1.0, 0.0, 0.0)
            t1 = n.cross(Vector((hx, hy, hz)))
            if t1.length < 1e-6:
                t1 = n.cross(Vector((0.0, 1.0, 0.0)))
            t1.normalize()
            t2 = n.cross(t1)
            ox = p.x + n.x * eps; oy = p.y + n.y * eps; oz = p.z + n.z * eps
            a0 = (oi + 1) * 0.6180339887 + i * 0.137
            ca = math.cos(a0); sa = math.sin(a0)
            # 旋转采样相位（保持分层结构）
            lxr = lx * ca - ly * sa; lyr = lx * sa + ly * ca
            occ = 0.0
            for k in range(K):
                dx = t1.x * lxr[k] + t2.x * lyr[k] + n.x * lz[k]
                dy = t1.y * lxr[k] + t2.y * lyr[k] + n.y * lz[k]
                dz = t1.z * lxr[k] + t2.z * lyr[k] + n.z * lz[k]
                loc, _hn, _fi, dist = bvh.ray_cast((ox, oy, oz), (dx, dy, dz), ao_dist)
                if loc is not None:
                    occ += 1.0 - 0.45 * (dist / ao_dist)
            ao[i] = max(0.0, 1.0 - occ / K)

        # ---- 遮罩合成
        if neutral:
            rgb = np.ones((nv, 3), np.float32)
            wear = np.zeros(nv, np.float32)
            cavity = np.zeros(nv, np.float32)
        else:
            px = np.array([q.x for q in pw], np.float32)
            py = np.array([q.y for q in pw], np.float32)
            pz = np.array([q.z for q in pw], np.float32)
            # 世界坐标高频/中频噪声（划痕断续 + 积垢斑驳）
            ns1 = np.sin(px * 41.3 + 2.1 * np.sin(py * 33.7 + pz * 17.9)) * np.sin(py * 57.1 + 1.7 * np.sin(pz * 39.3 + px * 23.1))
            ns2 = np.sin(px * 17.9 + 1.3 * np.sin(py * 91.3)) * np.sin(pz * 73.7 + 1.9 * np.sin(px * 29.3 + py * 19.1))
            n1 = np.clip(0.5 + 0.5 * ns1, 0.0, 1.0)
            n2 = np.clip(0.5 + 0.5 * ns2, 0.0, 1.0)

            pos = np.maximum(ridge, 0.0)
            neg = np.maximum(-ridge, 0.0)
            # 凸棱磨损：midpoly 低模的顶点曲率呈「离散簇」（圆柱侧/端沿/倒角棱各不相同），
            # 取本对象 top ~18% 凸曲率顶点（且绝对曲率不足的圆顶石面不磨）；簇间差 <0.03 时退化为二值选取。
            p_lo = float(np.percentile(pos, 82))
            p_hi = float(np.percentile(pos, 97))
            if p_hi < 0.11:
                wear_mask = np.zeros(nv, np.float32)
            elif p_hi - p_lo < 0.03:
                wear_mask = (pos >= p_hi * 0.995).astype(np.float32)
            else:
                wear_mask = smoothstep(p_lo, p_hi, pos)
            ci = float(max(np.percentile(neg, 95.5), 0.12)) if float(neg.max()) > 0 else 0.2
            cav_mask = smoothstep(0.045, ci, neg)
            exposure = np.clip((ao - 0.30) / 0.55, 0.0, 1.0) ** 0.8
            wear = wear_mask * exposure * (0.35 + 0.65 * n1)
            # 积垢：凹缝 + 低 AO 口袋（缝隙/底座根部）叠加中频噪声暖褐偏暗
            pocket = 1.0 - smoothstep(0.38, 0.74, ao)
            cavity = np.clip(cav_mask * 0.7 + pocket * 0.55, 0.0, 1.0) * (0.40 + 0.60 * n2)

            ao_s = np.power(np.clip(ao, 0.0, 1.0), 0.90)
            ao_m = AO_MIN + (1.0 - AO_MIN) * ao_s
            wear_gain = STYLES[style]['wear']; dirt_amt = STYLES[style]['dirt']
            mul = FLAT * ao_m + wear * wear_gain
            dmul = 1.0 - (cavity * dirt_amt)[:, None] * (1.0 - dirt_col)[None, :]
            rgb = np.clip(mul[:, None] * dmul, 0.0, 1.0).astype(np.float32)

        # ---- 写入 FLOAT_COLOR 点域属性 Col
        if 'Col' in me.color_attributes:
            me.color_attributes.remove(me.color_attributes['Col'])
        attr = me.color_attributes.new(name='Col', type='FLOAT_COLOR', domain='POINT')
        rgba = np.ones((nv, 4), np.float32)
        rgba[:, :3] = rgb
        attr.data.foreach_set('color', rgba.ravel())
        try:
            me.color_attributes.active_color = attr
            me.color_attributes.render_color_index = list(me.color_attributes).index(attr)
        except Exception as exc:  # noqa: BLE001
            print('[bake] active_color warn', o.name, exc)
        me.update()

        stats['verts'] += nv
        stats['per'][o.name] = {
            'verts': nv, 'style': 'neutral' if neutral else style,
            'ao_min': round(float(ao.min()), 3), 'ao_mean': round(float(ao.mean()), 3),
            'ridge_p97': round(float(np.percentile(ridge, 97)), 3),
            'wear_cov': round(float((wear > 0.3).mean()), 3),
            'cav_cov': round(float((cavity > 0.3).mean()), 3),
        }
        print('[bake] %-18s nv=%-5d style=%-9s ao=%.2f..%.2f(mean %.2f) ridge97=%.3f wear>0.3=%.0f%% cav>0.3=%.0f%%' % (
            o.name, nv, 'neutral' if neutral else style, float(ao.min()), float(ao.max()), float(ao.mean()),
            float(np.percentile(ridge, 97)), float((wear > 0.3).mean() * 100), float((cavity > 0.3).mean() * 100)))

    return stats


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
    bake = bake_vertex_masks(patched)
    print('[bake] summary', asset_id, json.dumps({k: v for k, v in bake.items() if k != 'per'}, ensure_ascii=False))
    objs = sorted(o.name for o in bpy.data.objects if o.type == 'MESH')
    out_blend = os.path.join(WORK, asset_id + '_tex.blend')
    try:
        bpy.ops.wm.save_as_mainfile(filepath=out_blend)
    except Exception as exc:
        print('[tex] save_as failed:', exc)
        out_blend = bpy.data.filepath
        bpy.ops.wm.save_mainfile()
    print('[tex] SAVED', out_blend)
    print('TEXMETA::' + json.dumps({'asset': asset_id, 'patched': patched, 'bake': bake}, ensure_ascii=False))
    print('OBJECTS::' + json.dumps(objs))


if __name__ == '__main__':
    main()