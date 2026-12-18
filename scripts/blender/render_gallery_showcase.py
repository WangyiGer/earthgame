"""
建模展示馆 · 作品集渲染脚本（Blender 5.3 无头 Cycles，OptiX GPU）

用法（在项目根目录执行）：
  & 'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe' -b --python scripts/blender/render_gallery_showcase.py -- --out .tmp/showcase/raw

产物：
  <out>/<assetId>.png   1600×1200 单件棚拍主视觉（每件独立主色补光 + 圆形展台）
  <out>/lineup.png      1920×1080 五件同框展板底图
  <out>/lineup_layout.json  五件展台在 16:9 画面里的水平投影位置（供排版脚本放置铭牌）

说明：只读取 public/models/gallery/*.glb（与游戏内展示馆同一份资产），
      文字版式由 scripts/blender/compose_showcase.py 用 Pillow 叠加。
"""
import bpy
import sys
import os
import json
import math
import argparse
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
GLB_DIR = os.path.join(ROOT, 'public', 'models', 'gallery')

# 与 src/three/gallery-assets.ts 的主色保持一致（sRGB → 线性近似值用于灯光/发光环）
ASSETS = [
    {'id': 'docking-collar', 'color': (0.212, 0.812, 1.000)},
    {'id': 'engine-nozzle', 'color': (1.000, 0.451, 0.147)},
    {'id': 'he3-cryo-tank', 'color': (0.275, 0.769, 1.000)},
    {'id': 'habitat-module', 'color': (1.000, 0.253, 0.162)},
    {'id': 'nav-beacon', 'color': (1.000, 0.435, 0.069)},
]
LINEUP_ORDER = ['docking-collar', 'engine-nozzle', 'he3-cryo-tank', 'habitat-module', 'nav-beacon']

KEY_COLOR = (1.0, 0.92, 0.80)
COOL_COLOR = (0.72, 0.86, 1.0)
RIM_CYAN = (0.10, 0.62, 1.0)


def log(*args):
    print('[showcase]', *args, flush=True)


def parse_args():
    argv = sys.argv
    argv = argv[argv.index('--') + 1:] if '--' in argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--out', default=os.path.join(ROOT, '.tmp', 'showcase', 'raw'))
    p.add_argument('--samples', type=int, default=128)
    p.add_argument('--only', default='')
    p.add_argument('--no-lineup', action='store_true')
    return p.parse_args(argv)


# ---------------------------------------------------------------- scene utils
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_input(node, names, value):
    for n in names:
        if n in node.inputs:
            try:
                node.inputs[n].default_value = value
                return True
            except Exception:
                pass
    return False


