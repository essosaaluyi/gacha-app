"""Cabinet A upper shell (Claude, exterior pass 1 after Codex review docs/cabinet-a-codex-review-1.md).

Everything here lives in the display fascia's local frame: x right, y up the screen, z toward the
viewer; 400 px per unit on the display plane, so px(x, y) of the 1920x1080 game frame maps exactly.
The live battle aperture (330,88) 1250x618 is fixed; all metal rounds OUTSIDE that rectangle.

Parts that the game draws as DOM (round state, points, counter, log text, DATA COUNTER label, AUTO
state) are NOT modelled; their plates/recesses are. Preview text for side-by-side review with v11 is
built in the separate collection "Preview_Overlay" so it can be hidden or left out of an export.
"""

import math
from pathlib import Path

import bpy
from mathutils import Vector

import cabinet_a_build as px
import cab_a_draw

FONT_BOLD = Path("C:/Windows/Fonts/segoeuib.ttf")
FONT_SEMI = Path("C:/Windows/Fonts/seguisb.ttf")
FONT_MONO = Path("C:/Windows/Fonts/consolab.ttf")
APERTURE = (330, 88, 1580, 706)
# ext6: the axis also turns toward the fixed game camera so the crown reads centred in its pocket
# (the 0.386 tall head otherwise shows ~35 px of parallax to the right at x=1740)
DRAW_YAW_DEG = -9.5
# ext7 (owner: close the gap to the reference close-up): the head reads ~8% small against the control bay
# and too upright (reference ring ellipse 0.73 tall/wide vs 0.83, more knurl below the ring). Deviates from
# Codex draw-detail-v1 (scale 1, lean 24): recorded in session-handoff for Codex.
DRAW_SCALE = 1.08
DRAW_LEAN_DEG = 30.0      # Codex review 4: 30 deg is the candidate (32 also clears)
# with the steeper lean the seat comes .025 forward (skirt cleared the pocket floor) and 12 px down
DRAW_SEAT = (1740, 398, -.095)


def P(x, y):
    """Game px -> fascia local (x, y)."""
    return ((x - 960) / px.SCALE, (540 - y) / px.SCALE)


def L(n_px):
    return n_px / px.SCALE


# ----------------------------------------------------------------------------------- materials
def shell_materials():
    m = px.material
    mats = {
        "white": m("Shell | porcelain white satin", "eef0f3", roughness=.30, **{"Coat Weight": .45, "Coat Roughness": .10}),
        "silver": m("Bezel | polished silver", "dfe4ea", 1.0, .10),
        "silver_satin": m("Bezel | satin silver side", "b3bcc6", .95, .24),
        "seam": m("Seam | shadow groove", "07090c", 0, .65),
        "gasket": m("Gasket | black rubber", "040506", 0, .55),
        "panel": m("Panel | black gloss", "07090d", .15, .20, **{"Coat Weight": .35, "Coat Roughness": .08}),
        "graphite": m("Panel | graphite", "151a21", .55, .30),
        "chrome": m("Chrome | mirror", "f4f7fa", 1.0, .04),
        "knurl": m("DRAW | knurled black", "343940", .35, .42),       # pass 5: lighter so the knurl catches light
        "plate_white": m("Plate | white enamel", "eef3f7", 0, .22, **{"Coat Weight": .5, "Coat Roughness": .08}),
        "screw": m("Fastener | bright nickel", "d4d8dd", 1.0, .18),
        "lens": px.lit("Spot | lens", "fff4dc", 2.2),
        "smoke": m("DRAW | smoked glass cap", "8e99a6", roughness=.02,
                   **{"Transmission Weight": 1.0, "IOR": 1.5, "Specular IOR Level": .5}),
        "clear": m("Reader | clear cover", "ffffff", roughness=.01,
                   **{"Transmission Weight": 1.0, "IOR": 1.2, "Specular IOR Level": .3}),
        "edge_cyan": px.lit("Reader | edge light", "35d8ff", 3.2),
        "ring_glow": px.lit("DRAW | ring light", "6fe6ff", 2.4),
        "ink_white": px.lit("Ink | white print", "f4f6f5", .35),
        "black_ink": m("Ink | black", "171d24", 0, .5),
        # pass 3: printed plates are satin (the gloss coat mirrored the studio as a diagonal split on CARD OUTLET)
        "plate_black": m("Plate | black satin", "0b0e12", .25, .42, **{"Coat Weight": .12, "Coat Roughness": .35}),
        "ink_plate": px.lit("Ink | plate print", "f2f5f7", 1.6),
        "draw_face": m("DRAW | dark glass face", "0e1b22", .5, .12, **{"Coat Weight": .9, "Coat Roughness": .03}),
        "draw_groove": m("DRAW | face groove", "56606c", .9, .25),
        "draw_legend": m("DRAW | legend white", "f1f4f7", .15, .30, **{"Emission Color": (1, 1, 1, 1), "Emission Strength": .9}),
        "pocket": m("DRAW | pocket black gloss", "05070a", .35, .12, **{"Coat Weight": .8, "Coat Roughness": .04}),
        # Codex review 3: the funnel facets read as dark polished metal (v11 shows bright folds), floor stays black
        "pocket_metal": m("DRAW | pocket dark chrome", "7a828c", .6, .34),
    }
    return mats


