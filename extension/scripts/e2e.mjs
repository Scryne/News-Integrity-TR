// End-to-end smoke test: the built extension in a real Edge/Chrome, against a
// running backend, on an x.com page served from a local fixture.
//
// `npm run e2e` does all of this by itself (scripts/e2e-run.mjs). By hand:
//
//   1. backend:   cd backend && NIT_DATA_DIR=<tmp> NIT_PORT=8766 python -m app.main
//   2. build:     NIT_BACKEND=http://127.0.0.1:8766 npm run build
//   3. run:       node scripts/e2e.mjs --backend http://127.0.0.1:8766 --data <tmp> --out <dir>
//      (--dist <folder> loads a build made with NIT_OUT=<folder> instead of dist/)
//
// x.com is never contacted: every https://x.com/* request is answered by
// Playwright from scripts/fixture-page.mjs (invented posts, a CSP like X's).
// With --front <port> the extension talks to a small proxy here, which can lose
// or replace an answer; the backend behind it does not know.
// The backend-down path runs first, before the backend is reachable, when
// --down-first is given and the backend is started by the caller afterwards.

import { chromium } from "playwright-core";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { createServer, request } from "node:http";
import { CSP, page, THEMES } from "./fixture-page.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, all) => (cur.startsWith("--") ? [...acc, [cur.slice(2), all[i + 1]?.startsWith("--") ? "1" : all[i + 1] ?? "1"]] : acc), []),
);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = args.dist ? resolve(args.dist) : join(root, "dist");
const backend = args.backend ?? "http://127.0.0.1:8765";
const dataDir = args.data;
const out = args.out ?? join(root, "e2e-out");
const browserPath =
  process.env.NIT_BROWSER ??
  ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe"].find(existsSync);
mkdirSync(out, { recursive: true });

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

// --- tiny PNG reader (RGBA/RGB, 8-bit, filter-aware) for pixel checks ---------
function readPng(buf) {
  let pos = 8, width = 0, height = 0, colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") { width = data.readUInt32BE(0); height = data.readUInt32BE(4); colorType = data[9]; }
    if (type === "IDAT") idat.push(data);
    pos += 12 + len;
  }
  const bpp = colorType === 6 ? 4 : 3, stride = width * bpp;
  const raw = inflateSync(Buffer.concat(idat));
  const px = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
      const v = raw[y * (stride + 1) + 1 + x];
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      px[y * stride + x] = (v + pred) & 0xff;
    }
  }
  return { width, height, at: (x, y) => [...px.subarray(y * stride + x * bpp, y * stride + x * bpp + 3)] };
}

// --- the proxy between the extension and the backend -----------------------------
/** What to do with the next matching request: lose the answer, or give another one. */
let trick = null;
if (args.front) {
  const proxy = createServer((req, res) => {
    const mine = trick && req.method === trick.method && req.url.startsWith(trick.path) ? trick : null;
    if (mine) trick = null;
    if (mine?.answer) {
      req.resume();
      res.writeHead(mine.answer.status, { "content-type": "application/json", "access-control-allow-origin": req.headers.origin ?? "*" });
      return void res.end(JSON.stringify(mine.answer.body));
    }
    const onward = request(`${backend}${req.url}`, { method: req.method, headers: req.headers }, (answer) => {
      if (mine?.lose) {
        answer.resume();
        // The backend did its work and nobody hears of it. Cut after the first byte: before it the browser sends again by itself.
        return void answer.on("end", () => {
          res.writeHead(answer.statusCode, { ...answer.headers, "content-length": "999" });
          res.write("{", () => req.socket.destroy());
        });
      }
      res.writeHead(answer.statusCode, answer.headers);
      answer.pipe(res);
    });
    onward.on("error", () => req.socket.destroy());
    req.pipe(onward);
  });
  await new Promise((done) => proxy.listen(Number(args.front), "127.0.0.1", done));
  proxy.unref();
}

// A kept profile would run the previous build's service worker, on its old port.
rmSync(join(out, "profile"), { recursive: true, force: true, maxRetries: 5 });
const ctx = await chromium.launchPersistentContext(join(out, "profile"), {
  ...(args.headless ? { channel: "chromium", headless: true } : { executablePath: browserPath, headless: false }),
  viewport: args.headless ? { width: 1280, height: 800 } : null,
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, "--window-size=1280,900", "--force-device-scale-factor=1"],
});
await ctx.route("https://x.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", headers: { "content-security-policy": CSP }, body: page }));
const tab = ctx.pages()[0] ?? (await ctx.newPage());
// A real window is a little narrower, which puts the column on a part of a pixel: letters then differ from a later picture at 1280.
await tab.setViewportSize({ width: 1280, height: 800 });
await tab.goto("https://x.com/ornekhaber/status/1811111111111111111");
const consoleErrors = [];
tab.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
tab.on("pageerror", (e) => consoleErrors.push(String(e)));
await tab.waitForSelector("nit-strip", { timeout: 10000 });
check("buttons injected on every post", (await tab.locator("nit-strip").count()) === 6);

