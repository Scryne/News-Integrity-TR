/**
 * The panel's typefaces, from the bundle. X's CSP blocks an `@font-face` in our
 * shadow root, and a request would tell someone that a capture is being made;
 * a FontFace built from bytes needs neither.
 */

import monoExt from "../assets/fonts/atkinson-hyperlegible-mono-latin-ext-wght-normal.woff2";
import mono from "../assets/fonts/atkinson-hyperlegible-mono-latin-wght-normal.woff2";
import nextExt from "../assets/fonts/atkinson-hyperlegible-next-latin-ext-wght-normal.woff2";
import next from "../assets/fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2";

const LATIN = "U+0000-00FF, U+0131, U+2000-206F, U+2190-2193";
const LATIN_EXT = "U+0100-0130, U+0132-02BA";

export function loadFonts(): void {
  const faces: [string, Uint8Array<ArrayBuffer>, string][] = [
    ["NIT Sans", next, LATIN],
    ["NIT Sans", nextExt, LATIN_EXT],
    ["NIT Mono", mono, LATIN],
    ["NIT Mono", monoExt, LATIN_EXT],
  ];
  for (const [family, bytes, unicodeRange] of faces) {
    const face = new FontFace(family, bytes, { weight: "200 800", unicodeRange });
    document.fonts.add(face);
    // A failed face leaves the system font of the stack.
    face.load().catch((error: unknown) => console.warn("News Integrity TR: yazı tipi yüklenemedi", error));
  }
}
