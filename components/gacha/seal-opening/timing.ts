// One clock for the picture, the sounds and the tests. The gates run on the
// original film's time; "open time" starts when the film is over.
import type { OpeningFilm, OpeningPlan } from "@/lib/gacha/openingPlan";

/** The part every film shares: two spotlights, the machine closing in, contact, blue. */
export const SPOTS = [1.06, 1.56] as const;
export const CLOSE = 3.65;
export const CHARGE = 4.7;
export const CONTACT = 5.28;
export const BURST = 6.14;

export type Blows = readonly [number, number, number, number];
/** Three blows and the break for each gate; the break is a change of colour. */
export function gateBlows(film: OpeningFilm): Blows[] {
  return film.changes.map(({ at }, i) => {
    const before = i ? film.changes[i - 1].at : 0;
    const from = i ? before + Math.min(1.6, (at - before) * 0.55) : BURST;
    // Once the world has stopped nothing can hit the gate any more.
    const until = film.stop && i === film.changes.length - 1 ? film.stop.at : at;
    return [from, from + (until - from) * 0.55, until - Math.min(0.42, (until - from) * 0.22), at];
  });
}

/** From the pack's return to the start of open time after a freeze. */
export const SETTLE = 1.15;
/** After the freeze the pack is already on its way back. */
export const FREEZE_LEAD = 0.12;

export const OPEN = {
  tear: 0.55, torn: 1.05,
  /** Card i leaves the mouth at out + i * outGap and is off the top of the screen rise later. */
  out: 1.2, outGap: 0.13, rise: 0.42,
  /** The empty pack drops away before any card comes back down. */
  drop: 1.95, dropped: 2.42,
  deal: 2.4, dealGap: 0.09, dealFor: 0.55,
  glow: 3.3, gather: 4.15, flip: 4.6, flipFor: 0.55,
} as const;
/** The first card is face up: from here on the cards belong to the player. */
export const LIVE = OPEN.flip + OPEN.flipFor;
export const SLIDE = 0.42;
/** A strong last card waits face down, trembles, then turns. */
export const LAST_WAIT = 1.05;
export const LAST_TURN = 0.45;

/** Seconds of play before open time 0. */
export const openStartsAt = (plan: OpeningPlan) =>
  plan.freezeAt !== null ? plan.freezeAt + FREEZE_LEAD + SETTLE : plan.film.end;

export type Moment = {
  /** Film time. */
  scene: number;
  /** Film time of the drawn world, which stands still during a stop. */
  world: number;
  recovered: boolean;
};

/** Play time to film time. The clock waits at freezeAt while the freeze plays. */
export function momentAt(plan: OpeningPlan, play: number): Moment {
  const { film, freezeAt } = plan;
  if (freezeAt !== null && play > freezeAt) {
    const scene = film.land - FREEZE_LEAD + play - freezeAt;
    return { scene, world: scene, recovered: true };
  }
  const stopped = film.stop && play >= film.stop.at && play < film.changes[film.changes.length - 1].at;
  return { scene: play, world: stopped && film.stop ? film.stop.at : play, recovered: false };
}
