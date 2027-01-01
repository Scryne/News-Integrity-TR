/**
 * The panel shell: an open Shadow DOM docked to the bottom edge (DESIGN.md).
 * Owns focus, keyboard, theme, the busy state and hiding for the screenshot;
 * what is inside it belongs to the forms.
 *
 * All CSS lives inside the shadow root — X's styles cannot leak in, ours cannot
 * leak out.
 */

import { h, icon, present, type Child } from "./dom";
import { FrameMarks } from "./frame-marks";
import { isPlainPress } from "./keymap";
import { STYLES } from "./overlay-styles";
import type { Theme } from "./theme";

const KEY_EVENTS = ["keydown", "keypress", "keyup"] as const;
/** Where all keys do not fit beside each other, one axis is shown at a time. */
const TABS = "(max-width: 899px), (max-width: 1150px) and (max-height: 600px)";

/** Text goes into this element, so letters are letters there. */
function takesText(el: EventTarget | null | undefined): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLInputElement) return !["radio", "checkbox", "button", "submit"].includes(el.type);
  return el.matches("textarea, select") || el.isContentEditable;
}

export interface Opening {
  kind: "capture" | "edge";
  title: string;
  returnFocus: () => HTMLElement | null;
}

export class Panel {
  readonly marks = new FrameMarks();
  private readonly host = document.createElement("nit-panel");
  private readonly root: ShadowRoot;
  private readonly tape = h("div", { class: "tape" });
  private readonly aside = h("div", { class: "aside", "aria-live": "polite" });
  private readonly info = h("div", { class: "info" });
  private readonly alerts = h("div", { class: "alerts" });
  private readonly body = h("div", { class: "body" });
  private section: HTMLElement | null = null;
  private returnFocus: () => HTMLElement | null = () => null;
  private focusBeforeHiding: HTMLElement | null = null;
  private generation = 0;
  private working = false;
  private hidden = false;
  /** Set by a form that gives keys a meaning; returns whether it used the key. */
  onKeyPress: ((code: string) => boolean) | null = null;

  /** Told the panel's upper edge whenever its size changes, except during a save. */
  onResize: ((top: number) => void) | null = null;
  /** Runs after every change in the form, once its own handlers have. */
  onEdit: (() => void) | null = null;
  private readonly sizes = new ResizeObserver(() => {
    if (this.isOpen && !this.working) this.onResize?.(this.top);
  });
  private title = "";

  constructor() {
    this.host.style.all = "initial";
    this.root = this.host.attachShadow({ mode: "open" });
    const layout = matchMedia(TABS);
    const apply = () => (this.host.dataset.layout = layout.matches ? "tabs" : "board");
    layout.addEventListener("change", apply);
    apply();
  }

  get isOpen(): boolean {
    return this.host.isConnected;
  }

  get busy(): boolean {
    return this.working;
  }

  /** The upper edge once the panel is in place, without its entrance. */
  private get top(): number {
    return window.innerHeight - (this.section?.offsetHeight ?? 0) - 12;
  }

  setTheme(theme: Theme): void {
    this.host.dataset.theme = theme;
  }

  /**
   * Null while a save is running: its answer must not land in another post's
   * panel. Otherwise a check that tells whether this opening is still the one shown.
   */
  open({ kind, title, returnFocus }: Opening): (() => boolean) | null {
    if (this.working) return null;
    const mine = ++this.generation;
    this.returnFocus = returnFocus;
    this.onKeyPress = null;
    this.onResize = null;
    this.title = title;
    this.marks.hide();
    this.show({});
    this.alert();
    this.section = h(
      "section",
      { class: "panel", "data-kind": kind, role: "dialog", "aria-modal": "true", "aria-labelledby": "nit-title", lang: "tr", tabindex: "-1" },
      h("h2", { id: "nit-title", class: "unseen" }, title),
      h("div", { class: "slot" }, this.tape),
      this.aside,
      this.info,
      this.alerts,
      this.body,
      h("button", { class: "close", type: "button", "aria-label": "Paneli kapat", onclick: () => this.close() }, icon("close")),
    );
    for (const type of ["input", "change"]) this.section.addEventListener(type, () => this.onEdit?.());
    this.sizes.disconnect();
    this.sizes.observe(this.section);
    this.root.replaceChildren(h("style", {}, STYLES), this.marks.node, this.section);
    if (!this.host.isConnected) {
      document.documentElement.append(this.host);
      for (const type of KEY_EVENTS) window.addEventListener(type, this.onKeyEvent, true);
    }
    this.section.focus({ preventScroll: true });
    return () => this.generation === mine;
  }

