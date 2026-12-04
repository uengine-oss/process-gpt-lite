// 휴대폰 녹화(2026-12-04, 작업 보드 M-1204-13) — 받은 메일 카드의 「답장」 시트가 열리자 초안이 바로 들어왔는데, 본문에 `[…]` 꼴의
// 대괄호 빈 칸이 잔뜩 남아 사람이 손으로 채우게 되어 있었다: 「나보고 채우라고 이렇게 지금 놨는데 이건 의미가 없고 … A2 UI
// 기능을 우리가 만들어놨는데 이걸로 내가 답해야 될 것들을 UI를 만들어서 답을 하거나 그냥 음성으로 … 그런 다음에 이 답장이 만들어져야 되지」.
// 고친 뒤: 사람이 정할 것이 있으면 초안보다 먼저 그 질문을 작은 A2UI 화면으로 묻는다(고르기 · 체크 · 숫자 · 더 적을 말), 「말로 답하기」로 한 번에
// 말하면 그 말이 칸에 채워져 보이고, 「답장 쓰기」를 눌러야 그 답으로 초안을 쓴다. 물을 것이 없으면 예전처럼 바로 초안.
//   F-MQ-01 휴대폰: 답장 카드 → 질문 화면(초안 칸 없음) — 아무것도 보내지 않음
//   F-MQ-02 휴대폰: 화면에서 골라 「답장 쓰기」 → 그 답으로 쓴 초안 · 「정한 대로 썼어요」 → 「답 고치기」로 바꾸면 새 초안
//   F-MQ-03 휴대폰: 「말로 답하기」 마이크 → 말함 → 마이크를 끄면 칸에 채워짐 → 「답장 쓰기」
//   F-MQ-04 넓은 화면(1280): 같은 질문 화면이 시트 너비로, 시트를 닫았다 열어도 같은 질문(모델을 다시 부르지 않음)
//   F-MQ-05 물을 것이 없는 메일: 예전처럼 바로 초안 · 「묻지 말고 쓰기」는 빈 칸이 남은 초안
// 이 묶음의 서버는 PRO_LLM_BASE_URL 을 이 파일이 띄우는 가짜 모델(http://127.0.0.1:<RT_FAKE_LLM_PORT, 기본 59998>/v1)로 띄운다(F-ML 과 같은
// 포트 — 함께 돌리지 않는다). 가짜 모델은 받은 프롬프트(스킬 mail-reply 의 plan · draft · speech)에 따라 정해진 답을 준다. 메일함은 데모
// 메일함(실제로 보내지 않음), 메일 · 사람 · 회사는 지어낸 것이다(노스윈드 교육센터 김하늘). 브라우저의 음성 인식은 addInitScript 의 가짜.
import http from 'node:http'
import { test, expect } from '../../lib/fixtures.js'

const PHONE = { width: 390, height: 844 }
const WIDE = { width: 1280, height: 800 }
const PORT = Number(process.env.RT_FAKE_LLM_PORT || 59998)
test.describe.configure({ mode: 'serial' })

const ASK_MAIL = {
  sender: '김하늘 <haneul.kim@northwind.example>',
  subject: '[워크숍 문의] 교육장 준비 사항 확인 요청',
  body: '홍길동 님, 안녕하세요. 노스윈드 교육센터 김하늘입니다.\n다음 달 워크숍을 준비하려고 몇 가지 여쭙니다.\n\n1) 준비할 장비: [빔프로젝터 / 무선 마이크 / 화이트보드] 중 필요한 것\n2) 실습 PC: [개인 노트북 지참 / 교육장 PC]\n3) 참석 인원\n\n12월 10일까지 회신 부탁드립니다.\n김하늘 드림',
}
const PLAIN_MAIL = { sender: ASK_MAIL.sender, subject: '자료 잘 받았습니다', body: '홍길동 님, 보내 주신 교재 잘 받았습니다. 감사합니다.\n김하늘 드림' }
const ASK = { ask: { intro: '워크숍 준비를 위해 필요한 것을 정해 주세요.', questions: [
  { label: '준비할 장비', type: 'multi', options: ['빔프로젝터', '무선 마이크', '화이트보드'] },
  { label: '실습 PC', type: 'choice', options: ['개인 노트북 지참', '교육장 PC'], required: true },
  { label: '참석 인원', type: 'number' },
] } }
const PLAIN = { subject: 'Re: 자료 잘 받았습니다', body: '김하늘 님, 안녕하세요.\n\n잘 받으셨다니 다행입니다. 실습 때 뵙겠습니다.\n\n홍길동 드림' }
const BLANKS = { subject: `Re: ${ASK_MAIL.subject}`, body: '김하늘 님, 안녕하세요.\n\n1) 준비할 장비: [필요 장비]\n2) 실습 PC: [개인 노트북 지참 / 교육장 PC]\n3) 참석 인원: [인원]\n\n홍길동 드림' }
// the draft the fake writes from the person's answers (what the draft prompt was given)
const fromAnswers = (d) => ({ subject: `Re: ${ASK_MAIL.subject}`,
  body: `김하늘 님, 안녕하세요.\n\n문의하신 준비 사항을 아래와 같이 회신드립니다.\n${String(d.answers || '').split('\n').filter(Boolean).map((l) => `- ${l}`).join('\n')}${d.note ? `\n\n${d.note}` : ''}\n\n홍길동 드림` })
