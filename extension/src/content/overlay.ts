/**
 * The two forms of the panel, and what the page and the worker tell it (DESIGN.md).
 *
 * Each form is built once and stays in place; a problem or a failure only fills
 * the alert area, so nothing typed, focused or scrolled is lost. What was typed
 * for a post is also kept as a draft until it is saved.
 */

import { panel } from "./pieces";
import type { Theme } from "./theme";

export { openCaptureOverlay, type CaptureHooks } from "./capture-form";
export { openEdgeOverlay } from "./edge-form";
export type { PostHooks } from "./pieces";

/** The worker has the picture; the panel may come back before the upload ends. */
export function shotDone(): void {
  panel.setHidden(false);
}

export function setPanelTheme(theme: Theme): void {
  panel.setTheme(theme);
}