const panel = tab.locator("nit-panel");
const strip = (id, label) => tab.locator(`#${id} nit-strip button`, { hasText: label });
const post = (path) => fetch(`${backend}${path}`).then((r) => r.json());
const alertText = (text) => panel.locator(".alerts").getByText(text).waitFor({ timeout: 15000 });
const shot = (name) => tab.screenshot({ path: join(out, `${name}.png`) });
const waitForBackend = async (phase) => {
  for (let i = 0; i < 60; i++) {
    try {
      const health = await (await fetch(`${backend}/healthz`)).json();
      if (!phase || health.phase === phase) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("backend did not start");
};
const choose = (category) => panel.locator(`#nit-cat-${category}`).check();
const setTheme = (name) => tab.evaluate(([background, cls]) => window.setTheme(background, cls), THEMES[name]);
const codesPressed = () => panel.locator("input[type=checkbox]:checked").evaluateAll((all) => all.map((el) => el.value).join());
const fill = async (category, ...codes) => {
  await panel.locator("#nit-category").waitFor({ timeout: 10000 });
  await choose(category);
  for (const code of codes) {
    const key = panel.locator(`#nit-code-${code}`);
    if (!(await key.isVisible())) await panel.locator(`.tabs [data-for="${code[0]}"]`).click(); // one axis at a time on a narrow screen
    await key.check();
  }
};

/** Pixels that are not the same in two pictures; -1 when the sizes differ. */
const differing = (a, b) => {
  if (a.width !== b.width || a.height !== b.height) return -1;
  let n = 0;
  for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
    const p = a.at(x, y), q = b.at(x, y);
    if (Math.abs(p[0] - q[0]) > 2 || Math.abs(p[1] - q[1]) > 2 || Math.abs(p[2] - q[2]) > 2) n++;
  }
  return n;
};
const oursHidden = (hidden) => tab.evaluate((off) => { for (const el of document.querySelectorAll("nit-strip, nit-panel")) el.style.display = off ? "none" : ""; }, hidden);
/** The same piece of a larger picture as the crop holds of it. */
const pieceOf = (whole, crop, box) => ({ width: crop.width, height: crop.height, at: (x, y) => whole.at(x + box.x, y + box.y) });
const placeOf = (id) => tab.evaluate((key) => { const r = document.querySelector(`#${key}`).getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y) }; }, id);

if (args["down-first"]) {
  await tab.locator("#p1 nit-strip button", { hasText: "Yakala" }).click();
  await panel.getByText("Yerel backend'e ulaşılamıyor").waitFor({ timeout: 10000 });
  check("backend down: readable error with next step", await panel.getByText("python -m app.main").isVisible());
  await tab.screenshot({ path: join(out, "01-backend-down.png") });
  console.log("waiting for backend…");
  if (args.managed) console.log("@@backend VK1");
  await waitForBackend();
  await panel.getByRole("button", { name: "Yeniden dene" }).click();
} else {
  await tab.locator("#p1 nit-strip button", { hasText: "Yakala" }).click();
}

// --- capture with codes, quote-free post ---------------------------------------
await panel.locator("#nit-category").waitFor({ timeout: 10000 });
check("click on our button did not trigger the post's own navigation", !tab.url().includes("#navigated"));
check("identity read from the follow anchor, with its origin", await panel.getByText("Kimlik okundu (takip düğmesinden)").isVisible());
check("the id itself is shown", await panel.getByText("1234567890123456789", { exact: true }).isVisible());
await panel.getByRole("button", { name: "Kanıtı kaydet" }).click();
check("validation lists missing fields", (await panel.locator(".notice.warn li").count()) === 2);
await choose("news");
check("a problem put right leaves the list", (await panel.locator(".notice.warn li").allInnerTexts()).join() === "En az bir kod seçin." && (await panel.locator("#nit-category.invalid").count()) === 0);
await panel.locator('label[for="nit-code-H1"]').click();
check("and the list goes with the last one", (await panel.locator(".alerts").isHidden()) && (await panel.locator(".invalid").count()) === 0);
await panel.locator('label[for="nit-code-H4"]').click();
await panel.locator("#nit-note").fill("E2E: eski görüntü güncel gibi sunulmuş");
await tab.screenshot({ path: join(out, "02-panel-filled.png") });
await panel.getByRole("button", { name: "Kanıtı kaydet" }).click();
await panel.getByText("Kanıt kaydedildi").waitFor({ timeout: 15000 });
const stampText = await panel.locator(".stamp").innerText();
check("stamp shows canonical name and hash", /1234567890123456789-0001/.test(stampText) && /sha256 [0-9a-f]{64}/.test(stampText), stampText.replace(/\n/g, " | "));
await tab.screenshot({ path: join(out, "03-stamp.png") });
await panel.getByRole("button", { name: "Kapat", exact: true }).click();

