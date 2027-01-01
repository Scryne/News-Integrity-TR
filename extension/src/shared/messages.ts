/**
 * Content script ↔ service worker protocol (ARCHITECTURE §7). Metadata only:
 * the screenshot never transits messaging — the worker captures it itself.
 * Every snowflake id (rest_id, post_id) is a `string` end to end.
 */

import type { ShotState } from "./geometry";

export type EdgeType = "quote" | "retweet" | "reply" | "mention";

export interface CaptureMeta {
  post_url: string;
  post_id: string | null;
  post_text: string | null;
  posted_at: string | null;
  author: { rest_id: string; handle: string; follower_count: number | null };
  category: string;
  codes: string[];
  note: string | null;
  crop_failed: boolean;
  edge: { target_rest_id: string | null; target_handle: string; edge_type: EdgeType } | null;
  extraction: Record<string, string>;
  confirm_identity?: boolean;
  request_id?: string;
}

export interface EdgeBody {
  source: { rest_id: string; handle: string; method: string };
  target: { rest_id: string | null; handle: string; method: string };
  edge_type: EdgeType;
  post_url: string;
  note: string | null;
  confirm_identity?: boolean;
  request_id?: string;
}

export interface TaxonomyCode {
  code: string;
  group_prefix: string;
  label: string;
  description: string | null;
  international_equivalent: string | null;
}

export interface Taxonomy {
  version: string;
  groups: Record<string, string>;
  categories: { key: string; label: string }[];
  codes: TaxonomyCode[];
}

export type Request =
  | { type: "CAPTURE_REQUEST"; meta: CaptureMeta }
  | { type: "EDGE_REQUEST"; edge: EdgeBody }
  | { type: "TAXONOMY_GET" }
  | { type: "ACCOUNT_LOOKUP"; handle: string }
  | { type: "HEALTH_CHECK" };

/**
 * Worker → content script, during a capture. The worker asks where the post is
 * right before and right after the screenshot; a crop is only made from a page
 * that did not move in between.
 */
export type TabRequest = { type: "SHOT_PROBE" } | { type: "SHOT_DONE" };
export type ProbeResponse = ShotState | null;

/** Why a request failed, so the overlay can say what to do next. */
export type FailureKind =
  | "backend_down"
  | "rejected"
  | "identity_conflict"
  | "server_error"
  | "capture_blocked"
  | "post_gone"
  | "stale_extension";

export interface Failure {
  ok: false;
  kind: FailureKind;
  error: string;
}

export type Coverage = "full" | "clipped" | "covered" | "none";

export type CaptureResponse =
  | {
      ok: true;
      evidence_id: number;
      account_id: string;
      seq: number;
      canonical_name: string;
      screenshot_sha256: string;
      merged: boolean;
      crop_failed: boolean;
      /** What the crop holds of the post; also recorded in the sidecar. */
      coverage: Coverage;
      clock_suspect: boolean;
      replayed: boolean;
      /** First record of the same interaction on the same post, when the saved edge repeats one. */
      earlier_edge_id: number | null;
    }
  | Failure;

export type EdgeResponse = { ok: true; edge_id: number; target_resolved: boolean; earlier_edge_id: number | null } | Failure;
export type TaxonomyResponse = { ok: true; taxonomy: Taxonomy } | Failure;
export type HealthResponse = { ok: true; backendUp: boolean; phase: string | null; taxonomyVersion: string | null };
export type AccountsResponse = { ok: true; ids: string[] } | Failure;