# ----------------------------------------------------------------------------------- geometry helpers
def rrect(x0, x1, y0, y1, r, seg=8):
    """Rounded rectangle outline (CCW) from bounds; r may be a 4-tuple (bl, br, tr, tl)."""
    rs = r if isinstance(r, (tuple, list)) else (r, r, r, r)
    pts = []
    corners = [((x0 + rs[0], y0 + rs[0]), rs[0], math.pi), ((x1 - rs[1], y0 + rs[1]), rs[1], 1.5 * math.pi),
               ((x1 - rs[2], y1 - rs[2]), rs[2], 0.0), ((x0 + rs[3], y1 - rs[3]), rs[3], .5 * math.pi)]
    for (cx, cy), rr, a0 in corners:
        if rr <= 1e-6:
            pts.append((cx, cy))
            continue
        for k in range(seg + 1):
            a = a0 + .5 * math.pi * k / seg
            pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return pts


def chamf(x0, x1, y0, y1, c):
    """Octagonal (cut-corner) outline, CCW."""
    return [(x0 + c, y0), (x1 - c, y0), (x1, y0 + c), (x1, y1 - c), (x1 - c, y1), (x0 + c, y1), (x0, y1 - c), (x0, y0 + c)]


def px_box(x, y, w, h):
    """Bounds in local units from a px centre/size."""
    cx, cy = P(x, y)
    return cx - L(w) / 2, cx + L(w) / 2, cy - L(h) / 2, cy + L(h) / 2


def grow(b, d):
    if isinstance(d, (int, float)):
        d = (d, d, d, d)          # left, right, bottom, top
    return b[0] - d[0], b[1] + d[1], b[2] - d[2], b[3] + d[3]


