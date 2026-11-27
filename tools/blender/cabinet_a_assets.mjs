import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const root = fileURLToPath(new URL("../../", import.meta.url));
const output = path.resolve(root, process.argv[2] ?? "outputs/cabinet-upgrade/a-v1");
const textures = path.join(output, "textures");
await mkdir(textures, { recursive: true });

const concept = path.join(
  root, "design-ref/cabinet-upgrade/mechanism-tilt-cradle.v11-socket-axis.png",
);
const panels = "design-ref/lower-deck/materials";

const jobs = [
  // The battle image is a replaceable demonstration plate sized to the live aperture.
  sharp(concept).extract({ left: 365, top: 113, width: 896, height: 443 })
    .resize(1250, 618).jpeg({ quality: 96 }).toFile(path.join(textures, "battle-review.jpg")),
  sharp(path.join(root, panels, "A1-left-print-redraw.v1.png"))
    .resize({ width: 1680, withoutEnlargement: true })
    .jpeg({ quality: 94 }).toFile(path.join(textures, "wing-left.jpg")),
  copyFile(
    path.join(root, "design-ref/cabinet-upgrade/cabinet-a-right-wing-art.v1.jpg"),
    path.join(textures, "wing-right.jpg"),
  ),
];
await Promise.all(jobs);
