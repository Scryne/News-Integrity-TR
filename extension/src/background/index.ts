/**
 * MV3 service worker: screenshot, crop, and every backend fetch (ARCHITECTURE §7).
 *
 * Content scripts run in x.com's page context, where X's CSP would block a
 * fetch to the local backend; the worker fetches with extension permissions.
 * No business logic and no stored captures live here.
 *
 * Permission note (ADR-028): `captureVisibleTab` needs `<all_urls>` when it is
 * triggered from an in-page button (S3 addendum). The broad grant is never
 * exercised elsewhere: it photographs whatever tab is in front, so the
 * requesting tab must be on x.com and in front both before and after the shot.
 */

import { cropRect, matchesBitmap, sameState, type ShotState } from "../shared/geometry";
import type {
  AccountsResponse,
  CaptureMeta,
  CaptureResponse,
  Coverage,
  EdgeBody,
  EdgeResponse,
  Failure,
  HealthResponse,
  ProbeResponse,
  Request,
  TabRequest,
  Taxonomy,
  TaxonomyResponse,
} from "../shared/messages";

declare const __NIT_BACKEND__: string;
const BACKEND = __NIT_BACKEND__;
const X_HOSTS = new Set(["x.com", "twitter.com", "www.x.com", "www.twitter.com", "mobile.twitter.com"]);

const QUICK_MS = 8_000;
const UPLOAD_MS = 60_000;
/** Chrome allows two captureVisibleTab calls per second. */
const SHOT_GAP_MS = 600;
const SHOT_ATTEMPTS = 3;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function fail(kind: Failure["kind"], error: string): Failure {
  return { ok: false, kind, error };
}

async function call(path: string, init: RequestInit = {}, timeout = QUICK_MS): Promise<Response> {
  return fetch(`${BACKEND}${path}`, { cache: "no-store", ...init, signal: AbortSignal.timeout(timeout) });
}

/** Turns a refusal into a failure with the backend's own (Turkish) reason. */
async function asFailure(response: Response): Promise<Failure> {
  const kind = response.status >= 500 ? "server_error" : "rejected";
  let detail: unknown;
  try {
    detail = ((await response.json()) as { detail?: unknown }).detail;
  } catch {
    detail = null;
  }
  if (typeof detail === "string") return fail(kind, detail);
  if (Array.isArray(detail)) {
    const lines = detail.map((d: { loc?: unknown[]; msg?: string }) => {
      const field = (d.loc ?? []).filter((part) => part !== "body").join(".");
      return field ? `${field}: ${d.msg ?? ""}` : (d.msg ?? "");
    });
    return fail(kind, lines.join("; "));
  }
  if (detail && typeof detail === "object" && "message" in detail) {
    const { code, message } = detail as { code?: string; message: unknown };
    return fail(code === "identity_conflict" ? "identity_conflict" : kind, String(message));
  }
  return fail(kind, `Backend HTTP ${response.status} döndürdü.`);
}

function unreachable(error: unknown): Failure {
  const slow = error instanceof DOMException && error.name === "TimeoutError";
  return fail("backend_down", slow ? `${BACKEND} zamanında cevap vermedi.` : `${BACKEND} adresinden cevap yok.`);
}

