import { afterEach, describe, expect, it } from "vitest";
import { findSpot, SIZE, type Box } from "../src/content/placement";
import { readTheme, themeOf } from "../src/content/theme";

describe("theme", () => {
  afterEach(() => document.body.removeAttribute("style"));
  it("tells X's three backgrounds apart", () => {
    expect(themeOf("rgb(255, 255, 255)")).toBe("light");
    expect(themeOf("rgb(21, 32, 43)")).toBe("dim");
    expect(themeOf("rgb(0, 0, 0)")).toBe("black");
  });
  it("does not guess from what it cannot read", () => {
    for (const value of ["", "transparent", "rgba(0, 0, 0, 0)", "color(srgb 0 0 0)", "rgb(a, b, c)"]) expect(themeOf(value), value).toBeNull();
  });
  it("reads the page and falls back to light", () => {
    expect(readTheme()).toBe("light");
    document.body.style.backgroundColor = "rgb(21, 32, 43)";
    expect(readTheme()).toBe("dim");
  });
});

describe("findSpot", () => {
  const box = (left: number, top: number, right: number, bottom: number): Box => ({ left, top, right, bottom });
  const avatar = box(16, 12, 56, 52);
  const header = box(64, 12, 300, 32);
  it("takes the free column under the picture", () => {
    expect(findSpot(box(0, 0, 600, 300), avatar, 560, [avatar, header, box(64, 32, 580, 290)])).toEqual({ shape: "stack", left: 10, top: 60 });
  });
  it("uses the small pair on a short row", () => {
    expect(findSpot(box(0, 0, 600, 96), avatar, 560, [avatar, header]).shape).toBe("pair");
  });
  it("moves beside the post's own buttons when the text fills the width", () => {
    const spot = findSpot(box(0, 0, 600, 200), avatar, 560, [avatar, header, box(16, 64, 580, 190)]);
    expect(spot.shape).toBe("line");
    expect(spot.left + SIZE.line.w).toBeLessThanOrEqual(552);
  });
  it("takes its own row rather than cover a word", () => {
    expect(findSpot(box(0, 0, 390, 200), avatar, 340, [avatar, box(64, 12, 330, 52), box(16, 64, 374, 190)]).shape).toBe("own");
  });
  it("never leaves the post's box", () => {
    expect(findSpot(box(0, 0, 600, 80), avatar, null, [avatar, box(64, 12, 590, 70)]).shape).toBe("own");
  });
});
