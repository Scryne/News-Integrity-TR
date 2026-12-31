/**
 * What the panel shows: the capture form and the edge form (DESIGN.md).
 *
 * Each form is built once and stays in place; a problem or a failure only fills
 * the alert area, so nothing typed, focused or scrolled is lost. What was typed
 * for a post is also kept as a draft until it is saved.
 */

import type {
  AccountsResponse,
  CaptureMeta,
  CaptureResponse,
  EdgeResponse,
  Failure,
  HealthResponse,
  Taxonomy,
  TaxonomyResponse,
} from "../shared/messages";
import { send } from "./client";
import { h, type Child } from "./dom";
import {
  buildCaptureMeta,
  buildEdgeBody,
  NO_ID,
  refreshed,
  type Field,
  type Problem,
  type TypedId,
} from "./meta";
import { Panel } from "./panel";
import { nextFrame } from "./viewport";
import type { EdgeCandidate, Extraction } from "./x-dom";

const EDGE_LABEL: Record<EdgeCandidate["edgeType"], string> = {
  quote: "Alıntı",
  reply: "Yanıt",
  retweet: "Yeniden paylaşım",
  mention: "Anma",
};

/** The post on the page, as index.ts keeps track of it. */
export interface PostHooks {
  /** The button that opened the panel, or its replacement if X redrew the row. */
  opener(): HTMLElement | null;
}

export interface CaptureHooks extends PostHooks {
  /**
   * Finds the same post again, reads it afresh, hides our buttons and brings it
   * into view. Null when the post is no longer on the page.
   */
  prepare(): Promise<Extraction | null>;
  restore(): void;
}

const panel = new Panel();

/** The worker has the picture; the panel may come back before the upload ends. */
export function shotDone(): void {
  panel.setHidden(false);
}

/** An unanswered save keeps its id, so a retry cannot record it twice. */
class RequestIds {
  private key = "";
  private id = "";
  for(form: unknown): string {
    const key = JSON.stringify(form);
    if (key !== this.key) {
      this.key = key;
      this.id = crypto.randomUUID();
    }
    return this.id;
  }
}

// --- shared pieces ---------------------------------------------------------------

function shortTime(iso: string | null): string {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return "zaman okunamadı";
  return date.toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" });
}

function summary(extraction: Extraction): HTMLElement {
  const { permalink, methods } = extraction;
  const mismatch = methods.handle_check?.replace("mismatch:", "@");
  return h(
    "div",
    { class: "summary" },
    h(
      "div",
      { class: "row" },
      h("span", { class: "handle" }, permalink ? `@${permalink.handle}` : "@?"),
      h("span", { class: "muted" }, shortTime(permalink?.postedAt ?? null)),
    ),
    h("p", { class: "text" }, extraction.text ?? "(metin yok ya da yalnız medya)"),
    permalink && h("p", { class: "mono muted" }, `gönderi ${permalink.postId}`),
    methods.text_method === "tweet-text-truncated" &&
      h("p", { class: "caution" }, "X bu metni kısaltmış. Tamamını saklamak için gönderide “Daha fazla göster”e basıp öyle kaydedin."),
    mismatch &&
      h("p", { class: "caution" }, `Satırda ${mismatch}, bağlantıda @${permalink?.handle} yazıyor; bu yüzden kimlik okunmadı.`),
  );
}

const VIA: Record<string, string> = {
  "dom-anchor": "takip düğmesinden",
  "profile-header": "profil başlığından",
  hovercard: "açık karttan",
};

interface IdField {
  node: HTMLElement;
  input: HTMLInputElement;
}

/**
 * A rest_id the page did not show: typed, or taken from the archive when this
 * handle is already recorded. The choice is the researcher's and its origin is
 * kept as the method; the panel fills nothing in by itself.
 */