const SPOKEN = '빔프로젝터랑 무선 마이크 필요하고요, 실습은 교육장 피시로, 열두 명 갑니다. 교재는 다음 주에 보낸다고 해 주세요.'

let fake
const seen = [] // what the fake model was asked: plan · draft · speech
test.beforeAll(async () => {
  fake = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      let body = {}
      try { body = JSON.parse(raw) } catch { /* not json */ }
      res.writeHead(200, { 'content-type': 'application/json' })
      const ok = (content) => res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(content) }, finish_reason: 'stop' }] }))
      // first-token readings (the screen's secret check: A = 「아니요 — 업무 내용만」; the mail's other judges read the same)
      if (body.max_tokens === 1 && body.logprobs) {
        return res.end(JSON.stringify({ choices: [{ message: { content: 'A' }, logprobs: { content: [{ token: 'A', top_logprobs: [{ token: 'A', logprob: Math.log(0.95) }, { token: 'B', logprob: Math.log(0.05) }] }] } }] }))
      }
      const system = String(body.messages?.[0]?.content || '')
      let user = {}
      try { user = JSON.parse(body.messages?.[1]?.content || '{}') } catch { /* not ours */ }
      if (system.includes('only the person can give')) { seen.push({ kind: 'plan', user }); return ok(String(user.mail?.subject || '').includes('[워크숍 문의]') ? ASK : PLAIN) }
      if (system.startsWith('A person answers')) {
        seen.push({ kind: 'speech', user })
        return ok({ values: { q1: ['빔프로젝터', '무선 마이크'], q2: ['교육장 PC'], q3: 12 }, note: '교재는 다음 주에 보내 드린다고 써 주세요.' })
      }
      if (system.startsWith('You write the reply e-mail')) { seen.push({ kind: 'draft', user }); return ok(user.decided && !user.decided.skipped ? fromAnswers(user.decided) : BLANKS) }
      return ok({})
    })
  })
  await new Promise((ok, no) => fake.once('error', no).listen(PORT, '127.0.0.1', ok))
})
test.afterAll(async () => { await new Promise((ok) => fake?.close(ok)) })

// the browser's speech recognition, replaced (as voice-dictation.spec.js): __sr.say(text, final) — a result to the session listening now
function fakeSpeech() {
  if (window.top !== window) return
  const ctl = { made: [] }
  class FakeRecognition {
    constructor() { this.results = []; this.running = false; ctl.made.push(this) }
    start() { this.running = true; setTimeout(() => { if (this.running) this.onstart?.(new Event('start')) }, 20) }
    stop() { setTimeout(() => this._end(), 40) }
    abort() { if (this.running) { this.running = false; setTimeout(() => this.onend?.(new Event('end')), 0) } }
    _end() { if (!this.running) return; this.running = false; this.onend?.(new Event('end')) }
  }
  ctl.say = (transcript, final = false) => {
    const r = ctl.made.filter((x) => x.running).at(-1)
    if (!r) return false
    r.results.push(Object.assign([{ transcript, confidence: 0.9 }], { isFinal: final }))
    r.onresult?.({ results: r.results, resultIndex: r.results.length - 1 })
    return true
  }
  ctl.listening = () => ctl.made.some((r) => r.running)
  window.__sr = ctl
  window.SpeechRecognition = FakeRecognition
  window.webkitSpeechRecognition = FakeRecognition
}

