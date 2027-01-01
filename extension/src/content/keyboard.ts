/**
 * The coding keyboard: one key per code, one per account category. Each key is
 * the label of a native checkbox or radio, so click, Tab, space and arrows work
 * as in any form; a letter is a shortcut to the same control.
 */

import type { Taxonomy, TaxonomyCode } from "../shared/messages";
import { h, icon } from "./dom";
import { buildKeymap, readLegends } from "./keymap";

export const CATEGORY_TAB = "K";

export interface Selection {
  codes: Set<string>;
  category: string;
}

export interface Keyboard {
  node: HTMLElement;
  codes: HTMLElement;
  categories: HTMLElement;
  /** Presses the key at this place on the physical keyboard, if it has a meaning. */
  press(code: string): boolean;
  /** Brings an axis forward where only one fits. */
  showTab(tab: string): void;
}

export function definitionOf(code: TaxonomyCode): string {
  return [code.description, code.international_equivalent && `EN: ${code.international_equivalent}`].filter(Boolean).join(" · ");
}

/** "Haber Manipülasyonu" → "Haber": the word that tells the axes apart. */
const shortName = (label: string) => label.split(" ")[0] ?? label;

/**
 * @param changed called after every change; `code` is the code that was switched on or off
 */
export function buildKeyboard(taxonomy: Taxonomy, selection: Selection, changed: (code?: TaxonomyCode) => void): Keyboard {
  const keymap = buildKeymap(taxonomy);
  const legends: { at: HTMLElement; key: string }[] = [];
  const tabs = new Map<string, { button: HTMLElement; count: HTMLElement }>();

  const cap = (key: string | undefined) => {
    const at = h("kbd", { "aria-hidden": "true" });
    if (key) legends.push({ at, key });
    return at;
  };
  const face = (id: string, key: string | undefined, code: string | null, label: string) => [
    h("span", { class: "cap" }, cap(key), code && h("span", { class: "code" }, code)),
    h("span", { class: "name", id: `${id}-name` }, label),
    icon("check"),
  ];

  const codeKey = (code: TaxonomyCode) => {
    const id = `nit-code-${code.code}`;
    const key = keymap.codeKey.get(code.code);
    const input = h("input", {
      type: "checkbox", value: code.code, id, "aria-describedby": `${id}-def`, ...(key && { "aria-keyshortcuts": key.replace(/^(Digit|Key)/, "") }),
    });
    input.checked = selection.codes.has(code.code);
    input.addEventListener("change", () => {
      if (input.checked) selection.codes.add(code.code);
      else selection.codes.delete(code.code);
      update();
      changed(code);
    });
    const definition = definitionOf(code);
    return h(
      "label",
      { class: "key", for: id, title: definition },
      input,
      ...face(id, key, code.code, code.label),
      h("span", { class: "unseen", id: `${id}-def` }, definition),
    );
  };

  const rows = Object.entries(taxonomy.groups).map(([prefix, label], index) => {
    const codes = taxonomy.codes.filter((c) => c.group_prefix === prefix);
    const keyed = codes.filter((c) => keymap.codeKey.has(c.code));
    const row = (list: TaxonomyCode[], loose: boolean) =>
      h(
        "div",
        { class: `row axis-${index}${loose ? " loose" : ""}`, role: "group", "aria-label": label, "data-tab": prefix },
        h("h3", {}, h("span", { class: "code" }, prefix), ` ${label}`),
        ...list.map(codeKey),
      );
    return { prefix, label, main: keyed.length > 0 && row(keyed, false), loose: keyed.length < codes.length && row(codes.filter((c) => !keymap.codeKey.has(c.code)), true) };
  });
  const codes = h("div", { class: "codes", role: "group", "aria-label": "Kodlar" }, ...rows.map((r) => r.main), ...rows.map((r) => r.loose));

  const categories = h(
    "div",
    { class: "row categories", id: "nit-category", role: "radiogroup", "aria-label": "Hesap kategorisi", "aria-required": "true", "data-tab": CATEGORY_TAB },
    h("h3", {}, "Hesap kategorisi"),
    ...taxonomy.categories.map((c) => {
      const id = `nit-cat-${c.key}`;
      const key = keymap.categoryKey.get(c.key);
      const input = h("input", { type: "radio", name: "nit-category", value: c.key, id });
      input.checked = selection.category === c.key;
      input.addEventListener("change", () => {
        selection.category = c.key;
        update();
        changed();
      });
      return h("label", { class: "key", for: id }, input, ...face(id, key, null, c.label));
    }),
  );

  const tab = (id: string, short: string, full: string) => {
    const count = h("span", { class: "tab-count" });
    const button = h("button", { type: "button", "data-for": id, title: full, onclick: () => showTab(id) }, short, count);
    tabs.set(id, { button, count });
    return button;
  };
  const tabRow = h(
    "div",
    { class: "tabs", role: "group", "aria-label": "Gösterilen tuşlar" },
    tab(CATEGORY_TAB, "Kategori", "Hesap kategorisi"),
    ...rows.map((r) => tab(r.prefix, shortName(r.label), r.label)),
  );
  const node = h("div", { class: "keyboard" }, tabRow, codes, categories);

  function showTab(tab: string): void {
    for (const row of node.querySelectorAll<HTMLElement>("[data-tab]")) row.toggleAttribute("data-shown", row.dataset.tab === tab);
    for (const [id, { button }] of tabs) button.setAttribute("aria-pressed", String(id === tab));
  }
  function update(): void {
    for (const [id, { count }] of tabs) {
      const n = id === CATEGORY_TAB ? Number(!!selection.category) : taxonomy.codes.filter((c) => c.group_prefix === id && selection.codes.has(c.code)).length;
      count.textContent = n ? String(n) : "";
    }
  }
  showTab(CATEGORY_TAB);
  update();
  const print = (legend: (key: string) => string) => legends.forEach(({ at, key }) => (at.textContent = legend(key)));
  print((key) => key.replace(/^(Digit|Key)/, ""));
  void readLegends().then(print);

  return {
    node, codes, categories, showTab,
    press(physical) {
      const target = keymap.byKey.get(physical);
      if (!target) return false;
      node.querySelector<HTMLInputElement>(target.kind === "code" ? `#nit-code-${target.id}` : `#nit-cat-${target.id}`)?.click();
      showTab(target.kind === "category" ? CATEGORY_TAB : (taxonomy.codes.find((c) => c.code === target.id)?.group_prefix ?? CATEGORY_TAB));
      return true;
    },
  };
}
