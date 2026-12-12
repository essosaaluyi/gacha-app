import { enemyCardFrontImage, playerCardFrontImage } from "@/lib/cards/cardAssets";
import { ENEMY_DISPLAY_NAMES, PLAYER_DISPLAY_NAMES } from "@/lib/battle-pixi/config/characterNames";

export type PortraitBox = readonly [x: number, y: number, width: number, height: number];

export type PreviewFighter = {
  id: string;
  name: string;
  portrait: string;
  card: string;
  /** Position and dimensions of the portrait in the 1920 × 1080 composition. */
  box: PortraitBox;
};

const portraitRoot = "/images/battle-assets/destiny-title";

// Add a row when a title portrait is ready. Keep the eyes and mouth clear of the VS.
const playerFraming = {
  R1: [-45, 136, 742, 742],
  R2: [-257, 105, 1504, 846],
  R3: [-428, -247, 4475, 2517],
  R4: [-450, 110, 1840, 1036],
  SR1: [-736, -20, 1984, 1116],
  SR2: [-220, 144, 1390, 782],
  SR3: [-792, 210, 2300, 1294],
  SR4: [-209, 142, 1390, 782],
  SSR1: [-397, -143, 1792, 1008],
} as const;

const playerPortraitVersions: Record<string, number> = {
  R1: 3,
  R2: 2,
  R4: 2,
  SR2: 2,
  SR3: 2,
  SR4: 2,
};

export const players: PreviewFighter[] = Object.entries(playerFraming).map(([id, box]) => ({
  id,
  box,
  name: PLAYER_DISPLAY_NAMES[id],
  portrait: `${portraitRoot}/${id.toLowerCase()}.v${playerPortraitVersions[id] ?? 1}.webp`,
  card: playerCardFrontImage(id),
}));

export const enemies: PreviewFighter[] = [
  {
    id: "NME1",
    name: ENEMY_DISPLAY_NAMES[1],
    box: [930, -66, 1152, 1152],
    portrait: `${portraitRoot}/nme1.v2.webp`,
    card: enemyCardFrontImage(1),
  },
];
