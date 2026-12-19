"""
建模展示馆 · 场景展示渲染脚本（Blender 5.3 无头 Cycles / OptiX GPU）

把 5 件展品放回它们「规划用途」里的真实场景，各渲染一张 1600×900 电影感场景图：
  01 docking-collar  轨道港对接      空间站舱段 + 对接环 + 太阳能阵 + 地球弧线
  02 engine-nozzle   月面试车台点火  重载火箭主推级 + 发射塔架 + 尾焰 + 月面
  03 he3-cryo-tank   月面采掘基地    低温储罐 + 处理厂 + 管道 + 太阳能阵 + 地球
  04 habitat-module  月面常驻基地    居住舱 + 穹顶舱 + 通讯塔 + 太阳阵 + 大地球
  05 nav-beacon      起降场夜航引导  信标塔 + 光柱 + 起降坪 + 着陆器 + 进近灯

用法：
  & 'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe' -b `
      --python scripts/blender/render_gallery_scenes.py -- --out .tmp/showcase/scenes [--only id] [--samples 128]

底图在 .tmp/showcase/scenes/<id>.png，文字版式由 scripts/blender/compose_scenes.py 叠加。
"""
import bpy
import bmesh
import sys
import os
import math
import random
import argparse
from mathutils import Vector, Matrix, Euler, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
GLB_DIR = os.path.join(ROOT, 'public', 'models', 'gallery')
TEX = os.path.join(ROOT, 'public', 'textures')

SCENES = ['docking-collar', 'engine-nozzle', 'he3-cryo-tank', 'habitat-module', 'nav-beacon']

# 动效模式（--anim）：静帧时 anim=False；动画时 finish() 走 FFmpeg H.264 输出 MP4
# dof=景深光圈（0 关闭）；earth_spin / cloud_drift / cloud_lat=4 秒内 UV 经/纬向漂移量（地球自转 + 云层独立流动）
MOTION = {'anim': False, 'frames': 120, 'fps': 24,
          'dof': 4.0, 'earth_spin': 0.07, 'cloud_drift': 0.125, 'cloud_lat': 0.010,
          'preview': False}

# make_earth() 登记的 (白天贴图 Mapping, 云层 Mapping)，供 anim_earth() 打关键帧
EARTH_ANIM = []


def log(*a):
    print('[scenes]', *a, flush=True)


# ============================================================ generic helpers
def reset_scene():
    EARTH_ANIM.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_in(node, names, value):
    for n in names:
        if n in node.inputs:
            try:
                node.inputs[n].default_value = value
                return True
            except Exception:
                pass
    return False


def smooth_obj(obj):
    me = obj.data
    if hasattr(me, 'polygons') and len(me.polygons):
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.update()


def new_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m, m.node_tree, m.node_tree.nodes.get('Principled BSDF')


def mat_basic(name, base=(0.5, 0.5, 0.5), metallic=0.0, rough=0.5, coat=0.0, emission=None, estr=0.0):
    m, nt, b = new_mat(name)
    set_in(b, ['Base Color'], (base[0], base[1], base[2], 1))
    set_in(b, ['Metallic'], metallic)
    set_in(b, ['Roughness'], rough)
    if coat > 0:
        set_in(b, ['Coat Weight', 'Clearcoat'], coat)
        set_in(b, ['Coat Roughness', 'Clearcoat Roughness'], 0.05)
    if emission is not None:
        set_in(b, ['Emission Color', 'Emission'], (emission[0], emission[1], emission[2], 1))
        set_in(b, ['Emission Strength'], estr)
    return m


