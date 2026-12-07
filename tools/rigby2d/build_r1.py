"""Prepare the R1 art and a weighted skeleton for Rigby2D's CLI importer."""

import json
import math
from pathlib import Path
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw


SOURCE = Path("public/images/battle-characters/r1-triplets-baby-dragon/idle.v2/0000.webp")
DESTINATION = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("outputs/rigby2d/r1-build")
WIDTH, HEIGHT = 1112, 834
ORIGIN = (556, 793)
DURATION = 9.6

# The three cut lines follow the existing illustration in source pixel coordinates.
# Each lower cut sits beneath the front basket lip. The rest of the outline keeps
# the original transparent silhouette and the visible gaps between limbs.
DRAGONS = [
    dict(name="left", pelvis=(335, 405), chest=(354, 324), neck=(370, 290), head=(385, 251),
         fin=((375, 212), (405, 245)), arm=((371, 291), (386, 347), (411, 367)),
         hip=(338, 389), frill=(300, 287), eye=(427, 180, 443, 225), blink=(1.62, 5.73),
         contour=[
             (234,397),(238,378),(233,370),(242,355),(239,349),(251,342),(248,329),(265,325),
             (264,307),(283,301),(283,290),(294,285),(287,278),(289,262),(281,257),
             (287,243),(278,236),(273,220),(262,213),(264,194),(278,180),(271,175),
             (267,161),(281,150),(313,145),(311,119),(326,118),(359,141),(364,122),
             (380,131),(394,149),(416,154),(440,176),(453,208),(448,234),(436,254),
             (414,270),(401,281),(396,292),(403,323),(411,349),(423,365),(422,379),
             (404,384),(380,377),(388,396),(383,413),(399,430),(398,440),(310,443),
         ]),
    dict(name="center", pelvis=(539, 426), chest=(553, 304), neck=(574, 248), head=(597, 185),
         fin=((590, 144), (625, 191)), arm=((605, 251), (630, 336), (671, 372)),
         hip=(563, 388), frill=(485, 280), eye=(657, 108, 680, 159), blink=(2.73, 6.43, 8.82),
         contour=[
             (397,440),(406,421),(401,410),(410,398),(401,385),(419,372),(415,354),
             (434,345),(425,327),(446,320),(447,302),(467,290),(465,276),(483,263),
             (488,245),(481,231),(483,218),(494,210),(489,194),(480,187),(467,185),
             (475,166),(455,163),(444,154),(444,128),(460,114),(448,106),(453,90),
             (468,78),(505,79),(495,32),(522,29),(566,66),(570,45),(592,45),
             (605,65),(632,73),(662,84),(679,105),(686,139),(683,174),(670,197),
             (638,216),(622,229),(618,235),(630,243),(638,261),(641,296),(649,336),
             (653,353),(668,352),(678,364),(680,378),(666,385),(638,386),(617,370),
             (613,380),(622,401),(615,427),(631,436),(632,453),(538,460),(482,457),
         ]),
    dict(name="right", pelvis=(772, 435), chest=(785, 371), neck=(795, 329), head=(804, 282),
         fin=((784, 250), (815, 287)), arm=((801, 327), (824, 386), (850, 405)),
         hip=(786, 426), frill=(730, 341), eye=(830, 217, 848, 266), blink=(0.88, 4.47, 7.15),
         contour=[
             (665,450),(667,435),(664,422),(672,412),(665,398),(677,392),(673,382),
             (691,371),(688,357),(707,348),(703,337),(714,327),(704,318),(702,309),
             (711,297),(699,288),(699,271),(683,274),(665,271),(671,259),(657,252),
             (661,232),(682,217),(675,209),(675,192),(686,181),(718,177),(711,151),
             (727,150),(765,173),(768,165),(777,167),(797,185),(820,187),(843,209),
             (852,235),(851,263),(840,283),(816,301),(802,313),(816,320),(827,343),
             (836,373),(845,388),(857,393),(860,407),(848,417),(827,416),(818,429),
             (813,453),(784,463),(735,463),
         ]),
]

