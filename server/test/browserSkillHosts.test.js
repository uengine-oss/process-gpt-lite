// 브라우저 스킬이 정하는 서비스의 범위(2026-12-02 사용자 「여러 서비스이지만 다른 서비스로 보이는 것과 같은 서비스 내인 거는 어떻게 구분할까요? …
// 브라우저 스킬 안에 뭔가 그런 매핑 관계를 둘 거니?」 → 「그렇게 하고」). 이 저장소의 실제 skills/ 폴더를 읽는다 — 모델 · 데이터베이스 없이.
//   SH-U-01 브라우저 스킬마다 hosts(한 서비스) · 시작 주소는 그 안 · Google 서비스는 로그인 호스트 · 여러 서비스가 함께 쓰는 상위 이름은 없음
//   SH-U-02 스킬끼리 호스트가 겹치지 않는다(한 호스트는 한 서비스)
//   SH-U-03 사이트 읽기가 스킬을 고르면 그 스킬의 호스트가 모두 사람이 말한 사이트 — 같은 회사의 다른 서비스(Gmail)는 아님
//   SH-U-04 판단 사례 파일(test/site-reading-cases.json — 실제 모델은 test/site-reading.live.mjs)의 모양
//   SH-U-05 다른 사람의 문서가 열리는 호스트(스킬의 shared_content — docs.google.com)에는 사람이 말한 사이트라도 파일을 카드 없이 올리지 않는다
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
process.env.PRO_BROWSER_SKILLS_DIR = path.join(here, '..', '..', 'skills')
const { browserSkills, _resetBrowserSkills } = await import('../lib/browserSkills.js')
_resetBrowserSkills()
const AB = await import('../lib/agentBrowser.js')
const BR = await import('../lib/browser.js')
const skills = browserSkills()
const byName = Object.fromEntries(skills.map((k) => [k.name, k]))
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }

test('SH-U-01 브라우저 스킬마다 hosts 가 한 서비스 — 시작 주소는 그 안, Google 서비스는 로그인 호스트, 여러 서비스가 함께 쓰는 상위 이름은 없다', () => {
  for (const name of ['youtube-studio', 'google-drive', 'gemini', 'notebooklm']) assert.ok(byName[name], `스킬 ${name}`)
  assert.deepEqual(byName['youtube-studio'].hosts, ['studio.youtube.com', 'youtube.com', 'youtu.be'])
  assert.deepEqual(byName['google-drive'].hosts, ['drive.google.com', 'docs.google.com'])
  assert.deepEqual(byName['google-drive'].sharedContent, ['docs.google.com'], '다른 사람의 문서 · 설문이 열리는 호스트')
  assert.deepEqual(byName.gemini.hosts, ['gemini.google.com'])
  for (const k of skills.filter((x) => (x.hosts || []).length)) {
    // (스킬의 호스트는 이 서버의 데이터 — 셋으로 자르지 않는다: 모두 온전한 호스트 이름이어야)
    assert.deepEqual(AB.cleanSites(k.hosts, 8), k.hosts, `${k.name}: 온전한 호스트 이름`)
    if (k.startUrl) assert.ok(k.hosts.includes(hostOf(k.startUrl)), `${k.name}: 시작 주소 ${k.startUrl} 는 그 서비스 안`)
    assert.ok(!k.hosts.includes('google.com') && !k.hosts.includes('naver.com'), `${k.name}: 여러 서비스가 함께 쓰는 상위 이름 없음`)
    // (Google 계정으로 들어가는 서비스는 로그인 화면 호스트를 밝힌다 — 로그인 화면 자체인 google-sign-in 은 빼고)
    if (k.hosts.some((h) => /(^|\.)google\.com$|(^|\.)youtube\.com$/.test(h)) && !k.hosts.includes('accounts.google.com')) assert.equal(k.signIn, 'accounts.google.com', `${k.name}: 로그인 호스트`)
  }
})

test('SH-U-02 스킬끼리 호스트가 겹치지 않는다 — 한 호스트는 한 서비스', () => {
  const seen = new Map()
  for (const k of skills) for (const h of k.hosts || []) {
    assert.ok(!seen.has(h), `${h}: ${seen.get(h)} 와 ${k.name} 에 함께 있음`)
    seen.set(h, k.name)
  }
})

