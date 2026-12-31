/** Content script → service worker, with every way that can break said in Turkish. */

import type { Failure, Request } from "../shared/messages";

/** The extension was updated or reloaded; this page still runs the old script. */
function orphaned(error: unknown): boolean {
  return !chrome.runtime?.id || /context invalidated/i.test(String(error));
}

export async function send<T extends { ok: boolean }>(message: Request): Promise<T | Failure> {
  try {
    const answer = (await chrome.runtime.sendMessage(message)) as T | undefined;
    if (answer) return answer;
  } catch (error) {
    if (orphaned(error)) {
      return { ok: false, kind: "stale_extension", error: "Eklenti güncellendi; bu sayfada eski hali çalışıyor." };
    }
    console.error("News Integrity TR", error);
  }
  return { ok: false, kind: "server_error", error: "Eklentinin arka planı cevap vermedi." };
}
