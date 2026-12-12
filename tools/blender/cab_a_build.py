"""Cabinet A, Claude production pass (mechanism checkpoint).

Blender axes: X right, Y toward the screen (rear +), Z up. Units are the CG units of the reference
proxy (400 px per unit on the display plane in the 1920x1080 game frame).

The upper display fascia, reader, DRAW module and wraparound wings are taken from Codex's proxy
(`cabinet_a_build.py`, used read-only as a library) for this checkpoint; the lower deck, its pose,
the display's lower housing and the three underside mechanisms are new here.

Key decisions (see tools/blender/cab_a_fit_view.py):
- The game camera is a perspective camera 9 units from the display, with the display plane parallel
  to the sensor, so the battle aperture lands on (330,88) 1250x618 exactly.
- The card table rests at 13 deg toward the player (rear raised) about a front cross shaft. This is
  the pose that reproduces v11's socket proportions; the tilt range is rest -10..+10 deg.
- The table's rear lip parks in a dark pocket under the display ("garage"), so the raised table never
  meets the display housing.
"""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import cabinet_a_build as px  # noqa: E402  (Codex proxy, read-only: helpers and the socket core)
import cab_a_shell as shell  # noqa: E402

ROOT = HERE.parents[1]
TEX_DIR = ROOT / "outputs/cabinet-upgrade/a-v1"          # proxy textures (wing art, battle still)

REST_INCLINE = math.radians(28.0)      # owner 2026-11-28 test play: +15 deg, the table lay too flat to read
TILT_RANGE = math.radians(10.0)
CAM_DIST = 9.0
# Pass 5 (owner 2026-11-27): the table sits IN FRONT of the screen and sticks out toward the player, the
# cards are portrait 2:3 like the game's cards. The table hinges at its REAR (just in front of the screen's
# bottom edge), so tilting moves the front edge and nothing ever rises over the battle screen. The rear top
# edge was solved on the game camera: row 745 px, 0.06 in front of the screen plane (tools: see report).
TABLE_FRONT, TABLE_REAR, TABLE_HALF = -1.00, 0.0, 1.20
REAR_TOP_WORLD = Vector((0.0, -0.257, 0.035))            # glass top surface at the rear edge, rest pose
HINGE_IN_TABLE = Vector((0.0, -0.07, -0.17))            # rear hinge axis in table coordinates
BEZEL_BOTTOM = -0.452                                    # fascia-local y of the thick bezel's bottom edge
WELL_BOTTOM = -0.40                                      # wells: carriers dip FLIP_DIP before flipping
FLIP_DIP = 0.18
# portrait sockets (card face 0.396 x 0.596 = 2:3, the game's card ratio)
BAY_X, BAY_Y = (-0.80, 0.0, 0.80), -0.491
OPEN_X, OPEN_Y = 0.216, 0.316
PLATE_X, PLATE_Y, PLATE_T = 0.208, 0.308, 0.014
CARD_W, CARD_H = 0.396, 0.596
FRAME_X, FRAME_Y = 0.286, 0.391
# owner 2026-11-29: the screwed chrome frame round each socket is gone (glass instead); owner 2026-11-30: the
# socket is glass too; third look: a 1 mm dark line and a thin silver frame round it, out to here
RIM_X, RIM_Y = OPEN_X + .0045, OPEN_Y + .0045
# the table's glass, dark green (owner 2026-11-30: a table, not grey), and what lies under it
# (second look: much greyer and darker, a grey-green)
TABLE_GLASS_RGB = (.075, .095, .083)
TABLE_UNDER_RGB = (.012, .016, .014)
# the wells sit wider than the opening, so the near-seamless socket can still turn inside them
WELL_SPREAD = .008
# the socket's glass slab: half its thickness, so its metal core sits as deep under the surface as the table's
# carrier does under the table glass (about 4 cm), and its top flush with the table glass top (.029)
SOCKET_HALF = .035
SOCKET_Z = .029 - SOCKET_HALF
BASE_TOP = -1.160                                        # top of the fixed floor plate (2026-11-28: was -0.80; the 28 deg table sweeps to -0.83)
WING_ART = {s: ROOT / ("outputs/cabinet-a-claude/codex-review-1/wing-%s-v11-print-4096.png" % s) for s in "LR"}
VARIANTS = {
    "A": "Twin front actuators (visible)",
    "B": "Rear screw-jack spine",
    "C": "Side sector-gear cradle",
}


def fascia_frame():
    """Origin and axes of the proxy's display fascia (local x, y=up the screen, z=toward viewer)."""
    origin = px.CAMERA_TARGET + px.CAMERA_OUT * -.040
    return origin, Vector((1, 0, 0)), px.CAMERA_UP.copy(), px.CAMERA_OUT.copy()


def aperture_centre():
    o, ax, up, out = fascia_frame()
    x, y = px.screen_xy(330 + 625, 88 + 309)
    return o + ax * x + up * y


def hinge_world():
    rot = Matrix.Rotation(REST_INCLINE, 3, "X")
    return REAR_TOP_WORLD + rot @ (HINGE_IN_TABLE - Vector((0, TABLE_REAR, .029)))


def extra_materials(mat):
    m = px.material
    mat["graphite"] = m("Graphite anodised frame", "1b2028", .55, .36)
    mat["rubber"] = m("Black rubber / brush seal", "050608", 0, .78)
    mat["garage"] = m("Garage pocket | matte black flock", "030405", 0, .92)
    mat["motor"] = m("Motor can | dark grey", "2a2f36", .7, .42)
    mat["gear"] = m("Sector gear | machined steel", "9aa3ad", .9, .26)
    mat["bellows"] = m("Bellows boot | black rubber", "0b0c0e", 0, .6)
    mat["cable"] = m("Flat flex cable | amber polyimide", "b07a28", 0, .45)
    return mat


def rename(obj, name):
    obj.name = name
    return obj


def segment(build, name, a, b, radius, material, parent):
    """Cylinder from world a to world b, parented without moving (static parts)."""
    a, b = Vector(a), Vector(b)
    d = b - a
    cyl = build.cylinder(name, (a + b) / 2, radius, d.length, material, parent, radius * .2)
    cyl.rotation_mode = "QUATERNION"
    cyl.rotation_quaternion = d.to_track_quat("Z", "Y")
    return cyl


