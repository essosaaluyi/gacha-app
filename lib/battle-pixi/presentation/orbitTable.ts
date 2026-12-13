// Pixi owns the clock, hand and input gates. A late-mounted table (e.g. on
// resume) receives the last frame including any previously settled cards.
export const ORBIT_DEAL_MS = 2200;
export const ORBIT_FLIP_MS = 360;
export const orbitFeedEnd = (index: number) => 1240 + index * 290;

export type OrbitFrame = {
  elapsed: number;
  cards: ({ symbol: string; time: number } | null)[];
  queued: Set<number>;
};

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
  const state: OrbitFrame = { elapsed: -1, cards: [null, null, null], queued: new Set() };
  const refresh = () => viewers.forEach(paint => paint(state));
  function reset() {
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
