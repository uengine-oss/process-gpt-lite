from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from urllib.parse import urlparse
import json,sys
DIST=Path('dist').resolve()
uid='11111111-1111-4111-8111-111111111111'
room='22222222-2222-4222-8222-222222222222'
def message(idx,kind,**content):
 return dict(id=f'33333333-3333-4333-8333-{idx:012}',role='agent',thread_id=room,content=content,kind=kind,created_at=f'2026-12-22T02:05:0{idx}Z')
name='발표 자료 조사 보고서.md'
messages=[message(1,'text',text='발표 자료 조사 결과를 정리했습니다.'),message(2,'file',name=name,path='/workspace/.bpmn/'+room+'/'+name)]
calls=[]
def mock(route):
 req=route.request
 url=urlparse(req.url)
 if url.netloc!='localhost':return route.abort()
 if url.path.startswith('/api/'):
  path=url.path[4:]
  if path.endswith('/open-file'):
   calls.append((req.method,path,url.query))
   if len(calls)==1:return route.fulfill(status=404,json={'error':'파일이 작업 공간에 더 이상 없어요.'})
   return route.fulfill(json=dict(name=name,url='https://localhost/demo.md',opened=True,roomPreview=True))
  obj={'/me':dict(user=dict(id=uid,name='테스트'),profile=dict(onboarded_at='2026-11-01',name='테스트')), '/threads':[] if 'project' in url.query else [dict(id=room,kind='main')],f'/threads/{room}/messages':messages}.get(path,[])
  return route.fulfill(json=obj)
 p=(DIST/url.path[1:]).resolve()
 if p.is_relative_to(DIST) and p.is_file():return route.fulfill(path=p)
 if url.path.startswith('/office/'):return route.fulfill(status=204)
 if url.path=='/chat':return route.fulfill(path=DIST/'index.html')
 return route.abort()
with sync_playwright() as pw:
 b=pw.chromium.launch()
 dims={'width':1280,'height':720}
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
 errors=[]
 def handle(d):
  errors.append(d.message)
  d.accept()
 page.on('dialog',handle)
 shot('report')
 card(name).click()
 page.wait_for_timeout(900)
 assert len(errors)==1 and '작업 공간' in errors[0],(errors,calls)
 assert calls==[('POST','/messages/'+messages[1]['id']+'/open-file','preferRoom=1')],calls
 assert '/workroom' not in page.url
 shot('after-missing')
 card(name).click()
 expect(page.locator('iframe[src*="/office/markdown/"][src*="readonly=1"]').first).to_be_attached()
 assert len(calls)==2 and len(errors)==1
 shot('office-entry')
 ctx.close()
 page.video.save_as('demo.webm')
 b.close()
 print('Missing report and recovered Markdown editor routing passed')
