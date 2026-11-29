# Headless runner for the lower deck prototype.
#   blender.exe -b --factory-startup --python tools/blender/lower_deck_run.py -- <steps...>
# steps: build (always first), audit, save=<.blend path>, stills=<dir>, frames-game=<dir>,
#        frames-hero=<dir>, tex=<dir with wing-left.png / wing-right.png>
import os
import sys
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
opts = dict(a.split("=", 1) if "=" in a else (a, "") for a in args)
ns = {"__name__": "lower_deck"}
for f in ("lower_deck_build.py", "lower_deck_anim.py", "lower_deck_render.py"):
    exec(compile(open(os.path.join(HERE, f), encoding="utf-8").read(), f, "exec"), ns)

tex = opts.get("tex", os.path.join(REPO, "outputs", "lower-deck-design", "blender-v1", "tex")).replace("\\", "/")
for name in [o.name for o in bpy.data.objects]:
    bpy.data.objects.remove(bpy.data.objects[name])
print("LD build:", ns["ld_build"](tex))
print("LD animate:", ns["ld_animate"]())
if "audit" in opts:
    problems = ns["ld_audit"](int(opts["audit"] or 2))
    print("LD audit problems:", len(problems))
    for p in problems[:40]:
        print("  ", p)
    bpy.context.scene.frame_set(ns["RESTORE_FRAME"] + 5)
    print("LD restore check (bad):", ns["ld_restore_check"]())
ns["ld_studio"]()
if "save" in opts:
    os.makedirs(os.path.dirname(opts["save"]), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=opts["save"])
    print("LD saved:", opts["save"])
if "stills" in opts:
    only = opts.get("only")
    print("LD stills:", len(ns["ld_render_stills"](opts["stills"], only.split(",") if only else None)))
for key in ("game", "hero"):
    if f"frames-{key}" in opts:
        ns["ld_render_frames"](opts[f"frames-{key}"], key)
        print("LD frames done:", key)