# ---------------------------------------------------------------- display lower housing / garage
def build_garage(build, fascia, mat):
    """Matte pocket behind the lower bezel where the table's rear parks (fascia-local coords)."""
    g = build.empty("Display_Garage", fascia)
    depth = -GARAGE_BACK - .10
    build.box("Garage ceiling", (0, -.215, -.10 - depth / 2), (2.62, .03, depth), mat["garage"], g, .006)
    build.box("Garage back wall", (0, -.42, GARAGE_BACK - .015), (2.62, .44, .03), mat["garage"], g, .006)
    for s in (-1, 1):
        build.box("Garage side wall", (s * 1.30, -.42, -.10 - depth / 2), (.03, .44, depth), mat["garage"], g, .006)
    build.box("Brush seal | lower bezel", (0, BEZEL_BOTTOM + .012, -.105), (2.56, .024, .014), mat["rubber"], g, .003)
    return g


# ---------------------------------------------------------------- fixed lower chassis
CHANNEL_X = 1.235        # pass 3: inner face of the white wing blocks; the table runs in the channel between
DRUM_R, DRUM_LEN = .200, .160


def lathe(build, name, profile, material, parent, loc=(0, 0, 0), axis="X", seg=96, smooth=True):
    """Revolve (r, a) profile points about the local axis (a measured along it)."""
    verts, faces = [], []
    n = len(profile)
    for k in range(seg):
        t = k * math.tau / seg
        c, s_ = math.cos(t), math.sin(t)
        for r, a in profile:
            if axis == "X":
                verts.append((a, r * c, r * s_))
            else:
                verts.append((r * c, r * s_, a))
    for k in range(seg):
        k2 = (k + 1) % seg
        for i in range(n - 1):
            faces.append((k * n + i, k * n + i + 1, k2 * n + i + 1, k2 * n + i))
    ob = build.mesh(name, verts, faces, material, parent)
    ob.location = loc
    if smooth:
        for f in ob.data.polygons:
            f.use_smooth = True
    return ob


def build_drum(build, parent, mat, x, s, hinge):
    """v11: a big turned drum at each end of the cross bar, half sunk in the channel wall. It houses the
    tilt hub motor that turns the bar (the bar is keyed to the table trunnions)."""
    R, Lh = DRUM_R, DRUM_LEN / 2
    g = build.empty("Drum bearing %s" % ("L" if s < 0 else "R"), parent, (x, hinge.y, hinge.z))
    g["purpose"] = "tilt hub motor + bearing for the cross bar"
    # outer can: rounded rims and a groove; profile from the wall side (+s) to the channel side (-s)
    prof = [(0, s * Lh), (R - .02, s * Lh), (R - .004, s * (Lh - .006)), (R, s * (Lh - .022)), (R, s * .012),
            (R - .008, s * .004), (R - .008, -s * .004), (R, -s * .012), (R, -s * (Lh - .022)),
            (R - .004, -s * (Lh - .006)), (R - .02, -s * Lh), (R * .86, -s * Lh)]
    lathe(build, "Drum bearing can | turned steel", prof, mat["chrome"], g)
    # recessed flange face on the channel side with a bolt circle and a hub around the bar
    lathe(build, "Drum bearing flange | satin steel", [(R * .86, -s * Lh), (R * .84, -s * (Lh - .014)), (R * .30, -s * (Lh - .014)),
                                                       (R * .28, -s * (Lh + .004)), (.055, -s * (Lh + .004))], mat["steel"], g)
    lathe(build, "Drum bearing hub | chrome", [(.056, -s * (Lh + .002)), (.06, -s * (Lh + .006)), (.05, -s * (Lh + .010)),
                                                (.04, -s * (Lh + .010))], mat["chrome"], g)
    for k in range(8):
        a = k * math.tau / 8 + math.pi / 8
        build.cylinder("Drum bearing bolt", (-s * (Lh - .010), R * .57 * math.cos(a), R * .57 * math.sin(a)), .013, .012,
                       mat["screw"], g, .003, "X")
        build.cylinder("Drum bearing bolt socket", (-s * (Lh - .003), R * .57 * math.cos(a), R * .57 * math.sin(a)), .006, .006,
                       mat["black"], g, .001, "X")
    return g


def build_chassis(build, static, mat, hinge):
    ch = build.empty("Lower_Chassis", static)
    floor_y0, floor_y1 = -1.50, .97
    cy = (floor_y0 + floor_y1) / 2
    build.box("Floor plate | white", (0, cy, BASE_TOP - .04), (4.84, floor_y1 - floor_y0, .08), mat["white"], ch, .035)
    build.box("Floor liner | graphite", (0, cy + .05, BASE_TOP + .004), (2.40, floor_y1 - floor_y0 - .25, .008),
              mat["graphite"], ch, .003)
    # pass 3 (v11): the lower frame is two white blocks under the wings. Their inner faces are the walls of the
    # channel the table sits in; the channel runs from under the screen to the cabinet front.
    y0, y1, top = WING_FRONT + .013, .42, -.245
    for s in (-1, 1):
        xo = 2.40
        build.box("Wing block | porcelain", (s * (CHANNEL_X + xo) / 2, (y0 + y1) / 2, (top + BASE_TOP) / 2),
                  (xo - CHANNEL_X, y1 - y0, top - BASE_TOP), mat["white"], ch, .03)
        # chrome edge down the front corner of the channel wall
        build.box("Channel wall edge | chrome", (s * (CHANNEL_X + .006), y0 - .004, (top + BASE_TOP) / 2 - .02),
                  (.022, .02, top - BASE_TOP - .06), mat["chrome"], ch, .009)
        # shadow seam a little inside the wall (v11 shows a dark vertical line on each wall)
        build.box("Channel wall seam", (s * (CHANNEL_X - .001), hinge.y + .30, (top + BASE_TOP) / 2),
                  (.004, .012, top - BASE_TOP - .08), mat["seam"], ch, .001)
    # channel back wall: white, behind the hanging wells
    build.box("Channel back wall | porcelain", (0, .50, (-.30 + BASE_TOP) / 2), (2 * CHANNEL_X + .02, .06, -.30 - BASE_TOP),
              mat["white"], ch, .02)
    build.box("Rear spine wall", (0, floor_y1 - .12, -.18), (4.40, .10, .92), mat["white"], ch, .03)
    # pass 5: white plinths carry the front cross bar and its drums, in front of the wing feet
    for s in (-1, 1):
        build.box("Front plinth | porcelain", (s * (CHANNEL_X + 2.40) / 2, (FRONT_BAR[0] - .25 + WING_FRONT) / 2, (FRONT_BAR[1] - .06 + BASE_TOP) / 2),
                  (2.40 - CHANNEL_X, WING_FRONT - FRONT_BAR[0] + .25, FRONT_BAR[1] - .06 - BASE_TOP), mat["white"], ch, .05)
    build_side_towers(build, ch, mat)
    return ch


