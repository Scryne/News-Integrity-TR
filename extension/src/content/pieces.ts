/** Parts both forms use: the post they are about, ids, problems, failures and the save button. */

import type { AccountsResponse, Failure } from "../shared/messages";
import { send } from "./client";
import { h, icon, type Child } from "./dom";
import type { Field, Problem, TypedId } from "./meta";
import { Panel } from "./panel";
import type { EdgeCandidate, Extraction } from "./x-dom";

export const panel = new Panel();

export const EDGE_LABEL: Record<EdgeCandidate["edgeType"], string> = {
  quote: "Alıntı",
  reply: "Yanıt",
  retweet: "Yeniden paylaşım",
  mention: "Anma",
};

/** The post on the page, as index.ts keeps track of it. */
export interface PostHooks {
  /** The button that opened the panel, or its replacement if X redrew the row. */
  opener(): HTMLElement | null;
  /** The post's element now, if it is still on the page. */
  article(): Element | null;
  /** Scrolls the post out from under the panel if the panel covers it. */
  keepClear(panelTop: number): void;
}

/** An unanswered save keeps its id, so a retry cannot record it twice. */
export class RequestIds {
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

// --- the post ----------------------------------------------------------------------

function shortTime(iso: string | null): string {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return "zaman okunamadı";
  return date.toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" });
}

/** Whose post this record is about. Kept apart from the codes, which are about the post. */
export function record(extraction: Extraction, codebook = "", ...more: Child[]): HTMLElement {
  const { permalink, text } = extraction;
  const shown = text ?? "(metin yok ya da yalnız medya)";
  return h(
    "div",
    { class: "record" },
    h("span", { class: "handle" }, permalink ? `@${permalink.handle}` : "@?"),
    h("span", {}, shortTime(permalink?.postedAt ?? null)),
    h("p", { class: "text", title: shown }, shown),
    h("span", { class: "mono" }, [permalink && `gönderi ${permalink.postId}`, codebook].filter(Boolean).join(" · ")),
    ...more,
  );
}

/** What the page did not show in full, or contradicted itself about. */
export function cautions(extraction: Extraction): Child[] {
  const { permalink, methods } = extraction;
  const mismatch = methods.handle_check?.replace("mismatch:", "@");
  return [
    methods.text_method === "tweet-text-truncated" &&
      caution("X bu metni kısaltmış. Tamamını saklamak için gönderide “Daha fazla göster”e basıp öyle kaydedin."),
    mismatch && caution(`Satırda ${mismatch}, bağlantıda @${permalink?.handle} yazıyor; bu yüzden kimlik okunmadı.`),
  ];
}

export function caution(...text: Child[]): HTMLElement {
  return h("p", { class: "caution" }, icon("alert"), h("span", {}, ...text));
}

/** "An earlier form came back", with the way to start over. */
export function restoredNotice(text: string, clear: () => void): HTMLElement {
  return h(
    "div",
    { class: "notice plain", role: "status" },
    h("p", {}, text),
    h("button", { class: "quiet", type: "button", onclick: clear }, "Temizle"),
  );
}

// --- ids ---------------------------------------------------------------------------

export interface IdField {
  node: HTMLElement;
  input: HTMLInputElement;
}

/**
 * A rest_id the page did not show: typed, or taken from the archive when this
 * handle is already recorded. The choice is the researcher's and its origin is
 * kept as the method; the panel fills nothing in by itself.
 */
export function idField(
  id: string, label: Child[], handle: string | null, slot: TypedId, onReused: (input: HTMLInputElement) => void,
): IdField {
  const input = h("input", {
    id, class: "mono", inputmode: "numeric", autocomplete: "off", spellcheck: "false", maxlength: "25", placeholder: "ör. 1234567890123456789",
  });
  input.value = slot.value;
  input.addEventListener("input", () => Object.assign(slot, { value: input.value, method: "manual" }));
  const known = h("div", { class: "known", hidden: true });
  if (handle) {
    void send<AccountsResponse>({ type: "ACCOUNT_LOOKUP", handle }).then((response) => {
      if (!response.ok || response.ids.length === 0) return;
      known.hidden = false;
      known.replaceChildren(
        h("p", {}, response.ids.length > 1 ? `@${handle} adı birden çok kayıtlı hesapta geçiyor:` : `@${handle} daha önce kaydedilmiş:`),
        ...response.ids.map((value) =>
          h(
            "button",
            {
              class: "quiet", type: "button",
              onclick: () => {
                input.value = value;
                input.dispatchEvent(new Event("input", { bubbles: true }));
                Object.assign(slot, { value, method: "known-account" });
                onReused(input);
              },
            },
            "Kayıtlı kimliği kullan ",
            h("span", { class: "mono" }, value),
          ),
        ),
      );
    });
  }
  return { input, node: h("div", { class: "field id" }, h("label", { for: id }, ...label), input, known) };
}

export const repeatedEdge = (earlier: number): HTMLElement =>
  caution(`Aynı etkileşim daha önce de kaydedilmişti (kenar #${earlier}). İkisi de saklandı.`);

// --- problems and failures ------------------------------------------------------------

function problemList(problems: Problem[]): HTMLElement {
  return h(
    "div",
    { class: "notice warn", role: "alert", id: "nit-problems" },
    h("ul", {}, ...problems.map((p) => h("li", {}, icon("alert"), p.message))),
  );
}

/** Marks the fields the problems belong to and returns the control of the first one. */
function markFields(fields: Partial<Record<Field, HTMLElement>>, problems: Problem[]): { name: Field; control: HTMLElement } | null {
  const wrong = new Set(problems.map((p) => p.field));
  let first: { name: Field; control: HTMLElement } | null = null;
  for (const [name, el] of Object.entries(fields) as [Field, HTMLElement][]) {
    const bad = wrong.has(name);
    if (bad) el.setAttribute("aria-describedby", "nit-problems");
    else if (el.getAttribute("aria-describedby") === "nit-problems") el.removeAttribute("aria-describedby");
    const control = el.matches("input") ? el : el.querySelector<HTMLElement>("input");
    if (el === control) el.setAttribute("aria-invalid", String(bad));
    el.classList.toggle("invalid", bad);
    if (bad && control) first ??= { name, control };
  }
  return first;
}

/**
 * Shows what keeps the form from being saved, and lets go of each line as soon as
 * it is put right: a list that still asks for a code already chosen misleads.
 */
export function reportProblems(
  problems: Problem[], fields: () => Partial<Record<Field, HTMLElement>>, check: () => Problem[],
): { name: Field; control: HTMLElement } | null {
  panel.alert(problems.length > 0 && problemList(problems));
  let shown = said(problems);
  if (problems.length) {
    panel.onEdit = () => {
      const left = check();
      if (said(left) !== shown) {
        shown = said(left);
        if (left.length) panel.amend(problemList(left));
        else panel.alert();
      }
      markFields(fields(), left);
    };
  }
  return markFields(fields(), problems);
}

const said = (problems: Problem[]) => problems.map((p) => p.message).join("\n");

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
      return ["Gönderiyi yeniden ekrana getirip yeniden deneyin. Kodlamanız bu gönderi için saklanıyor; paneli kapatsanız da geri gelir."];
    case "stale_extension":
      return ["Sayfa yenilenince bu paneldeki bilgiler silinir; notunuzu önce kopyalayın."];
    default:
      return ["Girdikleriniz duruyor; yeniden deneyebilirsiniz."];
  }
}

