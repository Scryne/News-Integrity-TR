/**
 * Crop marks on the post's corners while the capture form is open: this area
 * becomes the main picture. They live in the panel's shadow root, so whatever
 * hides the panel for the screenshot hides them too.
 */

import { h, svg } from "./dom";

const CORNERS = ["tl", "tr", "bl", "br"] as const;

export class FrameMarks {
  readonly node = h(
    "div",
    { class: "marks", "aria-hidden": "true", hidden: true },
    ...CORNERS.map((corner) => {
      const mark = svg(18, 18, "M2 16V2h14");
      mark.classList.add("mark", corner);
      return mark;
    }),
    h("span", { class: "mark-name" }, "Ana görüntü bu alan"),
  );
  private post: (() => Element | null) | null = null;
  private timer = 0;
  private readonly follow = () => this.place();

  show(post: () => Element | null): void {
    this.hide();
    this.post = post;
    window.addEventListener("scroll", this.follow, { capture: true, passive: true });
    window.addEventListener("resize", this.follow);
    // Media that loads or a row X redraws moves the post without an event.
    this.timer = window.setInterval(this.follow, 250);
    this.place();
  }

  hide(): void {
    this.post = null;
    this.node.hidden = true;
    window.clearInterval(this.timer);
    window.removeEventListener("scroll", this.follow, { capture: true });
    window.removeEventListener("resize", this.follow);
  }

  private place(): void {
    const box = this.post?.()?.getBoundingClientRect();
    this.node.hidden = !box || box.bottom < 0 || box.top > window.innerHeight;
    if (!box) return;
    const { style } = this.node;
    style.transform = `translate(${box.left}px, ${box.top}px)`;
    style.width = `${box.width}px`;
    style.height = `${box.height}px`;
  }
}
