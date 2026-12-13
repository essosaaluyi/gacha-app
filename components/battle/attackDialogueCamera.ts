type Box = { x: number; y: number; width: number; height: number };
type DialogueFraming = { scale: number; x: number; y: number };

const slotSelector = ".battle-spawn-character-slot:not(.battle-spawn-fx-probe)";
const cameraLayers = [".battle-background-layer", ".battle-spawn-scene"] as const;
const wideFrame: DialogueFraming = { scale: 1, x: 0, y: 0 };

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

function speakerBounds(scene: HTMLElement, slot: Element): Box {
  const field = scene.getBoundingClientRect();
  const width = scene.clientWidth, height = scene.clientHeight;
  const scaleX = width / field.width, scaleY = height / field.height;
  const toField = (node: Element): Box => {
    const rect = node.getBoundingClientRect();
    return { x: (rect.left - field.left) * scaleX, y: (rect.top - field.top) * scaleY,
      width: rect.width * scaleX, height: rect.height * scaleY };
  };

  const art = slot.querySelector<HTMLImageElement | HTMLVideoElement | HTMLCanvasElement>(
    "img.battle-spawn-character, video.battle-spawn-character, canvas.battle-spawn-character",
  );
  const alpha = art && opaqueBounds(art);
  const [sourceWidth, sourceHeight] = art instanceof HTMLImageElement ? [art.naturalWidth, art.naturalHeight]
    : art instanceof HTMLVideoElement ? [art.videoWidth, art.videoHeight] : [art?.width, art?.height];
  if (!art || !alpha || !sourceWidth || !sourceHeight) {
    const region = toField(slot);
    return { x: region.x + region.width * .24, y: region.y + region.height * .18,
      width: region.width * .52, height: region.height * .65 };
  }

  const box = toField(art);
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
}

export function frameDialogueSpeaker(screen: HTMLElement, side: "player" | "enemy"): DialogueFraming | null {
  const scene = screen.querySelector<HTMLElement>(cameraLayers[1]);
  const slot = scene?.querySelector(`.battle-spawn-actor-${side} ${slotSelector}`);
  if (!scene || !slot || !scene.clientWidth || !scene.clientHeight) return null;

  const { clientWidth: width, clientHeight: height } = scene;
  const speaker = speakerBounds(scene, slot);
  const player = side === "player";
  const scale = player ? 1.62 : 2.08;
  const headX = speaker.x + speaker.width * (player ? .56 : .44);
  const headY = speaker.y + Math.min(speaker.height * (player ? .17 : .19), height * .12);

  // Compose the upper body in the top half and leave room for a lower subtitle.
  // Limit the pan to the part of the field the battle camera can actually see.
  return {
    scale,
    x: clamp(width * .5 - headX * scale, width * (1 - scale), 0),
    y: clamp(height * .36 - headY * scale, height * (1 - scale), 0),
  };
}

export function createDialogueCamera(screen: HTMLElement) {
  let frame = 0;
  let current = wideFrame;
  const moved = new Set<HTMLElement>();

  function reset() {
    window.cancelAnimationFrame(frame);
    for (const layer of moved) {
      layer.style.removeProperty("scale");
      layer.style.removeProperty("translate");
    }
    moved.clear();
    current = wideFrame;
  }

  function move(framing: DialogueFraming | null, onArrival?: () => void) {
    window.cancelAnimationFrame(frame);
    if (!framing && moved.size === 0) return;
    const layers = cameraLayers.flatMap((selector) => {
      const layer = screen.querySelector<HTMLElement>(selector);
      if (!layer) return [];
      const [ox, oy] = getComputedStyle(layer).transformOrigin.split(" ").map(parseFloat);
      return [{ layer, ox, oy }];
    });
    const from = current;
    const target = framing ?? wideFrame;
    const duration = framing ? 390 : 340;
    const started = performance.now();
    const lerp = (a: number, b: number, amount: number) => a + (b - a) * amount;

    function tick(now: number) {
      const t = clamp((now - started) / duration, 0, 1);
      const eased = framing ? 1 - (1 - t) ** 3 : t * t * (3 - 2 * t);
      const scale = lerp(from.scale, target.scale, eased);
      const x = lerp(from.x, target.x, eased);
      const y = lerp(from.y, target.y, eased);
      current = { scale, x, y };

      // Individual transforms preserve the existing field sway. The subtitle
      // and cabinet controls are outside these layers and stay in place.
      for (const { layer, ox, oy } of layers) {
        layer.style.scale = String(scale);
        layer.style.translate = `${x + (scale - 1) * ox}px ${y + (scale - 1) * oy}px`;
        moved.add(layer);
      }
      if (t < 1) frame = window.requestAnimationFrame(tick);
      else if (framing) onArrival?.();
      else reset();
    }
    frame = window.requestAnimationFrame(tick);
  }

  return { move, reset };
}