def make_material(name, base=(0.02, 0.03, 0.05), metallic=0.0, roughness=0.4,
                  coat=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    set_input(bsdf, ['Base Color'], (base[0], base[1], base[2], 1.0))
    set_input(bsdf, ['Metallic'], metallic)
    set_input(bsdf, ['Roughness'], roughness)
    if coat > 0:
        set_input(bsdf, ['Coat Weight', 'Clearcoat'], coat)
        set_input(bsdf, ['Coat Roughness', 'Clearcoat Roughness'], 0.06)
    if emission is not None:
        set_input(bsdf, ['Emission Color', 'Emission'], (emission[0], emission[1], emission[2], 1.0))
        set_input(bsdf, ['Emission Strength'], emission_strength)
    return mat


def setup_render(res_x, res_y, samples):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'OPTIX'
        prefs.refresh_devices()
        gpu = False
        for d in prefs.devices:
            d.use = (d.type == 'OPTIX')
            gpu = gpu or d.use
        scene.cycles.device = 'GPU' if gpu else 'CPU'
    except Exception as exc:  # pragma: no cover - 回退 CPU
        log('GPU setup fallback:', exc)
        scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    for dn in ('OPTIX', 'OPENIMAGEDENOISE'):
        try:
            scene.cycles.denoiser = dn
            break
        except Exception:
            continue
    scene.cycles.max_bounces = 8
    scene.cycles.glossy_bounces = 5
    scene.cycles.transmission_bounces = 6
    scene.cycles.transparent_max_bounces = 6
    scene.cycles.sample_clamp_indirect = 8.0
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.color_depth = '8'
    scene.render.film_transparent = False
    scene.render.use_file_extension = True
    try:
        scene.view_settings.view_transform = 'AgX'
    except Exception:
        pass
    for look in ('AgX - Medium High Contrast', 'Medium High Contrast', 'AgX - High Contrast'):
        try:
            scene.view_settings.look = look
            break
        except Exception:
            continue
    scene.view_settings.exposure = 0.0
    # world：深空蓝黑
    world = bpy.data.worlds.new('DeepSpace')
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs[0].default_value = (0.004, 0.008, 0.018, 1.0)
        bg.inputs[1].default_value = 0.35
    scene.world = world
    return scene


def add_floor(scene):
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.name = 'ShowcaseFloor'
    mat = make_material('M_ShowcaseFloor', base=(0.008, 0.013, 0.024), metallic=0.9,
                        roughness=0.22, coat=0.5)
    floor.data.materials.append(mat)
    return floor


def add_plinth(scene, radius, height, color):
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=radius, depth=height,
                                        location=(0, 0, height * 0.5))
    body = bpy.context.active_object
    body.name = 'Plinth'
    body.data.materials.append(make_material(
        'M_Plinth', base=(0.012, 0.018, 0.032), metallic=0.85, roughness=0.30, coat=0.3))
    bevel = body.modifiers.new('Bevel', 'BEVEL')
    bevel.width = min(0.035, height * 0.25)
    bevel.segments = 4
    bevel.limit_method = 'ANGLE'
    bevel.angle_limit = math.radians(35)
    smooth_obj(body)

    ring_mat = make_material('M_PlinthRing', base=(0.01, 0.01, 0.01), metallic=0.0,
                             roughness=0.4, emission=color, emission_strength=9.0)
    bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=0.02,
                                     major_segments=128, minor_segments=10,
                                     location=(0, 0, height - 0.005))
    ring = bpy.context.active_object
    ring.name = 'PlinthRing'
    ring.data.materials.append(ring_mat)
    smooth_obj(ring)

    # 台脚地面光晕环
    glow_mat = make_material('M_PlinthGlow', base=(0.01, 0.01, 0.01), metallic=0.0,
                             roughness=0.4, emission=color, emission_strength=3.2)
    bpy.ops.mesh.primitive_torus_add(major_radius=radius * 1.16, minor_radius=0.011,
                                     major_segments=128, minor_segments=8,
                                     location=(0, 0, 0.012))
    glow = bpy.context.active_object
    glow.name = 'PlinthGlow'
    glow.data.materials.append(glow_mat)
    smooth_obj(glow)
    return body


def smooth_obj(obj):
    mesh = obj.data
    if hasattr(mesh, 'polygons') and len(mesh.polygons):
        mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
        mesh.update()


def bbox_of(objects):
    mn = Vector((1e18, 1e18, 1e18))
    mx = Vector((-1e18, -1e18, -1e18))
    for o in objects:
        if o.type != 'MESH':
            continue
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            mn = Vector((min(mn.x, w.x), min(mn.y, w.y), min(mn.z, w.z)))
            mx = Vector((max(mx.x, w.x), max(mx.y, w.y), max(mx.z, w.z)))
    return mn, mx


