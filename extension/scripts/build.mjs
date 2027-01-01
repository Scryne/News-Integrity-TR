// Bundles the extension into dist/ (load dist/ as an unpacked extension).
// NIT_BACKEND overrides the backend origin (default http://127.0.0.1:8765, ADR-014).
// `--out <folder>` (or NIT_OUT) overrides the output folder (relative to extension/). `npm run check` builds into
// build-check/ so a CI-style check never overwrites the dist/ a researcher has loaded,
// which may be built for another port (2026-11-13: check reset a local 8770 build to 8765).
import { build } from "esbuild";
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outIdx = process.argv.indexOf("--out");
const outName = (outIdx > -1 ? process.argv[outIdx + 1] : undefined) ?? process.env.NIT_OUT ?? "dist";
const dist = resolve(root, outName);
const backend = process.env.NIT_BACKEND ?? "http://127.0.0.1:8765";
if (!/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(backend)) {
  throw new Error(`NIT_BACKEND must be http://127.0.0.1:<port> (loopback only, ADR-014), got ${backend}`);
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, "icons"), { recursive: true });

await build({
  entryPoints: {
    content: join(root, "src/content/index.ts"),
    background: join(root, "src/background/index.ts"),
  },
  outdir: dist,
  bundle: true,
  format: "iife",
  target: "chrome116",
  charset: "utf8",
  loader: { ".woff2": "binary" },
  legalComments: "none",
  define: { __NIT_BACKEND__: JSON.stringify(backend) },
  logLevel: "info",
});
copyFileSync(join(root, "static/manifest.json"), join(dist, "manifest.json"));
copyFileSync(join(root, "src/assets/fonts/OFL.txt"), join(dist, "FONTS-OFL.txt"));

// Icon: one key of the panel, carrying a printed label between two crop marks (DESIGN.md).
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
const FACE = [29, 50, 68], EDGE = [7, 16, 25], LABEL = [255, 254, 248];
/** x0, y0, x1, y1 on a 256 grid: the label, then the two corners. */
const PRINT = [[84, 84, 172, 148], [48, 48, 104, 72], [48, 48, 72, 104], [152, 160, 208, 184], [184, 128, 208, 184]];
function rounded(x, y, top, bottom) {
  const r = 48, cx = Math.min(Math.max(x, 8 + r), 248 - r), cy = Math.min(Math.max(y, top + r), bottom - r);
  return Math.hypot(x - cx, y - cy) <= r;
}
function inkAt(x, y) {
  if (PRINT.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1)) return LABEL;
  if (rounded(x, y, 8, 224)) return FACE;
  return rounded(x, y, 24, 248) ? EDGE : null;
}
function icon(size) {
  const rows = [], n = 8; // samples per side of a pixel
  for (let y = 0; y < size; y++) {
    const row = [0];
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      let hit = 0;
      for (let i = 0; i < n * n; i++) {
        const ink = inkAt(((x + ((i % n) + 0.5) / n) * 256) / size, ((y + (Math.floor(i / n) + 0.5) / n) * 256) / size);
        if (ink) { hit++; ink.forEach((v, c) => (sum[c] += v)); }
      }
      row.push(...sum.map((v) => (hit ? Math.round(v / hit) : 0)), Math.round((hit / (n * n)) * 255));
    }
    rows.push(Buffer.from(row));
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4);
  header[8] = 8; header[9] = 6; header[10] = 0; header[11] = 0; header[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0)),
  ]);
}
for (const size of [16, 48, 128]) writeFileSync(join(dist, "icons", `icon-${size}.png`), icon(size));
console.log(`${outName}/ ready (backend ${backend})`);
