// A page laid out like X, for the end-to-end test: invented accounts and posts,
// X's column widths, its three themes (written into body's style, as X does) and
// a content security policy as strict as X's. Nothing here is a capture of x.com.

const icon = (path) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="${path}"/></svg>`;
const ICONS = {
  reply: icon("M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"),
  repost: icon("m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"),
  like: icon("M12 20s-7.5-4.6-9-9.2C1.8 7 4.5 4.5 7.3 4.5c2 0 3.7 1.1 4.7 2.8 1-1.7 2.7-2.8 4.7-2.8 2.8 0 5.5 2.5 4.3 6.3C19.5 15.4 12 20 12 20Z"),
  views: icon("M4 20V10M10 20V4M16 20v-8M22 20V7"),
  more: icon("M5 12h.01M12 12h.01M19 12h.01"),
};

const bridge = `<div data-testid="tweetPhoto" class="media"><svg viewBox="0 0 520 250" role="img" aria-label="Uydurma görsel: köprü çizimi" style="display:block;width:100%">
  <rect width="520" height="250" fill="#e9c6a8"/><path d="M0 170 90 130l70 30 90-45 110 50 80-25 80 30v80H0Z" fill="#6f8795"/><rect y="190" width="520" height="60" fill="#3f6073"/>
  <path d="M0 178h520" stroke="#22323c" stroke-width="7"/><path d="M130 60v140M390 60v140" stroke="#22323c" stroke-width="9"/>
  <path d="M0 170Q70 150 130 66q130 190 260 0 60 84 130 104" fill="none" stroke="#22323c" stroke-width="3"/></svg></div>`;

const avatar = (letter, color, size = 40) => `<div data-testid="Tweet-User-Avatar" class="avatar" style="background:${color};width:${size}px;height:${size}px">${letter}</div>`;
const author = ({ name, handle, id, when, ago }) => `
  <div data-testid="User-Name" class="author">
    <a href="/${handle}" role="link" class="shown-name"><span>${name}</span></a>
    <a href="/${handle}" role="link"><span>@${handle}</span></a><span>·</span>
    <a href="/${handle}/status/${id}" role="link"><time datetime="${when}">${ago}</time></a>
  </div>`;
const follow = (restId, handle, shown = false) =>
  restId ? `<button data-testid="${restId}-follow" aria-label="Takip et @${handle}" class="follow" ${shown ? "" : "hidden"}>Takip et</button>` : "";
const counts = (values) => `<div role="group" class="counts">${["reply", "repost", "like", "views"].map((k, i) => `<button type="button">${ICONS[k]}<span>${values[i]}</span></button>`).join("")}</div>`;

/** A timeline row: picture on the left, everything else beside it. */
const row = (p) => `
<article data-testid="tweet" id="${p.key}" ${p.open ? `data-open="1"` : ""} ${p.style ? `style="${p.style}"` : ""}>
  <div class="cols">${avatar(p.letter, p.color)}
    <div class="col">
      <div class="top">${author(p)}<div class="header-actions">${p.actions ?? ""}<button type="button" aria-label="Daha fazla">${ICONS.more}</button></div></div>
      ${follow(p.restId, p.handle)}
      <div data-testid="tweetText"><span>${p.text}</span></div>${p.extra ?? ""}
      ${counts(p.counts)}
    </div></div>
</article>`;

/** The post's own page: text over the full width, no free column. */
const detail = (p) => `
<article data-testid="tweet" id="${p.key}">
  <div class="cols">${avatar(p.letter, p.color)}<div class="col"><div class="top"><div data-testid="User-Name" class="author stacked">
    <a href="/${p.handle}" role="link" class="shown-name"><span>${p.name}</span></a><a href="/${p.handle}" role="link"><span>@${p.handle}</span></a></div>
    <div class="header-actions">${follow(p.restId, p.handle, true)}<button type="button" aria-label="Daha fazla">${ICONS.more}</button></div></div></div></div>
  <div data-testid="tweetText" class="large"><span>${p.text}</span></div>
  <div class="stamp-line"><a href="/${p.handle}/status/${p.id}" role="link"><time datetime="${p.when}">${p.ago}</time></a></div>
  ${counts(p.counts)}