function idField(id: string, label: Child[], handle: string | null, slot: TypedId): IdField {
  const input = h("input", {
    id, inputmode: "numeric", autocomplete: "off", spellcheck: "false", maxlength: "25", placeholder: "ör. 1234567890123456789",
  });
  input.value = slot.value;
  input.addEventListener("input", () => Object.assign(slot, { value: input.value, method: "manual" }));
  const known = h("div", { class: "known", hidden: true });
  if (handle) {
    void send<AccountsResponse>({ type: "ACCOUNT_LOOKUP", handle }).then((response) => {
      if (!response.ok || response.ids.length === 0) return;
      known.hidden = false;
      known.replaceChildren(
        h("p", { class: "muted" }, response.ids.length > 1 ? `@${handle} adı birden çok kayıtlı hesapta geçiyor:` : `@${handle} daha önce kaydedilmiş:`),
        ...response.ids.map((value) =>
          h(
            "button",
            {
              class: "ghost small", type: "button",
              onclick: () => {
                Object.assign(slot, { value, method: "known-account" });
                input.value = value;
                input.focus();
              },
            },
            "Kayıtlı kimliği kullan ",
            h("span", { class: "mono" }, value),
          ),
        ),
      );
    });
  }
  return { input, node: h("div", { class: "field" }, h("label", { for: id }, ...label), input, known) };
}

function problemList(problems: Problem[]): HTMLElement {
  return h(
    "ul",
    { class: "notice warn", role: "alert", id: "nit-problems" },
    ...problems.map((p) => h("li", {}, p.message)),
  );
}

/** Marks the fields the problems belong to and moves to the first one. */
function markFields(fields: Partial<Record<Field, HTMLElement>>, problems: Problem[]): void {
  const wrong = new Set(problems.map((p) => p.field));
  let first: HTMLElement | null = null;
  for (const [name, el] of Object.entries(fields) as [Field, HTMLElement][]) {
    const bad = wrong.has(name);
    if (bad) el.setAttribute("aria-describedby", "nit-problems");
    else if (el.getAttribute("aria-describedby") === "nit-problems") el.removeAttribute("aria-describedby");
    const control = el.matches("input, select") ? el : el.querySelector<HTMLElement>("input");
    if (el === control) el.setAttribute("aria-invalid", String(bad));
    el.classList.toggle("invalid", bad);
    if (bad) first ??= control;
  }
  first?.focus();
}

const FAILURE_TITLE: Record<Failure["kind"], string> = {
  backend_down: "Yerel backend'e ulaşılamıyor",
  rejected: "Kayıt reddedildi",
  identity_conflict: "Bu kimlik kayıtlarla çelişiyor",
  server_error: "Kayıt tamamlanamadı",
  capture_blocked: "Ekran görüntüsü alınamadı",
  post_gone: "Gönderi artık sayfada değil",
  stale_extension: "Sayfanın yenilenmesi gerekiyor",
};

function failureHint(kind: Failure["kind"]): Child[] {
  switch (kind) {
    case "backend_down":
      return ["Çalışmıyorsa ", h("code", {}, "backend"), " klasöründe ", h("code", {}, "python -m app.main"), " ile başlatın, sonra yeniden deneyin."];
    case "rejected":
      return ["Girdikleriniz duruyor; düzeltip yeniden deneyin."];
    case "identity_conflict":
      return []; // the backend's reason already says what to check
    case "post_gone":
      return ["Gönderiyi yeniden ekrana getirip “Yakala”ya basın; kodlamanız o gönderi için saklanır."];
    case "stale_extension":
      return ["Sayfa yenilenince bu paneldeki bilgiler silinir; notunuzu önce kopyalayın."];
    default:
      return ["Girdikleriniz duruyor; yeniden deneyebilirsiniz."];
  }
}

function failureView(failure: Failure, retry: (confirmed: boolean) => void): HTMLElement {
  const hint = failureHint(failure.kind);
  const button = (label: string, onclick: () => void) => h("button", { class: "ghost", type: "button", onclick }, label);
  return h(
    "div",
    { class: "notice danger", role: "alert" },
    h("strong", {}, FAILURE_TITLE[failure.kind]),
    h("p", { class: "reason" }, failure.error),
    hint.length > 0 && h("p", { class: "muted" }, ...hint),
    failure.kind === "stale_extension"
      ? button("Sayfayı yenile", () => location.reload())
      : failure.kind === "identity_conflict"
        ? button("Yine de bu kimlikle kaydet", () => retry(true))
        : failure.kind !== "post_gone" && button("Yeniden dene", () => retry(false)),
  );
}

function closeAction(): HTMLElement {
  return h("button", { class: "primary", type: "button", onclick: () => panel.close() }, "Kapat");
}

