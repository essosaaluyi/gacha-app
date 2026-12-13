import type { ReelTrace } from "./reelTracePaths";

// Pixi owns the clock, hand and input gates. A late-mounted table (e.g. on
// resume) receives the last frame including any previously settled cards.
export const ORBIT_DEAL_MS = 2200;
export const ORBIT_FLIP_MS = 360;
export const ORBIT_LOWER_MS = 240;
export const ORBIT_RETRACT_MS = 280;
export const ORBIT_RETURN_MS = ORBIT_FLIP_MS + ORBIT_LOWER_MS + ORBIT_RETRACT_MS;
export const orbitFeedEnd = (index: number) => 1240 + index * 290;

export const orbitCenters = [-1.91, 0, 1.91];
export const orbitGlass = { x: 2.674, y: .949 };
export const orbitFootprints = orbitCenters.map(x => ({
  leftU: .5 + (x - .59) / (2 * orbitGlass.x), rightU: .5 + (x + .59) / (2 * orbitGlass.x),
  topV: .5 - .87 / (2 * orbitGlass.y), bottomV: .5 + .87 / (2 * orbitGlass.y),
}));

export function orbitReel(index: number, initial: number) {
  const speed = .0065 + index * .00048;
  const stop = orbitFeedEnd(index) - 425;
  const brake = stop - 365;
  const start = initial + speed * brake;
  return { speed, stop, brake, start, goal: Math.ceil(start + 1) };
}

export type OrbitFrame = {
  elapsed: number;
  cards: ({ symbol: string; time: number } | null)[];
  queued: Set<number>;
  returning: { faces: string[]; elapsed: number } | null;
  reelStarts: number[] | null;
  flash: { traces: ReelTrace[]; progress: number; intensity: number } | null;
};

export const idleOrbitFrame = (): OrbitFrame => ({
  elapsed: -1, cards: [null, null, null], queued: new Set(), returning: null, reelStarts: null, flash: null,
});

type Paint = (state: OrbitFrame) => void;
const viewers = new Set<Paint>();
let table: ReturnType<typeof createOrbitTable> | undefined;

export function observeOrbitTable(paint: Paint) {
  viewers.add(paint);
  table?.refresh();
  return () => { viewers.delete(paint); };
}

export function pickOrbitLane(index: number) {
  table?.pick(index);
}

export function createOrbitTable(pick: (index: number) => void) {
  const state = idleOrbitFrame();
  const refresh = () => viewers.forEach(paint => paint(state));
  function reset(collect = false) {
    // Snapshot only the visible artwork. The new hand owns all inputs and
    // results, while the stopped wheels keep their exact mechanical phase.
    const faces = collect ? state.cards.flatMap(card => card ? [card.symbol] : []) : [];
    state.returning = faces.length === 3 ? { faces, elapsed: 0 } : null;
    // The six-symbol strip and its 3.4:1 drive both repeat after five turns.
    state.reelStarts = state.returning
      ? faces.map((_, i) => orbitReel(i, state.reelStarts?.[i] ?? i).goal % 30)
      : null;
    state.flash = null;
    state.elapsed = -1;
    state.cards.fill(null);
    state.queued.clear();
    refresh();
  }
  const owner = {
    state, refresh, reset, pick,
    dispose() {
      if (table === owner) {
        table = undefined;
        reset();
      }
    },
  };
  table = owner;
  refresh();
  return owner;
}
