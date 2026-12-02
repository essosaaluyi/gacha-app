# Gacha Battle text production

## First numeral

The first sample is the gold **1** for the round-intro numeral and large slot telops. It uses the existing Abril Fatface silhouette. The lower-right extrusion is shallower, a dark enamel line separates the raised face from the outer gold bevel, and a controlled highlight gives the face depth. The same cell and camera are used for the still and the sweep. The atlas gives `1` a wider advance so the feet of repeated digits stay distinct at 32 px cap height.

![Gold numeral 1, transparent WebP](../design-ref/text/slot-digit-1-gold.v1.webp)

| Deliverable | Location |
| --- | --- |
| Transparent still, 474 × 451 | `design-ref/text/slot-digit-1-gold.v1.webp` |
| Editable Blender 5.0 scene | `D:\asset-sources\gacha-app\blender\text\slot-digit-1-gold.v1.blend` |
| Transparent PNG master | `D:\asset-sources\gacha-app\public\images\battle-assets\slotfx\slot-glyphs-polished-digits-gold-1.v1.png` |
| Motion preview and size comparison | `outputs/text-production/slot-digit-1-gold-v1/shine-preview.v1.mp4` and `comparison.v1.png` |
| Transparent motion, 24 frames at 24 fps | `outputs/text-production/slot-digit-1-gold-v1/shine.v1/0001.webp` through `0024.webp` |
| Rebuild and batch source | [Blender glyph renderer](../tools/slotfx/render_slot_glyphs.py), `polished-gold` preset |

## Reference findings

