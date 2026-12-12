// 파일 하나를 보는 바깥 링크 — 실제 DB · 로컬 Storage · 로컬 인증(GoTrue), 실제 Express 경로(change openspec/changes/file-share-external-link,
// 스펙 file-share-link). Process GPT 회사 주소처럼 돈다(PRO_TENANT_FROM_HEADER=1 — 회사는 X-Tenant-Id). 보낸 사람의 경로는 로그인만 대역(x-test-user),
// 링크 화면의 경로는 진짜 로그인 토큰. 사람 · 회사 이름은 지어낸 것이다(정하윤 · 서도윤 · 문태오, 가나정밀).
//   FSL-I-01 만들기: 내 카드 → 링크(30일, 54자 값) · 다시 누르면 같은 링크 · 12번을 한꺼번에 눌러도 살아 있는 링크 하나
//   FSL-I-02 만들 수 없는 것: 남의 카드 404 · 비공개 카드 400 · 없는 id 404 · 로그인 없이 401
//   FSL-I-03 로그인 전: 이름 · 종류 · 보낸 사람 · 끝나는 날만(내용 · 주소 없음) · 없는 값 · 바꾼 값 · 다른 회사 주소는 같은 404 본문
//   FSL-I-04 로그인 뒤: 같은 회사 사람 · 다른 회사 사람이 본다 · 서명 주소로 받기(전체 · Range 206 · 416) · 바꾼 서명 403 · 6시간 지난 주소 401 · 6시간 안의 주소 · 머리(nosniff · private, no-store)
//   FSL-I-05 연 기록: 사람마다 처음 · 마지막 · 횟수, 보낸 사람 자신 · 주소만 새로 받는 것(again)은 세지 않음 · 목록은 보낸 사람만(남 404) · 다른 회사 사람은 팀에 들지 않는다
//   FSL-I-06 끄기: 남 404 · 내 것 끄기 · 다시 꺼도 오류 아님 · 그 뒤 로그인 전 · 열기 · 받아 둔 서명 주소 모두 404 · 새 링크는 다른 값
//   FSL-I-07 30일이 지난 링크: 404 · 다시 만들면 새 링크(created)
//   FSL-I-08 보낸 사람이 볼 수 없게 되면: 팀에서 빠지면 404(돌아오면 다시) · 카드를 지우면 링크도 사라짐
//   FSL-I-09 한도: 1분에 20개 — 21번째 429, 이미 있는 링크를 다시 받는 것은 429 가 아님
//   FSL-I-10 서버 두 대: 한 대에서 끄면 다른 대도 곧바로 404 · 두 대에서 동시에 열면 횟수 2
//   FSL-I-11 종류: SVG 는 inline=1 이어도 내려받기(octet-stream · attachment), 글은 text/plain
//   FSL-I-12 링크 미리보기: 링크 주소의 HTML(index.html)에는 파일에 관한 것이 없다 — 고정 제품 카드
//   FSL-I-13 파일이 사라진 링크: 카드는 남고 저장소의 파일만 지워지면 열기 · 받아 둔 서명 주소 모두 410 file-gone
//   FSL-I-14 나이 확인(사용자 결정 12-12 (나)): 확인 전 열기 428 · 기록 없음, 만 14세 미만 403 · 아무것도 남지 않음, 엉뚱한 해 400, 확인하면 열리고 기록,
//            처음 안내를 마친 사람(생년월일)은 묻지 않음 · 꺼진 링크로는 확인도 못 함
// Run: node --test --test-concurrency=1 test/shareLinks.integration.test.js  (로컬 Supabase, sql/085 적용)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'

process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_FROM_HEADER = '1'
process.env.PRO_PUBLIC_URL = 'http://localhost:5180'
process.env.PRO_DEEPAGENTS_URL = 'http://127.0.0.1:9'
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_JUDGE_URL = ''
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'

const { q, pool, admin, sessionFor } = await import('../lib/supa.js')
const { withTenant, tenantMiddleware } = await import('../lib/tenant.js')
const { mainThread, addMessage } = await import('../lib/store.js')
const { saveAttachment } = await import('../lib/attachments.js')
const SL = await import('../lib/shareLinks.js')
const db = await q('select 1 from pro_share_links limit 1').then(() => true).catch(() => false)
const stamp = Date.now().toString(36)
const A = `fsl-a-${stamp}`
const B = `fsl-b-${stamp}`
const users = [], closers = []

