// `npm run e2e`: the whole end-to-end test in one command.
//
// Builds the extension into e2e-dist/ for a free port, starts a backend on an
// empty temporary data folder, runs e2e.mjs and cleans up. The researcher's
// backend, database and loaded dist/ are never touched.
//
//   npm run e2e                     headed Edge/Chrome if installed
//   npm run e2e -- --headless       Playwright's Chromium (npx playwright-core install chromium)
//   NIT_PYTHON=<python>             default: backend/.venv, then `python`

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const backendDir = join(root, "..", "backend");
const python =
  process.env.NIT_PYTHON ??
  [join(backendDir, ".venv/Scripts/python.exe"), join(backendDir, ".venv/bin/python")].find(existsSync) ??
  "python";

const freePort = () => new Promise((resolve, reject) => {
  const server = createServer().on("error", reject);
  server.listen(0, "127.0.0.1", () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});
const port = await freePort();
// The extension talks to this one; e2e.mjs passes it on and can lose an answer on the way.
const front = await freePort();
const backend = `http://127.0.0.1:${port}`;
const data = mkdtempSync(join(tmpdir(), "nit-e2e-"));

const built = spawnSync(process.execPath, [join(root, "scripts/build.mjs"), "--out", "e2e-dist"], {
  env: { ...process.env, NIT_BACKEND: `http://127.0.0.1:${front}` },
  stdio: "inherit",
});
if (built.status !== 0) process.exit(built.status ?? 1);

let server = null;
function startBackend(phase) {
  server = spawn(python, ["-m", "app.main"], {
    cwd: backendDir,
    // No archive worker and no keys (a local .env may hold some): nothing leaves this machine.
    env: {
      ...process.env, PYTHONUTF8: "1", NIT_DATA_DIR: data, NIT_PORT: String(port), NIT_PHASE: phase,
      NIT_ARCHIVE_WORKER: "false", NIT_WAYBACK_S3_ACCESSKEY: "", NIT_WAYBACK_S3_SECRET: "", NIT_EXTENSION_ID: "",
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
}
async function stopBackend() {
  if (!server || server.exitCode !== null) return;
  const gone = new Promise((resolve) => server.once("exit", resolve));
  // A venv's python.exe on Windows is a launcher; end the interpreter under it too.
  if (process.platform === "win32") spawnSync("taskkill", ["/T", "/F", "/PID", String(server.pid)], { stdio: "ignore" });
  else server.kill();
  await gone;
}

const test = spawn(
  process.execPath,
  [
    join(root, "scripts/e2e.mjs"), "--backend", backend, "--data", data, "--dist", join(root, "e2e-dist"),
    "--front", String(front), "--down-first", "1", "--managed", "1", ...process.argv.slice(2),
  ],
  { stdio: ["ignore", "pipe", "inherit"] },
);
const limit = setTimeout(() => test.kill(), 5 * 60_000);
let pending = "";
test.stdout.on("data", async (chunk) => {
  process.stdout.write(chunk);
  pending += chunk;
  for (let end; (end = pending.indexOf("\n")) >= 0; pending = pending.slice(end + 1)) {
    const request = pending.slice(0, end).match(/^@@backend (\w+)/)?.[1];
    if (!request) continue;
    await stopBackend();
    startBackend(request);
  }
});
const code = await new Promise((resolve) => test.once("exit", (status) => resolve(status ?? 1)));
clearTimeout(limit);
await stopBackend();
try {
  rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
} catch (error) {
  console.warn(`could not remove ${data}: ${error.message}`);
}
process.exit(code);