  close(): void {
    if (this.working || !this.isOpen) return;
    this.generation++;
    this.marks.hide();
    this.host.remove();
    for (const type of KEY_EVENTS) window.removeEventListener(type, this.onKeyEvent, true);
    this.returnFocus()?.focus({ preventScroll: true });
  }

  /** While working the panel cannot be closed or reopened, and nothing is sent twice. */
  setBusy(working: boolean): void {
    this.working = working;
    this.section?.setAttribute("aria-busy", String(working));
    // aria-disabled, not disabled: a disabled button drops the keyboard focus.
    for (const button of this.root.querySelectorAll(".close, .foot button, .alerts button")) {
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

  /** Replaces the parts given; a part left out is emptied. */
  show({ tape = [h("p", { class: "waiting", "aria-hidden": "true" }, this.title)], ...parts }: { tape?: Child[]; aside?: Child[]; info?: Child[]; body?: Child[] }): void {
    this.tape.replaceChildren(...present(tape));
    for (const name of ["aside", "info", "body"] as const) this[name].replaceChildren(...present(parts[name] ?? []));
    for (const el of [this.body, this.section]) if (el) el.scrollTop = 0;
    this.measureAside();
  }

  /** The definition of the last key pressed, beside the tape. */
  explain(text: Child): void {
    this.aside.replaceChildren(...present([text]));
    this.aside.scrollTop = 0;
    this.measureAside();
  }

  /** A definition longer than its place can be scrolled from the keyboard too. */
  private measureAside(): void {
    const long = this.aside.scrollHeight > this.aside.clientHeight + 1;
    this.aside.classList.toggle("long", long);
    if (long) this.aside.tabIndex = 0;
    else this.aside.removeAttribute("tabindex");
  }

  tapeText(text: Child): void {
    this.tape.replaceChildren(...present([text]));
  }

  /** The record is written: the keyboard gives way to the label it printed. */
  printed(...label: Child[]): void {
    this.onKeyPress = null;
    this.marks.hide();
    this.alert();
    this.show({ body: label });
    this.section?.setAttribute("data-kind", "label");
  }

  /** Problems sit right above the keys, in view wherever the form is scrolled. */
  alert(...children: Child[]): void {
    const nodes = present(children);
    this.alerts.replaceChildren(...nodes);
    this.alerts.hidden = nodes.length === 0;
    if (!nodes.length) this.onEdit = null;
    this.alerts.scrollTop = 0;
    if (nodes.length) this.alerts.scrollIntoView({ block: "nearest" });
  }

  /** Changes what the alert says without moving the form under the reader's hand. */
  amend(alert: HTMLElement): void {
    this.alerts.replaceChildren(alert);
  }

  focus(selector?: string): void {
    (selector ? this.root.querySelector<HTMLElement>(selector) : this.section)?.focus({ preventScroll: !selector });
  }

  /**
   * X listens for single letters on the document (l likes, t reposts, n opens a
   * post). While the panel is open every key is taken at the window, before the
   * page, wherever the focus is. The one exception is writing in the page itself:
   * there X's shortcuts are off and the letters belong to what is being written.
   */
  private readonly onKeyEvent = (event: KeyboardEvent): void => {
    const path = event.composedPath();
    const inside = path.includes(this.host);
    if (!inside && !this.working && takesText(path[0])) return;
    if (event.type === "keydown") this.onKey(event, path[0], inside);
    event.stopImmediatePropagation();
  };

  private onKey(event: KeyboardEvent, target: EventTarget | undefined, inside: boolean): void {
    if (event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      this.close();
    } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (!event.repeat && !this.working) this.root.querySelector<HTMLButtonElement>(".foot .primary")?.click();
    } else if (event.key === "Tab") {
      this.keepFocus(event, inside);
    } else if (!this.working && !takesText(target) && isPlainPress(event) && this.onKeyPress?.(event.code)) {
      event.preventDefault();
    } else if (!inside && target !== document.body && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault(); // it would press the page's own button behind the panel
    }
  }

  private keepFocus(event: KeyboardEvent, inside: boolean): void {
    const focusable = Array.from(
      this.root.querySelectorAll<HTMLElement>("button, input, textarea, [tabindex='0']"),
    ).filter((el) => el.getClientRects().length > 0);
    const first = focusable[0];
    const last = focusable.at(-1);
    const active = this.root.activeElement;
    const atStart = !inside || active === first || active === this.section;
    if (event.shiftKey && atStart) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && (!inside || active === last)) {
      event.preventDefault();
      first?.focus();
    }
  }
}
