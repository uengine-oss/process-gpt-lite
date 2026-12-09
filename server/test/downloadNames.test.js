// 브라우저 작업으로 받은 파일 · 오디오 내려받기도 원래 이름으로 (2026-12-09 휴대폰 녹화: NotebookLM 「슬라이드 · 팟캐스트」 작업에서 받은 PDF 카드가
// 브라우저가 붙인 「download.pdf」, 오디오는 재생기 ⋮ › 다운로드로 받으면 저장소 키 UUID 이름). 변경 openspec/changes/browser-download-names —
// 모델 · DB · 브라우저 없이:
//   BDN-U-01 내려받기를 누른 에이전트가 준 이름(file_name)과 사이트의 이름이 다르면 판정(모델)에게 묻고, 사이트 이름 쪽이 아니면 에이전트의 이름
//            + 바이트가 보여 주는 확장자(「download.pdf」 → 「… - 슬라이드 자료.pdf」, 이름 없이 온 오디오 → 「… - 오디오 오버뷰.m4a」)
//   BDN-U-02 판정이 사이트 이름 쪽(SITE_BAR 이상, 에이전트 이름보다 큼)이면 사이트 이름 그대로 · 망설이면(0.5 미만) 에이전트의 이름
//   BDN-U-03 판정이 오지 않으면 에이전트의 이름 · 에이전트가 이름을 주지 않았으면 예전대로(사이트 이름, 확장자 없는 이름은 페이지 제목) · 같은 이름이면
//            묻지 않음
//   BDN-U-04 확장자: 에이전트가 붙인 확장자가 그 파일의 것이면 한 번만, 제목 안의 점은 이름의 일부, 빗금은 폴더가 아님, 바이트가 모르는 형식이면 사이트
//            이름의 확장자
//   BDN-U-05 판정이 읽는 것: 작업 · 페이지 제목 · 누른 것 · 파일 형식과 크기 · 두 이름(데이터로) — 보기 두 개(site · agent), 영어 화면은 영어
//   BDN-U-06 같은 이름은 덮지 않고 「(2)」 · 「(3)」 — 한글을 모아 쓴 꼴(NFC)이 같으면 같은 이름, 길면 꼬리를 남기고 줄임
//   BDN-U-07 에이전트의 말은 그다음에 오는 파일 하나에만 · NAMED_MS(2분) 안에만 · 다음에 이름을 준 누름이 바꿈
//   BDN-U-08 브라우저 에이전트의 click 도구에 file_name(선택) — 필수 아님, 설명에 언제 주는지
//   BDN-U-10 카드 이름의 「 (2)」와 확장자는 좁은 화면에서도 남음(src/downloadPlan.js nameParts)
//   BDN-U-09 재생기 주소(src/downloadPlan.js mediaAddress): 저장소 주소는 ?download=<카드 이름>(재생기의 「다운로드」가 그 이름으로), 이 서버의 경로 ·
//            이미 download 가 있는 주소 · 이름 없는 카드는 그대로
import test from 'node:test'
import assert from 'node:assert/strict'

process.env.PRO_BROWSER_SWEEP = '0'
const DN = await import('../lib/downloadNames.js')
const { distinctName } = await import('../lib/fileNames.js')
const { titledName, TOOLS } = await import('../lib/browser.js')
const { withLang } = await import('../lib/lang.js')
const { mediaAddress } = await import('../../src/downloadPlan.js')

const PDF = Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\n%%EOF\n', 'latin1')
const M4A = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypM4A '), Buffer.alloc(24)])
const BLOB = Buffer.from('just some bytes with no signature')
const MEDIA = new Set(['pdf', 'm4a', 'mp3', 'mp4', 'png', 'jpg'])
const known = (e) => MEDIA.has(e)
const NOTE = '가나정밀 공정 개선 노트'
const named = (name, what = '다운로드') => ({ name, what, at: Date.now() })
// a judgment that answers as it is told, and remembers what it was asked
function judging(probabilities, { fail = false } = {}) {
  const asked = []
  const ask = async (q) => { asked.push(q); if (fail) throw new Error('took over 6000 ms'); return { probabilities, via: 'llm' } }
  return { ask, asked }
}
const base = { known, titled: titledName, goal: 'NotebookLM 에서 슬라이드와 오디오 오버뷰를 만들어 받아 온다', title: `${NOTE} - Gemini Notebook` }

