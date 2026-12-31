/**
 * Content script entry: decorate posts with [Yakala] / [Kenar] and open the
 * panel on click.
 *
 * The MutationObserver ONLY decorates (x-dom-extraction rule 7): it adds a
 * small button strip and never reads post content. Extraction runs inside the
 * click handlers (opening the panel, then saving), on the post the user chose.
 */

import type { ProbeResponse, TabRequest } from "../shared/messages";
import { h } from "./dom";
import { openCaptureOverlay, openEdgeOverlay, shotDone, type CaptureHooks } from "./overlay";
import { bringIntoView, measure } from "./viewport";
import { extractPermalink, extractPost, findArticles, headerActionsLeft } from "./x-dom";

const STRIP = "nit-strip";
const STRIP_CSS = `
:host { all: initial; position: absolute; top: 8px; right: 48px; z-index: 3; }
.strip { display: flex; gap: 4px; opacity: .82; transition: opacity .12s; }
.strip:hover, .strip:focus-within { opacity: 1; }
button {
  font: 600 11px/1 system-ui, "Segoe UI", Roboto, sans-serif; letter-spacing: .01em;
  height: 24px; padding: 0 8px; border-radius: 6px; cursor: pointer;
  color: #ECEEF2; background: #14161B; border: 1px solid #3A3F4B;
}
button:hover { border-color: #E0694F; }
button:focus-visible { outline: 2px solid #E0694F; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .strip { transition: none; } }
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

/** The post being photographed right now; the worker asks where it is. */
let subject: PostRef | null = null;

function showStrips(visible: boolean): void {
  for (const strip of document.querySelectorAll<HTMLElement>(STRIP)) strip.style.visibility = visible ? "" : "hidden";
}

function captureHooks(ref: PostRef): CaptureHooks {
  return {
    opener: () => ref.button("capture"),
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
          else openEdgeOverlay(extractPost(article), { opener: () => ref.button("edge") });
        },
      },
      label,
    );
  const host = document.createElement(STRIP);
  host.lang = "tr";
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
  article.prepend(buildStrip(article));
}

/** Beside X's own buttons, never on them. All reads first, then all writes. */
function place(articles: Element[]): void {
  const moves = articles.map((article) => {
    const box = article.getBoundingClientRect();
    const strip = stripOf(article);
    const left = headerActionsLeft(article);
    const right = left === null ? 12 : box.right - left + 8;
    return { strip, right: Math.max(8, Math.min(right, box.width - (strip?.offsetWidth ?? 0) - 8)) };
  });
  for (const { strip, right } of moves) if (strip) strip.style.right = `${Math.round(right)}px`;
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
scan();
