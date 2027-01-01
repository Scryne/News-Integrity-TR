/**
 * Panel CSS — values are the DESIGN.md tokens; everything stays in the shadow root.
 * `data-layout` is "board" (every key beside the others) or "tabs" (one axis at a time).
 */
export const STYLES = `
:host {
  --body: #C3D0DB; --body-low: #AEBECB; --rim: #DCE5EC; --groove: #6E8394; --well: #D0DBE4;
  --key: #FBFDFE; --key-low: #E6EDF2; --key-edge: #8195A5;
  --ink: #16232E; --soft: #33475A;
  --tape: #FFFEF8; --tape-ink: #171B1F; --tape-soft: #4A5156; --tape-line: #C9C7BA;
  --axis-0: #3B45B5; --axis-1: #94480A; --axis-2: #0B635C; --axis-3: #86327F; --axis-k: #2C3E4E; --on-axis: #FFFFFF;
  --enter: #1D3244; --enter-low: #14242F; --enter-edge: #071019; --enter-ink: #FFFFFF;
  --note: #FFE9CC; --note-ink: #5C2E00; --focus: #16232E; --mark: #16232E; --mark-halo: #FFFFFF;
  --shade: rgba(12, 28, 42, .42);
  color-scheme: light;
}
:host([data-theme="dim"]), :host([data-theme="black"]) {
  --body: #2E3B46; --body-low: #222D36; --rim: #4C5E6C; --groove: #10181E; --well: #1F2932;
  --key: #44545F; --key-low: #3A4954; --key-edge: #141D24;
  --ink: #F2F7FA; --soft: #C3D1DB;
  --tape: #F6F4E8;
  --enter: #FBF8EA; --enter-low: #E4E0CB; --enter-edge: #0D151B; --enter-ink: #16232E;
  --note: #4D3A24; --note-ink: #FFDDB0; --focus: #FFFFFF; --mark: #FFFFFF; --mark-halo: #0B1319;
  --shade: rgba(0, 0, 0, .6);
  color-scheme: dark;
}
:host([data-theme="dim"]) .key, :host([data-theme="black"]) .key, :host([data-theme="dim"]) .tabs, :host([data-theme="black"]) .tabs {
  --axis-0: #C0C5FF; --axis-1: #FFC88A; --axis-2: #86E6D8; --axis-3: #F5BBEE; --axis-k: #DBE6EE; --on-axis: #14202A;
}
*, *::before, *::after { box-sizing: border-box; }
p, h2, h3, ol, ul, fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
ol, ul { list-style: none; }
button, input, textarea { font: inherit; color: inherit; }
button { cursor: pointer; }
button, label, input { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
button { user-select: none; -webkit-user-select: none; }
[hidden] { display: none !important; }
.unseen { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.icon { width: 16px; height: 16px; flex: none; }
.mono, .code, kbd, code { font-family: "NIT Mono", ui-monospace, Consolas, monospace; font-variant-numeric: tabular-nums; }
.soft { color: var(--soft); }

/* --- shell --- */
.aside, .body, .panel, .alerts, textarea { scrollbar-width: thin; scrollbar-color: var(--soft) transparent; }
textarea { scrollbar-color: var(--tape-soft) transparent; }
.panel {
  --u: calc((100cqw - 84px) / 8); --kh: 41px; --gap: 6px; --under: 14px;
  position: fixed; z-index: 2147483646; bottom: 0; left: 50%;
  width: min(1240px, calc(100vw - 24px)); margin-left: calc(min(1240px, 100vw - 24px) / -2);
  max-height: calc(100dvh - 20px);
  display: grid; grid-template: "slot aside close" auto "info info info" auto "alerts alerts alerts" auto "body body body" minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 1.5fr) 36px;
  column-gap: 16px; padding: 0 16px 14px;
  background: linear-gradient(var(--body), var(--body-low)); color: var(--ink);
  border-radius: 20px 20px 0 0;
  box-shadow: inset 0 1px 0 var(--rim), 0 20px 48px -6px var(--shade), 0 3px 10px rgba(12, 28, 42, .18);
  font: 450 13px/1.35 "NIT Sans", "Segoe UI", system-ui, sans-serif; text-align: left;
  transition: transform 180ms cubic-bezier(.2, .9, .3, 1), opacity 120ms ease-out;
}
@starting-style { .panel { transform: translateY(28px); opacity: 0; } }
.panel:focus { outline: none; }
.panel[data-kind="edge"] { width: min(820px, calc(100vw - 24px)); margin-left: calc(min(820px, 100vw - 24px) / -2); }
:is(button, input, textarea, .aside, .printed):focus-visible, .key:has(input:focus-visible), .choice:has(input[type="radio"]:focus-visible) {
  outline: 2px solid var(--focus); outline-offset: 2px;
}
.choice input[type="radio"]:focus-visible { outline: none; }
.close { grid-area: close; align-self: center; width: 36px; height: 36px; border: 0; border-radius: 50%; background: none; display: grid; place-items: center; }
.body { grid-area: body; overflow: auto; overscroll-behavior: contain; margin: 0 -4px; padding: 3px 4px 4px; }

/* --- tape --- */
.slot { grid-area: slot; position: relative; padding: 9px 4px 6px; height: 76px; display: flex; align-items: flex-end; }
.slot::after { content: ""; position: absolute; left: 0; right: 0; bottom: 2px; height: 7px; border-radius: 4px; background: var(--groove); box-shadow: inset 0 2px 2px rgba(0, 0, 0, .3); }
.tape { position: relative; z-index: 1; min-width: 0; flex: 1; margin: 0 6px; }
.track { display: flex; }
.waiting { padding: 0 2px 15px; font-size: 16px; font-weight: 700; }
.slot:has(.waiting)::after { display: none; }
.strip {
  min-width: 0; height: 44px; display: flex; align-items: center; background: var(--tape); color: var(--tape-ink);
  border-radius: 3px 3px 0 0; box-shadow: 0 -2px 8px rgba(12, 28, 42, .16); padding: 0 14px 0 12px; gap: 12px;
}
.lead { flex: none; font-size: 12px; line-height: 1.25; color: var(--tape-soft); }
.strip.missing .count { margin: 0 -6px; padding: 0 6px; border-radius: 4px; background: #FFE0B8; color: #5C2E00; }
.count { display: block; color: var(--tape-ink); font-weight: 650; }
.printed { min-width: 0; display: flex; align-items: center; }
.tape .printed { max-height: 40px; }
.printed li { display: flex; align-items: baseline; gap: 6px; padding: 0 11px; border-left: 1px dashed var(--tape-line); white-space: nowrap; font-weight: 550; transition: transform 110ms ease-out, opacity 110ms ease-out; }
.printed .code { font-size: 15px; font-weight: 750; }
@starting-style { .tape .printed li { transform: translateX(-10px); opacity: 0; } }
.axis-0 { --axis: var(--axis-0); } .axis-1 { --axis: var(--axis-1); } .axis-2 { --axis: var(--axis-2); } .axis-3 { --axis: var(--axis-3); }
.printed .code { color: var(--axis, var(--tape-ink)); }
.strip:not([data-fit="names"]) .printed li { padding: 0 9px; }
.strip:not([data-fit="names"]) .name { display: none; }
.strip[data-fit="run"] .printed { overflow-x: auto; scrollbar-width: none; }
.strip[data-fit="run"] .printed:not(:focus-visible) { -webkit-mask: linear-gradient(90deg, rgba(0, 0, 0, .15), #000 26px); }
.strip[data-fit="two"] .printed { flex-wrap: wrap; align-content: center; gap: 0 10px; }
.strip[data-fit="two"] .printed li { padding: 0; border: 0; line-height: 19px; }
.strip[data-fit="two"] .code { font-size: 13px; }
.relation { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 14px; }
.aside { grid-area: aside; align-self: center; max-height: 72px; margin-top: 7px; overflow: auto; font-size: 13px; line-height: 18px; color: var(--ink); text-wrap: pretty; }
.aside .code { font-weight: 750; }
/* more below: the last line fades, and the keyboard can reach it */
.aside.long { padding-right: 8px; }
.aside.long:not(:focus-visible) { -webkit-mask: linear-gradient(#000 calc(100% - 15px), rgba(0, 0, 0, .25)); }

/* --- what the record is about --- */
.info { grid-area: info; display: grid; gap: 5px; padding: 7px 6px 8px; }
.record { display: flex; align-items: baseline; gap: 12px; white-space: nowrap; min-width: 0; color: var(--soft); }
.record .handle { color: var(--ink); font-weight: 700; font-size: 15px; }
.record .text { flex: 1 1 0; min-width: 60px; overflow: hidden; text-overflow: ellipsis; color: var(--ink); }
.record .mono { font-size: 12px; }
.facts { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 28px; }
.identity { display: flex; flex-wrap: wrap; align-items: center; gap: 0 7px; }
.identity .mono { font-size: 12.5px; }
.identity.missing { flex: 1 1 100%; gap: 8px 20px; padding: 9px 12px; border-radius: 10px; background: var(--note); color: var(--note-ink); }
.identity.missing > p { flex: 1 1 320px; max-width: 62ch; } .identity.missing > .id { flex: 1 1 360px; }
.id { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 8px; }
.id label { flex: 1 1 100%; }
.id input { width: 218px; }
.known { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; }
.caution { display: flex; gap: 7px; align-items: flex-start; }
.caution .icon { margin-top: 1px; }
.info > .caution { color: var(--ink); }
.choices { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
.choices legend { float: left; padding: 0; margin-right: 4px; }
.choice { display: flex; align-items: center; gap: 7px; min-height: 26px; padding: 2px 10px 2px 8px; border-radius: 7px; cursor: pointer; background: var(--well); }
.choice input[type="radio"] { width: 15px; height: 15px; margin: 0; accent-color: var(--ink); }
.choice:has(input[type="radio"]:checked) { background: var(--tape); color: var(--tape-ink); }
.choice:has(input[type="radio"]:checked) input[type="radio"] { accent-color: var(--tape-ink); color-scheme: light; }
.choice label { cursor: pointer; }
.quiet { border: 0; background: none; padding: 3px 0; text-align: left; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }

/* --- problems --- */
.alerts { grid-area: alerts; margin: 0 2px 8px; max-height: 30dvh; overflow: auto; }
.notice { display: flex; align-items: flex-start; gap: 4px 12px; border-radius: 10px; padding: 9px 12px; background: var(--note); color: var(--note-ink); }
.notice.warn ul { display: flex; flex-wrap: wrap; gap: 4px 22px; }
.notice.warn li { display: flex; gap: 6px; font-weight: 600; }
.notice.plain { align-items: baseline; flex-wrap: wrap; padding: 5px 10px; background: var(--well); color: var(--ink); }
.notice.danger > div { flex: 1; display: grid; gap: 2px; max-width: 92ch; }
.notice .reason { overflow-wrap: anywhere; }
.notice .icon { margin-top: 1px; }
.notice code { font-size: 12.5px; font-weight: 600; }
.step { align-self: center; flex: none; min-height: 34px; padding: 0 14px; border: 0; border-radius: 8px; font-weight: 650; background: var(--tape); color: var(--tape-ink); box-shadow: 0 2px 0 var(--key-edge); }
.step:active { transform: translateY(2px); box-shadow: none; }

/* --- keys --- */
.form { container-type: inline-size; display: grid; gap: var(--gap); align-items: start; }
.keyboard, .codes { display: contents; }
.row { display: flex; gap: var(--gap); }
.row h3 { position: absolute; clip-path: inset(50%); }
.key, .cancel, .primary {
  position: relative; height: var(--kh); margin-bottom: 3px; border: 0; border-radius: 8px; cursor: pointer; user-select: none;
  background: linear-gradient(var(--key), var(--key-low)); color: var(--ink);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .28), 0 3px 0 var(--key-edge), 0 4px 5px rgba(12, 28, 42, .2);
  transition: transform 70ms ease-out, box-shadow 70ms ease-out;
}
.key { --axis: var(--axis-k); flex: none; width: var(--u); display: grid; grid-template-columns: 17px minmax(0, 1fr); align-items: center; gap: 5px; padding: 0 2px 0 8px; }
.axis-0 .key { --axis: var(--axis-0); } .axis-1 .key { --axis: var(--axis-1); } .axis-2 .key { --axis: var(--axis-2); } .axis-3 .key { --axis: var(--axis-3); }
.key input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.cap { display: grid; justify-items: start; line-height: 1; gap: 3px; }
.cap kbd { font-size: 15px; font-weight: 700; }
.cap kbd:empty { display: none; }
.cap .code { font-size: 12px; font-weight: 700; color: var(--axis); }
.key .name { font-size: 12.5px; line-height: 1.16; font-weight: 530; overflow-wrap: break-word; }
/* its own corner, kept free on every key: choosing one moves no word */
.key > .icon { display: none; position: absolute; top: 4px; right: 3px; width: 10px; height: 10px; stroke-width: 3.2; }
.key .name { padding-right: 2px; }
.key .name::before { content: ""; float: right; width: 13px; height: 12px; }
.key:has(input:checked) { transform: translateY(2px); background: var(--axis); color: var(--on-axis); box-shadow: inset 0 2px 3px rgba(0, 0, 0, .28), 0 1px 0 var(--key-edge); }
.key:has(input:checked) .code { color: inherit; }
.key:has(input:checked) > .icon { display: block; }
.key:active, .cancel:active, .primary:active { transform: translateY(3px); box-shadow: 0 0 0 var(--key-edge); }
.categories.invalid .key { box-shadow: inset 0 0 0 2px var(--note-ink), 0 3px 0 var(--key-edge); }
.foot { display: flex; gap: 8px; }
.cancel, .primary { display: grid; align-content: center; gap: 1px; padding: 0 12px; text-align: left; font-weight: 600; }
.cancel kbd, .primary kbd { font-size: 12px; font-weight: 500; }
.primary { background: linear-gradient(var(--enter), var(--enter-low)); color: var(--enter-ink); font-weight: 700; font-size: 15px; line-height: 1.2; box-shadow: inset 0 1px 0 rgba(255, 255, 255, .2), 0 3px 0 var(--enter-edge), 0 4px 6px rgba(12, 28, 42, .28); }
[aria-disabled="true"] { cursor: progress; opacity: .72; }
@media (hover: hover) and (pointer: fine) {
  .key:not(:has(input:checked)):hover, .cancel:hover { background: var(--key); }
  .close:hover { background: var(--well); }
  .tabs button:not([aria-pressed="true"]):hover { background: var(--key); }
  .choice:not(:has(input[type="radio"]:checked)):hover { background: var(--key); }
  .quiet:hover { text-decoration-thickness: 2px; }
  .primary:not([aria-disabled="true"]):hover { background: var(--enter); }
}
input:not([type="radio"], [type="checkbox"]), textarea {
  background: var(--tape); color: var(--tape-ink); border: 1px solid var(--groove); border-radius: 7px; padding: 3px 8px; color-scheme: light;
}
input::placeholder, textarea::placeholder { color: #5A6166; opacity: 1; }
input[aria-invalid="true"] { border-color: var(--note-ink); box-shadow: 0 0 0 1px var(--note-ink); }
textarea { resize: none; width: 100%; line-height: 1.3; scrollbar-width: thin; }

/* every key beside the others, in the places they have on the desk */
:host([data-layout="board"]) [data-kind="capture"] .form { grid-template: repeat(4, auto) / 100%; }
:host([data-layout="board"]) [data-kind="capture"] .form > *, :host([data-layout="board"]) .codes > * { grid-column: 1; }
:host([data-layout="board"]) .row.axis-0:not(.loose) { grid-row: 1; }
:host([data-layout="board"]) .row.axis-1:not(.loose) { grid-row: 2; margin-left: 14px; width: max-content; }
:host([data-layout="board"]) .row.axis-2:not(.loose) { grid-row: 3; margin-left: 28px; width: max-content; }
:host([data-layout="board"]) .row.axis-3:not(.loose) { grid-row: 4; margin-left: 42px; width: max-content; }
:host([data-layout="board"]) .categories { grid-row: 4; grid-column: 1; flex-wrap: wrap; margin-left: calc(42px + 2 * (var(--u) + var(--gap))); width: calc(5 * (var(--u) + var(--gap))); }
:host([data-layout="board"]) .loose { flex-wrap: wrap; }
:host([data-layout="board"]) [data-kind="capture"] .note { grid-row: 3; margin-left: calc(28px + 5 * (var(--u) + var(--gap))); margin-right: calc(var(--u) + var(--gap)); display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 8px; padding-left: 8px; }
:host([data-layout="board"]) [data-kind="capture"] .note textarea { height: calc(var(--kh) + 3px); }
:host([data-layout="board"]) [data-kind="capture"] .foot { display: contents; }
:host([data-layout="board"]) [data-kind="capture"] .cancel { grid-row: 2; grid-column: 1; justify-self: end; width: var(--u); }
:host([data-layout="board"]) [data-kind="capture"] .primary { grid-row: 3 / 5; grid-column: 1; justify-self: end; width: var(--u); height: calc(2 * var(--kh) + 3px + var(--gap)); align-content: space-between; padding: 11px 12px; }
:host([data-layout="board"]) .tabs { display: none; }
.blank .key { cursor: default; opacity: .55; }
:host([data-layout="board"]) .blank .row:nth-child(1) { grid-row: 1; } :host([data-layout="board"]) .blank .row:nth-child(2) { margin-left: 14px; }
:host([data-layout="board"]) .blank .row:nth-child(3) { margin-left: 28px; } :host([data-layout="board"]) .blank .row:nth-child(4) { margin-left: 42px; }
@media (max-width: 1250px) {
  :host([data-layout="board"]) .panel { --kh: 50px; --u: calc((100cqw - 77px) / 8); --gap: 5px; }
  :host([data-layout="board"]) .key { grid-template-columns: 1fr; grid-template-rows: auto 1fr; gap: 1px; padding: 4px 7px 3px; }
  :host([data-layout="board"]) .aside { max-height: 64px; font-size: 12.5px; line-height: 16px; }
  :host([data-layout="board"]) .cap { display: flex; gap: 6px; align-items: baseline; }
  :host([data-layout="board"]) .key .name { font-size: 12px; line-height: 1.12; letter-spacing: -.01em; }
  :host([data-layout="board"]) .key .name { padding-right: 0; }
  :host([data-layout="board"]) .key .name::before { content: none; }
}
@media (max-height: 720px) {
  .panel { --kh: 36px; --gap: 5px; padding-bottom: 9px; --under: 9px; }
  .slot { height: 62px; } .strip { height: 36px; }
  .aside { max-height: 64px; margin-top: 5px; font-size: 12.5px; line-height: 16px; }
  .info { padding: 4px 6px 5px; gap: 3px; }
  .key .name { line-height: 1.1; }
  textarea { line-height: 1.2; }
  :host([data-layout="board"]) [data-kind="capture"] .primary { padding: 7px 12px; }
}

/* one axis at a time */
:host([data-layout="tabs"]) .keyboard { display: grid; gap: 8px; }
:host([data-layout="tabs"]) .tabs { display: grid; grid-auto-flow: column; grid-auto-columns: auto; gap: 4px; padding: 3px; border-radius: 10px; background: var(--well); overflow-x: auto; scrollbar-width: none; }
.tabs button { position: relative; min-height: 40px; padding: 0 8px; border: 0; border-radius: 7px; background: none; font-weight: 550; white-space: nowrap; display: flex; justify-content: center; align-items: center; gap: 5px; }
.tabs button[aria-pressed="true"] { background: var(--tape); color: var(--tape-ink); font-weight: 700; box-shadow: 0 1px 2px rgba(0, 0, 0, .25); }
.tab-count:empty { display: none; }
.tab-count { position: absolute; top: 1px; right: 0; min-width: 16px; padding: 0 3px; border-radius: 9px; font-size: 12px; line-height: 16px; font-weight: 700; text-align: center; background: var(--ink); color: var(--body); font-variant-numeric: tabular-nums; }
.tabs button[aria-pressed="true"] .tab-count { background: var(--tape-ink); color: var(--tape); }
:host([data-layout="tabs"]) .row { display: none; }
:host([data-layout="tabs"]) .row[data-shown] { display: grid; grid-template-columns: 1fr 1fr; align-content: start; }
:host([data-layout="tabs"]) .row h3 { position: static; clip-path: none; grid-column: 1 / -1; font-size: 13px; font-weight: 500; color: var(--soft); }
:host([data-layout="tabs"]) .key { width: auto; height: auto; min-height: var(--kh); padding-block: 2px; }
:host([data-layout="tabs"]) .panel { overflow-y: auto; }
:host([data-layout="tabs"]) .body { overflow: visible; }
:host([data-layout="tabs"]) .foot { position: sticky; bottom: calc(-1 * var(--under)); z-index: 2; margin: 0 -4px -4px; padding: 6px 4px 7px; background: var(--body-low); }
:host([data-layout="tabs"]) .foot .primary { flex: 1; text-align: center; margin: 0; } :host([data-layout="tabs"]) .foot .cancel { margin: 0; }
:host([data-layout="tabs"]) .note { display: grid; gap: 4px; }
@media (min-width: 700px) {
  :host([data-layout="tabs"]) [data-kind="capture"] .row[data-shown] { grid-template-columns: repeat(4, 1fr); }
  :host([data-layout="tabs"]) [data-kind="capture"] .row h3 { position: absolute; clip-path: inset(50%); }
  :host([data-layout="tabs"]) .note { grid-template-columns: auto 1fr; align-items: center; gap: 10px; }
}
@media (min-width: 700px) and (max-height: 600px) {
  :host([data-layout="tabs"]) .panel { --kh: 34px; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr) 36px; }
  :host([data-layout="tabs"]) .slot { height: 42px; } :host([data-layout="tabs"]) .strip { height: 31px; } .lead { line-height: 1.05; }
  :host([data-layout="tabs"]) .aside { max-height: 64px; margin-top: 4px; align-self: start; }
  :host([data-layout="tabs"]) [data-kind="capture"] .info { display: flex; flex-wrap: wrap; gap: 3px 16px; }
  :host([data-layout="tabs"]) [data-kind="capture"] .record { flex: 1 1 100%; } :host([data-layout="tabs"]) .record .mono { font-family: inherit; }
  :host([data-layout="tabs"]) [data-kind="capture"] .keyboard { gap: 6px; min-height: 114px; align-content: start; grid-template-columns: minmax(0, 1fr); }
  :host([data-layout="tabs"]) .tabs { padding: 2px; } :host([data-layout="tabs"]) .tabs button { min-height: 28px; }
  :host([data-layout="tabs"]) [data-kind="capture"] .row[data-shown]:is(.categories, .axis-2) { grid-template-columns: repeat(5, 1fr); }
  :host([data-layout="tabs"]) [data-kind="capture"] .form { grid-template-columns: minmax(0, 1fr) auto; }
  :host([data-layout="tabs"]) [data-kind="capture"] .keyboard { grid-column: 1 / -1; }
  :host([data-layout="tabs"]) [data-kind="capture"] .foot { position: static; margin: 0; padding: 0 0 3px; background: none; }
  :host([data-layout="tabs"]) [data-kind="capture"] .note textarea { height: 36px; }
  :host([data-layout="tabs"]) [data-kind="capture"] .foot .primary { min-width: 170px; }
  :host([data-layout="tabs"]) .foot button { grid-auto-flow: column; align-items: baseline; gap: 10px; }
}
@media (max-width: 699px) {
  .panel, .panel[data-kind="edge"] {
    --kh: 42px; left: 0; bottom: 0; width: 100%; margin: 0; border-radius: 18px 18px 0 0; max-height: min(72dvh, 620px);
    --under: max(6px, env(safe-area-inset-bottom)); padding: 0 12px var(--under); column-gap: 8px;
    grid-template: "slot close" auto "info info" auto "aside aside" auto "alerts alerts" auto "body body" minmax(0, 1fr) / minmax(0, 1fr) 40px;
  }
  .close { width: 40px; height: 40px; }
  .tabs button { align-items: flex-end; padding-bottom: 7px; }
  .tab-count { top: -1px; right: 1px; }
  .slot { height: 54px; } .strip { height: 40px; }
  /* grows upwards, so the keys under the finger stay where they are */
  .strip[data-fit="two"] .printed { gap: 0 8px; }
  .aside { align-self: start; min-height: 34px; max-height: 102px; line-height: 17px; margin: 0 2px 6px; }
  .panel[data-kind="edge"] .aside, .aside:empty { display: none; }
  .record { flex-wrap: wrap; gap: 1px 8px; }
  .record .text { flex: 1 1 100%; order: 2; } .record .mono { order: 3; letter-spacing: -.015em; }
  .record, .identity, .record .mono, .identity .mono { font-size: 12px; } .record .mono, .identity .mono { font-family: inherit; }
  .record .text { font-size: 13px; } .identity:not(.missing) .icon { display: none; } .identity { gap: 0 5px; }
  :host([data-layout="tabs"]) [data-kind="capture"] .note { grid-template-columns: auto 1fr; align-items: center; gap: 8px; }
  .id input { width: 100%; }
  input:not([type="radio"], [type="checkbox"]), textarea { font-size: 16px; }
  .notice.danger { flex-wrap: wrap; } .notice.danger > div { flex-basis: 80%; }
  .cancel kbd, .primary kbd { display: none; }
  .key .name { font-size: 13px; }
}
@media (max-width: 360px) { .key { gap: 3px; padding-left: 6px; } :host([data-layout="tabs"]) .key { padding-right: 4px; } .key .name { font-size: 12px; letter-spacing: -.01em; padding-right: 2px; } .aside { max-height: 120px; } .record .mono { white-space: normal; } }

/* --- edge form --- */
[data-kind="edge"] .form { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px 20px; }
[data-kind="edge"] .aside { display: none; }
[data-kind="edge"] .slot { grid-column: slot / aside; }
[data-kind="edge"] .choices { display: grid; gap: 6px; align-content: start; }
[data-kind="edge"] .choices legend { margin-bottom: 6px; font-weight: 600; }
[data-kind="edge"] .choice { min-height: 36px; flex-wrap: wrap; overflow-wrap: anywhere; }
[data-kind="edge"] .choice > span { flex: 1; min-width: 0; }
[data-kind="edge"] .choice .mono { font-size: 12.5px; }
[data-kind="edge"] .choice input:not([type="radio"]) { flex: 1 1 130px; width: 130px; min-width: 0; }
.ids { display: grid; gap: 10px; align-content: start; }
[data-kind="edge"] .id input { width: 100%; }
[data-kind="edge"] .note { display: grid; gap: 4px; grid-template-columns: none; }
.end { display: grid; gap: 8px; align-self: end; }
:host([data-layout="tabs"]) .end { display: contents; }
[data-kind="edge"] .foot .primary { flex: 1; }
@media (max-width: 699px) {
  [data-kind="edge"] .form { grid-template-columns: minmax(0, 1fr); }
  [data-kind="edge"] .slot { grid-column: slot; }
}

/* --- the printed label --- */
.panel[data-kind="label"] {
  display: block; width: max-content; max-width: min(860px, calc(100vw - 24px)); padding: 0; margin: 0; left: 50%; translate: -50% 0;
  background: none; box-shadow: none; border-radius: 0; filter: drop-shadow(0 12px 22px var(--shade));
  --ink: var(--tape-ink); --soft: var(--tape-soft); --focus: #16232E; --note-ink: #5C2E00;
}
[data-kind="label"] > :not(.body, h2) { display: none; }
[data-kind="label"] .body {
  margin: 0; padding: 18px 30px 20px; max-height: calc(100dvh - 12px); background: var(--tape); color: var(--tape-ink); color-scheme: light;
  -webkit-mask: conic-gradient(from 45deg at left, #000 90deg, #0000 0) 0 0 / 7px 12px repeat-y, conic-gradient(from 225deg at right, #000 90deg, #0000 0) 100% 0 / 7px 12px repeat-y, linear-gradient(#000 0 0) 50% / calc(100% - 13px) 100% no-repeat;
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 30px; align-items: end;
}
.stamp { display: grid; gap: 4px; min-width: 0; }
.stamp-title { font-size: 14px; font-weight: 700; }
.canonical { font-size: 24px; line-height: 1.2; font-weight: 700; letter-spacing: -.03em; overflow-wrap: anywhere; }
.hash { font-size: 12px; color: var(--tape-soft); overflow-wrap: anywhere; }
.stamp .record { flex-wrap: wrap; gap: 2px 14px; margin-top: 8px; padding-top: 9px; border-top: 1px dashed var(--tape-line); }
.stamp .record .text { flex: 1 1 100%; order: 5; white-space: normal; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.recorded { margin-top: 8px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; }
.recorded .printed { flex-wrap: wrap; gap: 4px 16px; }
.recorded .printed li { padding: 0; border: 0; white-space: normal; }
.remarks { margin-top: 8px; display: grid; gap: 3px; color: var(--tape-soft); max-width: 70ch; }
.remarks .caution { color: var(--note-ink); font-weight: 600; }
[data-kind="label"] .primary { --enter: #1D3244; --enter-low: #14242F; --enter-edge: #071019; --enter-ink: #FFFFFF; margin: 0 0 3px; height: 44px; padding: 0 26px; text-align: center; }
@media (max-width: 699px) {
  .panel[data-kind="label"] { left: 0; translate: none; width: 100%; max-width: none; max-height: none; }
  [data-kind="label"] .body { grid-template-columns: minmax(0, 1fr); gap: 14px; padding: 18px 20px max(14px, env(safe-area-inset-bottom)); -webkit-mask: none; }
  .canonical { font-size: 20px; }
  :host([data-layout="tabs"]) [data-kind="label"] .foot { background: none; position: static; margin: 0; padding: 0; }
}
:host([data-layout="tabs"]) [data-kind="label"] .foot { background: none; }

/* --- crop marks on the post --- */
.marks { position: fixed; z-index: 2147483645; top: 0; left: 0; pointer-events: none; color: var(--mark); }
.mark { position: absolute; width: 18px; height: 18px; stroke-width: 2.5; filter: drop-shadow(0 0 1px var(--mark-halo)) drop-shadow(0 0 1px var(--mark-halo)); }
.tl { top: -3px; left: -3px; } .tr { top: -3px; right: -3px; rotate: 90deg; } .br { bottom: -3px; right: -3px; rotate: 180deg; } .bl { bottom: -3px; left: -3px; rotate: 270deg; }
.mark-name { position: absolute; top: calc(100% + 5px); right: 22px; padding: 2px 8px; border-radius: 5px; background: var(--mark); color: var(--mark-halo); font: 550 12px/1.4 "NIT Sans", "Segoe UI", system-ui, sans-serif; white-space: nowrap; }

@media (forced-colors: active) {
  .panel, .key, .cancel, .primary, .strip, .choice, .step, .stamp { border: 1px solid CanvasText; }
  .key:has(input:checked), .tabs button[aria-pressed="true"] { border: 3px solid Highlight; }
  .mark-name { border: 1px solid CanvasText; }
}
@media (prefers-reduced-motion: reduce) { *, *::before { transition: none !important; } .panel { transition: none; } }
`;
