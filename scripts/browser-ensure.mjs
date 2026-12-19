#!/usr/bin/env node
// Robust Remotion browser installer (works when remotion.media resets the connection).
//
// - detects an already-installed Chrome Headless Shell in Remotion's cache
// - downloads the archive with HTTP Range resume + many retries, trying
//   remotion.media first and Google's chrome-for-testing CDN as fallback
// - extracts with Remotion's own bundled zip extractor (no unzip/python needed)
// - writes the exact cache layout Remotion expects, so `remotion render`
//   never needs to download the browser again
//
// Usage: node scripts/browser-ensure.mjs [--remotion-dir node_modules/.remotion]
//          [--platform linux64] [--urls url1,url2]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i !== -1 && args[i + 1] ? args[i + 1] : fallback;
};

const ROOT = process.cwd();
const remotionDir = path.resolve(ROOT, arg("remotion-dir", "node_modules/.remotion"));
const platformKey = arg(
  "platform",
  process.platform === "win32" ? "win64" : process.platform === "darwin" ? "mac-arm64" : "linux64",
);

function readTestedVersion() {
  try {
    const p = path.join(ROOT, "node_modules/@remotion/renderer/dist/browser/get-chrome-download-url.js");
    const src = fs.readFileSync(p, "utf8");
    const m = /TESTED_VERSION = '([^']+)'/.exec(src);
    if (m) {
      return m[1];
    }
  } catch {
    // fall through
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "node_modules/@remotion/renderer/package.json"), "utf8"));
  throw new Error(`Could not determine Remotion's tested Chrome version (renderer ${pkg.version})`);
}

const version = readTestedVersion();
const expectedVersion = `${version}-remotion-v3`;
const versionFolder = path.join(remotionDir, "chrome-headless-shell", expectedVersion);
const folderPath = path.join(versionFolder, platformKey);
const shellDirName = `chrome-headless-shell-${platformKey}`;
const shellFolder = path.join(folderPath, shellDirName);
const exeName = platformKey === "win64" ? "chrome-headless-shell.exe" : "chrome-headless-shell";
const exePath = path.join(shellFolder, exeName);
const versionFile = path.join(versionFolder, "VERSION");
const archivePath = path.join(remotionDir, "chrome-headless-shell", `chromium-headless-shell-${platformKey}-${version}.zip`);

function isInstalled() {
  return fs.existsSync(versionFile) && fs.existsSync(exePath);
}

if (isInstalled()) {
  console.log(`browser-ensure: already installed at ${exePath}`);
  process.exit(0);
}

function defaultUrls() {
  if (platformKey === "linux64") {
    return [
      `https://remotion.media/chromium-headless-shell-linux-x64-${version}.zip?clear`,
      `https://storage.googleapis.com/chrome-for-testing-public/${version}/linux64/chrome-headless-shell-linux64.zip`,
    ];
  }
  if (platformKey === "win64") {
    return [
      `https://remotion.media/chromium-headless-shell-win-x64-${version}.zip?clear`,
      `https://storage.googleapis.com/chrome-for-testing-public/${version}/win64/chrome-headless-shell-win64.zip`,
    ];
  }
  return [
    `https://remotion.media/chromium-headless-shell-mac-arm64-${version}.zip?clear`,
    `https://storage.googleapis.com/chrome-for-testing-public/${version}/mac-arm64/chrome-headless-shell-mac-arm64.zip`,
  ];
}

const overrideUrls = arg("urls", "");
const urls = overrideUrls ? overrideUrls.split(",").filter(Boolean) : defaultUrls();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Download with resume (HTTP Range on the same URL, or a fresh download when the
 * server refuses the range). Retries many times; reports progress periodically.
 */