test('BDN-U-01 사이트가 일반 이름을 주면 에이전트가 읽은 이름 + 바이트의 확장자 — 판정은 모델', async () => {
  const j = judging({ site: 0.04, agent: 0.96 })
  const pdf = await DN.nameDownload({ ...base, site: 'download.pdf', named: named(`${NOTE} - 슬라이드 자료`), data: PDF, ask: j.ask })
  assert.equal(pdf.name, `${NOTE} - 슬라이드 자료.pdf`)
  assert.equal(pdf.by, 'agent')
  assert.equal(pdf.judged.agent, 0.96)
  assert.equal(j.asked.length, 1)
  // NotebookLM's audio overview comes as 「download」 (no extension): the bytes say m4a
  const j2 = judging({ site: 0.1, agent: 0.9 })
  const audio = await DN.nameDownload({ ...base, site: 'download', named: named(`${NOTE} - 오디오 오버뷰`), data: M4A, ask: j2.ask })
  assert.equal(audio.name, `${NOTE} - 오디오 오버뷰.m4a`)
  assert.equal(j2.asked.length, 1)
})

test('BDN-U-02 판정이 사이트 이름 쪽이면 그대로 — 망설이는 판정(0.5 미만)은 에이전트의 이름', async () => {
  const site = '가나정밀_공정개선_회의록_v3.pdf'
  const keep = await DN.nameDownload({ ...base, site, named: named(`${NOTE} - 회의록`), data: PDF, ask: judging({ site: 0.88, agent: 0.12 }).ask })
  assert.equal(keep.name, site)
  assert.equal(keep.by, 'site')
  assert.equal(keep.judged.site, 0.88)
  // (an LLM pick gives the chosen key its confidence and the other 0 — lib/judge.js spread)
  const unsure = await DN.nameDownload({ ...base, site, named: named(`${NOTE} - 회의록`), data: PDF, ask: judging({ site: 0.4, agent: 0 }).ask })
  assert.equal(unsure.name, `${NOTE} - 회의록.pdf`)
  assert.equal(unsure.by, 'agent')
  // (at the bar but not above the agent's: not the site's)
  const tie = await DN.nameDownload({ ...base, site, named: named(`${NOTE} - 회의록`), data: PDF, ask: judging({ site: 0.5, agent: 0.5 }).ask })
  assert.equal(tie.by, 'agent')
})

test('BDN-U-03 판정이 오지 않으면 에이전트의 이름 · 이름을 주지 않은 누름은 예전대로 · 같은 이름은 묻지 않음', async () => {
  const none = await DN.nameDownload({ ...base, site: 'download.pdf', named: named(`${NOTE} - 슬라이드 자료`), data: PDF, ask: judging({}, { fail: true }).ask })
  assert.equal(none.name, `${NOTE} - 슬라이드 자료.pdf`)
  assert.equal(none.by, 'agent')
  assert.match(none.judged.error, /took over/)
  // a press that named nothing: the site's name; a name with no extension gets the page's title (titledName) and the bytes' extension
  const j = judging({ agent: 1 })
  assert.deepEqual(await DN.nameDownload({ ...base, site: 'download.pdf', named: null, data: PDF, ask: j.ask }), { name: 'download.pdf', by: 'site' })
  assert.equal((await DN.nameDownload({ ...base, site: 'download', named: null, data: M4A, ask: j.ask })).name, `${NOTE} - Gemini Notebook.m4a`)
  assert.equal((await DN.nameDownload({ ...base, site: 'download', named: { name: '   ' }, data: M4A, ask: j.ask })).name, `${NOTE} - Gemini Notebook.m4a`)
  // the agent read the very name the site gives (Hangul composed or not): nothing to ask
  const same = `${NOTE} - 슬라이드 자료.pdf`
  assert.equal((await DN.nameDownload({ ...base, site: same.normalize('NFD'), named: named(`${NOTE} - 슬라이드 자료`), data: PDF, ask: j.ask })).by, 'site')
  assert.equal(j.asked.length, 0)
})