def slab(build, name, outlines, z0, z1, mat, parent, bevel=0.0, bres=3):
    """Extruded 2D curve: first outline is the outside, the rest are holes (even-odd fill)."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "2D"
    cu.fill_mode = "BOTH"
    cu.resolution_u = 1
    for pts in outlines:
        sp = cu.splines.new("POLY")
        sp.points.add(len(pts) - 1)
        for p, (x, y) in zip(sp.points, pts):
            p.co = (x, y, 0, 1)
        sp.use_cyclic_u = True
    t = (z1 - z0) / 2
    b = min(bevel, t * .95)
    cu.extrude = max(t - b, 1e-5)
    cu.bevel_depth = b
    cu.bevel_resolution = bres
    cu.offset = -b if b else 0          # keep the outline where it was drawn
    cu.materials.append(mat)
    ob = build.place(bpy.data.objects.new(name, cu), parent, (0, 0, (z0 + z1) / 2))
    me = build.convert_mesh(ob)
    for f in me.data.polygons:
        f.use_smooth = True
    mod = me.modifiers.new("Face-weighted normals", "WEIGHTED_NORMAL")
    mod.keep_sharp = True
    return me


def ring(build, name, outer, inner, z0, z1, mat, parent, bevel=0.0):
    if len(outer) == len(inner) == 8:
        return rim_mesh(build, name, outer, inner, z0, z1, mat, parent, bevel)
    return slab(build, name, [outer, inner], z0, z1, mat, parent, bevel)


def rim_mesh(build, name, outer, inner, z0, z1, mat, parent, bevel=0.0):
    """Pass 3: chamfered rims as an explicit band. The filled-curve version of a thin rim could leave a
    stray triangle over the hole: on CARD OUTLET it covered part of the plate and the print as a diagonal."""
    n = len(outer)
    verts = [(x, y, z) for z in (z0, z1) for pts in (outer, inner) for x, y in pts]
    oz0, iz0, oz1, iz1 = 0, n, 2 * n, 3 * n
    faces = []
    for k in range(n):
        j = (k + 1) % n
        faces += [(oz1 + k, oz1 + j, iz1 + j, iz1 + k),       # top band
                  (oz0 + k, iz0 + k, iz0 + j, oz0 + j),       # bottom band
                  (oz0 + k, oz0 + j, oz1 + j, oz1 + k),       # outer wall
                  (iz0 + k, iz1 + k, iz1 + j, iz0 + j)]       # inner wall
    ob = build.mesh(name, verts, faces, mat, parent)
    width = min(math.hypot(o[0] - i[0], o[1] - i[1]) for o, i in zip(outer, inner))
    if bevel:
        build.bevel(ob, min(bevel, width * .3, (z1 - z0) * .3))
    for f in ob.data.polygons:
        f.use_smooth = True
    ob.modifiers.new("Face-weighted normals", "WEIGHTED_NORMAL").keep_sharp = True
    return ob


def text(build, name, body, x_px, y_px, size_px, mat, parent, z, font=FONT_BOLD, align="CENTER"):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = body
    cu.size = L(size_px) * 1.32          # em size from a px cap-height-ish target
    if font.is_file():
        cu.font = bpy.data.fonts.load(str(font), check_existing=True)
    cu.align_x, cu.align_y = align, "CENTER"
    cu.materials.append(mat)
    x, y = P(x_px, y_px)
    ob = build.place(bpy.data.objects.new(name, cu), parent, (x, y, z))
    return build.convert_mesh(ob)


def screw(build, name, x_px, y_px, z, parent, mat, r_px=7):
    x, y = P(x_px, y_px)
    root = build.empty(name, parent, (x, y, z))
    build.cylinder(name + " head", (0, 0, .004), L(r_px), .008, mat["screw"], root, .003)
    s = build.box(name + " slot", (0, 0, .0085), (L(r_px) * 1.4, .0025, .002), mat["seam"], root, .0005)
    s.rotation_euler[2] = .6
    return root


# ----------------------------------------------------------------------------------- the shell
def build_shell(build, static, mats, bottom, screen_mat):
    """Returns (fascia empty, screen object, DRAW press empty)."""
    M = mats
    fascia = build.empty("Display_Fascia", static, px.CAMERA_TARGET + px.CAMERA_OUT * -.040)
    fascia.rotation_euler[0] = math.pi / 2 - px.ELEVATION
    ap = (P(330, 0)[0], P(1580, 0)[0], P(0, 706)[1], P(0, 88)[1])       # x0, x1, y0, y1

    # screen surface (exact aperture)
    screen = build.plane("Battle aperture | 330,88 1250x618 / 1920x1080", ((ap[0] + ap[1]) / 2, (ap[2] + ap[3]) / 2, .001),
                         ap[1] - ap[0], ap[3] - ap[2], screen_mat, fascia)
    screen["viewport_px"] = list((330, 88, 1250, 618))

    # bezel stack at the screen: gasket -> dark inner slope -> thin silver shoulder (about 11 px all round;
    # Codex: about 4 px of silver under the screen, the rest is the black gasket)
    g_in = grow(ap, .016)
    sil_in = grow(ap, .022)
    sil_out = grow(ap, (L(11), L(11), L(13), L(9)))
    r_in, r_sil, r_out = .045, .052, .066
    ring(build, "Screen gasket | black", rrect(*g_in, r_in), rrect(*ap, 0.0, 1), -.012, .008, M["gasket"], fascia)
    ring(build, "Bezel inner slope | dark satin", rrect(*sil_in, r_sil), rrect(*g_in, r_in), -.004, .022, M["graphite"], fascia, .004)
    ring(build, "Bezel shoulder | polished silver", rrect(*sil_out, r_out), rrect(*sil_in, r_sil), -.004, .030, M["silver"], fascia, .010)

    # pass 3 (owner, v11): the screen sits at the back of a recess. The white face with the side modules and
    # the top row stands FACE_D in front of it, scaled so every part still lands on its game px; a polished
    # bevel slopes from the screen's shoulder up to the face. The recess is open at the bottom: it runs on
    # down into the channel the table sits in (cab_a_build.build_chassis), out toward the player.
    k = (CAM_FROM_FASCIA - FACE_D) / CAM_FROM_FASCIA
    face = build.empty("Face_Forward", fascia, (0, 0, FACE_D))
    face.scale = (k, k, k)
    face["recess_depth"] = FACE_D
    hole = grow(ap, (L(22), L(22), 0, L(16)))
    r_hole = .085
    zf = FACE_D + .030 * k
    a_pts = u_outline(sil_out, r_out, sil_out[2])
    b_pts = [(x * k, y * k) for x, y in u_outline(hole, r_hole, bottom)]
    bev = loft(build, "Recess bevel | polished silver", a_pts, .024, b_pts, zf, M["silver"], fascia)
    bev.modifiers.new("Bevel thickness", "SOLIDIFY").thickness = .006
    lip = [(x, y, .030) for x, y in u_outline(hole, r_hole, bottom)]
    build.tube("Recess lip | chrome", lip, .0055, M["chrome"], face)

    # side modules: recess outlines in the shell
    rd = (P(58, 0)[0], P(300, 0)[0], P(0, 652)[1], P(0, 92)[1])
    dr = (P(1612, 0)[0], P(1866, 0)[0], P(0, 642)[1], P(0, 86)[1])
    rd_out, dr_out = grow(rd, .014), grow(dr, .014)

    # white shell: one outline that goes round the outside and up through the recess opening (an arch),
    # holes for the two module bays. It is deep enough to close the gap back to the rear housing.
    outer = rrect(-2.42, 2.42, bottom, 1.42, (0, 0, .25, .25))
    outer = outer[1:] + outer[:1]                      # br, top right, top left, bl
    arch = outer + u_outline(hole, r_hole, bottom)[::-1]
    slab(build, "Shell | porcelain front", [arch, rrect(*rd_out, .05), rrect(*dr_out, .05)],
         -(.10 + FACE_D) / k, .030, M["white"], face, .012)
    # shell side grooves (v11: dark channels near both outer edges) and top screws
    for s in (-1, 1):
        x = s * L(960 - 12)
        build.box("Shell side channel", (x, P(0, 410)[1], .028), (L(14), L(620), .012), M["seam"], face, .004)
        build.box("Shell side channel lip", (x - s * L(9), P(0, 410)[1], .034), (L(3), L(600), .006), M["silver"], face, .001)
    for x_px in (60, 1860):
        screw(build, "Shell top screw", x_px, 24, .03, face, M)

    build_reader(build, face, M, rd, rd_out)
    press = build_draw(build, face, M, dr, dr_out)
    build_top_row(build, face, M)
    import cab_a_spot
    cab_a_spot.build_spot_arms(fascia, FACE_D * .55)
    # rear housing (lifted clear of the garage) so the shell reads as a solid body from the side
    build.box("Rear housing | porcelain", (0, .56, -.24), (4.80, 1.52, .28), M["white"], fascia, .07)
    return fascia, screen, press


FACE_D = .16                 # pass 3: depth of the screen recess (white face in front of the screen)
CAM_FROM_FASCIA = 9.001      # game camera distance to the fascia plane (cab_a_rig.cameras)


def u_outline(b, r, y_bot, seg=10):
    """Open U of a box with rounded top corners: bottom right, up, over the top, down to bottom left."""
    pts = rrect(b[0], b[1], y_bot, b[3], (0, 0, r, r), seg)
    return pts[1:] + pts[:1]


def loft(build, name, a_pts, a_z, b_pts, b_z, mat, parent):
    verts = [(x, y, a_z) for x, y in a_pts] + [(x, y, b_z) for x, y in b_pts]
    n = len(a_pts)
    ob = build.mesh(name, verts, [(i, n + i, n + i + 1, i + 1) for i in range(n - 1)], mat, parent)
    for f in ob.data.polygons:
        f.use_smooth = True
    return ob


def build_reader(build, fascia, M, rd, rd_out):
    g = build.empty("Reader", fascia)
    ring(build, "Reader frame | polished silver", rrect(*rd_out, .05), rrect(*rd, .04), -.004, .044, M["silver"], g, .012)
    # pass 2 (v11): the column inside the silver frame is the white shell, not a black bay
    slot = px_box(179, 628, 176, 12)          # test play 2026-11-28: wider than a card (0.396 = 158 px) so one can come out
    # Codex review 3 (P03): the outlet is a real opening through the bay into a short black guide, so a card
    # can come out of it (it was a black slab on the face)
    slab(build, "Reader bay | porcelain", [rrect(*rd, .04), rrect(*grow(slot, .003), L(5))], -.06, -.01, M["white"], g, .004)
    # printed plates (fixed parts)
    for label, y_px, h in (("PLAYER CARD", 133, 42), ("CARD OUTLET", 587, 46)):
        b = px_box(179, y_px, 206, h)
        slab(build, label + " plate", [chamf(*b, L(8))], -.012, .016, M["plate_black"], g, .003)
        ring(build, label + " plate rim", chamf(*grow(b, .004), L(10)), chamf(*b, L(8)), -.012, .020, M["silver"], g, .002)
        text(build, label + " print", label, 179, y_px, 20, M["ink_plate"], g, .0185, FONT_BOLD)
    ring(build, "Card outlet guide | black", rrect(*grow(slot, .011), L(7)), rrect(*grow(slot, .003), L(5)), -.17, -.012,
         M["gasket"], g)
    slab(build, "Card outlet guide back", [rrect(*grow(slot, .011), L(7))], -.185, -.168, M["gasket"], g)
    ring(build, "Card outlet lip", rrect(*grow(slot, .009), L(7)), rrect(*grow(slot, .003), L(5)), -.012, .012, M["silver"], g, .003)
    g["card_outlet_opening"] = "%.4f x %.4f, depth .17 to the guide back" % (slot[1] - slot[0] + .006, slot[3] - slot[2] + .006)
    # card window: silver/edge-lit frame, card, clear cover (reflections kept to the edges by the light rig)
    win = px_box(179, 360, 232, 342)                # test play 2026-11-28: the game card is 220x330 (2:3)
    card = grow(win, -.014)                          # v11: the card fills its holder
    ring(build, "Card window frame | silver", rrect(*grow(win, .022), .04), rrect(*grow(win, .006), .028), -.01, .036, M["chrome"], g, .012)
    ring(build, "Card window frame | black", rrect(*grow(win, .006), .028), rrect(*win, .024), -.01, .026, M["panel"], g, .004)
    ring(build, "Card window edge light", rrect(*win, .024), rrect(*grow(win, -.006), .02), -.01, .012, M["edge_cyan"], g)
    slab(build, "Card window well", [rrect(*grow(win, -.006), .02)], -.009, -.006, M["gasket"], g)
    cw, ch = card[1] - card[0], card[3] - card[2]
    build.plane("Player card", ((card[0] + card[1]) / 2, (card[2] + card[3]) / 2, -.004), cw, ch, px_player(), g)
    cov = slab(build, "Reader clear cover", [rrect(*grow(win, -.004), .022)], .004, .010, M["clear"], g, .0028)
    cov.visible_shadow = False
    edge_gradient(M["edge_cyan"])
    return g


def edge_gradient(mat):
    """v11: the reader's edge light is cyan with violet toward the bottom."""
    nt = mat.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position, cr.elements[0].color = .0, (.32, .10, 1.0, 1)
    cr.elements[1].position, cr.elements[1].color = .30, (.03, .69, 1.0, 1)
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    nt.links.new(sep.outputs["Y"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], b.inputs["Emission Color"])