# Codex review 3 (P14, order 1): the display needs a visible load path to the floor. Two white side towers,
# outside the garage and the channel, run from the floor up into the display's rear housing. Their front is a
# rounded face that carries the white of the upper face down onto the wing deck (v8 / v11), the back slopes
# along the housing. Profile in (world y, world z); points inside the housing are hidden by it.
TOWER_X = (1.32, 2.42)
TOWER_PROFILE = ([(0.03, BASE_TOP), (0.03, -.16)] +
                 [(0.03 - .10 * math.sin(a), -.16 + .13 * (1 - math.cos(a))) for a in
                  (math.pi / 2 * k / 10 for k in range(1, 11))] +
                 [(-.095, .02), (.10, .22), (.30, .40), (.44, .38), (.61, .28), (.61, BASE_TOP)])


def prism_x(build, name, profile, x0, x1, material, parent, bevel=.03):
    """Extrude a (y, z) outline along X between x0 and x1 (closed, normals out)."""
    import bmesh
    n = len(profile)
    verts = [(x, y, z) for x in (x0, x1) for y, z in profile]
    faces = [list(range(n))[::-1], list(range(n, 2 * n))] + [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)]
    ob = build.mesh(name, verts, faces, material, parent)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    if bevel:
        mod = ob.modifiers.new("Rounded edges", "BEVEL")
        mod.width, mod.segments, mod.limit_method, mod.angle_limit = bevel, 4, "ANGLE", math.radians(30)
        mod.harden_normals = True
    for f in ob.data.polygons:
        f.use_smooth = True
    return ob


def build_side_towers(build, parent, mat):
    g = build.empty("Display_Support", parent)
    g["load_path"] = "display rear housing -> side towers -> floor plate (centre pocket and channel left open)"
    for s in (-1, 1):
        x0, x1 = sorted((s * TOWER_X[0], s * TOWER_X[1]))
        prism_x(build, "Side tower %s | porcelain" % ("L" if s < 0 else "R"), TOWER_PROFILE, x0, x1, mat["white"], g, .035)
        # a chrome trim line where the tower's rounded front meets the wing deck (v11's highlight line)
        build.box("Side tower trim | chrome", (s * (TOWER_X[0] + TOWER_X[1]) / 2, .028, -.155),
                  (TOWER_X[1] - TOWER_X[0] - .04, .012, .012), mat["chrome"], g, .005)
    return g


# ---------------------------------------------------------------- moving table
TABLE_OUTLINE = [(-TABLE_HALF + .07, TABLE_FRONT), (TABLE_HALF - .07, TABLE_FRONT), (TABLE_HALF, TABLE_FRONT + .07),
                 (TABLE_HALF, TABLE_REAR - .10), (TABLE_HALF - .10, TABLE_REAR), (-TABLE_HALF + .10, TABLE_REAR),
                 (-TABLE_HALF, TABLE_REAR - .10), (-TABLE_HALF, TABLE_FRONT + .07)]
FRONT_BAR = (-1.20, -0.955)         # world (y, z) of the fixed front cross bar (pass 5)


def table_materials(mat):
    m = px.material
    mat["deck_glass2"] = m("Table | smoked glass top", "6f7c8a", roughness=.035,
                           **{"Transmission Weight": .92, "IOR": 1.5, "Specular IOR Level": .30})
    mat["deck_metal"] = m("Table | brushed steel carrier", "56616e", .9, .30)
    mat["frame_chrome"] = m("Socket frame | chrome", "eef2f6", 1.0, .06)
    mat["deck_border"] = m("Table border | polished gunmetal", "8d97a2", 1.0, .10)
    mat["frame_dark"] = m("Socket frame | dark inner return", "11151b", .6, .3)
    mat["socket_core"] = m("Socket core | graphite", "0b1a12", .6, .4)
    mat["card_band"] = m("Card | label band", "05070a", .2, .3, **{"Coat Weight": .6})
    mat["label_ink"] = px.lit("Card | label ink", "f5fbff", 3.0)
    mat["bar_body"] = m("Target bar | dark recess", "0a0d11", .4, .35)
    for tag, tint, st in (("L", "38d6ff", 6.0), ("C", "ffae35", 10.0), ("R", "38d6ff", 6.0)):
        mat["bar_" + tag] = px.lit("Target_%s | diffuser" % tag, tint, st)
    for name, tint in (("cyan", "35d8ff"), ("violet", "b07bff"), ("amber", "ffc354"), ("green", "5fff91")):
        mat["tr_" + name] = px.lit("Trace | " + name, tint, 1.1)
        mat["tp_" + name] = px.lit("Trace pulse | " + name, tint, 9.0)
    return mat


TRACES = [  # (colour, route in table coords, node at end) - pass 5 layout around the portrait sockets
    ("cyan", [(-1.14, -.16), (-1.14, -.92), (-1.10, -.955), (-.62, -.955)], True),
    ("cyan", [(-1.15, -.975), (-.86, -.975)], True),
    ("violet", [(-.44, -.14), (-.44, -.86), (-.40, -.925), (-.12, -.925)], True),
    ("violet", [(-.36, -.30), (-.36, -.74)], True),
    ("amber", [(-.08, -.05), (.30, -.05), (.34, -.08)], False),
    ("amber", [(-.30, -.955), (.24, -.955)], True),
    ("amber", [(-.05, -.955), (-.05, -.98), (.36, -.98)], True),
    ("green", [(.40, -.20), (.40, -.87), (.45, -.925), (.96, -.925)], True),
    ("green", [(1.14, -.18), (1.14, -.90)], True),
    ("green", [(.45, -.07), (.60, -.07), (.63, -.10)], True),
]