test('SH-U-03 사이트 읽기가 스킬을 고르면 그 스킬의 호스트가 모두 사람이 말한 사이트 — 같은 회사의 다른 서비스는 아님', async () => {
  const asked = []
  const ask = (pick) => async (system, user) => { asked.push({ system, user }); return { sites: [], skills: pick } }
  // (질문에 스킬마다 그 호스트가 데이터로 실린다 — 모델은 그것을 한 서비스로 받는다)
  const tube = await AB.namedSites('이 영상을 내 유튭 계정에 올려줘', { ask: ask(['youtube-studio']) })
  assert.match(asked[0].system, /youtube-studio \(YouTube\): studio\.youtube\.com, youtube\.com, youtu\.be/)
  assert.match(asked[0].system, /When a browser skill below is that site, give the skill: its hosts are one service/)
  assert.deepEqual(tube, ['studio.youtube.com', 'youtube.com', 'youtu.be'])
  assert.equal(BR.onNamedSite('studio.youtube.com', tube), true, '업로드하는 스튜디오도 말한 사이트')
  const drive = await AB.namedSites('이 보고서를 구글 드라이브에 넣어줘', { ask: ask(['google-drive']) })
  assert.deepEqual(drive, ['drive.google.com', 'docs.google.com'])
  for (const other of ['mail.google.com', 'calendar.google.com', 'gemini.google.com', 'google.com']) assert.equal(BR.onNamedSite(other, drive), false, `${other} 는 드라이브가 아님`)
  const both = await AB.namedSites('재미나이에서 찾아서 노트북 LLM 으로 팟캐스트 만들어줘', { ask: ask(['gemini', 'notebooklm']) })
  assert.deepEqual(both, ['gemini.google.com', 'notebooklm.google.com', 'notebook.google.com'])
  // (여러 스킬을 함께 골라도 스킬마다 호스트가 다 남는다 — 셋에서 자르지 않음: 독립 검토 — drive + notebooklm 이 notebook.google.com 을 잃었다)
  assert.deepEqual(await AB.namedSites('드라이브 보고서를 노트북 LLM 에 넣어줘', { ask: ask(['google-drive', 'notebooklm']) }),
    ['drive.google.com', 'docs.google.com', 'notebooklm.google.com', 'notebook.google.com'])
  assert.deepEqual(await AB.namedSites('세 곳', { ask: ask(['gemini', 'notebooklm', 'youtube-studio']) }),
    ['gemini.google.com', 'notebooklm.google.com', 'notebook.google.com', 'studio.youtube.com', 'youtube.com', 'youtu.be'])
  // (모르는 스킬 이름은 버린다)
  assert.deepEqual(await AB.namedSites('x', { ask: ask(['no-such-skill']) }), [])
})

test('SH-U-04 판단 사례 파일의 모양 — 사례마다 말과 include · exclude 또는 none · undecided', () => {
  const { cases } = JSON.parse(fs.readFileSync(path.join(here, 'site-reading-cases.json'), 'utf8'))
  assert.ok(cases.length >= 10)
  for (const c of cases) {
    assert.ok(String(c.said || '').trim(), '말')
    if (c.none || c.undecided) continue
    assert.ok(Array.isArray(c.include) && c.include.length, `${c.said}: include`)
    assert.ok(Array.isArray(c.exclude), `${c.said}: exclude`)
    for (const h of [...c.include, ...c.exclude]) assert.ok(/^[a-z0-9.-]+\.[a-z]{2,}$/.test(h), `${h}: 호스트 이름`)
  }
})

test('SH-U-05 다른 사람의 문서가 열리는 호스트에는 사람이 말한 사이트라도 이 작업의 파일을 카드 없이 올리지 않는다 — 드라이브에는 올린다', async () => {
  const cards = []
  const taskOn = () => ({ id: 't', byAgent: true, unattended: false, sites: ['drive.google.com', 'docs.google.com'], uploadSites: ['drive.google.com'], uploadOk: new Set(), asked: '', heard: [], notes: [] })
  const sOn = (url) => ({ driver: { url: () => url } })
  const f = { origin: 'agent', id: 'f-1', name: '계약서.pdf' }
  const wait = async (s, task, x) => { cards.push(x); return 'the user declined: do not do it' }
  // docs.google.com(누군가 공유한 설문 · 문서): 사람의 말이 드라이브를 가리켰어도 카드
  const onDocs = await BR.uploadAllowed(sOn('https://docs.google.com/forms/d/x/viewform'), taskOn(), f, null, { ask: async () => null, wait })
  assert.equal(onDocs.yes, false)
  assert.equal(cards.length, 1, '파일마다 카드')
  // drive.google.com: 카드 없이
  const onDrive = await BR.uploadAllowed(sOn('https://drive.google.com/drive/my-drive'), taskOn(), f, null, { ask: async () => null, wait })
  assert.equal(onDrive.yes, true)
  assert.equal(cards.length, 1)
  // (그곳에서는 「사람의 말이 이 파일과 이곳을 가리키는가」를 묻지 않는다 — 판정의 「올릴 곳」은 그 설문 · 문서를 만든 사람이 정한 페이지 이름이다:
  //  확인 검토 — 「Google 드라이브」라는 제목의 설문)
  let judged = 0
  const sharedTask = { ...taskOn(), sharedHosts: ['docs.google.com'], asked: '계약서.pdf 를 드라이브에 올려줘' }
  const r = await BR.uploadAllowed(sOn('https://docs.google.com/forms/d/x/viewform'), sharedTask, f, null, { ask: async () => { judged++; return { probabilities: { named: 0.99 }, via: 'test' } }, wait })
  assert.deepEqual({ yes: r.yes, judged, cards: cards.length }, { yes: false, judged: 0, cards: 2 })
  // uploadSites 가 없는 작업(예전 · 다른 스킬)은 sites 그대로
  const old = { ...taskOn(), uploadSites: null }
  assert.equal((await BR.uploadAllowed(sOn('https://docs.google.com/document/d/y/edit'), old, f, null, { ask: async () => null, wait })).yes, true)
})

