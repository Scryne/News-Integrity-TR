/**
 * The panel shell: an open Shadow DOM docked to the right edge (DESIGN.md).
 * Owns focus, keyboard, the busy state and hiding for the screenshot; what is
 * inside it belongs to overlay.ts.
 *
 * All CSS lives inside the shadow root — X's styles cannot leak in, ours cannot
 * leak out.
 */

import { h, present, type Child } from "./dom";
import { STYLES } from "./overlay-styles";

const KEY_EVENTS = ["keydown", "keypress", "keyup"] as const;

export class Panel {
  private readonly host = document.createElement("nit-panel");
  private readonly root: ShadowRoot;
  private readonly body = h("div", { class: "body" });
  private readonly alerts = h("div", { class: "alerts" });
  private readonly footer = h("footer", { class: "foot" });
  private readonly status = h("p", { class: "sub mono", id: "nit-status" });
  private closeButton!: HTMLButtonElement;
  private returnFocus: () => HTMLElement | null = () => null;
  private focusBeforeHiding: HTMLElement | null = null;
  private generation = 0;
  private working = false;
  private hidden = false;

  constructor() {
    this.host.style.all = "initial";
    this.root = this.host.attachShadow({ mode: "open" });
  }

  get isOpen(): boolean {
    return this.host.isConnected;
  }

  get busy(): boolean {
    return this.working;
  }

  /**
   * Null while a save is running: its answer must not land in another post's
   * panel. Otherwise a check that tells whether this opening is still the one shown.
   */
  open(title: string, subtitle: string, returnFocus: () => HTMLElement | null): (() => boolean) | null {
    if (this.working) return null;
    const mine = ++this.generation;
    this.returnFocus = returnFocus;
    this.closeButton = h(
      "button",
      { class: "icon", type: "button", "aria-label": "Paneli kapat", onclick: () => this.close() },
      "✕",
    );
    this.setStatus("");
    this.content();
    this.alert();
    this.actions();
    this.root.replaceChildren(
      h("style", {}, STYLES),
      h(
        "section",
        { class: "panel", role: "dialog", "aria-modal": "true", "aria-labelledby": "nit-title", lang: "tr", tabindex: "-1" },
        h(
          "header",
          { class: "head" },
          h("div", {}, h("h2", { id: "nit-title" }, title), h("p", { class: "sub" }, subtitle), this.status),
          this.closeButton,
        ),
        this.body,
        this.alerts,
        this.footer,
      ),
    );
    if (!this.host.isConnected) {
      document.documentElement.append(this.host);
      for (const type of KEY_EVENTS) window.addEventListener(type, this.onKeyEvent, true);
    }
    this.root.querySelector<HTMLElement>(".panel")!.focus({ preventScroll: true });
    return () => this.generation === mine;
  }

  close(): void {
    if (this.working || !this.isOpen) return;
    this.generation++;
    this.host.remove();
    for (const type of KEY_EVENTS) window.removeEventListener(type, this.onKeyEvent, true);
    this.returnFocus()?.focus({ preventScroll: true });
  }

  /** While working the panel cannot be closed or reopened, and nothing is sent twice. */
  setBusy(working: boolean): void {
    this.working = working;
    this.root.querySelector(".panel")?.setAttribute("aria-busy", String(working));
    // aria-disabled, not disabled: a disabled button drops the keyboard focus.
    for (const button of [this.closeButton, ...this.footer.querySelectorAll("button")]) {
      button.setAttribute("aria-disabled", String(working));
    }
  }

  /** `visibility: hidden` drops the focus, so it is put back afterwards. */
  setHidden(hidden: boolean): void {
    if (hidden === this.hidden) return;
    this.hidden = hidden;
    if (hidden) this.focusBeforeHiding = this.root.activeElement as HTMLElement | null;
    this.host.style.visibility = hidden ? "hidden" : "visible";
    if (!hidden && this.focusBeforeHiding?.isConnected) this.focusBeforeHiding.focus({ preventScroll: true });
  }

  setStatus(text: string): void {
    this.status.textContent = text;
    this.status.hidden = !text;
  }

  content(...children: Child[]): void {
    this.body.replaceChildren(...present(children));
    this.body.scrollTop = 0;
  }

  /** Problems sit right above the buttons, in view wherever the form is scrolled. */
  alert(...children: Child[]): void {
    const nodes = present(children);
    this.alerts.replaceChildren(...nodes);
    this.alerts.hidden = nodes.length === 0;
  }

  actions(...children: Child[]): void {
    this.footer.replaceChildren(...present(children));
  }

  focus(selector: string): void {
    this.root.querySelector<HTMLElement>(selector)?.focus();
  }

  /**
   * X listens for single letters on the document (l likes, t reposts, n opens a
   * post). Taking the event at the window, before the page, is the only place
   * that keeps a typed note from liking the post it is about.
   */
  private readonly onKeyEvent = (event: KeyboardEvent): void => {
    const inside = event.composedPath().includes(this.host);
    const nowhere = event.target === document.body || event.target === document.documentElement;
    if (!inside && !this.working && !(nowhere && event.key === "Escape")) return;
    if (event.type === "keydown") this.onKey(event);
    event.stopImmediatePropagation();
  };

  private onKey(event: KeyboardEvent): void {
    if (event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      this.close();
    } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (!event.repeat && !this.working) this.footer.querySelector<HTMLButtonElement>("button.primary")?.click();
    } else if (event.key === "Tab") {
      this.keepFocus(event);
    }
  }

  private keepFocus(event: KeyboardEvent): void {
    const focusable = Array.from(
      this.root.querySelectorAll<HTMLElement>("button, input, select, textarea, summary"),
    ).filter((el) => el.getClientRects().length > 0 && !(el as HTMLInputElement).disabled);
    const first = focusable[0];
    const last = focusable.at(-1);
    const active = this.root.activeElement;
    const atStart = active === first || active?.classList.contains("panel");
    if (event.shiftKey && atStart) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first?.focus();
    }
  }
}
