// Full-HD still of the battle screen with an ally summoned, for Blender layout work
// (docs/spotlight-arm-3d-spec.md). Drives a headless Edge over the DevTools protocol against the
// shared dev server (it must already be running on :3000); it does not start a server.
// Usage: node tools/blender/capture_battle_still.mjs <out.png> [ally=R1] [enemy=1]

import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [out, ally = "R1", enemy = "1"] = process.argv.slice(2);
if (!out) throw new Error("usage: capture_battle_still.mjs <out.png> [ally] [enemy]");
const W = 1920, H = 1080, PORT = 9333;
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const edge = spawn(EDGE, [
  "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "edge-cap-"))}`,
  `--window-size=${W},${H}`, "--mute-audio", "--no-first-run", "--enable-unsafe-swiftshader", "about:blank",
], { stdio: "ignore" });

try {
  let targets;
  for (let i = 0; i < 40 && !targets; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); } catch { await sleep(250); }
  }
  const page = targets.find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  const mouse = (type, x, y, buttons = 0) => send("Input.dispatchMouseEvent",
    { type, x, y, button: type === "mouseMoved" && !buttons ? "none" : "left", buttons, clickCount: 1, pointerType: "mouse" });
  const click = async (x, y) => { await mouse("mouseMoved", x, y); await mouse("mousePressed", x, y, 1); await mouse("mouseReleased", x, y); };
  const shot = async (path) => writeFileSync(path, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));

  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `http://127.0.0.1:3000/battle?start=summon&ally=${ally}&enemy=${enemy}` });
  await sleep(9000);
  await click(960, 516);                     // BATTLE START
  await sleep(11000);
  await mouse("mouseMoved", 1392, 936);      // drag the first hand card onto the player-card slot
  await mouse("mousePressed", 1392, 936, 1);
  for (let k = 1; k <= 12; k++) await mouse("mouseMoved", 1392 + (173 - 1392) * k / 12, 936 + (360 - 936) * k / 12, 1);
  await mouse("mouseReleased", 173, 360);
  await sleep(2500);
  await click(984, 727);                     // Yes
  await sleep(12000);
  await shot(out);
  console.log(out);
  ws.close();
} finally {
  edge.kill();
}
