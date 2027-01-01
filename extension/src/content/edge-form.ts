/** The edge form: one interaction between two accounts, without a screenshot. */

import type { EdgeResponse } from "../shared/messages";
import { send } from "./client";
import { h } from "./dom";
import { buildEdgeBody, NO_ID, type Field, type TypedId } from "./meta";
import {
  caution, cautions, closeAction, EDGE_LABEL, failureView, formActions, idField, panel, record, reportProblems, RequestIds,
  restoredNotice, whileBusy, type PostHooks,
} from "./pieces";
import { edgeTape } from "./tape";
import type { EdgeCandidate, Extraction } from "./x-dom";

const MANUAL = "manual";

/** Kept per post until it is saved, like the capture form's. */
interface EdgeDraft {
  /** Which candidate; null until the person chooses, then its key. */
  chosen: string | null;
  handle: string;
  note: string;
  /** Typed ids stay with the account they were typed for. */
  sourceIds: Map<string, TypedId>;
  targetIds: Map<string, TypedId>;
}

const drafts = new Map<string, EdgeDraft>();
const blank = (): EdgeDraft => ({ chosen: null, handle: "", note: "", sourceIds: new Map(), targetIds: new Map() });

function started(draft: EdgeDraft): boolean {
  const typed = [...draft.sourceIds.values(), ...draft.targetIds.values()].some((id) => id.value.trim());
  return draft.chosen !== null || !!draft.handle.trim() || !!draft.note.trim() || typed;
}

const keyOf = (c: EdgeCandidate) => (c.method === MANUAL ? MANUAL : `${c.edgeType}:${c.source.handle}:${c.target.handle}`);

export function openEdgeOverlay(extraction: Extraction, hooks: PostHooks): void {
  if (!panel.open({ kind: "edge", title: "Etkileşim kaydet", returnFocus: hooks.opener })) return;
  const author = extraction.permalink?.handle ?? extraction.visibleHandle;
  if (!extraction.permalink || !author) {
    panel.show({
      info: [record(extraction)],
      body: [h("div", { class: "notice plain", role: "alert" }, caution("Gönderinin bağlantısı okunamadı; gönderiyi açıp tekrar deneyin.")), closeAction()],
    });
    panel.focus(".foot .primary");
    return;
  }
  panel.onResize = hooks.keepClear;
  show(extraction, extraction.permalink.postId, author, hooks);
}