def deck_traces(build, impact, mat):
    layer = build.empty("Table_Circuit_Light_Layer", impact)
    pulses = []
    for i, (col, route, node) in enumerate(TRACES):
        pts = [(x, y, .002) for x, y in route]
        build.tube("Trace %d %s" % (i, col), pts, .0021, mat["tr_" + col], layer)
        build.cylinder("Trace node", pts[0], .0075, .003, mat["tp_" + col], layer, .001)
        if node:
            build.cylinder("Trace node", pts[-1], .0075, .003, mat["tp_" + col], layer, .001)
        pulse = build.box("Trace pulse %d" % i, pts[0], (.006, .006, .004), mat["tp_" + col], layer, .002)
        pulses.append((pulse, [Vector(p) for p in pts]))
    return pulses


def remove_tree(obj):
    for c in list(obj.children_recursive):
        bpy.data.objects.remove(c, do_unlink=True)
    bpy.data.objects.remove(obj, do_unlink=True)


def build_socket5(build, impact, mat, index, x, label):
    """Portrait socket (pass 5; no chrome frame since 2026-11-29): dark return, deep well, end bearings on the long axis, a dip
    lift and a flip carrier with the outcome card on top and the card back below."""
    tag = "LCR"[index]
    fixed = build.empty("Socket_%s_Fixed" % tag, impact, (x, BAY_Y, 0))
    # owner 2026-11-29: no chrome frame or screws; owner 2026-11-30 (third look): round the opening a 1 mm dark
    # line and a thin silver frame, both laid on the glass
    shell.ring(build, "Socket %s fine line" % tag, shell.rrect(-OPEN_X - .001, OPEN_X + .001, -OPEN_Y - .001, OPEN_Y + .001, .004),
               shell.rrect(-OPEN_X, OPEN_X, -OPEN_Y, OPEN_Y, .003, 2), .0286, .0296, mat["frame_dark"], fixed)
    shell.ring(build, "Socket %s silver frame" % tag, shell.rrect(-RIM_X, RIM_X, -RIM_Y, RIM_Y, .006),
               shell.rrect(-OPEN_X - .001, OPEN_X + .001, -OPEN_Y - .001, OPEN_Y + .001, .004), .028, .0315,
               mat["frame_chrome"], fixed, .0008)
    # well
    floor_t = .015
    build.box("Socket %s deep floor" % tag, (0, 0, WELL_BOTTOM - floor_t / 2), (2 * OPEN_X + .03, 2 * OPEN_Y + .036, floor_t),
              mat["black"], fixed, .004)
    z_mid, depth = (WELL_BOTTOM + .025) / 2, .025 - WELL_BOTTOM
    for sgn in (-1, 1):
        build.box("Socket %s well wall X" % tag, (sgn * (OPEN_X + WELL_SPREAD + .007), 0, z_mid - .03),
                  (.014, 2 * OPEN_Y + .034 + 2 * WELL_SPREAD, depth - .06), mat["well"], fixed, .003)
        build.box("Socket %s well wall Y" % tag, (0, sgn * (OPEN_Y + WELL_SPREAD + .009), z_mid - .03),
                  (2 * OPEN_X + .002 + 2 * WELL_SPREAD, .018, depth - .06), mat["well"], fixed, .003)
    # target lamp on the frame's rear rim
    bar = build.empty("Target_%s" % tag, fixed, (0, FRAME_Y - .016, .022))
    bar["runtime_input"] = "existing target slot (zero-based)"
    shell.ring(build, "Target %s rim | silver" % tag, shell.rrect(-.095, .095, -.016, .016, .010),
               shell.rrect(-.086, .086, -.009, .009, .007), .022, .040, mat["frame_chrome"], bar, .004)
    shell.slab(build, "Target %s recess" % tag, [shell.rrect(-.086, .086, -.009, .009, .007)], .018, .030, mat["bar_body"], bar)
    shell.slab(build, "Target %s diffuser" % tag, [shell.rrect(-.080, .080, -.0065, .0065, .0055)], .029, .036, mat["bar_" + tag], bar)
    # dip lift (yoke with the two end bearings) and the flip carrier
    lift = build.empty("Socket_%s_Lift_Z" % tag, fixed, (0, 0, SOCKET_Z))
    lift["travel"] = -FLIP_DIP
    for sgn in (-1, 1):
        build.cylinder("Socket %s yoke bearing" % tag, (0, sgn * (OPEN_Y + .030), 0), .019, .034, mat["chrome"], lift, .004, "Y")
        build.cylinder("Socket %s coaxial axle" % tag, (0, sgn * (OPEN_Y + .015), 0), .010, .022, mat["steel"], lift, .002, "Y")
        for sx in (-1, 1):
            build.box("Socket %s lift rail" % tag, (sx * .036, sgn * (OPEN_Y + .0026), px.PLATE_Z - .085),
                      (.010, .004, .19), mat["chrome"], fixed, .001)
    flip = build.empty("Socket_%s_Flip_Y" % tag, lift)
    flip["local_axis"] = "Y, front to rear (the card's long axis)"
    flip["range_degrees"] = [0, 180]
    # owner 2026-11-30: the socket is the table's own glass over a dark core (both faces), filling the opening
    # to half a millimetre, so the table reads as one seamless sheet (no navy card trays, no groove)
    gx, gy = OPEN_X - .0005, OPEN_Y - .0005
    build.box("Socket %s rigid two-face carrier" % tag, (0, 0, 0), (2 * gx, 2 * gy, 2 * SOCKET_HALF), mat["deck_glass2"], flip, .002)
    # plain graphite, not the table carrier's brushed maps: on a part this small their grain showed as fine lines
    build.box("Socket %s carrier core" % tag, (0, 0, 0), (2 * gx - .006, 2 * gy - .006, .003), mat["socket_core"], flip, .001)
    card = build.plane("Outcome %s card" % tag, (0, 0, .0105), CARD_W, CARD_H, mat["result"][index], flip)
    uv = card.data.uv_layers[0]
    u0, v0, u1, v1 = .03, .02, .97, .98            # the 600x900 art is already 2:3; trim its outer edge only
    for loop in card.data.loops:
        u, v = uv.data[loop.index].uv
        uv.data[loop.index].uv = (u0 + (u1 - u0) * round(u), v0 + (v1 - v0) * round(v))
    back = build.plane("Outcome %s reverse" % tag, (0, 0, -.0105), CARD_W - .02, CARD_H - .01, mat["card_back"], flip, True)
    back.rotation_euler[2] = math.pi
    shell.ring(build, "Outcome %s chrome edge" % tag, shell.rrect(-CARD_W / 2 - .006, CARD_W / 2 + .006, -CARD_H / 2 - .006, CARD_H / 2 + .006, .012),
               shell.rrect(-CARD_W / 2 + .002, CARD_W / 2 - .002, -CARD_H / 2 + .002, CARD_H / 2 - .002, .008), .0105, .0135,
               mat["frame_chrome"], flip, .001)
    band_h = .085
    shell.slab(build, "Outcome %s label band" % tag, [shell.rrect(-CARD_W / 2 + .002, CARD_W / 2 - .002, -CARD_H / 2 + .002,
                                                                  -CARD_H / 2 + .002 + band_h, .006)], .0107, .0118, mat["card_band"], flip)
    cu = bpy.data.curves.new("Outcome %s label" % tag, "FONT")
    cu.body = label
    cu.size = .078
    if shell.FONT_BOLD.is_file():
        cu.font = bpy.data.fonts.load(str(shell.FONT_BOLD), check_existing=True)
    cu.align_x, cu.align_y = "CENTER", "CENTER"
    cu.space_character = 1.06
    cu.materials.append(mat["label_ink"])
    t = build.place(bpy.data.objects.new("Outcome %s label" % tag, cu), flip, (0, -CARD_H / 2 + .002 + band_h / 2, .0121))
    build.convert_mesh(t)
    return flip