test('BDN-U-04 확장자 — 그 파일의 확장자는 한 번만, 제목의 점은 이름, 빗금은 폴더가 아님, 모르는 바이트는 사이트 이름의 확장자', () => {
  assert.equal(DN.agentName(`${NOTE} - 슬라이드 자료.pdf`, 'pdf'), `${NOTE} - 슬라이드 자료.pdf`)
  assert.equal(DN.agentName(`${NOTE} - 슬라이드 자료.PDF`, 'pdf'), `${NOTE} - 슬라이드 자료.pdf`)
  assert.equal(DN.agentName('공정 보고서 v1.2', 'pdf'), '공정 보고서 v1.2.pdf')
  assert.equal(DN.agentName('공정 / 품질 노트 - 슬라이드', 'pdf'), '공정 품질 노트 - 슬라이드.pdf')
  assert.equal(DN.agentName('a:b*c?"d"<e>|f', 'pdf'), 'a_b_c__d__e__f.pdf')
  assert.equal(DN.agentName('', 'pdf'), '')
  // a long name: cut, the extension kept
  const long = DN.agentName('가'.repeat(400), 'm4a')
  assert.ok(long.endsWith('.m4a') && long.length <= 160, long.length)
})

test('BDN-U-04b 바이트가 모르는 형식이면 사이트 이름의 확장자, 둘 다 없으면 확장자 없이', async () => {
  const j = judging({ agent: 0.9 })
  assert.equal((await DN.nameDownload({ ...base, site: 'download.csv', named: named(`${NOTE} - 표`), data: BLOB, ask: j.ask })).name, `${NOTE} - 표.csv`)
  assert.equal((await DN.nameDownload({ ...base, site: 'download', named: named(`${NOTE} - 메모`), data: BLOB, ask: j.ask })).name, `${NOTE} - 메모`)
})

test('BDN-U-05 판정이 읽는 것 — 작업 · 페이지 · 누른 것 · 형식 · 크기 · 두 이름, 보기 site · agent, 영어 화면은 영어', async () => {
  const j = judging({ agent: 1 })
  await DN.nameDownload({ ...base, site: 'download.pdf', named: named(`${NOTE} - 슬라이드 자료`, '다운로드'), data: PDF, ask: j.ask })
  const [q] = j.asked
  assert.deepEqual(q.options.map((o) => o.key), ['site', 'agent'])
  assert.match(q.options[0].label, /"download\.pdf"/)
  assert.match(q.options[1].label, new RegExp(`"${NOTE} - 슬라이드 자료\\.pdf"`))
  for (const want of [`작업: ${base.goal}`, `페이지 제목: "${base.title}"`, '내려받으려고 누른 것: "다운로드"', '받은 파일: pdf', '사이트가 준 이름: "download.pdf"', `에이전트가 화면에서 읽은 이름: "${NOTE} - 슬라이드 자료.pdf"`]) {
    assert.ok(q.state.includes(want), `${want}\n— ${q.state}`)
  }
  assert.match(q.question, /어느 이름이 그 파일을 말해 주는가/)
  assert.equal(q.timeoutMs, DN.JUDGE_MS)
  await withLang('en', async () => {
    const e = judging({ agent: 1 })
    await DN.nameDownload({ ...base, site: 'download.pdf', named: named('Gana notes - Slide deck', 'Download'), data: PDF, ask: e.ask })
    assert.match(e.asked[0].state, /The name the site gave: "download\.pdf"/)
    assert.match(e.asked[0].question, /Which name says what this file is\?/)
  })
})

test('BDN-U-06 같은 이름은 덮지 않고 「(2)」 · 「(3)」 — NFC 로 같은 이름, 긴 이름은 꼬리를 남김', () => {
  const n = `${NOTE} - 슬라이드 자료.pdf`
  assert.equal(distinctName(n, []), n)
  assert.equal(distinctName(n, ['다른 파일.pdf']), n)
  assert.equal(distinctName(n, [n]), `${NOTE} - 슬라이드 자료 (2).pdf`)
  assert.equal(distinctName(n, [n.normalize('NFD'), `${NOTE} - 슬라이드 자료 (2).pdf`]), `${NOTE} - 슬라이드 자료 (3).pdf`)
  assert.equal(distinctName('download', ['download']), 'download (2)')
  assert.equal(distinctName('', []), 'file')
  const long = `${'가'.repeat(158)}.pdf`
  const two = distinctName(long, [distinctName(long, [])])
  assert.ok(two.endsWith(' (2).pdf') && two.length <= 160, `${two.length} ${two.slice(-12)}`)
})

