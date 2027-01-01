export const TAU = Math.PI * 2;
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const span = (t: number, from: number, to: number) => clamp01((t - from) / (to - from));
export const mix = (a: number, b: number, u: number) => a + (b - a) * u;
export const smooth = (x: number) => x * x * (3 - 2 * x);
export const outCubic = (x: number) => 1 - (1 - x) ** 3;
export const outQuint = (x: number) => 1 - (1 - x) ** 5;
export const inCubic = (x: number) => x * x * x;
/** 1 at the moment, fading over k seconds; 0 before it. */
export const pulse = (since: number, k: number) => (since < 0 ? 0 : Math.exp(-since / k));
/** Repeatable noise per index. */
export const rand = (i: number) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