# Front straw includes the tall strand cutting across the right dragon's haunch.
RIM = [
    (128,366),(147,378),(168,385),(191,391),(215,394),(236,400),(258,402),
    (280,409),(302,418),(323,425),(337,430),(361,433),(390,434),(412,438),
    (430,438),(456,442),(483,438),(514,445),(536,447),(556,443),(576,446),
    (603,444),(628,439),(646,446),(670,450),(703,452),(728,448),(742,432),
    (748,430),(751,434),(743,446),(761,452),(785,452),(807,448),(833,441),
    (851,430),(865,413),(885,393),(904,383),(948,354),(977,356),
    (995,810),(100,810),
]


def clamp(value):
    return min(1, max(0, value))


def smooth(start, end, value):
    t = clamp((value - start) / (end - start))
    return t * t * (3 - 2 * t)


def polygon(points):
    image = Image.new("L", (WIDTH * 3, HEIGHT * 3))
    ImageDraw.Draw(image).polygon([(x * 3, y * 3) for x, y in points], fill=255)
    return np.asarray(image.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)).astype(np.float32) / 255


def rgba_with_mask(source, mask):
    result = source.copy()
    result[:, :, 3] = np.rint(source[:, :, 3] * mask).astype(np.uint8)
    result[result[:, :, 3] == 0] = 0
    return result


def crop_image(image, padding=4):
    image = Image.fromarray(image)
    x0, y0, x1, y1 = image.getbbox()
    box = (max(0, x0-padding), max(0, y0-padding), min(WIDTH, x1+padding), min(HEIGHT, y1+padding))
    return box, image.crop(box)


def prepare_art(source, parts):
    front = polygon(RIM)
    masks = [polygon(d["contour"]) for d in DRAGONS]
    combined = np.maximum.reduce(masks)
    yy, xx = np.mgrid[:HEIGHT, :WIDTH]
    rear_edge = np.interp(xx, [195,270,355,455,550,650,750,850,900], [310,281,275,271,267,276,291,303,321])
    missing = (combined > 0.45) & (yy >= rear_edge - 3) & (front < 0.96)
    missing = cv2.dilate(missing.astype(np.uint8), np.ones((7, 7), np.uint8))
    below_edge = smooth_array(rear_edge - 2, rear_edge + 1, yy)
    back = source.copy()
    back[:, :, :3] = cv2.inpaint(source[:, :, :3], missing, 5, cv2.INPAINT_TELEA)
    reconstructed = np.rint(255 * below_edge)
    back[:, :, 3] = np.where(missing, reconstructed, source[:, :, 3] * (1 - combined))
    # The visible upper body never needs a second copy of the straw under the front.
    back[:, :, 3] = np.rint(back[:, :, 3] * ((front < 0.995) | (yy < 466))).astype(np.uint8)
    back[back[:, :, 3] == 0] = 0
    parts["basket_back"] = crop_image(back)
    parts["basket_front"] = crop_image(rgba_with_mask(source, front))
    for dragon, mask in zip(DRAGONS, masks):
        # Keep the original straw area only where it is concealed by the front slot.
        # New exposed pixels under the lip are filled from the nearest dragon pixels.
        body = rgba_with_mask(source, mask)
        lip = ((front > 0.45) & (mask > 0.45)).astype(np.uint8)
        body[:, :, :3] = cv2.inpaint(body[:, :, :3], lip, 4, cv2.INPAINT_TELEA)
        box, sprite = crop_image(body)
        parts[dragon["name"]] = (box, sprite)
        parts[f'{dragon["name"]}_blink'] = (box, closed_eye(sprite, box, dragon["eye"]))


def smooth_array(start, end, value):
    t = np.clip((value - start) / (end - start), 0, 1)
    return t * t * (3 - 2 * t)


