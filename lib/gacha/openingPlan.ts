// What the gacha opening shows for a set of pulled cards.
//
// The pull is already decided when this runs: nothing here changes a result.
// revealLogic.ts still picks one of the five original films with the odds from
// the settings table. The opening is now drawn live, but it keeps that film's
// length, the moments its colour changes, and its sound.

/** 0 blue, 1 gold, 2 green, 3 red, 4 rainbow */
export type SealColour = 0 | 1 | 2 | 3 | 4;

export type OpeningFilm = {
  /** The original film. Only its sound is played. */
  sound: string;
  /** Seconds at which the colour rises. It is blue from the start until then. */
  changes: readonly { at: number; colour: SealColour }[];
  /** The pack is back in front of the player. */
  land: number;
  /** The film's length; the pack opens here. */
  end: number;
  /** The world stops in negative on three beats of the sound, cracks, and shatters at the last change. */
  stop: { at: number; hits: readonly number[]; crack: number } | null;
};

/** Measured on the sound and the pictures of the original films. */
export const OPENING_FILMS = {
  "/videos/standard.v2.mp4": {
    changes: [{ at: 14.95, colour: 1 }], land: 16.5, end: 21.88, stop: null,
  },
  "/videos/standard2.v2.mp4": {
    changes: [{ at: 13.87, colour: 1 }, { at: 18.07, colour: 2 }], land: 19.55, end: 21.88, stop: null,
  },
  "/videos/SSR.v2.mp4": {
    changes: [{ at: 13.05, colour: 1 }, { at: 16.26, colour: 2 }, { at: 19.88, colour: 3 }], land: 21.4, end: 24.33, stop: null,
  },
  "/videos/gacha-reveal-UR1.v2.mp4": {
    changes: [{ at: 9.73, colour: 1 }, { at: 12.6, colour: 2 }, { at: 14.9, colour: 3 }, { at: 17.98, colour: 4 }], land: 19.64, end: 21.88, stop: null,
  },
  "/videos/gacha-reveal-UR2.v2.mp4": {
    changes: [{ at: 13.84, colour: 1 }, { at: 20.47, colour: 4 }], land: 22.2, end: 25,
    stop: { at: 17.77, hits: [17.77, 17.92, 18.05], crack: 19.75 },
  },
} as const satisfies Record<string, Omit<OpeningFilm, "sound">>;

export type OpeningPlan = {
  film: OpeningFilm;
  /** Seconds into the opening at which the freeze film cuts in. */
  freezeAt: number | null;
};

type PulledCard = { rarity: string };

const RARITY_ORDER = ["R", "SR", "SSR", "UR"];
const rank = (card: PulledCard) => RARITY_ORDER.indexOf(card.rarity);

export function filmFor(video: string): OpeningFilm {
  const known = video in OPENING_FILMS ? (video as keyof typeof OPENING_FILMS) : "/videos/standard.v2.mp4";
  return { sound: known, ...OPENING_FILMS[known] };
}

/** The colour the player is left with when the pack opens. */
export const finalColour = (plan: OpeningPlan): SealColour =>
  plan.freezeAt !== null ? 4 : plan.film.changes[plan.film.changes.length - 1].colour;

/** The freeze rule is the original one: only with a UR, at any moment from 6 to 16 seconds. */
export function planOpening(
  cards: readonly PulledCard[],
  options: { video: string; freezeChance: number; random?: () => number },
): OpeningPlan {
  const random = options.random ?? Math.random;
  const freezes = cards.some((card) => card.rarity === "UR") && random() * 100 < options.freezeChance;
  return { film: filmFor(options.video), freezeAt: freezes ? 6 + random() * 10 : null };
}

/** Same cards, with the best one shown last. Pull order is kept everywhere else. */
export function bestCardLast<T extends PulledCard>(cards: readonly T[]): T[] {
  if (cards.length < 2) return [...cards];
  let best = 0;
  cards.forEach((card, index) => {
    if (rank(card) >= rank(cards[best])) best = index;
  });
  return [...cards.filter((_, index) => index !== best), cards[best]];
}
