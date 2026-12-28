// 문서 하나를 자리와 함께 읽는다 — 본문 · 표 · 그림 (change goals-board, design.md 결정 12). 「목표 정하기」가 산출물을 끝까지 읽을 때 쓴다(lib/projectRead.js).
// 왜 따로 있나: folders/indexer.js 의 extract 는 찾기에 쓸 글만 꺼낸다. 표의 행과 열이 풀리고, 엑셀의 날짜와 칠한 셀(간트 차트의 막대)은 빠진다.
//   → { units: [{ text, place, head? }], pictures: [{ place, buf, type } | { place, page }], unread: [{ why, place }], pages? }
//   units     문단이나 표의 한 행. 표의 행은 「가 | 나 | 다」이고, 글이 없이 색만 칠한 셀은 ■ 다. head: 표의 첫 두 행 — 표가 조각으로 갈리면 다시 붙인다
//   pictures  글로 옮겨야 할 그림. 고르는 기준은 그림이 있는지와 크기뿐이다(여러 쪽에 되풀이되는 것은 장식으로 본다). PDF 는 쪽 번호만 준다
// 모델은 부르지 않는다. 뜻도 보지 않는다. 믿을 수 없는 파일이므로 푸는 크기에 한도가 있고, 외부 프로그램에는 시간 한도가 있다.
import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import JSZip from 'jszip'
import { L } from './lang.js'
import { imageType } from './chatFileRead.js'
import { readAs } from './legacyOffice.js'

export const PICTURES = ['png', 'jpg', 'jpeg', 'gif', 'webp']
const PART_MAX = 32 * 1024 * 1024, TOTAL_MAX = 64 * 1024 * 1024, REPEATED = 3
const failed = (why) => Object.assign(new Error(`cannot read this file: ${why}`), { unread: why })
const tidy = (s) => s.replace(/[^\S\n]+/g, ' ').trim()
const nth = { table: (n) => L(`표 ${n}`, `table ${n}`), picture: (n) => L(`그림 ${n}`, `picture ${n}`), page: (n) => L(`${n}쪽`, `page ${n}`), slide: (n) => L(`${n}쪽`, `slide ${n}`), sheet: (s) => L(`시트 「${s}」`, `sheet “${s}”`) }

