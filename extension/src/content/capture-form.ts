/** The capture form: codes, category, note, and the label printed when it is saved. */

import type { CaptureMeta, CaptureResponse, Failure, HealthResponse, Taxonomy, TaxonomyCode, TaxonomyResponse } from "../shared/messages";
import { send } from "./client";
import { h, icon, type Child } from "./dom";
import { buildKeyboard, CATEGORY_TAB, definitionOf } from "./keyboard";
import { buildCaptureMeta, NO_ID, refreshed, type TypedId } from "./meta";
import {
  caution, cautions, closeAction, EDGE_LABEL, failureView, formActions, idField, panel, record, repeatedEdge, reportProblems,
  RequestIds, restoredNotice, whileBusy, type IdField, type PostHooks,
} from "./pieces";
import { printedCode, Tape } from "./tape";
import { nextFrame } from "./viewport";
import type { Extraction } from "./x-dom";

export interface CaptureHooks extends PostHooks {
  /**
   * Finds the same post again, reads it afresh, hides our buttons and brings it
   * into view. Null when the post is no longer on the page.
   */
  prepare(): Promise<Extraction | null>;
  restore(): void;
}

interface CaptureDraft {
  codes: Set<string>;
  category: string;
  note: string;
  authorId: TypedId;
  /** Index into the inline candidates; -1 is "do not record". */
  edge: number;
}

const drafts = new Map<string, CaptureDraft>();

function started(draft: CaptureDraft): boolean {
  return draft.codes.size > 0 || !!draft.category || !!draft.note.trim() || !!draft.authorId.value.trim();
}

const VIA: Record<string, string> = {
  "dom-anchor": "takip düğmesinden",
  "profile-header": "profil başlığından",
  hovercard: "açık karttan",
};

/** "Read", not "verified": the page named the id next to this handle, nothing outside it was asked (ADR-026). */
function identityBlock(extraction: Extraction, field: IdField | null): HTMLElement {
  if (extraction.restId) {
    return h(
      "p",
      { class: "identity" },
      icon("link"),
      h("span", {}, `Kimlik okundu (${VIA[extraction.restId.method] ?? extraction.restId.method})`),
      h("span", { class: "mono" }, extraction.restId.value),
    );
  }
  return h(
    "div",
    { class: "identity missing" },
    h("p", {}, h("strong", {}, "Yazarın kimliği bu satırdan okunamadı. "),
      "Takip ettiğiniz hesaplarda ve zaman akışında X kimliği göstermez. Yazarın profiline gidip oradan yakalayın ya da kimliği girin."),
    field?.node,
  );
}

const COVERAGE_NOTE: Record<Extract<CaptureResponse, { ok: true }>["coverage"], string | null> = {
  full: null,
  clipped: "Gönderinin bir kısmı ekran dışındaydı; görünen bölüm kırpıldı, tam ekran da saklandı.",
  covered: "Gönderinin bir kısmının üstünde sayfanın başka bir öğesi vardı; görüntüyü denetleyin, gerekirse yeniden yakalayın.",
  none: "Kırpma yapılamadı; görünür alanın tamamı birincil görüntü olarak saklandı.",
};

/** What was written, as the backend received it: the record, then what was observed in the post. */
function label(extraction: Extraction, taxonomy: Taxonomy, meta: CaptureMeta, result: Extract<CaptureResponse, { ok: true }>): HTMLElement {
  const coverage = COVERAGE_NOTE[result.crop_failed ? "none" : result.coverage];
  const category = taxonomy.categories.find((c) => c.key === meta.category)?.label ?? meta.category;
  return h(
    "div",
    { class: "stamp", role: "status" },
    h("p", { class: "stamp-title" }, result.merged ? "Bekleyen kayıt tamamlandı" : "Kanıt kaydedildi"),
    h("p", { class: "mono canonical" }, result.canonical_name.replace(/\.png$/, "")),
    h("p", { class: "mono hash" }, `sha256 ${result.screenshot_sha256}`),
    record({ ...extraction, text: meta.post_text }, "", h("span", {}, `Hesap kategorisi: ${category}`)),
    h(
      "div",
      { class: "recorded" },
      h("p", { class: "lead" }, "Bu gönderide gözlenen"),
      h("ol", { class: "printed" }, ...taxonomy.codes.filter((c) => meta.codes.includes(c.code)).map((c) => printedCode(taxonomy, c))),
      meta.edge && h("p", {}, `${EDGE_LABEL[meta.edge.edge_type]} → `, h("span", { class: "mono" }, `@${meta.edge.target_handle}`)),
    ),
    h(
      "div",
      { class: "remarks" },
      coverage && caution(coverage),
      result.earlier_edge_id !== null && repeatedEdge(result.earlier_edge_id),
      result.replayed && h("p", {}, "Bu kayıt önceki denemede yazılmıştı; ikinci bir kayıt açılmadı."),
      result.clock_suspect &&
        caution("Bilgisayarın saati gönderinin zamanından geride. Yakalama zamanı yanlış olabilir; saati düzeltip yeniden yakalayın."),
      h("p", {}, "Arşiv işleri kuyruğa alındı."),
    ),
  );
}

