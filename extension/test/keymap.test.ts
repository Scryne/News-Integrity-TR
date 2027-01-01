import { describe, expect, it } from "vitest";
import codebook from "../../taxonomy.json";
import { buildKeyboard } from "../src/content/keyboard";
import { buildKeymap, isPlainPress, readLegends } from "../src/content/keymap";
import type { Taxonomy } from "../src/shared/messages";

const raw: Taxonomy = codebook;
const copy = () => structuredClone(raw);
const extra = (code: string, group_prefix: string) => ({ code, group_prefix, label: `${code} adı`, description: null, international_equivalent: null });

describe("buildKeymap", () => {
  it("gives every code and category of taxonomy.json its own key", () => {
    const map = buildKeymap(copy());
    expect(map.codeKey.size).toBe(raw.codes.length);
    expect(map.categoryKey.size).toBe(raw.categories.length);
    expect(map.byKey.size).toBe(raw.codes.length + raw.categories.length);
    expect(map.codeKey.get("H1")).toBe("Digit1");
    expect(map.codeKey.get("E1")).toBe("KeyQ");
    expect(map.codeKey.get("Y2")).toBe("KeyX");
  });

  it("follows the codebook, not a list of its own", () => {
    const taxonomy = copy();
    taxonomy.codes = taxonomy.codes.filter((c) => c.code !== "H1");
    expect(buildKeymap(taxonomy).codeKey.get("H2")).toBe("Digit1");
  });

  it("leaves codes beyond the row, a fifth axis and a sixth category without a key", () => {
    const taxonomy = copy();
    taxonomy.codes.push(extra("H9", "H"), extra("Z1", "Z"));
    taxonomy.groups.Z = "Yeni Eksen";
    taxonomy.categories.push({ key: "sixth", label: "Altıncı" });
    const map = buildKeymap(taxonomy);
    for (const code of ["H9", "Z1"]) expect(map.codeKey.has(code)).toBe(false);
    expect(map.categoryKey.has("sixth")).toBe(false);
    expect(map.byKey.size).toBe(raw.codes.length + raw.categories.length);
  });
});

describe("keyboard", () => {
  it("keeps a code without a key clickable and in the tab order", () => {
    const taxonomy = copy();
    taxonomy.codes.push(extra("H9", "H"));
    const selection = { codes: new Set<string>(), category: "" };
    const keyboard = buildKeyboard(taxonomy, selection, () => {});
    document.body.replaceChildren(keyboard.node);
    const input = document.querySelector<HTMLInputElement>("#nit-code-H9")!;
    expect(input.type).toBe("checkbox");
    expect(input.tabIndex).toBe(0);
    expect(input.closest("label")!.querySelector("kbd")!.textContent).toBe("");
    input.closest("label")!.click();
    expect([...selection.codes]).toEqual(["H9"]);
  });

  it("presses the control behind a key, and a second press takes the code back", () => {
    const selection = { codes: new Set<string>(), category: "" };
    const keyboard = buildKeyboard(copy(), selection, () => {});
    document.body.replaceChildren(keyboard.node);
    expect(keyboard.press("Digit1")).toBe(true);
    expect(keyboard.press("KeyC")).toBe(true);
    expect(selection.codes.has("H1")).toBe(true);
    expect(selection.category).toBe(raw.categories[0]!.key);
    keyboard.press("Digit1");
    expect(selection.codes.size).toBe(0);
    expect(keyboard.press("KeyP")).toBe(false);
  });
});

describe("readLegends", () => {
  it("prints the letters of a Turkish F layout", async () => {
    const f = new Map([["KeyQ", "f"], ["KeyW", "g"], ["KeyE", "ğ"], ["KeyR", "ı"], ["KeyS", "i"], ["Digit1", "1"]]);
    const legend = await readLegends({ getLayoutMap: async () => f });
    expect(["KeyQ", "KeyW", "KeyE", "KeyR", "KeyS", "Digit1"].map(legend)).toEqual(["F", "G", "Ğ", "I", "İ", "1"]);
  });
  it("falls back to the key's own name without the API or when it refuses", async () => {
    expect((await readLegends(undefined))("KeyQ")).toBe("Q");
    expect((await readLegends({ getLayoutMap: () => Promise.reject(new Error("no")) }))("Digit4")).toBe("4");
  });
});

describe("isPlainPress", () => {
  const press = (init: KeyboardEventInit = {}) => new KeyboardEvent("keydown", { key: "q", code: "KeyQ", ...init });
  it("takes a bare key only", () => {
    expect(isPlainPress(press())).toBe(true);
    for (const init of [
      { repeat: true }, { ctrlKey: true }, { altKey: true }, { metaKey: true }, { shiftKey: true }, { isComposing: true },
      { key: "Process" }, { key: "Dead" }, { modifierAltGraph: true },
    ] as KeyboardEventInit[]) expect(isPlainPress(press(init)), JSON.stringify(init)).toBe(false);
  });
});