def px_player():
    mat = bpy.data.materials.get("Reader | player card")
    if mat:
        b = mat.node_tree.nodes.get("Principled BSDF")
        b.inputs["Emission Strength"].default_value = 1.1
        b.inputs["Roughness"].default_value = .55
        b.inputs["Specular IOR Level"].default_value = .2
    return mat


def build_draw(build, fascia, M, dr, dr_out):
    g = build.empty("Upper_Controls", fascia)
    ring(build, "Control frame | polished silver", chamf(*grow(dr_out, .0), .07), chamf(*dr, .06), -.004, .046, M["silver"], g, .012)
    # the bay is open where the D10 pocket sinks in (the DRAW skirt and plunger travel through it)
    slab(build, "Control bay | black gloss", [chamf(*dr, .06), chamf(*px_box(1740, 362, 236, 258), L(40))],
         -.06, -.008, M["panel"], g, .004)
    for (x, y) in ((dr[0] + .03, dr[3] - .03), (dr[1] - .03, dr[3] - .03), (dr[0] + .03, dr[2] + .03), (dr[1] - .03, dr[2] + .03)):
        root = build.empty("Control frame screw", g, (x, y, .046))
        build.cylinder("screw head", (0, 0, .003), L(6), .007, M["screw"], root, .002)
    # DATA COUNTER plate (DOM text in game) and AUTO/OFF/ON plate
    b = px_box(1740, 140, 186, 40)
    slab(build, "DATA COUNTER plate | white", [chamf(*b, L(6))], -.006, .02, M["plate_white"], g, .004)
    ring(build, "DATA COUNTER rim", chamf(*grow(b, .005), L(8)), chamf(*b, L(6)), -.006, .022, M["silver"], g, .003)
    b = px_box(1740, 200, 220, 40)
    slab(build, "AUTO plate | black", [chamf(*b, L(6))], -.006, .014, M["graphite"], g, .003)
    for x_px in (1690, 1772):
        build.box("AUTO divider", (P(x_px, 0)[0], P(0, 200)[1], .016), (L(2), L(30), .004), M["silver_satin"], g, .001)
    # P04 DRAW rebuilt from Codex draw-detail-v1 (D01-D11, cab_a_draw). Pocket D10: outer 0.590 x 0.645 with
    # 0.100 corner cuts at the fascia, inner 0.490 x 0.515 (0.075 cuts) 0.100 deep and 0.025 up.
    DM = cab_a_draw.materials(cab_a_draw.load_spec())
    pk = px_box(1740, 362, 236, 258)
    pk_in = px_box(1740, 352, 196, 206)
    x, y = P(*DRAW_SEAT[:2])
    cab_a_draw.build_pocket(
        build, g, chamf(*pk, L(40)), chamf(*pk_in, L(30)), (x, y, DRAW_SEAT[2]), DM, DRAW_LEAN_DEG, DRAW_YAW_DEG,
        lambda name, mat: ring(build, name, chamf(*grow(pk, .008), L(40) + .003), chamf(*pk, L(40)), -.010, .0018,
                               mat, g, .0012))
    # mount unchanged from ext5: seat at (1740, 386) px, 0.120 behind the fascia, axis leaning 24 deg up,
    # crown 0.386 above the seat, press .025 along local -Z (keyed straight travel, no rotation)
    seat = build.empty("DRAW seat", g, (x, y, DRAW_SEAT[2]))
    seat.rotation_euler[0] = math.radians(-DRAW_LEAN_DEG)
    seat.rotation_euler[1] = math.radians(DRAW_YAW_DEG)
    press = build.empty("DRAW_Press", seat)
    press["stroke"] = -.025
    press["axis"] = "local -Z"
    cab_a_draw.build_knob(build, seat, press, DM, DRAW_SCALE)
    # log display
    b = px_box(1740, 573, 226, 132)
    ring(build, "Log frame | silver", chamf(*grow(b, .01), L(14)), chamf(*b, L(12)), -.006, .03, M["silver"], g, .006)
    slab(build, "Log glass | black", [chamf(*b, L(12))], -.01, .012, M["panel"], g, .002)
    return press