</article>`;

const quote = `<div role="link" tabindex="0" class="quote">
    <div data-testid="User-Name" class="author"><span class="shown-name">Kaynak Hesap</span> <span>@kaynakhesap</span> <time datetime="2026-07-01T10:00:00.000Z">1 Tem</time></div>
    <div data-testid="tweetText"><span>Yeni hat sonbaharda açılıyor, tarife henüz belli değil.</span></div>
  </div>`;

const news = { name: "Örnek Haber Hesabı", handle: "ornekhaber", restId: "1234567890123456789", letter: "Ö", color: "#47606e" };
const posts = [
  row({ ...news, key: "p1", open: true, id: "1811111111111111111", when: "2026-07-14T18:03:00.000Z", ago: "3s", counts: ["214", "1,9 B", "6,1 B", "412 B"],
    text: "SON DAKİKA | Köprüde trafik durdu, sürücüler saatlerdir bekliyor. Görüntüler az önce geldi.", extra: bridge }),
  row({ ...news, key: "p2", id: "1811111111111111122", when: "2026-07-15T08:00:00.000Z", ago: "1s", counts: ["88", "340", "1,2 B", "74 B"], text: "Bakın ne demiş. Yorum sizin.", extra: quote }),
  row({ name: "Kurgu Magazin", handle: "takipedilen", letter: "K", color: "#7b4f78", key: "p3", id: "1811111111111111133", when: "2026-07-16T09:30:00.000Z", ago: "42dk",
    counts: ["12", "9", "280", "19 B"], text: "Ünlü oyuncunun son hali gündem oldu!" }),
  row({ name: "Uzun Yazan Çok Uzun Görünen Adlı Hesap", handle: "uzunyazanhesap1", restId: "2234567890123456789", letter: "U", color: "#5a6b45", key: "p4",
    id: "1811111111111111144", when: "2026-07-17T09:30:00.000Z", ago: "20dk", counts: ["31", "55", "310", "21 B"],
    actions: `<button type="button" class="subscribe">Abone ol</button>`,
    text: `${"Çok uzun bir gönderi metni; panelde taşmadan okunmalı. ".repeat(6)}https://ornek.example/${"cokuzunbirbaglanti".repeat(8)}`,
    extra: `<button type="button" data-testid="tweet-text-show-more-link" class="more-text">Daha fazla göster</button>` }),
  row({ ...news, key: "p5", id: "1811111111111111155", when: "2026-07-18T09:30:00.000Z", ago: "5dk", counts: ["3", "1", "20", "1,1 B"],
    text: "Yapışkan başlığın altında kalan gönderi", style: "height:300px;box-sizing:border-box" }),
  detail({ name: "Gönderi Sayfası Hesabı", handle: "gonderisayfasi", restId: "3234567890123456789", letter: "G", color: "#8a5a3b", key: "p6", id: "1811111111111111166",
    when: "2026-07-19T09:30:00.000Z", ago: "12:30 · 19 Tem 2026", counts: ["40", "61", "912", "88 B"],
    text: "Gönderinin kendi sayfasında metin bütün genişliği kaplar; düğmelere boş bir sütun kalmaz." }),
];

export const THEMES = { light: ["#ffffff", ""], dim: ["#15202b", "dim"], black: ["#000000", "black"] };

const NONCE = "fixture";
/** Styles may be inline on X; scripts, fonts and connections may not come from anywhere else. */
export const CSP = [
  "default-src 'self'", "connect-src 'self'", "font-src 'self'", "img-src 'self' blob: data:", "style-src 'self' 'unsafe-inline'",
  `script-src 'self' 'nonce-${NONCE}'`, "object-src 'none'", "frame-src 'self'", "base-uri 'self'",
].join("; ");