def build_table(build, root, mat, hinge):
    tilt = build.empty("Table_Tilt_X", root, hinge)
    tilt.rotation_euler[0] = REST_INCLINE
    tilt["local_axis"] = "X, left to right (rear hinge)"
    tilt["rest_deg"] = math.degrees(REST_INCLINE)
    tilt["range_deg"] = [-10, 10]
    build.cylinder("Rear hinge shaft | hard chrome", (0, 0, 0), .032, 2 * 1.255, mat["chrome"], tilt, .006, "X")
    impact = build.empty("Table_Impact", tilt, -HINGE_IN_TABLE)
    impact["purpose"] = "landing impulse only; keep identity at rest"
    holes = [shell.rrect(x - OPEN_X, x + OPEN_X, BAY_Y - OPEN_Y, BAY_Y + OPEN_Y, .003, 2) for x in BAY_X]
    shell.slab(build, "Table carrier | brushed graphite", [TABLE_OUTLINE] + holes, -.057, -.010, mat["deck_metal"], impact, .008)
    shell.slab(build, "Table glass | smoked, three open sockets", [TABLE_OUTLINE] + holes, .011, .029, mat["deck_glass2"], impact, .004)
    # owner 2026-11-30: at rest the table is one seamless sheet. Cut glass always shows a hairline at a cut, so the
    # stills render this uncut copy instead (and leave the sockets' glass out); the cut one stays for the wells
    # and the turning sockets (cab_a_web_still.py seamless)
    flat = shell.slab(build, "Seamless table glass", [TABLE_OUTLINE], .011, .029, mat["deck_glass2"], impact, .004)
    flat.hide_render = True
    H, F, R, d = TABLE_HALF, TABLE_FRONT, TABLE_REAR, .052
    inner = [(-H + d + .05, F + d), (H - d - .05, F + d), (H - d, F + d + .05), (H - d, R - d - .08),
             (H - d - .08, R - d), (-H + d + .08, R - d), (-H + d, R - d - .08), (-H + d, F + d + .05)]
    shell.ring(build, "Table border | polished gunmetal", TABLE_OUTLINE, inner, -.060, .040, mat["deck_border"], impact, .014)
    pulses = deck_traces(build, impact, mat)
    for x, y in ((-1.15, -.955), (1.15, -.955), (-1.15, -.05), (1.15, -.05), (-.58, -.975), (.58, -.975)):
        build.cylinder("Table perimeter screw", (x, y, .042), .016, .006, mat["screw"], impact, .002)
    # rear trunnions: table to the hinge shaft
    for x in (-1.12, 1.12):
        build.box("Trunnion | table to shaft", (x, HINGE_IN_TABLE.y - .02, (HINGE_IN_TABLE.z - .057) / 2 + .01),
                  (.07, .06, abs(HINGE_IN_TABLE.z) - .05), mat["steel"], impact, .012)
        build.cylinder("Trunnion clamp", (x, HINGE_IN_TABLE.y, HINGE_IN_TABLE.z), .05, .07, mat["steel"], impact, .01, "X")
    sockets = [build_socket5(build, impact, mat, i, x, ("ATTACK", "CHANCE", "REPLY")[i]) for i, x in enumerate(BAY_X)]
    cap = build.box("Removable center front retainer", (0, -.972, .041), (.118, .049, .026), mat["steel"], impact, .009)
    cap["effect"] = "detaches on landing; glass and axis stay"
    screw = px.fastener(build, "Center front retainer screw", (0, -.973, .061), impact, mat)
    return tilt, impact, sockets, cap, screw, pulses


def table_point(impact_local):
    """World position of a table-local point at the rest pose (before any animation)."""
    rot = Matrix.Rotation(REST_INCLINE, 4, "X")
    return Matrix.Translation(hinge_world()) @ rot @ Matrix.Translation(-HINGE_IN_TABLE) @ Vector(impact_local)


# ---------------------------------------------------------------- the three underside mechanisms
def telescopic(build, static, impact, mat, name, lower_world, upper_local, r_out, r_in, boot=False):
    """Two-piece link that always points at its other end (Damped Track) and therefore reads as a
    telescope at every tilt. lower_world is fixed; upper_local is a point on the table."""
    lo = build.empty(name + " lower pivot", static, lower_world)
    hi = build.empty(name + " upper pivot", impact, upper_local)
    build.cylinder(name + " lower clevis", (0, 0, 0), r_out + .012, .07, mat["black"], lo, .006, "X")
    build.cylinder(name + " upper clevis", (0, 0, 0), r_in + .012, .065, mat["steel"], hi, .006, "X")
    sleeve = build.empty(name + " sleeve", lo)
    rod = build.empty(name + " rod", hi)
    for e, target in ((sleeve, hi), (rod, lo)):
        c = e.constraints.new("DAMPED_TRACK")
        c.target, c.track_axis = target, "TRACK_Z"
    length = (table_point(upper_local) - Vector(lower_world)).length
    sl = .58 * length
    build.cylinder(name + " outer tube", (0, 0, sl / 2), r_out, sl, mat["steel"], sleeve, .005)
    rl = .62 * length
    build.cylinder(name + " piston", (0, 0, rl / 2), r_in, rl, mat["chrome"], rod, .004)
    if boot:
        for k in range(5):
            build.cylinder(name + " bellows ring", (0, 0, .06 + k * .045), r_out + .018, .03, mat["bellows"], sleeve, .01)
    return lo, hi


