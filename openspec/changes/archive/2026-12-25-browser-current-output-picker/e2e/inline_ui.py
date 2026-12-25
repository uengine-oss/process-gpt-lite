"""F-BCOP-I: a file question answered in place on the browser task's card (TaskCard 「task-inline」), as the real chat shows it.

choice_ui.py checks the chat's own card (ChoiceCard), but in a real chat a pending file question of a waiting task is not in the chat at all —
the task card answers it right there (src/inlineAnswer.js inlineCard/answeredInline), and there it had 확인 alone: no 취소, no scroll of
its own (2026-12-23 real-app check, e2e/real-app-check/01-inline-question-no-cancel-1280.png). This test serves the built pages with a
task message (needs_input · need choice) and its pending file card (content.taskId), and checks, in the chat and in the full view (크게 보기):

  I-01 the chat leaves the card out — the task card answers it: 「파일 목록 6」, the six files, 확인 and 취소 (data-testid choice-file-cancel)
  I-02 a short touch screen (450×420): the list scrolls on its own, the last file is reachable, 취소 · 확인 stay usable, no file name overflows
  I-03 취소 sends { cancel: true } alone; once the server closes the card, the task card's question goes and the chat says 「파일 선택을 취소했어요.」
  I-04 the full view (크게 보기) at 1280×720 and on a phone 390×844 (night): 취소 can be reached (the view scrolls) and sends { cancel: true }
  I-05 a file named 「취소」 picked and confirmed is that file ({ value: '취소' }); a choice that is not a file question has no 취소;
       an approval's 취소 is still { value: '취소' }
  I-06 a phone's Home: the question's notice 「답하러 가기」 opens the chat at that task card (Home steps aside), 취소 there

Run:  DIST=<vite build outDir> OUT=<folder for the pictures> python3 inline_ui.py
Only made-up data (가나정밀); no network, login, model or upload.
"""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

dist = Path(os.environ.get('DIST', 'dist')).resolve()
out = Path(os.environ.get('OUT', 'inline-shots')).resolve()
out.mkdir(parents=True, exist_ok=True)
assert (dist / 'index.html').is_file(), dist
uid = '11111111-1111-4111-8111-111111111111'
room = '22222222-2222-4222-8222-222222222222'
card = '33333333-3333-4333-8333-333333333333'
task_id = '44444444-4444-4444-8444-444444444444'
files = ['1 · 이번 작업 · 가나정밀 시장 조사.md', '2 · 이 방에서 AI 가 만든 파일 · 가나정밀 시장 조사.md', '설비 점검 기록.xlsx',
         '2026_' + 'samples_' * 10 + 'final.csv', '취소', '분기별 보고서_최종본.pdf']
REASON = '127.0.0.1에 올릴 파일을 골라 주세요. 이 대화의 파일(채팅 · 이 방의 산출물 · 연결된 지식 · 받은 공유)에서 찾았어요.'
FILE_CARD = dict(files=True, taskId=task_id, state='pending', site='127.0.0.1', options=files,
                 question='127.0.0.1에 올릴 파일 고르기 · 이번에 새로 쓴 가나정밀 시장 조사 보고서(12월판)')
TASK = dict(state='needs_input', need='choice', title='새 노트북에 시장 조사 보고서 올리기', site='127.0.0.1', siteName='새 노트북 (시험용)',
            reason=REASON, byAgent=True, sites=['127.0.0.1'],
            steps=[dict(text='노트북 사이트 열기', done=True), dict(text='새 노트북 만들기', done=True), dict(text='보고서 고르기'), dict(text='소스로 올리기')])
state = dict(card=dict(FILE_CARD), task=dict(TASK))
# the Home card of the question (server lib/askPerson.js — type ai_ask, place: where it asks)
NOTICE = dict(id='66666666-6666-4666-8666-666666666666', type='ai_ask', kind='approval', title='승인이 필요해요', from_name='Process GPT',
              text=FILE_CARD['question'], place='/chat', url=f'/pro/ask/task/{room}/{card}', created_at='2026-12-23T00:30:21Z')


def msg(kind, mid, content, at):
    return dict(id=mid, thread_id=room, role='agent', kind=kind, content=content, created_at=at)


def thread():
    return [msg('text', '55555555-5555-4555-8555-555555555555', dict(text='12월 자료로 시장 조사 보고서를 새로 쓰고, 노트북 사이트의 새 노트북에 소스로 올려 드릴게요.'), '2026-12-23T00:30:00Z'),
            msg('task', task_id, state['task'], '2026-12-23T00:30:05Z'),
            msg('choice', card, state['card'], '2026-12-23T00:30:20Z')]


posted = []


