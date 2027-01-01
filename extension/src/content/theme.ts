/**
 * X's theme, read from the page's own background. X offers light, dim and black
 * and can switch while the panel is open.
 */

export type Theme = "light" | "dim" | "black";

/** Anything that cannot be read counts as light: the panel is opaque and legible on every page. */
const FALLBACK: Theme = "light";

export function themeOf(background: string): Theme | null {
  const parts = background.match(/^rgba?\(([^)]+)\)$/)?.[1]?.split(/[\s,/]+/).filter(Boolean).map(parseFloat);
  if (!parts || parts.length < 3 || parts.some(Number.isNaN)) return null;
  const [r, g, b, alpha = 1] = parts as [number, number, number, number?];
  if (alpha < 0.5) return null;
  const linear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  return luminance > 0.18 ? "light" : luminance > 0.004 ? "dim" : "black";
}

export function readTheme(doc: Document = document): Theme {
  for (const el of [doc.body, doc.documentElement]) {
    const theme = el && themeOf(getComputedStyle(el).backgroundColor);
    if (theme) return theme;
  }
  return FALLBACK;
}

/** Calls back now and whenever the theme changes. */
export function watchTheme(apply: (theme: Theme) => void): void {
  let shown: Theme | null = null;
  const read = () => {
    const theme = readTheme();
    if (theme === shown) return;
    shown = theme;
    apply(theme);
  };
  const observer = new MutationObserver(read);
  // X writes the colour into body's style; a class or data attribute covers other ways.
  for (const el of [document.documentElement, document.body]) observer.observe(el, { attributes: true });
  observer.observe(document.head, { childList: true });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", read);
  // A background that fades in settles after the attribute has changed.
  for (const el of [document.documentElement, document.body]) el.addEventListener("transitionend", read);
  read();
}