function show(extraction: Extraction, postId: string, author: string, hooks: PostHooks): void {
  const draft = drafts.get(postId) ?? blank();
  drafts.set(postId, draft);
  const restored = started(draft);
  const manual: EdgeCandidate = {
    edgeType: "mention",
    source: { handle: author, restId: extraction.restId?.value ?? null },
    target: { handle: draft.handle.trim().replace(/^@/, ""), restId: null },
    method: MANUAL,
  };
  const candidates = [...extraction.edges, manual];
  let chosen = candidates.find((c) => keyOf(c) === draft.chosen) ?? candidates[0]!;
  const slot = (map: Map<string, TypedId>, key: string): TypedId => {
    if (!map.has(key)) map.set(key, { ...NO_ID });
    return map.get(key)!;
  };
  const requestIds = new RequestIds();

  const target = h("input", {
    id: "nit-mention", class: "mono", placeholder: "kullanici_adi", autocomplete: "off", spellcheck: "false", maxlength: "16",
    "aria-label": "Anılan hesabın kullanıcı adı",
  });
  target.value = draft.handle;
  const note = h("textarea", { id: "nit-edge-note", rows: "2", maxlength: "5000", placeholder: "Bağlam, dikkat çeken ayrıntı (isteğe bağlı)" });
  note.value = draft.note;
  note.addEventListener("input", () => (draft.note = note.value));
  const ids = h("div", { class: "ids" });
  let fields: Partial<Record<Field, HTMLElement>> = { target };

  const tape = () =>
    panel.tapeText(
      edgeTape(
        h("strong", {}, EDGE_LABEL[chosen.edgeType]), " ",
        h("span", { class: "mono" }, `@${chosen.source.handle} → @${chosen.target.handle || "…"}`),
      ),
    );
  const showIds = () => {
    const needed: Node[] = [];
    fields = { target };
    const reused = (input: HTMLInputElement) => input.focus();
    if (!chosen.source.restId) {
      const { handle } = chosen.source;
      const source = idField("nit-src", [`@${handle} kimliği (zorunlu)`], handle, slot(draft.sourceIds, handle), reused);
      fields.source = source.input;
      needed.push(source.node);
    }
    if (!chosen.target.restId) {
      const handle = chosen === manual ? null : chosen.target.handle;
      const field = idField(
        "nit-tgt", [handle ? `@${handle} kimliği ` : "Hedef kimliği ", h("span", { class: "soft" }, "(yoksa kullanıcı adıyla saklanır)")],
        handle, slot(draft.targetIds, keyOf(chosen)), reused,
      );
      fields.target_id = field.input;
      needed.push(field.node);
    }
    ids.replaceChildren(...needed);
    tape();
  };
  const choose = (candidate: EdgeCandidate) => {
    chosen = candidate;
    draft.chosen = keyOf(candidate);
    showIds();
  };

  const radios = candidates.map((candidate, index) => {
    const radio = h("input", { type: "radio", name: "nit-edge", id: candidate === manual ? "nit-e-manual" : `nit-e-${index}` });
    radio.checked = candidate === chosen;
    radio.addEventListener("change", () => choose(candidate));
    return radio;
  });
  const manualRadio = radios.at(-1)!;
  target.addEventListener("input", () => {
    draft.handle = target.value;
    manual.target.handle = target.value.trim().replace(/^@/, "");
    if (chosen === manual) return tape();
    manualRadio.checked = true;
    choose(manual);
  });

  const save = async (confirmed = false): Promise<void> => {
    if (panel.busy) return;
    const build = () =>
      buildEdgeBody(extraction, {
        candidate: chosen,
        sourceId: slot(draft.sourceIds, chosen.source.handle),
        targetId: slot(draft.targetIds, keyOf(chosen)),
        note: draft.note,
      });
    const built = build();
    reportProblems(built.ok ? [] : built.problems, () => fields, () => ((now) => (now.ok ? [] : now.problems))(build()))?.control.focus();
    if (!built.ok) return;
    const edge = { ...built.value, confirm_identity: confirmed, request_id: requestIds.for(built.value) };
    const response = await whileBusy(actions, () => send<Extract<EdgeResponse, { ok: true }>>({ type: "EDGE_REQUEST", edge }));
    if (!response.ok) {
      panel.alert(failureView(response, (again) => void save(again)));
      return;
    }
    drafts.delete(postId);
    panel.printed(
      h(
        "div",
        { class: "stamp", role: "status" },
        h("p", { class: "stamp-title" }, "Kenar kaydedildi"),
        h("p", { class: "mono canonical" }, `kenar #${response.edge_id}`),
        record(extraction),
        h(
          "div", { class: "recorded" },
          h("p", { class: "lead" }, "Bu gönderide gözlenen"),
          h("p", {}, `${EDGE_LABEL[edge.edge_type]}: `, h("span", { class: "mono" }, `@${edge.source.handle} → @${edge.target.handle}`)),
        ),
        h(
          "div", { class: "remarks" },
          response.earlier_edge_id !== null && caution(`Aynı etkileşim daha önce de kaydedilmişti (kenar #${response.earlier_edge_id}). İkisi de saklandı.`),
          h("p", {}, response.target_resolved ? "Hedef hesap kimliğiyle bağlandı." : "Hedef kimliği bilinmiyor; kullanıcı adıyla saklandı."),
        ),
      ),
      closeAction(),
    );
    panel.focus(".foot .primary");
  };

  const actions = formActions("Kenarı kaydet", () => void save());
  panel.show({
    info: [
      record(extraction),
      ...cautions(extraction),
      restored &&
        restoredNotice("Bu gönderi için yarım kalan kenar geri yüklendi.", () => {
          drafts.delete(postId);
          panel.alert();
          show(extraction, postId, author, hooks);
        }),
    ],
    body: [
      h(
        "div",
        { class: "form" },
        h(
          "fieldset",
          { class: "choices" },
          h("legend", {}, extraction.edges.length ? "Algılanan etkileşim" : "Etkileşim algılanmadı"),
          ...extraction.edges.map((candidate, index) =>
            h(
              "label",
              { class: "choice", for: `nit-e-${index}` },
              radios[index],
              h("span", {}, `${EDGE_LABEL[candidate.edgeType]}: `, h("span", { class: "mono" }, `@${candidate.source.handle} → @${candidate.target.handle}`)),
            ),
          ),
          h(
            "div",
            { class: "choice" },
            manualRadio,
            h("label", { for: "nit-e-manual" }, "Anma (elle): ", h("span", { class: "mono" }, `@${author} → @`)),
            target,
          ),
        ),
        ids,
        h("div", { class: "field note" }, h("label", { for: "nit-edge-note" }, "Not"), note),
        h(
          "div", { class: "end" },
          h("p", { class: "soft" }, "Bu gönderideki etkileşimi iki hesap arasında bir kenar olarak kaydeder; görüntü alınmaz."),
          actions.foot,
        ),
      ),
    ],
  });
  showIds();
  panel.focus('input[type="radio"]:checked');
}
