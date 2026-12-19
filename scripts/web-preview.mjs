#!/usr/bin/env node
// Studio-free web preview for the StartAtMidnight composition.
//
// Why: Remotion Studio relies on its own /api/* endpoints for parts of its UI.
// Behind some proxies (e.g. a Daytona signed preview URL) those calls can fail
// on Play. This server bundles the composition with @remotion/player into a
// single static page and serves it with zero API dependencies, using relative
// asset paths so it also works behind a path-prefixing proxy.
//
// Usage: node scripts/web-preview.mjs [--port 3001] [--host 0.0.0.0]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i !== -1 && args[i + 1] ? args[i + 1] : fallback;
};
const PORT = Number(arg("port", process.env.PORT || 3001));
const HOST = arg("host", "0.0.0.0");
const PUBLIC_DIR = path.join(ROOT, "public");
const OUT_DIR = path.join(ROOT, ".web-preview");
const OUT_FILE = path.join(OUT_DIR, "bundle.js");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4",
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
};

async function buildBundle() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const result = await build({
    entryPoints: [path.join(ROOT, "scripts/web-preview.entry.tsx")],
    bundle: true,
    outfile: OUT_FILE,
    format: "iife",
    platform: "browser",
    target: ["chrome100", "firefox100", "safari15"],
    jsx: "automatic",
    loader: { ".json": "json" },
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
  });
  if (result.errors.length > 0) {
    throw new Error(result.errors.map((e) => e.text).join("\n"));
  }
}

function html() {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>StartAtMidnight — web preview</title>
    <style>
      html, body { margin: 0; height: 100%; background: #0e0e10; overflow: hidden; }
      * { box-sizing: border-box; }
    </style>
    <script>
      // Relative static base so audio/font URLs ("/audio/...", "/fonts/...")
      // follow the page even behind a path-prefixing proxy.
      window.remotion_staticBase = ".";
    </script>
  </head>
  <body>
    <div id="root"></div>
    <script src="./bundle.js"></script>
  </body>
</html>
`;
}

function safeJoin(base, rel) {
  const full = path.resolve(base, "." + path.sep + rel);
  if (!full.startsWith(base + path.sep) && full !== base) {
    return null;
  }
  return full;
}

function sendFile(res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
    const range = null;
    res.writeHead(200, {
      "content-type": type,
      "content-length": st.size,
      "cache-control": "no-store",
      "accept-ranges": "bytes",
    });
    if (res.req && res.req.method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400);
    res.end("Bad request");
    return;
  }
  if (pathname === "/" || pathname === "/index.html") {
    const body = html();
    res.writeHead(200, { "content-type": MIME[".html"], "content-length": Buffer.byteLength(body), "cache-control": "no-store" });
    res.end(body);
    return;
  }
  if (pathname === "/bundle.js" || pathname === "/bundle.js.map") {
    sendFile(res, path.join(OUT_DIR, pathname.slice(1)));
    return;
  }
  // everything else: static files from public/ at the origin root
  const rel = pathname.replace(/^\/+/, "");
  const file = safeJoin(PUBLIC_DIR, rel);
  if (!file) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  sendFile(res, file);
});

await buildBundle();
server.listen(PORT, HOST, () => {
  console.log(`Web preview ready: http://localhost:${PORT}/`);
  console.log(`Serving bundle: ${path.relative(ROOT, OUT_FILE)}`);
  console.log("No Remotion Studio API is used; press Play (or click the video) to start.");
});
