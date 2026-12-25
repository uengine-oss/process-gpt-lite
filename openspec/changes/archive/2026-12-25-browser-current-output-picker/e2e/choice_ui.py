"""Run with python3 choice_ui.py from a directory containing the Vite dist/ build.
Only synthetic HTTP and event data. No network, login, model or upload required.
"""
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

dist = Path('dist').resolve()
assert (dist / 'index.html').is_file()
uid = '11111111-1111-4111-8111-111111111111'
room = '22222222-2222-4222-8222-222222222222'
mid = '33333333-3333-4333-8333-333333333333'
files = ['연구보고서_요약.md', '공개자료-연구결과.pdf', '2026_' + 'samples_' * 10 + 'final.csv', '취소', '설문 통계.xlsx', '분기별 보고서_최종본.pdf']
data = dict(files=True, taskId='44444444-4444-4444-8444-444444444444', state='pending', site='notebook.google.com',
            question='notebook.google.com에 올릴 파일 고르기 · 방금 만든 조사 보고서', options=files)
message = dict(id=mid, thread_id=room, role='agent', kind='choice', content=data,
               created_at='2026-12-22T03:00:00Z')
posted = []
def mock(route):
    req = route.request
    url = urlparse(req.url)
    if url.netloc != 'localhost':
        return route.abort()
    if url.path.startswith('/api/'):
        key = url.path[4:]
        if key == '/choices/' + mid:
            assert req.method == 'POST'
            posted.append(req.post_data_json)
            return route.fulfill(json={'ok': True})
        payload = {'/me': dict(user=dict(id=uid), profile=dict(onboarded_at='2026-11-01', name='테스트')),
                   '/threads': [] if 'project' in url.query else [dict(id=room, kind='main')],
                   f'/threads/{room}/messages': [message]}.get(key, [])
        return route.fulfill(json=payload)
    path = (dist / url.path[1:]).resolve()
    if path.is_relative_to(dist) and path.is_file():
        return route.fulfill(path=path)
    if url.path == '/chat':
        return route.fulfill(path=dist/'index.html')
    return route.abort()

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    dims = dict(width=450, height=420)
    ctx = browser.new_context(locale='ko-KR', viewport=dims, has_touch=True, service_workers='block',
                              record_video_dir='video', record_video_size=dims)
    ctx.route('**/*', mock)
    ctx.add_init_script("""
    localStorage.setItem('pgpt-pro-session', JSON.stringify({session:{access_token:'synthetic',expires_at:3999999999}}))
    localStorage.setItem('pgpt-pro-theme', 'dark')
    window.EventSource = class extends EventTarget {
      constructor() {super(); window.streamMock=this;setTimeout(()=>this.dispatchEvent(new Event('hello')),10)}
      close(){}
    }
    """)
    page = ctx.new_page()
    page.set_default_timeout(4000)
    page.on('pageerror', lambda e: print('Browser error:', e))
    page.goto('http://localhost/chat?hour=12')
    cancel = page.get_by_test_id('choice-file-cancel')
    confirm = page.locator('.choice .dark-btn')
    options = page.locator('.choice .opt')

    def shot(name):
        page.wait_for_timeout(750)
        page.screenshot(path=name + '.png')

    def push(**updates):
        page.evaluate("""m=>window.streamMock.dispatchEvent(
        new MessageEvent('message',{data:JSON.stringify(m)}))""",
        {**message, 'content':{**data, **updates}})

    page.get_by_text("채팅",exact=True).first.tap()
    expect(options).to_have_count(len(files))
    shot('01-picker')
    expect(confirm).to_be_disabled()
    expect(cancel).to_be_in_viewport(ratio=1)
    expect(confirm).to_be_in_viewport(ratio=1)
    assert page.locator('.file-options').evaluate('(el)=>el.scrollWidth<=el.clientWidth+1 && el.scrollHeight>el.clientHeight')
    assert options.evaluate_all('opts=>opts.every(o=>o.scrollWidth<=o.clientWidth+1)')
    options.nth(2).tap()
    shot('long-name')
    options.last.tap()
    expect(confirm).to_be_enabled()
    shot('02-last')
    expect(cancel).to_be_in_viewport(ratio=1)
    cancel.tap()
    page.wait_for_timeout(200)
    assert posted == [{'cancel':True}], posted
    push(cancelled=True, state='dismissed')
    expect(page.get_by_test_id('choice-cancelled')).to_be_visible()
    shot('03-cancelled')
    page.reload()
    page.get_by_text("채팅",exact=True).first.tap()
    expect(options).to_have_count(len(files))
    options.first.tap()
    shot('04-picked')
    confirm.tap()
    page.wait_for_timeout(200)
    assert posted[-1] == dict(value=files[0]), posted
    push(value=files[0],state='answered')
    expect(page.get_by_test_id('choice-answered')).to_contain_text(files[0])
    shot('05-answered')
    expect(page.locator('.choice')).to_have_count(0)
    page.close()
    page.video.save_as('picker.webm')
    # Desktop behavior, a filename equal to the cancel label and legacy non-file choices.
    ctx.close()
    ctx = browser.new_context(locale='ko-KR', viewport=dict(width=1350,height=850),service_workers='block')
    ctx.route('**/*',mock)
    ctx.add_init_script("localStorage.setItem('pgpt-pro-session',JSON.stringify({session:{access_token:'synthetic',expires_at:3999999999}}))")
    page = ctx.new_page()
    page.set_default_timeout(4000)
    page.goto('http://localhost/chat?hour=12')
    cancel = page.get_by_test_id('choice-file-cancel')
    expect(cancel).to_be_visible()
    shot('06-desktop')
    cancel.click()
    page.wait_for_timeout(200)
    assert posted[-1] == {'cancel':True}
    page.reload()
    page.locator('.opt').nth(3).click()
    page.locator('.choice .dark-btn').click()
    page.wait_for_timeout(200)
    assert posted[-1] == {'value':'취소'}
    data.update(files=False, options=['A','B'], question='일반 선택')
    page.reload()
    expect(page.locator('.opt')).to_have_count(2)
    expect(cancel).to_have_count(0)
    data.update(approval=True, options=['승인','취소'])
    page.reload()
    page.locator('.choice .ghost-btn').click()
    page.wait_for_timeout(200)
    assert posted==[{'cancel':True},{'value':files[0]},{'cancel':True},{'value':'취소'},{'value':'취소'}],posted
    ctx.close()
    browser.close()
    print('OK', posted)
