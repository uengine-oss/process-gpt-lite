// A PDF whose pages are pictures — a scan, slides (NotebookLM's slide PDFs) — read page by page by the company's model.
// 2026-12-12 production (change agent-ocr-transcribe): a project's slide PDF of 13 pages was all pictures; pdftotext found nothing, the read
// tools answered 「이 PDF 에서는 글을 찾지 못했어요」, and the agent tried its sandbox's OCR (tesseract, no Korean data) — the text came out broken
// and the plan stopped at its first step. Claude Code reads the same PDF by showing the model its pages.
// Here the pages are drawn as pictures with poppler's pdftoppm (in the server image beside pdftotext — install/docker/pgpt.Dockerfile) and read by
// the company's model the way chat_file_read reads a picture (lib/chatFileRead.js LOOK): every word and number as it appears, tables as tables.
// What comes back is text, so it works whatever model the agent runs on (deepagents also shows the agent's own model the pages of a file in its
// workspace — view_pages, process-gpt-deepagents core/chat/page_view.py).
// Limits: PDF_PAGES.max pages per call (the rest: `pages`, e.g. "21-40"), perAsk pages per model call, atOnce calls at a time, and the whole
// read within callMs (an MCP call is cut at 300 s on the agent's side) — pages not read by then are named in missing_pages.
// Reads in flight: perUser a person and perServer on this server (several Lite pods: per pod) — past them the call is answered 「busy」 at once,
// as the transcription tool does (lib/speechFile.js takeSlot): a read is a few model calls with pictures.
import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { L } from './lang.js'

export const PDF_PAGES = { max: 20, perAsk: 4, atOnce: 3, longSide: 1568, quality: 80, callMs: 200_000, askMs: 120_000, perUser: 2, perServer: 6 }

const cut = (s, n = 80) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const bad = (message, code) => Object.assign(new Error(message), { status: 400, code, expose: true })

// whether the text a PDF gave is too little to be its content: nothing, or fewer than a few letters a page (a page number, a footer)
export function picturePdf(text, pages = 1) {
  const letters = [...String(text || '')].filter((ch) => ch.trim()).length
  return letters < 10 * Math.max(1, Number(pages) || 1)
}

// "3" · "1-5" · "2,4,7-9" · "11-" → page numbers from 1 (those there are, in order, once each); none given: the first PDF_PAGES.max
export function pickPages(spec, total) {
  const all = Math.max(0, Number(total) || 0)
  const text = String(spec ?? '').replaceAll(' ', '')
  if (!text) return Array.from({ length: Math.min(all, PDF_PAGES.max) }, (_, i) => i + 1)
  const out = []
  for (const part of text.split(',')) {
    if (!part) continue
    const [lo, hi] = part.split('-', 2)
    const ranged = part.includes('-')
    const start = lo === '' ? 1 : Number(lo)
    const end = ranged ? (hi === '' || hi === undefined ? all : Number(hi)) : start
    if (!Number.isInteger(start) || !Number.isInteger(end)) {
      throw bad(L(`pages 를 읽지 못했어요: ${cut(spec, 40)} — 「3」, 「1-5」, 「2,4,7-9」처럼 주세요.`, `Could not read pages: ${cut(spec, 40)} — give them like "3", "1-5", "2,4,7-9".`), 'bad_pages')
    }
    const [a, b] = start <= end ? [start, end] : [end, start]
    for (let n = Math.max(1, a); n <= Math.min(all, b); n++) if (!out.includes(n)) out.push(n)
  }
  if (!out.length) throw bad(L(`그런 쪽이 없어요: ${cut(spec, 40)} (전체 ${all}쪽)`, `No such page: ${cut(spec, 40)} (${all} pages)`), 'bad_pages')
  return out.slice(0, PDF_PAGES.max)
}

const run = (cmd, args, ms) => new Promise((resolve, reject) => execFile(cmd, args, { timeout: ms, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024 }, (e) => (e ? reject(e) : resolve())))

// pages → JPEG pictures, the longer side PDF_PAGES.longSide (what the model takes without shrinking; a slide's or an A4's Korean reads)
async function drawPages(buf, pages) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pro-pdfpages-'))
  try {
    const file = path.join(dir, 'doc.pdf')
    await fs.writeFile(file, buf)
    const out = []
    for (const n of pages) {
      const stem = path.join(dir, `p${n}`)
      await run('pdftoppm', ['-f', String(n), '-l', String(n), '-singlefile', '-jpeg', '-jpegopt', `quality=${PDF_PAGES.quality}`, '-scale-to', String(PDF_PAGES.longSide), file, stem], 30_000)
      out.push({ n, jpg: await fs.readFile(`${stem}.jpg`) })
    }
    return out
  } finally { fs.rm(dir, { recursive: true, force: true }).catch(() => {}) }
}

export const LOOK_PAGES = (why) => L(
  `다음은 PDF 의 쪽 그림들이다. 쪽마다 그 쪽의 머리 「[n쪽]」을 그대로 한 줄 쓰고, 그 쪽에 보이는 글자와 숫자를 보이는 그대로 빠짐없이 옮겨라. 표는 마크다운 표로, 그림 · 도표는 무엇을 보여 주는지 한 줄로 적어라. 보이지 않는 것은 지어내지 마라.${why ? `\n\n(이 PDF 를 읽는 까닭: ${cut(why, 300)})` : ''}`,
  `These are the pages of a PDF as pictures. For each page, write its header "[page n]" on a line as given, then copy every word and number on that page exactly as it appears. Tables as Markdown tables; for a picture or a chart, one line on what it shows. Do not invent anything that is not visible.${why ? `\n\n(Why it is being read: ${cut(why, 300)})` : ''}`)
