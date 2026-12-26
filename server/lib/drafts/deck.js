// PowerPoint 초안 — 실린 바탕(server/assets/deck-template.pptx)의 표지 · 글 장 · 표 장에 이 건의 값을 넣어 진짜 .pptx 를 만든다 (change company-process-examples D5).
// jszip 으로 글자만 바꾸고 줄 · 행 · 장을 되풀이한다(새 의존 없음). 표 장의 항목과 값은 앞 단계의 기록 그대로이고, 비어 있는 항목은 「[확인 필요]」다.
import fs from 'node:fs/promises'
import JSZip from 'jszip'
import { L, locale } from '../lang.js'
import { factsOf, unknown } from './facts.js'
import { outlineOf } from './outline.js'

const TEMPLATE = new URL('../../assets/deck-template.pptx', import.meta.url)
export const ROWS = 9
// (characters XML 1.0 does not take are dropped)
// eslint-disable-next-line no-control-regex
const esc = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const put = (xml, values) => xml.replace(/\{\{(\w+)\}\}/g, (all, k) => (k in values ? esc(values[k]) : all))
// the smallest <tag>…{{word}}…</tag> repeated once per row of values
function repeat(xml, tag, word, rows) {
  const at = xml.indexOf(`{{${word}}}`)
  const open = Math.max(xml.lastIndexOf(`<${tag}>`, at), xml.lastIndexOf(`<${tag} `, at)), close = xml.indexOf(`</${tag}>`, at) + tag.length + 3
  if (at < 0 || open < 0) throw new Error(`template: no ${word}`)
  const one = xml.slice(open, close)
  return xml.slice(0, open) + rows.map((r) => put(one, r)).join('') + xml.slice(close)
}
// slides: [{kind: 'cover', title, subtitle, meta} | {kind: 'lines', h, lines} | {kind: 'table', h, rows: [{label, value}]}] → Buffer
export async function deckOf(slides, { foot = '' } = {}) {
  const zip = await JSZip.loadAsync(await fs.readFile(TEMPLATE))
  const part = (n) => `ppt/slides/slide${n}.xml`, relsOf = (n) => `ppt/slides/_rels/slide${n}.xml.rels`
  const src = { cover: await zip.file(part(1)).async('string'), lines: await zip.file(part(2)).async('string'), table: await zip.file(part(3)).async('string') }
  const rels = await zip.file(relsOf(1)).async('string')
  slides.forEach((s, i) => {
    const page = { h: s.h, foot, page: `${i + 1}` }
    let x = src[s.kind]
    if (s.kind === 'cover') x = put(x, { title: s.title, subtitle: s.subtitle || '', meta: s.meta || '' })
    if (s.kind === 'lines') x = put(repeat(x, 'a:p', 'line', s.lines.map((line) => ({ line }))), page)
    if (s.kind === 'table') x = put(repeat(x, 'a:tr', 'label', s.rows), page)
    zip.file(part(i + 1), x); zip.file(relsOf(i + 1), rels)
  })
  for (let n = slides.length + 1; n <= 3; n++) { zip.remove(part(n)); zip.remove(relsOf(n)) }
  const each = (f) => slides.map((_, i) => f(i + 1)).join('')
  const change = async (p, f) => zip.file(p, f(await zip.file(p).async('string')))
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide'
  await change('[Content_Types].xml', (x) => x.replace(/<Override [^>]*\/ppt\/slides\/slide\d+\.xml"[^>]*\/>/g, '').replace('</Types>', `${each((n) => `<Override PartName="/${part(n)}" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`)}</Types>`))
  await change('ppt/_rels/presentation.xml.rels', (x) => x.replace(/<Relationship [^>]*relationships\/slide"[^>]*\/>/g, '').replace('</Relationships>', `${each((n) => `<Relationship Id="rIdS${n}" Type="${REL}" Target="slides/slide${n}.xml"/>`)}</Relationships>`))
  await change('ppt/presentation.xml', (x) => x.replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/, `<p:sldIdLst>${each((n) => `<p:sldId id="${255 + n}" r:id="rIdS${n}"/>`)}</p:sldIdLst>`))
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}
// the case's items as table rows: each key once (the latest step's), the empty ones too
const CELL = 160 // (two lines of a cell; a longer one ends in …, the whole of it is in the step's tab)
export function factRows(facts) {
  const rows = new Map()
  for (const s of facts.steps) for (const i of s.items) { const was = rows.get(i.key); if (i.value || !was) rows.set(i.key, { label: i.label, value: i.value ? (i.value.length > CELL ? `${i.value.slice(0, CELL - 1)}…` : i.value) : unknown() }) }
  return [...rows.values()]
}
export function slidesOf(o, facts, { meta = '' } = {}) {
  const rows = factRows(facts), tables = []
  for (let i = 0; i < rows.length; i += ROWS) tables.push(rows.slice(i, i + ROWS))
  const h = L('지금까지 확인한 내용', 'What is confirmed so far')
  return [{ kind: 'cover', title: o.title, subtitle: o.subtitle, meta }, ...o.scenes.map((s) => ({ kind: 'lines', h: s.title, lines: s.lines })),
    ...tables.map((r, i) => ({ kind: 'table', h: tables.length > 1 ? `${h} (${i + 1}/${tables.length})` : h, rows: r }))]
}
const safe = (s) => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
// 계약 I4 — boards/deliverable.js registerWriter('pptx', writeDeck)
export async function writeDeck({ todo, step, ask = '' }) {
  const facts = await factsOf(todo)
  const o = await outlineOf({ step, facts, kind: 'deck', ask, chatJson: step.chatJson })
  const day = new Date().toLocaleDateString(locale(), { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' })
  const buf = await deckOf(slidesOf(o, facts, { meta: L(`${day} · 초안`, `${day} · Draft`) }), { foot: o.title })
  const name = step.file?.name || `${safe(`${step.label || step.name} - ${facts.name || o.title}`)}.pptx`
  const made = await step.publish(step.owner, name, buf)
  return { url: made.url, name, summary: o.summary }
}