def import_glb(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    imported = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    return imported


def normalize_import(imported, target_max, base_z):
    """把导入资产缩放到最长边 = target_max，xy 居中，底面落在 base_z。"""
    meshes = [o for o in imported if o.type == 'MESH']
    mn, mx = bbox_of(meshes)
    size = mx - mn
    center = (mn + mx) * 0.5
    s = target_max / max(size.x, size.y, size.z)
    root = bpy.data.objects.new('AssetRoot', None)
    bpy.context.scene.collection.objects.link(root)
    root.location = (-center.x * s, -center.y * s, base_z - mn.z * s)
    root.scale = (s, s, s)
    tops = [o for o in imported if o.parent is None]
    for o in tops:
        o.parent = root
    bpy.context.view_layer.update()
    return root


def aim(obj, loc, target):
    obj.location = loc
    obj.rotation_euler = (Vector(loc) - Vector(target)).to_track_quat('Z', 'Y').to_euler()


def add_area(scene, name, loc, target, size, energy, color):
    data = bpy.data.lights.new(name, 'AREA')
    data.shape = 'DISK'
    data.size = size
    data.energy = energy
    data.color = color
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    aim(obj, loc, target)
    return obj


def setup_studio_lights(scene, color, target=(0, 0, 1.4)):
    add_area(scene, 'Key', (4.4, -4.8, 5.6), target, 3.6, 1150, KEY_COLOR)
    add_area(scene, 'Fill', (-3.6, -4.6, 2.0), target, 4.2, 240, COOL_COLOR)
    add_area(scene, 'Top', (0.4, 0.6, 6.4), target, 3.0, 320, (0.85, 0.92, 1.0))
    # 冷青轮廓光（左后上）
    add_area(scene, 'RimCool', (-4.8, 3.8, 3.8), target, 2.6, 1250, RIM_CYAN)
    # 主色补光（右后下），让每件展品有不同的色彩签名
    accent = tuple(0.55 * c + 0.45 * RIM_CYAN[i] for i, c in enumerate(color)) if color else RIM_CYAN
    add_area(scene, 'RimAccent', (3.9, 3.8, 1.7), target, 1.5, 300, color if color else accent)
    add_area(scene, 'BackWide', (-1.0, 5.4, 2.8), (0, 0, 1.6), 2.4, 140, accent)


def setup_camera(scene, view_dir, bbox_mn, bbox_mx, lens=58, pad_h=1.12, pad_v=1.12,
                 shift_z=0.0):
    """按包围盒精确取景：让 8 个角点都落在画面内并留边。"""
    cam_data = bpy.data.cameras.new('ShowcaseCam')
    cam_data.lens = lens
    cam_data.sensor_width = 36.0
    cam = bpy.data.objects.new('ShowcaseCam', cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    res_x, res_y = scene.render.resolution_x, scene.render.resolution_y
    tan_h = (cam_data.sensor_width * 0.5) / lens
    tan_v = tan_h * res_y / res_x
    d = Vector(view_dir).normalized()
    center = (bbox_mn + bbox_mx) * 0.5
    size = bbox_mx - bbox_mn
    target = Vector((center.x, center.y, center.z + shift_z * size.z))
    f = (-d).normalized()  # 相机朝向
    r = f.cross(Vector((0, 0, 1))).normalized()
    u = r.cross(f).normalized()
    dist = 0.0
    corners = [Vector((x, y, z)) for x in (bbox_mn.x, bbox_mx.x)
               for y in (bbox_mn.y, bbox_mx.y) for z in (bbox_mn.z, bbox_mx.z)]
    for p in corners:
        rel = p - target
        along = rel.dot(f)          # 沿视线的深度偏移
        h = abs(rel.dot(r))
        v = abs(rel.dot(u))
        # 取景留边：pad_* > 1 表示把包围盒缩到画幅的 1/pad（注意是乘不是除）
        dist = max(dist, h * pad_h / tan_h - along, v * pad_v / tan_v - along)
    dist = max(dist, size.length * 1.1)
    cam_pos = target + d * dist
    aim(cam, cam_pos, target)
    cam_data.clip_start = max(0.05, dist * 0.01)
    cam_data.clip_end = 200
    return cam


def render_to(scene, path):
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    log('rendered', path)


# ---------------------------------------------------------------- single shot
def render_single(asset, out_dir, samples):
    reset_scene()
    scene = setup_render(1600, 1200, samples)
    add_floor(scene)

    glb = os.path.join(GLB_DIR, asset['id'] + '.glb')
    imported = import_glb(glb)
    meshes = [o for o in imported if o.type == 'MESH']
    mn, mx = bbox_of(meshes)
    size = mx - mn
    max_dim = max(size.x, size.y, size.z)
    footprint_r = 0.5 * math.sqrt(size.x * size.x + size.y * size.y)
    scale = 2.9 / max_dim
    plinth_r = max(0.62, footprint_r * scale * 0.84 + 0.14)
    plinth_h = 0.16

    add_plinth(scene, plinth_r, plinth_h, asset['color'])
    normalize_import(imported, 2.9, plinth_h + 0.005)

    # 含展台的取景包围盒
    bpy.context.view_layer.update()
    bmin, bmax = bbox_of([o for o in scene.objects if o.type == 'MESH' and o.name != 'ShowcaseFloor'])
    bmin = Vector((bmin.x, bmin.y, 0.0))
    # pad_v 1.42 + shift_z -0.11：展品整体上移，画面下方约 1/4 留给标题/参数排版
    cam = setup_camera(scene, (0.62, -1.0, 0.40), bmin, bmax, lens=58, pad_h=1.16, pad_v=1.42,
                       shift_z=-0.11)
    setup_studio_lights(scene, asset['color'], target=(0, 0, plinth_h + 0.46 * (bmax.z - plinth_h)))

    render_to(scene, os.path.join(out_dir, asset['id'] + '.png'))


# ---------------------------------------------------------------- lineup shot
def render_lineup(out_dir, samples, layout_path):
    reset_scene()
    scene = setup_render(1920, 1080, samples)
    add_floor(scene)

    spacing = 2.72
    all_meshes = []
    xs = []
    for i, aid in enumerate(LINEUP_ORDER):
        x = (i - 2) * spacing
        xs.append(x)
        glb = os.path.join(GLB_DIR, aid + '.glb')
        imported = import_glb(glb)
        meshes = [o for o in imported if o.type == 'MESH']
        mn, mx = bbox_of(meshes)
        size = mx - mn
        max_dim = max(size.x, size.y, size.z)
        footprint_r = 0.5 * math.sqrt(size.x * size.x + size.y * size.y)
        scale = 2.05 / max_dim
        plinth_r = max(0.58, footprint_r * scale * 0.84 + 0.10)
        plinth_h = 0.15
        color = next(a['color'] for a in ASSETS if a['id'] == aid)
        # 展台建在 x 处
        before = set(scene.objects)
        add_plinth(scene, plinth_r, plinth_h, color)
        for o in [o for o in scene.objects if o not in before]:
            o.location.x += x
        root = normalize_import(imported, 2.05, plinth_h + 0.005)
        root.location.x += x
        for o in meshes:
            all_meshes.append(o)

    bpy.context.view_layer.update()
    plinth_meshes = [o for o in scene.objects if o.type == 'MESH' and o.name != 'ShowcaseFloor'
                     and o not in all_meshes]
    mn, mx = bbox_of(all_meshes)
    pmn, pmx = bbox_of(plinth_meshes)
    bmin = Vector((min(mn.x, pmn.x), min(mn.y, pmn.y), 0.0))
    bmax = Vector((max(mx.x, pmx.x), max(mx.y, pmx.y), max(mx.z, pmx.z)))
    cam = setup_camera(scene, (0.0, -1.0, 0.36), bmin, bmax, lens=55, pad_h=1.0, pad_v=1.08,
                       shift_z=-0.10)
    setup_studio_lights(scene, None, target=(0, 0, 1.25))
    # 展板较宽：追加两盏侧向轮廓光，保证两端展品不过暗
    add_area(scene, 'RimLeft', (-7.8, 3.8, 4.4), (-5.0, 0, 1.2), 2.2, 520, RIM_CYAN)
    add_area(scene, 'RimRight', (7.8, 3.8, 4.4), (5.0, 0, 1.2), 2.2, 520, (1.0, 0.55, 0.25))
    add_area(scene, 'KeyFillMid', (0.0, -8.6, 3.2), (0, 0, 1.2), 4.2, 260, COOL_COLOR)

    render_to(scene, os.path.join(out_dir, 'lineup.png'))

    # 投影位置（供铭牌排版）：以展台中心 + 地面点
    layout = {}
    for aid, x in zip(LINEUP_ORDER, xs):
        co = world_to_camera_view(scene, cam, Vector((x, 0.0, 0.0)))
        layout[aid] = {'x': round(float(co.x), 4), 'y': round(float(co.y), 4)}
    with open(layout_path, 'w', encoding='utf-8') as fh:
        json.dump(layout, fh, ensure_ascii=False, indent=2)
    log('lineup layout', layout)


def main():
    args = parse_args()
    out_dir = os.path.abspath(args.out)
    os.makedirs(out_dir, exist_ok=True)
    only = [s.strip() for s in args.only.split(',') if s.strip()]
    for asset in ASSETS:
        if only and asset['id'] not in only:
            continue
        render_single(asset, out_dir, args.samples)
    if not args.no_lineup and not only:
        render_lineup(out_dir, args.samples, os.path.join(out_dir, 'lineup_layout.json'))
    log('DONE')


if __name__ == '__main__':
    main()