def closed_eye(sprite, box, eye):
    pixels = np.asarray(sprite).copy()
    left, top, right, bottom = eye
    x0, y0 = box[:2]
    y, x = np.mgrid[y0:y0 + sprite.height, x0:x0 + sprite.width]
    center = left + 3 + (y-top) * 0.19
    mask = ((x >= center - 4) & (x <= right) & (y >= top) & (y <= bottom) &
            (pixels[:, :, 3] > 40))
    for yy in range(top, bottom + 1):
        row = yy-y0
        source_x = max(0, int(left - 4 + (yy-top) * 0.17 - x0))
        pixels[row, mask[row], :3] = pixels[row, source_x, :3]
    image = Image.fromarray(pixels)
    layer = Image.new("RGBA", image.size)
    middle = (bottom+top)/2
    ImageDraw.Draw(layer).line([
        (round(left+5-x0), round(middle-2-y0)),
        (round(left+10-x0), round(middle-y0)),
        (round(left+13-x0), round(middle-1-y0)),
    ], fill=(96, 57, 52, 217), width=2)
    merged = np.asarray(Image.alpha_composite(image, layer)).copy()
    merged[:, :, 3] = pixels[:, :, 3]
    return Image.fromarray(merged)


def angle(a, b):
    return math.degrees(math.atan2(a[1]-b[1], b[0]-a[0]))


def transform_local(point, origin, degrees):
    dx, dy = point[0]-origin[0], origin[1]-point[1]
    radians = math.radians(degrees)
    c, s = math.cos(radians), math.sin(radians)
    return c*dx+s*dy, -s*dx+c*dy


def rounded(value):
    return round(value, 5)