interface Codebook {
  taxonomy: Taxonomy;
  phase: string | null;
}

/** The codebook and the phase the backend will stamp, or the reason there is none. */
async function loadCodebook(): Promise<Codebook | Failure> {
  const [taxonomy, health] = await Promise.all([
    send<TaxonomyResponse>({ type: "TAXONOMY_GET" }),
    send<HealthResponse>({ type: "HEALTH_CHECK" }),
  ]);
  if (!taxonomy.ok) return taxonomy;
  return { taxonomy: taxonomy.taxonomy, phase: health.ok ? health.phase : null };
}

/** The keyboard's outline, so the form does not jump when the codebook arrives. */
function blankKeys(): HTMLElement {
  return h(
    "div",
    { class: "form blank", role: "status" },
    h("span", { class: "unseen" }, "Kod listesi yükleniyor…"),
    h("div", { class: "keyboard", "aria-hidden": "true" }, ...[8, 7, 5, 7].map((n) => h("div", { class: "row", "data-shown": n === 5 }, ...Array.from({ length: n }, () => h("span", { class: "key" }))))),
  );
}

export function openCaptureOverlay(opened: Extraction, hooks: CaptureHooks): void {
  const current = panel.open({ kind: "capture", title: "Kanıt yakala", returnFocus: hooks.opener });
  if (!current) return;
  const postId = opened.permalink?.postId ?? null;
  const candidates = opened.edges.filter((e) => e.edgeType !== "retweet");
  const blank = (): CaptureDraft => ({
    codes: new Set(), category: "", note: "", authorId: { ...NO_ID }, edge: candidates.findIndex((e) => e.edgeType === "quote"),
  });
  let draft = (postId && drafts.get(postId)) || blank();
  if (postId) drafts.set(postId, draft);
  const requestIds = new RequestIds();
  panel.marks.show(hooks.article);
  panel.onResize = hooks.keepClear;

  const load = async (notice: string | null = null) => {
    panel.onKeyPress = null;
    panel.alert();
    panel.show({ info: [record(opened)], body: [blankKeys()] });
    const book = await loadCodebook();
    if (!current()) return;
    if ("ok" in book) {
      panel.show({ info: [record(opened)] });
      panel.alert(failureView(book, () => void load(notice)));
      return;
    }
    show(book, notice);
  };

  const show = ({ taxonomy, phase }: Codebook, notice: string | null) => {
    // A code or category may be gone after a codebook update.
    for (const code of draft.codes) if (!taxonomy.codes.some((c) => c.code === code)) draft.codes.delete(code);
    if (!taxonomy.categories.some((c) => c.key === draft.category)) draft.category = "";

    const author = opened.restId
      ? null
      : idField("nit-restid", ["Yazarın sayısal kimliği (rest_id)"], opened.permalink?.handle ?? null, draft.authorId, () => panel.focus());
    const note = h("textarea", { id: "nit-note", rows: "2", maxlength: "5000", placeholder: "Bağlam, kaynak, dikkat çeken ayrıntı (isteğe bağlı)" });
    note.value = draft.note;
    note.addEventListener("input", () => (draft.note = note.value));

    const tape = new Tape(taxonomy);
    const explain = (code?: TaxonomyCode) => {
      const last = code && draft.codes.has(code.code) ? code : taxonomy.codes.find((c) => c.code === [...draft.codes].at(-1));
      return last
        ? h("p", {}, h("span", { class: "code" }, last.code), ` ${definitionOf(last)}`)
        : h("p", {}, "Kodları seçin; kaydettiğinizde ekran görüntüsü alınır. Seçtiğiniz kodun tanımı burada görünür.");
    };
    const keyboard = buildKeyboard(taxonomy, draft, (code) => {
      tape.show(draft.codes);
      if (draft.codes.size) tape.missing = false;
      if (code) panel.explain(explain(code));
    });

    const edgeChoice = (index: number, ...words: Child[]) => {
      const radio = h("input", { type: "radio", name: "nit-inline-edge", id: `nit-ie-${index}` });
      radio.checked = index === draft.edge;
      radio.addEventListener("change", () => (draft.edge = index));
      return h("label", { class: "choice", for: `nit-ie-${index}` }, radio, h("span", {}, ...words));
    };
    const edgeBox =
      candidates.length > 0 &&
      h(
        "fieldset",
        { class: "choices" },
        h("legend", {}, "Etkileşimi de kaydet"),
        ...candidates.map((c, index) => edgeChoice(index, `${EDGE_LABEL[c.edgeType]} → `, h("span", { class: "mono" }, `@${c.target.handle}`))),
        edgeChoice(-1, "Kaydetme"),
      );

    const restored = started(draft) && !notice;
    const actions = formActions("Kanıtı kaydet", () => void save());
    panel.show({
      tape: [tape.track],
      aside: [explain()],
      info: [
        record(opened, [phase && `aşama ${phase}`, `kod kitabı ${taxonomy.version}`].filter(Boolean).join(" · ")),
        h("div", { class: "facts" }, identityBlock(opened, author), edgeBox),
        ...cautions(opened),
        notice && h("p", { class: "notice plain", role: "status" }, notice),
        restored &&
          restoredNotice("Bu gönderi için yarım kalan kodlama geri yüklendi.", () => {
            draft = blank();
            if (postId) drafts.set(postId, draft);
            panel.alert();
            show({ taxonomy, phase }, null);
            panel.focus();
          }),
      ],
      body: [
        h("div", { class: "form" }, keyboard.node, h("div", { class: "field note" }, h("label", { for: "nit-note" }, "Not"), note), actions.foot),
      ],
    });
    tape.show(draft.codes);
    panel.onKeyPress = keyboard.press;

    const fields = { ...(author && { rest_id: author.input }), category: keyboard.categories, codes: keyboard.codes };
    const build = (extraction: Extraction) =>
      buildCaptureMeta(extraction, {
        category: draft.category,
        codes: taxonomy.codes.map((c) => c.code).filter((c) => draft.codes.has(c)),
        note: draft.note,
        authorId: draft.authorId,
        inlineEdge: candidates[draft.edge] ?? null,
      });

    /** Hides the panel only for the picture itself. */
    const shoot = async (confirmed: boolean): Promise<{ meta: CaptureMeta; response: CaptureResponse } | Failure> => {
      const gone: Failure = {
        ok: false, kind: "post_gone", error: "Sayfa bu arada değişti; panelin açıldığı gönderi bulunamadı. Hiçbir şey kaydedilmedi.",
      };
      try {
        const now = await hooks.prepare();
        const extraction = now && refreshed(opened, now);
        if (!extraction) return gone;
        const built = build(extraction);
        if (!built.ok) return { ok: false, kind: "rejected", error: built.problems.map((p) => p.message).join(" ") };
        const request_id = requestIds.for({ ...draft, codes: built.value.codes });
        const meta: CaptureMeta = { ...built.value, confirm_identity: confirmed, request_id };
        panel.setHidden(true);
        // Two frames: the hidden panel and buttons are gone from the compositor
        // before the worker grabs the viewport.
        await nextFrame();
        await nextFrame();
        return { meta, response: await send<Extract<CaptureResponse, { ok: true }>>({ type: "CAPTURE_REQUEST", meta }) };
      } finally {
        panel.setHidden(false);
        hooks.restore();
      }
    };

    const save = async (confirmed = false): Promise<void> => {
      if (panel.busy) return;
      const check = () => ((built) => (built.ok ? [] : built.problems))(build(opened));
      const problems = check();
      const first = reportProblems(problems, () => fields, check);
      tape.missing = problems.some((p) => p.field === "codes");
      if (problems.length) {
        if (first?.name === "category") keyboard.showTab(CATEGORY_TAB);
        else if (first?.name === "codes") keyboard.showTab(Object.keys(taxonomy.groups)[0]!);
        first?.control.focus();
        return;
      }

      let stale: string | null = null;
      const result = await whileBusy(actions, async () => {
        const health = await send<HealthResponse>({ type: "HEALTH_CHECK" });
        if (!health.ok) return health;
        if (!health.backendUp) {
          return { ok: false, kind: "backend_down", error: "Kaydetmeden önceki yoklamaya cevap gelmedi." } satisfies Failure;
        }
        if (health.taxonomyVersion !== taxonomy.version || (phase !== null && health.phase !== phase)) {
          stale = "Backend yeniden başlatılmış; kod kitabı ya da aşama değişti. Seçimlerinizi gözden geçirip yeniden kaydedin.";
          return null;
        }
        return shoot(confirmed);
      });
      if (stale) return load(stale);
      if (!result) return;
      const failure = "ok" in result ? result : result.response.ok ? null : result.response;
      if (failure) {
        panel.alert(failureView(failure, (again) => void save(again)));
        return;
      }
      const { meta, response } = result as { meta: CaptureMeta; response: Extract<CaptureResponse, { ok: true }> };
      if (postId) drafts.delete(postId);
      panel.printed(label(opened, taxonomy, meta, response), closeAction());
      panel.focus(".foot .primary");
    };
    // Letters are codes unless a text field has the focus, so the focus goes to a
    // field only when the form cannot be saved without it.
    if (!restored && author) panel.focus("#nit-restid");
  };

  void load();
}
