// The code of a panel bound to a Google sheet, made from its binding (not written by the model): a short summary (rows,
// counts by the status column), the latest rows with their key columns and links, a form of the input columns that
// appends a row, and 「Google 시트에서 열기」. It runs in the panel's sandboxed frame on the runtime of
// src/components/panelRuntime.js (panel.sheet.*). Sheet values are put in with textContent only.
import { L } from '../lang.js'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

const CSS = `<style>
#sp .sp-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
#sp .sp-chip{background:var(--cell);border-radius:99px;padding:3px 10px;font-size:13px}
#sp .sp-chip b{font-weight:600;margin-left:4px}
#sp .sp-item{align-items:flex-start}
#sp .sp-main{min-width:0;flex:1}
#sp .sp-title{font-size:15px;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-break:keep-all;overflow-wrap:anywhere}
#sp .sp-sub{font-size:13px;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#sp .sp-badge{flex:none;font-size:12px;background:var(--btn);border-radius:99px;padding:2px 8px;max-width:96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#sp .sp-links{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
#sp .sp-link{min-height:24px;font-size:12px;padding:0 8px;border-radius:8px}
#sp .sp-note{margin-top:8px;font-size:13px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
#sp .sp-note:empty{display:none}
#sp .sp-err{color:#d70015}
#sp .sp-mini{min-height:28px;font-size:13px}
#sp form{display:flex;flex-direction:column;gap:8px;margin-top:10px}
#sp [hidden]{display:none!important}
#sp form label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--ts)}
#sp form label.sp-check{flex-direction:row;align-items:center;gap:8px;color:var(--tp)}
#sp form textarea{min-height:64px;padding:10px 12px;resize:vertical}
#sp .sp-open{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;margin-top:10px;font-size:13px;background:transparent;color:var(--ts)}
#sp .sp-open svg{flex:none}
</style>`
// Google Sheets' own mark (a green sheet), so the panel says where its data lives
const MARK = '<svg width="14" height="18" viewBox="0 0 14 18" aria-hidden="true"><path d="M9 0H2a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V5z" fill="#0f9d58"/><path d="M9 0v5h5z" fill="#87ceac"/><path d="M3 8h8v6H3zm1 1v1.5h2.5V9zm3.5 0v1.5H10V9zM4 11.5V13h2.5v-1.5zm3.5 0V13H10v-1.5z" fill="#fff"/></svg>'

