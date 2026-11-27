// From the repository root: node tools/serve-local-handoff.mjs [port]
// Each prepared handoff lives in outputs/local-handoff/<name>/.
import { createReadStream } from "node:fs";
import { readdir, realpath, stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const port = Number(process.argv[2] ?? 8765);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid local port.");
const host = "127.0.0.1";
const repository = await realpath(fileURLToPath(new URL("../", import.meta.url)));
const directory = path.join(repository, "outputs", "local-handoff");
const root = await realpath(directory);
if (root !== directory) throw new Error("Use a real outputs/local-handoff directory.");

const types = {
  ".html": "text/html; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".csv": "text/csv; charset=utf-8",
  ".hdr": "application/octet-stream",
  ".mp4": "video/mp4",
  ".zip": "application/zip",
};

function contained(file) {
  const relative = path.relative(root, file);
  return relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative);
}

function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

async function listDirectory(response, file, url, head) {
  const folders = (await readdir(file, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .sort((a, b) => a.name.localeCompare(b.name));
  const links = folders.map((entry) =>
    `<li><a href="${url}${encodeURIComponent(entry.name)}/">${escapeHtml(entry.name)}</a></li>`,
  ).join("");
  const body = `<!doctype html><html lang="ja"><meta charset="utf-8"><title>ローカル受け渡し</title><main><h1>ローカル受け渡し</h1><ul>${links}</ul></main></html>`;
  response.writeHead(200, {
    "Content-Type": types[".html"], "Content-Length": Buffer.byteLength(body),
  }).end(head ? undefined : body);
}

createServer(async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  const head = request.method === "HEAD";
  if (![`${host}:${port}`, `localhost:${port}`].includes(request.headers.host)) {
    response.writeHead(403).end("Local address required");
    return;
  }
  if (request.method !== "GET" && !head) {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }

  try {
    const url = new URL(request.url, `http://${host}:${port}`);
    const decoded = decodeURIComponent(url.pathname);
    if (decoded.includes("\\") || decoded.includes("\0") ||
        decoded.split("/").some((part) => part.startsWith("."))) {
      response.writeHead(404).end();
      return;
    }
    let file = await realpath(path.resolve(root, "." + decoded));
    if (!contained(file)) {
      response.writeHead(404).end();
      return;
    }
    let info = await stat(file);
    if (info.isDirectory()) {
      if (!url.pathname.endsWith("/")) {
        response.writeHead(308, { Location: url.pathname + "/" }).end();
        return;
      }
      const index = await realpath(path.join(file, "index.html")).catch((error) => {
        if (error.code === "ENOENT") return null;
        throw error;
      });
      if (index === null) {
        await listDirectory(response, file, url.pathname, head);
        return;
      }
      file = index;
      info = await stat(file);
    }
    const type = types[path.extname(file).toLowerCase()];
    if (!contained(file) || !info.isFile() || !type) {
      response.writeHead(404).end("Not found");
      return;
    }
    response.writeHead(200, { "Content-Type": type, "Content-Length": info.size });
    if (head) response.end();
    else await pipeline(createReadStream(file), response);
  } catch (error) {
    if (response.headersSent || response.destroyed) return;
    const status = error instanceof URIError ? 400 :
      ["ENOENT", "ENOTDIR", "EACCES"].includes(error.code) ? 404 : 500;
    response.writeHead(status).end();
    if (status === 500) console.error(error);
  }
}).on("error", (error) => {
  console.error(`Could not open http://${host}:${port}/`, error.message);
  process.exitCode = 1;
}).listen(port, host, () => console.log(`http://${host}:${port}/`));