// --- quote post: inline edge ------------------------------------------------------
await tab.locator("#p2 nit-strip button", { hasText: "Yakala" }).click();
await panel.locator("#nit-category").waitFor();
check("quote detected as inline edge", await panel.getByText("@kaynakhesap").isVisible());
await choose("agenda");
await panel.locator('label[for="nit-code-H8"]').click();
await tab.keyboard.press("Control+Enter");
await panel.getByText("Kanıt kaydedildi").waitFor({ timeout: 15000 });
await tab.keyboard.press("Escape");
check("Esc closes the panel", (await panel.count()) === 0);

// --- timeline row: no identity → manual field -------------------------------------
await tab.locator("#p3 nit-strip button", { hasText: "Yakala" }).click();
await panel.locator("#nit-restid").waitFor();
check("missing identity asks for manual rest_id", await panel.getByText("Yazarın kimliği bu satırdan okunamadı").isVisible());
await tab.setViewportSize({ width: 390, height: 844 });
await tab.screenshot({ path: join(out, "04-mobile-manual-id.png") });
await tab.setViewportSize({ width: 1280, height: 900 });
await tab.keyboard.press("Escape");

// --- edge overlay on the quote post ------------------------------------------------
await tab.locator("#p2 nit-strip button", { hasText: "Kenar" }).click();
await panel.getByRole("button", { name: "Kenarı kaydet" }).click();
await panel.getByText("Kenar kaydedildi").waitFor({ timeout: 10000 });
check("edge overlay saves the detected quote", await panel.getByText("kullanıcı adıyla saklandı").isVisible());
check("an interaction recorded before is said to be", await panel.getByText("daha önce de kaydedilmişti (kenar #1)").isVisible());
await tab.keyboard.press("Escape");

// --- the page must not hear what is typed in the panel -------------------------------
await strip("p4", "Yakala").click();
await panel.locator("#nit-note").click();
await tab.evaluate(() => (window.xKeys = []));
await tab.keyboard.type("ltn yazarken");
check("typing in the panel reaches no page shortcut", (await tab.evaluate(() => window.xKeys.length)) === 0);
check("the note holds what was typed", (await panel.locator("#nit-note").inputValue()) === "ltn yazarken");
check("shortened post text is pointed out", await panel.getByText("X bu metni kısaltmış").isVisible());
check("no sideways scroll in the panel", await panel.locator(".panel, .body").evaluateAll((all) => all.every((el) => el.scrollWidth <= el.clientWidth)));

// --- drafts and focus ------------------------------------------------------------------
await tab.keyboard.press("Escape");
const focused = () => tab.evaluate(() => document.activeElement?.shadowRoot?.activeElement?.textContent ?? "");
check("focus returns to the button that opened the panel", (await focused()) === "Yakala");
await tab.keyboard.press("Enter");
await panel.locator("#nit-note").waitFor();
check("an unfinished form comes back for the same post", (await panel.locator("#nit-note").inputValue()) === "ltn yazarken");
await shot("05-draft-long-text");
for (let i = 0; i < 60; i++) await tab.keyboard.press("Tab");
check("Tab stays in the panel", await tab.evaluate(() => document.activeElement?.tagName === "NIT-PANEL"));
await panel.getByRole("button", { name: "Temizle" }).click();
check("clearing the draft empties the form", (await panel.locator("#nit-note").inputValue()) === "");
await tab.keyboard.press("Escape");

// --- typed identity --------------------------------------------------------------------
await strip("p3", "Yakala").click();
await fill("news", "H1");
await panel.locator("#nit-restid").fill("1234567890123456789");
await tab.keyboard.press("Control+Enter");
await alertText("Bu kimlik kayıtlarla çelişiyor");
check("an id that belongs to another account is questioned", await panel.getByRole("button", { name: "Yine de bu kimlikle kaydet" }).isVisible());
await shot("06-identity-conflict");
await panel.locator("#nit-restid").fill("555");
await tab.keyboard.press("Control+Enter");
await panel.getByText("Kanıt kaydedildi").waitFor({ timeout: 15000 });
await tab.keyboard.press("Escape");
await strip("p3", "Yakala").click();
await panel.getByRole("button", { name: /Kayıtlı kimliği kullan/ }).click();
check("a recorded account's id can be reused with one click", (await panel.locator("#nit-restid").inputValue()) === "555");
await tab.keyboard.press("Escape");