def damper(build, static, impact, mat, name, lower_world, upper_local):
    """v11 gas damper: black body hanging from the table, chrome rod down to a pivot on the bearing block.
    Both halves track the other end, so it reads as one telescoping part at every tilt."""
    lo = build.empty(name + " lower pivot", static, lower_world)
    hi = build.empty(name + " upper pivot", impact, upper_local)
    for e, r in ((lo, .026), (hi, .028)):
        build.cylinder(name + " ball clevis", (0, 0, 0), r, .05, mat["black"], e, r * .45, "X")
        build.cylinder(name + " clevis ring", (0, 0, 0), r * .72, .062, mat["chrome"], e, .004, "X")
    rod = build.empty(name + " rod", lo)
    body = build.empty(name + " body", hi)
    for e, target in ((rod, hi), (body, lo)):
        c = e.constraints.new("DAMPED_TRACK")
        c.target, c.track_axis = target, "TRACK_Z"
    length = (table_point(upper_local) - Vector(lower_world)).length
    build.cylinder(name + " chrome rod", (0, 0, .62 * length / 2), .0135, .62 * length, mat["chrome"], rod, .003)
    bl = .56 * length
    build.cylinder(name + " black body", (0, 0, bl / 2 + .02), .030, bl, mat["black"], body, .008)
    build.cylinder(name + " body collar", (0, 0, .03), .034, .03, mat["chrome"], body, .006)
    build.cylinder(name + " body gland", (0, 0, bl + .02), .033, .022, mat["steel"], body, .006)
    return lo, hi


def variant_A(build, static, impact, mat):
    """Pass 5 drive: the table hinges at its rear; two electric actuators lift and lower it from a FIXED
    front cross bar (v11's visible bar with its two big drums and white blocks). Each actuator runs from a
    white block on the bar up and back to the table underside between the wells."""
    g = build.empty("Underside_A_FrontActuators", static)
    by, bz = FRONT_BAR
    bar = build.cylinder("Front cross bar | hard chrome", (0, by, bz), .036, 2 * (CHANNEL_X - .03), mat["chrome"], g, .006, "X")
    bar["role"] = "fixed tie bar between the drums; carries the actuator blocks"
    fb = build.empty("Front_Bearings", g)
    for s in (-1, 1):
        build_drum(build, fb, mat, s * (CHANNEL_X - .03), s, Vector((0, by, bz)))
    for s, tag in ((-1, "L"), (1, "R")):
        bx = s * .40
        blk = build.empty("Pillow-block %s" % tag, g, (bx, by, bz))
        build.box("Pillow-block %s | white" % tag, (0, -.004, .012), (.15, .11, .118), mat["white"], blk, .018)
        build.cylinder("Pillow-block %s clamp | steel" % tag, (0, 0, 0), .052, .158, mat["steel"], blk, .004, "X")
        build.cylinder("Pillow-block %s pivot boss" % tag, (0, -.02, .085), .03, .06, mat["white"], blk, .01, "X")
        damper(build, g, impact, mat, "Strut_" + tag, Vector((bx, by - .02, bz + .085)), Vector((bx, -.62, -.075)))
    plate = build.empty("Pillow-block centre plate", g, (0, by - .028, bz + .090))
    plate.rotation_euler[0] = math.radians(-14)
    build.box("Pillow-block centre plate | white", (0, 0, 0), (.50, .02, .085), mat["white"], plate, .008)
    for x in (-.20, .20):
        build.cylinder("Centre plate screw", (x, -.012, 0), .016, .006, mat["screw"], plate, .002, "Y")
        build.cylinder("Centre plate screw socket", (x, -.0155, 0), .007, .002, mat["black"], plate, .001, "Y")
    # rear hinge: two white blocks with real bores for the hinge shaft, on posts from the wing blocks
    hinge = hinge_world()
    for s, tag in ((-1, "L"), (1, "R")):
        hb = build.empty("Hinge block %s" % tag, g, (s * 1.225, hinge.y, hinge.z))
        cutter = build.cylinder("Hinge block %s bore cutter" % tag, (0, 0, 0), .037, .30, None, hb, 0, "X")
        cutter.hide_render = cutter.hide_viewport = True
        cutter.display_type = "WIRE"
        body = build.box("Hinge block %s | white" % tag, (0, 0, -.01), (.09, .12, .11), mat["white"], hb, .014)
        cut = body.modifiers.new("Bore 0.037", "BOOLEAN")
        cut.operation, cut.object, cut.solver = "DIFFERENCE", cutter, "EXACT"
        post_h = hinge.z - .065 - (-.245)
        build.box("Hinge post | white", (0, 0, -.065 - post_h / 2), (.07, .10, post_h), mat["white"], hb, .01)
    return g


def variant_B(build, static, impact, mat):
    """One central screw-jack spine behind the wells, with a motor/gearbox on the floor."""
    g = build.empty("Underside_B_ScrewJack", static)
    up = Vector((0, -.25, -.06))
    pu = table_point(up)
    lo_w = Vector((0, pu.y + .05, BASE_TOP + .16))
    build.box("Gearbox | right-angle worm", lo_w - Vector((0, 0, .10)), (.26, .22, .16), mat["motor"], g, .02)
    build.cylinder("Drive motor can", lo_w + Vector((.26, 0, -.10)), .075, .28, mat["motor"], g, .01, "X")
    build.cylinder("Motor end bell", lo_w + Vector((.42, 0, -.10)), .068, .04, mat["graphite"], g, .008, "X")
    telescopic(build, g, impact, mat, "Spine", lo_w, up, .045, .022, boot=True)
    # anti-rack guide links at the sides of the spine (keep the table square under one actuator)
    for s in (-1, 1):
        upl = Vector((s * .36, -.40, -.06))
        lw = Vector((s * .36, table_point(upl).y - .30, BASE_TOP + .05))
        telescopic(build, g, impact, mat, "Guide_%s" % ("L" if s < 0 else "R"), lw, upl, .016, .010)
    return g


