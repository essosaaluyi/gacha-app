import mount from "./orbit-draw.json";

// The 42 lens outlines were projected through the same camera as the inclined
// socket. On a tilted dial a screen-space circle misses the far row of LEDs.
let lenses: Path2D[] | undefined;
export function paintDrawMeter(ctx: CanvasRenderingContext2D, level: number) {
  lenses ??= mount.marks.map(points => {
    const path = new Path2D();
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i] - mount.center[0] + 128;
      const y = points[i + 1] - mount.center[1] + 128;
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    path.closePath();
    return path;
  });
  const lit = Math.round(lenses.length * level);
  ctx.save();
  ctx.shadowColor = "#ffae47";
  lenses.forEach((lens, index) => {
    ctx.fillStyle = index < lit ? "#ffde7b" : "#213b49";
    ctx.shadowBlur = index < lit ? 7 : 0;
    ctx.fill(lens);
  });
  ctx.restore();
}
