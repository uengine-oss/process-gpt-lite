from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from urllib.parse import urlparse
import json,sys
DIST=Path('dist').resolve()
uid='11111111-1111-4111-8111-111111111111'
room='22222222-2222-4222-8222-222222222222'
def message(idx,kind,**content):
 return dict(id=f'33333333-3333-4333-8333-{idx:012}',role='agent',thread_id=room,content=content,kind=kind,created_at=f'2026-12-22T02:05:0{idx}Z')
names=['행사 안내문.pdf','예산 검토.md','기획 초안.pdf']
messages=[message(1,'text',text='발표 준비에 필요한 자료를 정리했어요.')]+[message(i,'file',name=n,path='/workspace/'+n,filing={'suggestion':{}}) for i,n in enumerate(names,2)]
def mock(route):
 req=route.request
 url=urlparse(req.url)
 if url.netloc!='localhost':return route.abort()
 if url.path.startswith('/api/'):
  path=url.path[4:]
  obj={'/me':dict(user=dict(id=uid,name='테스트'),profile=dict(onboarded_at='2026-11-01',name='테스트')), '/threads':[] if 'project' in url.query else [dict(id=room,kind='main')],f'/threads/{room}/messages':messages}.get(path,[])
  return route.fulfill(json=obj)
 p=(DIST/url.path[1:]).resolve()
 if p.is_relative_to(DIST) and p.is_file():return route.fulfill(path=p)
 if url.path=='/chat':return route.fulfill(path=DIST/'index.html')
 return route.abort()
with sync_playwright() as pw:
 b=pw.chromium.launch()
 dims={'width':1440,'height':900}
 ctx=b.new_context(locale="ko-KR",has_touch=True,viewport=dims,service_workers='block',record_video_dir='video',record_video_size=dims)
 ctx.route('**/*',mock)
 ctx.add_init_script("""localStorage.setItem('pgpt-pro-session',JSON.stringify({session:{access_token:'synthetic',expires_at:3999999999}}))""")
 page=ctx.new_page()
 page.on('pageerror',lambda e:print('ERROR',e))
 
 page.set_default_timeout(4000)
 page.goto('http://localhost/chat?hour=12')
 page.wait_for_timeout(800)
 def shot(name):
  page.wait_for_timeout(520)
  page.screenshot(path=name+'.png')
 def click(key):
  el=page.locator(f'[data-test="{key}"]')
  el.hover()
  page.wait_for_timeout(300)
  el.click()
 def card(name): return page.locator(f'[data-test="file-card"][data-file="{name}"]')
 def row(name): return page.locator(f'[data-testid="artifact-row"][data-file="{name}"]')
 name=names[-1]
 shot('start')
 row(name).click(button='right')
 shot('menu')
 click('file-menu-remove')
 shot('cancel')
 click('file-menu-remove-cancel')
 expect(row(name)).to_be_visible()
 click('file-menu-remove')
 shot('confirm')
 click('file-menu-remove-confirm')
 expect(row(name)).to_have_count(0)
 expect(card(name)).to_be_visible()
 shot('removed')
 page.reload()
 expect(card(name)).to_be_visible()
 expect(row(name)).to_have_count(0)
 card(name).locator('button[data-hold-tap]').click(button='right')
 shot('restore')
 click('file-menu-restore')
 expect(row(name)).to_be_visible()
 shot('restored')
 print('PC OK')
 page.set_viewport_size(dict(width=960,height=750))
 page.wait_for_timeout(520)
 page.locator('[data-test=pile]').tap(force=True)
 shot('tablet')
 name=names[1]
 tile=page.locator(f'[data-test=pile-item][data-file="{name}"] [data-hold-tap]')
 box=tile.bounding_box()
 session=ctx.new_cdp_session(page)
 session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':box['x']+20,'y':box['y']+20}]})
 page.wait_for_timeout(850)
 session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
 shot('longpress')
 click('file-menu-remove')
 click('file-menu-remove-confirm')
 expect(tile).to_have_count(0)
 shot('tablet-removed')
 page.reload()
 expect(card(name)).to_be_visible()
 card(name).locator('button[data-hold-tap]').click(button='right')
 click('file-menu-restore')
 page.locator('[data-test=pile]').tap(force=True)
 expect(tile).to_be_visible()
 shot('tablet-restored')
 print('tablet OK')
 ctx.close()
 page.video.save_as('demo.webm')
 b.close()
