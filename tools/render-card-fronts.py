"""Render the UR3 card layout from the original card illustrations.

Run with Python 3 and Pillow. The default font directory is C:/Windows/Fonts.
Omit --publish to render the new files under outputs for review.
"""

import argparse
from io import BytesIO
import json
import re
from pathlib import Path

from PIL import Image, ImageColor, ImageDraw, ImageFont, ImageOps


ROOT = Path(__file__).resolve().parents[1]
CARDS = ROOT / "public/images/cards"
REVIEW = ROOT / "outputs/ui-review/2026-12-10/ur3-card-standard"
WIDTH, HEIGHT, RADIUS = 720, 1080, 18
# UR3's ink areas, measured as proportions of the finished card.
ART = (8, 8, 712, 742)
NAME_TOP, DETAILS_TOP, DETAIL_SPLIT = 742, 833, 503
PLAYER_CROPS = {
    "R1": (27, 91, 574, 647), "R2": (27, 90, 572, 647),
    "R3": (27, 91, 573, 647), "R4": (27, 91, 571, 647),
    "SR1": (35, 32, 564, 616), "SR2": (40, 35, 560, 612),
    "SR3": (42, 38, 562, 624), "SR4": (39, 36, 563, 620),
    "SSR1": (40, 37, 564, 639), "SSR2": (42, 37, 564, 639),
    "SSR3": (40, 37, 562, 633), "SSR4": (40, 37, 560, 630),
    "UR1": (35, 33, 565, 591), "UR2": (59, 41, 968, 1035),
    "UR3": (59, 42, 968, 992),
}
ENEMY_BOTTOM = (1110, 1114, 1114, 1125, 1113, 1114, 1115,
                1115, 1111, 1107, 1110, 1117, 1114)
PALETTES = {
    "R": ("#583426", "#ce8d5d", "#f2c5a0", "#221714"),
    "SR": ("#283849", "#7fa7cb", "#d4e7fc", "#131b25"),
    "SSR": ("#66451e", "#d2a24f", "#ffdf94", "#211912"),
    "UR": ("#45416d", "#92a2e4", "#eadcfa", "#19192b"),
    "ENEMY": ("#422744", "#9673c0", "#e4c8f3", "#1b1427"),
}


def names(table):
    source = (ROOT / "lib/battle-pixi/config/characterNames.ts").read_text(encoding="utf-8")
    block = source.split(f"export const {table}", 1)[1].split("};", 1)[0]
    return dict(re.findall(r'^\s*(\w+): "([^"]+)"', block, re.MULTILINE))


def win_rates():
    source = (ROOT / "lib/game-config/patchConfig.ts").read_text(encoding="utf-8")
    fixed = source.split("ratesByCard: {", 1)[1].split("}", 1)[0]
    rates = {key: f"{rate}%" for key, rate in re.findall(r"(\w+): (\d+),", fixed)}
    variable = source.split("variableByCard: {", 1)[1].split("} as Record", 1)[0]
    rates.update({key: f"{low}–{high}%" for key, low, high in
                  re.findall(r"(\w+): \{ min: (\d+), max: (\d+) \}", variable)})
    return rates


def ability(folder, key):
    source = next(folder.glob("*.md")).read_text(encoding="utf-8")
    copy = re.search(r"^Ability: (.+)$", source, re.MULTILINE).group(1)
    if key == "UR3":
        return copy.replace("between 70% and 100%", "within the W RATE range shown above")
    if key == "UR1":
        return ("After the bonus and any stocked bonuses end, the next 3 battle draws boost BAR: "
                "triple BAR at 1/11, fakeout at 1/8. Triple BAR takes priority. "
                "The boost also applies in Fatal Mode and ends when a new bonus opens.")
    return copy


def condensed(font_dir, size, weight=650, width=75):
    font = ImageFont.truetype(str(font_dir / "bahnschrift.ttf"), size)
    font.set_variation_by_axes([weight, width])
    return font


def wrap(text, font, width):
    lines = []
    line = ""
    for word in text.split():
        fitting = f"{line} {word}".strip()
        if line and font.getlength(fitting) > width:
            lines.append(line)
            line = word
        else:
            line = fitting
    if line:
        lines.append(line)
    return lines


def rounded_alpha():
    scale = 4
    alpha = Image.new("L", (WIDTH * scale, HEIGHT * scale))
    ImageDraw.Draw(alpha).rounded_rectangle(
        (0, 0, WIDTH * scale - 1, HEIGHT * scale - 1), radius=RADIUS * scale, fill=255,
    )
    return alpha.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)


def ink_gradient(draw, box, upper, lower):
    start, end = ImageColor.getrgb(upper), ImageColor.getrgb(lower)
    left, top, right, bottom = box
    for y in range(top, bottom):
        t = (y - top) / (bottom - top)
        color = tuple(round(a + (b - a) * t) for a, b in zip(start, end))
        draw.line((left, y, right, y), fill=color)


