// Evidence for an answer a browser task researched (2026-12-09, change web-answer-evidence — the person, over a recording of a lunch
// recommendation read off a map site: 「이 결과를 낼 때 … 여기에서 스크랩한 이런 정보들, 메뉴들의 일부를 여기 좀 보여준다든지, 전체적으로
// 뭔가 요약을 하고 레퍼런스도 좀 있고 … 지금은 너무 평면적인 결과만 나왔거든」, and 「일반화하여 작업해야함」).
//
// While a browser task reads pages, its agent keeps what the answer will rest on with the keep_evidence tool (lib/browser.js): for each
// item, what it is, the values the answer uses — copied as the page shows them —, one line of why, and the part of the screen that shows
// it. What to keep is the model's choice, for any goal (a place, a product, an option, a fact): nothing here reads what the person or the
// page means. The server only
//   · crops that part of the screen into a small picture, never larger than PIC (ServerDriver.clipShot · clipOf below),
//   · sets each item's source itself — the page on screen when it was kept (the model never gives an address),
//   · checks that each value's words are on that page's text (seenOn: the same characters, spacing aside — not a reading of meaning);
//     a value it does not find stays, marked as not seen there,
//   · lists the pages the task actually opened as the answer's references (sourcesOf).
// The answer under which they show (lib/agent.js — a browser task's own result, or the agent's answer of the turn that got the result)
// carries them as content.evidence = { items, sources }; the screen draws them as cards (src/components/EvidenceCards.vue). Pictures stay
// in that message only — never a file of the conversation.
// Pure helpers (server/test/webEvidence.test.js), no browser, no database.

export const EVIDENCE = {
  items: 6, // kept by one task: the most cards one answer shows from it
  callsPerPage: 3, // keep_evidence calls on one page: a model that keeps the same items again and again (a picture it hoped for) is stopped
  values: 6, // per item
  title: 80, label: 24, text: 140, note: 160,
  sources: 8, // references under the answer
  pages: 20, // pages a task remembers having opened
  answerItems: 8, // cards under one answer, from all the tasks it read
  answerBytes: 480_000, // the pictures of one answer, in all (base64 characters)
}
// A picture: a part of the screen, padded a little, at most maxW × maxH CSS pixels and maxShare of the screen (a part, never the
// whole page — 「서버도 근거 그림 크기를 제한」), at least minSide on each side; JPEG at quality, again at lowQuality when it is bigger
// than maxBytes, dropped when it still is. (maxW is wide enough for a table's row — a menu's name on the left, its price on the right;
// the card shows it scaled down, the viewer at its size). A part smaller than minW × minH grows around its middle to that size (a heading or
// a link alone is a sliver — 44×28 in the first real run, 12-09 — with what is around it, it says something)
export const PIC = { pad: 6, minSide: 8, minW: 320, minH: 160, maxW: 960, maxH: 420, maxShare: 0.4, quality: 62, lowQuality: 42, maxBytes: 90_000 }

// PRO_BROWSER_EVIDENCE=0 turns the tool off (the agent is not offered it; answers are text, as before)
export const evidenceOn = (env = process.env) => env.PRO_BROWSER_EVIDENCE !== '0'

const clip = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }
const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN)

// One item as the model gave it → {title, values: [{label, text}], note, i, box} — or {error} saying what is missing. i: a numbered element;
// box: [left, top, width, height], fractions 0–1 of the screenshot (an array, or an object with those names)
export function cleanItem(x) {
  if (!x || typeof x !== 'object') return { error: 'an item must be an object with a title' }
  const title = clip(x.title, EVIDENCE.title)
  if (!title) return { error: 'an item needs a title (the thing it is about, as the page names it)' }
  const values = (Array.isArray(x.values) ? x.values : []).map((v) => (typeof v === 'string' ? { label: '', text: v } : v || {}))
    .map((v) => ({ label: clip(v.label, EVIDENCE.label), text: clip(v.text ?? v.value, EVIDENCE.text) }))
    .filter((v) => v.text).slice(0, EVIDENCE.values)
  const i = Number.isInteger(num(x.i)) && num(x.i) >= 0 ? num(x.i) : null
  const b = Array.isArray(x.box) ? x.box : x.box && typeof x.box === 'object' ? [x.box.left, x.box.top, x.box.width, x.box.height] : null
  const box = b && b.length === 4 && b.every((n) => Number.isFinite(num(n))) ? b.map(num) : null
  return { title, values, note: clip(x.note, EVIDENCE.note), i, box }
}