// ---------- zip ----------
async function unzip(buf) {
  const zip = await JSZip.loadAsync(buf).catch(() => { throw failed('open') })
  let left = TOTAL_MAX
  // one part, inflated only up to the limits (a small file can unpack to gigabytes)
  const part = (name) => new Promise((ok) => {
    const f = zip.files[name], cap = Math.min(PART_MAX, left)
    if (!f || f.dir || f._data?.uncompressedSize > cap) return ok(null)
    const got = [], st = f.nodeStream('nodebuffer')
    let n = 0
    st.on('data', (c) => { n += c.length; if (n > cap) { st.pause(); st.removeAllListeners('data'); ok(null) } else got.push(c) })
    st.on('end', () => { left -= n; ok(Buffer.concat(got)) })
    st.on('error', () => ok(null))
  })
  return { names: Object.keys(zip.files), part, xml: async (name) => (await part(name))?.toString('utf8') ?? null, size: Object.values(zip.files).reduce((n, f) => n + (f._data?.uncompressedSize || 0), 0) }
}
const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }
const plain = (s) => s.replace(/&(#x?[0-9a-fA-F]{1,6}|\w{2,4});/g, (all, k) => { if (k[0] !== '#') return ENT[k] ?? all; const n = k[1] === 'x' ? parseInt(k.slice(2), 16) : Number(k.slice(1)); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '' })
const attr = (raw, name) => { const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*("([^"]*)"|'([^']*)')`).exec(raw); return m ? plain(m[2] ?? m[3]) : null }
// tags and the words between them, once through (never back: a broken file costs no more than its length)
function* tokens(s) {
  for (let i = 0; i < s.length;) {
    const a = s.indexOf('<', i)
    if (a < 0) { yield { text: s.slice(i) }; return }
    if (a > i) yield { text: s.slice(i, a) }
    const z = s.startsWith('<!--', a) ? s.indexOf('-->', a) + 2 : s.indexOf('>', a)
    if (z < a) return
    const raw = s.slice(a + 1, z)
    i = z + 1
    if (raw[0] === '!' || raw[0] === '?') continue
    const close = raw[0] === '/', self = raw.endsWith('/'), sp = raw.search(/[\s/]/), name = close ? raw.slice(1).trim() : sp < 0 ? raw : raw.slice(0, sp)
    yield { name, close, self, raw: close ? '' : raw.slice(name.length) }
  }
}

// ---------- the Office and Hangul formats: paragraphs and tables ----------
const WORD = { p: 'w:p', tbl: 'w:tbl', tr: 'w:tr', tc: 'w:tc', t: 'w:t', gap: ['w:tab', 'w:br', 'w:cr'], pic: { 'a:blip': 'r:embed', 'v:imagedata': 'r:id' }, skip: 'mc:Fallback', cell: 'w:tcPr',
  span: (n, raw) => (n === 'w:gridSpan' ? attr(raw, 'w:val') : null), fill: (n, raw) => (n === 'w:shd' ? attr(raw, 'w:fill') : null) }
const SLIDE = { p: 'a:p', tbl: 'a:tbl', tr: 'a:tr', tc: 'a:tc', t: 'a:t', gap: ['a:br'], pic: { 'a:blip': 'r:embed' }, skip: 'mc:Fallback', cell: 'a:tcPr', lines: ['a:lnL', 'a:lnR', 'a:lnT', 'a:lnB', 'a:lnTlToBr', 'a:lnBlToTr'],
  own: (raw) => ({ span: attr(raw, 'gridSpan'), merged: attr(raw, 'hMerge') === '1' }), fill: (n, raw) => (n === 'a:srgbClr' ? attr(raw, 'val') : n === 'a:schemeClr' && !['bg1', 'lt1'].includes(attr(raw, 'val')) ? 'scheme' : null) }
const HANGUL = { p: 'hp:p', tbl: 'hp:tbl', tr: 'hp:tr', tc: 'hp:tc', t: 'hp:t', gap: ['hp:tab', 'hp:lineBreak'], pic: { 'hc:img': 'binaryItemIDRef' }, span: (n, raw) => (n === 'hp:cellSpan' ? attr(raw, 'colSpan') : null) }
const painted = (c) => !!c && !['auto', 'FFFFFF', 'NONE'].includes(c.toUpperCase())
const HEAD = 1200
export const rowText = (cells) => { const c = [...cells]; while (c.length && !c.at(-1)) c.pop(); return c.join(' | ') }
// A bar of a schedule drawn with coloured cells, in words: what stands above its first and its last column (a heading over several columns counts for each
// of them). Counting empty cells is what a model does badly
const above = (heads, i) => heads.map((h) => h[i] || h.slice(0, i).findLast(Boolean) || '').filter((x, k, all) => x && all.indexOf(x) === k).join(' ')
function barsIn(cells, heads) {
  const out = []
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] !== '■') { if (cells[i]) out.push(cells[i]); continue }
    let z = i
    while (cells[z + 1] === '■') z += 1
    const a = above(heads, i), b = above(heads, z)
    out.push(`■ ${a}${b && b !== a ? ` ~ ${b}` : ''}`.trim()); i = z
  }
  return out
}
export function asTable(rows, place) {
  // (its headings: the rows before the first bar, at most three)
  const first = rows.findIndex((r, i) => i > 0 && r.includes('■')), heads = first > 0 ? rows.slice(0, Math.min(first, 3)).map((r) => r.map((c) => (c === '■' ? '' : c))) : []
  const lines = rows.map((r, i) => rowText(heads.length && i > 0 && r.includes('■') ? barsIn(r, heads) : r)).filter((x) => x.replace(/[|\s]/g, ''))
  const head = lines.slice(0, 2).join('\n').slice(0, HEAD)
  return lines.map((text, i) => ({ text, place, ...(i > 1 ? { head } : {}) }))
}
// n: the counts so far (a slide deck's go on from slide to slide) · at: where paragraphs and tables of this part are
function body(xml, K, { n = { table: 0 }, at = '' } = {}) {
  const units = [], pics = [], paras = [], tables = []
  let skip = 0, inCell = 0, line = 0, words = false
  const put = (s) => { if (paras.length) paras[paras.length - 1] += s }
  const cell = () => tables.at(-1)?.cell
  for (const x of tokens(xml)) {
    if (x.text !== undefined) { if (words && !skip) put(plain(x.text)); continue }
    if (x.name === K.skip) { if (!x.self) skip += x.close ? -1 : 1; continue }
    if (skip) continue
    if (x.close) {
      if (x.name === K.t) words = false
      else if (x.name === K.p) {
        const text = tidy(paras.pop() || ''), c = cell()
        if (text && c) c.text += `${c.text ? ' ' : ''}${text.replace(/\n/g, ' ')}`
        else if (text) units.push({ text, place: at })
      } else if (x.name === K.cell) inCell -= 1
      else if (K.lines?.includes(x.name)) line -= 1
      else if (x.name === K.tc && cell()) {
        const t = tables.at(-1), c = t.cell, span = Math.min(200, Math.max(1, Number(c.span) || 1))
        if (!c.merged) for (let i = 0; i < span; i++) t.row?.push(c.text ? (i ? '' : c.text) : painted(c.fill) ? '■' : '')
        t.cell = null
      } else if (x.name === K.tr && tables.length) { const t = tables.at(-1); if (t.row) t.rows.push(t.row); t.row = null }
      else if (x.name === K.tbl && tables.length) {
        const t = tables.pop(), out = cell()
        // (a table in a cell of another: its rows are that cell's words)
        if (out) out.text += ` ${t.rows.map(rowText).join(' / ')}`
        else units.push(...asTable(t.rows, [at, nth.table(++n.table)].filter(Boolean).join(' ')))
      }
      continue
    }
    if (x.name === K.t) { words = !x.self; continue }
    if (K.gap.includes(x.name)) { put(' '); continue }
    if (x.name === K.p) { if (!x.self) paras.push('') }
    else if (x.name === K.tbl) { if (!x.self) tables.push({ rows: [], row: null, cell: null }) }
    else if (x.name === K.tr) { if (tables.length && !x.self) tables.at(-1).row = [] }
    else if (x.name === K.tc) { if (tables.length && !x.self) tables.at(-1).cell = { text: '', ...K.own?.(x.raw) } }
    else if (x.name === K.cell) { if (!x.self) inCell += 1 }
    else if (K.lines?.includes(x.name)) { if (!x.self) line += 1 }
    else if (K.pic[x.name]) { const id = attr(x.raw, K.pic[x.name]); if (id) pics.push(id) }
    const c = cell()
    if (c) {
      const span = K.span?.(x.name, x.raw), fill = inCell && !line ? K.fill?.(x.name, x.raw) : null
      if (span) c.span = span
      if (fill) c.fill = fill
    }
  }
  return { units, pics }
}
async function relsOf(z, name) {
  const dir = path.posix.dirname(name), out = new Map()
  for (const x of tokens(await z.xml(`${dir}/_rels/${path.posix.basename(name)}.rels`) || '')) {
    if (x.name !== 'Relationship' || x.close || attr(x.raw, 'TargetMode') === 'External') continue
    const t = attr(x.raw, 'Target') || ''
    out.set(attr(x.raw, 'Id'), t.startsWith('/') ? t.slice(1) : path.posix.normalize(path.posix.join(dir, t)))
  }
  return out
}