def variant_C(build, static, impact, mat):
    """Side sector gears centred on the front shaft, driven by pinions on a lower cross shaft."""
    g = build.empty("Underside_C_SectorCradle", static)
    R = .46                                  # pitch radius of the sector about the hinge
    R0 = .14                                 # inner radius: the sector clears the shaft and bearings
    a0, a1 = math.radians(-27), math.radians(1)      # arc span, table-local angle from +Y about X
    hz = HINGE_IN_TABLE
    pinion_r = .07
    # the pinion sits level behind the hinge (world 0 deg): table-local -13 deg at rest, -23..-3 over the tilt
    rest_a = -REST_INCLINE
    for s, tag in ((-1, "L"), (1, "R")):
        x = s * 1.12
        # sector plate (on the table), a pie slice in the YZ plane, outline as a prism
        pts = [(hz.y + R0 * math.cos(a0 + (a1 - a0) * k / 8), hz.z + R0 * math.sin(a0 + (a1 - a0) * k / 8)) for k in range(9)]
        arc_o = [(hz.y + R * math.cos(a0 + (a1 - a0) * k / 24), hz.z + R * math.sin(a0 + (a1 - a0) * k / 24)) for k in range(25)]
        outline = arc_o + pts[::-1]
        verts = [(x - .0125, y, z) for y, z in outline] + [(x + .0125, y, z) for y, z in outline]
        n = len(outline)
        faces = [list(range(n))[::-1], list(range(n, 2 * n))]
        faces += [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)]
        plate = build.mesh("Sector_%s plate" % tag, verts, faces, mat["gear"], impact)
        build.bevel(plate, .004)
        # lightening holes as dark discs (read only)
        for t in (.3, .6):
            a = a0 + (a1 - a0) * t
            build.cylinder("Sector lightening hole", (x + s * .013, hz.y + .33 * math.cos(a), hz.z + .33 * math.sin(a)),
                           .045, .004, mat["garage"], impact, .002, "X")
        # teeth along the arc
        for k in range(40):
            a = a0 + (a1 - a0) * (k + .5) / 40
            tooth = build.box("Sector tooth", (x, hz.y + (R + .012) * math.cos(a), hz.z + (R + .012) * math.sin(a)),
                              (.025, .018, .026), mat["gear"], impact, .002)
            tooth.rotation_euler[0] = a + math.pi / 2
        # fixed pinion on the base: world position of the rest-pose arc point, pushed out by the radii
        pw = table_point(Vector((x, hz.y + (R + .012 + pinion_r) * math.cos(rest_a), hz.z + (R + .012 + pinion_r) * math.sin(rest_a))))
        p = build.empty("Pinion_%s" % tag, g, pw)
        p["drives"] = "Table_Tilt_X (ratio %.3f)" % ((R + .012) / pinion_r)
        build.cylinder("Pinion body", (0, 0, 0), pinion_r, .03, mat["gear"], p, .004, "X")
        for k in range(14):
            a = k * math.tau / 14
            t = build.box("Pinion tooth", (0, (pinion_r + .01) * math.cos(a), (pinion_r + .01) * math.sin(a)),
                          (.03, .016, .022), mat["gear"], p, .002)
            t.rotation_euler[0] = a + math.pi / 2
        # pedestal for the pinion shaft
        h = pw.z - BASE_TOP
        build.box("Pinion pedestal", (x + s * .06, pw.y, BASE_TOP + h / 2), (.05, .12, h), mat["white"], g, .015)
        build.cylinder("Pinion bearing", (x + s * .06, pw.y, pw.z), .04, .06, mat["steel"], g, .006, "X")
        # one gearmotor per side, outboard and coaxial with its pinion: no cross shaft, so the wells
        # can drop straight through the middle. The two servos are synchronised electronically.
        build.cylinder("Cradle gearmotor %s" % tag, (x + s * .17, pw.y, pw.z), .058, .15, mat["motor"], g, .01, "X")
        build.cylinder("Gearmotor end bell %s" % tag, (x + s * .255, pw.y, pw.z), .05, .03, mat["graphite"], g, .006, "X")
        build.box("Gearmotor saddle %s" % tag, (x + s * .17, pw.y, (pw.z - .058 + BASE_TOP) / 2),
                  (.12, .10, pw.z - .058 - BASE_TOP), mat["white"], g, .012)
    return g