function formActions(label: string, save: () => void): HTMLButtonElement {
  const button = h("button", { class: "primary", type: "button", onclick: () => save() }, label);
  panel.actions(
    h("span", { class: "muted kbd" }, "Ctrl+Enter kaydeder · Esc kapatır"),
    h("button", { class: "ghost", type: "button", onclick: () => panel.close() }, "Vazgeç"),
    button,
  );
  return button;
}

async function whileBusy<T>(button: HTMLButtonElement, work: () => Promise<T>): Promise<T> {
  const label = button.textContent;
  button.textContent = "Kaydediliyor…";
  panel.setBusy(true);
  try {
    return await work();
  } finally {
    panel.setBusy(false);
    button.textContent = label;
  }
}

// --- capture ---------------------------------------------------------------------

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

function identityBlock(extraction: Extraction, field: IdField | null): HTMLElement {
  if (extraction.restId) {
    return h(
      "div",
      { class: "identity ok" },
      h("span", { class: "dot", "aria-hidden": "true" }),
      h("span", {}, "Kimlik doğrulandı ", h("span", { class: "muted" }, `(${VIA[extraction.restId.method] ?? extraction.restId.method})`)),
      h("span", { class: "mono" }, extraction.restId.value),
    );
  }
  return h(
    "div",
    { class: "identity warn" },
    h("p", {}, h("strong", {}, "Yazarın kimliği bu satırdan okunamadı. "),
      "Takip ettiğiniz hesaplarda ve zaman akışında X kimliği göstermez. Yazarın profiline gidip oradan yakalayın ya da kimliği girin."),
    field?.node,
  );
}

function codePicker(taxonomy: Taxonomy, selected: Set<string>): HTMLElement {
  const count = h("span", { class: "count", role: "status" });
  const update = () => (count.textContent = selected.size ? `${selected.size} kod seçili` : "En az bir kod seçin");
  update();
  const chip = (code: Taxonomy["codes"][number]) => {
    const id = `nit-code-${code.code}`;
    const input = h("input", { type: "checkbox", value: code.code, id, "aria-describedby": `${id}-def` });
    input.checked = selected.has(code.code);
    input.addEventListener("change", () => {
      if (input.checked) selected.add(code.code);
      else selected.delete(code.code);
      update();
    });
    const definition = [code.description, code.international_equivalent && `EN: ${code.international_equivalent}`].filter(Boolean);
    return h(
      "label",
      { class: "chip", for: id, title: definition.join("\n") },
      input,
      h("span", { class: "code mono" }, code.code),
      h("span", { class: "label" }, code.label),
      // Shown once the code is chosen: the moment to compare it with the post.
      h("span", { class: "def", id: `${id}-def` }, definition.join(" · ")),
    );
  };
  return h(
    "div",
    { class: "groups", role: "group", "aria-labelledby": "nit-codes" },
    h("div", { class: "row" }, h("span", { id: "nit-codes", class: "heading" }, "Kodlar"), count),
    ...Object.entries(taxonomy.groups).map(([prefix, label]) =>
      h(
        "fieldset",
        { class: "group" },
        h("legend", {}, h("span", { class: "mono" }, prefix), ` ${label}`),
        h("div", { class: "chips" }, ...taxonomy.codes.filter((c) => c.group_prefix === prefix).map(chip)),
      ),
    ),
  );
}

/**
 * What was written, as the backend received it: category and codes with their labels.
 * The researcher sees the coding they committed next to the seal, not only a hash
 * (2026-11-13 review: the success view showed the seal on an otherwise empty panel).
 */
function recorded(taxonomy: Taxonomy, meta: CaptureMeta): HTMLElement {
  return h(
    "div",
    { class: "recorded" },
    h("p", { class: "label" }, "Kaydedilen kodlama"),
    h("p", {}, taxonomy.categories.find((c) => c.key === meta.category)?.label ?? meta.category),
    h(
      "ul",
      { class: "recorded-codes" },
      ...meta.codes.map((code) =>
        h("li", {}, h("span", { class: "mono" }, code), h("span", {}, taxonomy.codes.find((c) => c.code === code)?.label ?? "")),
      ),
    ),
  );
}