def lathe_z(build, name, profile, mat, parent, seg=128, smooth=True, uv=False):
    """Revolve (r, z) points about local Z. uv=True: a seam column is added and U runs once round the
    part, V is the height measured in circumferences (square texels for a knurl)."""
    verts, faces, uvs = [], [], []
    n = len(profile)
    cols = seg + 1 if uv else seg
    circ = math.tau * max(r for r, _ in profile)
    for k in range(cols):
        t = k * math.tau / seg
        verts += [(r * math.cos(t), r * math.sin(t), z) for r, z in profile]
        uvs += [(k / seg, z / circ) for _, z in profile]
    for k in range(seg):
        k2 = k + 1 if uv else (k + 1) % seg
        faces += [(k * n + i, k2 * n + i, k2 * n + i + 1, k * n + i + 1) for i in range(n - 1)]
    ob = build.mesh(name, verts, faces, mat, parent, uv=uvs if uv else None)
    for f in ob.data.polygons:
        f.use_smooth = smooth
    if smooth:
        ob.modifiers.new("Weighted normals", "WEIGHTED_NORMAL").keep_sharp = True
    return ob


def cyl_ring(build, name, ro, ri, z0, z1, mat, parent, seg=72):
    o = [(ro * math.cos(a), ro * math.sin(a)) for a in (k * math.tau / seg for k in range(seg))]
    i = [(ri * math.cos(a), ri * math.sin(a)) for a in (k * math.tau / seg for k in range(seg))]
    return slab(build, name, [o, i], z0, z1, mat, parent, min(.003, (ro - ri) * .3))