def wing_art_material(side):
    mat = px.material("Wing %s | v11 print + backlight" % side, "ffffff", roughness=.45)
    tree = mat.node_tree
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(WING_ART[side]), check_existing=True)
    tex.extension = "EXTEND"
    b = tree.nodes["Principled BSDF"]
    # printed film over a dark diffuser: unlit it is a dim print, lit it glows (independent per side)
    dim = tree.nodes.new("ShaderNodeMix")
    dim.data_type = "RGBA"
    dim.blend_type = "MULTIPLY"
    dim.inputs["Factor"].default_value = 1.0
    dim.inputs[7].default_value = (.20, .20, .22, 1)
    tree.links.new(tex.outputs["Color"], dim.inputs[6])
    tree.links.new(dim.outputs[2], b.inputs["Base Color"])
    tree.links.new(tex.outputs["Color"], b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = 1.4
    mat["independent_light"] = side
    return mat


def wing_uv(profile):
    """Codex's print layout (image V from the top): bleed 0-6%, top 6-63%, rounded nose 63-76%,
    front face 76-94%, bleed beyond. Each part is spread by its own arc length."""
    seg = [0.0]
    for a, b in zip(profile, profile[1:]):
        seg.append(seg[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    top_end, arc_end, n = 4, 28, len(profile) - 1

    def part(i, i0, i1, v0, v1):
        t = (seg[i] - seg[i0]) / max(seg[i1] - seg[i0], 1e-9)
        return v0 + (v1 - v0) * t
    out = []
    for i in range(len(profile)):
        if i <= top_end:
            V = part(i, 0, top_end, .06, .63)
        elif i <= arc_end:
            V = part(i, top_end, arc_end, .63, .76)
        else:
            V = part(i, arc_end, n, .76, .94)
        out.append(1 - V)                       # Blender UV is bottom-origin
    return out


# pass 2: light-box fitted to the v11 outline in the game camera (tools/blender/cab_a_fit_wing.py, rms 5.7 px)
WING_OUT, WING_IN = 2.235, 1.270          # |x| of the outer and inner sides
WING_TOP, WING_FRONT, WING_FOOT, WING_NOSE_R = -.097, -.793, -.475, .12


def wing_profile2():
    """Same structure as the proxy profile (rear lip, top, quarter-round nose, front face, foot taper),
    so wing_uv's art split still applies; dimensions from the v11 fit."""
    zt, ye, R = WING_TOP, WING_FRONT, WING_NOSE_R
    zs = zt - .035                                   # the top falls slightly toward the player
    prof = [(.014, zt + .001, 0, 1, .046), (-.008, zt, 0, 1, .018), (-.049, zt - .002, -.04, 1, 0),
            (ye + R + .10, zs + .006, -.04, 1, 0), (ye + R, zs, 0, 1, 0)]
    for i in range(1, 25):
        a = math.pi / 2 * i / 24
        prof.append((ye + R - R * math.sin(a), zs - R * (1 - math.cos(a)), -math.sin(a), math.cos(a), 0))
    prof.extend(((ye, WING_FOOT + .037, -1, 0, 0), (ye, WING_FOOT + .013, -1, 0, .022), (ye, WING_FOOT, -1, 0, .052)))
    return prof


def build_wing(build, static, mat, smat, side):
    sign = -1 if side == "L" else 1
    center = sign * (WING_OUT + WING_IN) / 2
    half = (WING_OUT - WING_IN) / 2
    dw = .589 - half                                 # layer widths below were written for half-width .589
    profile = wing_profile2()
    wing = build.empty("Wing_" + side, static)
    wing["independent_light"] = "Wing %s | v11 print + backlight" % side
    art = wing_art_material(side)
    vs = wing_uv(profile)
    for name, width, offset, thickness, m in (
        ("Wing shell | porcelain", .589, -.034, .13, mat["white"]),
        ("Wing light seal | graphite", .563, -.023, .036, mat["seam"]),
        ("Wing rim | polished silver", .556, -.013, .012, smat["silver"]),
        ("Wing artwork", .531, -.009, 0, art),
        ("Wing cover | clear polycarbonate", .548, .030, .006, mat["lens"]),
    ):
        points, faces, uv = px.wing_geometry(profile, center, width - dw, offset, thickness)
        if m is art:
            uv = [(.06 + .88 * u, vs[(k % (2 * len(profile))) // 2]) for k, (u, _) in enumerate(uv)]
        obj = build.mesh(name + " " + side, points, faces, m, wing, uv=uv)
        for f in obj.data.polygons:
            f.use_smooth = True
        if m is mat["lens"]:
            obj.visible_shadow = False
    p, _, _ = px.wing_geometry(profile, center, .541 - dw, .044)
    edge = p[::2] + p[1::2][::-1] + [p[0]]
    build.tube("Wing light pipe " + side, edge, .004, mat["edge_" + side], wing)
    # rounded clear edge of the cover: the thick-box highlight v11 shows, without refracting the art
    p, _, _ = px.wing_geometry(profile, center, .548 - dw, .036)
    edge = p[::2] + p[1::2][::-1] + [p[0]]
    rim = build.tube("Wing cover rounded edge " + side, edge, .018, mat["lens_edge"], wing)
    rim.visible_shadow = False
    for sx in (-1, 1):
        px.fastener(build, "Wing cover screw " + side, (center + sx * (half - .07), -.057, WING_TOP + .018), wing, mat)
    return wing


def build_cabinet(variant="A", preview=True):
    scene = bpy.context.scene
    col = bpy.data.collections.new("Cabinet A | Claude production")
    scene.collection.children.link(col)
    build = px.Builder(col)
    mat = table_materials(extra_materials(px.model_materials(TEX_DIR)))
    smat = shell.shell_materials()
    lens = mat["lens"].node_tree.nodes["Principled BSDF"]
    lens.inputs["Roughness"].default_value = .015
    lens.inputs["Coat Weight"].default_value = 0.0
    lens.inputs["Specular IOR Level"].default_value = .18
    lens.inputs["IOR"].default_value = 1.2          # thin sheet: keep the art behind it undistorted
    mat["lens_edge"] = px.material("Wing cover | rounded edge", "eaf6ff", roughness=.02,
                                   **{"Transmission Weight": 1.0, "IOR": 1.45, "Specular IOR Level": .6})
    lens.inputs["Coat Roughness"].default_value = .02
    root = build.empty("Cabinet_Root")
    root["concept"] = "Approved A v11; Claude production pass"
    root["axes"] = "Blender X right, Y toward screen, Z up"
    root["variant"] = "%s: %s" % (variant, VARIANTS[variant])
    static = build.empty("Fixed_Chassis", root)
    fascia, screen, draw = shell.build_shell(build, static, smat, BEZEL_BOTTOM, mat["screen"])
    wings = [build_wing(build, static, mat, smat, s) for s in "LR"]
    # pass 5: the table no longer parks under the display. The recess below the screen ends in a dark plate
    # just behind the table's rear edge (it reads as the gap v11 shows under the bezel).
    rp = build.box("Recess back plate | graphite", (0, (BEZEL_BOTTOM - .60) / 2, -.05), (2.40, .60 + BEZEL_BOTTOM + .0, .02),
                   mat["garage"], fascia, .004)
    hinge = hinge_world()
    build_chassis(build, static, mat, hinge)
    tilt, impact, sockets, cap, screw, pulses = build_table(build, root, mat, hinge)
    under = {"A": variant_A, "B": variant_B, "C": variant_C}[variant](build, static, impact, mat)
    build.empty("Detached_Parts", root)
    if preview:
        shell.build_preview(fascia, smat, CAM_DIST)
    for font in list(bpy.data.fonts):
        if font.users == 0 and font.filepath != "<builtin>":
            bpy.data.fonts.remove(font)
    return {"root": root, "static": static, "screen": screen, "draw": draw, "wings": wings, "tilt": tilt,
            "impact": impact, "sockets": sockets, "cap": cap, "screw": screw, "under": under,
            "materials": mat, "hinge": hinge, "variant": variant, "pulses": pulses, "fascia": fascia}