// ---------- pictures: is there one, and how large ----------
export function sizeOf(b) {
  const t = imageType(b)
  if (t === 'image/png' && b.length > 24) return [b.readUInt32BE(16), b.readUInt32BE(20)]
  if (t === 'image/gif' && b.length > 10) return [b.readUInt16LE(6), b.readUInt16LE(8)]
  if (t === 'image/jpeg') for (let i = 2; i + 9 < b.length && b[i] === 0xff;) { const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2) }
  return null
}
const large = (w, h, min) => w >= min[0] && h >= min[1]
// uses: [{ name — the picture's own part, place }]; one picture once, where it first is
async function picturesOf(z, uses, { min, maxBytes }) {
  const by = new Map(), pictures = [], unread = []
  for (const u of uses) by.set(u.name, [...(by.get(u.name) || []), u.place])
  for (const [name, places] of by) {
    if (places.length >= REPEATED && new Set(places).size >= REPEATED) continue
    const buf = await z.part(name), type = buf && imageType(buf), size = type && sizeOf(buf)
    if (size ? !large(...size, min) : (buf?.length ?? Infinity) < 20_000) continue
    // (a drawing format the model cannot take, or too large a picture: said, not passed over)
    if (type && buf.length <= maxBytes) pictures.push({ place: places[0], buf, type }); else unread.push({ why: 'picture', place: places[0] })
  }
  return { pictures, unread }
}