const BODY = `const S = panel.sheet && panel.sheet.info;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e };
const colOf = (c) => S.columns.find((x) => x.col === c) || { label: c };
const inputs = S.columns.filter((c) => c.role === 'input');
const sum = $('#sp-sum'), list = $('#sp-list'), note = $('#sp-note'), form = $('#sp-form'), add = $('#sp-add');
function say(text, err, action) {
  note.textContent = '';
  if (!text) return;
  note.appendChild(el('span', err ? 'sp-err' : 'p-muted', text));
  if (action) { const b = el('button', 'sp-mini', action.label); b.type = 'button'; b.dataset.test = action.test || 'sheet-allow-write'; b.onclick = action.run; note.appendChild(b) }
}
// (connecting Google is the fix: one tap with the signed-in account — panel.sheet.connect, src/googleConnect.js connectAsLogin)
const CONNECT = { google_not_connected: 1, google_expired: 1, sheet_read_scope: 1, sheet_other_account: 1 };
function fail(e) {
  if (e && e.code === 'sheet_write_scope') return say(e.message, true, { label: T.allow, run: () => panel.sheet.allowWrite() });
  if (e && CONNECT[e.code] && panel.sheet.connect) return say(e.message, true, { label: e.code === 'sheet_other_account' ? T.reconnect : T.connect, run: () => panel.sheet.connect(), test: 'sheet-connect' });
  say((e && e.message) || T.failed, true);
}
function render(d) {
  sum.textContent = ''; list.textContent = '';
  const row = el('div', 'p-row'), tot = el('div', 'p-cell');
  tot.appendChild(el('div', 'p-k', T.total)); tot.appendChild(el('div', 'p-v', d.total));
  row.appendChild(tot);
  sum.appendChild(row);
  if (S.status && (d.counts || []).length) {
    const chips = el('div', 'sp-chips');
    chips.dataset.test = 'sheet-counts';
    for (const c of d.counts.slice(0, 8)) { const ch = el('span', 'sp-chip', c.value || T.blank); ch.appendChild(el('b', '', c.n)); chips.appendChild(ch) }
    sum.appendChild(chips);
  }
  const rows = (d.rows || []).slice(0, S.recent);
  if (!rows.length) list.appendChild(el('div', 'p-muted', T.empty));
  for (const r of rows) {
    const it = el('div', 'p-item sp-item'), main = el('div', 'sp-main');
    it.dataset.test = 'sheet-row'; it.dataset.row = r.row;
    main.appendChild(el('div', 'sp-title', r.cells[S.titleCol] || T.untitled));
    const sub = S.show.filter((c) => c !== S.status).map((c) => r.cells[c]).filter(Boolean).join(' · ');
    if (sub) main.appendChild(el('div', 'p-sub sp-sub', sub));
    const ls = S.links.filter((c) => r.links && r.links[c]);
    if (ls.length) {
      const lw = el('div', 'sp-links');
      for (const c of ls) { const b = el('button', 'sp-link', colOf(c).label); b.type = 'button'; b.onclick = () => panel.open(r.links[c]); lw.appendChild(b) }
      main.appendChild(lw);
    }
    it.appendChild(main);
    if (S.status && r.cells[S.status]) it.appendChild(el('span', 'sp-badge', r.cells[S.status]));
    list.appendChild(it);
  }
  if (d.changed) say(T.changed, true); else if (d.truncated) say(T.truncated); else say('');
}
async function load() {
  try { render(await panel.sheet.rows()) } catch (e) { fail(e) }
}
if (inputs.length) {
  for (const c of inputs) {
    const lab = el('label', c.type === 'checkbox' ? 'sp-check' : '');
    let f;
    if (c.type === 'checkbox') { f = el('input'); f.type = 'checkbox'; lab.appendChild(f); lab.appendChild(el('span', '', c.label)) }
    else {
      lab.appendChild(el('span', '', c.label + (c.required ? ' *' : '')));
      if (c.type === 'longtext') f = el('textarea');
      else if (c.type === 'choice') { f = el('select'); f.appendChild(el('option', '', '')); for (const v of c.choices || []) { const o = el('option', '', v); o.value = v; f.appendChild(o) } }
      else { f = el('input'); f.type = c.type === 'number' ? 'number' : c.type === 'date' ? 'date' : c.type === 'url' ? 'url' : 'text' }
      if (c.required) f.required = true;
      lab.appendChild(f);
    }
    f.dataset.col = c.col;
    form.appendChild(lab);
  }
  // (a button, not a form submission: the panel's frame is sandboxed without allow-forms, so a submit never fires)
  const send = el('button', 'p-btn', T.submit); send.type = 'button'; send.dataset.test = 'sheet-submit';
  form.appendChild(send);
  // (the form takes the list's place while it is open: the panel stays short enough for Home)
  const showForm = (on) => { form.hidden = !on; list.hidden = on; add.textContent = on ? T.back : T.add };
  add.onclick = () => showForm(form.hidden);
  form.onkeydown = (ev) => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') { ev.preventDefault(); send.click() } };
  send.onclick = async () => {
    const missing = inputs.filter((c) => c.required && !String((form.querySelector('[data-col="' + c.col + '"]') || {}).value || '').trim());
    if (missing.length) return say(T.required.replace('{f}', missing.map((c) => c.label).join(', ')), true);
    const values = {};
    for (const c of inputs) {
      const f = form.querySelector('[data-col="' + c.col + '"]');
      if (!f) continue;
      // (an unticked box is left as the sheet has it: only what the person did is written)
      if (c.type === 'checkbox') { if (f.checked) values[c.col] = true }
      else if (String(f.value).trim()) values[c.col] = String(f.value).trim();
    }
    send.disabled = true;
    try {
      const r = await panel.sheet.append(values);
      form.reset(); showForm(false);
      await load();
      say(T.added.replace('{n}', r && r.row ? r.row : ''));
    } catch (e) { fail(e) } finally { send.disabled = false }
  };
} else add.hidden = true;
// (the sheet's own title and tab are put in here, from panel.sheet.info: the panel's code itself holds no text of the sheet)
$('#sp-open-label').textContent = T.open + ' · ' + (S.title || '') + ' › ' + (S.tab || '');
$('#sp-open').onclick = () => panel.sheet.open();
load();`

// { html, script } of a sheet panel — the same for every sheet: what it shows comes from panel.sheet at run time
export function sheetPanelCode() {
  const T = {
    total: L('전체', 'Total'), blank: L('(비어 있음)', '(blank)'), empty: L('아직 행이 없어요.', 'No rows yet.'), untitled: L('(제목 없음)', '(untitled)'),
    submit: L('시트에 추가', 'Add to the sheet'), added: L('시트에 추가했어요 ({n}행).', 'Added to the sheet (row {n}).'),
    allow: L('시트 쓰기 허용', 'Allow sheet writing'), failed: L('시트를 읽지 못했어요.', "Couldn't read the sheet."),
    connect: L('Google 연결(로그인한 계정으로)', 'Connect Google (signed-in account)'), reconnect: L('로그인 계정으로 다시 연결', 'Connect again with the signed-in account'),
    required: L('{f}을(를) 적어 주세요.', 'Please fill in {f}.'),
    add: L('＋ 새 행 적기', '+ New row'), back: L('목록 보기', 'Back to the list'), open: L('Google 시트에서 열기', 'Open in Google Sheets'),
    changed: L('시트의 머리글이 바뀌었어요. 패널을 다시 만들어 주세요.', 'The sheet\'s headers changed. Make the panel again.'),
    truncated: L('행이 많아 앞부분만 셌어요.', 'There are many rows: only the first part was counted.'),
  }
  const html = `${CSS}<div id="sp" data-test="sheet-panel"><div id="sp-sum"></div><div class="p-list" id="sp-list" style="margin-top:10px"></div><div class="sp-note" id="sp-note"></div>`
    + `<button type="button" class="p-btn" id="sp-add" data-test="sheet-add">${esc(T.add)}</button><form id="sp-form" hidden></form>`
    + `<button type="button" class="sp-open" id="sp-open" data-test="sheet-open">${MARK}<span id="sp-open-label">${esc(T.open)}</span></button></div>`
  return { html, script: `const T = ${JSON.stringify(T)};\n${BODY}` }
}