// --- edge: manual mention ----------------------------------------------------------------
await strip("p2", "Kenar").click();
await panel.locator("#nit-mention").fill("ornekhaber");
check("typing a handle selects the manual choice", await panel.locator("#nit-e-manual").isChecked());
await tab.keyboard.press("Control+Enter");
await alertText("Kaynak ve hedef aynı hesap olamaz");
await shot("07-edge-self");
await panel.locator("#nit-mention").fill("@baska_hesap");
await tab.keyboard.press("Control+Enter");
await panel.getByText("Kenar kaydedildi").waitFor({ timeout: 10000 });
check("the manual mention is what was saved", await panel.getByText("@ornekhaber → @baska_hesap").isVisible());
await tab.keyboard.press("Escape");

// --- sticky header over the post ------------------------------------------------------------
await tab.evaluate(() => (document.querySelector("header").style.background = "#ffd400"));
await strip("p5", "Yakala").click();
await fill("news", "H1");
await tab.evaluate(() => window.scrollTo(0, window.scrollY + document.querySelector("#p5").getBoundingClientRect().top - 10));
await tab.keyboard.press("Control+Enter");
await panel.getByText("Kanıt kaydedildi").waitFor({ timeout: 15000 });
const underHeader = (await panel.locator(".stamp .mono").first().innerText()).trim();
if (dataDir) {
  const crop = readPng(readFileSync(join(dataDir, "evidence", "VK1-1234567890123456789", `${underHeader}.png`)));
  let yellow = 0;
  for (let y = 0; y < crop.height; y++) for (let x = 0; x < crop.width; x += 5) {
    const [r, g, b] = crop.at(x, y);
    if (r > 240 && g > 200 && b < 40) yellow++;
  }
  check("the page's sticky header is not over the evidence", yellow === 0 && Math.abs(crop.height - 300) <= 1, `${crop.width}×${crop.height}, ${yellow} header pixels`);
}
await tab.keyboard.press("Escape");

// --- the row now shows another post -----------------------------------------------------------
const records = async () => new Set((await post("/api/exports/manifest")).entries.map((e) => e.evidence_id)).size;
const before = await records();
await strip("p5", "Yakala").click();
await fill("news", "H1");
await tab.evaluate(() => {
  for (const a of document.querySelectorAll("#p5 a[href*='/status/']")) a.setAttribute("href", "/ornekhaber/status/1811111111111111199");
});
await tab.keyboard.press("Control+Enter");
await alertText("Gönderi artık sayfada değil");
await shot("08-post-gone");
check("a lost post leaves no record", (await records()) === before);
await tab.evaluate(() => {
  for (const a of document.querySelectorAll("#p5 a[href*='/status/']")) a.setAttribute("href", "/ornekhaber/status/1811111111111111155");
});
await panel.getByRole("button", { name: "Yeniden dene" }).click();
await panel.getByText("Kanıt kaydedildi").waitFor({ timeout: 15000 });
check("once the post is back, one click saves it", (await records()) === before + 1);
await tab.keyboard.press("Escape");

// --- another tab in front -----------------------------------------------------------------------
await strip("p1", "Yakala").click();
await fill("news", "H1");
const other = await ctx.newPage();
await other.goto("about:blank");
await other.bringToFront();
await panel.locator(".foot .primary").evaluate((button) => button.click());
await alertText("başka bir sekmeye geçildi");
await other.close();
await tab.bringToFront();
check("a tab in front leaves no record", (await records()) === before + 1);
await tab.keyboard.press("Escape");

// --- a page that never stands still ---------------------------------------------------------------
await strip("p1", "Yakala").click();
await fill("news", "H1");
await tab.evaluate(() => { let n = 0; window.jitter = setInterval(() => (document.querySelector("#p1").style.top = `${(n = (n + 7) % 40)}px`), 16); });
await tab.keyboard.press("Control+Enter");
await panel.getByText("Kanıt kaydedildi").waitFor({ timeout: 20000 });
check("no crop is made from a moving page, the viewport is kept", await panel.getByText("Kırpma yapılamadı").isVisible());
await tab.evaluate(() => { clearInterval(window.jitter); document.querySelector("#p1").style.top = ""; });
await tab.keyboard.press("Escape");