async function docx(buf, o) {
  const z = await unzip(buf), name = 'word/document.xml', xml = await z.xml(name)
  if (xml === null) throw failed('open')
  const { units, pics } = body(xml, WORD), rels = await relsOf(z, name)
  return { units, ...await picturesOf(z, pics.map((id, i) => ({ name: rels.get(id), place: nth.picture(i + 1) })).filter((u) => u.name), o) }
}
async function pptx(buf, o) {
  const z = await unzip(buf), main = 'ppt/presentation.xml', rels = await relsOf(z, main), order = []
  for (const x of tokens(await z.xml(main) || '')) if (x.name === 'p:sldId' && !x.close) { const t = rels.get(attr(x.raw, 'r:id')); if (t) order.push(t) }
  const num = (n) => Number(/(\d+)\.xml$/.exec(n)?.[1] || 0)
  const slides = order.length ? order : z.names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => num(a) - num(b))
  if (!slides.length) throw failed('open')
  const units = [], uses = [], lost = []
  for (const [i, s] of slides.entries()) {
    const at = nth.slide(i + 1), xml = await z.xml(s)
    if (xml === null) { lost.push({ why: 'limit', place: at }); continue }
    const got = body(xml, SLIDE, { at }), r = got.pics.length ? await relsOf(z, s) : null
    units.push(...got.units)
    for (const id of got.pics) if (r.get(id)) uses.push({ name: r.get(id), place: `${at} ${L('그림', 'picture')}` })
  }
  const p = await picturesOf(z, uses, o)
  return { units, pictures: p.pictures, unread: [...lost, ...p.unread] }
}
async function hwpx(buf, o) {
  const z = await unzip(buf), num = (n) => Number(/(\d+)\.xml$/.exec(n)?.[1] || 0), parts = z.names.filter((n) => /^Contents\/section\d+\.xml$/.test(n)).sort((a, b) => num(a) - num(b))
  if (!parts.length) throw failed('open')
  const units = [], uses = [], n = { table: 0 }
  let k = 0
  for (const p of parts) {
    const got = body(await z.xml(p) || '', HANGUL, { n })
    units.push(...got.units)
    for (const id of got.pics) { const name = z.names.find((x) => x.startsWith(`BinData/${id}.`)); k += 1; if (name) uses.push({ name, place: nth.picture(k) }) }
  }
  return { units, ...await picturesOf(z, uses, o) }
}
const day = (d) => (Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, d.getUTCHours() || d.getUTCMinutes() ? 16 : 10).replace('T', ' '))
function cellText(c) {
  if (c.isMerged && c.master !== c) return ''
  let v = c.value
  if (v && typeof v === 'object' && !(v instanceof Date)) v = 'result' in v ? v.result : v.richText ? v.richText.map((r) => r.text).join('') : v.text?.richText ? v.text.richText.map((r) => r.text).join('') : v.text ?? ''
  if (v instanceof Date) return day(v)
  if (v && typeof v === 'object') return ''
  const text = v === null || v === undefined ? '' : tidy(String(v)).replace(/\n/g, ' ')
  // (a colour with no words in it: a bar of a schedule drawn with cells)
  const f = c.fill
  return text || (f?.type === 'pattern' && f.pattern === 'solid' && (f.fgColor?.argb ? painted(f.fgColor.argb.slice(-6)) : f.fgColor?.theme > 0) ? '■' : '')
}
async function xlsx(buf, o) {
  if ((await unzip(buf)).size > TOTAL_MAX) throw failed('limit')
  const wb = new (await import('exceljs')).default.Workbook()
  await wb.xlsx.load(buf).catch(() => { throw failed('open') })
  const units = [], pictures = [], unread = []
  for (const ws of wb.worksheets) {
    const at = nth.sheet(ws.name), rows = []
    ws.eachRow((r) => { const cells = []; r.eachCell({ includeEmpty: true }, (c, i) => { if (i <= 400) cells[i - 1] = cellText(c) }); rows.push(Array.from(cells, (x) => x || '')) })
    units.push(...asTable(rows, at))
    for (const im of ws.getImages()) {
      const b = wb.getImage(Number(im.imageId))?.buffer, img = b && Buffer.from(b), type = img && imageType(img), size = type && sizeOf(img), place = `${at} ${L('그림', 'picture')}`
      if (!img || (size && !large(...size, o.min))) continue
      if (type && img.length <= o.maxBytes) pictures.push({ place, buf: img, type }); else unread.push({ why: 'picture', place })
    }
  }
  return { units, pictures, unread }
}
const run = (cmd, args) => new Promise((ok) => { execFile(cmd, args, { maxBuffer: 64 * 1024 * 1024, timeout: 60_000, killSignal: 'SIGKILL' }, (e, out) => ok(e ? null : String(out))) })
async function pdf(buf, { min }) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pro-goalread-')), f = path.join(dir, 'doc.pdf')
  try {
    await fs.writeFile(f, buf)
    const [text, info, list] = await Promise.all([run('pdftotext', ['-layout', f, '-']), run('pdfinfo', [f]), run('pdfimages', ['-list', f])])
    if (text === null && info === null) throw failed('open')
    const sheets = (text || '').split('\f'), pages = Number(/Pages:\s+(\d+)/.exec(info || '')?.[1]) || Math.max(1, sheets.length - 1), units = []
    for (let i = 0; i < pages; i++) for (const b of (sheets[i] || '').split(/\n[^\S\n]*\n/)) if (b.trim()) units.push({ text: b.replace(/\s+$/, '').replace(/^\n+/, ''), place: nth.page(i + 1) })
    // page · num · type · width · height · … · object: the same picture on page after page is a logo
    const seen = (list || '').split('\n').slice(2).map((l) => l.trim().split(/\s+/)).filter((c) => c[2] === 'image').map((c) => ({ page: Number(c[0]), w: Number(c[3]), h: Number(c[4]), object: c[10] }))
    const on = new Map()
    for (const s of seen) on.set(s.object, (on.get(s.object) || new Set()).add(s.page))
    const bare = (n) => [...(sheets[n - 1] || '')].filter((ch) => ch.trim()).length < 10
    const want = new Set(seen.filter((s) => large(s.w, s.h, min) && (on.get(s.object).size < REPEATED || s.object === '[inline]')).map((s) => s.page))
    // (a page with no words at all but a picture on it, however small its pieces: a scan)
    for (const s of seen) if (bare(s.page)) want.add(s.page)
    return { units, pages, pictures: [...want].sort((a, b) => a - b).map((page) => ({ place: nth.page(page), page })), unread: [] }
  } finally { fs.rm(dir, { recursive: true, force: true }).catch(() => {}) }
}
// a plain text: a line each; under its headings where it has them (Markdown), its tables' first lines kept with them
export function lines(text, ext = 'txt') {
  const out = []
  let place = '', head = null, row = 0
  const all = String(text || '').split(/\r?\n/)
  for (const [i, l] of all.entries()) {
    const t = l.trimEnd()
    if (!t.trim()) { head = null; continue }
    if (ext === 'csv') { out.push({ text: t, place: L(`${i + 1}행`, `row ${i + 1}`), ...(out.length ? { head: all[0].slice(0, HEAD) } : {}) }); continue }
    const h = ext === 'md' && /^#{1,6}\s+(.+)$/.exec(t)
    if (h) place = `「${h[1].slice(0, 60)}」`
    if (ext === 'md' && t.trimStart().startsWith('|')) { if (!head) { head = t.slice(0, HEAD); row = 0 } out.push({ text: t, place, ...(row++ ? { head } : {}) }); continue }
    head = null
    out.push({ text: t, place })
  }
  return out
}