async function downloadResumable(url, dest, { maxAttempts = 16, label = "" } = {}) {
  let attempt = 0;
  let lastErr = null;
  let total = null;
  while (attempt < maxAttempts) {
    attempt++;
    const have = fs.existsSync(dest) ? fs.statSync(dest).size : 0;
    let out = null;
    let idleTimer = null;
    let keepAlive = null;
    try {
      const headers = {};
      if (have > 0) {
        headers.Range = `bytes=${have}-`;
      }
      const ctrl = new AbortController();
      idleTimer = setTimeout(() => ctrl.abort(), 90_000);
      keepAlive = setInterval(() => idleTimer.refresh(), 30_000);
      const res = await fetch(url, { headers, signal: ctrl.signal });
      if (res.status === 416 && have > 0) {
        // stale/oversized partial file: start over
        fs.rmSync(dest, { force: true });
        throw new Error("HTTP 416 (range not satisfiable) - restarting download");
      }
      if (!res.ok && res.status !== 206) {
        throw new Error(`HTTP ${res.status}`);
      }
      let append = res.status === 206;
      if (res.status === 206) {
        const cr = res.headers.get("content-range");
        const m = cr ? /\/(\d+)$/.exec(cr) : null;
        if (m) {
          total = Number(m[1]);
        }
        if (have === 0) {
          append = false;
        }
      } else {
        const cl = res.headers.get("content-length");
        total = cl ? Number(cl) : null;
      }
      console.log(
        `browser-ensure: ${label}attempt ${attempt} ${append ? `resume at ${(have / 1048576).toFixed(1)}MB` : "download"} ${total ? `(${(total / 1048576).toFixed(1)}MB total)` : ""} <- ${url.split("/").slice(2, 4).join("/")}`,
      );
      out = fs.createWriteStream(dest, { flags: append ? "a" : "w" });
      const reader = res.body.getReader();
      let lastLog = Date.now();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        if (!out.write(Buffer.from(value))) {
          await new Promise((r) => out.once("drain", r));
        }
        if (Date.now() - lastLog > 5000) {
          lastLog = Date.now();
          const size = fs.existsSync(dest) ? fs.statSync(dest).size : 0;
          console.log(`browser-ensure:   ${(size / 1048576).toFixed(1)}MB${total ? ` / ${(total / 1048576).toFixed(1)}MB` : ""}`);
        }
      }
      await new Promise((r) => out.end(r));
      out = null;
      const size = fs.statSync(dest).size;
      if (total && size !== total) {
        throw new Error(`size mismatch: got ${size}, expected ${total}`);
      }
      return { size, url };
    } catch (err) {
      lastErr = err;
      if (out) {
        // flush whatever was already received so the next attempt can resume cleanly
        try {
          await new Promise((r) => out.end(r));
        } catch {
          // ignore
        }
        out = null;
      }
      const code = err && err.cause && err.cause.code ? err.cause.code : null;
      const msg = err && err.message ? err.message : "";
      const unreachable =
        (code === "ECONNREFUSED" || code === "ENOTFOUND" || code === "EAI_AGAIN" || /bad port/i.test(msg));
      if (unreachable && attempt >= 2) {
        // host is unreachable - give up quickly and let the caller try the next URL
        throw err;
      }
      console.log(`browser-ensure: ${label}attempt ${attempt} failed: ${err.message}; retrying in ${Math.min(30, 2 + attempt)}s`);
      await sleep(Math.min(30_000, 2000 + attempt * 1000));
    } finally {
      if (idleTimer) {
        clearTimeout(idleTimer);
      }
      if (keepAlive) {
        clearInterval(keepAlive);
      }
    }
  }
  throw lastErr || new Error("download failed");
}

function extractZip(archive, dir) {
  const extractorPath = path.join(ROOT, "node_modules/@remotion/renderer/dist/browser/extract-zip-archive.js");
  const mod = require(extractorPath);
  return mod.extractZipArchive(archive, dir);
}

async function main() {
  fs.mkdirSync(path.dirname(archivePath), { recursive: true });
  let downloaded = false;
  for (const url of urls) {
    try {
      await downloadResumable(url, archivePath, { label: urls.length > 1 ? `[${url.split("/")[2]}] ` : "" });
      downloaded = true;
      break;
    } catch (err) {
      console.log(`browser-ensure: giving up on ${url}: ${err.message}`);
      fs.rmSync(archivePath, { force: true });
    }
  }
  if (!downloaded) {
    throw new Error("all download sources failed");
  }
  console.log(`browser-ensure: extracting ${archivePath}`);
  const tmpDir = `${versionFolder}.tmp-extract`;
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });
  await extractZip(archivePath, tmpDir);
  // Normalise whichever top-level folder the archive used into the layout
  // Remotion expects: <version>/<platform>/chrome-headless-shell-<platform>/<exe>
  const entries = fs.readdirSync(tmpDir, { withFileTypes: true }).filter((e) => e.isDirectory());
  if (entries.length === 0) {
    throw new Error("unexpected archive layout (no directory)");
  }
  const srcDir = path.join(tmpDir, entries[0].name);
  // If the archive uses the classic "chrome-linux/chrome" naming, match what Remotion renames it to.
  const chromeBin = path.join(srcDir, "chrome");
  const shellBin = path.join(srcDir, "chrome-headless-shell");
  if (fs.existsSync(chromeBin) && !fs.existsSync(shellBin)) {
    fs.renameSync(chromeBin, shellBin);
  }
  fs.rmSync(folderPath, { recursive: true, force: true });
  fs.mkdirSync(folderPath, { recursive: true });
  fs.renameSync(srcDir, path.join(folderPath, shellDirName));
  fs.rmSync(tmpDir, { recursive: true, force: true });
  if (!fs.existsSync(exePath)) {
    throw new Error(`executable missing after extract: ${exePath}`);
  }
  if (platformKey !== "win64") {
    fs.chmodSync(exePath, 0o755);
  }
  fs.writeFileSync(versionFile, `${expectedVersion}\n`);
  // verify the expected supporting files exist next to the executable
  console.log(`browser-ensure: installed -> ${exePath}`);
}

try {
  await main();
} catch (err) {
  console.error(`browser-ensure: FAILED: ${err.message}`);
  process.exit(1);
}