const COVERAGE_NOTE: Record<Extract<CaptureResponse, { ok: true }>["coverage"], string | null> = {
  full: null,
  clipped: "Gönderinin bir kısmı ekran dışındaydı; görünen bölüm kırpıldı, tam ekran da saklandı.",
  covered: "Gönderinin bir kısmının üstünde sayfanın başka bir öğesi vardı; görüntüyü denetleyin, gerekirse yeniden yakalayın.",
  none: "Kırpma yapılamadı; görünür alanın tamamı birincil görüntü olarak saklandı.",
};

function stamp(result: Extract<CaptureResponse, { ok: true }>): HTMLElement {
  const coverage = COVERAGE_NOTE[result.crop_failed ? "none" : result.coverage];
  return h(
    "div",
    { class: "stamp", role: "status" },
    h("p", { class: "stamp-title" }, result.merged ? "Bekleyen kayıt tamamlandı" : "Kanıt kaydedildi"),
    h("p", { class: "mono" }, result.canonical_name.replace(/\.png$/, "")),
    h("p", { class: "mono muted" }, `sha256 ${result.screenshot_sha256.slice(0, 12)}…`),
    coverage && h("p", { class: "muted" }, coverage),
    result.replayed && h("p", { class: "muted" }, "Bu kayıt önceki denemede yazılmıştı; ikinci bir kayıt açılmadı."),
    result.clock_suspect &&
      h("p", { class: "caution" }, "Bilgisayarın saati gönderinin zamanından geride. Yakalama zamanı yanlış olabilir; saati düzeltip yeniden yakalayın."),
    h("p", { class: "muted" }, "Arşiv işleri kuyruğa alındı."),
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

export function openCaptureOverlay(opened: Extraction, hooks: CaptureHooks): void {
  const current = panel.open("Kanıt yakala", "Kodları seçin; kaydettiğinizde ekran görüntüsü alınır.", hooks.opener);
  if (!current) return;
  const postId = opened.permalink?.postId ?? null;
  const candidates = opened.edges.filter((e) => e.edgeType !== "retweet");
  const blank = (): CaptureDraft => ({
    codes: new Set(), category: "", note: "", authorId: { ...NO_ID }, edge: candidates.findIndex((e) => e.edgeType === "quote"),
  });
  let draft = (postId && drafts.get(postId)) || blank();
  if (postId) drafts.set(postId, draft);
  const requestIds = new RequestIds();

  const load = async (notice: string | null = null) => {
    panel.content(h("div", { class: "skeleton", role: "status" }, "Kod listesi yükleniyor…"));
    panel.alert();
    panel.actions();
    const book = await loadCodebook();
    if (!current()) return;
    if ("ok" in book) {
      panel.content(summary(opened), failureView(book, () => void load(notice)));
      return;
    }
    show(book, notice);
  };

  const show = ({ taxonomy, phase }: Codebook, notice: string | null) => {
    panel.setStatus([phase && `aşama ${phase}`, `kod kitabı ${taxonomy.version}`].filter(Boolean).join(" · "));
    // A code or category may be gone after a codebook update.
    for (const code of draft.codes) if (!taxonomy.codes.some((c) => c.code === code)) draft.codes.delete(code);
    if (!taxonomy.categories.some((c) => c.key === draft.category)) draft.category = "";

    const author = opened.restId
      ? null
      : idField("nit-restid", ["Yazarın sayısal kimliği (rest_id)"], opened.permalink?.handle ?? null, draft.authorId);
    const category = h(
      "select",
      { id: "nit-category", required: true },
      h("option", { value: "" }, "Kategori seçin"),
      ...taxonomy.categories.map((c) => h("option", { value: c.key }, c.label)),
    );
    category.value = draft.category;
    category.addEventListener("change", () => (draft.category = category.value));
    const note = h("textarea", { id: "nit-note", rows: "2", maxlength: "5000", placeholder: "Bağlam, kaynak, dikkat çeken ayrıntı" });
    note.value = draft.note;
    note.addEventListener("input", () => (draft.note = note.value));
    const codes = codePicker(taxonomy, draft.codes);

    const edgeChoice = (index: number, ...label: Child[]) => {
      const radio = h("input", { type: "radio", name: "nit-inline-edge", id: `nit-ie-${index}` });
      radio.checked = index === draft.edge;
      radio.addEventListener("change", () => (draft.edge = index));
      return h("label", { class: "radio", for: `nit-ie-${index}` }, radio, h("span", {}, ...label));
    };
    const edgeBox =
      candidates.length > 0 &&
      h(
        "fieldset",
        { class: "edgebox" },
        h("legend", {}, "Etkileşimi de kaydet"),
        ...candidates.map((c, index) =>
          edgeChoice(index, `${EDGE_LABEL[c.edgeType]} → `, h("span", { class: "mono" }, `@${c.target.handle}`)),
        ),
        edgeChoice(-1, "Kaydetme"),
      );

    const restored = started(draft) && !notice;
    panel.content(
      summary(opened),
      notice && h("p", { class: "notice plain", role: "status" }, notice),
      restored &&
        h(
          "div",
          { class: "notice plain", role: "status" },
          h("p", {}, "Bu gönderi için yarım kalan kodlama geri yüklendi."),
          h("button", {
            class: "ghost small", type: "button",
            onclick: () => {
              draft = blank();
              if (postId) drafts.set(postId, draft);
              panel.alert();
              show({ taxonomy, phase }, null);
              panel.focus("#nit-category");
            },
          }, "Temizle"),
        ),
      identityBlock(opened, author),
      h("div", { class: "field" }, h("label", { for: "nit-category" }, "Kategori"), category),
      codes,
      h("div", { class: "field" }, h("label", { for: "nit-note" }, "Not ", h("span", { class: "muted" }, "(isteğe bağlı)")), note),
      edgeBox,
    );

    const fields = { ...(author && { rest_id: author.input }), category, codes };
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
      const problems = ((built) => (built.ok ? [] : built.problems))(build(opened));
      panel.alert(problems.length > 0 && problemList(problems));
      markFields(fields, problems);
      if (problems.length) return;

      let stale: string | null = null;
      const result = await whileBusy(button, async () => {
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
      panel.alert();
      panel.content(summary({ ...opened, text: meta.post_text }), recorded(taxonomy, meta), stamp(response));
      panel.actions(closeAction());
      panel.focus(".foot .primary");
    };
    const button = formActions("Kanıtı kaydet", () => void save());
    if (!restored) panel.focus(author ? "#nit-restid" : "#nit-category");
  };

  void load();
}

// --- edge ------------------------------------------------------------------------

export function openEdgeOverlay(extraction: Extraction, hooks: PostHooks): void {
  const opened = panel.open(
    "Etkileşim kaydet", "Bu gönderideki etkileşimi iki hesap arasında bir kenar olarak kaydedin.", hooks.opener,
  );
  if (!opened) return;
  const author = extraction.permalink?.handle ?? extraction.visibleHandle;
  if (!extraction.permalink || !author) {
    panel.content(h("p", { class: "notice plain", role: "alert" }, "Gönderinin bağlantısı okunamadı; gönderiyi açıp tekrar deneyin."));
    panel.actions(closeAction());
    panel.focus(".foot .primary");
    return;
  }

  const manual: EdgeCandidate = {
    edgeType: "mention",
    source: { handle: author, restId: extraction.restId?.value ?? null },
    target: { handle: "", restId: null },
    method: "manual",
  };
  const candidates = [...extraction.edges, manual];
  let chosen = candidates[0]!;
  // Typed ids stay with the account they were typed for.
  const sourceIds = new Map<string, TypedId>();
  const targetIds = new Map<EdgeCandidate, TypedId>();
  const slot = <K>(map: Map<K, TypedId>, key: K): TypedId => {
    if (!map.has(key)) map.set(key, { ...NO_ID });
    return map.get(key)!;
  };
  const requestIds = new RequestIds();

  const target = h("input", {
    id: "nit-mention", placeholder: "kullanici_adi", autocomplete: "off", spellcheck: "false", maxlength: "16",
    "aria-label": "Anılan hesabın kullanıcı adı",
  });
  const note = h("textarea", { id: "nit-edge-note", rows: "2", maxlength: "5000", placeholder: "Bağlam, dikkat çeken ayrıntı" });
  const ids = h("div", { class: "ids" });
  let fields: Partial<Record<Field, HTMLElement>> = { target };

  const showIds = () => {
    const needed: Node[] = [];
    fields = { target };
    if (!chosen.source.restId) {
      const source = idField(
        "nit-src", [`@${chosen.source.handle} kimliği (zorunlu)`], chosen.source.handle, slot(sourceIds, chosen.source.handle),
      );
      fields.source = source.input;
      needed.push(source.node);
    }
    if (!chosen.target.restId) {
      const handle = chosen === manual ? null : chosen.target.handle;
      const field = idField(
        "nit-tgt",
        [handle ? `@${handle} kimliği ` : "Hedef kimliği ", h("span", { class: "muted" }, "(yoksa kullanıcı adıyla saklanır)")],
        handle,
        slot(targetIds, chosen),
      );
      fields.target_id = field.input;
      needed.push(field.node);
    }
    ids.replaceChildren(...needed);
  };

  const radios = candidates.map((candidate, index) => {
    const id = candidate === manual ? "nit-e-manual" : `nit-e-${index}`;
    const radio = h("input", { type: "radio", name: "nit-edge", id });
    radio.checked = candidate === chosen;
    radio.addEventListener("change", () => {
      chosen = candidate;
      showIds();
    });
    return radio;
  });
  const manualRadio = radios.at(-1)!;
  target.addEventListener("input", () => {
    manual.target.handle = target.value.trim().replace(/^@/, "");
    if (chosen === manual) return;
    manualRadio.checked = true;
    chosen = manual;
    showIds();
  });

  const save = async (confirmed = false): Promise<void> => {
    if (panel.busy) return;
    const built = buildEdgeBody(extraction, {
      candidate: chosen,
      sourceId: slot(sourceIds, chosen.source.handle),
      targetId: slot(targetIds, chosen),
      note: note.value,
    });
    panel.alert(!built.ok && problemList(built.problems));
    markFields(fields, built.ok ? [] : built.problems);
    if (!built.ok) return;
    const edge = { ...built.value, confirm_identity: confirmed, request_id: requestIds.for(built.value) };
    const response = await whileBusy(button, () => send<Extract<EdgeResponse, { ok: true }>>({ type: "EDGE_REQUEST", edge }));
    if (!response.ok) {
      panel.alert(failureView(response, (again) => void save(again)));
      return;
    }
    panel.content(
      summary(extraction),
      h(
        "div",
        { class: "stamp", role: "status" },
        h("p", { class: "stamp-title" }, "Kenar kaydedildi"),
        h("p", { class: "mono" }, `kenar #${response.edge_id}`),
        h("p", {}, `${EDGE_LABEL[edge.edge_type]}: `, h("span", { class: "mono" }, `@${edge.source.handle} → @${edge.target.handle}`)),
        h("p", { class: "muted" }, response.target_resolved ? "Hedef hesap kimliğiyle bağlandı." : "Hedef kimliği bilinmiyor; kullanıcı adıyla saklandı."),
      ),
    );
    panel.actions(closeAction());
    panel.focus(".foot .primary");
  };

  showIds();
  panel.content(
    summary(extraction),
    h(
      "fieldset",
      { class: "edgebox" },
      h("legend", {}, extraction.edges.length ? "Algılanan etkileşim" : "Etkileşim algılanmadı"),
      ...extraction.edges.map((candidate, index) =>
        h(
          "label",
          { class: "radio", for: `nit-e-${index}` },
          radios[index],
          h("span", {}, `${EDGE_LABEL[candidate.edgeType]}: `,
            h("span", { class: "mono" }, `@${candidate.source.handle}`), " → ",
            h("span", { class: "mono" }, `@${candidate.target.handle}`)),
        ),
      ),
      h(
        "div",
        { class: "radio" },
        manualRadio,
        h("label", { for: "nit-e-manual" }, "Anma (elle): ", h("span", { class: "mono" }, `@${author} → @`)),
        target,
      ),
    ),
    ids,
    h("div", { class: "field" }, h("label", { for: "nit-edge-note" }, "Not ", h("span", { class: "muted" }, "(isteğe bağlı)")), note),
  );
  const button = formActions("Kenarı kaydet", () => void save());
  panel.focus('input[type="radio"]:checked');
}