export const page = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>X fixture</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  :root{--bg:#fff;--text:#0f1419;--soft:#536471;--line:#eff3f4;--card:#f7f9f9;--solid:#0f1419;--on-solid:#fff}
  :root.dim{--bg:#15202b;--text:#f7f9f9;--soft:#8b98a5;--line:#38444d;--card:#1e2732;--solid:#eff3f4;--on-solid:#0f1419}
  :root.black{--bg:#000;--text:#e7e9ea;--soft:#71767b;--line:#2f3336;--card:#16181c;--solid:#eff3f4;--on-solid:#0f1419}
  *{box-sizing:border-box} body{margin:0;color:var(--text);font:15px/20px "Segoe UI",system-ui,sans-serif} a{color:inherit;text-decoration:none}
  button{font:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer}
  .page{display:flex;justify-content:center;min-height:100vh}
  nav{width:275px;padding:8px 12px;position:sticky;top:0;height:100vh;font-size:20px;line-height:24px} nav span{display:block;padding:12px} nav b{display:block;margin-top:14px;width:230px;padding:14px;border-radius:99px;background:var(--solid);color:var(--on-solid);text-align:center;font-size:17px}
  main{width:600px;max-width:100%;border:solid var(--line);border-width:0 1px}
  aside{width:350px;margin-left:30px;padding-top:12px} aside div{border:1px solid var(--line);border-radius:16px;padding:12px 16px;color:var(--soft)} aside b{display:block;font-size:20px;line-height:24px;margin-bottom:10px;color:var(--text)}
  @media(max-width:1050px){aside{display:none}} @media(max-width:760px){nav{display:none}}
  header{position:sticky;top:0;z-index:2;height:53px;display:grid;grid-template-columns:1fr 1fr;place-items:center;border-bottom:1px solid var(--line);background:var(--bg);color:var(--soft)} header b{color:var(--text)}
  article{display:flex;flex-direction:column;position:static;padding:12px 16px 10px;border-bottom:1px solid var(--line);cursor:pointer;overflow:hidden}
  .cols{display:flex;gap:8px}.col{flex:1;min-width:0}.avatar{flex:none;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:700}
  .top{display:flex;justify-content:space-between;gap:8px}.author{display:flex;gap:4px;min-width:0;white-space:nowrap;color:var(--soft)}.author.stacked{flex-direction:column;gap:0}
  .shown-name{font-weight:700;color:var(--text);overflow:hidden;text-overflow:ellipsis;min-width:0}.header-actions{display:flex;gap:10px;align-items:flex-start;color:var(--soft)}
  .subscribe,.follow:not([hidden]){white-space:nowrap;border-radius:16px;background:var(--solid);color:var(--on-solid);font-weight:700;font-size:14px;padding:3px 13px}
  [data-testid=tweetText]{overflow-wrap:anywhere}.large{font-size:17px;line-height:24px;margin-top:12px}.stamp-line{color:var(--soft);margin-top:12px}.more-text{color:#1d9bf0}
  .media{margin-top:12px;border:1px solid var(--line);border-radius:16px;overflow:hidden}.quote{margin-top:12px;border:1px solid var(--line);border-radius:16px;padding:10px 12px}
  .counts{display:flex;justify-content:space-between;max-width:440px;margin-top:12px;color:var(--soft);font-size:13px}.counts button{display:flex;gap:6px;align-items:center}
</style></head><body style="background-color:#ffffff"><div class="page">
<nav><span><b style="all:unset;font-weight:700">Ana sayfa</b></span><span>Keşfet</span><span>Bildirimler</span><span>Sohbet</span><span>Profil</span><b>Gönder</b></nav>
<main><header><b>Sana özel</b><span>Takip edilenler</span></header>${posts.join("")}<div style="height:1400px"></div></main>
<aside><div><b>Neler oluyor?</b>Uydurma gündem · Köprü bakımı<br>Uydurma gündem · Yaz tarifesi</div></aside></div>
<script nonce="${NONCE}">
  document.querySelector("[data-open]").addEventListener("click", () => (location.hash = "navigated"));
  // Stand-in for X's one-letter shortcuts, which listen on the document.
  window.xKeys = [];
  for (const type of ["keydown", "keypress", "keyup"]) document.addEventListener(type, (e) => window.xKeys.push(e.key), true);
  window.setTheme = (background, name) => { document.documentElement.className = name; document.body.style.backgroundColor = background; };
</script></body></html>`;