// buf: the file · ext: its kind as its bytes and name say (lib/google.js fileKind; a picture: 'picture') · min: [width, height] a picture must have ·
// maxBytes: the largest picture the model is sent. Throws { unread: 'open' | 'kind' | 'limit' } when nothing of it can be read
export async function readDocument(ext, buf, { min = [300, 150], maxBytes = 5 * 1024 * 1024 } = {}) {
  const none = { pictures: [], unread: [] }, o = { min, maxBytes }
  if (imageType(buf)) {
    const size = sizeOf(buf)
    if (size && !large(...size, min)) return { units: [], ...none }
    return { units: [], ...(buf.length > maxBytes ? { pictures: [], unread: [{ why: 'picture', place: '' }] } : { pictures: [{ place: L('그림', 'picture'), buf, type: imageType(buf) }], unread: [] }) }
  }
  if (!ext) throw failed('kind')
  const as = readAs(ext, buf)
  if (['txt', 'md', 'markdown', 'csv'].includes(as)) return { units: lines(buf.toString('utf8'), as === 'markdown' ? 'md' : as), ...none }
  const own = { docx, pptx, hwpx, xlsx, pdf }[as]
  if (own) return own(buf, o)
  // (the old binary Office files: their words, without places)
  const r = await (await import('./folders/indexer.js')).extract(`file.${ext}`, buf)
  if (r.encrypted || r.failed) throw failed('open')
  if (!r.text) throw failed(as === 'ole' ? 'open' : 'kind')
  return { units: lines(r.text), ...none }
}
