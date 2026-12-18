"""建模展示馆展品构建管线（host Python 驱动）

对每件展品依次调用 blender-skills 的无头工具：
  1. gallery_model.py         —— Blender 内执行原始几何体建模（bpy / bmesh）
  2. apply_stack (多组)       —— 硬表面修改器堆栈（midpoly：布尔 + 角度限制倒角 + 加权法线），--apply 落盘
                                 大件/小件分组给不同倒角宽度，圆环与球冠不进堆栈（避免小半径圆环被倒角压塌）
  3. build_pbr_material       —— 按部件分组挂 PBR 材质预设（metal/rough）
  4. qa_check                 —— 质检（三角面 / 非流形 / 退化面 / UV 等）
  5. export_asset --preset web —— 导出 GLB 到 public/models/gallery/

用法：
    python scripts/blender/build_gallery_assets.py            # 全部
    python scripts/blender/build_gallery_assets.py engine-nozzle

依赖：Blender 5.3 + blender-skills（EL4CTEO/blender-skills）的 blender-core 运行器。
运行器路径默认 ~/.claude/skills/blender-core/scripts/run_in_blender.py，
可用环境变量 BLENDER_SKILLS_RUNNER 覆盖。
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNNER = Path(
    os.environ.get(
        "BLENDER_SKILLS_RUNNER",
        str(Path.home() / ".claude" / "skills" / "blender-core" / "scripts" / "run_in_blender.py"),
    )
)
MODEL_SCRIPT = ROOT / "scripts" / "blender" / "gallery_model.py"
WORK = ROOT / ".tmp" / "blender-gallery" / "work"
OUT_DIR = ROOT / "public" / "models" / "gallery"

COLLAR_LUGS = [f"CollarLug_{i:02d}" for i in range(8)]
COLLAR_BOLTS = [f"CollarBolt_{i:02d}" for i in range(16)]
NOZZLE_BANDS = [f"NozzleBand_{i}" for i in range(3)]
NOZZLE_BOLTS = [f"NozzleBolt_{i:02d}" for i in range(12)]
TANK_BANDS = ["TankBandLow", "TankBandMid", "TankBandHigh"]
TANK_LEGS = [f"TankLeg_{i}" for i in range(3)]
TANK_PIPES = ["TankPipe_0", "TankPipe_1"]
TANK_FLANGES = ["TankFlange_0", "TankFlange_1"]
HAB_RIBS = [f"HabRib_{i}" for i in range(4)]
HAB_PANES = [f"HabPane_{i}" for i in range(3)]
HAB_PANE_RINGS = [f"HabPaneRing_{i}" for i in range(3)]
HAB_SKIDS = ["HabSkid_0", "HabSkid_1"]
HAB_STRUTS = ["HabStrut_00", "HabStrut_01", "HabStrut_10", "HabStrut_11"]
BEACON_LEGS = [f"BeaconLeg_{i}" for i in range(3)]
BEACON_RINGS = [f"BeaconRing_{i}" for i in range(3)]
BEACON_STRUTS = [f"BeaconStrut_{i}" for i in range(3)]
BEACON_FINIALS = [f"BeaconFinial_{i}" for i in range(4)]

ASSETS = {
    "docking-collar": {
        "stacks": [
            {"objects": ["CollarRing"], "cutters": ["CollarBore"], "width": 0.016, "segments": 3},
            {"objects": COLLAR_LUGS, "width": 0.008, "segments": 2},
            {"objects": COLLAR_BOLTS, "width": 0.003, "segments": 2},
        ],
        "materials": [
            {"name": "M_CollarTitanium", "preset": "titanium", "objects": ["CollarRing"] + COLLAR_BOLTS},
            {"name": "M_CollarCopper", "preset": "copper", "objects": COLLAR_LUGS},
        ],
    },
    "engine-nozzle": {
        "stacks": [
            {"objects": ["NozzleBell", "NozzleThroat"], "width": 0.010, "segments": 3},
            {"objects": NOZZLE_BOLTS + ["NozzleTrunnionL", "NozzleTrunnionR"], "width": 0.006, "segments": 2},
        ],
        "materials": [
            {"name": "M_NozzleIron", "preset": "iron", "objects": ["NozzleBell"]},
            {"name": "M_NozzleTitanium", "preset": "titanium", "objects": ["NozzleThroat"] + NOZZLE_BANDS + NOZZLE_BOLTS},
            {"name": "M_NozzleCopper", "preset": "copper", "objects": ["NozzleTrunnionL", "NozzleTrunnionR"]},
        ],
    },
    "he3-cryo-tank": {
        "stacks": [
            {
                "objects": ["TankCyl", "TankBandLow", "TankBandMid", "TankBandHigh", "TankBase", "TankNeck", "TankValve"],
                "width": 0.010,
                "segments": 3,
            },
            {"objects": TANK_LEGS + TANK_PIPES + TANK_FLANGES, "width": 0.004, "segments": 2},
        ],
        "materials": [
            {"name": "M_TankAluminum", "preset": "aluminum", "objects": ["TankCyl", "TankCapBottom", "TankCapTop"]},
            {
                "name": "M_TankTitanium",
                "preset": "titanium",
                "objects": ["TankBandLow", "TankBandHigh", *TANK_LEGS, "TankBase", "TankNeck", "TankValve", *TANK_PIPES],
            },
            {
                "name": "M_TankCopper",
                "preset": "copper",
                "objects": ["TankBandMid", "TankHandwheel", "TankWheelSpoke", *TANK_FLANGES],
            },
        ],
    },
    "habitat-module": {
        "stacks": [
            {"objects": ["HabCyl", "HabHatch", *HAB_RIBS], "width": 0.012, "segments": 3},
            {"objects": HAB_SKIDS + HAB_STRUTS + ["HabMast", *HAB_PANES], "width": 0.005, "segments": 2},
        ],
        "materials": [
            {"name": "M_HabPaint", "preset": "paint", "objects": ["HabCyl", "HabCapL", "HabCapR"]},
            {
                "name": "M_HabTitanium",
                "preset": "titanium",
                "objects": [*HAB_RIBS, "HabHatch", *HAB_SKIDS, *HAB_STRUTS, "HabMast"],
            },
            {
                "name": "M_HabCopper",
                "preset": "copper",
                "objects": ["HabHatchRing", "HabHatchWheel", *HAB_PANE_RINGS, "HabMastTop"],
            },
            {
                "name": "M_HabGlass",
                "preset": "chrome",
                "color": [0.08, 0.20, 0.32],
                "objects": HAB_PANES,
            },
        ],
    },
    "nav-beacon": {
        "stacks": [
            {
                "objects": ["BeaconBase", *BEACON_LEGS, "BeaconDeck", "BeaconMast", "BeaconCageLow", "BeaconCageHigh", *BEACON_STRUTS],
                "width": 0.008,
                "segments": 3,
            },
            {"objects": BEACON_FINIALS, "width": 0.004, "segments": 2},
        ],
        "materials": [
            {
                "name": "M_BeaconTitanium",
                "preset": "titanium",
                "objects": ["BeaconBase", *BEACON_LEGS, "BeaconDeck", "BeaconMast", *BEACON_RINGS, *BEACON_STRUTS],
            },
            {
                "name": "M_BeaconCopper",
                "preset": "copper",
                "objects": ["BeaconCageLow", "BeaconCageHigh", *BEACON_FINIALS, "BeaconCap"],
            },
        ],
        "extras": ["BeaconLamp"],
    },
}


def run(args: list[str], label: str) -> dict:
    proc = subprocess.run([sys.executable, str(RUNNER), *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    last = ""
    for line in reversed(proc.stdout.strip().splitlines()):
        if line.strip().startswith("{"):
            last = line.strip()
            break
    try:
        data = json.loads(last) if last else {"ok": False, "raw": proc.stdout[-800:], "stderr": proc.stderr[-800:]}
    except json.JSONDecodeError:
        data = {"ok": False, "raw": last[:800], "stderr": proc.stderr[-800:]}
    if proc.returncode != 0 and data.get("ok") is not False:
        data["ok"] = False
        data["exit"] = proc.returncode
    if not data.get("ok", False):
        print(f"  [{label}] FAILED: {json.dumps(data, ensure_ascii=False)[:600]}")
    return data


def build(asset_id: str) -> dict:
    spec = ASSETS[asset_id]
    WORK.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    raw = WORK / f"{asset_id}_raw.blend"
    detail = WORK / f"{asset_id}_detail.blend"
    mat = WORK / f"{asset_id}_mat.blend"
    out = OUT_DIR / f"{asset_id}.glb"
    report: dict = {"asset": asset_id}

    print(f"[1/5] {asset_id}: raw geometry")
    r = run(["--empty", str(MODEL_SCRIPT), "--", asset_id, str(raw)], "model")
    report["model"] = r.get("ok", False)
    if not report["model"]:
        return report

    cur = raw
    stack_ok = True
    stack_tris: dict = {}
    for gi, g in enumerate(spec["stacks"]):
        nxt = detail if gi == len(spec["stacks"]) - 1 else WORK / f"{asset_id}_stack{gi}.blend"
        print(f"[2/5] {asset_id}: apply_stack #{gi + 1} midpoly (bevel {g['width']}, {len(g['objects'])} objs)")
        args = [
            "--blend", str(cur), "--tool", "apply_stack", "--",
            "--objects", *g["objects"], "--preset", "midpoly",
            "--width", str(g["width"]), "--segments", str(g["segments"]), "--apply", "--save", str(nxt),
        ]
        if g.get("cutters"):
            args += ["--cutters", *g["cutters"]]
        r = run(args, f"apply_stack#{gi + 1}")
        if not r.get("ok", False):
            stack_ok = False
            break
        for k, v in (r.get("objects") or {}).items():
            stack_tris[k] = v.get("tris_final")
        cur = nxt
    report["stack"] = {"ok": stack_ok, "tris": stack_tris}
    if not stack_ok:
        return report

    print(f"[3/5] {asset_id}: PBR materials x{len(spec['materials'])}")
    mats = []
    for i, m in enumerate(spec["materials"]):
        nxt = mat if i == len(spec["materials"]) - 1 else WORK / f"{asset_id}_mat{i}.blend"
        args = ["--blend", str(cur), "--tool", "build_pbr_material", "--", "--objects", *m["objects"], "--preset", m["preset"], "--name", m["name"], "--save", str(nxt)]
        if m.get("color"):
            args += ["--color", *[str(c) for c in m["color"]]]
        r = run(args, f"material:{m['name']}")
        mats.append({"name": m["name"], "preset": m["preset"], "ok": r.get("ok", False), "assigned": len(r.get("assigned") or [])})
        if not r.get("ok", False):
            report["materials"] = mats
            return report
        cur = nxt
    report["materials"] = mats

    all_objects = [o for g in spec["stacks"] for o in g["objects"]]
    # 未进堆栈的展品零件（圆环/球冠/发光体等）也要在导出和质检清单里
    for m in spec["materials"]:
        for o in m["objects"]:
            if o not in all_objects:
                all_objects.append(o)
    # 自带材质、不走 PBR 预设的零件（如发光灯芯）也要进质检与导出清单
    for o in spec.get("extras", []):
        if o not in all_objects:
            all_objects.append(o)

    print(f"[4/5] {asset_id}: qa_check game profile")
    r = run(["--blend", str(cur), "--tool", "qa_check", "--", "--objects", *all_objects, "--profile", "game"], "qa_check")
    objs = r.get("objects") or {}
    report["qa"] = {
        "ok": r.get("ok", False),
        "pass": r.get("pass"),
        "errors": r.get("errors") or [],
        "warnings": (r.get("warnings") or [])[:12],
        "tris": sum((v.get("tris") or 0) for v in objs.values()),
        "verts": sum((v.get("verts") or 0) for v in objs.values()),
        "nonmanifold": sum((v.get("nonmanifold_edges") or 0) for v in objs.values()),
        "boundary": sum((v.get("boundary_edges") or 0) for v in objs.values()),
    }

    print(f"[5/5] {asset_id}: export_asset web -> {out.relative_to(ROOT)}")
    r = run(["--blend", str(cur), "--tool", "export_asset", "--", "--objects", *all_objects, "--preset", "web", "--out", str(out)], "export")
    files = r.get("files") or []
    report["export"] = {
        "ok": bool(files and files[0].get("ok")),
        "kb": files[0].get("kb") if files else None,
        "summary": files[0].get("summary") if files else None,
        "warnings": r.get("warnings") or [],
    }
    return report


def main():
    if not RUNNER.exists():
        raise SystemExit(f"blender-skills runner not found: {RUNNER}")
    ids = sys.argv[1:] or list(ASSETS.keys())
    reports = {}
    for asset_id in ids:
        reports[asset_id] = build(asset_id)
    report_path = WORK / "gallery-assets-report.json"
    report_path.write_text(json.dumps(reports, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n===== SUMMARY =====")
    for aid, rep in reports.items():
        ex = rep.get("export") or {}
        sm = ex.get("summary") or {}
        qa = rep.get("qa") or {}
        print(
            f"{aid:16s} model={rep.get('model')} stack={(rep.get('stack') or {}).get('ok')} "
            f"qa_pass={qa.get('pass')} qa_err={len(qa.get('errors') or [])} export={ex.get('ok')} "
            f"kb={ex.get('kb')} tris={sm.get('tris')} materials={sm.get('materials')} verts={qa.get('verts')}"
        )
    print(f"report -> {report_path}")


if __name__ == "__main__":
    main()