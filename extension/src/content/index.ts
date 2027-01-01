/**
 * Content script entry: decorate posts with [Yakala] / [Kenar] and open the
 * panel on click.
 *
 * The MutationObserver ONLY decorates (x-dom-extraction rule 7): it adds a
 * small button strip and never reads post content. Extraction runs inside the
 * click handlers (opening the panel, then saving), on the post the user chose.
 */

import type { ProbeResponse, TabRequest } from "../shared/messages";
import { h, icon } from "./dom";
import { loadFonts } from "./fonts";
import { openCaptureOverlay, openEdgeOverlay, setPanelTheme, shotDone, type CaptureHooks, type PostHooks } from "./overlay";
import { findSpot } from "./placement";
import { watchTheme, type Theme } from "./theme";
import { bringIntoView, keepClear, measure } from "./viewport";
import { extractPermalink, extractPost, findArticles, headerActionsLeft, layoutOf } from "./x-dom";

const STRIP = "nit-strip";
const STRIP_CSS = `
:host {
  all: initial; position: absolute; z-index: 1; display: block;
  --face: #FBFDFE; --face-low: #E3EBF1; --ink: #16232E; --edge: #8195A5; --rim: #C2CFD9; --focus: #2F3AA8;
}
:host([data-theme="dim"]), :host([data-theme="black"]) {
  --face: #44545F; --face-low: #3A4954; --ink: #F2F7FA; --edge: #0E161C; --rim: #5E7180; --focus: #FFFFFF;
}
:host([data-shape="own"]) { position: relative; padding: 6px 0 9px; }
.strip { display: flex; gap: 4px; }
:host([data-shape="stack"]) .strip { flex-direction: column; }
button {
  all: unset; box-sizing: border-box; cursor: pointer; display: grid; place-items: center;
  touch-action: manipulation; -webkit-tap-highlight-color: transparent; user-select: none;
  height: 24px; width: 52px; border-radius: 6px;
  font: 600 12px/1 "NIT Sans", "Segoe UI", system-ui, sans-serif; color: var(--ink);
  background: linear-gradient(var(--face), var(--face-low));
  box-shadow: inset 0 0 0 1px var(--rim), 0 2px 0 var(--edge);
  transition: transform 70ms ease-out, box-shadow 70ms ease-out;
}
button:active { transform: translateY(2px); box-shadow: inset 0 0 0 1px var(--rim), 0 0 0 var(--edge); }
button:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.icon { display: none; width: 16px; height: 16px; }
:host([data-shape="pair"]) button { width: 24px; }
:host([data-shape="pair"]) .icon { display: block; }
:host([data-shape="pair"]) .name { position: absolute; clip-path: inset(50%); }
@media (hover: hover) and (pointer: fine) { button:hover { background: var(--face); } }
@media (forced-colors: active) { button { border: 1px solid ButtonText; } }
@media (prefers-reduced-motion: reduce) { button { transition: none; } }
`;

type Action = "capture" | "edge";

const stripOf = (article: Element) => article.querySelector<HTMLElement>(`:scope > ${STRIP}`);

/**
 * X reuses and redraws rows while scrolling, so the element that was clicked may
 * hold another post by the time of saving. The post id decides, not the element.
 */
class PostRef {
  private readonly postId: string | null;
  constructor(private article: Element) {
    this.postId = extractPermalink(article)?.value.postId ?? null;
  }

  current(): Element | null {
    const holds = (el: Element) => this.postId !== null && extractPermalink(el)?.value.postId === this.postId;
    if (this.article.isConnected && holds(this.article)) return this.article;
    const found = findArticles(document).find(holds);
    if (found) this.article = found;
    return found ?? null;
  }

  button(action: Action): HTMLElement | null {
    const article = this.current();
    return (article && stripOf(article)?.shadowRoot?.querySelector<HTMLElement>(`[data-action="${action}"]`)) ?? null;
  }
}

let theme: Theme = "light";

/** The post being photographed right now; the worker asks where it is. */
let subject: PostRef | null = null;

/** Taken out of the layout, not only out of sight: a row our buttons added must not be in the evidence. */
function showStrips(visible: boolean): void {
  for (const strip of document.querySelectorAll<HTMLElement>(STRIP)) strip.style.display = visible ? "" : "none";
}