def render(source, crop, title, rarity, rate_label, rate, copy, fonts, mask):
    base, metal, light, panel = PALETTES[rarity]
    result = Image.new("RGB", (WIDTH, HEIGHT), "#090b12")
    x, y, edge, lower = ART
    with Image.open(source) as image:
        art = ImageOps.fit(image.crop(crop).convert("RGB"), (edge - x, lower - y),
                           Image.Resampling.LANCZOS, centering=(.5, .44))
    result.paste(art, (x, y))
    draw = ImageDraw.Draw(result)
    ink_gradient(draw, (8, NAME_TOP, 712, DETAILS_TOP), panel, "#090b12")
    ink_gradient(draw, (8, DETAILS_TOP, 712, 1072), "#11131b", "#080a10")
    draw.line((12, NAME_TOP, 708, NAME_TOP), fill=metal, width=3)
    draw.line((12, DETAILS_TOP, 708, DETAILS_TOP), fill=metal, width=2)
    draw.line((DETAIL_SPLIT - 13, DETAILS_TOP, DETAIL_SPLIT, NAME_TOP + 13, DETAIL_SPLIT, NAME_TOP),
              fill=metal, width=2)
    draw.line((14, NAME_TOP + 5, DETAIL_SPLIT - 6, NAME_TOP + 5), fill=base, width=1)

    # The small badge keeps the artwork open across the rest of the top edge.
    badge = ((515, 8), (688, 8), (707, 27), (707, 111), (572, 111), (515, 57))
    draw.polygon(badge, fill="#10131c", outline=metal, width=3)
    draw.line(((522, 14), (685, 14), (699, 29), (699, 102), (575, 102)),
              fill=base, width=2)
    badge_font = condensed(fonts, 40 if rarity == "ENEMY" else 54, 700, 85)
    draw.text((623, 54), rarity, fill=light, font=badge_font, anchor="mm", stroke_width=1, stroke_fill=base)

    name_font = condensed(fonts, 43)
    label = title.upper()
    text_width = DETAIL_SPLIT - 54
    assert name_font.getlength(label) <= text_width, f"Name exceeds its shared column: {title}"
    draw.text((22, (NAME_TOP + DETAILS_TOP) // 2), label, fill=light, font=name_font, anchor="lm")
    center = (DETAIL_SPLIT + 704) // 2
    draw.text((center, NAME_TOP + 19), rate_label, fill="#d6d8df",
              font=condensed(fonts, 17, 520, 90), anchor="mm")
    draw.text((center, NAME_TOP + 57), rate, fill=light,
              font=condensed(fonts, 48, 700, 84), anchor="mm")

    if copy:
        draw.text((22, DETAILS_TOP + 22), "ABILITY", fill=light,
                  font=condensed(fonts, 24, 660, 88), anchor="lm")
        font = ImageFont.truetype(str(fonts / "segoeui.ttf"), 25)
        lines = wrap(copy, font, WIDTH - 44)
        assert len(lines) <= 6, f"Ability exceeds the shared panel: {title}"
        for i, line in enumerate(lines):
            draw.text((22, DETAILS_TOP + 48 + 29 * i), line, fill="#e5e7ec", font=font, anchor="lt")

    draw.rounded_rectangle((2, 2, WIDTH - 3, HEIGHT - 3), radius=RADIUS - 2, outline=base, width=3)
    draw.rounded_rectangle((5, 5, WIDTH - 6, HEIGHT - 6), radius=RADIUS - 5, outline=metal, width=3)
    draw.rounded_rectangle((9, 9, WIDTH - 10, HEIGHT - 10), radius=RADIUS - 8, outline=base, width=1)
    for x, direction in ((10, 1), (709, -1)):
        draw.line((x, 58, x, 21, x + 32 * direction, 12), fill=light, width=2)
        draw.line((x, 1024, x, 1058, x + 32 * direction, 1067), fill=light, width=2)
    if rarity == "UR":
        for x, color in ((11, "#54decf"), (708, "#ce8bdf")):
            draw.line((x, 80, x, 315), fill=color, width=2)
        draw.line((494, 6, 680, 6), fill="#b7b2fb", width=2)
        draw.line((38, 1073, 202, 1073), fill="#7de4e8", width=2)
    result.putalpha(mask)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fonts", type=Path, default=Path("C:/Windows/Fonts"))
    parser.add_argument("--publish", action="store_true")
    args = parser.parse_args()
    output = CARDS if args.publish else REVIEW / "draft"
    mask = rounded_alpha()
    rates = win_rates()
    player_names = names("PLAYER_DISPLAY_NAMES")
    assert PLAYER_CROPS.keys() == rates.keys() == player_names.keys()
    enemy_names = names("ENEMY_DISPLAY_NAMES")
    config = (ROOT / "lib/game-config/generated.ts").read_text(encoding="utf-8")
    enemies = json.loads(config.split("export const battleEnemies = ", 1)[1].split(" as const;", 1)[0])
    assert len(ENEMY_BOTTOM) == len(enemies) == len(enemy_names)

    def save(card, folder, filename):
        destination = folder / filename
        data = BytesIO()
        card.save(data, "WEBP", quality=93, method=6, exact=True)
        if args.publish and destination.exists():
            if destination.read_bytes() != data.getvalue():
                raise FileExistsError(f"{destination} is already versioned; choose a new filename.")
            return
        folder.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(data.getvalue())

    for key, title in player_names.items():
        folder = CARDS / "player" / key
        source = folder / "card.v2.webp"
        if not source.exists():
            source = folder / "card.webp"
        art = render(source, PLAYER_CROPS[key], title, key.rstrip("0123456789"),
                     "W RATE", rates[key], ability(folder, key), args.fonts, mask)
        save(art, output / "player" / key, "card.v3.webp")
    for key, title in enemy_names.items():
        entry = enemies[key]
        source = ROOT / "public" / entry["image"].lstrip("/")
        art = render(source, (42, 49, 981, ENEMY_BOTTOM[int(key) - 1]), title, "ENEMY",
                     "ATTACK COUNT", str(entry["attackCounter"]), "", args.fonts, mask)
        save(art, output / "enemy" / f"enemy{key}", "card.v3.webp")

    with Image.open(CARDS / "player/card-back-latest.png") as source:
        back = source.convert("RGB").resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
    back.putalpha(mask)
    save(back, output / "player", "card-back.v3.webp")


if __name__ == "__main__":
    main()
