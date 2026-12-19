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
  R2: [-13, -31, 1987, 1118],
  R3: [-428, -247, 4475, 2517],
  R4: [-770, 0, 1920, 1080],
  SR1: [-736, -20, 1984, 1116],
  SR2: [-510, -218, 1940, 1353],
  SR3: [-676, -46, 2048, 1152],
  SR4: [-548, -63, 2048, 1152],
  SSR1: [-397, -143, 1792, 1008],
  SSR2: [-393, 24, 1620, 912],
  SSR3: [-156, 120, 1280, 720],
  UR1: [-106, -40, 1120, 1142],
  UR2: [-352, 115, 1560, 878],
  UR3: [-84, 0, 1120, 1260],
} as const;

const playerPortraitVersions: Record<string, number> = { R1: 3, UR3: 3 };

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
