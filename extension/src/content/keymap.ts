/**
 * Which physical key sets which code. Derived from the codebook the backend
 * serves: each axis gets a row of the keyboard in codebook order, categories get
 * the rest of the bottom row. A code without a key stays a button like the
 * others, reached by click and Tab.
 *
 * Keys are positions (`event.code`), so Q and F layouts share one arrangement;
 * what is printed on the key comes from the reader's own layout.
 */

import type { Taxonomy } from "../shared/messages";

const ROWS = [
  ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8"],
  ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU"],
  ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG"],
  ["KeyZ", "KeyX"],
] as const;
const CATEGORY_KEYS = ["KeyC", "KeyV", "KeyB", "KeyN", "KeyM"] as const;

export type Target = { kind: "code"; id: string } | { kind: "category"; id: string };

export interface Keymap {
  /** Physical key → what it sets. */
  byKey: Map<string, Target>;
  /** Code or category key → its physical key. */
  codeKey: Map<string, string>;
  categoryKey: Map<string, string>;
}

export function buildKeymap(taxonomy: Taxonomy): Keymap {
  const map: Keymap = { byKey: new Map(), codeKey: new Map(), categoryKey: new Map() };
  Object.keys(taxonomy.groups).forEach((prefix, row) => {
    taxonomy.codes
      .filter((c) => c.group_prefix === prefix)
      .forEach((c, i) => {
        const key = ROWS[row]?.[i];
        if (!key) return;
        map.byKey.set(key, { kind: "code", id: c.code });
        map.codeKey.set(c.code, key);
      });
  });
  taxonomy.categories.forEach((c, i) => {
    const key = CATEGORY_KEYS[i];
    if (!key) return;
    map.byKey.set(key, { kind: "category", id: c.key });
    map.categoryKey.set(c.key, key);
  });
  return map;
}

/** What is printed on a key when the browser does not tell the layout. */
function printed(key: string): string {
  return key.replace(/^(Digit|Key)/, "");
}

interface KeyboardApi {
  getLayoutMap?: () => Promise<{ get(code: string): string | undefined }>;
}

/**
 * The reader's own letters: on a Turkish F layout the key at KeyQ says F. Digits
 * stay digits, because some layouts put them behind Shift but still print them.
 */
export async function readLegends(
  keyboard: KeyboardApi | undefined = (navigator as Navigator & { keyboard?: KeyboardApi }).keyboard,
): Promise<(key: string) => string> {
  try {
    const layout = await keyboard?.getLayoutMap?.();
    if (layout) {
      return (key) => (key.startsWith("Digit") ? printed(key) : (layout.get(key)?.toLocaleUpperCase("tr") ?? printed(key)));
    }
  } catch {
    /* not available in this browser */
  }
  return printed;
}

/** A plain press of one key: not held down, not a shortcut, not half of a composed letter. */
export function isPlainPress(event: KeyboardEvent): boolean {
  return !(
    event.repeat || event.isComposing || event.key === "Process" || event.key === "Dead" ||
    event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.getModifierState("AltGraph")
  );
}