// --- X redraws a row ---------------------------------------------------------------------------
await tab.evaluate(() => document.querySelector("#p2 nit-strip").remove());
await tab.waitForSelector("#p2 nit-strip", { timeout: 5000 });
/** Every word, picture and control of a post that one of our buttons touches. */
const covered = () => tab.evaluate(() => {
  const hits = [];
  for (const article of document.querySelectorAll("article")) {
    const ours = article.querySelector("nit-strip"), a = article.getBoundingClientRect();
    const buttons = [...ours.shadowRoot.querySelectorAll("button")].map((b) => b.getBoundingClientRect());
    for (const b of buttons) if (b.left < a.left || b.right > a.right || b.top < a.top || b.bottom > a.bottom) hits.push(`${article.id}: outside the post`);
    const rects = [...article.querySelectorAll("button, svg, .avatar, .quote")].map((el) => [el.className || el.tagName, el.getBoundingClientRect()]);
    const walk = document.createTreeWalker(article, NodeFilter.SHOW_TEXT), range = document.createRange();
    while (walk.nextNode()) if (walk.currentNode.nodeValue.trim()) {
      range.selectNodeContents(walk.currentNode);
      for (const r of range.getClientRects()) rects.push([walk.currentNode.nodeValue.trim().slice(0, 20), r]);
    }
    for (const b of buttons) for (const [name, r] of rects)
      if (r.width && b.left < r.right && r.left < b.right && b.top < r.bottom && r.top < b.bottom) hits.push(`${article.id}: ${name}`);
  }
  return [...new Set(hits)].join(" | ");
});
for (const [width, height] of [[1280, 800], [1024, 768], [390, 844], [320, 640]]) {
  await tab.setViewportSize({ width, height });
  await tab.waitForTimeout(400);
  const hits = await covered();
  check(`our buttons cover nothing of any post at ${width}`, hits === "", hits);
}
await tab.setViewportSize({ width: 1280, height: 800 });
await tab.waitForTimeout(300);

// --- keys -------------------------------------------------------------------------------------------
await strip("p1", "Yakala").click();
await panel.locator("#nit-note").waitFor();
await tab.evaluate(() => (window.xKeys = []));
await tab.keyboard.press("1");
await tab.keyboard.press("q");
await tab.keyboard.press("n");
check("a letter presses its code", (await codesPressed()) === "H1,E1");
await tab.keyboard.press("1");
check("the same key takes it back", (await codesPressed()) === "E1");
await tab.keyboard.press("Alt+2");
await tab.keyboard.press("Shift+2");
await tab.keyboard.press("Meta+2");
for (const init of [{ repeat: true }, { isComposing: true }, { modifierAltGraph: true }, { ctrlKey: true }])
  await tab.evaluate((i) => document.activeElement.shadowRoot.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "2", code: "Digit2", bubbles: true, composed: true, cancelable: true, ...i })), init);
check("held keys, AltGr, shortcuts and composing press nothing", (await codesPressed()) === "E1");
await tab.evaluate(() => document.querySelector("nit-panel").shadowRoot.activeElement.blur());
await tab.keyboard.press("l");
await tab.keyboard.press("3");
check("with the focus on the page X still hears nothing, and codes work", (await tab.evaluate(() => window.xKeys.length)) === 0 && (await codesPressed()) === "H3,E1");
await tab.keyboard.press("Tab");
check("Tab comes back into the panel", await tab.evaluate(() => document.activeElement?.tagName === "NIT-PANEL"));
await panel.locator("#nit-note").click();
await tab.keyboard.type("12qaz");
check("in the note letters are letters", (await codesPressed()) === "H3,E1" && (await panel.locator("#nit-note").inputValue()) === "12qaz");
await panel.locator("#nit-code-H5").focus();
await tab.keyboard.press("Space");
check("space presses the focused key", (await codesPressed()) === "H3,H5,E1");
await panel.locator("#nit-cat-agenda").focus();
await tab.keyboard.press("ArrowRight");
check("arrows move through the categories", (await panel.locator("#nit-category input:checked").getAttribute("value")) !== "agenda");
check("the tape names what was seen in the post, not the account", /^Bu gönderide gözlenen/.test(await panel.locator(".strip").innerText()) && !(await panel.locator(".strip").innerText()).includes("ornekhaber"));
await tab.evaluate(() => { const i = document.createElement("input"); i.id = "page-input"; document.body.prepend(i); i.focus(); });
await tab.keyboard.type("2w");
check("writing in the page itself stays writing", (await tab.locator("#page-input").inputValue()) === "2w" && (await codesPressed()) === "H3,H5,E1");
await tab.evaluate(() => document.querySelector("#page-input").remove());
await panel.getByRole("button", { name: "Paneli kapat" }).click();
await strip("p1", "Yakala").click();
await panel.getByRole("button", { name: "Temizle" }).click();
check("clearing empties the keys too", (await codesPressed()) === "");

