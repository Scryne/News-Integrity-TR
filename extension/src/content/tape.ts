/** The tape the keyboard prints: what was observed in this post, never a verdict on the account. */

import type { Taxonomy, TaxonomyCode } from "../shared/messages";
import { h, type Child } from "./dom";

export function axisClass(taxonomy: Taxonomy, prefix: string): string {
  return `axis-${Object.keys(taxonomy.groups).indexOf(prefix)}`;
}

export function printedCode(taxonomy: Taxonomy, code: TaxonomyCode): HTMLElement {
  return h("li", { class: axisClass(taxonomy, code.group_prefix), "data-code": code.code }, h("span", { class: "code" }, code.code), h("span", { class: "name" }, code.label));
}

export class Tape {
  private readonly count = h("span", { class: "count", role: "status" });
  private readonly list = h("ol", { class: "printed" });
  private readonly node = h("div", { class: "strip" }, h("p", { class: "lead" }, "Bu gönderide gözlenen", this.count), this.list);
  /** As wide as the slot, whatever is printed. */
  readonly track = h("div", { class: "track" }, this.node);

  constructor(private readonly taxonomy: Taxonomy) {
    let width = 0;
    new ResizeObserver(([entry]) => {
      const now = entry!.contentRect.width;
      if (now !== width) this.fit();
      width = now;
    }).observe(this.track);
  }

  set missing(missing: boolean) {
    this.node.classList.toggle("missing", missing);
  }

  /** Codes keep the order they were pressed in; what is already printed is not touched. */
  show(selected: Set<string>): void {
    this.count.textContent = selected.size ? `${selected.size} kod seçili` : "En az bir kod seçin";
    for (const item of [...this.list.children] as HTMLElement[]) if (!selected.has(item.dataset.code!)) item.remove();
    for (const id of selected) {
      if ([...this.list.children].some((item) => (item as HTMLElement).dataset.code === id)) continue;
      const code = this.taxonomy.codes.find((c) => c.code === id);
      if (code) this.list.append(printedCode(this.taxonomy, code));
    }
    this.fit();
  }

  /** Names give way first, then the codes go on two lines, then the tape runs on to its newest end. */
  private fit(): void {
    const { node, list } = this;
    const tight = () => list.scrollWidth > list.clientWidth + 1 || list.scrollHeight > list.clientHeight + 1;
    for (const fit of ["names", "codes", "two", "run"]) {
      node.dataset.fit = fit;
      if (!tight()) break;
    }
    list.scrollLeft = list.scrollWidth;
    if (node.dataset.fit === "run") list.tabIndex = 0; // it scrolls, so the keyboard must reach it
    else list.removeAttribute("tabindex");
  }
}

/** The edge form's tape: one sentence. */
export function edgeTape(...text: Child[]): HTMLElement {
  return h("div", { class: "track" }, h("div", { class: "strip" }, h("p", { class: "lead" }, "Bu gönderide gözlenen"), h("p", { class: "relation" }, ...text)));
}