const header = (n) => L(`[${n}쪽]`, `[page ${n}]`)

const real = {
  draw: drawPages,
  ask: async (pics, why) => {
    const { chat } = await import('./llm.js')
    const content = [{ type: 'text', text: LOOK_PAGES(why) }]
    for (const p of pics) content.push({ type: 'text', text: header(p.n) }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${p.jpg.toString('base64')}` } })
    const msg = await chat({ messages: [{ role: 'user', content }], maxTokens: 6000, effort: 'low', temperature: 0, timeoutMs: PDF_PAGES.askMs })
    return String(msg?.content || '').trim()
  },
}

const flying = { all: 0, by: new Map() }
export const pdfReadsInFlight = () => ({ all: flying.all, people: flying.by.size })
function takeSlot(who) {
  const mine = flying.by.get(who) || 0
  if (mine >= PDF_PAGES.perUser || flying.all >= PDF_PAGES.perServer) {
    throw Object.assign(new Error(L('지금 그림으로 된 PDF 를 읽는 일이 많아 바로 시작하지 못했어요. 30초쯤 뒤 다시 불러 주세요.', 'Too many picture PDFs are being read right now. Call again in about 30 seconds.')),
      { status: 429, code: 'busy', expose: true, retry_after_s: 30 })
  }
  flying.all++
  flying.by.set(who, mine + 1)
  let done = false
  return () => {
    if (done) return
    done = true
    flying.all--
    const n = (flying.by.get(who) || 1) - 1
    if (n > 0) flying.by.set(who, n); else flying.by.delete(who)
  }
}

// the pages of a picture PDF as text: { text, pages_total, read_pages, missing_pages?, more?, read_by, note }; who: the person reading (their place in line)
export async function readPdfPages(buf, { total, pages = '', why = '', who = '-', deps = {} } = {}) {
  const wanted = pickPages(pages, total)
  const release = takeSlot(String(who))
  try { return await readWanted(buf, wanted, { total, why, deps }) } finally { release() }
}

async function readWanted(buf, wanted, { total, why, deps }) {
  const d = { ...real, ...deps }
  const t0 = Date.now()
  const deadline = t0 + PDF_PAGES.callMs
  const pics = await d.draw(buf, wanted)
  const groups = []
  for (let i = 0; i < pics.length; i += PDF_PAGES.perAsk) groups.push(pics.slice(i, i + PDF_PAGES.perAsk))
  const got = new Array(groups.length)
  let next = 0
  const worker = async () => {
    for (;;) {
      const i = next++
      if (i >= groups.length) return
      // (a group that could not finish before the call ends is named as missing — never a silent cut)
      if (deadline - Date.now() < 10_000) { got[i] = null; continue }
      try { got[i] = await d.ask(groups[i], why) || null } catch (e) { console.warn('[pdf-pages] ask', cut(e.message, 120)); got[i] = null }
    }
  }
  await Promise.all(Array.from({ length: Math.min(PDF_PAGES.atOnce, groups.length) }, worker))
  const text = got.filter(Boolean).join('\n\n')
  const read = groups.flatMap((g, i) => (got[i] ? g.map((p) => p.n) : []))
  const missing = groups.flatMap((g, i) => (got[i] ? [] : g.map((p) => p.n)))
  const last = wanted.at(-1) || 0
  const more = last < total ? `${last + 1}-${Math.min(total, last + PDF_PAGES.max)}` : ''
  console.log(`[pdf-pages] ${total}p · asked ${wanted.length} · read ${read.length} · ${groups.length} call(s) · ${Date.now() - t0} ms`)
  return {
    text, pages_total: total, read_pages: read, read_by: 'model',
    ...(missing.length ? { missing_pages: missing, incomplete: true } : {}),
    ...(more ? { more } : {}),
    note: !read.length
      ? L('그림으로 된 PDF 라 쪽을 그림으로 읽으려 했지만 그림을 읽는 모델이 답하지 않았어요. 잠시 뒤 다시 부르거나, 작업 공간에 받아 view_pages 로 쪽을 직접 보세요.',
        'This PDF is pictures; its pages were drawn to be read, but the model that reads pictures did not answer. Call again in a moment, or download it to the workspace and look at its pages with view_pages.')
      : [
        L(`그림으로 된 PDF 라 ${read.length}쪽을 그림으로 읽어 쪽마다 글로 옮겼어요(전체 ${total}쪽).`, `This PDF is pictures: ${read.length} page(s) were read as pictures and written out page by page (${total} pages in all).`),
        missing.length ? L(`${missing.join(', ')}쪽은 읽지 못했어요 — pages 로 그 쪽만 다시 부르세요.`, `Pages ${missing.join(', ')} could not be read — call again with pages for those.`) : '',
        more ? L(`나머지 쪽은 pages: "${more}" 처럼 이어 읽으세요(한 번에 ${PDF_PAGES.max}쪽까지).`, `Read on with pages: "${more}" (up to ${PDF_PAGES.max} pages a call).`) : '',
      ].filter(Boolean).join(' '),
  }
}