def mock(route):
    req = route.request
    url = urlparse(req.url)
    if url.netloc != 'localhost':
        return route.abort()
    if url.path.startswith('/api/'):
        key = url.path[4:]
        if key == '/choices/' + card:
            assert req.method == 'POST'
            posted.append(req.post_data_json)
            return route.fulfill(json={'ok': True})
        payload = {'/me': dict(user=dict(id=uid), profile=dict(onboarded_at='2026-11-01', name='윤가람')),
                   '/threads': [] if 'project' in url.query else [dict(id=room, kind='main')],
                   f'/threads/{room}/messages': thread(),
                   '/notifications': [NOTICE]}.get(key, [])
        return route.fulfill(json=payload)
    path = (dist / url.path[1:]).resolve()
    if path.is_relative_to(dist) and path.is_file():
        return route.fulfill(path=path)
    if url.path in ('/chat', '/'):
        return route.fulfill(path=dist / 'index.html')
    return route.abort()


def reset(**card_updates):
    state['card'] = {**FILE_CARD, **card_updates}
    state['task'] = dict(TASK)


INIT = """
localStorage.setItem('pgpt-pro-session', JSON.stringify({session:{access_token:'synthetic',expires_at:3999999999}}))
localStorage.setItem('pgpt-pro-theme', %r)
localStorage.setItem('pgl-install', JSON.stringify({never:true}))
window.EventSource = class extends EventTarget {
  constructor() {super(); window.streamMock=this; setTimeout(()=>this.dispatchEvent(new Event('hello')),10)}
  close(){}
}
"""

results = []


def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    assert ok, f'{name}: {detail}'


