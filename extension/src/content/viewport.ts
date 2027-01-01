/**
 * Bringing a post fully into view and measuring it for the screenshot.
 * Geometry only: nothing here knows X's markup (that is x-dom.ts).
 *
 * `captureVisibleTab` sees what is on screen, so a sticky header or a floating
 * bar over the post ends up in the evidence. Being inside the viewport is not
 * enough; the post must also be on top.
 */

import type { ShotState } from "../shared/geometry";

const STEP = 6;

/** requestAnimationFrame stops in a background tab; never wait on it alone. */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 100);
    requestAnimationFrame(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/** Is another element painted over the post at this point? Our own panel is hidden for the picture. */
function coveredAt(post: Element, x: number, y: number): boolean {
  const top = document.elementsFromPoint(x, y).find((el) => el.localName !== "nit-panel") ?? null;
  return top !== null && !post.contains(top) && !top.contains(post);
}

/** Heights covered at the post's visible top and bottom, and anywhere between. */
export function covering(post: Element): { top: number; bottom: number; any: boolean; whole: boolean } {
  const r = post.getBoundingClientRect();
  const from = Math.max(r.top, 0) + 1;
  const to = Math.min(r.bottom, window.innerHeight) - 1;
  const xs = [0.04, 0.25, 0.5, 0.75, 0.96].map((f) => r.left + r.width * f).filter((x) => x >= 0 && x < innerWidth);
  const rowCovered = (y: number) => xs.some((x) => coveredAt(post, x, y));
  let top = 0;
  while (from + top < to && rowCovered(from + top)) top += STEP;
  let bottom = 0;
  while (to - bottom > from + top && rowCovered(to - bottom)) bottom += STEP;
  let any = top > 0 || bottom > 0;
  for (let y = from + top; !any && y < to - bottom; y += STEP * 3) any = rowCovered(y);
  return { top, bottom, any, whole: from + top >= to };
}

async function settled(post: Element, limitMs: number): Promise<void> {
  const end = performance.now() + limitMs;
  let last = post.getBoundingClientRect();
  for (let still = 0; still < 3 && performance.now() < end; ) {
    await nextFrame();
    const now = post.getBoundingClientRect();
    still = now.top === last.top && now.height === last.height ? still + 1 : 0;
    last = now;
  }
}

/** Media scrolled into view starts loading only then; blank boxes are no evidence. */
async function imagesLoaded(post: Element, limitMs: number): Promise<void> {
  const waiting = Array.from(post.querySelectorAll("img")).filter((img) => !img.complete);
  await Promise.race([
    Promise.all(
      waiting.map(
        (img) =>
          new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          }),
      ),
    ),
    new Promise((resolve) => setTimeout(resolve, limitMs)),
  ]);
}

/** Scroll until the whole post is visible and uncovered, or as much as fits. */
export async function bringIntoView(post: Element): Promise<void> {
  const fits = () => {
    const r = post.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= window.innerHeight;
  };
  if (!fits() || covering(post).any) {
    const tall = post.getBoundingClientRect().height > window.innerHeight;
    post.scrollIntoView({ block: tall ? "start" : "center", behavior: "instant" });
    await settled(post, 800);
    const { top, bottom, whole } = covering(post);
    if (whole) return; // a dialog over everything: scrolling cannot help
    // The start of the post (author, text) matters more than its end.
    if (top > 0) window.scrollBy({ top: -(top + STEP), behavior: "instant" });
    else if (bottom > 0) {
      const room = Math.max(0, post.getBoundingClientRect().top);
      window.scrollBy({ top: Math.min(bottom + STEP, room), behavior: "instant" });
    }
    if (covering(post).top > 0 && bottom > 0) window.scrollBy({ top: -(covering(post).top + STEP), behavior: "instant" });
  }
  await imagesLoaded(post, 1_500);
  await settled(post, 800);
}

/** How far down the page's own sticky header reaches over the post's column. */
function headerBottom(post: Element): number {
  const r = post.getBoundingClientRect();
  let y = 0;
  while (y < window.innerHeight / 3 && coveredBySticky(post, r.left + r.width / 2, y)) y += STEP;
  return y;
}

function coveredBySticky(post: Element, x: number, y: number): boolean {
  for (let el = document.elementsFromPoint(x, y).find((e) => e.localName !== "nit-panel") ?? null; el; el = el.parentElement) {
    if (el.contains(post)) return false;
    if (["sticky", "fixed"].includes(getComputedStyle(el).position)) return true;
  }
  return false;
}

/**
 * Moves the post out from under the panel, and only then: a post the panel does
 * not touch stays where it is. The start of a tall post wins over its end.
 */
export function keepClear(post: Element, panelTop: number): void {
  const gap = 12;
  const r = post.getBoundingClientRect();
  if (r.bottom <= panelTop - gap || r.top >= window.innerHeight) return;
  const by = Math.min(r.bottom - (panelTop - gap), r.top - headerBottom(post) - gap / 2);
  if (by <= 0) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollBy({ top: by, behavior: calm ? "instant" : "smooth" });
}

export function measure(post: Element): ShotState {
  const r = post.getBoundingClientRect();
  // A pinch-zoomed page shows part of the layout viewport; report what is really
  // on screen, so the worker sees the mismatch and does not crop.
  const zoom = window.visualViewport?.scale ?? 1;
  return {
    rect: { x: r.x, y: r.y, w: r.width, h: r.height },
    dpr: window.devicePixelRatio * zoom,
    viewport: { w: window.innerWidth, h: window.innerHeight },
    covered: covering(post).any,
  };
}
