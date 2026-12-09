// Gmail 대역 — 데모 메일함(gana-mailbox.mjs 의 사본)을 Gmail API 와 같은 모양으로 답한다(server/test/ontology-gmail.test.js 의 모의 서버와 같은 꼴).
// 제품의 「지난 메일 읽기」는 Gmail 연결이면 Gmail 에서, 데모 연결이면 저장소의 고정 메일함(주인 주소가 정해져 있음)에서 읽는다. 사본은 주인이 다르므로
// Gmail 쪽 길로 넣는다: 서버의 Gmail 주소(PRO_GOOGLE_GMAIL_URL)를 이 서버로 두고, 메일함 주인의 Google 연결은 시험 키링으로 봉인한 가짜 토큰.
//   GET /gmail/v1/users/me/messages?maxResults&pageToken      — 메일함 기준일(today)에서 90일 안의 메일(제품의 데모 메일함 읽기와 같은 창)
//   GET /gmail/v1/users/me/messages/<id>?format=full            — 머리글(보낸 이 · 받는 이 · 참조 · 제목 · 구독 해지) · 본문 · 첨부 목록
//   GET /gmail/v1/users/me/messages/<id>/attachments/<aid>      — 회사가 보낸 양식 첨부는 저장소의 양식 파일, 그 밖은 빈 자리
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const MIME = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', ics: 'text/calendar', jpg: 'image/jpeg', png: 'image/png', zip: 'application/zip', hwp: 'application/x-hwp' }

export function gmailMessages(box, templatesDir) {
  const cut = new Date(box.today || Date.now()).getTime() - 90 * 86_400_000
  const named = (a) => (box.people?.[a]?.name ? `${box.people[a].name} <${a}>` : a)
  const out = new Map()
  for (const m of box.mails.filter((x) => new Date(x.date).getTime() >= cut).sort((a, b) => new Date(b.date) - new Date(a.date))) {
    const headers = [['From', named(m.from)], ['To', (m.to || []).map(named).join(', ')], ...(m.cc?.length ? [['Cc', m.cc.map(named).join(', ')]] : []), ['Subject', m.subject], ['Date', new Date(m.date).toUTCString()],
      ...(m.headers?.['list-unsubscribe'] ? [['List-Unsubscribe', m.headers['list-unsubscribe']]] : [])].map(([name, value]) => ({ name, value }))
    const text = [m.text, m.quoted].filter(Boolean).join('\n\n')
    const atts = new Map()
    const parts = [{ mimeType: 'text/plain', body: { data: b64u(text), size: Buffer.byteLength(text) } }]
    ;(m.attachments || []).forEach((f, i) => {
      const id = `att${i}`
      const bytes = f.file && fs.existsSync(path.join(templatesDir, f.file)) ? fs.readFileSync(path.join(templatesDir, f.file)) : Buffer.alloc(0)
      atts.set(id, bytes)
      parts.push({ mimeType: MIME[f.type] || 'application/octet-stream', filename: f.name, body: { attachmentId: id, size: bytes.length || f.size || 0 } })
    })
    out.set(m.id, { msg: { id: m.id, threadId: m.thread, internalDate: String(new Date(m.date).getTime()), labelIds: m.labels || ['INBOX'], snippet: String(m.text || '').slice(0, 120),
      payload: { mimeType: 'multipart/mixed', headers, parts } }, atts })
  }
  return out
}

export function startGmail(port, box, templatesDir) {
  const all = gmailMessages(box, templatesDir)
  const ids = [...all.keys()]
  const hits = { list: 0, full: 0, attachment: 0 }
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x')
    const send = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)) }
    let m
    if (u.pathname === '/gmail/v1/users/me/messages') {
      hits.list++
      const from = Number(u.searchParams.get('pageToken') || 0), n = Number(u.searchParams.get('maxResults') || 100)
      const page = ids.slice(from, from + n)
      return send(200, { messages: page.map((id) => ({ id, threadId: all.get(id).msg.threadId })), resultSizeEstimate: ids.length, ...(from + n < ids.length ? { nextPageToken: String(from + n) } : {}) })
    }
    if ((m = u.pathname.match(/^\/gmail\/v1\/users\/me\/messages\/([^/]+)\/attachments\/([^/]+)$/))) {
      hits.attachment++
      const b = all.get(m[1])?.atts.get(m[2])
      return b ? send(200, { data: b64u(b), size: b.length }) : send(404, { error: { code: 404, message: 'not found' } })
    }
    if ((m = u.pathname.match(/^\/gmail\/v1\/users\/me\/messages\/([^/]+)$/))) {
      hits.full++
      const x = all.get(m[1])
      return x ? send(200, x.msg) : send(404, { error: { code: 404, message: 'not found' } })
    }
    send(404, { error: { code: 404, message: `no ${u.pathname}` } })
  })
  return new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => ok(Object.assign(srv, { hits, count: ids.length }))))
}