function isXUrl(url: string | undefined): boolean {
  try {
    return !!url && X_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

async function health(): Promise<HealthResponse> {
  const down: HealthResponse = { ok: true, backendUp: false, phase: null, taxonomyVersion: null };
  try {
    const response = await call("/healthz");
    if (!response.ok) return down;
    const body = (await response.json()) as { status?: string; phase?: string; taxonomy_version?: string };
    // Another program may listen on this port; ours always names its phase.
    if (body.status !== "ok" || !body.phase) return down;
    return { ok: true, backendUp: true, phase: body.phase, taxonomyVersion: body.taxonomy_version ?? null };
  } catch {
    return down;
  }
}

/**
 * Never cached: the backend stamps the codebook version it runs, so the panel
 * must show that same codebook and not the one from before a restart.
 */
async function taxonomy(): Promise<TaxonomyResponse> {
  try {
    const response = await call("/api/taxonomy");
    if (!response.ok) return asFailure(response);
    return { ok: true, taxonomy: (await response.json()) as Taxonomy };
  } catch (error) {
    return unreachable(error);
  }
}

async function accounts(handle: string): Promise<AccountsResponse> {
  try {
    const response = await call(`/api/accounts?handle=${encodeURIComponent(handle)}`);
    if (!response.ok) return asFailure(response);
    const rows = (await response.json()) as { account_id: string }[];
    return { ok: true, ids: rows.map((row) => row.account_id) };
  } catch (error) {
    return unreachable(error);
  }
}

class CaptureError extends Error {
  constructor(
    readonly kind: Failure["kind"],
    message: string,
  ) {
    super(message);
  }
}

/** Refuses unless the requesting tab is the one in front, still on X. */
async function assertInFront(tabId: number): Promise<number> {
  const tab = await chrome.tabs.get(tabId);
  if (!isXUrl(tab.url)) throw new CaptureError("capture_blocked", "Yakalama yalnız x.com sekmesinden yapılabilir.");
  if (!tab.active) {
    throw new CaptureError("capture_blocked", "Görüntü alınırken başka bir sekmeye geçildi; hiçbir şey kaydedilmedi.");
  }
  return tab.windowId;
}

async function grab(windowId: number): Promise<Blob> {
  for (let attempt = 0; ; attempt++) {
    try {
      const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
      return await (await fetch(dataUrl)).blob();
    } catch (error) {
      if (attempt === 0 && String(error).includes("MAX_CAPTURE_VISIBLE_TAB")) {
        await wait(1_100);
        continue;
      }
      console.error("captureVisibleTab failed", error);
      throw new CaptureError(
        "capture_blocked",
        "Tarayıcı bu sekmenin görüntüsünü vermedi. Pencerenin açık ve sekmenin önde olduğundan emin olun.",
      );
    }
  }
}

interface Shot {
  viewport: Blob;
  crop: Blob | null;
  coverage: Coverage;
}

/** Best-effort crop; any error means viewport only (ADR-005). */
async function cut(viewport: Blob, state: ShotState): Promise<Shot> {
  const uncropped: Shot = { viewport, crop: null, coverage: "none" };
  try {
    const bitmap = await createImageBitmap(viewport);
    try {
      if (!matchesBitmap(state, bitmap.width, bitmap.height)) return uncropped;
      const box = cropRect(state.rect, state.dpr, bitmap.width, bitmap.height);
      if (!box) return uncropped;
      const canvas = new OffscreenCanvas(box.sw, box.sh);
      const context = canvas.getContext("2d");
      if (!context) return uncropped;
      context.drawImage(bitmap, box.sx, box.sy, box.sw, box.sh, 0, 0, box.sw, box.sh);
      const crop = await canvas.convertToBlob({ type: "image/png" });
      return { viewport, crop, coverage: box.clamped ? "clipped" : state.covered ? "covered" : "full" };
    } finally {
      bitmap.close();
    }
  } catch (error) {
    console.error("crop failed", error);
    return uncropped;
  }
}

async function shoot(tabId: number): Promise<Shot> {
  const probe = async () => {
    const state = await chrome.tabs.sendMessage<TabRequest, ProbeResponse>(tabId, { type: "SHOT_PROBE" });
    if (!state) {
      throw new CaptureError("post_gone", "Gönderi sayfada artık yok ya da yerine başka bir gönderi geldi.");
    }
    return state;
  };
  let viewport: Blob | null = null;
  for (let attempt = 0; attempt < SHOT_ATTEMPTS; attempt++) {
    if (attempt > 0) await wait(SHOT_GAP_MS);
    const windowId = await assertInFront(tabId);
    const before = await probe();
    viewport = await grab(windowId);
    await assertInFront(tabId);
    if (sameState(before, await probe())) return cut(viewport, before);
  }
  // The page never stood still. The post was on it, so keep the viewport.
  return { viewport: viewport!, crop: null, coverage: "none" };
}

async function capture(sender: chrome.runtime.MessageSender, meta: CaptureMeta): Promise<CaptureResponse> {
  const tabId = sender.tab?.id;
  if (tabId === undefined || !isXUrl(sender.tab?.url)) {
    return fail("capture_blocked", "Yakalama yalnız x.com sekmesinden yapılabilir.");
  }
  let shot: Shot;
  try {
    shot = await shoot(tabId);
  } catch (error) {
    if (error instanceof CaptureError) return fail(error.kind, error.message);
    console.error("capture failed", error);
    return fail("capture_blocked", "Ekran görüntüsü alınamadı.");
  } finally {
    // The panel can come back; the upload does not need the page.
    chrome.tabs.sendMessage<TabRequest>(tabId, { type: "SHOT_DONE" }).catch(() => undefined);
  }

  const body = new FormData();
  body.append(
    "meta",
    JSON.stringify({
      ...meta,
      crop_failed: shot.crop === null,
      extraction: { ...meta.extraction, crop_coverage: shot.coverage },
    }),
  );
  body.append("viewport", shot.viewport, "viewport.png");
  if (shot.crop) body.append("crop", shot.crop, "crop.png");
  try {
    const response = await call("/api/captures", { method: "POST", body }, UPLOAD_MS);
    if (!response.ok) return asFailure(response);
    const result = (await response.json()) as Omit<Extract<CaptureResponse, { ok: true }>, "ok" | "coverage">;
    return { ...result, ok: true, coverage: shot.coverage };
  } catch {
    return fail(
      "backend_down",
      "Gönderim sırasında backend bağlantısı koptu. Yeniden deneyin; kanıt o arada kaydedildiyse aynı kayıt döner.",
    );
  }
}

async function edge(body: EdgeBody): Promise<EdgeResponse> {
  try {
    const response = await call("/api/edges", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) return asFailure(response);
    const result = (await response.json()) as { edge_id: number; target_resolved: boolean };
    return { ok: true, ...result };
  } catch (error) {
    return unreachable(error);
  }
}

chrome.runtime.onMessage.addListener((message: Request, sender, sendResponse) => {
  const handle = async () => {
    switch (message.type) {
      case "HEALTH_CHECK":
        return health();
      case "TAXONOMY_GET":
        return taxonomy();
      case "ACCOUNT_LOOKUP":
        return accounts(message.handle);
      case "CAPTURE_REQUEST":
        return capture(sender, message.meta);
      case "EDGE_REQUEST":
        return edge(message.edge);
      default:
        return fail("rejected", "Bilinmeyen mesaj.");
    }
  };
  handle().then(sendResponse, (error: unknown) => {
    console.error("message handler failed", error);
    sendResponse(fail("server_error", "Eklenti beklenmeyen bir hata verdi."));
  });
  return true; // async response
});