after(async () => {
  for (const c of closers) c()
  const objects = []
  for (const u of users) {
    await q('delete from pro_share_links where owner_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_share_link_views where viewer_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_team_members where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_team_removed where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [u.id]).catch(() => {})
    await q('delete from users where id=$1', [u.id]).catch(() => {})
    objects.push(...(await q(`select name from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`pgpt-pro/${u.id}/`]).catch(() => [])).map((r) => r.name))
    await admin.auth.admin.deleteUser(u.id).catch(() => {})
  }
  if (objects.length) await admin.storage.from('files').remove(objects).catch(() => {})
  await q('delete from tenants where id = any($1)', [[A, B]]).catch(() => {})
  await pool.end()
})

// a person with a real sign-in (local GoTrue) of company t; team: on that company's team
async function person(name, t, { team = true } = {}) {
  const email = `fsl-${crypto.randomBytes(4).toString('hex')}-${stamp}@example.test`
  const { user, session } = await withTenant(t, () => sessionFor(email, name))
  const u = { id: user.id, email, name, tenant: t, token: session.access_token }
  users.push(u)
  await q('insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing', [u.id, name, email])
  if (team) await q('insert into pro_team_members(tenant_id,user_id,added_by) values ($1,$2,$2) on conflict do nothing', [t, u.id])
  return u
}
// a file card in the person's chat (as an upload makes one)
async function card(u, name, buf, type = 'application/octet-stream', extra = {}) {
  return withTenant(u.tenant, async () => {
    const saved = await saveAttachment({ id: u.id, email: u.email }, name, type, buf)
    const t = await mainThread(u.id)
    return addMessage(u.id, t.id, 'agent', 'file', { name: saved.name, url: saved.url, ...extra })
  })
}

async function server() {
  const express = (await import('express')).default
  const { shareLinkRoutes } = await import('../routes/shareLinks.js')
  const { apiHeaders } = await import('../lib/apiHeaders.js')
  const app = express()
  app.use('/api', apiHeaders)
  app.use(express.json({ limit: '2mb' }))
  app.use(tenantMiddleware())
  const auth = (req, res, next) => {
    const u = users.find((x) => x.id === req.headers['x-test-user'])
    if (!u) return res.status(401).json({ error: 'unauthorized' })
    req.user = { id: u.id, email: u.email, name: u.name }; next()
  }
  app.use('/api', shareLinkRoutes(auth))
  const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
  closers.push(() => s.close())
  return `http://127.0.0.1:${s.address().port}/api`
}
let one = null
const base = async () => (one ||= await server())
async function call(p, { method = 'GET', body, as, bearer, tenant = A, headers = {}, at } = {}) {
  const r = await fetch(`${at || await base()}${p}`, { method, headers: { 'x-tenant-id': tenant, origin: 'http://localhost:5180', ...(as ? { 'x-test-user': as.id } : {}),
    ...(bearer ? { authorization: `Bearer ${bearer.token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined })
  const buf = Buffer.from(await r.arrayBuffer())
  let json = null
  try { json = JSON.parse(buf.toString('utf8')) } catch { /* bytes */ }
  return { status: r.status, body: json, bytes: buf, text: buf.toString('utf8').slice(0, 300), headers: r.headers }
}
const tokenOf = (link) => link.path.slice(3)

const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(4096)])
let cast = null
async function setup() {
  if (cast) return cast
  const owner = await person('정하윤', A)
  const mate = await person('서도윤', A)
  const far = await person('문태오', B)
  const pdf = await card(owner, '가나정밀 견적서.pdf', PDF, 'application/pdf')
  // 서도윤 went through the onboarding (a birth date); 문태오 (another company) is new to Lite — asked once on the link's page (FSL-I-04)
  await q(`update pro_profile set birth='1990-03-14' where user_id=$1`, [mate.id])
  cast = { owner, mate, far, pdf }
  return cast
}

test('FSL-I-01 만들기 — 같은 파일은 같은 링크, 동시에 눌러도 하나', { skip: !db }, async () => {
  const { owner, pdf } = await setup()
  const r = await call('/share-links', { method: 'POST', as: owner, body: { messageId: pdf.id } })
  assert.equal(r.status, 200, r.text)
  assert.equal(r.body.created, true)
  assert.match(r.body.url, /^http:\/\/localhost:5180\/s\/[A-Za-z0-9_-]{54}$/)
  assert.equal(r.body.name, '가나정밀 견적서.pdf')
  assert.equal(r.body.text, '정하윤님이 「가나정밀 견적서.pdf」을 보냈어요. 로그인하면 볼 수 있어요.')
  const days = (Date.parse(r.body.expiresAt) - Date.now()) / 86400000
  assert.ok(days > 29.9 && days <= 30, `${days}`)
  assert.deepEqual(r.body.viewers, [])
  const again = await call('/share-links', { method: 'POST', as: owner, body: { messageId: pdf.id } })
  assert.equal(again.body.url, r.body.url)
  assert.equal(again.body.created, false)
  // a second file: twelve presses at once
  const doc = await card(owner, '회의록.md', Buffer.from('# 회의록\n\n- 납기 12. 23.\n'), 'text/markdown')
  const many = await Promise.all(Array.from({ length: 12 }, () => call('/share-links', { method: 'POST', as: owner, body: { messageId: doc.id } })))
  assert.ok(many.every((x) => x.status === 200), many.map((x) => x.status).join(','))
  assert.equal(new Set(many.map((x) => x.body.url)).size, 1)
  assert.equal(many.filter((x) => x.body.created).length, 1)
  assert.equal((await q('select count(*)::int as n from pro_share_links where message_id=$1 and revoked_at is null', [doc.id]))[0].n, 1)
  cast.link = r.body
  cast.doc = doc
})

test('FSL-I-02 만들 수 없는 것 — 남의 카드 · 비공개 카드 · 없는 id · 로그인 없이', { skip: !db }, async () => {
  const { owner, mate, pdf } = await setup()
  assert.equal((await call('/share-links', { method: 'POST', as: mate, body: { messageId: pdf.id } })).status, 404)
  const priv = await withTenant(A, async () => addMessage(owner.id, (await mainThread(owner.id)).id, 'agent', 'file', { name: '첨부 편집본.docx', private: { key: `pgpt-pro/${owner.id}/private/x.docx`, by: owner.id } }))
  const p = await call('/share-links', { method: 'POST', as: owner, body: { messageId: priv.id } })
  assert.equal(p.status, 400, p.text)
  assert.equal((await call('/share-links', { method: 'POST', as: owner, body: { messageId: crypto.randomUUID() } })).status, 404)
  assert.equal((await call('/share-links', { method: 'POST', as: owner, body: { messageId: 'x' } })).status, 404)
  assert.equal((await call('/share-links', { method: 'POST', body: { messageId: pdf.id } })).status, 401)
})

test('FSL-I-03 로그인 전 — 이름 · 종류 · 보낸 사람 · 끝나는 날만, 없는 · 바꾼 · 다른 회사 값은 같은 404', { skip: !db }, async () => {
  const { link } = await setup()
  const t = tokenOf(link)
  const r = await call(`/share-links/t/${t}`)
  assert.equal(r.status, 200, r.text)
  assert.deepEqual(Object.keys(r.body).sort(), ['expiresAt', 'from', 'kind', 'mode', 'name'])
  assert.deepEqual([r.body.name, r.body.kind, r.body.mode, r.body.from], ['가나정밀 견적서.pdf', 'pdf', 'pdf', '정하윤'])
  assert.equal(r.headers.get('cache-control'), 'no-store')
  assert.equal(r.headers.get('referrer-policy'), 'no-referrer')
  const altered = t.slice(0, 30) + (t[30] === 'A' ? 'B' : 'A') + t.slice(31)
  const random = crypto.randomBytes(40).toString('base64url').slice(0, 54)
  const bodies = []
  for (const [v, tenant] of [[random, A], [altered, A], [t, B], ['short', A]]) {
    const x = await call(`/share-links/t/${v}`, { tenant })
    assert.equal(x.status, 404, `${v} ${tenant}`)
    bodies.push(x.text)
  }
  assert.equal(new Set(bodies).size, 1, '모두 같은 본문')
})

test('FSL-I-04 로그인 뒤 — 같은 회사 · 다른 회사 사람이 본다, 서명 주소 · 이어 받기', { skip: !db }, async () => {
  const { mate, far, link } = await setup()
  const t = tokenOf(link)
  assert.equal((await call(`/share-links/t/${t}/open`, { method: 'POST' })).status, 401)
  assert.equal((await call(`/share-links/t/${t}/open`, { method: 'POST', headers: { authorization: 'Bearer nope' } })).status, 401)
  // 문태오 is new to Lite: the year of birth first (nothing recorded until then), then the file
  const first = await call(`/share-links/t/${t}/open`, { method: 'POST', bearer: far })
  assert.equal(first.status, 428, first.text)
  assert.equal(first.body.code, 'age')
  assert.equal((await call(`/share-links/t/${t}/age`, { method: 'POST', bearer: far, body: { year: 1988 } })).status, 200)
  for (const who of [mate, far]) {
    const o = await call(`/share-links/t/${t}/open`, { method: 'POST', bearer: who })
    assert.equal(o.status, 200, o.text)
    assert.deepEqual([o.body.name, o.body.mode, o.body.size, o.body.from, o.body.mine], ['가나정밀 견적서.pdf', 'pdf', PDF.length, '정하윤', false])
    const raw = await call(o.body.raw)
    assert.equal(raw.status, 200, raw.text)
    assert.ok(raw.bytes.equals(PDF))
    assert.equal(raw.headers.get('content-type'), 'application/pdf')
    assert.match(raw.headers.get('content-disposition'), /^inline;/)
    assert.equal(raw.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(raw.headers.get('cache-control'), 'private, no-store')
    const dl = await call(o.body.download)
    assert.match(dl.headers.get('content-disposition'), /^attachment;/)
    const part = await call(o.body.raw, { headers: { range: 'bytes=100-299' } })
    assert.equal(part.status, 206)
    assert.equal(part.headers.get('content-range'), `bytes 100-299/${PDF.length}`)
    assert.ok(part.bytes.equals(PDF.subarray(100, 300)))
    assert.equal((await call(o.body.raw, { headers: { range: `bytes=${PDF.length + 10}-` } })).status, 416)
    // the signature altered: 403; another person's name on it: 403; past its time: 401
    assert.equal((await call(o.body.raw.replace(/sig=([^&]+)/, (m, s) => `sig=${s[0] === 'A' ? 'B' : 'A'}${s.slice(1)}`))).status, 403)
    assert.equal((await call(o.body.raw.replace(/u=([^&]+)/, `u=${mate.id === who.id ? far.id : mate.id}`))).status, 403)
  }
  const old = await withTenant(A, () => SL.rawPath(link.id, far.id, { now: Date.now() - 7 * 3600_000 }))
  assert.equal((await call(old)).status, 401)
})

test('FSL-I-05 연 기록 — 사람마다 횟수, 보낸 사람은 세지 않음, 목록은 보낸 사람만, 다른 회사 사람은 팀에 들지 않는다', { skip: !db }, async () => {
  const { owner, mate, far, link } = await setup()
  const t = tokenOf(link)
  await call(`/share-links/t/${t}/open`, { method: 'POST', bearer: far })
  const me = await call(`/share-links/t/${t}/open`, { method: 'POST', bearer: owner })
  // the page renewing its addresses (again): not an open
  const renew = await call(`/share-links/t/${t}/open`, { method: 'POST', bearer: far, body: { again: true } })
  assert.equal(renew.status, 200, renew.text)
  assert.match(renew.body.raw, /\/raw\?u=/)
  assert.equal(me.body.mine, true)
  const v = await call(`/share-links/${link.id}/viewers`, { as: owner })
  assert.equal(v.status, 200, v.text)
  const by = Object.fromEntries(v.body.viewers.map((x) => [x.id, x]))
  assert.deepEqual(Object.keys(by).sort(), [mate.id, far.id].sort(), '보낸 사람은 없다')
  assert.equal(by[far.id].opens, 2)
  assert.equal(by[mate.id].opens, 1)
  assert.deepEqual([by[far.id].name, by[far.id].email], ['문태오', far.email])
  assert.ok(Date.parse(by[far.id].lastOpenedAt) >= Date.parse(by[far.id].firstOpenedAt))
  for (const who of [mate, far]) assert.equal((await call(`/share-links/${link.id}/viewers`, { as: who })).status, 404)
  // the menu shows them too
  const again = await call('/share-links', { method: 'POST', as: owner, body: { messageId: cast.pdf.id } })
  assert.equal(again.body.viewers.length, 2)
  // 문태오 (another company) joined nothing here
  assert.equal((await q('select count(*)::int as n from pro_team_members where tenant_id=$1 and user_id=$2', [A, far.id]))[0].n, 0)
  assert.equal((await q('select count(*)::int as n from users where tenant_id=$1 and id=$2', [A, far.id]))[0].n, 0)
})

test('FSL-I-06 끄기 — 보낸 사람만, 그 뒤로는 어디서도 404, 새 링크는 다른 값', { skip: !db }, async () => {
  const { owner, mate, far, link } = await setup()
  const t = tokenOf(link)
  const o = await call(`/share-links/t/${t}/open`, { method: 'POST', bearer: far })
  assert.equal((await call(`/share-links/${link.id}`, { method: 'DELETE', as: mate })).status, 404)
  const off = await call(`/share-links/${link.id}`, { method: 'DELETE', as: owner })
  assert.equal(off.status, 200, off.text)
  assert.equal((await call(`/share-links/${link.id}`, { method: 'DELETE', as: owner })).status, 200, '다시 꺼도 오류 아님')
  assert.equal((await call(`/share-links/t/${t}`)).status, 404)
  assert.equal((await call(`/share-links/t/${t}/open`, { method: 'POST', bearer: far })).status, 404)
  assert.equal((await call(o.body.raw)).status, 404, '받아 둔 서명 주소도')
  const fresh = await call('/share-links', { method: 'POST', as: owner, body: { messageId: cast.pdf.id } })
  assert.equal(fresh.body.created, true)
  assert.notEqual(fresh.body.url, link.url)
  assert.equal((await call(`/share-links/t/${t}`)).status, 404, '끈 링크는 다시 살아나지 않는다')
  assert.deepEqual(fresh.body.viewers, [])
  cast.link = fresh.body
})

test('FSL-I-07 30일이 지난 링크', { skip: !db }, async () => {
  const { owner, link } = await setup()
  await q(`update pro_share_links set expires_at = now() - interval '1 second' where id=$1`, [link.id])
  assert.equal((await call(`/share-links/t/${tokenOf(link)}`)).status, 404)
  const next = await call('/share-links', { method: 'POST', as: owner, body: { messageId: cast.pdf.id } })
  assert.equal(next.body.created, true)
  assert.notEqual(next.body.url, link.url)
  assert.ok((await q('select revoked_at from pro_share_links where id=$1', [link.id]))[0].revoked_at, '끝난 링크는 끈 것으로')
  cast.link = next.body
})

test('FSL-I-08 보낸 사람이 볼 수 없게 되면 — 팀에서 빠짐 · 카드 지움', { skip: !db }, async () => {
  const { owner, far, link } = await setup()
  const t = tokenOf(link)
  await q('delete from pro_team_members where tenant_id=$1 and user_id=$2', [A, owner.id])
  await q('insert into pro_team_removed(tenant_id,user_id) values ($1,$2) on conflict do nothing', [A, owner.id])
  assert.equal((await call(`/share-links/t/${t}`)).status, 404)
  assert.equal((await call(`/share-links/t/${t}/open`, { method: 'POST', bearer: far })).status, 404)
  await q('delete from pro_team_removed where tenant_id=$1 and user_id=$2', [A, owner.id])
  await q('insert into pro_team_members(tenant_id,user_id,added_by) values ($1,$2,$2) on conflict do nothing', [A, owner.id])
  assert.equal((await call(`/share-links/t/${t}`)).status, 200)
  // the card goes: the link with it
  const tmp = await card(owner, '임시 메모.txt', Buffer.from('곧 지울 메모'), 'text/plain')
  const l = (await call('/share-links', { method: 'POST', as: owner, body: { messageId: tmp.id } })).body
  await q('delete from pro_messages where id=$1', [tmp.id])
  assert.equal((await call(`/share-links/t/${tokenOf(l)}`)).status, 404)
  assert.equal((await q('select count(*)::int as n from pro_share_links where id=$1', [l.id]))[0].n, 0)
})

test('FSL-I-09 한도 — 1분에 20개', { skip: !db }, async () => {
  const busy = await person('윤가람', A)
  const cards = []
  for (let i = 0; i < 21; i++) cards.push(await card(busy, `자료-${i}.txt`, Buffer.from(`자료 ${i}`), 'text/plain'))
  const got = []
  for (const c of cards) got.push(await call('/share-links', { method: 'POST', as: busy, body: { messageId: c.id } }))
  assert.deepEqual(got.slice(0, 20).map((x) => x.status), Array(20).fill(200))
  assert.equal(got[20].status, 429, got[20].text)
  assert.equal(got[20].body.code, 'rate')
  assert.equal((await call('/share-links', { method: 'POST', as: busy, body: { messageId: cards[0].id } })).status, 200, '이미 있는 링크는 한도와 상관없다')
})

test('FSL-I-10 서버 두 대 — 끈 링크는 다른 대에서도 곧바로 404, 동시에 열면 횟수 2', { skip: !db }, async () => {
  const { owner, far, doc } = await setup()
  const two = await server()
  const l = (await call('/share-links', { method: 'POST', as: owner, body: { messageId: doc.id } })).body
  const t = tokenOf(l)
  const [x, y] = await Promise.all([call(`/share-links/t/${t}/open`, { method: 'POST', bearer: far }), call(`/share-links/t/${t}/open`, { method: 'POST', bearer: far, at: two })])
  assert.deepEqual([x.status, y.status], [200, 200])
  const before = (await q('select opens from pro_share_link_views where link_id=$1 and viewer_id=$2', [l.id, far.id]))[0].opens
  assert.equal(before, 2)
  assert.equal((await call(`/share-links/${l.id}`, { method: 'DELETE', as: owner })).status, 200)
  assert.equal((await call(x.body.raw, { at: two })).status, 404)
  assert.equal((await call(`/share-links/t/${t}`, { at: two })).status, 404)
})

test('FSL-I-11 종류 — SVG 는 내려받기만, 글은 글자로', { skip: !db }, async () => {
  const { owner, far, doc } = await setup()
  const svg = await card(owner, 'logo.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'image/svg+xml')
  const ls = (await call('/share-links', { method: 'POST', as: owner, body: { messageId: svg.id } })).body
  const o = await call(`/share-links/t/${tokenOf(ls)}/open`, { method: 'POST', bearer: far })
  assert.equal(o.body.mode, 'file')
  const r = await call(o.body.raw)
  assert.equal(r.headers.get('content-type'), 'application/octet-stream')
  assert.match(r.headers.get('content-disposition'), /^attachment;/)
  assert.match(r.headers.get('content-security-policy') || '', /sandbox/)
  const ld = (await call('/share-links', { method: 'POST', as: owner, body: { messageId: doc.id } })).body
  const od = await call(`/share-links/t/${tokenOf(ld)}/open`, { method: 'POST', bearer: far })
  assert.equal(od.body.mode, 'text')
  const rd = await call(od.body.raw)
  assert.equal(rd.headers.get('content-type'), 'text/plain; charset=utf-8')
  assert.equal(rd.bytes.toString('utf8'), '# 회의록\n\n- 납기 12. 23.\n')
})

test('FSL-I-12 링크 미리보기 — 링크 주소의 HTML 에는 파일에 관한 것이 없다', () => {
  const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
  assert.match(html, /<meta property="og:title" content="Process GPT Lite — 대화로 일하는 AI 업무 비서" \/>/)
  // one page for every address (the server never writes a link's file into it): nothing of the file can be in it
  assert.doesNotMatch(html, /견적서|share-links|\{\{/)
})

test('FSL-I-13 파일이 사라진 링크 — 열기 · 서명 주소 410', { skip: !db }, async () => {
  const { owner, far } = await setup()
  const c = await card(owner, '곧 사라질 사진.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'), 'image/png')
  const l = (await call('/share-links', { method: 'POST', as: owner, body: { messageId: c.id } })).body
  const o = await call(`/share-links/t/${tokenOf(l)}/open`, { method: 'POST', bearer: far })
  assert.equal(o.status, 200, o.text)
  const key = decodeURIComponent(new URL(c.content.url).pathname.split('/storage/v1/object/public/files/')[1])
  const { error } = await admin.storage.from('files').remove([key])
  assert.equal(error, null)
  const gone = await call(`/share-links/t/${tokenOf(l)}/open`, { method: 'POST', bearer: far })
  assert.equal(gone.status, 410, gone.text)
  assert.equal(gone.body.code, 'file-gone')
  assert.equal((await call(o.body.raw)).status, 410)
})

test('FSL-I-14 나이 확인 — 확인 전 428 · 만 14세 미만은 아무것도 남지 않음 · 확인하면 기록 · 처음 안내를 마친 사람은 묻지 않음', { skip: !db }, async () => {
  const { owner, mate, doc } = await setup()
  const young = await person('어린 손님', B, { team: false })
  const l = (await call('/share-links', { method: 'POST', as: owner, body: { messageId: doc.id } })).body
  const t = tokenOf(l)
  const views = async (u) => (await q('select count(*)::int as n from pro_share_link_views where link_id=$1 and viewer_id=$2', [l.id, u.id]))[0].n
  const year = async (u) => (await q('select birth_year from pro_profile where user_id=$1', [u.id]))[0]?.birth_year ?? null
  // not confirmed: asked, nothing recorded
  const a = await call(`/share-links/t/${t}/open`, { method: 'POST', bearer: young })
  assert.equal(a.status, 428, a.text)
  assert.equal(a.body.code, 'age')
  assert.equal(await views(young), 0)
  // under 14 (born after this year − 14): refused, nothing kept, still not recorded and still asked
  const now = new Date().getFullYear()
  const under = await call(`/share-links/t/${t}/age`, { method: 'POST', bearer: young, body: { year: now - 13 } })
  assert.equal(under.status, 403, under.text)
  assert.equal(under.body.code, 'under-age')
  assert.equal(await year(young), null)
  assert.equal((await call(`/share-links/t/${t}/open`, { method: 'POST', bearer: young })).status, 428)
  assert.equal(await views(young), 0)
  // a year that is no year: 400; without a sign-in: 401
  assert.equal((await call(`/share-links/t/${t}/age`, { method: 'POST', bearer: young, body: { year: 1800 } })).status, 400)
  assert.equal((await call(`/share-links/t/${t}/age`, { method: 'POST', body: { year: 1990 } })).status, 401)
  // confirmed (exactly this year − 14 is old enough by the onboarding's rule): opens and is recorded; asked no more
  assert.equal((await call(`/share-links/t/${t}/age`, { method: 'POST', bearer: young, body: { year: now - 14 } })).status, 200)
  assert.equal(await year(young), now - 14)
  const ok = await call(`/share-links/t/${t}/open`, { method: 'POST', bearer: young })
  assert.equal(ok.status, 200, ok.text)
  assert.equal(await views(young), 1)
  // the onboarding's birth date counts: 서도윤 was never asked
  const m = await call(`/share-links/t/${t}/open`, { method: 'POST', bearer: mate })
  assert.equal(m.status, 200, m.text)
  // a link turned off takes no year
  await call(`/share-links/${l.id}`, { method: 'DELETE', as: owner })
  const late = await person('늦은 손님', B, { team: false })
  assert.equal((await call(`/share-links/t/${t}/age`, { method: 'POST', bearer: late, body: { year: 1990 } })).status, 404)
  assert.equal(await year(late), null)
})