def mat_emission(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (color[0], color[1], color[2], 1)
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    return m


def mat_image(name, rel_path, rough=0.75, metallic=0.0, mapping=(1, 1, 1), tint=None,
              noise_bump=0.0, bump_scale=1.0, emit_strength=0.0):
    m, nt, b = new_mat(name)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = mapping
    img = nt.nodes.new('ShaderNodeTexImage')
    img.image = bpy.data.images.load(os.path.join(TEX, rel_path), check_existing=True)
    nt.links.new(tc.outputs['UV'], mp.inputs['Vector'])
    nt.links.new(mp.outputs['Vector'], img.inputs['Vector'])
    col = img.outputs['Color']
    if tint:
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1.0
        nt.links.new(col, mix.inputs[6])
        mix.inputs[7].default_value = (tint[0], tint[1], tint[2], 1)
        col = mix.outputs[2]
    nt.links.new(col, b.inputs['Base Color'])
    set_in(b, ['Metallic'], metallic)
    set_in(b, ['Roughness'], rough)
    if emit_strength > 0:
        nt.links.new(col, b.inputs['Emission Color'])
        set_in(b, ['Emission Strength'], emit_strength)
    if noise_bump > 0:
        nz = nt.nodes.new('ShaderNodeTexNoise')
        nz.inputs['Scale'].default_value = bump_scale
        nz.inputs['Detail'].default_value = 8.0
        nz.inputs['Roughness'].default_value = 0.62
        nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
        bp = nt.nodes.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = noise_bump
        bp.inputs['Distance'].default_value = 0.08
        nt.links.new(nz.outputs['Fac'], bp.inputs['Height'])
        nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m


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
    except Exception as exc:
        log('GPU fallback', exc)
        scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.015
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
    scene.cycles.transparent_max_bounces = 12
    scene.cycles.sample_clamp_indirect = 10.0
    # 体积发光（尾焰 / 光柱）：自适应步进，避免径向渐变出现层纹
    for attr, val in (('volume_bounces', 0), ('volume_step_rate', 0.5), ('volume_max_steps', 512)):
        try:
            setattr(scene.cycles, attr, val)
        except Exception:
            pass
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.film_transparent = False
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
    scene.render.use_file_extension = True
    return scene


def setup_world(scene, stars_strength=0.45, rot=(0.4, 0.2, 1.2), tint=(0.75, 0.85, 1.0)):
    world = bpy.data.worlds.new('SpaceStars')
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes['Background']
    env = nt.nodes.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(os.path.join(TEX, 'solar', '2k_stars_milky_way.jpg'),
                                     check_existing=True)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Rotation'].default_value = rot
    nt.links.new(tc.outputs['Generated'], mp.inputs['Vector'])
    nt.links.new(mp.outputs['Vector'], env.inputs['Vector'])
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1.0
    nt.links.new(env.outputs['Color'], mix.inputs[6])
    mix.inputs[7].default_value = (tint[0], tint[1], tint[2], 1.0)
    nt.links.new(mix.outputs[2], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = stars_strength
    scene.world = world
    return world


def look_at_rot(loc, target):
    return (Vector(loc) - Vector(target)).to_track_quat('Z', 'Y').to_euler()


def add_camera(scene, loc, target, lens=50.0, res_aspect=None):
    cd = bpy.data.cameras.new('SceneCam')
    cd.lens = lens
    cd.sensor_width = 36.0
    cd.clip_start = 0.05
    cd.clip_end = 400
    cam = bpy.data.objects.new('SceneCam', cd)
    scene.collection.objects.link(cam)
    cam.location = Vector(loc)
    cam.rotation_euler = look_at_rot(loc, target)
    cam['focus_target'] = [float(target[0]), float(target[1]), float(target[2])]
    scene.camera = cam
    return cam


def view_point(cam_loc, target, ndc_x, ndc_y, dist, lens=50.0, res_x=1600, res_y=900):
    """返回相机画面 (ndc_x, ndc_y) 视线方向上距相机 dist 的世界坐标。"""
    d = (Vector(target) - Vector(cam_loc)).normalized()
    r = d.cross(Vector((0, 0, 1))).normalized()
    u = r.cross(d)
    tan_h = 18.0 / lens
    tan_v = tan_h * res_y / res_x
    dirv = (d + r * ((ndc_x - 0.5) * 2 * tan_h) + u * ((ndc_y - 0.5) * 2 * tan_v)).normalized()
    return Vector(cam_loc) + dirv * dist


def add_sun(scene, to_sun, energy, color):
    d = bpy.data.lights.new('Sun', 'SUN')
    d.energy = energy
    d.color = color
    d.angle = math.radians(1.6)
    o = bpy.data.objects.new('Sun', d)
    scene.collection.objects.link(o)
    o.rotation_euler = Vector(to_sun).to_track_quat('Z', 'Y').to_euler()
    return o


def add_area(scene, name, loc, target, size, energy, color):
    d = bpy.data.lights.new(name, 'AREA')
    d.shape = 'DISK'
    d.size = size
    d.energy = energy
    d.color = color
    o = bpy.data.objects.new(name, d)
    scene.collection.objects.link(o)
    o.location = Vector(loc)
    o.rotation_euler = look_at_rot(loc, target)
    return o


def add_point(scene, name, loc, energy, color, radius=0.3):
    d = bpy.data.lights.new(name, 'POINT')
    d.energy = energy
    d.color = color
    d.shadow_soft_size = radius
    o = bpy.data.objects.new(name, d)
    scene.collection.objects.link(o)
    o.location = Vector(loc)
    return o


def add_spot(scene, name, loc, target, energy, color, angle_deg=40, blend=0.3, radius=0.2):
    d = bpy.data.lights.new(name, 'SPOT')
    d.energy = energy
    d.color = color
    d.spot_size = math.radians(angle_deg)
    d.spot_blend = blend
    d.shadow_soft_size = radius
    o = bpy.data.objects.new(name, d)
    scene.collection.objects.link(o)
    o.location = Vector(loc)
    o.rotation_euler = look_at_rot(loc, target)
    return o


# ---------------------------------------------------------------- primitives
def add_box(name, loc, size, mat, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    if mat:
        o.data.materials.append(mat)
    if bevel > 0:
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        mod = o.modifiers.new('Bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = 'ANGLE'
    return o


def add_cyl(name, r, h, loc, mat, rot=(0, 0, 0), verts=48, bevel=0.0, smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    if mat:
        o.data.materials.append(mat)
    if bevel > 0:
        mod = o.modifiers.new('Bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 3
        mod.limit_method = 'ANGLE'
    if smooth:
        smooth_obj(o)
    return o


def add_sphere(name, r, loc, mat, scale=(1, 1, 1), rot=(0, 0, 0), segs=48, rings=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    if mat:
        o.data.materials.append(mat)
    smooth_obj(o)
    return o


def add_torus(name, major, minor, loc, mat, rot=(0, 0, 0), mseg=64, nseg=12):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=mseg,
                                     minor_segments=nseg, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    if mat:
        o.data.materials.append(mat)
    smooth_obj(o)
    return o


def add_cone(name, r1, r2, h, loc, mat, rot=(0, 0, 0), verts=48, cap=True):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=h, location=loc,
                                    rotation=rot, end_fill_type='NGON' if cap else 'NOTHING')
    o = bpy.context.active_object
    o.name = name
    if mat:
        o.data.materials.append(mat)
    smooth_obj(o)
    return o


# ---------------------------------------------------------------- volumetric glow
def mat_volume_glow(name, c_tip, c_base, s_tip, s_base, radial_power=2.0, z_power=1.4, edge=0.85,
                    turb_scale=0.0, turb_amount=0.0, turb_speed=0.0):
    """真体积发光材质（Cycles Volume Emission，挂在 Volume 输出）：

    Generated Z=0 端为「尾端 / 灯芯端」（强度 s_tip、颜色 c_tip），Z=1 端为另一端（s_base、c_base）；
    径向按离轴距离羽化（中心 1 → 边缘 0），网格需闭合（cap=True）。
    FlickerMul 节点（inputs[1] 默认 1.0）供动画闪烁关键帧相乘。
    turb_*：4D Noise 湍流扰动（scale / 强度占比 0–1 / 4D W 演化速度，动效模式下随帧推进）。
    """
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])
    # 径向距离（0 中心 / 1 边缘）
    dx = nt.nodes.new('ShaderNodeMath'); dx.operation = 'SUBTRACT'; dx.inputs[1].default_value = 0.5
    nt.links.new(sep.outputs['X'], dx.inputs[0])
    dy = nt.nodes.new('ShaderNodeMath'); dy.operation = 'SUBTRACT'; dy.inputs[1].default_value = 0.5
    nt.links.new(sep.outputs['Y'], dy.inputs[0])
    comb = nt.nodes.new('ShaderNodeCombineXYZ')
    nt.links.new(dx.outputs[0], comb.inputs['X']); nt.links.new(dy.outputs[0], comb.inputs['Y'])
    ln = nt.nodes.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'
    nt.links.new(comb.outputs[0], ln.inputs[0])
    rmul = nt.nodes.new('ShaderNodeMath'); rmul.operation = 'MULTIPLY'; rmul.inputs[1].default_value = 2.0
    nt.links.new(ln.outputs['Value'], rmul.inputs[0])
    rr = nt.nodes.new('ShaderNodeValToRGB')
    rr.color_ramp.elements[0].position = 0.0; rr.color_ramp.elements[0].color = (1, 1, 1, 1)
    rr.color_ramp.elements[1].position = edge; rr.color_ramp.elements[1].color = (0, 0, 0, 1)
    nt.links.new(rmul.outputs[0], rr.inputs['Fac'])
    rr_p = nt.nodes.new('ShaderNodeMath'); rr_p.operation = 'POWER'; rr_p.inputs[1].default_value = radial_power
    nt.links.new(rr.outputs['Color'], rr_p.inputs[0])
    # 轴向：Generated Z 0→1（rz_p^1 在 tip 端为 0，base 端为 1；强度 = s_tip + (s_base-s_tip)·rz_p）
    rz = nt.nodes.new('ShaderNodeValToRGB')
    rz.color_ramp.elements[0].position = 0.0; rz.color_ramp.elements[0].color = (0, 0, 0, 1)
    rz.color_ramp.elements[1].position = 1.0; rz.color_ramp.elements[1].color = (1, 1, 1, 1)
    nt.links.new(sep.outputs['Z'], rz.inputs['Fac'])
    rz_p = nt.nodes.new('ShaderNodeMath'); rz_p.operation = 'POWER'; rz_p.inputs[1].default_value = z_power
    nt.links.new(rz.outputs['Color'], rz_p.inputs[0])
    span = nt.nodes.new('ShaderNodeMath'); span.operation = 'MULTIPLY_ADD'
    nt.links.new(rz_p.outputs[0], span.inputs[0])
    span.inputs[1].default_value = (s_base - s_tip)
    span.inputs[2].default_value = s_tip
    sm = nt.nodes.new('ShaderNodeMath'); sm.operation = 'MULTIPLY'
    nt.links.new(rr_p.outputs[0], sm.inputs[0]); nt.links.new(span.outputs[0], sm.inputs[1])
    flick = nt.nodes.new('ShaderNodeMath'); flick.operation = 'MULTIPLY'; flick.name = 'FlickerMul'
    nt.links.new(sm.outputs[0], flick.inputs[0]); flick.inputs[1].default_value = 1.0
    strength_out = flick.outputs[0]
    if turb_amount > 0.0:
        # 湍流：4D Noise（Generated 坐标 + W 演化）→ 强度在 [1 - 0.6·a, 1 + 0.6·a] 间起伏
        nz = nt.nodes.new('ShaderNodeTexNoise')
        try:
            nz.noise_dimensions = '4D'
        except Exception:
            pass
        nz.inputs['Scale'].default_value = turb_scale
        nz.inputs['Detail'].default_value = 3.0
        for k, v in (('Roughness', 0.55), ('Distortion', 0.35)):
            if k in nz.inputs:
                nz.inputs[k].default_value = v
        nt.links.new(tc.outputs['Generated'], nz.inputs['Vector'])
        if 'W' in nz.inputs:
            w_sock = nz.inputs['W']
            w_sock.default_value = 0.0
            if turb_speed > 0.0 and MOTION['anim']:
                dur = MOTION['frames'] / float(MOTION['fps'])
                w_sock.keyframe_insert('default_value', frame=1)
                w_sock.default_value = turb_speed * dur
                w_sock.keyframe_insert('default_value', frame=MOTION['frames'] + 1)
        tm = nt.nodes.new('ShaderNodeMath'); tm.operation = 'MULTIPLY_ADD'
        nt.links.new(nz.outputs['Fac'], tm.inputs[0])
        tm.inputs[1].default_value = turb_amount * 1.2
        tm.inputs[2].default_value = 1.0 - turb_amount * 0.6
        tm2 = nt.nodes.new('ShaderNodeMath'); tm2.operation = 'MULTIPLY'
        nt.links.new(flick.outputs[0], tm2.inputs[0])
        nt.links.new(tm.outputs[0], tm2.inputs[1])
        strength_out = tm2.outputs[0]
    # 颜色沿轴向渐变
    cr = nt.nodes.new('ShaderNodeValToRGB')
    cr.color_ramp.elements[0].position = 0.0; cr.color_ramp.elements[0].color = (c_tip[0], c_tip[1], c_tip[2], 1)
    cr.color_ramp.elements[1].position = 1.0; cr.color_ramp.elements[1].color = (c_base[0], c_base[1], c_base[2], 1)
    nt.links.new(sep.outputs['Z'], cr.inputs['Fac'])
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(cr.outputs['Color'], em.inputs['Color'])
    nt.links.new(strength_out, em.inputs['Strength'])
    nt.links.new(em.outputs[0], out.inputs['Volume'])
    return m


# ---------------------------------------------------------------- motion helpers
def anim_camera(cam, keys):
    """keys: [(frame, loc, target), ...] 逐关键帧写入相机位置与朝向。"""
    for f, loc, tgt in keys:
        cam.location = Vector(loc)
        cam.rotation_euler = look_at_rot(loc, tgt)
        cam.keyframe_insert('location', frame=f)
        cam.keyframe_insert('rotation_euler', frame=f)


def anim_shots(scene, shots):
    """多机位剪辑（阶段 AC，动效模式）：shots = [(name, lens, f0, [(frame, loc, target), ...]), ...]

    第 1 个镜头复用场景主相机（与静帧机位一致），其余镜头新建命名相机；
    在每个镜头的 f0 帧创建时间线标记绑定对应相机 → 单次动画渲染内完成硬切。
    每个相机记录 focus_target（景深焦点，取首帧注视点）与 shot_range / shot_name（供 --shots-preview 使用）。
    """
    base = scene.camera
    cams = []
    for i, (name, lens, f0, keys) in enumerate(shots):
        f_last = keys[-1][0]
        if i == 0 and base is not None:
            cam = base
            cam.data.lens = lens
            cam.location = Vector(keys[0][1])
            cam.rotation_euler = look_at_rot(keys[0][1], keys[0][2])
        else:
            cam = add_camera(scene, keys[0][1], keys[0][2], lens)
        cam.name = 'Cam_' + name
        cam.data.name = 'Cam_' + name
        cam['focus_target'] = [float(v) for v in keys[0][2]]
        cam['shot_name'] = name
        cam['shot_range'] = [int(f0), int(f_last)]
        anim_camera(cam, keys)
        if f0 <= 1:
            scene.camera = cam
        mk = scene.timeline_markers.new(name, frame=int(f0))
        mk.camera = cam
        cams.append(cam)
    log('shots:', ', '.join('%s[%d-%d]' % (c['shot_name'], c['shot_range'][0], c['shot_range'][1]) for c in cams))
    return cams


def anim_flicker_mat(mat, base=1.0, amp=0.14, seed=0.0, frames=None, step=2, speed=1.0):
    frames = frames or MOTION['frames']
    node = mat.node_tree.nodes.get('FlickerMul') if mat and mat.node_tree else None
    if not node:
        return
    for f in range(1, frames + 1, step):
        t = f * 0.23 * speed + seed
        v = base * (1.0 + amp * (0.62 * math.sin(t * 1.9) + 0.38 * math.sin(t * 3.7 + 1.3)))
        node.inputs[1].default_value = v
        node.inputs[1].keyframe_insert('default_value', frame=f)


def anim_pulse_mat(mat, lo=0.72, hi=1.28, cycles=1.5, frames=None, step=3, phase=0.0):
    frames = frames or MOTION['frames']
    node = mat.node_tree.nodes.get('FlickerMul') if mat and mat.node_tree else None
    if not node:
        return
    for f in range(1, frames + step, step):
        t = min(1.0, (f - 1) / float(frames))
        v = lo + (hi - lo) * (0.5 - 0.5 * math.cos(2 * math.pi * (t * cycles + phase)))
        node.inputs[1].default_value = v
        node.inputs[1].keyframe_insert('default_value', frame=f)


def anim_light(obj_name, base, amp=0.1, seed=0.0, frames=None, step=2, cycles=None):
    frames = frames or MOTION['frames']
    obj = bpy.data.objects.get(obj_name)
    if not obj or not obj.data:
        return
    for f in range(1, frames + 1, step):
        t = (f - 1) / float(frames)
        if cycles is None:
            tt = f * 0.23 + seed
            v = base * (1.0 + amp * (0.62 * math.sin(tt * 1.9) + 0.38 * math.sin(tt * 3.7 + 1.3)))
        else:
            v = base * (1.0 - amp + amp * (0.5 - 0.5 * math.cos(2 * math.pi * t * cycles)))
        obj.data.energy = v
        obj.data.keyframe_insert('energy', frame=f)


def anim_emit(mat_name, base, lo=0.75, hi=1.3, cycles=2.0, phase=0.0, frames=None, step=3, blink=False):
    """给普通自发光材质（mat_emission）的 Emission Strength 打脉动 / 闪烁关键帧。"""
    frames = frames or MOTION['frames']
    mat = bpy.data.materials.get(mat_name)
    if not mat or not mat.node_tree:
        return
    node = None
    for n in mat.node_tree.nodes:
        if n.type == 'EMISSION':
            node = n
            break
    if not node:
        return
    sock = node.inputs['Strength']
    for f in range(1, frames + step, step):
        t = min(1.0, (f - 1) / float(frames))
        c = 0.5 - 0.5 * math.cos(2 * math.pi * (t * cycles + phase))
        if blink:
            c = c ** 3
        sock.default_value = base * (lo + (hi - lo) * c)
        sock.keyframe_insert('default_value', frame=f)


def anim_earth(spin=0.07, drift=0.125, lat=0.010, frames=None):
    """动效模式：地球自转（白天贴图经度匀速平移）+ 云层独立漂移（更快 + 微纬向）。"""
    frames = frames or MOTION['frames']
    for day_map, cl_map in EARTH_ANIM:
        for node, dx, dy in ((day_map, spin, 0.0), (cl_map, drift, lat)):
            sock = node.inputs['Location']
            sock.default_value = (0.0, 0.0, 0.0)
            sock.keyframe_insert('default_value', frame=1)
            sock.default_value = (dx, dy, 0.0)
            sock.keyframe_insert('default_value', frame=frames + 1)


def enable_dof(cam, fstop=4.0):
    """动效模式：景深聚焦主体（焦点空物体放在相机注视点，随相机运动自动跟焦）。"""
    tgt = cam.get('focus_target')
    if not tgt:
        return
    emp = bpy.data.objects.new('FocusTarget', None)
    bpy.context.scene.collection.objects.link(emp)
    emp.location = Vector(tuple(tgt))
    cam.data.dof.use_dof = True
    cam.data.dof.focus_object = emp
    cam.data.dof.aperture_fstop = float(fstop)
    try:
        cam.data.dof.aperture_blades = 7
    except Exception:
        pass


def finish(scene, out_path):
    """静帧 → PNG；动效模式 → FFmpeg H.264 MP4（帧范围 / fps 由 MOTION 决定）。"""
    if MOTION['anim']:
        # 多机位：给每个镜头相机各自挂一份景深焦点空物体（FocusTarget 跟随各自的 focus_target）
        cams = [o for o in scene.objects if o.type == 'CAMERA' and o.get('focus_target')]
        if MOTION.get('dof'):
            for cam in cams:
                enable_dof(cam, fstop=MOTION['dof'])
        anim_earth(spin=MOTION.get('earth_spin', 0.07), drift=MOTION.get('cloud_drift', 0.125),
                   lat=MOTION.get('cloud_lat', 0.010))
        scene.render.fps = MOTION['fps']
        scene.frame_start = 1
        scene.frame_end = MOTION['frames']
        if MOTION.get('preview'):
            # --shots-preview：不渲染整段动画，只在每个镜头中点渲染一张 50% 分辨率 / 16 SPP 的 PNG 供构图核对
            scene.render.image_settings.media_type = 'IMAGE'
            scene.render.image_settings.file_format = 'PNG'
            scene.render.image_settings.color_mode = 'RGB'
            scene.render.resolution_percentage = 50
            base_samples = scene.cycles.samples
            scene.cycles.samples = 16
            stem, _ = os.path.splitext(out_path)
            for cam in sorted(cams, key=lambda c: c.get('shot_range', [0])[0]):
                f0, f1 = cam.get('shot_range', [1, MOTION['frames']])
                mid = (f0 + f1) // 2
                scene.camera = cam
                scene.frame_set(mid)
                scene.render.filepath = '%s_shot%d_%s.png' % (stem, mid, cam.get('shot_name', cam.name))
                bpy.ops.render.render(write_still=True)
                log('preview', scene.render.filepath)
            scene.render.resolution_percentage = 100
            scene.cycles.samples = base_samples
            scene.render.use_file_extension = True
            return
        try:
            # Blender 5.x：先切媒体类型为视频，FFMPEG 才会进入 file_format 枚举
            scene.render.image_settings.media_type = 'VIDEO'
        except Exception:
            pass
        scene.render.image_settings.file_format = 'FFMPEG'
        scene.render.ffmpeg.format = 'MPEG4'
        scene.render.ffmpeg.codec = 'H264'
        for attr, val in (('constant_rate_factor', 'HIGH'), ('ffmpeg_preset', 'GOOD'), ('audio_codec', 'NONE')):
            try:
                setattr(scene.render.ffmpeg, attr, val)
            except Exception:
                pass
        scene.render.filepath = out_path
        bpy.ops.render.render(animation=True)
        log('rendered motion', out_path)
    else:
        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        log('rendered', out_path)


def place_glb(glb_path, loc, rot=(0, 0, 0), target_max=None, scale=None):
    """导入 GLB 并把包围盒中心放到 loc（rot 为 XYZ 欧拉角，弧度）。"""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    imported = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    mn = Vector((1e18,) * 3)
    mx = Vector((-1e18,) * 3)
    for o in imported:
        if o.type != 'MESH':
            continue
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            mn = Vector((min(mn.x, w.x), min(mn.y, w.y), min(mn.z, w.z)))
            mx = Vector((max(mx.x, w.x), max(mx.y, w.y), max(mx.z, w.z)))
    size = mx - mn
    center = (mn + mx) * 0.5
    s = scale if scale is not None else target_max / max(size.x, size.y, size.z)
    root = bpy.data.objects.new('GLLRoot', None)
    bpy.context.scene.collection.objects.link(root)
    M = (Matrix.Translation(Vector(loc)) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
         @ Matrix.Diagonal((s, s, s, 1.0)) @ Matrix.Translation(-center))
    root.matrix_world = M
    for o in imported:
        if o.parent is None:
            o.parent = root
    bpy.context.view_layer.update()
    return root, size * s


# ============================================================ stage AD: EVA crew
def yaw_to(src, dst):
    """角色局部 +Y（面向）从 src 指向 dst 所需的 Z 旋转角。"""
    return math.atan2(dst[1] - src[1], dst[0] - src[0]) - math.pi / 2.0


def astro_materials():
    """EVA 舱外服共享材质（按 bpy.data 缓存，每场景 reset 后自动重建）。"""
    defs = [
        ('M_AstSuit', lambda: mat_basic('M_AstSuit', (0.80, 0.82, 0.86), metallic=0.05, rough=0.52, coat=0.12)),
        ('M_AstShade', lambda: mat_basic('M_AstShade', (0.50, 0.53, 0.58), metallic=0.2, rough=0.55)),
        ('M_AstDark', lambda: mat_basic('M_AstDark', (0.06, 0.065, 0.075), metallic=0.35, rough=0.45)),
        ('M_AstSilver', lambda: mat_basic('M_AstSilver', (0.62, 0.64, 0.68), metallic=0.92, rough=0.28)),
        ('M_AstVisor', lambda: mat_basic('M_AstVisor', (0.86, 0.60, 0.20), metallic=1.0, rough=0.07, coat=0.5)),
        ('M_AstRed', lambda: mat_basic('M_AstRed', (0.62, 0.07, 0.05), metallic=0.1, rough=0.45, coat=0.2)),
        ('M_AstBlue', lambda: mat_basic('M_AstBlue', (0.05, 0.18, 0.55), metallic=0.1, rough=0.45, coat=0.2)),
        ('M_AstCyan', lambda: mat_emission('M_AstCyan', (0.25, 0.85, 1.0), 9.0)),
        ('M_AstAmber', lambda: mat_emission('M_AstAmber', (1.0, 0.5, 0.12), 12.0)),
        ('M_AstLamp', lambda: mat_emission('M_AstLamp', (0.95, 0.97, 1.0), 20.0)),
        ('M_AstBaton', lambda: mat_emission('M_AstBaton', (1.0, 0.50, 0.10), 25.0)),
        ('M_AstTether', lambda: mat_basic('M_AstTether', (0.78, 0.52, 0.08), rough=0.6, coat=0.1)),
    ]
    out = {}
    for name, maker in defs:
        m = bpy.data.materials.get(name)
        out[name] = m if m else maker()
    return {
        'suit': out['M_AstSuit'], 'shade': out['M_AstShade'], 'dark': out['M_AstDark'],
        'silver': out['M_AstSilver'], 'visor': out['M_AstVisor'], 'red': out['M_AstRed'],
        'blue': out['M_AstBlue'], 'cyan': out['M_AstCyan'], 'amber': out['M_AstAmber'],
        'lamp': out['M_AstLamp'], 'baton': out['M_AstBaton'], 'tether': out['M_AstTether'],
    }


def add_tether(name, p0, p1, sag=(0.0, 0.0, -0.3), mat=None, radius=0.016, n=28):
    """二次贝塞尔曲线安全绳（POLY 采样 + bevel_depth）。"""
    p0 = Vector(p0)
    p1 = Vector(p1)
    ctrl = (p0 + p1) * 0.5 + Vector(sag)
    pts = []
    for i in range(n + 1):
        t = i / float(n)
        pts.append(p0.lerp(ctrl, t).lerp(ctrl.lerp(p1, t), t))
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 2
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (p.x, p.y, p.z, 1.0)
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    if mat:
        cu.materials.append(mat)
    return ob


def _parent_keep(obj, parent, parent_loc):
    """把 obj 挂到 parent（空物体，初始无旋转）下并保持当前世界位置；parent_loc 为 parent 的局部世界坐标。"""
    obj.parent = parent
    obj.matrix_parent_inverse = Matrix.Translation(-Vector(parent_loc))
    return obj


def build_astronaut(name, loc, yaw=0.0, accent='red', scale=1.0, batons=False, mats=None):
    """阶段 AD：程序化 EVA 宇航员（白舱外服 / 金色面罩 / 生命背包 / 胸控盒状态灯 / 头盔灯 / 可选发光指挥棒）。

    局部坐标：脚底 z=0，面向 +Y，总高约 1.95 m；层级 root → torso(腰枢轴) → head / shoulder → elbow，
    root → hip → knee；返回 rig 字典供 anim_astronaut() 写关键帧。
    """
    mats = mats or astro_materials()
    acc = mats['red'] if accent == 'red' else mats['blue']
    sc = bpy.context.scene
    N = name + '_'

    root = bpy.data.objects.new(N + 'Root', None)
    sc.collection.objects.link(root)
    root.empty_display_size = 0.25

    def empty(nm, p, parent, parent_loc):
        e = bpy.data.objects.new(nm, None)
        sc.collection.objects.link(e)
        e.empty_display_size = 0.08
        e.location = Vector(p)
        _parent_keep(e, parent, parent_loc)
        return e

    def adopt(o, parent, parent_loc):
        return _parent_keep(o, parent, parent_loc)

    # ---------------- 躯干（腰枢轴 T，可前倾 / 扭转）
    T = Vector((0.0, 0.0, 0.98))
    torso = bpy.data.objects.new(N + 'TorsoPivot', None)
    sc.collection.objects.link(torso)
    torso.empty_display_size = 0.1
    torso.parent = root
    torso.location = T
    adopt(add_box(N + 'Chest', (0, 0, 1.27), (0.56, 0.34, 0.56), mats['suit'], bevel=0.09), torso, T)
    adopt(add_box(N + 'Waist', (0, 0, 0.955), (0.44, 0.30, 0.18), mats['shade'], bevel=0.05), torso, T)
    adopt(add_box(N + 'DCM', (0, 0.185, 1.335), (0.28, 0.09, 0.17), mats['dark'], bevel=0.02), torso, T)
    adopt(add_sphere(N + 'LedC', 0.022, (0.075, 0.238, 1.36), mats['cyan'], segs=12, rings=8), torso, T)
    adopt(add_sphere(N + 'LedA', 0.022, (-0.02, 0.238, 1.36), mats['amber'], segs=12, rings=8), torso, T)
    for i, sx in enumerate((-0.20, 0.20)):
        adopt(add_cyl(N + 'Hose%d' % i, 0.028, 0.14, (sx, 0.165, 1.20), mats['silver'],
                      rot=(0.35, 0, 0), verts=16), torso, T)
    adopt(add_box(N + 'StripeL', (0.24, 0.172, 1.44), (0.10, 0.02, 0.15), acc), torso, T)
    adopt(add_box(N + 'StripeR', (-0.24, 0.172, 1.44), (0.10, 0.02, 0.15), acc), torso, T)
    # 生命保障背包 PLSS
    adopt(add_box(N + 'PLSS', (0, -0.29, 1.30), (0.52, 0.30, 0.72), mats['suit'], bevel=0.07), torso, T)
    for i, sx in enumerate((-0.14, 0.14)):
        adopt(add_cyl(N + 'O2Tank%d' % i, 0.075, 0.26, (sx, -0.29, 1.72), mats['silver'],
                      verts=24, bevel=0.02), torso, T)
    adopt(add_cyl(N + 'Antenna', 0.012, 0.38, (0.21, -0.32, 1.88), mats['dark'], verts=10), torso, T)
    adopt(add_sphere(N + 'AntennaTip', 0.026, (0.21, -0.32, 2.08), mats['amber'], segs=12, rings=8), torso, T)
    adopt(add_box(N + 'PackStripe', (0, -0.445, 1.46), (0.54, 0.02, 0.10), acc), torso, T)
    adopt(add_box(N + 'PackVent', (0, -0.445, 1.14), (0.34, 0.03, 0.14), mats['dark']), torso, T)

    # ---------------- 头部（颈枢轴 H）
    H = Vector((0.0, 0.0, 1.585))
    head = empty(N + 'HeadPivot', H, torso, T)
    adopt(add_torus(N + 'NeckRing', 0.17, 0.032, (0, 0, 1.585), mats['silver'], mseg=32, nseg=10), head, H)
    adopt(add_sphere(N + 'Helmet', 0.215, (0, 0.015, 1.735), mats['suit'], scale=(1.0, 1.04, 1.0),
                     segs=40, rings=24), head, H)
    adopt(add_sphere(N + 'Visor', 0.175, (0, 0.12, 1.74), mats['visor'], scale=(0.94, 0.78, 0.82),
                     segs=40, rings=24), head, H)
    adopt(add_cyl(N + 'LampBody', 0.035, 0.07, (0.15, 0.13, 1.87), mats['silver'],
                  rot=(math.radians(55), 0, 0.35), verts=16), head, H)
    adopt(add_sphere(N + 'LampGlow', 0.028, (0.168, 0.168, 1.858), mats['lamp'], segs=12, rings=8), head, H)

    # ---------------- 手臂（肩枢轴 S → 肘枢轴 E）
    sh, el = {}, {}
    for side, sfx in ((1, 'L'), (-1, 'R')):
        S = Vector((side * 0.37, 0.0, 1.47))
        shp = empty(N + 'Shoulder' + sfx, S, torso, T)
        sh[side] = shp
        adopt(add_sphere(N + 'ShoulderCap' + sfx, 0.125, S, mats['suit'], scale=(1, 0.95, 0.95),
                         segs=24, rings=16), shp, S)
        adopt(add_cyl(N + 'UpperArm' + sfx, 0.085, 0.34, (side * 0.37, 0, 1.30), mats['suit'], verts=24), shp, S)
        adopt(add_cyl(N + 'ArmBand' + sfx, 0.091, 0.06, (side * 0.37, 0, 1.385), acc, verts=24), shp, S)
        E = Vector((side * 0.37, 0.0, 1.13))
        elp = empty(N + 'Elbow' + sfx, E, shp, S)
        el[side] = elp
        adopt(add_sphere(N + 'ElbowCap' + sfx, 0.09, E, mats['shade'], segs=20, rings=12), elp, E)
        adopt(add_cyl(N + 'ForeArm' + sfx, 0.075, 0.32, (side * 0.37, 0, 0.97), mats['suit'], verts=24), elp, E)
        adopt(add_torus(N + 'Wrist' + sfx, 0.078, 0.016, (side * 0.37, 0, 0.83), mats['silver'],
                        mseg=20, nseg=8), elp, E)
        adopt(add_sphere(N + 'Glove' + sfx, 0.092, (side * 0.37, 0.012, 0.755), mats['dark'],
                         scale=(0.95, 1.15, 1.05), segs=20, rings=12), elp, E)
        if batons:
            adopt(add_cyl(N + 'BatonHandle' + sfx, 0.034, 0.14, (side * 0.37, 0.03, 0.70), mats['dark'],
                          verts=16), elp, E)
            adopt(add_cyl(N + 'Baton' + sfx, 0.026, 0.52, (side * 0.37, 0.03, 0.44), mats['baton'],
                          verts=16), elp, E)
            lt = add_point(sc, N + 'BatonGlow' + sfx, (side * 0.37, 0.06, 0.52), 30, (1.0, 0.5, 0.15), radius=0.1)
            adopt(lt, elp, E)

    # ---------------- 腿（髋枢轴 Hp → 膝枢轴 Kn）
    hip, knee = {}, {}
    for side, sfx in ((1, 'L'), (-1, 'R')):
        Hp = Vector((side * 0.17, 0.0, 0.92))
        hp = bpy.data.objects.new(N + 'Hip' + sfx, None)
        sc.collection.objects.link(hp)
        hp.empty_display_size = 0.08
        hp.parent = root
        hp.location = Hp
        hip[side] = hp
        adopt(add_sphere(N + 'HipCap' + sfx, 0.13, Hp, mats['shade'], segs=20, rings=12), hp, Hp)
        adopt(add_cyl(N + 'Thigh' + sfx, 0.115, 0.42, (side * 0.17, 0, 0.71), mats['suit'], verts=24), hp, Hp)
        adopt(add_cyl(N + 'LegBand' + sfx, 0.121, 0.07, (side * 0.17, 0, 0.78), acc, verts=24), hp, Hp)
        Kn = Vector((side * 0.17, 0.0, 0.50))
        knp = empty(N + 'Knee' + sfx, Kn, hp, Hp)
        knee[side] = knp
        adopt(add_sphere(N + 'KneeCap' + sfx, 0.11, Kn, mats['shade'], segs=20, rings=12), knp, Kn)
        adopt(add_box(N + 'KneePad' + sfx, (side * 0.17, 0.095, 0.50), (0.16, 0.07, 0.14), mats['suit'],
                      bevel=0.03), knp, Kn)
        adopt(add_cyl(N + 'Shin' + sfx, 0.10, 0.40, (side * 0.17, 0, 0.30), mats['suit'], verts=24), knp, Kn)
        adopt(add_box(N + 'Boot' + sfx, (side * 0.17, 0.06, 0.095), (0.20, 0.34, 0.15), mats['dark'],
                      bevel=0.035), knp, Kn)
        adopt(add_box(N + 'Sole' + sfx, (side * 0.17, 0.06, 0.02), (0.21, 0.35, 0.03), mats['shade']), knp, Kn)

    root.location = Vector(loc)
    root.rotation_euler = Euler((0.0, 0.0, yaw), 'XYZ')
    if scale != 1.0:
        root.scale = (scale, scale, scale)
    return {'name': name, 'root': root, 'torso': torso, 'head': head, 'sh': sh, 'el': el,
            'hip': hip, 'knee': knee, 'loc': Vector(loc), 'yaw': yaw, 'scale': scale}


def _key_euler(obj, frame, rx=0.0, ry=0.0, rz=0.0):
    obj.rotation_euler = Euler((rx, ry, rz), 'XYZ')
    obj.keyframe_insert('rotation_euler', frame=frame)


def anim_astronaut(rig, mode='stand', frames=None, step=4, path=None, z_fn=None,
                   phase=0.0, cycles=1.0):
    """阶段 AD：角色动画（每 4 帧采样打关键帧）。

    mode:
      walk  —— path=[(x,y,z),(x,y,z)] 沿路径行走（髋 / 膝 / 肩 / 肘摆动 + 身体起伏 + 躯干反向扭转）
      stand —— 站立待机（重心微晃、头部左右观察）
      point —— 单臂前伸指向目标（+X 侧手臂，带强调微动）
      work  —— 躯干前倾、双臂交替作业（检查阀门 / 搬箱 / 操作面板）
      guide —— 双手举发光指挥棒左右挥动引导（着陆引导员）
      float —— 零重力漂浮（缓慢漂移 + 四肢舒展微动，用于轨道场景）
    """
    frames = frames or MOTION['frames']
    root, torso, head = rig['root'], rig['torso'], rig['head']
    sh, el, hip, knee = rig['sh'], rig['el'], rig['hip'], rig['knee']
    base = Vector(rig['loc'])
    base_yaw = rig['yaw']
    p0 = Vector(path[0]) if path else base
    p1 = Vector(path[1]) if path else base
    yaw_move = base_yaw
    if path:
        d = p1 - p0
        if abs(d.x) + abs(d.y) > 1e-6:
            yaw_move = math.atan2(d.y, d.x) - math.pi / 2.0

    def ground(x, y, z0):
        return z_fn(x, y) if z_fn else z0

    for f in range(1, frames + 1, step):
        t = (f - 1) / float(frames - 1)
        ph = 2.0 * math.pi * (cycles * t + phase)
        rx_t, ry_t, rz_t = 0.03, 0.0, 0.0
        hd = [0.0, 0.0, 0.0]
        shr = {1: [0.10, -0.18, 0.0], -1: [0.10, 0.18, 0.0]}
        elr = {1: [0.32, 0.0, 0.0], -1: [0.32, 0.0, 0.0]}
        hpr = {1: [0.02, -0.06, 0.0], -1: [0.02, 0.06, 0.0]}
        knr = {1: [0.06, 0.0, 0.0], -1: [0.06, 0.0, 0.0]}
        root_xyz = base.copy()
        root_eul = [0.0, 0.0, base_yaw]

        if mode == 'walk':
            pos = p0.lerp(p1, t)
            z = ground(pos.x, pos.y, base.z)
            sw = math.sin(ph)
            root_xyz = Vector((pos.x, pos.y, z + 0.018 * math.cos(2.0 * ph) + 0.008))
            root_eul = [0.055, 0.0, yaw_move]
            rx_t, rz_t = 0.06, 0.07 * sw
            hd = [-0.03, 0.0, -0.05 * sw]
            for side in (1, -1):
                hp_ph = ph if side == 1 else ph + math.pi
                hpr[side] = [0.02 + 0.40 * math.sin(hp_ph), -side * 0.03, 0.0]
                knr[side] = [0.10 + 0.62 * max(0.0, math.cos(hp_ph - 0.3)) ** 1.4, 0.0, 0.0]
                shr[side] = [0.16 - 0.36 * math.sin(hp_ph), -side * 0.13, 0.0]
                elr[side] = [0.42 + 0.14 * math.sin(hp_ph + 0.8), 0.0, 0.0]
        elif mode == 'point':
            root_xyz = Vector((base.x, base.y, ground(base.x, base.y, base.z)))
            root_eul = [0.0, 0.0, base_yaw + 0.02 * math.sin(ph)]
            rx_t, rz_t = -0.05, -0.12
            hd = [0.06 + 0.02 * math.sin(ph), 0.0, -0.05]
            shr[1] = [1.62 + 0.07 * math.sin(2.0 * ph), -0.10, 0.0]
            elr[1] = [0.05 + 0.04 * math.sin(2.0 * ph), 0.0, 0.0]
            shr[-1] = [0.10 + 0.03 * math.sin(ph), 0.22, 0.0]
            elr[-1] = [0.42 + 0.05 * math.sin(ph), 0.0, 0.0]
            for side in (1, -1):
                hpr[side] = [0.03, -side * 0.08, 0.0]
                knr[side] = [0.08, 0.0, 0.0]
        elif mode == 'work':
            root_xyz = Vector((base.x, base.y, ground(base.x, base.y, base.z)))
            root_eul = [0.0, 0.0, base_yaw + 0.015 * math.sin(ph)]
            rx_t = 0.36 + 0.03 * math.sin(2.0 * ph)
            hd = [-0.24 + 0.04 * math.sin(2.0 * ph), 0.0, 0.05 * math.sin(ph)]
            for side in (1, -1):
                p = ph + (0.0 if side == 1 else math.pi)
                shr[side] = [0.92 + 0.12 * math.sin(2.0 * p), -side * 0.16, 0.0]
                elr[side] = [0.62 + 0.22 * math.sin(2.0 * p + 0.5), 0.0, 0.0]
                hpr[side] = [0.10, -side * 0.10, 0.0]
                knr[side] = [0.18 + 0.02 * math.sin(2.0 * ph), 0.0, 0.0]
        elif mode == 'guide':
            root_xyz = Vector((base.x, base.y, ground(base.x, base.y, base.z) + 0.008 * (0.5 - 0.5 * math.cos(2.0 * ph))))
            root_eul = [0.0, 0.0, base_yaw + 0.05 * math.sin(ph)]
            rx_t, ry_t, rz_t = -0.04, 0.03 * math.sin(ph), 0.10 * math.sin(ph)
            hd = [0.04 + 0.02 * math.sin(2.0 * ph), 0.0, -0.05 * math.sin(ph)]
            shr[1] = [1.74 + 0.08 * math.sin(2.0 * ph), -0.30 - 0.24 * math.sin(ph), 0.0]
            shr[-1] = [1.74 - 0.08 * math.sin(2.0 * ph), 0.30 - 0.24 * math.sin(ph), 0.0]
            elr[1] = [0.12 + 0.06 * math.sin(2.0 * ph), 0.0, 0.0]
            elr[-1] = [0.12 - 0.06 * math.sin(2.0 * ph), 0.0, 0.0]
            for side in (1, -1):
                hpr[side] = [0.03, -side * 0.14, 0.0]
                knr[side] = [0.10, 0.0, 0.0]
        elif mode == 'float':
            root_xyz = Vector((base.x + 0.03 * math.sin(ph * 0.5),
                               base.y + 0.02 * math.sin(ph * 0.5 + 1.0),
                               base.z + 0.05 * math.sin(ph)))
            root_eul = [0.06 * math.sin(ph * 0.5 + 0.4), 0.04 * math.sin(ph * 0.5),
                        base_yaw + 0.10 * math.sin(ph * 0.5)]
            rx_t = 0.22 + 0.04 * math.sin(ph * 0.5)
            hd = [-0.08 + 0.05 * math.sin(ph * 0.5), 0.0, 0.18 * math.sin(ph * 0.5 + 0.3)]
            shr[1] = [1.02 + 0.14 * math.sin(ph + 0.3), -0.30 - 0.05 * math.sin(ph), 0.0]
            elr[1] = [0.72 + 0.16 * math.sin(ph + 0.8), 0.0, 0.0]
            shr[-1] = [0.68 + 0.12 * math.sin(ph + 1.8), 0.36 + 0.05 * math.sin(ph), 0.0]
            elr[-1] = [0.56 + 0.14 * math.sin(ph + 2.2), 0.0, 0.0]
            hpr[1] = [0.30 + 0.06 * math.sin(ph + 0.5), -0.12, 0.0]
            knr[1] = [0.46 + 0.10 * math.sin(ph + 1.0), 0.0, 0.0]
            hpr[-1] = [-0.05 + 0.06 * math.sin(ph + 2.0), 0.14, 0.0]
            knr[-1] = [0.28 + 0.08 * math.sin(ph + 2.4), 0.0, 0.0]
        else:  # stand
            root_xyz = Vector((base.x + 0.008 * math.sin(ph * 0.6), base.y + 0.006 * math.sin(ph * 0.4 + 1.0),
                               ground(base.x, base.y, base.z)))
            root_eul = [0.0, 0.0, base_yaw + 0.04 * math.sin(ph * 0.55)]
            rx_t = 0.025 + 0.012 * math.sin(ph)
            hd = [-0.02 + 0.03 * math.sin(ph * 0.8), 0.0, 0.30 * math.sin(ph * 0.7 + 0.5)]
            for side in (1, -1):
                shr[side][0] = 0.14 + 0.05 * math.sin(ph + 0.6 * side)
                elr[side][0] = 0.36 + 0.07 * math.sin(ph * 1.3 + side)
                hpr[side] = [0.03, -side * 0.07, 0.0]
                knr[side] = [0.07 + 0.02 * math.sin(ph), 0.0, 0.0]

        root.location = root_xyz
        root.rotation_euler = Euler((root_eul[0], root_eul[1], root_eul[2]), 'XYZ')
        root.keyframe_insert('location', frame=f)
        root.keyframe_insert('rotation_euler', frame=f)
        _key_euler(torso, f, rx_t, ry_t, rz_t)
        _key_euler(head, f, hd[0], hd[1], hd[2])
        for side in (1, -1):
            _key_euler(sh[side], f, shr[side][0], shr[side][1], shr[side][2])
            _key_euler(el[side], f, elr[side][0], elr[side][1], elr[side][2])
            _key_euler(hip[side], f, hpr[side][0], hpr[side][1], hpr[side][2])
            _key_euler(knee[side], f, knr[side][0], knr[side][1], knr[side][2])


# ============================================================ terrain / earth
def make_terrain(name, radius=260, rings=140, segs=176, seed=1.0, amp=1.0, craters=(), flat=(9.0, 24.0)):
    def h_raw(x, y):
        v = Vector((x, y, 0.0))
        z = noise.fractal(v * 0.012 + Vector((seed, seed * 2.3, 0.5)), 1.0, 2.0, 5) * amp * 5.5
        z += noise.noise(v * 0.055 + Vector((seed * 1.7, 0.3, seed))) * amp * 0.55
        z += noise.noise(v * 0.35 + Vector((0.2, seed, 0.7))) * amp * 0.06
        for (cx, cy, r, depth) in craters:
            d = math.hypot(x - cx, y - cy) / r
            if d < 2.3:
                rim = depth * 0.32 * math.exp(-((d - 1.0) / 0.17) ** 2)
                bowl = -depth * (1 - d * d) if d < 1.0 else 0.0
                z += bowl + rim
        return z

    def h(x, y):
        z = h_raw(x, y)
        if flat:
            rr = math.hypot(x, y)
            t = max(0.0, min(1.0, (rr - flat[0]) / (flat[1] - flat[0])))
            t = t * t * (3 - 2 * t)
            z *= (0.05 + 0.95 * t)
        return z

    r0 = 0.12
    verts = []
    for i in range(rings + 1):
        t = i / rings
        r = r0 + (radius - r0) * (t ** 2.35)
        for j in range(segs):
            a = 2 * math.pi * j / segs
            x = r * math.cos(a)
            y = r * math.sin(a)
            verts.append((x, y, h(x, y)))
    faces = []
    cidx = len(verts)
    verts.append((0.0, 0.0, h(0.0, 0.0)))
    for j in range(segs):
        faces.append((cidx, j, (j + 1) % segs))
    for i in range(rings):
        for j in range(segs):
            a = i * segs + j
            b = i * segs + (j + 1) % segs
            c = (i + 1) * segs + (j + 1) % segs
            d = (i + 1) * segs + j
            faces.append((a, d, c, b))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    uv = mesh.uv_layers.new(name='UVMap')
    loops = mesh.loops
    for li, loop in enumerate(loops):
        vx, vy, _ = verts[loop.vertex_index]
        uv.data[li].uv = (vx, vy)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for p in mesh.polygons:
        p.use_smooth = True
    return obj, h


def lunar_material(name='M_Lunar', mapping=0.045, tint=(0.86, 0.82, 0.77)):
    return mat_image(name, 'ground/lunar_macro_albedo.jpg', rough=0.94, metallic=0.0,
                     mapping=(mapping, mapping, 1), tint=tint, noise_bump=0.55, bump_scale=1.4)


def add_rocks(scene, terrain_h, mat, count=34, seed=3, r_min=5.0, r_max=40.0, exclude=4.0,
              size_max=0.7):
    rng = random.Random(seed)
    for i in range(count):
        ang = rng.uniform(0, 2 * math.pi)
        rr = r_min + (r_max - r_min) * (rng.random() ** 1.3)
        x = rr * math.cos(ang)
        y = rr * math.sin(ang)
        if math.hypot(x, y) < exclude:
            continue
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        for v in bm.verts:
            k = 1 + 0.34 * noise.noise(v.co * 1.6 + Vector((i * 3.1, seed, 0.4))) \
                  + 0.16 * noise.noise(v.co * 4.3 + Vector((i, seed * 0.5, 1.1)))
            v.co = v.co * k
        me = bpy.data.meshes.new('Rock%02d' % i)
        bm.to_mesh(me)
        bm.free()
        o = bpy.data.objects.new('Rock%02d' % i, me)
        scene.collection.objects.link(o)
        sc = rng.uniform(0.10, size_max) * (2.2 if rng.random() < 0.14 else 1.0)
        o.scale = (sc * rng.uniform(0.7, 1.3), sc * rng.uniform(0.7, 1.3), sc * rng.uniform(0.45, 0.9))
        o.location = (x, y, terrain_h(x, y) + sc * 0.08)
        o.rotation_euler = (rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), rng.uniform(0, 6.28))
        o.data.materials.append(mat)


def make_earth(scene, loc, radius, rot_z=2.1, tilt=0.22, cloud=0.88):
    """地球：白天贴图 + 云层 alpha 混合 + 大气层边缘辉光壳。"""
    mat, nt, b = new_mat('M_Earth')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    day_map = nt.nodes.new('ShaderNodeMapping')
    day_map.name = 'EarthDayMap'
    day_map.label = 'EarthDayMap'
    day_map.inputs['Rotation'].default_value = (0, 0, 0)
    cl_map = nt.nodes.new('ShaderNodeMapping')
    cl_map.name = 'EarthCloudMap'
    cl_map.label = 'EarthCloudMap'
    cl_map.inputs['Rotation'].default_value = (0, 0, 0)
    day = nt.nodes.new('ShaderNodeTexImage')
    day.image = bpy.data.images.load(os.path.join(TEX, 'earth-day-4k-hi.jpg'), check_existing=True)
    cl = nt.nodes.new('ShaderNodeTexImage')
    cl.image = bpy.data.images.load(os.path.join(TEX, 'earth-clouds-alpha-2k.png'), check_existing=True)
    nt.links.new(tc.outputs['UV'], day_map.inputs['Vector'])
    nt.links.new(tc.outputs['UV'], cl_map.inputs['Vector'])
    nt.links.new(day_map.outputs['Vector'], day.inputs['Vector'])
    nt.links.new(cl_map.outputs['Vector'], cl.inputs['Vector'])
    EARTH_ANIM.append((day_map, cl_map))
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MIX'
    mul = nt.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = cloud
    # 该贴图是灰度云图（单通道 L，无 alpha），用 Color 输出当云层遮罩
    nt.links.new(cl.outputs['Color'], mul.inputs[0])
    nt.links.new(mul.outputs[0], mix.inputs[0])
    nt.links.new(day.outputs['Color'], mix.inputs[6])
    mix.inputs[7].default_value = (0.93, 0.96, 1.0, 1.0)
    nt.links.new(mix.outputs[2], b.inputs['Base Color'])
    set_in(b, ['Roughness'], 0.55)
    set_in(b, ['Specular IOR Level', 'Specular'], 0.25)
    earth = add_sphere('Earth', radius, loc, mat, rot=(tilt, 0.0, rot_z), segs=96, rings=48)

    # 大气层边缘辉光壳
    am = bpy.data.materials.new('M_EarthAtmo')
    am.use_nodes = True
    ant = am.node_tree
    ant.nodes.clear()
    out = ant.nodes.new('ShaderNodeOutputMaterial')
    lw = ant.nodes.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.55
    ramp = ant.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.60
    ramp.color_ramp.elements[0].color = (0, 0, 0, 1)
    ramp.color_ramp.elements[1].position = 0.95
    ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
    em = ant.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.22, 0.52, 1.0, 1)
    em.inputs['Strength'].default_value = 1.7
    tr = ant.nodes.new('ShaderNodeBsdfTransparent')
    mixs = ant.nodes.new('ShaderNodeMixShader')
    nt2 = ant
    nt2.links.new(lw.outputs['Facing'], ramp.inputs['Fac'])
    nt2.links.new(ramp.outputs['Color'], mixs.inputs['Fac'])
    nt2.links.new(tr.outputs[0], mixs.inputs[1])
    nt2.links.new(em.outputs[0], mixs.inputs[2])
    nt2.links.new(mixs.outputs[0], out.inputs['Surface'])
    add_sphere('EarthAtmo', radius * 1.035, loc, am, rot=(tilt, 0.0, rot_z), segs=64, rings=32)
    return earth


def earth_frac_radius(frac, dist, lens=50.0, res_x=1600):
    tan_h = 18.0 / lens
    return dist * math.tan(frac * math.atan(tan_h))


# ============================================================ scene 01: orbital dock
def build_orbital_dock(out_path, samples):
    reset_scene()
    scene = setup_render(1600, 900, samples)
    setup_world(scene, stars_strength=0.6, rot=(0.4, 0.2, 1.2))

    cam_loc = Vector((-5.2, -13.2, 3.5))
    cam_target = Vector((0.9, 0.0, 2.55))
    LENS = 42.0
    add_camera(scene, cam_loc, cam_target, LENS)

    sun_dir = Vector((0.55, -0.55, 0.58)).normalized()
    add_sun(scene, sun_dir, 4.0, (1.0, 0.96, 0.9))

    # 地球（左下背景，弧线入画）
    ep = view_point(cam_loc, cam_target, 0.07, -0.04, 100.0, LENS)
    make_earth(scene, ep, 22.0, rot_z=2.35, tilt=0.24)

    hull = mat_image('M_Hull', 'rocket/hull_albedo.jpg', rough=0.42, metallic=0.55,
                     mapping=(1.4, 1.4, 1), tint=(0.9, 0.92, 0.96))
    hull_dark = mat_basic('M_HullDark', (0.1, 0.11, 0.13), metallic=0.7, rough=0.38)
    metal = mat_basic('M_Metal', (0.62, 0.64, 0.68), metallic=0.9, rough=0.3)
    copper = mat_basic('M_Copper', (0.75, 0.42, 0.26), metallic=0.95, rough=0.3)
    cyan_emit = mat_emission('M_CyanEmit', (0.25, 0.85, 1.0), 9.0)
    warm_emit = mat_emission('M_WarmEmit', (1.0, 0.72, 0.38), 7.0)
    red_emit = mat_emission('M_RedEmit', (1.0, 0.12, 0.08), 22.0)
    green_emit = mat_emission('M_GreenEmit', (0.1, 1.0, 0.35), 16.0)
    panel = mat_basic('M_SolarPanel', (0.015, 0.035, 0.13), metallic=0.55, rough=0.2, coat=0.4)

    # 模块舱体（沿 +X 轴）
    ZC = 1.25
    add_cyl('Module', 0.95, 4.9, (2.52, 0, ZC), hull, rot=(0, math.pi / 2, 0), verts=64)
    add_sphere('ModuleCap', 0.95, (4.97, 0, ZC), hull, scale=(0.55, 1, 1), segs=48, rings=24)
    for i, x in enumerate((0.35, 1.45, 2.65, 3.85, 4.75)):
        add_torus('ModuleRing%d' % i, 0.962, 0.045, (x, 0, ZC), hull_dark, rot=(0, math.pi / 2, 0))
    # 对接端口
    add_torus('PortRing', 0.74, 0.055, (0.12, 0, ZC), copper, rot=(0, math.pi / 2, 0))
    add_torus('PortGlow', 0.64, 0.02, (0.05, 0, ZC), cyan_emit, rot=(0, math.pi / 2, 0))
    for i in range(6):
        a = i * math.pi / 3
        add_sphere('PortLight%d' % i, 0.035, (0.02, 0.78 * math.cos(a), ZC + 0.78 * math.sin(a)),
                   cyan_emit, segs=12, rings=8)
    # 舷窗
    for i, x in enumerate((1.35, 2.25, 3.15)):
        add_box('Window%d' % i, (x, -0.925, ZC + 0.42), (0.52, 0.06, 0.17), warm_emit, bevel=0.02)
    # 太阳能桅杆 + 两片电池翼
    add_cyl('SolarMast', 0.055, 3.6, (2.95, 0.35, 3.85), metal, verts=24)
    for k, zc in enumerate((3.45, 4.95)):
        add_box('SolarPanel%d' % k, (2.95, 0.35, zc), (2.45, 0.05, 1.3), panel)
        add_box('SolarFrameT%d' % k, (2.95, 0.35, zc + 0.66), (2.55, 0.09, 0.07), metal)
        add_box('SolarFrameB%d' % k, (2.95, 0.35, zc - 0.66), (2.55, 0.09, 0.07), metal)
        add_box('SolarFrameL%d' % k, (2.95 - 1.24, 0.35, zc), (0.07, 0.09, 1.34), metal)
        add_box('SolarFrameR%d' % k, (2.95 + 1.24, 0.35, zc), (0.07, 0.09, 1.34), metal)
        add_box('SolarDiv%d' % k, (2.95, 0.37, zc), (0.035, 0.07, 1.3), metal)
        for r in range(1, 6):
            add_box('SolarRib%d_%d' % (k, r), (2.95, 0.37, zc - 0.65 + r * 0.216),
                    (2.45, 0.035, 0.022), hull_dark)
    # 散热板 + 天线
    add_box('Radiator', (4.15, 0.85, ZC + 0.95), (1.35, 0.05, 0.75), mat_basic(
        'M_Radiator', (0.34, 0.36, 0.4), metallic=0.5, rough=0.4), rot=(0.12, 0, 0.1))
    add_cyl('DishRod', 0.03, 0.4, (1.5, 0.1, 2.42), metal, verts=16)
    add_sphere('Dish', 0.34, (1.5, -0.06, 2.72), mat_basic(
        'M_Dish', (0.72, 0.72, 0.74), metallic=0.4, rough=0.45), scale=(1, 1, 0.3),
        rot=(math.radians(55), 0, 0.2), segs=40, rings=12)
    # 导航灯
    add_sphere('NavRed', 0.05, (2.95, 0.35, 5.72), red_emit, segs=12, rings=8)
    add_sphere('NavGreen', 0.04, (1.2, -0.9, 0.55), green_emit, segs=12, rings=8)

    # 展品：对接环（轴向 Z → 旋转到 X 轴，对接在模块前端）
    place_glb(os.path.join(GLB_DIR, 'docking-collar.glb'), (-1.02, 0.0, ZC),
              rot=(0, math.pi / 2, 0), target_max=1.95)

    # 补光
    add_area(scene, 'Fill', (-4.5, -6.5, 4.8), (0, 0, 1.2), 6.0, 280, (0.45, 0.62, 1.0))
    add_area(scene, 'Rim', (3.8, 5.6, 4.6), (0.5, 0, 1.2), 3.0, 950, (0.58, 0.8, 1.0))

    if MOTION['anim']:
        # 多机位（阶段 AC）：A 远景绕飞建立 → B 中景对接环与舱前段 → C 特写对接环 / 端口灯
        anim_shots(scene, [
            ('wide', 42.0, 1, [
                (1, cam_loc, cam_target),
                (18, (-4.9, -13.22, 3.6), (0.9, 0.0, 2.56)),
                (36, (-4.6, -13.25, 3.72), (0.9, 0.0, 2.58)),
            ]),
            ('medium', 50.0, 37, [
                (37, (-5.0, -8.6, 2.5), (0.5, 0.0, 1.55)),
                (54, (-4.6, -8.5, 2.6), (0.55, 0.0, 1.56)),
                (72, (-4.2, -8.4, 2.7), (0.6, 0.0, 1.58)),
            ]),
            ('close', 65.0, 73, [
                (73, (-2.2, -4.6, 1.75), (-0.55, 0.0, 1.3)),
                (84, (-1.7, -4.4, 1.82), (-0.5, 0.0, 1.31)),
                (96, (-1.2, -4.2, 1.9), (-0.45, 0.0, 1.32)),
            ]),
        ])
        # 阶段 AD：EVA 宇航员舱外作业（零重力漂浮 + 安全绳系留于舱体）
        eva = build_astronaut('Ast01EVA', (1.6, -1.35, 0.52), yaw=0.55, accent='red')
        anim_astronaut(eva, 'float', cycles=0.6)
        add_tether('Ast01Tether', (1.75, -1.60, 1.82), (1.35, -0.92, 0.95),
                   sag=(-0.32, -0.28, -0.30), mat=astro_materials()['tether'])
        # 对接端口青灯呼吸、红/绿航标灯快闪、暖窗微亮
        anim_emit('M_CyanEmit', 9.0, lo=0.82, hi=1.32, cycles=2.0)
        anim_emit('M_RedEmit', 22.0, lo=0.15, hi=1.25, cycles=4.0, blink=True)
        anim_emit('M_GreenEmit', 16.0, lo=0.18, hi=1.25, cycles=3.0, phase=0.5, blink=True)
        anim_emit('M_WarmEmit', 7.0, lo=0.92, hi=1.08, cycles=1.5)

    finish(scene, out_path)


# ============================================================ scene 02: engine hot-fire
def add_lattice_tower(scene, x, y, h, mat, mat_dark):
    base = 0.62
    corners = [(-base, -base), (base, -base), (base, base), (-base, base)]
    for i, (dx, dy) in enumerate(corners):
        add_box('TowerPost%d' % i, (x + dx, y + dy, h * 0.5), (0.15, 0.15, h), mat)
    levels = int(h / 1.15)
    for li in range(levels + 1):
        z = 0.35 + li * 1.15
        if z > h:
            break
        for i in range(4):
            (x1, y1) = corners[i]
            (x2, y2) = corners[(i + 1) % 4]
            mx, my = (x1 + x2) * 0.5, (y1 + y2) * 0.5
            ln = math.hypot(x2 - x1, y2 - y1)
            ang = math.atan2(y2 - y1, x2 - x1)
            add_box('TowerH%d_%d' % (li, i), (x + mx, y + my, z), (ln, 0.09, 0.09),
                    mat_dark, rot=(0, 0, ang))
            # 斜面支撑（奇数层只加两面）
            if li < levels and i % 2 == 0:
                z2 = z + 1.15
                dxs, dzs = x2 - x1, z2 - z
                # 用倾斜盒子近似斜撑
                cx2, cy2 = (x1 + x2) * 0.5, (y1 + y2) * 0.5 + (0.12 if i == 0 else -0.12)
                add_box('TowerD%d_%d' % (li, i), (x + (x1 if i == 0 else x2), y + (y1 if i == 0 else y2), z + 0.58),
                        (0.07, 0.07, 1.55), mat_dark, rot=(0.55 if i == 0 else -0.55, 0.55, 0))
    # 顶部吊臂
    add_box('TowerArm', (x + 1.5, y, h - 0.25), (3.6, 0.32, 0.3), mat)
    add_box('TowerArmTip', (x + 3.2, y, h - 0.7), (0.12, 0.12, 0.9), mat_dark)
    for i, (lx, ly, lz) in enumerate(((x - 0.55, y - 0.55, h - 0.8), (x + 1.2, y - 0.5, h - 0.9),
                                      (x + 2.4, y - 0.45, h - 0.95))):
        add_box('Flood%d' % i, (lx, ly, lz), (0.42, 0.25, 0.3), mat_dark, rot=(0.5, 0, 0))
        add_sphere('FloodBulb%d' % i, 0.14, (lx, ly - 0.16, lz - 0.12),
                   mat_emission('M_Flood%d' % i, (1.0, 0.86, 0.62), 30.0), segs=16, rings=8)


def build_engine_hotfire(out_path, samples):
    reset_scene()
    scene = setup_render(1600, 900, samples)
    setup_world(scene, stars_strength=0.36, rot=(0.1, 0.3, 2.2))

    cam_loc = Vector((-11.5, -14.5, 2.0))
    cam_target = Vector((0.0, 0.4, 3.7))
    LENS = 40.0
    add_camera(scene, cam_loc, cam_target, LENS)

    moon = lunar_material()
    rock_mat = mat_basic('M_Rock', (0.085, 0.08, 0.075), rough=0.95)
    terrain, th = make_terrain('LunarGround', radius=260, rings=136, segs=168, seed=2.4, amp=1.1,
                               craters=((-16, -22, 9, 1.3), (22, 26, 15, 1.9), (9, -40, 8, 1.0),
                                        (-30, 18, 11, 1.5)))
    terrain.data.materials.append(moon)
    add_rocks(scene, th, rock_mat, count=40, seed=7, r_min=6, r_max=45, exclude=5, size_max=0.8)

    steel = mat_basic('M_Steel', (0.36, 0.37, 0.4), metallic=0.85, rough=0.42)
    steel_dark = mat_basic('M_SteelDark', (0.075, 0.08, 0.09), metallic=0.75, rough=0.45)
    hull = mat_image('M_StageHull', 'rocket/hull_albedo.jpg', rough=0.4, metallic=0.6,
                     mapping=(1.6, 1.6, 1), tint=(0.9, 0.92, 0.96))
    red_band = mat_basic('M_RedBand', (0.42, 0.045, 0.035), metallic=0.1, rough=0.4, coat=0.5)
    amber_emit = mat_emission('M_WarmLamp', (1.0, 0.74, 0.4), 26.0)
    cyan_core = mat_emission('M_PlumeCore', (0.72, 0.88, 1.0), 46.0)

    # 地形中心压平（发射台地面用圆盘盖住）
    pad_mat = mat_image('M_Pad', 'ground/pad_albedo.jpg', rough=0.72, metallic=0.25, mapping=(0.5, 0.5, 1),
                        noise_bump=0.3, bump_scale=2.0)
    add_cyl('LaunchPad', 4.6, 0.22, (0, 0.3, 0.06), pad_mat, verts=96, bevel=0.05)
    add_torus('PadRingGlow', 4.35, 0.03, (0, 0.3, 0.19), mat_emission('M_PadRing', (0.3, 0.75, 1.0), 8.0))

    # 展品：主引擎喷口（钟口朝下，喉部接上面级）
    nm_root, nm_size = place_glb(os.path.join(GLB_DIR, 'engine-nozzle.glb'), (0.0, 0.0, 0.0),
                                 rot=(0, 0, 0.5), target_max=2.9)
    # 引擎底部（钟口）放在 z = 2.55
    # 通过整体平移 root 完成
    bpy.context.view_layer.update()
    zs = []
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.name.startswith(('Nozzle', 'Engine', 'Chamber', 'Bell', 'Injector')):
            for c in o.bound_box:
                zs.append((o.matrix_world @ Vector(c)).z)
    # 通用取 bbox：直接对 root 子物体求
    def world_bbox(objs):
        mn = Vector((1e18,) * 3)
        mx = Vector((-1e18,) * 3)
        for o in objs:
            if o.type != 'MESH':
                continue
            for c in o.bound_box:
                w = o.matrix_world @ Vector(c)
                mn = Vector((min(mn.x, w.x), min(mn.y, w.y), min(mn.z, w.z)))
                mx = Vector((max(mx.x, w.x), max(mx.y, w.y), max(mx.z, w.z)))
        return mn, mx

    nm_children = [o for o in bpy.data.objects if o.parent == nm_root]
    bmin, bmax = world_bbox(nm_children)
    nm_bottom, nm_top = bmin.z, bmax.z
    nm_h = nm_top - nm_bottom
    nm_root.location.z += 2.55 - nm_bottom

    # 上面级：圆柱箭体 + 环箍 + 红色识别带 + 尾裙
    stage_bottom = 2.55 + nm_h - 0.65
    log('engine-nozzle dims', tuple(round(v, 2) for v in nm_size), 'h', round(nm_h, 2),
        'stage_bottom', round(stage_bottom, 2))
    stage_r = 1.18
    stage_h = 5.4
    add_cyl('Stage', stage_r, stage_h, (0.0, 0.0, stage_bottom + stage_h * 0.5), hull, verts=72)
    add_cyl('StageSkirt', 1.24, 0.5, (0.0, 0.0, stage_bottom + 0.18), steel_dark, verts=72, bevel=0.04)
    add_cyl('StageBand', stage_r + 0.012, 0.42, (0.0, 0.0, stage_bottom + 1.5), red_band, verts=72)
    for i, dz in enumerate((0.85, 2.2, 3.4, 4.6)):
        add_torus('StageRing%d' % i, stage_r + 0.015, 0.035, (0.0, 0.0, stage_bottom + dz),
                  mat_basic('M_RingMetal', (0.5, 0.52, 0.56), metallic=0.9, rough=0.32))
    # 4 个栅格翼
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        add_box('GridFin%d' % i, (math.cos(a) * (stage_r + 0.28), math.sin(a) * (stage_r + 0.28),
                                  stage_bottom + 4.3), (0.08, 0.55, 0.7), steel, rot=(0, 0, a))

    # 发射台支撑结构：4 根立柱 + 横梁（都落在上面级尾裙高度，不遮挡喷口）
    post_h = stage_bottom + 0.55
    arm_z = stage_bottom + 0.18
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        px, py = math.cos(a) * 2.3, math.sin(a) * 2.3
        add_box('MountPost%d' % i, (px, py, post_h * 0.5), (0.3, 0.3, post_h), steel_dark)
        add_box('MountFoot%d' % i, (px, py, 0.16), (0.85, 0.85, 0.3), steel, bevel=0.03)
        # 向内伸向箭体的支撑臂
        inner = math.cos(a) * 1.12 - px
        add_box('MountArm%d' % i, (px + math.cos(a) * (inner * 0.5), py + math.sin(a) * (inner * 0.5), arm_z),
                (abs(inner) + 0.25, 0.2, 0.26), steel, rot=(0, 0, a))
    for i in range(4):
        a1 = i * math.pi / 2 + math.pi / 4
        a2 = (i + 1) * math.pi / 2 + math.pi / 4
        x1, y1 = math.cos(a1) * 2.3, math.sin(a1) * 2.3
        x2, y2 = math.cos(a2) * 2.3, math.sin(a2) * 2.3
        mx, my = (x1 + x2) * 0.5, (y1 + y2) * 0.5
        ang = math.atan2(y2 - y1, x2 - x1)
        add_box('MountBeam%d' % i, (mx, my, arm_z), (math.hypot(x2 - x1, y2 - y1), 0.22, 0.26), steel,
                rot=(0, 0, ang))
    add_cyl('MountRing', 2.1, 0.22, (0, 0, 0.3), steel_dark, verts=64)

    # 发射塔架（左后）
    add_lattice_tower(scene, -4.1, 2.0, 8.2, steel, steel_dark)

    # 尾焰：真体积发光（Cycles Volume Emission）：外焰 + 内芯 + 喷口亮盘（无硬边）
    exit_z = 2.58
    vol_outer = mat_volume_glow('M_PlumeOuterVol', (0.22, 0.5, 1.0), (0.5, 0.78, 1.0), 4.0, 10.8,
                                radial_power=2.3, z_power=1.6, edge=0.86,
                                turb_scale=1.7, turb_amount=0.58, turb_speed=1.15)
    vol_core = mat_volume_glow('M_PlumeCoreVol', (0.62, 0.86, 1.0), (0.96, 0.99, 1.0), 10.5, 34.0,
                               radial_power=2.1, z_power=1.35, edge=0.8,
                               turb_scale=2.3, turb_amount=0.4, turb_speed=1.45)
    add_cone('PlumeOuter', 1.22, 0.72, 2.35, (0.0, 0.0, exit_z - 1.175), vol_outer, verts=48, cap=True)
    add_cone('PlumeCore', 0.68, 0.46, 2.05, (0.0, 0.0, exit_z - 1.025), vol_core, verts=48, cap=True)
    add_cyl('PlumeThroat', 0.63, 0.035, (0.0, 0.0, exit_z - 0.012),
            mat_emission('M_PlumeThroat', (0.8, 0.93, 1.0), 34.0), verts=48)
    add_point(scene, 'PlumeLight', (0.0, -0.8, 1.0), 3400, (0.42, 0.68, 1.0), radius=1.0)
    add_area(scene, 'PlumeGround', (0.0, -0.4, 0.45), (0.0, -0.4, 2.0), 3.6, 280, (0.4, 0.66, 1.0))

    # 太阳 + 补光（低角度暖色逆光）
    add_sun(scene, Vector((0.76, 0.45, 0.20)).normalized(), 3.4, (1.0, 0.8, 0.58))
    add_area(scene, 'FillCool', (-6.5, -10.0, 5.5), (0.0, 0.0, 3.2), 8.0, 900, (0.5, 0.66, 1.0))
    add_area(scene, 'EngineKick', (-4.5, -5.5, 2.6), (0.0, 0.0, 3.0), 3.0, 260, (0.7, 0.82, 1.0))
    add_spot(scene, 'TowerFlood', (-3.9, 1.5, 7.6), (0.0, 0.0, 3.4), 3200, (1.0, 0.85, 0.62), 58, 0.4, 0.3)

    # 地球（右上小）
    ep = view_point(cam_loc, cam_target, 0.86, 0.81, 105.0, LENS)
    make_earth(scene, ep, 5.4, rot_z=1.2, tilt=0.3)

    if MOTION['anim']:
        # 多机位（阶段 AC）：A 远景点火全景 → B 低机位中景喷口 + 尾焰 → C 特写钟口 / 喉部亮盘与蓝白尾焰
        anim_shots(scene, [
            ('wide', 40.0, 1, [
                (1, cam_loc, cam_target),
                (18, (-11.05, -14.72, 2.1), (0.0, 0.38, 3.56)),
                (36, (-10.45, -14.95, 2.22), (-0.05, 0.35, 3.42)),
            ]),
            ('medium', 48.0, 37, [
                (37, (0.3, -9.4, 1.3), (0.0, 0.0, 2.85)),
                (54, (0.45, -8.8, 1.42), (0.0, 0.0, 2.88)),
                (72, (0.6, -8.2, 1.55), (0.0, 0.0, 2.92)),
            ]),
            ('close', 58.0, 73, [
                (73, (1.5, -4.4, 1.85), (0.0, 0.0, 2.42)),
                (84, (1.2, -4.2, 1.78), (0.0, 0.0, 2.4)),
                (96, (0.9, -4.0, 1.72), (0.0, 0.0, 2.38)),
            ]),
        ])
        # 阶段 AD：试车观测组（左后塔基 2 人：指挥 + 记录；右侧 1 人）
        ms = astro_materials()
        a0 = (-5.55, 0.55)
        a1 = (-6.35, 1.35)
        a2 = (4.3, -2.8)
        c1 = build_astronaut('Ast02Lead', (a0[0], a0[1], th(a0[0], a0[1])), yaw=yaw_to(a0, (0.0, 0.0)), accent='red', mats=ms)
        c2 = build_astronaut('Ast02Tech', (a1[0], a1[1], th(a1[0], a1[1])), yaw=yaw_to(a1, (0.0, 0.0)), accent='blue', mats=ms)
        c3 = build_astronaut('Ast02Wing', (a2[0], a2[1], th(a2[0], a2[1])), yaw=yaw_to(a2, (0.0, 0.0)), accent='blue', mats=ms)
        anim_astronaut(c1, 'point', cycles=1.0)
        anim_astronaut(c2, 'stand', cycles=1.0, phase=0.25)
        anim_astronaut(c3, 'stand', cycles=1.0, phase=0.55)
        # 尾焰 / 点光高频抖动
        anim_pulse_mat(vol_outer, lo=0.92, hi=1.1, cycles=3.0, phase=0.1)
        anim_flicker_mat(vol_core, base=1.0, amp=0.16, seed=0.7, speed=1.15)
        anim_light('PlumeLight', 3400, amp=0.16, seed=0.7)

    finish(scene, out_path)


# ============================================================ scene 03: he3 mining base
def build_he3_base(out_path, samples):
    reset_scene()
    scene = setup_render(1600, 900, samples)
    setup_world(scene, stars_strength=0.34, rot=(0.9, 0.4, 0.3))

    cam_loc = Vector((-6.6, -10.8, 2.0))
    cam_target = Vector((-0.5, 0.7, 1.95))
    LENS = 42.0
    add_camera(scene, cam_loc, cam_target, LENS)

    moon = lunar_material()
    rock_mat = mat_basic('M_Rock', (0.085, 0.08, 0.075), rough=0.95)
    terrain, th = make_terrain('LunarGround', radius=260, rings=136, segs=168, seed=5.2, amp=0.9,
                               craters=((-14, 26, 10, 1.4), (20, 22, 12, 1.7), (-26, -6, 6, 0.8),
                                        (12, -34, 7, 0.9)))
    terrain.data.materials.append(moon)
    add_rocks(scene, th, rock_mat, count=36, seed=11, r_min=6, r_max=46, exclude=4.5, size_max=0.75)

    pad_mat = mat_image('M_Pad', 'ground/pad_albedo.jpg', rough=0.72, metallic=0.25, mapping=(0.45, 0.45, 1),
                        noise_bump=0.3, bump_scale=2.0)
    steel = mat_basic('M_Steel', (0.5, 0.52, 0.55), metallic=0.9, rough=0.32)
    paint = mat_basic('M_Paint', (0.78, 0.79, 0.8), metallic=0.2, rough=0.45, coat=0.2)
    red_band = mat_basic('M_RedBand', (0.44, 0.05, 0.04), metallic=0.1, rough=0.4, coat=0.4)
    cyan_emit = mat_emission('M_CyanEmit', (0.25, 0.82, 1.0), 9.0)
    warm_emit = mat_emission('M_WarmLamp', (1.0, 0.74, 0.4), 26.0)
    panel = mat_basic('M_SolarPanel', (0.015, 0.035, 0.13), metallic=0.55, rough=0.2, coat=0.4)

    add_cyl('TankPad', 1.95, 0.16, (0, 0, 0.06), pad_mat, verts=96, bevel=0.04)
    add_torus('TankPadGlow', 1.82, 0.022, (0, 0, 0.15), cyan_emit)
    # 展品：氦-3 低温储罐（主位）
    place_glb(os.path.join(GLB_DIR, 'he3-cryo-tank.glb'), (0.0, 0.0, 0.14 + 1.56),
              rot=(0, 0, 0.55), target_max=3.25)

    # 副罐（复用 GLB，比例 0.62）与处理厂房
    place_glb(os.path.join(GLB_DIR, 'he3-cryo-tank.glb'), (-3.35, 1.9, 0.0 + 0.95),
              rot=(0, 0, 1.4), scale=0.62)
    add_box('PlantBase', (-4.4, 3.9, 0.5), (3.0, 2.2, 1.0), paint, rot=(0, 0, 0.25), bevel=0.06)
    add_cyl('PlantTower', 0.62, 2.3, (-4.8, 3.9, 2.15), steel, verts=40, bevel=0.03)
    add_cyl('PlantTowerBand', 0.64, 0.3, (-4.8, 3.9, 2.5), red_band, verts=40)
    add_cone('PlantCap', 0.7, 0.28, 0.55, (-4.8, 3.9, 3.55), steel, verts=40)
    add_cyl('PlantStack', 0.14, 2.2, (-5.6, 4.3, 3.2), steel, verts=24)
    add_sphere('PlantTank', 0.75, (-3.7, 3.6, 1.45), paint, segs=40, rings=20)
    # 管道：主管 + 副管（球节）
    def pipe(p1, p2, r, mat, name='Pipe'):
        p1 = Vector(p1)
        p2 = Vector(p2)
        d = p2 - p1
        mid = (p1 + p2) * 0.5
        rot = d.to_track_quat('Z', 'Y').to_euler()
        return add_cyl(name, r, d.length, mid, mat, rot=rot, verts=20)

    pipe((-0.3, 0.9, 0.55), (-1.6, 1.5, 0.42), 0.14, steel, 'PipeA')
    pipe((-1.6, 1.5, 0.42), (-3.2, 1.9, 0.55), 0.14, steel, 'PipeB')
    pipe((-1.6, 1.5, 0.42), (-1.7, 1.55, 1.6), 0.07, steel, 'PipeRiser')
    add_sphere('PipeElbow', 0.19, (-1.6, 1.5, 0.42), steel, segs=20, rings=12)
    add_sphere('PipeElbow2', 0.11, (-1.7, 1.55, 1.6), steel, segs=20, rings=12)
    add_torus('PipeGlow', 0.15, 0.02, (-0.55, 1.02, 0.52), cyan_emit,
              rot=(math.radians(82), 0, math.radians(20)))
    # 太阳能阵（右后三排）
    for row in range(3):
        for col in range(3):
            px = 4.2 + col * 1.65
            py = 2.2 + row * 2.1
            pzz = th(px, py) + 1.15
            add_box('Solar%d_%d' % (row, col), (px, py, pzz), (1.5, 0.05, 1.0), panel,
                    rot=(math.radians(52), 0, 0.35))
            add_cyl('SolarLeg%d_%d' % (row, col), 0.05, 1.5, (px, py, th(px, py) + 0.6), steel, verts=12)
    # 泛光灯杆（移到右侧不挡主罐）
    add_cyl('LampPole', 0.07, 3.2, (2.7, -2.3, 1.55), steel, verts=16)
    add_box('LampHead', (2.7, -2.3, 3.2), (0.75, 0.3, 0.16), steel)
    add_box('LampBulb', (2.7, -2.3, 3.1), (0.62, 0.24, 0.04), warm_emit)
    add_spot(scene, 'LampSpot', (2.7, -2.3, 3.1), (0.0, 0.0, 1.6), 2400, (1.0, 0.82, 0.58), 74, 0.5, 0.2)

    # 低角度太阳（左后逆光）+ 冷补光
    add_sun(scene, Vector((-0.74, 0.5, 0.24)).normalized(), 3.4, (1.0, 0.84, 0.64))
    add_area(scene, 'FillCool', (4.0, -7.5, 4.5), (0, 0, 1.6), 7.0, 620, (0.45, 0.62, 1.0))

    # 地球（右上，留出顶部安全边距）
    ep = view_point(cam_loc, cam_target, 0.83, 0.78, 105.0, LENS)
    make_earth(scene, ep, 6.8, rot_z=2.9, tilt=0.2)

    if MOTION['anim']:
        # 多机位（阶段 AC）：A 远景主罐 + 处理厂 + 太阳阵建立 → B 右前中景主罐 / 太阳能阵 / 地球 → C 特写罐顶阀门与铜环
        anim_shots(scene, [
            ('wide', 42.0, 1, [
                (1, cam_loc, cam_target),
                (18, (-6.36, -10.65, 2.03), (-0.5, 0.7, 1.96)),
                (36, (-6.12, -10.5, 2.07), (-0.5, 0.7, 1.97)),
            ]),
            ('medium', 44.0, 37, [
                (37, (-1.2, -9.4, 1.75), (0.2, 0.4, 2.05)),
                (54, (-1.8, -9.05, 1.82), (0.18, 0.4, 2.04)),
                (72, (-2.4, -8.7, 1.9), (0.16, 0.4, 2.02)),
            ]),
            ('close', 58.0, 73, [
                (73, (-1.9, -4.9, 3.05), (0.0, 0.0, 2.5)),
                (84, (-1.4, -4.7, 2.98), (0.0, 0.0, 2.48)),
                (96, (-0.9, -4.5, 2.9), (0.0, 0.0, 2.46)),
            ]),
        ])
        # 阶段 AD：巡检员（罐旁作业）+ 左侧行走
        ms = astro_materials()
        w0 = (-4.6, -2.15)
        w1 = (-3.9, -1.45)
        ins = (-2.6, 0.65)
        a3w = build_astronaut('Ast03Walker', (w0[0], w0[1], th(w0[0], w0[1])), yaw=yaw_to(w0, w1), accent='red', mats=ms)
        a3i = build_astronaut('Ast03Insp', (ins[0], ins[1], th(ins[0], ins[1])), yaw=yaw_to(ins, (0.0, 0.0)), accent='blue', mats=ms)
        anim_astronaut(a3w, 'walk', path=[(w0[0], w0[1], th(w0[0], w0[1])), (w1[0], w1[1], th(w1[0], w1[1]))], z_fn=th, cycles=2.0)
        anim_astronaut(a3i, 'work', cycles=1.5)
        # 基座青环呼吸、泛光灯微幅闪烁
        anim_emit('M_CyanEmit', 9.0, lo=0.8, hi=1.32, cycles=1.8)
        anim_emit('M_WarmLamp', 26.0, lo=0.94, hi=1.07, cycles=2.0)
        anim_light('LampSpot', 2400, amp=0.06, cycles=2.0)

    finish(scene, out_path)


# ============================================================ scene 04: lunar habitat
def build_habitat_base(out_path, samples):
    reset_scene()
    scene = setup_render(1600, 900, samples)
    setup_world(scene, stars_strength=0.32, rot=(1.6, 0.5, 0.7))

    cam_loc = Vector((-7.0, -11.4, 2.25))
    cam_target = Vector((0.0, 0.9, 1.75))
    LENS = 42.0
    add_camera(scene, cam_loc, cam_target, LENS)

    moon = lunar_material()
    rock_mat = mat_basic('M_Rock', (0.085, 0.08, 0.075), rough=0.95)
    terrain, th = make_terrain('LunarGround', radius=260, rings=136, segs=168, seed=8.7, amp=1.0,
                               craters=((18, 30, 12, 1.8), (-16, 24, 9, 1.2), (4, -38, 7, 0.9),
                                        (28, 4, 8, 1.1)))
    terrain.data.materials.append(moon)
    add_rocks(scene, th, rock_mat, count=38, seed=13, r_min=6, r_max=46, exclude=5, size_max=0.8)

    pad_mat = mat_image('M_Pad', 'ground/pad_albedo.jpg', rough=0.72, metallic=0.25, mapping=(0.4, 0.4, 1),
                        noise_bump=0.3, bump_scale=2.0)
    steel = mat_basic('M_Steel', (0.5, 0.52, 0.55), metallic=0.9, rough=0.32)
    dome_mat = mat_basic('M_Dome', (0.63, 0.65, 0.7), metallic=0.55, rough=0.36, coat=0.15)
    cyan_emit = mat_emission('M_CyanEmit', (0.25, 0.82, 1.0), 8.0)
    warm_emit = mat_emission('M_WarmWindow', (1.0, 0.74, 0.4), 14.0)
    lamp_emit = mat_emission('M_WarmLamp', (1.0, 0.74, 0.4), 26.0)
    panel = mat_basic('M_SolarPanel', (0.015, 0.035, 0.13), metallic=0.55, rough=0.2, coat=0.4)
    red_band = mat_basic('M_RedBand', (0.44, 0.05, 0.04), metallic=0.1, rough=0.4, coat=0.4)

    add_cyl('HabPad', 3.3, 0.14, (0, 0, 0.05), pad_mat, verts=96, bevel=0.04)
    add_torus('HabPadGlow', 3.1, 0.022, (0, 0, 0.13), cyan_emit)
    # 展品：月面居住舱（横卧，长边沿 X）
    place_glb(os.path.join(GLB_DIR, 'habitat-module.glb'), (0.0, 0.0, 0.12 + 0.95),
              rot=(0, 0, 0.38), target_max=4.1)

    # 左后穹顶舱
    add_sphere('Dome', 2.25, (-4.3, 2.0, 0.12), dome_mat, scale=(1, 1, 0.66), segs=64, rings=24)
    add_torus('DomeRing', 2.26, 0.085, (-4.3, 2.0, 0.74), steel)
    add_torus('DomeBase', 2.26, 0.07, (-4.3, 2.0, 0.2), steel)
    add_cyl('DomeHatch', 0.42, 0.5, (-4.3, 2.0, 1.74), steel, verts=32, bevel=0.04)
    for i, a in enumerate((-2.55, -2.15, -1.75, -1.35, -0.95)):
        add_box('DomeWin%d' % i, (-4.3 + math.cos(a) * 2.1, 2.0 + math.sin(a) * 2.1, 0.62),
                (0.44, 0.44, 0.12), warm_emit, rot=(0, 0, a))
    # 连廊：从居住舱左端斜向连到穹顶舱
    c1 = Vector((-2.35, 0.42, 0.66))
    c2 = Vector((-3.95, 1.72, 0.66))
    cd = c2 - c1
    c_rot = cd.to_track_quat('Z', 'Y').to_euler()
    add_cyl('Corridor', 0.43, cd.length, (c1 + c2) * 0.5, dome_mat, rot=c_rot, verts=32)
    add_torus('CorridorRingA', 0.46, 0.055, c1 + cd * 0.16, steel, rot=c_rot)
    add_torus('CorridorRingB', 0.46, 0.055, c1 + cd * 0.84, steel, rot=c_rot)
    # 太阳能阵（右后）
    for row in range(2):
        for col in range(4):
            px = 3.4 + col * 1.6
            py = 3.2 + row * 2.0
            pzz = th(px, py) + 1.2
            add_box('Solar%d_%d' % (row, col), (px, py, pzz), (1.45, 0.05, 1.05), panel,
                    rot=(math.radians(55), 0, 0.4))
            add_cyl('SolarLeg%d_%d' % (row, col), 0.05, 1.55, (px, py, th(px, py) + 0.62), steel, verts=12)
    # 通讯塔
    tx, ty = -1.9, 4.4
    add_cyl('CommMast', 0.07, 5.2, (tx, ty, 2.6), steel, verts=16)
    add_cyl('CommMast2', 0.035, 2.0, (tx, ty, 6.1), steel, verts=12)
    add_sphere('CommDish', 0.62, (tx + 0.35, ty - 0.15, 4.9),
               mat_basic('M_Dish', (0.85, 0.85, 0.86), metallic=0.3, rough=0.45),
               scale=(1, 0.32, 1), rot=(math.radians(50), 0, 0.5), segs=40, rings=12)
    add_sphere('CommBeacon', 0.055, (tx, ty, 7.15), mat_emission('M_RedBeacon', (1.0, 0.1, 0.06), 26.0),
               segs=12, rings=8)
    # 泛光灯（移出右侧画框，只保留暖色光斑）
    add_cyl('LampPole', 0.06, 3.2, (6.8, -3.6, 1.6), steel, verts=16)
    add_box('LampHead', (6.8, -3.6, 3.22), (0.5, 0.24, 0.12), steel)
    add_box('LampBulb', (6.8, -3.6, 3.14), (0.4, 0.18, 0.035), lamp_emit)
    add_spot(scene, 'LampSpot', (6.8, -3.6, 3.14), (0.6, 0.6, 1.2), 2200, (1.0, 0.82, 0.58), 76, 0.5, 0.2)
    # 货物箱 + 储罐（放远、缩小，不抢前景）
    add_box('CrateA', (-2.9, -0.7, 0.28), (0.8, 0.65, 0.48), red_band, rot=(0, 0, 0.3), bevel=0.04)
    add_box('CrateB', (-2.15, -1.05, 0.24), (0.62, 0.52, 0.38), steel, rot=(0, 0, -0.25), bevel=0.04)
    add_cyl('SideTank', 0.42, 1.5, (3.55, 1.5, 0.78), mat_basic('M_White', (0.82, 0.83, 0.85), metallic=0.3, rough=0.4),
            verts=36, bevel=0.12)

    # 低角度太阳（右后暖光）+ 冷补光
    add_sun(scene, Vector((0.78, 0.44, 0.20)).normalized(), 3.7, (1.0, 0.8, 0.58))
    add_area(scene, 'FillCool', (-6.5, -10.5, 5.2), (0, 0, 1.3), 9.0, 1150, (0.5, 0.66, 1.0))

    # 地球（右上大）
    ep = view_point(cam_loc, cam_target, 0.80, 0.79, 112.0, LENS)
    make_earth(scene, ep, 9.4, rot_z=4.1, tilt=0.24)

    if MOTION['anim']:
        # 多机位（阶段 AC）：A 远景居住舱 + 穹顶 + 通讯塔 + 大地球 → B 中景舱体与穹顶 / 塔架 → C 特写舱体舷窗段
        anim_shots(scene, [
            ('wide', 42.0, 1, [
                (1, cam_loc, cam_target),
                (18, (-6.77, -11.12, 2.27), (-0.02, 0.9, 1.76)),
                (36, (-6.55, -10.85, 2.30), (-0.05, 0.9, 1.78)),
            ]),
            ('medium', 46.0, 37, [
                (37, (-3.2, -7.4, 1.85), (-0.6, 1.0, 1.65)),
                (54, (-2.6, -7.0, 1.9), (-0.55, 1.0, 1.66)),
                (72, (-2.0, -6.6, 1.95), (-0.5, 1.0, 1.68)),
            ]),
            ('close', 58.0, 73, [
                (73, (3.6, -4.2, 2.15), (0.35, 0.1, 1.4)),
                (84, (3.0, -4.0, 2.08), (0.3, 0.1, 1.38)),
                (96, (2.4, -3.8, 2.0), (0.25, 0.1, 1.36)),
            ]),
        ])
        # 阶段 AD：左侧搬运/巡检行走 + 舱后太阳能阵作业
        ms = astro_materials()
        w0 = (-4.8, -2.3)
        w1 = (-3.8, -1.6)
        chk = (-1.9, -1.5)
        a4w = build_astronaut('Ast04Walker', (w0[0], w0[1], th(w0[0], w0[1])), yaw=yaw_to(w0, w1), accent='red', mats=ms)
        a4c = build_astronaut('Ast04Cargo', (chk[0], chk[1], th(chk[0], chk[1])), yaw=yaw_to(chk, (-2.6, -1.0)), accent='blue', mats=ms)
        anim_astronaut(a4w, 'walk', path=[(w0[0], w0[1], th(w0[0], w0[1])), (w1[0], w1[1], th(w1[0], w1[1]))], z_fn=th, cycles=2.0)
        anim_astronaut(a4c, 'work', cycles=1.2)
        # 舷窗暖光微呼吸、基座青环脉动、天线顶红灯快闪
        anim_emit('M_WarmWindow', 14.0, lo=0.86, hi=1.18, cycles=1.5)
        anim_emit('M_CyanEmit', 8.0, lo=0.82, hi=1.26, cycles=2.0, phase=0.25)
        anim_emit('M_RedBeacon', 26.0, lo=0.12, hi=1.3, cycles=4.0, blink=True)

    finish(scene, out_path)


# ============================================================ scene 05: nav beacon night
def build_beacon_field(out_path, samples):
    reset_scene()
    scene = setup_render(1600, 900, samples)
    setup_world(scene, stars_strength=0.9, rot=(2.2, 0.3, 0.4))

    cam_loc = Vector((-6.4, -10.4, 1.8))
    cam_target = Vector((0.3, 0.5, 2.25))
    LENS = 40.0
    add_camera(scene, cam_loc, cam_target, LENS)

    moon = lunar_material(mapping=0.045, tint=(0.62, 0.64, 0.7))
    rock_mat = mat_basic('M_Rock', (0.055, 0.055, 0.06), rough=0.9)
    terrain, th = make_terrain('LunarGround', radius=260, rings=136, segs=168, seed=12.1, amp=1.0,
                               craters=((-18, 22, 10, 1.4), (16, 34, 13, 1.8), (-8, -30, 6, 0.7),
                                        (26, -8, 7, 1.0)))
    terrain.data.materials.append(moon)
    add_rocks(scene, th, rock_mat, count=34, seed=17, r_min=6, r_max=46, exclude=5, size_max=0.75)

    pad_mat = mat_image('M_Pad', 'ground/pad_albedo.jpg', rough=0.42, metallic=0.35, mapping=(0.35, 0.35, 1),
                        noise_bump=0.25, bump_scale=2.0, tint=(0.72, 0.76, 0.85))
    steel = mat_basic('M_Steel', (0.4, 0.42, 0.46), metallic=0.88, rough=0.35)
    steel_dark = mat_basic('M_SteelDark', (0.07, 0.075, 0.085), metallic=0.75, rough=0.45)
    amber_emit = mat_emission('M_Amber', (1.0, 0.46, 0.1), 42.0)
    cyan_emit = mat_emission('M_Cyan', (0.2, 0.78, 1.0), 16.0)
    white_emit = mat_emission('M_White', (0.9, 0.95, 1.0), 24.0)
    warm_emit = mat_emission('M_WarmWindow', (1.0, 0.7, 0.36), 9.0)
    hull = mat_image('M_LanderHull', 'rocket/hull_albedo.jpg', rough=0.45, metallic=0.5,
                     mapping=(1.5, 1.5, 1), tint=(0.8, 0.82, 0.88))

    # 起降坪（右后）
    PX, PY = 2.9, 2.4
    add_cyl('LandingPad', 4.4, 0.12, (PX, PY, 0.05), pad_mat, verts=96)
    for i in range(24):
        a = i * 2 * math.pi / 24
        add_sphere('PadLight%d' % i, 0.07, (PX + 4.2 * math.cos(a), PY + 4.2 * math.sin(a), 0.16),
                   cyan_emit if i % 2 == 0 else amber_emit, segs=12, rings=8)
    add_torus('PadInner', 2.1, 0.045, (PX, PY, 0.12), mat_basic('M_PadYellow', (0.75, 0.55, 0.08),
                                                               metallic=0.2, rough=0.5))
    # 展品：导航信标塔（左前主位）
    BX, BY = -1.35, -1.0
    place_glb(os.path.join(GLB_DIR, 'nav-beacon.glb'), (BX, BY, 1.92),
              rot=(0, 0, 0.5), target_max=3.85)
    base_pad = mat_image('M_BeaconPad', 'ground/industrial_albedo.jpg', rough=0.5, metallic=0.5,
                         mapping=(0.5, 0.5, 1), tint=(0.75, 0.78, 0.86), noise_bump=0.2)
    add_cyl('BeaconPad', 1.15, 0.14, (BX, BY, 0.05), base_pad, verts=64, bevel=0.03)
    add_torus('BeaconPadGlow', 1.02, 0.022, (BX, BY, 0.13), amber_emit)

    # 着陆器（坪上，右后）
    lx, ly = PX, PY
    add_cyl('LanderStage', 1.05, 0.55, (lx, ly, 1.55), hull, verts=48, bevel=0.05)
    add_cyl('LanderCabin', 0.86, 1.15, (lx, ly, 2.35), hull, verts=48, bevel=0.08)
    add_cone('LanderTop', 0.86, 0.45, 0.45, (lx, ly, 3.15), steel, verts=48)
    add_cone('LanderBell', 0.42, 0.2, 0.6, (lx, ly, 0.95), steel_dark, verts=32)
    add_cyl('LanderAntenna', 0.035, 0.9, (lx + 0.3, ly - 0.2, 3.7), steel, verts=12)
    add_sphere('LanderBeacon', 0.05, (lx + 0.3, ly - 0.2, 4.17), white_emit, segs=12, rings=8)
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        px, py = lx + math.cos(a) * 1.65, ly + math.sin(a) * 1.65
        add_cyl('LanderLeg%d' % i, 0.07, 1.95, ((lx + px) * 0.5, (ly + py) * 0.5, 1.05), steel,
                rot=(math.sin(a) * 0.55, -math.cos(a) * 0.55, 0), verts=16)
        add_cyl('LanderFoot%d' % i, 0.34, 0.1, (px, py, 0.2), steel_dark, verts=24)
    for i in range(3):
        a = i * 2 * math.pi / 3 + 0.4
        add_box('LanderWin%d' % i, (lx + math.cos(a) * 0.84, ly + math.sin(a) * 0.84, 2.5),
                (0.34, 0.06, 0.2), warm_emit, rot=(0, 0, a + math.pi / 2))
    add_point(scene, 'LanderGlow', (lx, ly, 0.9), 260, (0.3, 0.7, 1.0), radius=0.4)

    # 信标灯芯位置：塔高 3.85，灯芯约在 84% 高度处
    lamp_z = 3.85 * 0.84
    add_sphere('BeaconGlow', 0.12, (BX, BY, lamp_z), amber_emit, segs=20, rings=12)
    add_point(scene, 'BeaconLight', (BX, BY, lamp_z), 1600, (1.0, 0.52, 0.16), radius=0.25)
    add_spot(scene, 'BeaconDown', (BX, BY, lamp_z), (BX, BY - 0.5, 0), 2200, (1.0, 0.55, 0.2), 115, 0.6, 0.25)
    # 光柱：真体积发光（Cycles Volume Emission）——灯芯处最亮、向上渐隐、径向羽化（无硬边锥体）
    beam_m = mat_volume_glow('M_BeamVol', (1.0, 0.72, 0.3), (1.0, 0.4, 0.08), 2.8, 0.25,
                             radial_power=2.0, z_power=1.45, edge=0.86,
                             turb_scale=1.15, turb_amount=0.32, turb_speed=0.7)
    add_cone('BeaconBeam', 0.24, 1.18, 7.6, (BX, BY, lamp_z - 0.05 + 3.8), beam_m, verts=48, cap=True)

    # 进近灯（左侧向远处延伸的一排）
    for i in range(9):
        t = i / 8.0
        lx2 = -4.2 - t * 9.0
        ly2 = -2.5 + t * 16.0
        zz = th(lx2, ly2)
        add_cyl('ApproachPost%d' % i, 0.045, 0.5, (lx2, ly2, zz + 0.25), steel_dark, verts=10)
        add_sphere('ApproachLight%d' % i, 0.075, (lx2, ly2, zz + 0.56), amber_emit if i % 2 == 0 else cyan_emit,
                   segs=12, rings=8)
    # 远处油罐/建筑剪影
    add_cyl('FarTank', 1.2, 2.6, (-8.5, 9.5, th(-8.5, 9.5) + 1.2), steel_dark, verts=32)
    add_cyl('FarTank2', 0.9, 1.9, (-10.6, 11.2, th(-10.6, 11.2) + 0.9), steel_dark, verts=32)

    # 冷月光 + 冷补光
    add_sun(scene, Vector((-0.62, 0.55, 0.36)).normalized(), 0.55, (0.55, 0.7, 1.0))
    add_area(scene, 'FillNight', (-4.0, -6.5, 5.0), (0.5, 0.8, 1.6), 8.0, 260, (0.32, 0.48, 0.95))
    add_area(scene, 'PadWash', (PX - 1.0, PY - 4.5, 5.5), (PX, PY, 1.0), 3.0, 420, (0.45, 0.66, 1.0))

    # 地球（右上）
    ep = view_point(cam_loc, cam_target, 0.84, 0.85, 115.0, LENS)
    make_earth(scene, ep, 7.2, rot_z=0.7, tilt=0.3)

    if MOTION['anim']:
        # 多机位（阶段 AC）：A 夜航远景信标光柱 + 起降坪 → B 低机位仰拍信标塔 / 光柱 / 着陆器 → C 特写信标灯芯与光柱根部
        anim_shots(scene, [
            ('wide', 40.0, 1, [
                (1, cam_loc, cam_target),
                (18, (-6.0, -10.6, 1.9), (0.32, 0.5, 2.3)),
                (36, (-5.65, -10.75, 1.98), (0.35, 0.5, 2.36)),
            ]),
            ('medium', 40.0, 37, [
                (37, (-0.8, -8.4, 1.3), (0.7, 1.0, 2.8)),
                (54, (-0.1, -7.9, 1.42), (0.7, 1.0, 2.82)),
                (72, (0.6, -7.4, 1.55), (0.7, 1.0, 2.85)),
            ]),
            ('close', 55.0, 73, [
                (73, (-4.3, -5.3, 2.45), (-1.35, -1.0, 3.18)),
                (84, (-3.8, -5.15, 2.55), (-1.35, -1.0, 3.2)),
                (96, (-3.3, -5.0, 2.65), (-1.35, -1.0, 3.22)),
            ]),
        ])
        # 阶段 AD：夜航引导员（双发光指挥棒）+ 坪缘观察员
        ms = astro_materials()
        g0 = (-4.0, -0.7)
        g1 = (5.2, -1.4)
        pad_c = (2.9, 2.4)
        a5g = build_astronaut('Ast05Marshal', (g0[0], g0[1], th(g0[0], g0[1])), yaw=yaw_to(g0, pad_c),
                              accent='red', batons=True, mats=ms)
        a5w = build_astronaut('Ast05Rim', (g1[0], g1[1], th(g1[0], g1[1])), yaw=yaw_to(g1, pad_c), accent='blue', mats=ms)
        anim_astronaut(a5g, 'guide', cycles=1.25)
        anim_astronaut(a5w, 'stand', cycles=1.0, phase=0.4)
        anim_emit('M_AstBaton', 25.0, lo=0.82, hi=1.22, cycles=3.0)
        # 光柱呼吸脉动 + 信标点光同步
        anim_pulse_mat(beam_m, lo=0.62, hi=1.32, cycles=1.75, phase=0.05)
        anim_light('BeaconLight', 1600, amp=0.34, cycles=1.75)
        anim_pulse_mat(bpy.data.materials.get('M_Amber'), lo=0.82, hi=1.18, cycles=1.75, phase=0.05)

    finish(scene, out_path)


# ============================================================ main
BUILDERS = {
    'docking-collar': build_orbital_dock,
    'engine-nozzle': build_engine_hotfire,
    'he3-cryo-tank': build_he3_base,
    'habitat-module': build_habitat_base,
    'nav-beacon': build_beacon_field,
}


def main():
    argv = sys.argv
    argv = argv[argv.index('--') + 1:] if '--' in argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='')
    ap.add_argument('--samples', type=int, default=128)
    ap.add_argument('--only', default='')
    ap.add_argument('--anim', default='', help='动效模式：逗号分隔场景 id，输出 H.264 MP4 到 --out 目录')
    ap.add_argument('--frames', type=int, default=120)
    ap.add_argument('--fps', type=int, default=24)
    ap.add_argument('--fstop', type=float, default=4.0, help='动效景深光圈；0 关闭景深')
    ap.add_argument('--earth-spin', type=float, default=0.07, help='动效地球自转 UV 经度漂移量')
    ap.add_argument('--cloud-drift', type=float, default=0.125, help='动效云层 UV 经度漂移量')
    ap.add_argument('--shots-preview', action='store_true',
                    help='多机位预览：不渲染整段动画，仅在每个镜头中点渲染 800×450 / 16 SPP PNG（文件名含 shot<帧>_<镜头名>）')
    args = ap.parse_args(argv)
    anim_ids = [s.strip() for s in args.anim.split(',') if s.strip()]
    MOTION['anim'] = bool(anim_ids)
    MOTION['frames'] = args.frames
    MOTION['fps'] = args.fps
    MOTION['dof'] = args.fstop
    MOTION['earth_spin'] = args.earth_spin
    MOTION['cloud_drift'] = args.cloud_drift
    MOTION['preview'] = bool(args.shots_preview)
    default_out = os.path.join(ROOT, '.tmp', 'showcase', 'motion' if anim_ids else 'scenes')
    out_dir = os.path.abspath(args.out or default_out)
    os.makedirs(out_dir, exist_ok=True)
    only = anim_ids if anim_ids else [s.strip() for s in args.only.split(',') if s.strip()]
    ext = '.mp4' if anim_ids else '.png'
    for sid in SCENES:
        if only and sid not in only:
            continue
        log('building', sid, 'mode=%s frames=%d fps=%d samples=%d' % (
            'motion' if anim_ids else 'still', args.frames if anim_ids else 1, args.fps, args.samples))
        BUILDERS[sid](os.path.join(out_dir, sid + ext), args.samples)
    log('DONE')


if __name__ == '__main__':
    main()