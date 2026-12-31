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
// Playwright from the fixture below (synthetic markup, see test/fixtures.ts).
// The backend-down path runs first, before the backend is reachable, when
// --down-first is given and the backend is started by the caller afterwards.

import { chromium } from "playwright-core";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";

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

const author = (name, handle, postId, datetime) => `
  <div data-testid="User-Name" style="display:flex;gap:6px;align-items:baseline">
    <a href="/${handle}" role="link"><span style="font-weight:700">${name}</span></a>
    <a href="/${handle}" role="link"><span>@${handle}</span></a><span>·</span>
    <a href="/${handle}/status/${postId}" role="link"><time datetime="${datetime}">3s</time></a>
  </div>`;
const page = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>X fixture</title>
<style>
  body{margin:0;background:#ffffff;color:#536471;font:15px system-ui,sans-serif}
  main{width:600px;margin:0 auto;border-left:1px solid #eff3f4;border-right:1px solid #eff3f4}
  article{background:#f4f7fa;padding:14px 16px;border-bottom:1px solid #d9e1e8;cursor:pointer}
  a{color:#1d6fb8;text-decoration:none}
  [data-testid=tweetText]{overflow-wrap:anywhere;margin-top:6px;color:#1d4f91;line-height:1.4}
  .quote{margin-top:10px;border:1px solid #c9d6e2;border-radius:12px;padding:10px;background:#eaf1f7}
  header{position:sticky;top:0;z-index:5;height:53px;background:#ffd400}
  .actions{position:absolute;top:12px;right:16px;display:flex;gap:8px}
  .actions button{height:32px;border-radius:16px;border:0;background:#0f1419;color:#fff;font-weight:700;padding:0 14px}
  html.dim body{background:#15202b;color:#8b98a5} html.dim article{background:#15202b;border-color:#38444d} html.dim main{border-color:#38444d}
  html.dark body{background:#000;color:#71767b} html.dark article{background:#000;border-color:#2f3336} html.dark main{border-color:#2f3336}
  html.dim [data-testid=tweetText],html.dark [data-testid=tweetText]{color:#e7e9ea}
  html.dim .actions button,html.dark .actions button{background:#eff3f4;color:#0f1419}
  main{max-width:100%}
  .media{height:160px;margin-top:10px;border-radius:12px;background:linear-gradient(135deg,#7fb3e6,#2a6db0)}
</style></head><body><main>
<header></header>
<article data-testid="tweet" id="p1" onclick="location.hash='navigated'">
  ${author("Örnek Haber Hesabı", "ornekhaber", "1811111111111111111", "2026-07-14T18:03:00.000Z")}
  <button data-testid="1234567890123456789-follow" aria-label="Takip et @ornekhaber" style="float:right;color:#1d6fb8;background:#fff;border:1px solid #1d6fb8;border-radius:12px">Takip et</button>
  <div data-testid="tweetText"><span>Son dakika: köprüde trafik durdu, görüntüler 2019'dan.</span></div>
  <div class="media"></div>
</article>
<article data-testid="tweet" id="p2">
  ${author("Örnek Haber Hesabı", "ornekhaber", "1811111111111111122", "2026-07-15T08:00:00.000Z")}
  <button data-testid="1234567890123456789-follow" aria-label="Takip et @ornekhaber" style="float:right;color:#1d6fb8;background:#fff;border:1px solid #1d6fb8;border-radius:12px">Takip et</button>
  <div data-testid="tweetText"><span>Bakın ne demiş</span></div>
  <div role="link" tabindex="0" class="quote">
    <div data-testid="User-Name"><span>Kaynak Hesap</span> <span>@kaynakhesap</span> <time datetime="2026-07-01T10:00:00.000Z">1 Tem</time></div>
    <div data-testid="tweetText"><span>orijinal iddia</span></div>
  </div>
</article>
<article data-testid="tweet" id="p3">
  ${author("Takip Edilen", "takipedilen", "1811111111111111133", "2026-07-16T09:30:00.000Z")}
  <div data-testid="tweetText"><span>Zaman akışı satırı: kimlik bağlantısı yok.</span></div>
</article>
<article data-testid="tweet" id="p4">
  <div class="actions"><button>Abone ol</button><button>⋯</button></div>
  ${author("Uzun Yazan Çok Uzun Görünen Adlı Hesap", "uzunyazanhesap1", "1811111111111111144", "2026-07-17T09:30:00.000Z")}
  <button data-testid="2234567890123456789-follow" aria-label="Takip et @uzunyazanhesap1" hidden>Takip et</button>
  <div data-testid="tweetText"><span>${"Çok uzun bir gönderi metni; panelde taşmadan okunmalı. ".repeat(12)}</span><span>https://ornek.example/${"cokuzunbirbaglanti".repeat(8)}</span></div>
  <button data-testid="tweet-text-show-more-link">Daha fazla göster</button>
</article>
<article data-testid="tweet" id="p5" style="height:300px;box-sizing:border-box">
  ${author("Örnek Haber Hesabı", "ornekhaber", "1811111111111111155", "2026-07-18T09:30:00.000Z")}
  <button data-testid="1234567890123456789-follow" aria-label="Takip et @ornekhaber" hidden>Takip et</button>
  <div data-testid="tweetText"><span>Yapışkan başlığın altında kalan gönderi</span></div>
</article>
<div style="height:1400px"></div>
</main><script>
  // Stand-in for X's one-letter shortcuts, which listen on the document.
  window.xKeys = [];
  for (const type of ["keydown", "keypress", "keyup"]) document.addEventListener(type, (e) => window.xKeys.push(e.key), true);
</script></body></html>`;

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

// A kept profile would run the previous build's service worker, on its old port.
rmSync(join(out, "profile"), { recursive: true, force: true, maxRetries: 5 });
const ctx = await chromium.launchPersistentContext(join(out, "profile"), {
  ...(args.headless ? { channel: "chromium", headless: true } : { executablePath: browserPath, headless: false }),
  viewport: args.headless ? { width: 1280, height: 800 } : null,
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, "--window-size=1280,900", "--force-device-scale-factor=1"],
});
await ctx.route("https://x.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: page }));
const tab = ctx.pages()[0] ?? (await ctx.newPage());
await tab.goto("https://x.com/ornekhaber/status/1811111111111111111");
await tab.waitForSelector("nit-strip", { timeout: 10000 });
check("buttons injected on every post", (await tab.locator("nit-strip").count()) === 5);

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
const fill = async (category, ...codes) => {
  await panel.locator("#nit-category").waitFor({ timeout: 10000 });
  await panel.locator("#nit-category").selectOption(category);
  for (const code of codes) await panel.locator(`#nit-code-${code}`).check();
};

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
check("identity verified from the follow anchor", await panel.getByText("1234567890123456789").isVisible());
await panel.getByRole("button", { name: "Kanıtı kaydet" }).click();
check("validation lists missing fields", (await panel.locator(".notice.warn li").count()) === 2);
await panel.locator("#nit-category").selectOption("news");
await panel.locator('label[for="nit-code-H1"]').click();
await panel.locator('label[for="nit-code-H4"]').click();
await panel.locator("#nit-note").fill("E2E: eski görüntü güncel gibi sunulmuş");
await tab.screenshot({ path: join(out, "02-panel-filled.png") });
await panel.getByRole("button", { name: "Kanıtı kaydet" }).click();
await panel.getByText("Kanıt kaydedildi").waitFor({ timeout: 15000 });
const stampText = await panel.locator(".stamp").innerText();
check("stamp shows canonical name and hash", /1234567890123456789-0001/.test(stampText) && /sha256 [0-9a-f]{12}/.test(stampText), stampText.replace(/\n/g, " | "));
await tab.screenshot({ path: join(out, "03-stamp.png") });
await panel.getByRole("button", { name: "Kapat", exact: true }).click();

// --- quote post: inline edge ------------------------------------------------------
await tab.locator("#p2 nit-strip button", { hasText: "Yakala" }).click();
await panel.locator("#nit-category").waitFor();
check("quote detected as inline edge", await panel.getByText("@kaynakhesap").isVisible());
await panel.locator("#nit-category").selectOption("agenda");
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
await tab.keyboard.press("Escape");

// --- the page must not hear what is typed in the panel -------------------------------
await strip("p4", "Yakala").click();
await panel.locator("#nit-note").click();
await tab.evaluate(() => (window.xKeys = []));
await tab.keyboard.type("ltn yazarken");
check("typing in the panel reaches no page shortcut", (await tab.evaluate(() => window.xKeys.length)) === 0);
check("the note holds what was typed", (await panel.locator("#nit-note").inputValue()) === "ltn yazarken");
check("shortened post text is pointed out", await panel.getByText("X bu metni kısaltmış").isVisible());
check("no sideways scroll in the panel", await panel.locator(".body").evaluate((el) => el.scrollWidth <= el.clientWidth));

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
const before = (await post("/api/exports/manifest")).entries.length;
await strip("p5", "Yakala").click();
await fill("news", "H1");
await tab.evaluate(() => {
  for (const a of document.querySelectorAll("#p5 a[href*='/status/']")) a.setAttribute("href", "/ornekhaber/status/1811111111111111199");
});
await tab.keyboard.press("Control+Enter");
await alertText("Gönderi artık sayfada değil");
await shot("08-post-gone");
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
check("neither failure left a record", (await post("/api/exports/manifest")).entries.length === before);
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
const gap = await tab.evaluate(() => {
  const s = document.querySelector("#p4 nit-strip").getBoundingClientRect(), a = document.querySelector("#p4 .actions").getBoundingClientRect();
  return a.left - s.right;
});
check("our buttons do not cover the post's own", gap >= 0, `${gap}px apart`);

// --- themes and widths, for the eye --------------------------------------------------------------
for (const theme of ["light", "dim", "dark"]) {
  await tab.evaluate((t) => (document.documentElement.className = t), theme);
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
check("the first missing field has the focus", await tab.evaluate(() => document.querySelector("nit-panel").shadowRoot.activeElement?.id === "nit-category"));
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
  let dark = 0;
  for (let y = 0; y < crop.height; y++) for (let x = 0; x < crop.width; x++) {
    const [r, g, b] = crop.at(x, y);
    if (r < 40 && g < 40 && b < 45) dark++;
  }
  check("no panel or button pixels in the crop", dark === 0, `${dark} dark pixels`);
  writeFileSync(join(out, "crop-p1.png"), primary);
}

await ctx.close();
writeFileSync(join(out, "e2e-report.json"), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
