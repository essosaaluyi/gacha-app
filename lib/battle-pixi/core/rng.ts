// Shared randomness for every battle lottery.
//
// Each lottery takes an `Rng` instead of calling Math.random itself, so a turn
// can be replayed from a seed (bug reports, headless simulations) and a test
// can feed a fixed sequence. In the game nothing changes: `defaultRng` is
// Math.random.

/** Returns a number in [0, 1). */
export type Rng = () => number;

/**
 * Seeded generator (mulberry32). The same seed always yields the same
 * sequence. Fast and well distributed enough for game odds; not for security.
 */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The game's default: Math.random. Looked up on every call rather than
 * captured once, so a headless tool that seeds Math.random before running the
 * app's code still controls every lottery.
 */
export const defaultRng: Rng = () => Math.random();

/**
 * Weighted pick. An item is chosen when `r < cumulative weight`, so an item
 * of weight 0 can never be chosen, even when the roll is exactly 0. Falls
 * back to the last item only if rounding leaves the roll past the total.
 */
export function pickWeighted<T extends { weight: number }>(
  items: readonly T[],
  rng: Rng = defaultRng
): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  const roll = rng() * total;
  let cumulative = 0;

  for (const item of items) {
    cumulative += item.weight;
    if (roll < cumulative) return item;
  }

  return items[items.length - 1];
}

/** Fisher–Yates: every order is equally likely. Returns a new array. */
export function shuffle<T>(items: readonly T[], rng: Rng = defaultRng): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(rng() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

/** True with probability p (0..1). */
export function chance(p: number, rng: Rng = defaultRng): boolean {
  return rng() < p;
}

/** Uniform integer in [0, count). */
export function pickIndex(count: number, rng: Rng = defaultRng): number {
  return Math.floor(rng() * count);
}