class Rig:
    def __init__(self):
        self.bones = []
        self.rest = {}
        self.slots = []
        self.attachments = {}
        self.ik = []
        self.physics = []
        self.bone_keys = {}
        self.slot_keys = {}
        self.add_bone("root", ORIGIN)

    def add_bone(self, name, point, parent=None, end=None):
        direction = angle(point, end) if end else 0
        local = transform_local(point, *self.rest[parent][:2]) if parent else (0, 0)
        rotation = direction - self.rest[parent][1] if parent else 0
        bone = dict(name=name, x=rounded(local[0]), y=rounded(local[1]), rotation=rounded(rotation))
        if parent:
            bone["parent"] = parent
        if end:
            bone["length"] = rounded(math.dist(point, end))
        self.rest[name] = (point, direction, len(self.bones))
        self.bones.append(bone)

    def add_region(self, name, box):
        x0, y0, x1, y1 = box
        self.slots.append(dict(name=name, bone="root", attachment=name))
        self.attachments[name] = {name: dict(
            x=(x0+x1)/2-ORIGIN[0], y=ORIGIN[1]-(y0+y1)/2, width=x1-x0, height=y1-y0,
        )}

    def add_dragon(self, dragon, parts):
        n = dragon["name"]
        p, c, neck, head = [dragon[key] for key in ("pelvis", "chest", "neck", "head")]
        shoulder, elbow, paw = dragon["arm"]
        fin, fin_tip = dragon["fin"]
        self.add_bone(n, p, "root", c)
        self.add_bone(n+"_chest", c, n, neck)
        self.add_bone(n+"_neck", neck, n+"_chest", head)
        self.add_bone(n+"_head", head, n+"_neck", (head[0]+45, head[1]-38))
        self.add_bone(n+"_fin", fin, n+"_head", fin_tip)
        self.add_bone(n+"_frill", dragon["frill"], n+"_neck", (dragon["frill"][0]-24, dragon["frill"][1]-23))
        self.add_bone(n+"_thigh", dragon["hip"], n, (p[0]+29, p[1]+11))
        self.add_bone(n+"_upper", shoulder, n+"_chest", elbow)
        self.add_bone(n+"_fore", elbow, n+"_upper", paw)
        self.add_bone(n+"_paw_ik", paw, "root")
        turn = (elbow[1]-shoulder[1])*(paw[0]-elbow[0]) - (elbow[0]-shoulder[0])*(paw[1]-elbow[1])
        self.ik.append(dict(name=n+"_contact", order=len(self.ik), target=n+"_paw_ik",
                            bones=[n+"_upper", n+"_fore"], bendPositive=turn >= 0))
        self.physics.append(dict(name=n+"_fin_spring", order=3+len(self.physics), bone=n+"_fin",
                                 rotate=0.22, inertia=0.38, strength=88, damping=0.86, mass=1,
                                 limit=28, mix=0.65, fps=60))
        box, sprite = parts[n]
        mesh = self.mesh(dragon, box, sprite)
        self.slots.append(dict(name=n, bone=n, attachment=n))
        self.attachments[n] = {
            n: mesh,
            n+"_blink": dict(type="linkedmesh", parent=n, path=n+"_blink",
                              width=sprite.width, height=sprite.height),
        }

    def mesh(self, dragon, box, sprite):
        n = dragon["name"]
        x0, y0, x1, y1 = box
        cols, rows = math.ceil((x1-x0)/15), math.ceil((y1-y0)/15)
        alpha = cv2.dilate(np.asarray(sprite.getchannel("A")), np.ones((7, 7), np.uint8))
        cell_triangles = []
        for j in range(rows):
            for i in range(cols):
                left = int(i*sprite.width/cols)
                right = math.ceil((i+1)*sprite.width/cols)
                top = int(j*sprite.height/rows)
                bottom = math.ceil((j+1)*sprite.height/rows)
                if not np.any(alpha[top:bottom, left:right] > 3):
                    continue
                a, b, c, d = (i,j), (i+1,j), (i,j+1), (i+1,j+1)
                cell_triangles.extend((a,c,b,b,c,d) if (i+j)%2 == 0 else (a,c,d,a,d,b))
        active = set(cell_triangles)
        perimeter = cv2.convexHull(np.array(sorted(active), dtype=np.int32)).reshape(-1, 2)
        outline = [tuple(point) for point in perimeter]
        grid = outline + sorted(active.difference(outline))
        hull = len(outline)
        index = {point: i for i, point in enumerate(grid)}
        uvs, packed = [], []
        for i, j in grid:
            u, v = i/cols, j/rows
            x, y = x0+u*(x1-x0), y0+v*(y1-y0)
            uvs.extend([rounded(u), rounded(v)])
            weights = self.weights(dragon, x, y)
            packed.append(len(weights))
            total = sum(weight for _, weight in weights)
            for bone, weight in weights:
                point, direction, bone_index = self.rest[n + bone]
                lx, ly = transform_local((x, y), point, direction)
                packed.extend([bone_index, rounded(lx), rounded(ly), rounded(weight/total)])
        triangles = [index[point] for point in cell_triangles]
        return dict(type="mesh", uvs=uvs, triangles=triangles, vertices=packed, hull=hull,
                    width=x1-x0, height=y1-y0)

    @staticmethod
    def weights(dragon, x, y):
        cx, cy = dragon["chest"]
        nx, ny = dragon["neck"]
        _, hy = dragon["head"]
        hx, hip_y = dragon["hip"]
        (sx, sy), (ex, ey), (px, py) = dragon["arm"]
        (fx, fy), (tx, ty) = dragon["fin"]
        rx, ry = dragon["frill"]
        base = smooth(cy-12, hip_y+24, y)
        neck = 1-smooth(ny-26, ny+29, y)
        head = 1-smooth(hy-7, ny-6, y)
        arm_x = np.interp(y, [sy, ey, py], [sx, ex, px])
        arm = smooth(arm_x-31, arm_x-4, x)*smooth(sy-7, sy+30, y)*(1-smooth(py+6, py+19, y))
        elbow = smooth(ey-19, ey+17, y)
        thigh = smooth(cx-36, hx+8, x)*smooth(hip_y-50, hip_y+11, y)*(1-arm)*0.93
        fin = (1-smooth(7, 39, math.dist((x,y), ((fx+tx)/2,(fy+ty)/2))))*head*0.88
        frill = (1-smooth(12, 49, math.dist((x,y), (rx,ry))))*(1-arm)*0.68
        body = (1-arm)*(1-thigh)*(1-frill)
        values = [
            ("", body*(1-neck)*base), ("_chest", body*(1-neck)*(1-base)),
            ("_neck", body*neck*(1-head)), ("_head", body*neck*head*(1-fin)),
            ("_fin", body*neck*head*fin), ("_frill", frill*(1-arm)),
            ("_thigh", thigh), ("_upper", arm*(1-elbow)), ("_fore", arm*elbow),
        ]
        return sorted((pair for pair in values if pair[1] > 0.009), key=lambda pair: -pair[1])[:4]

    def animate(self, dragon, index):
        n = dragon["name"]
        cycles = (3, 2, 4)[index]
        phase = (0.18, -0.35, 0.91)[index]

        def wave(t, turns, shift):
            return math.sin(2*math.pi*turns*t/DURATION+shift)-math.sin(shift)

        def glance(t):
            center = (5.0, 3.95, 7.5)[index]
            return smooth(center-0.38, center, t) * (1-smooth(center+0.23, center+1.10, t))

        # Small, grounded shifts build a different rhythm for each dragon. IK pins
        # the visible front paw. The fin spring responds to the keyed neck and head.
        controls = {
            n: {"rotate": lambda t: (0.65*wave(t, 1, phase),),
                "translate": lambda t: (0.9*wave(t, 1, phase), 1.15*wave(t, cycles, phase))},
            n+"_chest": {"rotate": lambda t: (0.95*wave(t, cycles, phase+0.28),),
                         "scale": lambda t: (1+0.021*wave(t, cycles, phase), 1+0.012*wave(t, cycles, phase+0.15))},
            n+"_neck": {"rotate": lambda t: (-1.15*wave(t, cycles, phase+0.64)+1.3*glance(t),)},
            n+"_head": {"rotate": lambda t: (1.6*wave(t, cycles-1, phase+1.1)-2.6*glance(t),)},
            n+"_fin": {"rotate": lambda t: (2.1*wave(t, cycles+1, phase+0.84)+1.25*glance(t),)},
            n+"_frill": {"rotate": lambda t: (1.8*wave(t, cycles, phase-0.63),)},
            n+"_thigh": {"rotate": lambda t: (-0.65*wave(t, 1, phase+0.3),)},
        }
        for bone, channels in controls.items():
            keys = self.bone_keys[bone] = {}
            for channel, calculate in channels.items():
                names = ["value"] if channel == "rotate" else ["x", "y"]
                keys[channel] = []
                for i in range(97):
                    t = i * DURATION / 96
                    keys[channel].append(dict(time=rounded(t), **{
                        name: rounded(value) for name, value in zip(names, calculate(t))
                    }))
        blink = [dict(time=0, name=n)]
        for at in dragon["blink"]:
            blink.extend([dict(time=at, name=n+"_blink"), dict(time=rounded(at+0.105), name=n)])
        self.slot_keys[n] = dict(attachment=blink)

    def to_json(self):
        return dict(skeleton=dict(spine="4.2.0", images="./images/"),
                    bones=self.bones, slots=self.slots, ik=self.ik, physics=self.physics,
                    skins=[dict(name="default", attachments=self.attachments)],
                    animations=dict(idle=dict(bones=self.bone_keys, slots=self.slot_keys)))


def main():
    source = Image.open(SOURCE).convert("RGBA")
    if source.size != (WIDTH, HEIGHT):
        raise ValueError(f"Unexpected R1 source dimensions: {source.size}")
    images = DESTINATION / "images"
    images.mkdir(parents=True, exist_ok=True)
    parts = {}
    prepare_art(np.asarray(source), parts)
    rig = Rig()
    rig.add_region("basket_back", parts["basket_back"][0])
    for index, dragon in enumerate(DRAGONS):
        rig.add_dragon(dragon, parts)
        rig.animate(dragon, index)
    rig.add_region("basket_front", parts["basket_front"][0])
    for name, (box, sprite) in parts.items():
        sprite.save(images / f"{name}.png")
    (DESTINATION / "r1-import.json").write_text(json.dumps(rig.to_json(), separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