def build_top_row(build, fascia, M):
    g = build.empty("Top_Row", fascia)
    pills = [("QUIT", 191, 42, 172, 44), ("TOTAL", 406, 43, 198, 52), ("R1", 705, 47, 74, 36), ("R2", 840, 46, 80, 38),
             ("R3", 975, 46, 80, 38), ("R4", 1110, 46, 80, 38), ("R5", 1243, 46, 80, 38), ("EXTRA", 1377, 46, 82, 38),
             ("COUNTER", 1592, 43, 151, 50)]
    # round track behind the round pills (the lit state is DOM)
    x0, y = P(742, 46)
    x1, _ = P(1336, 46)
    build.box("Round track | dark silver", ((x0 + x1) / 2, y, .036), (x1 - x0, L(5), .006), M["silver_satin"], g, .002)
    for name, x, y, w, h in pills:
        b = px_box(x, y, w, h)
        slab(build, "Pill %s | black gloss" % name, [chamf(*b, L(9))], .02, .046, M["panel"], g, .004)
        ring(build, "Pill %s rim" % name, chamf(*grow(b, .005), L(11)), chamf(*b, L(9)), .02, .048, M["silver"], g, .003)
    return g


# ----------------------------------------------------------------------------------- preview overlay
def build_preview(fascia, mats, cam_dist):
    """Review-only: v11's DOM text, round state and hand cards, in their own collection."""
    col = bpy.data.collections.new("Preview_Overlay")
    bpy.context.scene.collection.children.link(col)
    build = px.Builder(col)
    m = px.lit
    g = build.empty("Preview_HUD", None)
    g.parent = bpy.data.objects.get("Face_Forward") or fascia      # the HUD plates moved forward with the face
    z = .06
    T = lambda name, body, x, y, s, hexc, font=FONT_BOLD, al="CENTER", st=2.6: text(build, name, body, x, y, s, m("Preview ink " + name, hexc, st), g, z, font, al)
    T("quit", "×  QUIT GAME", 191, 42, 17, "ff526b")
    T("total", "TOTAL", 352, 30, 12, "eef4fa", al="LEFT")
    T("total v", "97", 470, 32, 22, "eef4fa", al="RIGHT")
    T("total p", "P", 486, 34, 12, "eef4fa")
    T("battle", "BATTLE +12", 330, 55, 12, "49f2ff", al="LEFT", st=3.2)
    T("now", "Now", 705, 18, 12, "b8f4ff", st=3.0)
    for i, x in enumerate((705, 840, 975, 1110, 1243)):
        T("r%d" % (i + 1), str(i + 1), x, 47, 19, "edf5fa")
    T("extra", "EXTRA 1", 1377, 46, 13, "ffe273", st=3.0)
    T("counter", "001", 1560, 43, 22, "ffffff")
    T("counter g", "G", 1646, 43, 12, "39e4f1", st=3.2)
    T("data", "DATA COUNTER", 1740, 140, 16, "171d24", st=.0)
    T("auto", "AUTO", 1650, 200, 14, "f0f3f7")
    T("off", "OFF", 1731, 200, 14, "939eaa")
    T("on", "ON", 1818, 200, 14, "f0f3f7")
    x, y = P(1792, 200)
    build.cylinder("ON indicator", (x, y, z), L(8), .004, m("Preview ON dot", "42eaff", 3.0), g, .002, "Z")
    for i, (s, hexc) in enumerate((("> Battle Initialized", "ffcf4d"), ("> Draw Cost : 3P", "4cebf4"), ("> Draw / Target Slot : 2", "4cebf4"))):
        T("log%d" % i, s, 1636, 534 + 28 * i, 13, hexc, FONT_MONO, "LEFT", 3.0)
    # active round outline (DOM state)
    b = px_box(705, 47, 80, 42)
    ring(build, "Round 1 active outline", chamf(*b, L(11)), chamf(*grow(b, -.006), L(9)), z - .01, z - .006, m("Preview cyan", "27dfff", 4.0), g)
    # hand cards (screen overlay in the game), on a plane in front of the display
    d = 1.2
    k = (cam_dist + .04 - d) / (cam_dist + .04)
    hand = build.empty("Preview_Hand", None)
    hand.parent = fascia
    hand.location = (0, 0, d)
    mats_hand = [bpy.data.materials.get("HUD | hand " + n) for n in ("R2", "R3", "R4")]
    for i, (xp, yp, rot) in enumerate(((1662, 952, 14), (1752, 938, 5), (1842, 950, -8))):
        cx, cy = P(xp, yp)
        e = build.empty("Hand card %d" % (i + 1), hand, (cx * k, cy * k, i * .01))
        e.rotation_euler[2] = math.radians(rot)
        build.box("Hand card edge", (0, 0, 0), (L(126) * k + .01, L(192) * k + .01, .004), mats["silver"], e, .004)
        build.plane("Hand card face", (0, 0, .003), L(126) * k, L(192) * k, mats_hand[i], e)
    return col