with sync_playwright() as pw:
    browser = pw.chromium.launch()

    def open_ctx(width, height, theme, touch=False):
        ctx = browser.new_context(locale='ko-KR', viewport=dict(width=width, height=height), has_touch=touch, service_workers='block')
        ctx.route('**/*', mock)
        ctx.add_init_script(INIT % theme)
        page = ctx.new_page()
        page.set_default_timeout(5000)
        page.on('pageerror', lambda e: results.append(('page error', False, str(e))))
        return ctx, page

    def go_chat(page, touch=False):
        page.goto('http://localhost/chat?hour=12')
        tab = page.get_by_text('채팅', exact=True).first
        if touch and tab.is_visible():
            tab.tap()
        expect(page.locator('[data-testid="task-inline"]')).to_have_count(1)

    def push(page, kind, mid, content):
        page.evaluate("""m=>window.streamMock.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(m)}))""",
                      msg(kind, mid, content, '2026-12-23T00:30:20Z'))

    def shot(page, name):
        page.wait_for_timeout(700)
        page.screenshot(path=str(out / f'{name}.png'))

    def to_bottom(page):
        # the chat's own scroll, to its end: the card's last line above the composer, as a person scrolls to it
        page.locator('.row.k-task').first.evaluate('''(el)=>{let s=el.parentElement
          while(s&&!(s.scrollHeight>s.clientHeight+4&&/auto|scroll/.test(getComputedStyle(s).overflowY)))s=s.parentElement
          ;(s||document.scrollingElement).scrollTop=1e9}''')
        page.wait_for_timeout(500)

    # ---- I-01 · I-02 · I-03: a short touch screen, night theme ----
    ctx, page = open_ctx(450, 420, 'dark', touch=True)
    go_chat(page, touch=True)
    ask = page.locator('.row.k-task [data-testid="task-ask"]')
    opts = ask.locator('[data-testid="task-option"]')
    cancel = ask.get_by_test_id('choice-file-cancel')
    confirm = ask.get_by_test_id('task-choose')
    lst = ask.locator('[data-testid="task-options"]')
    check('I-01 the chat leaves the file card out (answered on the task card)', page.locator('.row.k-choice').count() == 0)
    expect(opts).to_have_count(len(files))
    expect(ask.get_by_test_id('task-file-count')).to_have_text('파일 목록 6')
    expect(cancel).to_have_text('취소')
    check('I-01 one 취소 on the page, on the task card', page.get_by_test_id('choice-file-cancel').count() == 1)
    lst.scroll_into_view_if_needed()
    shot(page, 'i01-short-450x420-dark')
    check('I-02 the list scrolls on its own', lst.evaluate('(el)=>el.scrollHeight>el.clientHeight+4 && getComputedStyle(el).overflowY==="auto"'))
    check('I-02 no file name runs out sideways', opts.evaluate_all('os=>os.every(o=>o.scrollWidth<=o.clientWidth+1)') and lst.evaluate('(el)=>el.scrollWidth<=el.clientWidth+1'))
    expect(confirm).to_be_disabled()
    expect(cancel).to_be_enabled()
    lst.evaluate('(el)=>{el.scrollTop=el.scrollHeight}')
    page.wait_for_timeout(300)
    check('I-02 the last file is in sight inside the list', opts.last.evaluate('(o)=>{const l=o.parentElement.getBoundingClientRect(),r=o.getBoundingClientRect();return r.bottom<=l.bottom+1&&r.top>=l.top-1}'))
    opts.last.tap()
    expect(confirm).to_be_enabled()
    cancel.scroll_into_view_if_needed()
    expect(cancel).to_be_in_viewport(ratio=1)
    expect(confirm).to_be_in_viewport(ratio=1)
    shot(page, 'i02-short-last-picked-dark')
    cancel.tap()
    page.wait_for_timeout(250)
    check('I-03 취소 sends { cancel: true } alone', posted == [{'cancel': True}], posted)
    push(page, 'choice', card, {**FILE_CARD, 'state': 'dismissed', 'cancelled': True})
    push(page, 'task', task_id, {**TASK, 'state': 'running', 'need': None, 'reason': None})
    expect(page.locator('[data-testid="task-inline"]')).to_have_count(0)
    expect(page.get_by_test_id('choice-cancelled')).to_have_text('파일 선택을 취소했어요.')
    page.get_by_test_id('choice-cancelled').scroll_into_view_if_needed()
    shot(page, 'i03-cancelled-dark')
    ctx.close()

    # ---- I-04: PC 1280×720 (light) — in the chat and in the full view ----
    reset()
    ctx, page = open_ctx(1280, 720, 'light')
    go_chat(page)
    ask = page.locator('.row.k-task [data-testid="task-ask"]')
    to_bottom(page)
    expect(ask.get_by_test_id('choice-file-cancel')).to_be_in_viewport(ratio=1)
    shot(page, 'i04-pc-inline-1280')
    page.locator('.row.k-task button[aria-label="확장"]').click()
    full = page.locator('.handoff')
    expect(full.locator('[data-testid="task-inline"]')).to_have_count(1)
    fcancel = full.get_by_test_id('choice-file-cancel')
    fcancel.scroll_into_view_if_needed()
    expect(fcancel).to_be_in_viewport(ratio=1)
    expect(full.get_by_test_id('task-choose')).to_be_in_viewport(ratio=1)
    check('I-04 the full view scrolls when the card is taller than the window', full.evaluate('(el)=>getComputedStyle(el).overflowY==="auto"'))
    expect(full.locator('button.x')).to_be_in_viewport(ratio=1)
    shot(page, 'i04-pc-full-1280')
    fcancel.click()
    page.wait_for_timeout(250)
    check('I-04 취소 in the full view sends { cancel: true }', posted[-1] == {'cancel': True}, posted)
    # ---- I-05: a file named 「취소」, a plain choice, an approval ----
    reset()
    page.goto('http://localhost/chat?hour=12')
    ask = page.locator('.row.k-task [data-testid="task-ask"]')
    ask.locator('[data-testid="task-option"]').nth(4).click()
    ask.get_by_test_id('task-choose').click()
    page.wait_for_timeout(250)
    check('I-05 a file named 「취소」 is that file', posted[-1] == {'value': '취소'}, posted)
    reset(files=False, options=['A 계정', 'B 계정'], question='어느 계정으로 들어갈까요?')
    page.goto('http://localhost/chat?hour=12')
    expect(page.locator('[data-testid="task-option"]')).to_have_count(2)
    check('I-05 a choice that is not a file question has no 취소', page.get_by_test_id('choice-file-cancel').count() == 0 and page.get_by_test_id('task-file-count').count() == 0)
    reset(files=False, approval=True, upload=True, options=['승인', '취소'], question='가나정밀 시장 조사.md 를 127.0.0.1 에 올릴까요?')
    page.goto('http://localhost/chat?hour=12')
    page.get_by_test_id('task-decline').click()
    page.wait_for_timeout(250)
    check('I-05 an approval\'s 취소 is still { value: 취소 }', posted[-1] == {'value': '취소'}, posted)
    ctx.close()

    # ---- I-04 on a phone 390×844 (night): the chat, then the full view ----
    reset()
    ctx, page = open_ctx(390, 844, 'dark', touch=True)
    # I-06 Home → 「답하러 가기」 → the chat, at the task card that answers the question
    page.goto('http://localhost/')
    go = page.get_by_role('button', name='답하러 가기')
    expect(go).to_be_visible()
    shot(page, 'i06-phone-home-390-dark')
    go.tap()
    expect(page.locator('[data-testid="task-inline"]')).to_have_count(1)
    check('I-06 the phone Home 「답하러 가기」 opens the task card with 취소', page.get_by_test_id('choice-file-cancel').count() == 1)
    ask = page.locator('.row.k-task [data-testid="task-ask"]')
    to_bottom(page)
    expect(ask.get_by_test_id('choice-file-cancel')).to_be_in_viewport(ratio=1)
    shot(page, 'i04-phone-390-dark')
    page.locator('.row.k-task button[aria-label="확장"]').tap()
    full = page.locator('.handoff')
    fcancel = full.get_by_test_id('choice-file-cancel')
    expect(fcancel).to_have_count(1)
    fcancel.scroll_into_view_if_needed()
    expect(fcancel).to_be_in_viewport(ratio=1)
    expect(full.locator('button.x')).to_be_in_viewport(ratio=1)
    shot(page, 'i04-phone-full-390-dark')
    fcancel.tap()
    page.wait_for_timeout(250)
    check('I-04 취소 in the phone full view sends { cancel: true }', posted[-1] == {'cancel': True}, posted)
    ctx.close()
    browser.close()

bad = [r for r in results if not r[1]]
for name, ok, detail in results:
    print('ok ' if ok else 'FAIL', name, detail if not ok else '')
print(f'{len(results) - len(bad)}/{len(results)} checks · posted {posted}')
assert not bad, bad