export function failureView(failure: Failure, retry: (confirmed: boolean) => void): HTMLElement {
  const hint = failureHint(failure.kind);
  const [label, act]: [string, () => void] =
    failure.kind === "stale_extension"
      ? ["Sayfayı yenile", () => location.reload()]
      : failure.kind === "identity_conflict"
        ? ["Yine de bu kimlikle kaydet", () => retry(true)]
        : ["Yeniden dene", () => retry(false)];
  return h(
    "div",
    { class: "notice danger", role: "alert" },
    icon("alert"),
    h("div", {}, h("strong", {}, FAILURE_TITLE[failure.kind]), h("p", { class: "reason" }, failure.error), hint.length > 0 && h("p", {}, ...hint)),
    h("button", { class: "step", type: "button", onclick: act }, label),
  );
}

// --- saving --------------------------------------------------------------------------

export function closeAction(): HTMLElement {
  return h("div", { class: "foot" }, h("button", { class: "primary", type: "button", onclick: () => panel.close() }, "Kapat"));
}

export interface Actions {
  foot: HTMLElement;
  /** The button's words while and after the work. */
  name: HTMLElement;
}

/** Esc and Enter of this keyboard: leave, save. */
export function formActions(label: string, save: () => void): Actions {
  const name = h("span", {}, label);
  const foot = h(
    "div",
    { class: "foot" },
    h("button", { class: "cancel", type: "button", onclick: () => panel.close() }, h("span", {}, "Vazgeç"), h("kbd", {}, "Esc")),
    h("button", { class: "primary", type: "button", onclick: () => save() }, name, h("kbd", {}, "Ctrl ↵")),
  );
  return { foot, name };
}

export async function whileBusy<T>({ name }: Actions, work: () => Promise<T>): Promise<T> {
  const label = name.textContent;
  name.textContent = "Kaydediliyor…";
  panel.setBusy(true);
  try {
    return await work();
  } finally {
    panel.setBusy(false);
    name.textContent = label;
  }
}
