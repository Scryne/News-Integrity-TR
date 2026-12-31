/**
 * Pure assembly of request bodies from an extraction + the overlay's form state.
 * Kept free of DOM and chrome APIs so the rules are unit-tested:
 *   - rest_id comes from extraction or the manual field, never guessed;
 *   - an inline edge always has the post author as source (ARCHITECTURE §3.2);
 *   - the sidecar's extraction block records how each identity was obtained.
 */

import type { CaptureMeta, EdgeBody } from "../shared/messages";
import type { EdgeCandidate, Extraction } from "./x-dom";

/** As X writes ids: ASCII digits, no leading zero. */
export const REST_ID_RE = /^[1-9][0-9]{0,24}$/;
export const HANDLE_RE = /^[A-Za-z0-9_]{1,15}$/;

/** An id the researcher supplied, and whether it was typed or taken from the archive. */
export interface TypedId {
  value: string;
  method: "manual" | "known-account";
}
export const NO_ID: TypedId = { value: "", method: "manual" };

/** Which form field a problem belongs to, so the panel can mark and focus it. */
export type Field = "rest_id" | "category" | "codes" | "source" | "target" | "target_id";
export interface Problem {
  message: string;
  field: Field | null;
}

export interface CaptureForm {
  category: string;
  codes: string[];
  note: string;
  authorId: TypedId;
  inlineEdge: EdgeCandidate | null;
}

export type Built<T> = { ok: true; value: T } | { ok: false; problems: Problem[] };

export function authorRestId(extraction: Extraction, typed: TypedId): { id: string; method: string } | null {
  if (extraction.restId) return { id: extraction.restId.value, method: extraction.restId.method };
  const id = typed.value.trim();
  return REST_ID_RE.test(id) ? { id, method: typed.method } : null;
}

/**
 * The post as it is on the page at save time, for the same post the panel was
 * opened on. What only the first reading saw (an id from a hover card, a count
 * from the profile header) is kept; two different ids mean the page contradicts
 * itself, so nothing is saved.
 */
export function refreshed(opened: Extraction, now: Extraction): Extraction | null {
  if (!opened.permalink || opened.permalink.postId !== now.permalink?.postId) return null;
  if (opened.permalink.handle.toLowerCase() !== now.permalink.handle.toLowerCase()) return null;
  if (opened.restId && now.restId && opened.restId.value !== now.restId.value) return null;
  const restId = opened.restId ?? now.restId;
  const followerCount = now.followerCount ?? opened.followerCount;
  return {
    ...now,
    restId,
    followerCount,
    methods: {
      ...now.methods,
      rest_id_method: restId?.method ?? "none",
      follower_count_method: followerCount?.method ?? "none",
    },
  };
}

export function buildCaptureMeta(extraction: Extraction, form: CaptureForm): Built<CaptureMeta> {
  const problems: Problem[] = [];
  const problem = (message: string, field: Field | null = null) => problems.push({ message, field });
  const permalink = extraction.permalink;
  if (!permalink) problem("Gönderinin bağlantısı okunamadı; gönderiyi açıp tekrar deneyin.");
  const identity = authorRestId(extraction, form.authorId);
  if (!identity) {
    problem(
      form.authorId.value.trim()
        ? "Yazarın kimliği (rest_id) yalnız rakamlardan oluşmalı."
        : "Yazarın sayısal kimliği (rest_id) gerekli.",
      "rest_id",
    );
  }
  if (!form.category) problem("Bir kategori seçin.", "category");
  if (form.codes.length === 0) problem("En az bir kod seçin.", "codes");
  if (form.inlineEdge && form.inlineEdge.edgeType === "retweet") {
    problem("Yeniden paylaşım kenarı yazardan çıkmaz; Kenar düğmesiyle kaydedin.");
  }
  if (problems.length || !permalink || !identity) return { ok: false, problems };

  const extractionBlock: Record<string, string> = { ...extraction.methods, rest_id_method: identity.method };
  if (form.inlineEdge) extractionBlock.edge_method = form.inlineEdge.method;
  return {
    ok: true,
    value: {
      post_url: permalink.url,
      post_id: permalink.postId,
      post_text: extraction.text,
      posted_at: permalink.postedAt,
      author: {
        rest_id: identity.id,
        handle: permalink.handle,
        follower_count: extraction.followerCount?.value ?? null,
      },
      category: form.category,
      codes: [...form.codes],
      note: form.note.trim() || null,
      crop_failed: false,
      edge: form.inlineEdge
        ? {
            target_rest_id: form.inlineEdge.target.restId,
            target_handle: form.inlineEdge.target.handle,
            edge_type: form.inlineEdge.edgeType,
          }
        : null,
      extraction: extractionBlock,
    },
  };
}

export interface EdgeForm {
  candidate: EdgeCandidate;
  sourceId: TypedId;
  targetId: TypedId;
  note: string;
}

export function buildEdgeBody(extraction: Extraction, form: EdgeForm): Built<EdgeBody> {
  const problems: Problem[] = [];
  const { source, target } = form.candidate;
  const permalink = extraction.permalink;
  if (!permalink) problems.push({ message: "Gönderinin bağlantısı okunamadı.", field: null });
  if (!HANDLE_RE.test(target.handle)) {
    problems.push({ message: "Hedef hesabın kullanıcı adını girin (harf, rakam ve alt çizgi, en çok 15).", field: "target" });
  } else if (target.handle.toLowerCase() === source.handle.toLowerCase()) {
    problems.push({ message: "Kaynak ve hedef aynı hesap olamaz.", field: "target" });
  }

  /** The id read from the page wins; otherwise what the researcher supplied. */
  const identify = (party: EdgeCandidate["source"], typed: TypedId): { id: string; method: string } | null => {
    if (party.restId) {
      const author = extraction.restId?.value === party.restId ? extraction.restId : null;
      return { id: party.restId, method: author?.method ?? "dom-anchor" };
    }
    const id = typed.value.trim();
    return id ? { id, method: typed.method } : null;
  };
  const from = identify(source, form.sourceId);
  const to = identify(target, form.targetId);
  if (!from) {
    problems.push({ message: `@${source.handle} için sayısal kimlik (rest_id) gerekli.`, field: "source" });
  } else if (!REST_ID_RE.test(from.id)) {
    problems.push({ message: `@${source.handle} kimliği yalnız rakamlardan oluşmalı.`, field: "source" });
  }
  if (to && !REST_ID_RE.test(to.id)) {
    problems.push({ message: "Hedef kimliği yalnız rakamlardan oluşmalı.", field: "target_id" });
  } else if (from && to && from.id === to.id) {
    problems.push({ message: "Kaynak ve hedef kimliği aynı olamaz.", field: "target_id" });
  }
  if (problems.length || !permalink || !from) return { ok: false, problems };
  return {
    ok: true,
    value: {
      source: { rest_id: from.id, handle: source.handle, method: from.method },
      target: { rest_id: to?.id ?? null, handle: target.handle, method: to?.method ?? "none" },
      edge_type: form.candidate.edgeType,
      post_url: permalink.url,
      note: form.note.trim() || null,
    },
  };
}
