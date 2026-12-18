"""《移山计划 · 地月方舟》建模展示馆展品 —— Blender 无头建模脚本（步骤 1：原始几何体）

用法（经 blender-skills runner 调用）：
    python run_in_blender.py --empty scripts/blender/gallery_model.py -- <assetId> <out.blend>

每个 assetId 只搭建「未倒角」的原始硬表面部件并保存为 .blend；
后续倒角堆栈 / PBR 材质 / 质检 / 导出由 scripts/blender/build_gallery_assets.py
调用 blender-skills 的 apply_stack / build_pbr_material / qa_check / export_asset 完成。

所有尺寸单位：Blender 米（Z 轴向上）。导出 glTF 时自动转为 Y 轴向上。
"""
import json
import math
import sys

import bmesh
import bpy


def _apply_rot_scale(ob):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)


def add_cyl(name, r, depth, loc=(0, 0, 0), rot=(0, 0, 0), verts=48):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    if any(abs(a) > 1e-6 for a in rot):
        _apply_rot_scale(ob)
    return ob


def add_torus(name, major, minor, loc=(0, 0, 0), rot=(0, 0, 0), maj_seg=48, min_seg=12):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major, minor_radius=minor, major_segments=maj_seg, minor_segments=min_seg,
        location=loc, rotation=rot,
    )
    ob = bpy.context.active_object
    ob.name = name
    if any(abs(a) > 1e-6 for a in rot):
        _apply_rot_scale(ob)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def add_sphere(name, r, loc=(0, 0, 0), scale=(1, 1, 1), seg=40, rings=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=r, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = scale
    _apply_rot_scale(ob)
    return ob


def add_box(name, size, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = size
    _apply_rot_scale(ob)
    return ob


def shade_smooth(ob):
    for p in ob.data.polygons:
        p.use_smooth = True


def make_spun_bell(name, profile, steps=72, thickness=0.035):
    """旋转成型：闭合剖面绕 Z 轴旋一圈得到钟形喷口（外壁 profile 从上到下 + 内壁反向）。"""
    outer = list(profile)
    inner = [(max(r - thickness, 0.02), z) for (r, z) in reversed(outer)]
    loop = outer + inner
    bm = bmesh.new()
    vs = [bm.verts.new((r, 0.0, z)) for r, z in loop]
    es = [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
    bmesh.ops.spin(
        bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), dvec=(0, 0, 0),
        angle=math.tau, steps=steps, use_duplicate=False,
    )
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def uv_smart(ob):
    """bmesh 自建网格没有 UV：用 Smart UV Project 补一套（qa_check 要求每个网格有 UV）。"""
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    try:
        bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.02)
    except TypeError:
        bpy.ops.uv.smart_project()
    bpy.ops.object.mode_set(mode="OBJECT")


def add_emissive(name, ob, color, strength):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        for key in ("Emission Color", "Emission"):
            if key in bsdf.inputs:
                bsdf.inputs[key].default_value = (*color, 1.0)
                break
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = strength
        if "Roughness" in bsdf.inputs:
            bsdf.inputs["Roughness"].default_value = 0.35
    ob.data.materials.append(mat)
    return mat


# ----------------------------------------------------------------------------
# 1) 对接环组件 DOCKING COLLAR
# ----------------------------------------------------------------------------
def build_docking_collar():
    ring = add_cyl("CollarRing", 0.9, 0.7, (0, 0, 0), verts=64)
    cutter = add_cyl("CollarBore", 0.55, 1.6, (0, 0, 0), verts=48)
    for i in range(8):
        a = i * math.pi / 4.0
        add_box(f"CollarLug_{i:02d}", (0.24, 0.16, 0.88), (math.cos(a) * 0.80, math.sin(a) * 0.80, 0.0), (0, 0, a))
    for i in range(16):
        a = (i + 0.5) * math.pi / 8.0
        add_cyl(f"CollarBolt_{i:02d}", 0.032, 0.10, (math.cos(a) * 0.74, math.sin(a) * 0.74, 0.375), verts=12)
    return ring, [cutter]


# ----------------------------------------------------------------------------
# 2) 主引擎喷口 ENGINE BELL NOZZLE
# ----------------------------------------------------------------------------
def build_engine_nozzle():
    profile = [
        (0.30, 0.62), (0.31, 0.50), (0.36, 0.38), (0.45, 0.26), (0.57, 0.15),
        (0.72, 0.04), (0.88, -0.06), (1.02, -0.14),
    ]
    bell = make_spun_bell("NozzleBell", profile, steps=72, thickness=0.035)
    uv_smart(bell)
    shade_smooth(bell)
    add_cyl("NozzleThroat", 0.36, 0.12, (0, 0, 0.66), verts=48)
    for i, (r, z) in enumerate([(0.48, 0.225), (0.65, 0.09), (0.84, -0.03)]):
        add_torus(f"NozzleBand_{i}", r, 0.03, (0, 0, z))
    for i in range(12):
        a = i * math.pi / 6.0
        add_cyl(f"NozzleBolt_{i:02d}", 0.03, 0.10, (math.cos(a) * 0.33, math.sin(a) * 0.33, 0.74), verts=10)
    add_box("NozzleTrunnionL", (0.14, 0.30, 0.16), (-0.40, 0, 0.70))
    add_box("NozzleTrunnionR", (0.14, 0.30, 0.16), (0.40, 0, 0.70))
    return bell


# ----------------------------------------------------------------------------
# 3) 氦-3 低温储罐 HELIUM-3 CRYO TANK
# ----------------------------------------------------------------------------
def build_cryo_tank():
    add_cyl("TankCyl", 0.55, 1.3, (0, 0, 1.5), verts=56)
    cb = add_sphere("TankCapBottom", 0.55, (0, 0, 0.85))
    ct = add_sphere("TankCapTop", 0.55, (0, 0, 2.15))
    shade_smooth(cb)
    shade_smooth(ct)
    add_cyl("TankBandLow", 0.575, 0.07, (0, 0, 1.08), verts=56)
    add_cyl("TankBandMid", 0.575, 0.07, (0, 0, 1.5), verts=56)
    add_cyl("TankBandHigh", 0.575, 0.07, (0, 0, 1.92), verts=56)
    # 底部三脚支架 + 基环
    for i in range(3):
        a = math.radians(30 + 120 * i)
        add_box(f"TankLeg_{i}", (0.10, 0.10, 0.46), (math.cos(a) * 0.36, math.sin(a) * 0.36, 0.25), (0, 0, a))
    add_cyl("TankBase", 0.46, 0.06, (0, 0, 0.03), verts=40)
    # 顶部阀组
    add_cyl("TankNeck", 0.16, 0.20, (0, 0, 2.76), verts=32)
    add_cyl("TankValve", 0.125, 0.16, (0, 0, 2.92), verts=24)
    add_torus("TankHandwheel", 0.15, 0.026, (0, 0, 3.00), maj_seg=36, min_seg=10)
    add_torus("TankWheelSpoke", 0.075, 0.016, (0, 0, 3.00), maj_seg=24, min_seg=8)
    for i, sx in enumerate((-1, 1)):
        add_cyl(f"TankPipe_{i}", 0.035, 0.36, (sx * 0.26, 0, 2.72), rot=(0, math.pi / 2, 0), verts=16)
        add_cyl(f"TankFlange_{i}", 0.07, 0.055, (sx * 0.44, 0, 2.72), rot=(0, math.pi / 2, 0), verts=20)


# ----------------------------------------------------------------------------
# 4) 月面居住舱 HABITAT MODULE
# ----------------------------------------------------------------------------
def build_habitat():
    rz = (0, math.pi / 2, 0)  # 圆柱轴 Z → X
    add_cyl("HabCyl", 0.52, 1.7, (0, 0, 1.0), rot=rz, verts=56)
    cl = add_sphere("HabCapL", 0.52, (-0.85, 0, 1.0), scale=(0.78, 1, 1))
    cr = add_sphere("HabCapR", 0.52, (0.85, 0, 1.0), scale=(0.78, 1, 1))
    shade_smooth(cl)
    shade_smooth(cr)
    for i, x in enumerate((-0.62, -0.2, 0.2, 0.62)):
        add_cyl(f"HabRib_{i}", 0.545, 0.08, (x, 0, 1.0), rot=rz, verts=56)
    # 顶部舱门
    add_cyl("HabHatch", 0.24, 0.16, (0.15, 0, 1.54), verts=36)
    add_torus("HabHatchRing", 0.25, 0.03, (0.15, 0, 1.62), maj_seg=40, min_seg=10)
    add_torus("HabHatchWheel", 0.11, 0.022, (0.15, 0, 1.64), maj_seg=28, min_seg=8)
    # 舷窗（朝向 Blender -Y → glTF +Z 正面）
    for i, x in enumerate((-0.45, 0.0, 0.45)):
        add_cyl(f"HabPane_{i}", 0.095, 0.08, (x, -0.50, 1.05), rot=(math.pi / 2, 0, 0), verts=24)
        add_torus(f"HabPaneRing_{i}", 0.11, 0.026, (x, -0.505, 1.05), rot=(math.pi / 2, 0, 0), maj_seg=28, min_seg=8)
    # 滑橇 + 支柱
    for i, sy in enumerate((-1, 1)):
        add_box(f"HabSkid_{i}", (1.85, 0.16, 0.12), (0, sy * 0.34, 0.06))
        for j, x in enumerate((-0.62, 0.62)):
            add_box(f"HabStrut_{i}{j}", (0.12, 0.12, 0.42), (x, sy * 0.33, 0.32))
    # 天线
    add_cyl("HabMast", 0.022, 0.52, (-0.35, 0, 1.78), verts=12)
    add_torus("HabMastTop", 0.07, 0.018, (-0.35, 0, 2.04), maj_seg=20, min_seg=8)


# ----------------------------------------------------------------------------
# 5) 导航信标塔 NAVIGATION BEACON
# ----------------------------------------------------------------------------
def build_nav_beacon():
    add_cyl("BeaconBase", 0.44, 0.12, (0, 0, 0.06), verts=8)
    for i in range(3):
        a = math.radians(90 + 120 * i)
        add_box(f"BeaconLeg_{i}", (0.07, 0.07, 0.58), (math.cos(a) * 0.29, math.sin(a) * 0.29, 0.37), (0, 0, a))
    add_cyl("BeaconDeck", 0.30, 0.05, (0, 0, 0.665), verts=32)
    add_cyl("BeaconMast", 0.06, 1.5, (0, 0, 1.42), verts=24)
    for i, (r, z) in enumerate([(0.19, 0.95), (0.15, 1.35), (0.11, 1.75)]):
        add_torus(f"BeaconRing_{i}", r, 0.022, (0, 0, z), maj_seg=32, min_seg=8)
    for i in range(3):
        a = math.radians(90 + 120 * i)
        add_box(f"BeaconStrut_{i}", (0.36, 0.028, 0.028), (math.cos(a) * 0.18, math.sin(a) * 0.18, 1.35), (0, 0, a))
    add_cyl("BeaconCageLow", 0.19, 0.05, (0, 0, 2.14), verts=28)
    add_cyl("BeaconCageHigh", 0.19, 0.05, (0, 0, 2.42), verts=28)
    lamp = add_cyl("BeaconLamp", 0.125, 0.22, (0, 0, 2.28), verts=24)
    add_emissive("G_BeaconLamp", lamp, (1.0, 0.42, 0.12), 7.0)
    for i in range(4):
        a = math.radians(45 + 90 * i)
        add_cyl(f"BeaconFinial_{i}", 0.018, 0.34, (math.cos(a) * 0.15, math.sin(a) * 0.15, 2.58), verts=10)
    add_sphere("BeaconCap", 0.07, (0, 0, 2.50), seg=20, rings=10)
    shade_smooth(bpy.data.objects["BeaconCap"])


BUILDERS = {
    "docking-collar": build_docking_collar,
    "engine-nozzle": build_engine_nozzle,
    "he3-cryo-tank": build_cryo_tank,
    "habitat-module": build_habitat,
    "nav-beacon": build_nav_beacon,
}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(argv) < 2:
        raise SystemExit("usage: -- <assetId> <out.blend>")
    asset_id, out_path = argv[0], argv[1]
    if asset_id not in BUILDERS:
        raise SystemExit(f"unknown asset id: {asset_id}")
    BUILDERS[asset_id]()
    # 统一平滑着色：进 apply_stack 的零件会被堆栈重新平滑 + 加权法线；
    # 不进堆栈的圆环/球冠/发光体也获得圆润法线。
    for ob in bpy.data.objects:
        if ob.type == "MESH":
            shade_smooth(ob)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = bpy.data.objects[0]
    bpy.ops.wm.save_as_mainfile(filepath=out_path)
    names = sorted(o.name for o in bpy.data.objects)
    print("@@JSON@@" + json.dumps({"ok": True, "asset": asset_id, "objects": names, "saved": out_path}, ensure_ascii=False))


main()