async function mailCard(pageAs, db, area, { mail = ASK_MAIL, viewport = PHONE, speech = false, text = '워크숍 준비 문의에 회신' } = {}) {
  const page = await pageAs(area, { viewport })
  if (speech) await page.addInitScript(fakeSpeech)
  const u = page.user
  await db.clearMain(u.id)
  const mailId = `demo-mq-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  await db.q(`insert into pro_mail_accounts(user_id, provider, address) values ($1,'demo',$2) on conflict (user_id) do update set provider='demo', address=$2`, [u.id, u.email])
  await db.q('insert into pro_demo_mail(user_id, mail_id, sender, subject, body) values ($1,$2,$3,$4,$5)', [u.id, mailId, mail.sender, mail.subject, mail.body])
  await db.q('delete from pro_actions where user_id=$1', [u.id])
  const [a] = await db.q(`insert into pro_actions(user_id, verb, text, prompt, source) values ($1,'Reply',$2,'',$3) returning *`,
    [u.id, text, { mail_id: mailId, from: mail.sender, subject: mail.subject }])
  const drafts = []
  page.on('request', (r) => { if (r.url().endsWith(`/api/actions/${a.id}/reply-draft`)) drafts.push(r.postDataJSON?.() || null) })
  await page.goto('/chat')
  // a phone shows Home behind its 홈 tab; a wide screen has Home beside the chat (no tabs)
  if (viewport.width <= 760) await page.locator('.seg button').filter({ hasText: '홈' }).click()
  const card = page.locator('[data-test="action-card"]').filter({ hasText: text })
  await expect(card).toBeVisible()
  return { page, u, a, card, drafts }
}
const settled = (loc) => loc.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).filter((x) => x.effect?.getComputedTiming?.().iterations !== Infinity).map((x) => x.finished.catch(() => {}))))
const cleanup = async (db, u) => {
  await db.q('delete from pro_actions where user_id=$1', [u.id])
  await db.q('delete from pro_demo_mail where user_id=$1', [u.id])
  await db.q('delete from pro_mail_accounts where user_id=$1', [u.id])
}
const shot = async (page, name, loc = null) => { await (loc || page).screenshot({ path: test.info().outputPath(`${name}.png`) }) }
// the screen inside the sheet, ready
async function askScreen(sheet) {
  const ask = sheet.locator('[data-test="mail-ask"]')
  await expect(ask).toBeVisible()
  const ui = ask.locator('[data-test="a2ui-step"]')
  await expect(ui).toHaveAttribute('data-state', 'ready', { timeout: 20_000 })
  return { ask, ui }
}

test.describe('답장 전에 사람이 정할 것을 먼저 묻는다 — A2UI 화면 · 말로 답하기', () => {
  test('F-MQ-01 휴대폰: 답장 카드를 열면 빈 칸이 박힌 초안 대신 질문 화면이 열리고, 아무것도 보내지 않는다', async ({ pageAs, db }) => {
    const { page, u, a, card } = await mailCard(pageAs, db, 'mq-open')
    await card.click()
    const sheet = page.locator('[data-test="mail-sheet"]')
    await expect(sheet.locator('[data-test="mail-text"]')).toContainText('실습 PC')
    const { ask, ui } = await askScreen(sheet)
    await expect(ask.locator('[data-test="mail-ask-lead"]')).toContainText('답장 전에 정해 주세요')
    await expect(ui).toContainText('워크숍 준비를 위해 필요한 것을 정해 주세요.')
    await expect(ui.getByText('교육장 PC', { exact: true })).toBeVisible()
    await expect(ui.getByLabel('빔프로젝터')).not.toBeChecked()
    await expect(ui.getByLabel('참석 인원')).toBeVisible()
    await expect(ui.getByRole('button', { name: '답장 쓰기' })).toBeDisabled()
    await expect(ui.getByRole('button', { name: '묻지 말고 쓰기' })).toBeEnabled()
    // no draft with blanks: no body box, no send
    await expect(sheet.locator('[data-test="mail-body"]')).toHaveCount(0)
    await expect(sheet.locator('[data-test="mail-send"]')).toHaveCount(0)
    await expect(ask.locator('[data-test="mail-ask-say"]')).toBeVisible()
    await ask.scrollIntoViewIfNeeded()
    await settled(sheet)
    await shot(page, 'f-mq-01')
    const [row] = await db.q('select status, source from pro_actions where id=$1', [a.id])
    expect(row.status).toBe('open')
    expect(row.source.reply).toBeUndefined()
    expect(row.source.reply_ask.questions.map((q) => q.label)).toEqual(['준비할 장비', '실습 PC', '참석 인원'])
    await cleanup(db, u)
  })

  test('F-MQ-02 휴대폰: 화면에서 고르고 「답장 쓰기」 → 그 답으로 쓴 초안 · 「답 고치기」로 바꾸면 새 초안', async ({ pageAs, db }) => {
    const { page, u, a, card, drafts } = await mailCard(pageAs, db, 'mq-pick')
    await card.click()
    const sheet = page.locator('[data-test="mail-sheet"]')
    const { ui } = await askScreen(sheet)
    await ui.getByLabel('빔프로젝터').check()
    await ui.getByLabel('화이트보드').check()
    await ui.getByText('개인 노트북 지참', { exact: true }).click()
    await ui.getByLabel('참석 인원').fill('8')
    await expect(ui.getByRole('button', { name: '답장 쓰기' })).toBeEnabled()
    await settled(sheet)
    await shot(page, 'f-mq-02a-picked')
    await ui.getByRole('button', { name: '답장 쓰기' }).click()
    const body = sheet.locator('[data-test="mail-body"]')
    await expect(body).toHaveValue(/준비할 장비: 빔프로젝터, 화이트보드/)
    await expect(body).toHaveValue(/실습 PC: 개인 노트북 지참/)
    await expect(body).toHaveValue(/참석 인원: 8/)
    await expect(body).not.toHaveValue(/\[/)
    const decided = sheet.locator('[data-test="mail-ask-decided"]')
    await expect(decided).toContainText('정한 대로 썼어요')
    await expect(decided).toContainText('실습 PC: 개인 노트북 지참')
    await expect(sheet.locator('[data-test="mail-send"]')).toBeEnabled()
    expect(drafts.at(-1).answers.a2ui.action.name).toBe('answer')
    await settled(sheet)
    await shot(page, 'f-mq-02b-draft')
    // 답 고치기: the screen again with those answers → 교육장 PC → a new draft
    await decided.locator('[data-test="mail-ask-edit"]').click()
    const again = await askScreen(sheet)
    await expect(again.ask.locator('[data-test="mail-ask-lead"]')).toContainText('답을 고치면')
    await expect(again.ui.getByLabel('화이트보드')).toBeChecked()
    await expect(again.ui.getByLabel('참석 인원')).toHaveValue('8')
    await again.ui.getByText('교육장 PC', { exact: true }).click()
    await again.ui.getByRole('button', { name: '답장 쓰기' }).click()
    await expect(body).toHaveValue(/실습 PC: 교육장 PC/)
    const [row] = await db.q('select status, source from pro_actions where id=$1', [a.id])
    expect(row.status).toBe('open')
    expect(row.source.sent).toBeUndefined()
    expect(row.source.reply_ask.answered.values.q2).toEqual(['o2'])
    expect(row.source.reply.body).toContain('실습 PC: 교육장 PC')
    await cleanup(db, u)
  })

  test('F-MQ-03 휴대폰: 「말로 답하기」 — 마이크로 한 번에 말하고 끄면 그 말이 칸에 채워지고, 확인한 뒤 「답장 쓰기」', async ({ pageAs, db }) => {
    const { page, u, card } = await mailCard(pageAs, db, 'mq-voice', { speech: true })
    await card.click()
    const sheet = page.locator('[data-test="mail-sheet"]')
    const { ask, ui } = await askScreen(sheet)
    const mic = ask.locator('[data-test="mail-ask-mic"]')
    await mic.scrollIntoViewIfNeeded()
    await mic.click()
    await expect(ask.locator('[data-test="mail-ask-dictation"]')).toContainText('듣는 중')
    await page.waitForFunction(() => window.__sr?.listening())
    await page.evaluate((t) => window.__sr.say(t, true), SPOKEN)
    await expect(ask.locator('[data-test="mail-ask-said"]')).toHaveValue(SPOKEN)
    await settled(sheet)
    await shot(page, 'f-mq-03a-speaking')
    const filled = page.waitForResponse((r) => r.url().includes('/reply-ask/speech'))
    await mic.click() // off → the words go into the fields
    expect((await filled).status()).toBe(200)
    await expect(ask.locator('[data-test="mail-ask-filled"]')).toContainText('「준비할 장비」 · 「실습 PC」 · 「참석 인원」 칸을 채웠어요')
    await expect(ui.getByLabel('빔프로젝터')).toBeChecked()
    await expect(ui.getByLabel('무선 마이크')).toBeChecked()
    await expect(ui.getByLabel('화이트보드')).not.toBeChecked()
    await expect(ui.getByLabel('참석 인원')).toHaveValue('12')
    await expect(ui.getByLabel('더 적을 말 (선택)')).toHaveValue('교재는 다음 주에 보내 드린다고 써 주세요.')
    // the model read the words against the questions (their options), nothing was drafted yet
    const sp = seen.filter((x) => x.kind === 'speech').at(-1)
    expect(sp.user.said).toBe(SPOKEN)
    expect(sp.user.questions[1].options.map((o) => o.label)).toEqual(['개인 노트북 지참', '교육장 PC'])
    await expect(sheet.locator('[data-test="mail-body"]')).toHaveCount(0)
    await ui.scrollIntoViewIfNeeded()
    await settled(sheet)
    await shot(page, 'f-mq-03b-filled')
    await ui.getByRole('button', { name: '답장 쓰기' }).click()
    const body = sheet.locator('[data-test="mail-body"]')
    await expect(body).toHaveValue(/준비할 장비: 빔프로젝터, 무선 마이크/)
    await expect(body).toHaveValue(/실습 PC: 교육장 PC/)
    await expect(body).toHaveValue(/교재는 다음 주에 보내 드린다고/)
    await settled(sheet)
    await shot(page, 'f-mq-03c-draft')
    await cleanup(db, u)
  })

  test('F-MQ-04 넓은 화면: 질문 화면이 시트 너비로 · 닫았다 열어도 같은 질문(모델을 다시 부르지 않음)', async ({ pageAs, db }) => {
    const { page, u, card } = await mailCard(pageAs, db, 'mq-wide', { viewport: WIDE })
    const plans = () => seen.filter((x) => x.kind === 'plan').length
    await card.click()
    const sheet = page.locator('[data-test="mail-sheet"]')
    const { ask, ui } = await askScreen(sheet)
    const before = plans()
    // the screen takes the sheet's width; nothing runs off its side
    const wide = await ask.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return [...el.querySelectorAll('input, textarea, button, a2ui-choicepicker')].map((e) => e.getBoundingClientRect()).filter((b) => b.width && (b.right > r.right + 1 || b.left < r.left - 1)).length
    })
    expect(wide).toBe(0)
    expect((await ui.boundingBox()).width).toBeGreaterThan(560)
    await ask.scrollIntoViewIfNeeded()
    await settled(sheet)
    await shot(page, 'f-mq-04-wide')
    await sheet.getByRole('button', { name: '닫기' }).click()
    await card.click()
    await askScreen(sheet)
    expect(plans()).toBe(before)
    await cleanup(db, u)
  })

  test('F-MQ-05 물을 것이 없는 메일은 예전처럼 바로 초안 · 「묻지 말고 쓰기」는 빈 칸이 남은 초안', async ({ pageAs, db }) => {
    const plain = await mailCard(pageAs, db, 'mq-plain', { mail: PLAIN_MAIL, text: '자료 수신 확인에 회신' })
    await plain.card.click()
    let sheet = plain.page.locator('[data-test="mail-sheet"]')
    await expect(sheet.locator('[data-test="mail-body"]')).toHaveValue(PLAIN.body)
    await expect(sheet.locator('[data-test="mail-ask"]')).toHaveCount(0)
    await expect(sheet.locator('[data-test="mail-ask-decided"]')).toHaveCount(0)
    await cleanup(db, plain.u)
    const { page, u, card } = await mailCard(pageAs, db, 'mq-skip')
    await card.click()
    sheet = page.locator('[data-test="mail-sheet"]')
    const { ui } = await askScreen(sheet)
    await ui.getByRole('button', { name: '묻지 말고 쓰기' }).click()
    await expect(sheet.locator('[data-test="mail-body"]')).toHaveValue(BLANKS.body)
    await expect(sheet.locator('[data-test="mail-ask-decided"]')).toContainText('묻지 않고 썼어요')
    await cleanup(db, u)
  })
})
