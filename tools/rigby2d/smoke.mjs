import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { copyFile, mkdir } from "node:fs/promises";
import { createInterface } from "node:readline";
import { resolve } from "node:path";

const workspace = resolve("outputs/rigby2d");
const upstream = resolve(process.env.LOCALAPPDATA, "GachaBattle/Rigby2D/v0.6.2/source");
const trial = resolve(workspace, "smoke");
const project = resolve(trial, "mammoth.rigby");
await mkdir(trial, { recursive: true });
await copyFile(resolve(upstream, "branding/mammoth/mammoth.rigby"), project);

const server = spawn(process.execPath, [
  resolve(upstream, "src/mcp/server.js"),
  "--root", workspace,
], { stdio: ["pipe", "pipe", "inherit"] });
const pending = new Map();
let nextId = 0;

createInterface({ input: server.stdout }).on("line", (line) => {
  const response = JSON.parse(line);
  pending.get(response.id)?.(response);
});

function request(method, params) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out: ${method}`)), 45_000);
    pending.set(id, ({ error, result }) => {
      clearTimeout(timer);
      pending.delete(id);
      if (error || result?.isError) reject(new Error(JSON.stringify(error ?? result)));
      else resolve(result);
    });
    server.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}

async function call(name, params) {
  return request("tools/call", { name, arguments: { path: project, ...params } });
}

try {
  const info = await request("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "gacha-rigby-smoke", version: "1" },
  });
  server.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  const { tools } = await request("tools/list", {});
  console.log(info.serverInfo, tools.length + " tools");
  await call("inspect_project");
  await call("add_bone", { name: "gacha_smoke", parent: "root", length: 28 });
  await call("add_animation", { name: "gacha_smoke" });
  await call("set_bone_key", {
    animation: "gacha_smoke", bone: "gacha_smoke", channel: "rotate", time: 1, value: 24,
  });
  const pose = await call("sample_pose", { animation: "gacha_smoke", time: 0.5 });
  assert.match(JSON.stringify(pose), /gacha_smoke/);
  const validation = await call("validate_project");
  console.log("Mammoth annotated, sampled, and validated", validation.structuredContent ?? validation.content);
} finally {
  server.stdin.end();
}