function postHooks(ref: PostRef, action: Action): PostHooks {
  return {
    opener: () => ref.button(action),
    article: () => ref.current(),
    keepClear(panelTop) {
      const article = ref.current();
      if (article) keepClear(article, panelTop);
    },
  };
}

function captureHooks(ref: PostRef): CaptureHooks {
  return {
    ...postHooks(ref, "capture"),
    async prepare() {
      const article = ref.current();
      if (!article) return null;
      subject = ref;
      showStrips(false);
      await bringIntoView(article);
      const still = ref.current();
      return still && extractPost(still);
    },
    restore() {
      subject = null;
      showStrips(true);
    },
  };
}

chrome.runtime.onMessage.addListener((message: TabRequest, _sender, sendResponse) => {
  if (message.type === "SHOT_PROBE") {
    // Rows drawn since the last frame get no buttons while `subject` is set.
    const article = subject?.current();
    sendResponse((article ? measure(article) : null) satisfies ProbeResponse);
  } else if (message.type === "SHOT_DONE") {
    showStrips(true);
    shotDone();
  }
});

/** The whole article is a link on X; using our buttons must not open the post. */
function stop(event: Event): void {
  event.stopPropagation();
}

function buildStrip(article: Element): HTMLElement {
  const button = (action: Action, label: string, title: string) =>
    h(
      "button",
      {
        type: "button", title, "data-action": action, "aria-haspopup": "dialog",
        onclick: (event) => {
          event.preventDefault();
          event.stopPropagation();
          const ref = new PostRef(article);
          if (action === "capture") openCaptureOverlay(extractPost(article), captureHooks(ref));
          else openEdgeOverlay(extractPost(article), postHooks(ref, "edge"));
        },
      },
      icon(action),
      h("span", { class: "name" }, label),
    );
  const host = document.createElement(STRIP);
  host.lang = "tr";
  host.dataset.theme = theme;
  host.attachShadow({ mode: "open" }).append(
    h("style", {}, STRIP_CSS),
    h(
      "div",
      { class: "strip" },
      button("capture", "Yakala", "Bu gönderiyi kanıt olarak kodla ve kaydet"),
      button("edge", "Kenar", "Bu gönderideki etkileşimi kenar olarak kaydet"),
    ),
  );
  for (const type of ["pointerdown", "mousedown", "mouseup", "keydown", "keypress", "keyup"]) host.addEventListener(type, stop);
  return host;
}

function decorate(article: HTMLElement): void {
  if (stripOf(article)) return;
  if (getComputedStyle(article).position === "static") article.style.position = "relative";
  article.append(buildStrip(article));
}

/** Free space first, never on the post's words or X's own buttons. All reads, then all writes. */
function place(articles: Element[]): void {
  const spots = articles.map((article) => {
    const strip = stripOf(article);
    const { avatar, taken } = layoutOf(article, strip);
    const { left, top, right, bottom } = article.getBoundingClientRect();
    // Without the row we may have added, or the answer would depend on itself.
    const added = strip?.dataset.shape === "own" ? strip.offsetHeight : 0;
    return { strip, spot: findSpot({ left, top, right, bottom: bottom - added }, avatar, headerActionsLeft(article), taken) };
  });
  for (const { strip, spot } of spots) {
    if (!strip) continue;
    strip.dataset.shape = spot.shape;
    strip.style.left = spot.shape === "own" ? "" : `${spot.left}px`;
    strip.style.top = spot.shape === "own" ? "" : `${spot.top}px`;
  }
}

let scheduled = false;
function scan(): void {
  scheduled = false;
  if (subject) return schedule(); // no new buttons in the picture
  const articles = findArticles(document);
  for (const article of articles) decorate(article as HTMLElement);
  place(articles);
}

function schedule(): void {
  if (scheduled) return;
  scheduled = true;
  setTimeout(scan, 150);
}

new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
window.addEventListener("resize", schedule);
loadFonts();
watchTheme((now) => {
  theme = now;
  setPanelTheme(now);
  for (const strip of document.querySelectorAll<HTMLElement>(STRIP)) strip.dataset.theme = now;
});
scan();