// --- choosing moves no word, nothing is cut, the panel sits on the window's edge ---------------------------
const wordsOfKeys = () => tab.evaluate(() => [...document.querySelector("nit-panel").shadowRoot.querySelectorAll(".key")].map((key) => {
  const k = key.getBoundingClientRect(), range = document.createRange(), tick = key.querySelector(":scope > .icon").getBoundingClientRect();
  range.selectNodeContents(key.querySelector(".name"));
  const rects = [...range.getClientRects()].filter((r) => r.width);
  return {
    places: rects.map((r) => [r.left - k.left, r.top - k.top, r.width].map(Math.round).join()).join(" "),
    cut: k.width > 0 && rects.some((r) => r.top < k.top - 1 || r.bottom > k.bottom + 1 || r.right > k.right + 1),
    under: tick.width > 0 && rects.some((r) => r.right + 3 > tick.left && r.left < tick.right && r.top + 2 < tick.bottom && r.bottom > tick.top),
  };
}));
for (const [width, height] of [[1440, 900], [1366, 650], [1152, 720], [1024, 768], [390, 844], [320, 640]]) {
  await tab.setViewportSize({ width, height });
  await tab.waitForTimeout(350);
  if (width < 900) await panel.locator('.tabs [data-for="H"]').click();
  const before = await wordsOfKeys();
  for (const key of "12345678") await tab.keyboard.press(key);
  await tab.waitForTimeout(200);
  const after = await wordsOfKeys();
  const bad = after.filter((k, i) => k.cut || k.under || k.places !== before[i].places).length;
  const fits = await panel.locator(".panel").evaluate((el) => el.scrollWidth <= el.clientWidth && Math.round(el.getBoundingClientRect().bottom) === innerHeight);
  check(`choosing a key moves and cuts no name, and the panel sits flush at ${width}×${height}`, bad === 0 && fits, `${bad} names`);
  for (const key of "12345678") await tab.keyboard.press(key);
}
await tab.setViewportSize({ width: 1280, height: 800 });
await tab.waitForTimeout(300);

// --- theme while open, and what the CSP leaves us --------------------------------------------------------
const shownTheme = () => tab.evaluate(() => [document.querySelector("nit-panel").dataset.theme, document.querySelector("nit-strip").dataset.theme].join());
for (const theme of ["dim", "black", "light"]) {
  await setTheme(theme);
  await tab.waitForTimeout(60);
  check(`the open panel and the buttons follow the ${theme} theme`, (await shownTheme()) === `${theme},${theme}`);
}
check("the page's CSP is in force", await tab.evaluate((url) => fetch(url).then(() => false, () => true), `${backend}/healthz`));
check("our typefaces load under it", await tab.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter((f) => f.family.replaceAll('"', "").startsWith("NIT") && f.status === "loaded").length === 4; }));

// --- the post stays in sight ------------------------------------------------------------------------------
await tab.keyboard.press("Escape");
await tab.evaluate(() => window.scrollTo(0, 0));
const whereIs = (id) => tab.evaluate((key) => {
  const r = document.querySelector(`#${key}`).getBoundingClientRect(), p = document.querySelector("nit-panel")?.shadowRoot.querySelector(".panel").getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, panel: p?.top ?? innerHeight, scroll: scrollY };
}, id);
await strip("p1", "Yakala").click();
await panel.locator("#nit-note").waitFor();
await tab.waitForTimeout(700);
const clear = await whereIs("p1");
check("a post the panel does not cover stays where it is", clear.scroll === 0 && clear.bottom <= clear.panel, JSON.stringify(clear));
await tab.keyboard.press("Escape");
await tab.emulateMedia({ reducedMotion: "reduce" });
await tab.evaluate(() => window.scrollTo(0, window.scrollY + document.querySelector("#p2").getBoundingClientRect().bottom - innerHeight));
await strip("p2", "Yakala").click();
await panel.locator("#nit-note").waitFor();
await tab.waitForTimeout(100);
const moved = await whereIs("p2");
check("a post under the panel is moved clear of it, at once with reduced motion", moved.bottom <= moved.panel && moved.top >= 53, JSON.stringify(moved));
check("reduced motion leaves no transition in the panel", await panel.locator(".key").first().evaluate((el) => getComputedStyle(el).transitionDuration === "0s"));
await tab.emulateMedia({ reducedMotion: null });
await tab.keyboard.press("Escape");

// --- an unfinished edge comes back ---------------------------------------------------------------------------
await strip("p2", "Kenar").click();
await panel.locator("#nit-mention").fill("yarim_kalan");
await panel.locator("#nit-edge-note").fill("kenar notu");
await panel.locator("#nit-tgt").fill("777");
await tab.keyboard.press("Escape");
await strip("p2", "Kenar").click();
check("an unfinished edge comes back for the same post",
  (await panel.locator("#nit-mention").inputValue()) === "yarim_kalan" && (await panel.locator("#nit-edge-note").inputValue()) === "kenar notu" &&
  (await panel.locator("#nit-tgt").inputValue()) === "777" && (await panel.locator("#nit-e-manual").isChecked()));
await panel.getByRole("button", { name: "Temizle" }).click();
check("and can be cleared", (await panel.locator("#nit-mention").inputValue()) === "" && (await panel.locator("#nit-e-0").isChecked()));
await tab.keyboard.press("Escape");