test('BDN-U-07 에이전트의 말은 다음에 오는 파일 하나에만 · 2분 안에만 · 이름을 준 다음 누름이 바꿈', () => {
  const task = {}
  const t0 = 1_000_000
  DN.declare(task, `  ${NOTE} - 슬라이드 자료 `, { what: '다운로드', now: t0 })
  assert.deepEqual(DN.take(task, t0 + 1500), { name: `${NOTE} - 슬라이드 자료`, what: '다운로드', at: t0 })
  assert.equal(DN.take(task, t0 + 1600), null)
  DN.declare(task, 'a', { now: t0 })
  assert.equal(DN.take(task, t0 + DN.NAMED_MS + 1), null)
  DN.declare(task, 'b', { now: t0 })
  DN.declare(task, 'c', { now: t0 + 10 })
  assert.equal(DN.take(task, t0 + 20).name, 'c')
  DN.declare(task, '', { now: t0 })
  assert.equal(DN.take(task, t0), null)
  assert.equal(DN.take(null), null)
})

test('BDN-U-08 click 도구의 file_name — 선택, 내려받는 누름에만', () => {
  const click = TOOLS.find((t) => t.function.name === 'click').function
  assert.equal(click.parameters.properties.file_name.type, 'string')
  assert.match(click.parameters.properties.file_name.description, /Only when this press downloads a file/)
  assert.deepEqual(click.parameters.required, ['i'])
})

test('BDN-U-09 재생기 주소 — 저장소는 ?download=<카드 이름>, 다른 주소 · 이름 없는 카드는 그대로', () => {
  const store = 'http://127.0.0.1:54321/storage/v1/object/public/files/pgpt-pro/7d3f0a52-0c1e-4c6b-9f5e-1a2b3c4d5e6f/att/0b9c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d.m4a'
  const name = `${NOTE} - 오디오 오버뷰.m4a`
  const u = new URL(mediaAddress(store, name, 'audio/mp4'))
  assert.equal(u.searchParams.get('download'), name)
  assert.equal(`${u.origin}${u.pathname}`, store)
  // (a name without the extension gets the address's: what is saved)
  assert.equal(new URL(mediaAddress(store, `${NOTE} - 오디오 오버뷰`, 'audio/mp4')).searchParams.get('download'), name)
  // a signed storage address keeps its token
  const signed = 'http://127.0.0.1:54321/storage/v1/object/sign/files/a/b.mp4?token=abc'
  const s = new URL(mediaAddress(signed, '시연.mp4'))
  assert.equal(s.searchParams.get('token'), 'abc')
  assert.equal(s.searchParams.get('download'), '시연.mp4')
  // this server's routes name the file themselves; an address that already says; no name; nothing
  const route = '/api/team/shares/0b9c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d/raw?u=x&exp=1&inline=1&sig=y'
  assert.equal(mediaAddress(route, name), route)
  assert.equal(mediaAddress(`${store}?download=a.m4a`, name), `${store}?download=a.m4a`)
  assert.equal(mediaAddress(store, ''), store)
  assert.equal(mediaAddress('', name), '')
})

test('BDN-U-10 카드 이름의 「 (2)」와 확장자는 좁은 화면에서도 남는다 — 이름의 꼴로만 나눔', async () => {
  const { nameParts } = await import('../../src/downloadPlan.js')
  assert.deepEqual(nameParts(`${NOTE} - 슬라이드 자료 (2).pdf`), [`${NOTE} - 슬라이드 자료`, ' (2).pdf'])
  assert.deepEqual(nameParts('download (2)'), ['download', ' (2)'])
  // no 「 (n)」: one part (the card's badge says the kind)
  assert.deepEqual(nameParts(`${NOTE} - 오디오 오버뷰.m4a`), [`${NOTE} - 오디오 오버뷰.m4a`, ''])
  assert.deepEqual(nameParts('공정 보고서 v1.2'), ['공정 보고서 v1.2', ''])
  assert.deepEqual(nameParts('메모 (초안).docx'), ['메모 (초안).docx', ''])
  assert.deepEqual(nameParts(' (2).pdf'), [' (2).pdf', ''])
  assert.deepEqual(nameParts(''), ['', ''])
  assert.deepEqual(nameParts(undefined), ['', ''])
  // (the parts are the name: nothing added, nothing lost)
  for (const n of [`${NOTE} - 슬라이드 자료 (12).pdf`, 'a.b.c.docx', 'download']) assert.equal(nameParts(n).join(''), n)
})
