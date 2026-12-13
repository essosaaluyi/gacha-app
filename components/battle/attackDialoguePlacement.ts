type Box = { x: number; y: number; width: number; height: number };

const slotSelector = ".battle-spawn-character-slot:not(.battle-spawn-fx-probe)";

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max));
}

// Read coarse alpha so transparent padding around a fighter does not take up
// space in the placement calculation. Scene video and Rigby can use the fallback.
function opaqueBounds(art: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement) {
  const sample = document.createElement("canvas");
  sample.width = sample.height = 48;
  const context = sample.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  try {
    context.drawImage(art, 0, 0, 48, 48);
    const { data } = context.getImageData(0, 0, 48, 48);
    let x0 = 48, y0 = 48, x1 = -1, y1 = -1;
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 48; x++) {
        if (data[(y * 48 + x) * 4 + 3] < 80) continue;
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
    return x1 < 0 ? null : { x: x0 / 48, y: y0 / 48, width: (x1 - x0 + 1) / 48, height: (y1 - y0 + 1) / 48 };
  } catch {
    return null;
  }
}

function overlap(a: Box, b: Box) {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return Math.max(0, width) * Math.max(0, height);
}

export function dialoguePlacement(screen: HTMLElement, panel: HTMLElement, side: "player" | "enemy", stacked: boolean) {
  const field = screen.getBoundingClientRect();
  if (!field.width || !field.height) return null;
  const width = screen.clientWidth, height = screen.clientHeight;
  const scaleX = width / field.width, scaleY = height / field.height;
  const toField = (node: Element): Box => {
    const rect = node.getBoundingClientRect();
    return { x: (rect.left - field.left) * scaleX, y: (rect.top - field.top) * scaleY,
      width: rect.width * scaleX, height: rect.height * scaleY };
  };

  const actor = (kind: "player" | "enemy") => {
    const slot = screen.querySelector(`.battle-spawn-actor-${kind} ${slotSelector}`);
    if (!slot) return null;
    const region = toField(slot);
    const art = slot.querySelector<HTMLImageElement | HTMLVideoElement | HTMLCanvasElement>(
      "img.battle-spawn-character, video.battle-spawn-character, canvas.battle-spawn-character",
    );
    const alpha = art && opaqueBounds(art);
    if (!art || !alpha) {
      return { x: region.x + region.width * .24, y: region.y + region.height * .18,
        width: region.width * .52, height: region.height * .65 };
    }

    const box = toField(art);
    const [sourceWidth, sourceHeight] = art instanceof HTMLImageElement ? [art.naturalWidth, art.naturalHeight]
      : art instanceof HTMLVideoElement ? [art.videoWidth, art.videoHeight] : [art.width, art.height];
    const fit = getComputedStyle(art);
    const scale = fit.objectFit === "cover" ? Math.max(box.width / sourceWidth, box.height / sourceHeight)
      : Math.min(box.width / sourceWidth, box.height / sourceHeight);
    const artWidth = fit.objectFit === "fill" ? box.width : sourceWidth * scale;
    const artHeight = fit.objectFit === "fill" ? box.height : sourceHeight * scale;
    const [objectX, objectY] = fit.objectPosition.split(" ").map((value) => Number.parseFloat(value) / 100);
    const left = box.x + (box.width - artWidth) * (Number.isFinite(objectX) ? objectX : .5);
    const top = box.y + (box.height - artHeight) * (Number.isFinite(objectY) ? objectY : 0);
    return { x: left + artWidth * alpha.x, y: top + artHeight * alpha.y,
      width: artWidth * alpha.width, height: artHeight * alpha.height };
  };

  const player = actor("player"), enemy = actor("enemy");
  const speaker = (side === "player" ? player : enemy) ?? {
    x: width * (side === "player" ? .12 : .67), y: height * (side === "player" ? .48 : .27), width: width * .2, height: height * .3,
  };
  const counter = screen.querySelector(':scope > [role="img"][data-state]');
  const obstacles = [player, enemy, counter ? toField(counter) : null].filter((box): box is Box => box !== null);
  const w = panel.offsetWidth, h = panel.offsetHeight;
  const playerSide = side === "player";
  const anchorX = speaker.x + speaker.width * (playerSide ? .56 : .48);
  const anchorY = speaker.y + Math.min(speaker.height * .22, 52);
  const margin = 21;
  const laneMin = playerSide ? margin : width / 2 + 10;
  const laneMax = (playerSide ? width / 2 - 10 : width - margin) - w;
  const speakerGap = 28;
  const preferredY = speaker.y - h - speakerGap - (stacked ? h + 12 : 0);
  const xChoices = [anchorX - w * .5, laneMin, laneMax];
  const yChoices = [preferredY, anchorY - h * .5, speaker.y + speaker.height + speakerGap, margin];

  let best = { x: laneMin, y: margin, score: Infinity };
  for (const left of xChoices) {
    for (const top of yChoices) {
      const x = clamp(left, laneMin, laneMax), y = clamp(top, margin, height - h - margin);
      const box = { x: x - 5, y: y - 5, width: w + 10, height: h + 10 };
      const collision = obstacles.reduce((sum, obstacle) => sum + overlap(box, obstacle), 0);
      const score = collision * 8 + Math.abs(x + w * .5 - anchorX) + Math.abs(y - preferredY) * 1.4;
      if (score < best.score) best = { x, y, score };
    }
  }

  const tailInset = Math.min(38, w / 2);
  const tailX = clamp(anchorX - best.x, tailInset, w - tailInset);
  const pointsDown = anchorY >= best.y + h / 2;
  const tailY = pointsDown ? h : 0;
  const edgeY = best.y + tailY;
  const visibleGap = pointsDown ? speaker.y - edgeY : edgeY - (speaker.y + speaker.height);
  const verticalDistance = Math.abs(anchorY - edgeY);
  const tailLength = clamp((visibleGap > 0 ? visibleGap : verticalDistance) - 3, 22, 33);
  const tailSkew = clamp(Math.atan2(anchorX - (best.x + tailX), verticalDistance), -.7, .7);
  return { x: best.x, y: best.y, tailX, tailY, tailLength, tailDirection: pointsDown ? 1 : -1, tailSkew };
}