// --- answers that get lost or are bad news ---------------------------------------------------------------------
if (args.front) {
  const was = await records();
  await strip("p4", "Yakala").click();
  await fill("news", "H6");
  trick = { method: "POST", path: "/api/captures", lose: true };
  await tab.keyboard.press("Control+Enter");
  await alertText("aynı kayıt döner");
  await shot("09-answer-lost");
  check("the backend had written it all the same", (await records()) === was + 1);
  await panel.getByRole("button", { name: "Yeniden dene" }).click();
  await panel.getByText("ikinci bir kayıt açılmadı").waitFor({ timeout: 15000 });
  check("the retry brings back that record, not a second one", (await records()) === was + 1);
  await tab.keyboard.press("Escape");
  await strip("p4", "Yakala").click();
  await fill("news", "H6");
  for (const [status, detail, title] of [[500, "Diskte yer kalmadı.", "Kayıt tamamlanamadı"], [422, [{ loc: ["body", "note"], msg: "çok uzun" }], "Kayıt reddedildi"]]) {
    trick = { method: "POST", path: "/api/captures", answer: { status, body: { detail } } };
    await panel.locator(".foot .primary").click();
    await alertText(title);
    check(`HTTP ${status} is said in words, with a retry`, await panel.getByRole("button", { name: "Yeniden dene" }).isVisible(), (await panel.locator(".reason").innerText()));
  }
  check("and the form is still filled", (await codesPressed()) === "H6");
  await tab.keyboard.press("Escape");
  await strip("p4", "Yakala").click();
  await panel.getByRole("button", { name: "Temizle" }).click();
  await tab.keyboard.press("Escape");
}

// --- a post from the future: this computer's clock is behind -------------------------------------------------------
await tab.evaluate(() => document.querySelector("#p6 time").setAttribute("datetime", "2099-01-01T00:00:00.000Z"));
await strip("p6", "Yakala").click();
await fill("viral", "I1");
await tab.keyboard.press("Control+Enter");
await panel.getByText("Kanıt kaydedildi").waitFor({ timeout: 15000 });
check("a clock that is behind is pointed out", await panel.getByText("saati gönderinin zamanından geride").isVisible());
await tab.keyboard.press("Escape");
await tab.evaluate(() => document.querySelector("#p6 time").setAttribute("datetime", "2026-07-19T09:30:00.000Z"));

// --- pixel by pixel: nothing of ours is in the evidence ------------------------------------------------------------
if (dataDir) {
  // One post per place the buttons can take, one per theme.
  for (const [id, theme, width] of [["p2", "light", 1280], ["p3", "dim", 1280], ["p6", "black", 390], ["p6", "light", 1280]]) {
    await tab.setViewportSize({ width, height: 800 });
    await setTheme(theme);
    await tab.waitForTimeout(350);
    const shape = await tab.locator(`#${id} nit-strip`).getAttribute("data-shape");
    await strip(id, "Yakala").click();
    await fill("news", "H2");
    if (id === "p3") await panel.locator("#nit-restid").fill("555");
    await tab.mouse.move(2, 2);
    await tab.keyboard.press("Control+Enter");
    await panel.getByText("Kanıt kaydedildi").waitFor({ timeout: 15000 });
    const name = (await panel.locator(".stamp .mono").first().innerText()).trim();
    if (id === "p2") check("a capture says so too when its quote was recorded before", await panel.getByText("daha önce de kaydedilmişti (kenar #1)").isVisible());
    const withLabel = readPng(await tab.screenshot());
    await oursHidden(true);
    await tab.waitForTimeout(120);
    const clean = readPng(await tab.screenshot());
    const box = await placeOf(id);
    await oursHidden(false);
    const entries = (await post("/api/exports/manifest")).entries;
    const { evidence_id } = entries.find((e) => e.role === "primary" && e.path.endsWith(`/${name}.png`));
    const image = (role) => readPng(readFileSync(join(dataDir, entries.find((e) => e.evidence_id === evidence_id && e.role === role).path)));
    const images = { crop: image("primary"), viewport: image("viewport") };
    const inCrop = pieceOf(clean, images.crop, box);
    check(`${id} (${shape}, ${theme}, ${width}): the crop is the bare post, pixel by pixel`, differing(images.crop, inCrop) === 0, `${images.crop.width}×${images.crop.height}, ${differing(images.crop, inCrop)} differ`);
    check(`${id} (${shape}, ${theme}, ${width}): the full picture is the bare page`, differing(images.viewport, clean) === 0, `${images.viewport.width}×${images.viewport.height}, ${differing(images.viewport, clean)} differ`);
    check("the comparison sees our panel when it is there", differing(withLabel, clean) > 1000, `${differing(withLabel, clean)} differ`);
    await tab.keyboard.press("Escape");
  }
  await tab.setViewportSize({ width: 1280, height: 800 });
  await setTheme("light");
  await tab.waitForTimeout(350);
}

