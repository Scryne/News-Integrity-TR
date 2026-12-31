import { describe, expect, it } from "vitest";

import { buildCaptureMeta, buildEdgeBody, NO_ID, refreshed, type TypedId } from "../src/content/meta";
import { extractPost } from "../src/content/x-dom";
import * as fx from "./fixtures";

function extraction(html: string, path = "/ornekhaber/status/1811111111111111111") {
  window.history.replaceState(null, "", path);
  document.body.innerHTML = html;
  return extractPost(document.querySelector("article")!);
}

const typed = (value: string): TypedId => ({ value, method: "manual" });
const form = { category: "news", codes: ["H2"], note: "  ", authorId: NO_ID, inlineEdge: null };

describe("buildCaptureMeta", () => {
  it("builds the backend body with rest_id as a string and the extraction block", () => {
    const built = buildCaptureMeta(extraction(fx.permalink), form);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.value.author).toEqual({ rest_id: "1234567890123456789", handle: "ornekhaber", follower_count: null });
    expect(built.value.post_id).toBe("1811111111111111111");
    expect(built.value.note).toBeNull();
    expect(built.value.extraction).toMatchObject({ rest_id_method: "dom-anchor", extractor_version: "1.1.0" });
    expect(JSON.stringify(built.value)).toContain('"rest_id":"1234567890123456789"');
  });

  it("requires a rest_id when extraction found none, and accepts a typed one as manual", () => {
    const ex = extraction(fx.timeline, "/home");
    const missing = buildCaptureMeta(ex, form);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.problems.map((p) => p.message).join(" ")).toContain("rest_id");
    expect(buildCaptureMeta(ex, { ...form, authorId: typed("12ab") }).ok).toBe(false);
    const accepted = buildCaptureMeta(ex, { ...form, authorId: typed(" 987654321 ") });
    expect(accepted.ok && accepted.value.author.rest_id).toBe("987654321");
    expect(accepted.ok && accepted.value.extraction.rest_id_method).toBe("manual");
  });

  it("lists every missing field at once", () => {
    const built = buildCaptureMeta(extraction(fx.permalink), { ...form, category: "", codes: [] });
    expect(built.ok).toBe(false);
    if (!built.ok) expect(built.problems).toHaveLength(2);
  });

  it("attaches a quote as inline edge with the author as source", () => {
    const ex = extraction(fx.quoted, "/ornekhaber/status/1811111111111111122");
    const built = buildCaptureMeta(ex, { ...form, inlineEdge: ex.edges[0]! });
    expect(built.ok && built.value.edge).toEqual({ target_rest_id: null, target_handle: "kaynakhesap", edge_type: "quote" });
  });

  it("refuses a repost as inline edge (its source is not the author)", () => {
    const ex = extraction(fx.repost, "/home");
    const built = buildCaptureMeta(ex, { ...form, authorId: typed("1"), inlineEdge: ex.edges[0]! });
    expect(built.ok).toBe(false);
  });
});

describe("buildEdgeBody", () => {
  it("needs the reposter's id typed in, keeps the unknown target raw", () => {
    const ex = extraction(fx.repost, "/home");
    const candidate = ex.edges[0]!;
    expect(buildEdgeBody(ex, { candidate, sourceId: typed(""), targetId: typed(""), note: "" }).ok).toBe(false);
    const built = buildEdgeBody(ex, { candidate, sourceId: typed("555"), targetId: typed(""), note: "" });
    expect(built.ok && built.value).toEqual({
      source: { rest_id: "555", handle: "reposthesabi", method: "manual" },
      target: { rest_id: null, handle: "ornekhaber", method: "none" },
      edge_type: "retweet",
      post_url: "https://x.com/ornekhaber/status/1811111111111111144",
      note: null,
    });
  });

  it("rejects a non-numeric target id", () => {
    const ex = extraction(fx.reply, "/ornekhaber/status/1811111111111111133");
    const built = buildEdgeBody(ex, { candidate: ex.edges[0]!, sourceId: typed(""), targetId: typed("abc"), note: "" });
    expect(built.ok).toBe(false);
  });
});

describe("ids the researcher supplies", () => {
  it("keeps where the id came from", () => {
    const ex = extraction(fx.timeline, "/home");
    const built = buildCaptureMeta(ex, { ...form, authorId: { value: "987654321", method: "known-account" } });
    expect(built.ok && built.value.extraction.rest_id_method).toBe("known-account");
  });

  it.each(["0123", "１２３", "٣٤٥", "1.5", "-4", "1".repeat(26)])("refuses %s", (value) => {
    const built = buildCaptureMeta(extraction(fx.timeline, "/home"), { ...form, authorId: typed(value) });
    expect(built.ok).toBe(false);
    if (!built.ok) expect(built.problems.map((p) => p.field)).toEqual(["rest_id"]);
  });

  it("does not let an edge point from an account to itself", () => {
    const ex = extraction(fx.permalink);
    const self = (handle: string, id = "") =>
      buildEdgeBody(ex, {
        candidate: {
          edgeType: "mention", method: "manual",
          source: { handle: "ornekhaber", restId: "1234567890123456789" }, target: { handle, restId: null },
        },
        sourceId: NO_ID, targetId: typed(id), note: "",
      });
    expect(self("OrnekHaber").ok).toBe(false);
    expect(self("baskahesap", "1234567890123456789").ok).toBe(false);
    expect(self("").ok).toBe(false);
    const good = self("baskahesap");
    expect(good.ok && good.value.source.method).toBe("dom-anchor");
  });
});

describe("refreshed (the post again, at save time)", () => {
  it("takes the text now on the page and keeps the id read earlier", () => {
    const opened = extraction(fx.permalink);
    const now = extraction(fx.timeline.replace("köprüde", "ikinci köprüde"), "/home");
    const result = refreshed(opened, now);
    expect(result?.text).toContain("ikinci köprüde");
    expect(result?.restId?.value).toBe("1234567890123456789");
    expect(result?.methods.rest_id_method).toBe("dom-anchor");
  });

  it("refuses another post, another author or another id", () => {
    const opened = extraction(fx.permalink);
    expect(refreshed(opened, extraction(fx.quoted))).toBeNull();
    expect(refreshed(opened, extraction(fx.permalink.replaceAll("ornekhaber", "baskaad")))).toBeNull();
    expect(refreshed(opened, extraction(fx.permalink.replaceAll("1234567890123456789", "999")))).toBeNull();
  });
});