// The part of the screen to crop, in CSS pixels of the viewport → {x, y, width, height}, or null when there is none worth a picture.
// rect: an element's box ({x, y, width, height} — it may reach past the screen); else box: fractions of the screenshot (the viewport).
// What of it is on the screen must be minSide or more each way (else null); then padded, grown to minW × minH around its middle, cut to the
// screen, at most maxW × maxH and maxShare of the screen: a part taller than that keeps its top (where a card has its picture and its
// name), a wider one its middle.
export function clipOf({ rect = null, box = null, view, limits = PIC } = {}) {
  const W = Math.round(num(view?.width)), H = Math.round(num(view?.height))
  if (!(W > 0 && H > 0)) return null
  let r = null
  if (rect && [rect.x, rect.y, rect.width, rect.height].every((n) => Number.isFinite(num(n)))) r = { x: num(rect.x), y: num(rect.y), w: num(rect.width), h: num(rect.height) }
  else if (Array.isArray(box) && box.length === 4 && box.every((n) => Number.isFinite(num(n)))) {
    // (fractions; a model that answers in pixels of the screenshot is read as pixels)
    const [l, t, w, h] = box.map(num)
    const px = box.some((n) => num(n) > 1.5)
    r = px ? { x: l, y: t, w, h } : { x: l * W, y: t * H, w: w * W, h: h * H }
  }
  if (!r || !(r.w > 0 && r.h > 0)) return null
  if (Math.min(W, r.x + r.w) - Math.max(0, r.x) < limits.minSide || Math.min(H, r.y + r.h) - Math.max(0, r.y) < limits.minSide) return null
  const pad = limits.pad || 0
  let x0 = Math.max(0, r.x - pad), y0 = Math.max(0, r.y - pad)
  let x1 = Math.min(W, r.x + r.w + pad), y1 = Math.min(H, r.y + r.h + pad)
  // (too small to say anything: what is around it too, around its middle, within the screen)
  const grow = (a, b, min, max) => { if (b - a >= min) return [a, b]; const m = Math.min(min, max), c = (a + b) / 2, lo = Math.min(Math.max(0, c - m / 2), max - m); return [lo, lo + m] }
  ;[x0, x1] = grow(x0, x1, limits.minW || 0, W)
  ;[y0, y1] = grow(y0, y1, limits.minH || 0, H)
  let w = x1 - x0, h = y1 - y0
  const maxW = Math.min(limits.maxW, W), maxH = Math.min(limits.maxH, H)
  if (w > maxW) { x0 += (w - maxW) / 2; w = maxW }
  if (h > maxH) h = maxH
  const most = limits.maxShare * W * H
  if (w * h > most) h = Math.max(limits.minSide, Math.floor(most / w))
  return { x: Math.round(x0), y: Math.round(y0), width: Math.round(w), height: Math.round(h) }
}

// Is this value on the page? The same characters in the page's text — letters' case, spacing and the width of forms aside (「11,000 원」 is
// 「11,000원」). Not a reading of what either means: a value the model worked out (a walk 「about 5 minutes」 from a distance) is not there
const plain = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, '')
export function seenOn(value, pageText) {
  const v = plain(value)
  return !!v && plain(pageText).includes(v)
}

// a page the task has on screen: remembered once, in the order they were opened (only web pages)
export function visit(pages, { url, title }) {
  if (!/^https?:\/\//i.test(String(url || ''))) return pages
  const t = clip(title, 120)
  const at = pages.findIndex((p) => p.url === url)
  if (at >= 0) { if (t && !pages[at].title) pages[at].title = t; return pages }
  pages.push({ url, title: t })
  if (pages.length > EVIDENCE.pages) pages.shift()
  return pages
}

const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }
// The references under the answer: the pages the task opened — the ones an item came from first, in the items' order, then the rest in the
// order they were opened — at most EVIDENCE.sources
export function sourcesOf(pages = [], items = []) {
  const out = []
  const add = (url, title) => {
    if (!/^https?:\/\//i.test(String(url || '')) || out.some((p) => p.url === url)) return
    out.push({ url, title: clip(title, 120) || hostOf(url), host: hostOf(url) })
  }
  for (const it of items) add(it.url, it.page || pages.find((p) => p.url === it.url)?.title)
  for (const p of pages) add(p.url, p.title)
  return out.slice(0, EVIDENCE.sources)
}

// one item as a note of the task (so it survives leaving the page, and the summary has it)
export const noteLine = (it) => `${it.id} ${it.title}${it.values.length ? ` — ${it.values.map((v) => (v.label ? `${v.label} ${v.text}` : v.text)).join(' · ')}` : ''} (${it.url})`

// What the agent that asked for the task reads of them (no pictures): its answer is written above these cards
export const toAgent = (items = []) => items.map((it) => ({ id: it.id, title: it.title, values: it.values.map((v) => `${v.label ? `${v.label}: ` : ''}${v.text}${v.seen ? '' : ' (not found on the page)'}`),
  ...(it.note ? { note: it.note } : {}), source: it.url, picture: !!it.pic }))
export const AGENT_NOTE = () => 'evidence: what the browser kept for your answer. Under your answer the person sees each item as a card — its name, its values, a small picture of the page, a link to the page it came from — and sources as the list of references. So write the answer as a short summary first (the result and why, a few lines), naming the items as the cards do; do not repeat every value, paste the pictures or list the addresses again. A value marked (not found on the page) is not on the page it came from: do not state it as a fact.'

// The evidence of the tasks one answer read → {items, sources}, or null when there is none. Items in the order kept, ids made unique
// across tasks (e1 … by answer), pictures kept while their total stays under EVIDENCE.answerBytes (a later one goes without its picture)
export function forAnswer(results = []) {
  const items = [], sources = []
  let bytes = 0
  for (const r of results) {
    for (const it of r?.evidence || []) {
      if (items.length >= EVIDENCE.answerItems) break
      const pic = it.pic && bytes + it.pic.length <= EVIDENCE.answerBytes ? it.pic : null
      if (pic) bytes += pic.length
      items.push({ id: `e${items.length + 1}`, title: it.title, values: (it.values || []).map((v) => ({ label: v.label || '', text: v.text, seen: !!v.seen })), ...(it.note ? { note: it.note } : {}),
        url: it.url, host: it.host || hostOf(it.url), ...(it.page ? { page: it.page } : {}), ...(pic ? { pic, w: it.w, h: it.h } : {}) })
    }
    for (const s of r?.sources || []) if (!sources.some((x) => x.url === s.url) && sources.length < EVIDENCE.sources) sources.push(s)
  }
  // (nothing kept: the answer stays words, as before — no list of pages under a task that only uploaded a file)
  return items.length ? { items, sources } : null
}