// --- themes and widths, for the eye --------------------------------------------------------------
for (const theme of ["light", "dim", "black"]) {
  await setTheme(theme);
  await tab.evaluate(() => window.scrollTo(0, 0));
  await shot(`10-strips-${theme}`);
  await strip("p1", "Yakala").click();
  await fill("news", "H2");
  await shot(`11-panel-${theme}`);
  await tab.keyboard.press("Escape");
}
await tab.setViewportSize({ width: 390, height: 844 });
await tab.waitForTimeout(400);
await shot("12-narrow-strips");
await strip("p4", "Yakala").click();
await panel.locator("#nit-category").waitFor();
await panel.locator(".foot .primary").click();
await alertText("Bir kategori seçin");
check("the first missing field has the focus", await tab.evaluate(() => document.querySelector("nit-panel").shadowRoot.activeElement?.name === "nit-category"));
await shot("13-narrow-problems");
await tab.keyboard.press("Escape");
await tab.setViewportSize({ width: 1280, height: 800 });

// --- backend restarted with another phase while the panel is open -------------------------------
if (args.managed) {
  await strip("p1", "Yakala").click();
  await panel.getByText("aşama VK1").waitFor();
  await fill("news", "H1");
  console.log("@@backend VK2");
  await waitForBackend("VK2");
  await panel.getByRole("button", { name: "Kanıtı kaydet" }).click();
  await panel.getByText("aşama değişti").waitFor({ timeout: 15000 });
  check("a restarted backend is noticed before anything is stamped", await panel.getByText("aşama VK2").isVisible());
  check("the choices survive it", await panel.locator("#nit-code-H1").isChecked());
  await shot("14-restarted");
  await tab.keyboard.press("Escape");
}

// --- backend side ------------------------------------------------------------------
const manifest = await (await fetch(`${backend}/api/exports/manifest?verify=true`)).json();
check("manifest verify: all files match", manifest.all_ok === true, `${manifest.entries.length} entries`);
const caseFile = await (await fetch(`${backend}/api/exports/accounts/1234567890123456789/case-file.json`)).json();
const first = caseFile.evidence[0];
check("evidence row: codes, category, phase, version", JSON.stringify(first.codes) === '["H1","H4"]' && first.category === "news" && first.taxonomy_version === "1.1", JSON.stringify({ codes: first.codes, phase: first.phase }));
check("inline quote edge stored", caseFile.edges.some((e) => e.edge_type === "quote" && e.target_handle_raw === "kaynakhesap" && e.evidence_id === caseFile.evidence[1].evidence_id));

if (dataDir) {
  const primary = readFileSync(join(dataDir, first.files.primary.path));
  check("primary file hash = recorded hash", createHash("sha256").update(primary).digest("hex") === first.files.primary.sha256);
  const crop = readPng(primary);
  const rect = await tab.evaluate(() => { const r = document.querySelector("#p1").getBoundingClientRect(); return { w: r.width, h: r.height }; });
  check("crop size = post size × dpr", Math.abs(crop.width - Math.round(rect.w)) <= 1 && Math.abs(crop.height - Math.round(rect.h)) <= 1, `${crop.width}×${crop.height} vs ${rect.w}×${rect.h}`);
  await setTheme("light"); // as it was when this was captured
  await tab.evaluate(() => window.scrollTo(0, 0));
  await oursHidden(true);
  await tab.waitForTimeout(150);
  const ours = differing(crop, pieceOf(readPng(await tab.screenshot()), crop, await placeOf("p1")));
  await oursHidden(false);
  check("no panel or button pixels in the crop", ours === 0, `${ours} pixels differ from the bare post`);
  writeFileSync(join(out, "crop-p1.png"), primary);
}

// --- the extension is updated under an open page --------------------------------------
const noise = consoleErrors.filter((text) => !text.includes("Content Security Policy") && !text.includes("Failed to fetch"));
check("no errors in the console", noise.length === 0, noise.join(" | "));
const worker = ctx.serviceWorkers()[0];
if (worker) {
  await worker.evaluate(() => chrome.runtime.reload()).catch(() => {});
  await tab.waitForTimeout(1500);
  await strip("p2", "Kenar").click();
  await tab.keyboard.press("Control+Enter");
  await alertText("Sayfanın yenilenmesi gerekiyor");
  await shot("15-extension-updated");
  check("an updated extension asks for a reload of the page", await panel.getByRole("button", { name: "Sayfayı yenile" }).isVisible());
}

await ctx.close();
writeFileSync(join(out, "e2e-report.json"), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