- **Vithagoras’s After Effects template.** The sample images keep colored faces, dark outlines and outer metallic edges distinct on crowded Japanese lettering. Use one editable text input and shared color and sweep controls. The template’s fake depth is designed for a fixed view. The listing specifies AE 2025 on Windows and the free Saber and VC Color Vibrance plug-ins. It permits commercial use and restricts imitation, sale of duplicates and AI training. [BOOTH listing and examples](https://vithagoras.booth.pm/items/8756016)
- **Bucha’s live workflow comparison.** The live frames show the same sample across pipelines, a digit swap around 48:00, material and texture work around 53:00–58:00, and separated geometry or passes later. The edited chapters compare 2D, typed text with Element, paths with Element, modeled 3D with Element and a full 3D route. Match the route to how often the copy changes and whether the camera needs to move. Review the face, rim and depth separately before increasing the effects. [Live comparison](https://www.youtube.com/live/Q5XTn18AHaU) · [Edited chapters](https://www.youtube.com/watch?v=Utje9eNRCJ4)
- **Bucha’s Cinema 4D Lite walkthrough.** The demo replaces splines, applies the extrusion and then handles finishing. Use linked materials and a shared cap profile so swapping the outline preserves the look. Test bump at delivery size. The companion files specify AE 2023 and paid Element 3D v2. AE includes a Cinema 4D Lite license with a free MyMaxon account, and Cineware provides an AE route for `.c4d` scenes. [Extrusion at 11:21](https://www.youtube.com/watch?v=5LKtH-NidhI&t=681s) · [Spline replacement at 16:26](https://www.youtube.com/watch?v=5LKtH-NidhI&t=986s) · [Element handoff at 17:49](https://www.youtube.com/watch?v=5LKtH-NidhI&t=1069s) · [Bump at 20:48](https://www.youtube.com/watch?v=5LKtH-NidhI&t=1248s) · [Companion files](https://bucha.booth.pm/items/4869972) · [Adobe’s Cinema 4D setup](https://helpx.adobe.com/after-effects/using/c4d.html)

The review used the BOOTH listing, both example images, and selected frames and chapter notes from the two supplied videos and the creator’s edit. The BOOTH ZIP required sign-in and the YouTube caption requests returned no text. The guide draws on the visible demonstrations and the published descriptions.

## Choose a master by use

| Use | Master | Delivery |
| --- | --- | --- |
| Slot numerals, dynamic amounts and short reusable calls | Blender glyph geometry with a shared font, palette, studio reflections, baseline and advance. Judge and neutral calls retain the visual hierarchy of the existing steel lettering. | An RGBA WebP atlas with metrics. Compose changing values from glyphs and use the game’s existing shine on the assembled value. |
| Fixed titles and copy with a locked camera | After Effects live text, with the face, keyline, edge and depth tied to a single input. | A still or short alpha sequence. Export one full composition per copy or language so kerning and line breaks stay intentional. |
| Hero title with a rotating camera or a large perspective change | Blender geometry, or Cinema 4D Lite when the shot is already using Cineware. Keep reusable paths, caps, materials and camera motion editable. | A beauty pass for the web and editable source passes as needed for compositing. |
| Small counters, labels, instructions and multi-line copy | Match the screen’s text hierarchy and active font. Use short lines and keep the wording live where it changes at runtime. | Live UI text when possible. Check the intended background and smallest displayed size. |

## Blender production

1. Start with `polished-gold` for this slot family. The preset uses the existing Abril Fatface with a 300 px cap height and a common baseline. Review the outline and counters before changing the bevel. Use `advance_overrides` for an optical spacing correction after checking pairs such as `11`, `18` and `+100`. The pilot sets the advance for `1` to `0.397` font units and takes the rest from the font. [Font license](../tools/slotfx/fonts/OFL.txt)
2. Work from the inside out. Set the face gradient and lacquer, then tune the dark keyline, the outer gold bevel and finally the extrusion. In `polished-gold`, `rim`, `extrude`, `line` and the keyline radius are fractions of cap height. The nominal extrusion parameter is `0.10` and the rim radius is `0.057`. `shear` controls the right-and-down projection of the side. Set `face`, `shoulder`, `face_emission`, `coat_roughness` and `rim_roughness` in the preset so every glyph receives the same finish. Use the same softbox world across the atlas so reflections match across a word.
3. Render the one-cell proof and examine it over dark navy, a light neutral and the intended battle layer. Test at headline size and at 32 px cap height. Render `0`, `8` and `+` as checks before approving the full set. The dark separator must leave both counters of `8` open. Adjacent glyphs should have clear separation at the existing advance and scale.
4. Drive the sweep as a separate lighting parameter. The sample starts and ends with the sweep outside the glyph. Its face-masked band travels diagonally between frames 4 and 18, with a hold on the neutral look around the sweep. Keep the alpha and placement steady. Use a slower or smaller sweep if the highlight overwhelms thin strokes. Render the first frame as the still and compare it with the last frame before shipping.
5. Render the atlas for `0123456789+` after the material has been approved. Keep the generated JSON paired with the matching image. The atlas stores cell size, padding, cap height and per-glyph advance. Round the cell origin from the full texture dimensions when inspecting crops. The same style can be extended to a letter set after checking `B`, `R`, `A` and `!` for spacing and open counters.

Run from the repository root with Blender 5.0. Substitute the local Blender path if needed. The sample export creates a PNG, optional packed `.blend`, and a numbered WebP sequence. The second command renders all 11 glyphs in one atlas and writes its metrics JSON. `digits:gold` is a partial-render selector and `all` writes the atlas JSON.

```powershell
$blenderExe = 'C:/Program Files/Blender Foundation/Blender 5.0/blender.exe'
$reviewDir = 'outputs/text-production/slot-digit-1-gold-v1'
New-Item -ItemType Directory -Force -Path $reviewDir | Out-Null

& $blenderExe --background --factory-startup --python-exit-code 1 `
  --python tools/slotfx/render_slot_glyphs.py -- `
  $reviewDir "$reviewDir/unused.json" digits:gold 80 polished-gold `
  --glyph 1 --blend "$reviewDir/slot-digit-1-gold.v1.blend" --motion "$reviewDir/shine.v1"

& $blenderExe --background --factory-startup --python-exit-code 1 `
  --python tools/slotfx/render_slot_glyphs.py -- `
  $reviewDir "$reviewDir/slotGlyphAtlasPolishedGold.json" all 96 polished-gold
```

Use the `.blend` to tune the camera, layered mesh materials or sweep keyframes on the face material’s **Sheen position** node. Its hidden source text and packed font preserve the input. To change the glyph, rerun with `--glyph` so the renderer rebuilds the face, keyline, edge and side together.

### Faceted gold F

The owner selected F from the After Effects shape review. The polished version uses the same blade shoulder and angled foot. A stepped gold bezel surrounds a dark recessed groove and a raised face. The Cycles scene uses separate softboxes for the face, rim and sidewall. The face material uses shallow normal variation to break up reflected light. This style is editable in `D:\asset-sources\gacha-app\blender\text\slot-digit-1-f.v2.blend`.

```powershell
$blenderExe = 'C:/Program Files/Blender Foundation/Blender 5.0/blender.exe'
$reviewDir = 'outputs/text-production/slot-digit-1-f-v2'
& $blenderExe --background --factory-startup --python-exit-code 1 `
  --python tools/slotfx/render_slot_one_f.py -- $reviewDir --version v2 --motion
```

- The script’s `OUTLINE` stores F's vertices from the After Effects review. The ordered profile rings set the depth, bevel widths and material of each strip. Keep the bevel narrower than half the thinnest stroke when testing additional open, single-contour glyphs. Glyphs with counters need a separate inner boundary and cap treatment.
- Adjust the named softboxes for face, rim and extrusion to make each plane read. Check that the bright reflection leaves an area of gold visible on the face. Compare at large size and at 56 px and 38 px total height. The review sheet uses a navy field and two neutral backgrounds.
- Animate the **Moving reflection** softbox and its energy. The transparent motion render uses 720 × 720 frames at 24 fps. Keep the camera and mesh fixed and the light off at both ends. Fixed Cycles sampling keeps edge coverage stable as the light changes. Convert the PNG sequence to alpha WebP for game delivery, and use the neutral still for small static counters.

### F with a wider face

The v3 shape keeps F's original outer profile and sidewall depth. The narrower front bevel and groove make the gold face 35% wider across the middle of the stem than v2. The Blender original is `D:\asset-sources\gacha-app\blender\text\slot-digit-1-f.v3.blend`. Run the same renderer with `--version v3` and a separate output folder. Inspect the face at 56 px and 38 px before adjusting the rim width or easing the reflection.

The equivalent After Effects v3 proof uses the same F outline, masked vector reflections and stock Turbulent Displace and Gaussian Blur. In `outputs/text-production/slot-digit-1-f-v3/ae/slot-digit-1-f-ae.v3.aep`, open **F Wide - Preview**. Use **SHAPE CONTROLS** in **F Wide - Native After Effects** to edit depth and rim. Use **F Wide - Reflected Gold Face** to edit the reflections. Rebuild by opening a fresh copy of `slot-one-shape-review.v1.aep` named `slot-digit-1-f-ae.v3.aep`, creating `render` beside it, and running `scripts/ae/build-slot-one-f-wide.jsx`. The comparison PNG and MP4 in the v3 output folder show the wider Blender and After Effects treatments at matched display height.

### F with angle-linked gold reflections

The tilt v2 proof is in `outputs/text-production/slot-digit-1-f-tilt-v2/`. Open **F Tilt - Preview** to see the shot. In **F Tilt - Transparent**, use **GOLD MATERIAL CONTROLS** to adjust how far the reflections move with the turn, the strength of fine gloss variation, and the sidewall highlight. A grayscale Fractal Noise matte modulates the front highlights. The sidewall has a separate narrow reflection. This adapts the video's separate gloss and reflection controls to the layered AE setup. [Bucha's gold lettering walkthrough](https://www.youtube.com/watch?v=nsYUwS_2g6Q&t=165s)

Keep the finish and turning comp on the same timebase. Rebuild the proof from a copy of `slot-digit-1-f-tilt.v1.aep` named `slot-digit-1-f-tilt.v2.aep`, with a `render` folder beside the AEP. Run `scripts/ae/refine-slot-one-f-gold.jsx`. Compare v1 and v2 at the same frames and check the bright areas at the intended display size. The v2 render has the same per-frame alpha as v1 and matching first and last frames.

The mirror-gold tilt v3 proof uses a sharper white reflection, a dark reflected band, and a bright yellow return. **Edge glints** under **GOLD MATERIAL CONTROLS** sets the intensity of the brief flares at the shoulder and foot. To rebuild it, open a copy of tilt v2 named `slot-digit-1-f-tilt.v3.aep`, create `render` beside it, and run `scripts/ae/refine-slot-one-f-mirror.jsx`. The v2-to-v3 comparison in `outputs/text-production/slot-digit-1-f-tilt-v3/` uses the same pose, alpha and timing for both gold finishes.

For a hero title, render the Blender beauty with face and rim mattes and the glossy contribution. In After Effects, use the mattes to keep bloom and short glints on the brightest parts of the rim while preserving the broad gold face. Keep the idle version available for small counters. The Blender+AE composite is a future option. [Cycles render passes](https://docs.blender.org/manual/en/5.0/render/layers/passes.html)

When the camera rotates and the work needs to stay inside After Effects, Adobe's Advanced 3D renderer can extrude shape layers and apply materials. Review its lighting in the target shot before using the same settings for a batch. [Adobe’s extrusion and material settings](https://helpx.adobe.com/after-effects/desktop/work-with-3d-composition/extruding-text-and-shape-layers/extruding-text-shapes.html)

### F-family mirror-gold numerals

The 0–9 set is in `outputs/text-production/slot-digits-f-gold-v1/`. It carries over the approved After Effects render and flares for **1**. The nine new outlines use the same broad front, warm cast-metal depth, dark keyline and sharp reflections, with a shared turn and two short bursts of light.

- Edit the outlines and two light origins in [slot-digit-f-outlines.cjs](../tools/slotfx/slot-digit-f-outlines.cjs). The first contour is the exterior and later contours are cutouts. The coordinates use the same 640 px design space as F. Check the open gaps in 3 and 5 and the counters of 4, 6, 8 and 9 at rest and at maximum tilt.
- Adjust the shared poses, front reflection and sidewall in [render-slot-digits-f-gold.cjs](../tools/slotfx/render-slot-digits-f-gold.cjs). The [flare renderer](../tools/slotfx/render-slot-one-f-flare.cjs) sets the two peaks and each spark's flight and decay. Keep the first and last pose identical for clean loops. Use the static set to check the forms at 56 px before exporting a new version.
- Static output includes individual transparent PNGs and a 2560 × 1024 transparent WebP atlas with JSON cell coordinates. The motion export contains 72 alpha WebPs per digit at 720 × 720 and 30 fps. Use the MP4 for review. Keep the atlas and JSON together and give any game-bound revisions new versioned filenames.

Rebuild a batch from the repository root. Point `$one` to the approved 72-frame RGBA render and use a fresh output folder for each revision.

```powershell
$one = 'outputs/text-production/slot-digit-1-f-tilt-v4/render'
$batch = 'outputs/text-production/slot-digits-f-gold-next'
node tools/slotfx/render-slot-digits-f-gold.cjs $one "$batch/source" stills
node tools/slotfx/render-slot-digits-f-gold.cjs $one "$batch/motion" motion
```

## After Effects production

The stock-effects **Gold Slot Text** sample is in `outputs/after-effects/slot-gold-native-v1/`. The one-second comp is 640 × 640 at 30 fps. It uses Georgia Bold, linked text layers, alpha track mattes, Gradient Ramp and Gaussian Blur. The contour and offset text layers supply the bezel and depth, while one moving masked ribbon supplies the sweep.

- Open `slot-gold-native-v1.aep`. In **Gold Slot Text**, edit the **TEXT INPUT** layer and use **SHAPE CONTROLS** for the rim, keyline, depth and metal colors. The input layer’s visibility can be enabled while typing and turned off before export. In **Gold Face Finish**, **COLOR AND SWEEP CONTROLS** holds face colors and the sweep’s intensity and keyframes. **Preview on Navy** is the viewing comp.
- To create a reusable copy, save the AEP under a new name for another look. Duplicate **Gold Slot Text** for another string with the same finish. Duplicate **Gold Face Finish** and replace its layer source in the duplicate title when a variant needs its own colors or timing. Review bevels and counters after changing the copy or font.
- Rebuild in an empty AE project with **File > Scripts > Run Script File** and `scripts/ae/build-slot-gold-native.jsx`. Save and reopen the new AEP so its JavaScript expression engine takes effect. For a PNG sequence, create an empty `render` folder beside the AEP and run `scripts/ae/render-slot-gold-native-frames.jsx` from the saved project. The render script exports the **Gold Slot Text** comp with alpha. Use the matching versioned WebP still and `shine.v1` sequence for review and the MP4 for playback on a navy background.

1. Set up one `TEXT_MASTER` comp per look with one live `TEXT_INPUT` and a shared `LOOK` control layer. Link the copy of the face, keyline, edge and offset depth layers to that input. Expose palette, outline width, depth offset, sweep amount, sweep duration and start time. Keep the comp bounds roomy enough for the longest approved copy and use a consistent baseline or center anchor per family.
2. Build the stack from the back forward. Use a dark offset depth, then a narrow metallic perimeter, then a dark separator and the brighter face. Apply an angled gradient to the face and use a face alpha matte for the sweep. AE includes CC Light Sweep if a stock effect suits the shot. Keep an idle frame and a readable hold when the sweep ends. [Adobe’s generate effects list](https://helpx.adobe.com/after-effects/desktop/apply-effects-and-animation-presets/list-of-effects/generate-effects.html)
3. For rendered 3D, import the RGBA PNG sequence, keep its source fps and interpret alpha as **Straight – Unmatted** when that matches the render. For a hero shot, match the camera first and apply bloom and any travel or impact in the wrapper comp. Use 16 bpc for gradient work and confirm that the web export matches the intended sRGB appearance. [Adobe’s footage and alpha guidance](https://helpx.adobe.com/after-effects/desktop/work-with-footage-items/import-and-interpret-footage-items/importing-interpreting-footage-items.html)
4. List approved copy and locale, style, target size, pivot, durations and revision in a batch sheet. Use one wrapper comp per approved string with instance controls for the copy where possible. Queue the wrappers as RGBA PNG sequences. Encode alpha WebP frames or pack a Pixi atlas with a stable frame order and pivot. For long phrases, review line breaks and spacing in each locale before the batch renders.

## Chance reward amounts

The owner approved the current Chance reward numerals and plus sign on 2026-12-03. This approval covers +20, +30 and +50, including the count-up, three flashes and landing on the sound cue. [Game text inventory](game-text-inventory.md)

Battle composes the gold amount from `chance-gold-glyphs.v1.webp` over the active card’s six-second background in `public/videos/points-gain-mp4/`. All rarities share the motion in [chanceGoldMotion.ts](../components/battle/chanceGoldMotion.ts). The amount (+20, +30 or +50) and background are inputs to the same renderer.

Use the approved R1 timing as the baseline for SR, SSR and UR. The blur-assisted count runs from 0.49 to 1.04 seconds. The three echo flashes peak at about 1.21, 1.37 and 1.54 seconds, with the largest push on the third. The last push continues until 1.97 seconds. The amount then eases back to the center and levels out at the 2.16-second impact in `points-gained.mp3`. The settled gold face keeps its moving highlight.

For a new card, add its background under the configured card name and test each amount on [the Chance reward preview](/chance-points-preview). Choose the card and amount, then use **音付きで再生** to verify the landing against the impact. Check readability on each background, especially during the crop at maximum scale and after the return. Change the shared timing in the renderer when revising the motion for the whole family. Keep one versioned atlas and export MP4s as review copies when needed.

## Revision and game handoff

1. Record the source path, font and license, preset, text or glyph set, render size, advance/pivot, frame count and target screen for each approved version. Keep Blender and After Effects masters, PNG originals and any third-party projects in the shared source drive. Version both the render and its parent master whenever a change affects the output.
2. Review the still at presentation and small sizes. Check the bright face on light backgrounds and the shadow on dark ones, inspect alpha for fringes, and check `0`, `6`, `8`, `9`, `+` and tightly spaced pairs. For motion, step through the first, peak and last frames, check cuts and loop seams, and confirm that the moving highlight leaves the silhouette readable.
3. After art approval, publish a new versioned filename under `public/images/battle-assets/slotfx/`. The existing [`SlotGlyphs`](../components/battle/slotfx/SlotGlyphs.tsx) consumes `slotGlyphAtlas.json` with all classic tones sharing a grid. Route a gold-only revision through its matching metrics or regenerate the full tone family on the new grid. Update the image and JSON references together because production assets use long-lived immutable caching. Use the existing shine or a baked WebP sequence for each instance according to the intended motion. Keep a still available for reduced-motion presentation.
4. Check the actual round intro and a changing multi-digit telop in the canonical preview, then check iPhone Safari. Look for baseline shifts, clipped bevels, neighboring cells bleeding into a glyph, and a hitch on first playback. Check the sequence on device and use alpha WebP frames or an atlas for transparent motion. Record the approved version and its validation in the handoff.

The Blender sample was checked on dark navy and a light neutral, including 32 px pairs. The full 11-glyph draft atlas rendered with clear cell margins, and the 24-frame sweep has identical first and last frames and fixed alpha. Review the small gaps created where the projected sides meet the curled terminals of the draft `6` and `9` before approving the set. The stock-effects After Effects variant was opened and rendered in After Effects 2026, with alpha checked across all 30 frames and matching first and last frames. Game adoption and iPhone Safari playback are pending for both versions.
