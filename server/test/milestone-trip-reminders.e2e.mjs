// Run in a fresh disposable cluster only, see the change's e2e/README.md.
// The model is this file's stand-in (prep): it answers what each milestone needs by its exact title — the product code never reads titles.
import assert from 'node:assert/strict'
import express from 'express'
import fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'

const dir = process.env.PRO_DB_HOST
assert.match(dir || '', /^\/tmp\/mtr\.[\w-]+$/)
assert.equal(process.env.PRO_DB_PORT, '19511')
assert.equal(process.env.PRO_TENANT_ID, 'fixture')
assert.equal(process.env.PGPT_ROOT, dir)
assert.equal(process.env.HOME, dir)
const { q, pool } = await import('../lib/supa.js')
const { agendaRoutes } = await import('../routes/agenda.js')
const { projectMilestoneRoutes } = await import('../routes/projectMilestones.js')
const { syncMilestones } = await import('../lib/agenda/milestones.js')
const { fireDue } = await import('../lib/agenda/fire.js')
const { judgePrepOwed } = await import('../lib/agenda/prep.js')
const S = await import('../lib/agenda/store.js')
const TR = await import('../lib/agenda/trip.js')
const sql = name => fs.readFileSync(new URL('../sql/'+name+'.sql', import.meta.url), 'utf8')
await q(sql('001_pro').split('create table if not exists pro_actions')[0])
await q(`create table users(id uuid,tenant_id text);
  create table chat_rooms(id text primary key,tenant_id text,participants jsonb);
  create table pro_team_members(tenant_id text,user_id uuid,primary key(tenant_id,user_id));
  create table pro_project_members(tenant_id text,thread_id uuid,user_id uuid,state text);
  create table pro_mail_accounts(user_id uuid,provider text);
  alter table pro_profile add column lang text;`)
await q(sql('067_agenda'))
for (let n=0;n<2;n++) await q(sql('089_milestone_reminders'))
await q(sql('096_project_goals'))
const [a,b,c,project] = Array.from({length:4},()=>randomUUID())
for (const uid of [a,b,c]) {
  await q("insert into users values ($1,'fixture')",[uid])
  await q("insert into pro_team_members values ('fixture',$1)",[uid])
}
await q("insert into pro_threads(id,user_id,kind,title) values ($1,$2,'project','가나정밀 현장 교육')",[project,a])
await q("insert into pro_projects(id,kind,tenant_id) values ($1,'project','fixture')",[project])
await q("insert into pro_project_members values ('fixture',$1,$2,'accepted'),('fixture',$1,$3,'invited')",[project,b,c])
await q("insert into pro_messages(thread_id,role,kind,content) values ($1,'system','note',$2)",[project,{projectMilestones:{items:[]}}])

// ---- the model's stand-in for 「what does this milestone need」 (skill prompts prep.md): by the exact title it was given ----
const stay = (where) => ({prep:true,topic:'출장 준비',items:[{label:'숙소',look:`${where}이나 가까운 역에서 걸어갈 수 있는 숙소`},{label:'교통편',look:`서울에서 ${where} 가는 기차`}]})
const ANSWERS = {
  '교재 제출': {prep:false,items:[]},
  '부산 교육': stay('부산 연수원'),
  '부산 워크숍': stay('부산 해운대'),
  '부산 현장 교육': stay('부산 연수원'),
  '부산 워크숍 온라인 참석': {prep:false,items:[]},
  '가나정밀 1차 납품': {prep:true,topic:'납품 준비',items:[{label:'출하 서류',look:''},{label:'운송 예약',look:'부산 화물 운송 업체'},{label:'검수 일정 확인',look:''}]},
  '고객사 착수 발표': {prep:true,topic:'발표 준비',items:[{label:'발표 자료',look:''},{label:'리허설',look:''}]},
}
const asked = []
let failing = new Set()
const ask = async (system, user) => {
  const title = /^(?:마일스톤|Milestone): (.*)$/m.exec(user)?.[1]
  asked.push({ title, system: system.slice(0, 40), user })
  if (failing.has(title)) throw new Error('model down')
  return ANSWERS[title] || {prep:false,items:[]}
}
const notices=[], looks=[]
const deps={ memberHere:async uid=>[a,b].includes(uid),notifyUser:async (uid,notice)=>notices.push({uid,...notice}), prep:{ask} }
const tick = time=>fireDue({now:new Date(time),deps})
const refresh = async time => { await syncMilestones(new Date(time)); return judgePrepOwed({now:new Date(time),deps:{ask}}) }
const lookDeps={wait:true,agent:{},browser:{runBrowserTask:async args=>{
  looks.push(args)
  return {state:'done',summary:'시험용 후보'}
}}}
const app=express()
app.use(express.json())
const auth=(req,res,next)=>{ req.user={id:[a,b,c][Number(req.get('fixture-user')||0)]}; next() }
app.use('/api',agendaRoutes(auth,{ask:lookDeps}),projectMilestoneRoutes(auth))
const port=19512
const server=app.listen(port,'127.0.0.1')
await once(server,'listening')
const api=async (path,method='GET',body,uid=0,status=200)=>{
  const r=await fetch('http://127.0.0.1:'+port+'/api'+path,{method,headers:{'Content-Type':'application/json','fixture-user':String(uid)},body:JSON.stringify(body)})
  const data=await r.json()
  assert.equal(r.status,status,JSON.stringify(data))
  return data
}
const panel='/threads/'+project+'/milestones'
const add=async body=>(await api(panel,'POST',body)).item
const edit=(it,body)=>api(panel+'/'+it.id,'PATCH',body)
async function verify(){
  const due=await add({title:'교재 제출',kind:'due',date:'2032-03-01',end:'2032-03-12'})
  const trip=await add({title:'부산 교육',kind:'event',date:'2032-03-12',end:'2032-03-14'})
  await api(panel+'/'+trip.id,'PATCH',{done:true},1,403)
  await q('insert into pro_profile(user_id,agenda) values ($1,$2)',[b,{tz:'America/New_York'}])
  // (the sync owes each new milestone its preparation; the model reads it after the sync, once per milestone)
  await refresh('2032-03-01T01:00Z')
  await Promise.all([tick('2032-03-01T15:00Z'),tick('2032-03-01T15:00Z')])
  assert.deepEqual(asked.map(x=>x.title).sort(),['교재 제출','부산 교육'])
  assert.doesNotMatch(asked[0].user,/lodging|기준|선호/)
  assert.equal(notices.length,2)
  assert.ok(notices.every(n=>n.type==='agenda_trip' && n.title.startsWith('출장 준비 · ')))
  const [card]=await TR.tripsOf({id:a})
  assert.equal(card.source.url,'/projects/'+project)
  assert.equal(card.topic,'출장 준비')
  assert.equal(card.line,'준비할 것: 숙소 · 교통편')
  assert.equal(card.askLabel,'숙소 알아봐 줘')
  assert.equal((await TR.tripsOf({id:c})).length,0)
  await api('/agenda/'+card.id+'/trip/done','POST',{},2,404)
  assert.equal((await S.upcoming({id:a},{now:new Date('2032-03-10')})).length,2)
  console.log('PASS HTTP project writes, owner + accepted only, judged once, parallel tick, source links')
  // nobody sets a preparation choice (사용자 12-17 「복잡하게 개인설정을 하지 않아도 상식차원에서」): no such door, nothing of the kind in the look
  for (const m of ['GET','PUT']) assert.equal((await fetch('http://127.0.0.1:'+port+'/api/agenda/prep-prefs',{method:m})).status,404)
  await api('/agenda/'+card.id+'/trip/ask','POST',{})
  assert.equal(looks.length,1)
  assert.match(looks[0].goal,/2032-03-14/)
  assert.match(looks[0].goal,/부산 연수원이나 가까운 역에서 걸어갈 수 있는 숙소/)
  assert.doesNotMatch(looks[0].goal,/"preferences"|lodging_preference/)
  assert.ok(looks[0].lookOnly && looks[0].noVault && !looks[0].own)
  console.log('PASS no preparation settings, common-sense look, read-only browser double')
  await tick('2032-03-05T13:59Z')
  assert.equal(notices.length,2)
  await tick('2032-03-05T14:00Z')
  assert.equal(notices.length,3)
  assert.equal(notices.at(-1).uid,b)
  await api('/agenda/'+card.id+'/trip/done','POST',{},1)
  await tick('2032-03-09T14:00Z')
  assert.equal(notices.length,3)
  await edit(trip,{date:'2032-03-17',end:'2032-03-19'})
  assert.equal((await TR.tripsOf({id:a})).length,0)
  await tick('2032-03-10T13:00Z')
  assert.equal((await TR.tripsOf({id:b}))[0].state,'open')
  // (new days are not a new thing to prepare: not judged again)
  assert.equal(asked.length,2)
  await S.savePrefs({id:b},{on:false},{now:new Date('2032-03-11')})
  await tick('2032-03-11T23:00Z')
  assert.equal(notices.filter(n=>n.type==='agenda').length,1)
  assert.match(notices.find(n=>n.type==='agenda').text,/프로젝트 마감/)
  await tick('2032-03-12T14:00Z')
  assert.equal(notices.filter(n=>n.type==='agenda').length,1)
  console.log('PASS local D-7, answered D-3, reschedule, end-date deadline, mute')
  await S.savePrefs({id:b},{on:true},{now:new Date('2032-03-12T15:00Z')})
  assert.equal((await S.prefsOf(b)).tz,'America/New_York')
  await q("update pro_project_members set state='left' where user_id=$1",[b])
  assert.equal(await S.visible(b,card.id),null)
  const count=notices.length
  await tick('2032-03-14T13:00Z')
  assert.equal(notices.length,count+1)
  assert.equal(notices.at(-1).uid,a)
  await edit(trip,{done:true})
  assert.equal(await S.visible(a,card.id),null)
  await tick('2032-03-16T23:00Z')
  assert.equal(notices.length,count+1)
  await api(panel+'/'+due.id,'DELETE')
  await syncMilestones(new Date('2032-03-17'))
  assert.equal((await q("select id from pro_agenda_items where status<>'cancelled'")).length,0)
  console.log('PASS re-enable, DST, leave, completion, deletion')
  const same = await add({title:'당일 마감',kind:'due',date:'2032-03-20'})
  const late = await tick('2032-03-20T00:01Z')
  assert.equal(late.length,1)
  assert.equal(late[0].outcome,'sent')
  await edit(same,{title:'수정된 당일 마감'})
  assert.deepEqual(await tick('2032-03-20T00:02Z'),[])
  const old = await add({title:'취소 예정',kind:'event',date:'2032-04-11'})
  await refresh('2032-03-20T00:03Z')
  await api(panel+'/'+old.id,'DELETE')
  assert.equal((await TR.tripsOf({id:a},{now:new Date('2032-03-20')})).length,0)
  assert.deepEqual(await tick('2032-04-04T00:00Z'),[])
  console.log('PASS same-day catch-up, rename deduplication, cancellation before next tick')
  const revised = await add({title:'부산 워크숍',kind:'event',date:'2032-05-12'})
  const at = '2032-04-05T00:00Z'
  await refresh(at)
  const [personal] = await TR.tripsOf({id:a},{now:new Date('2032-04-05')})
  const state = async () => (await q('select state from pro_agenda_trips where item_id=$1 and user_id=$2',[personal.id,a]))[0]?.state
  await api('/agenda/'+personal.id+'/trip/done','POST',{})
  await edit(revised,{title:'부산 현장 교육'})
  await refresh(at)
  assert.equal(await state(),'done')
  await edit(revised,{date:'2032-05-13'})
  await refresh(at)
  assert.equal(await state(),'open')
  await api('/agenda/'+personal.id+'/trip/skip','POST',{})
  await edit(revised,{date:'2032-05-14'})
  await refresh(at)
  assert.equal(await state(),'not_needed')
  // renamed to something that needs no preparation: the cards and their notices go
  await edit(revised,{title:'부산 워크숍 온라인 참석'})
  await refresh(at)
  assert.equal(await state(),undefined)
  assert.equal((await q('select 1 from pro_agenda_reminders where item_id=$1 and sent_at is null and cancelled_at is null and slot like \'trip%\'',[personal.id])).length,0)
  console.log('PASS rename re-judged, reschedule, personal opt-out, a rename that needs nothing')
  // the same flow for things that are not trips: a delivery (one thing looked up on the web) and a presentation (nothing to look up)
  const delivery = await add({title:'가나정밀 1차 납품',kind:'due',date:'2032-05-20'})
  const talk = await add({title:'고객사 착수 발표',kind:'event',date:'2032-05-22'})
  await refresh(at)
  const cards = await TR.tripsOf({id:a},{now:new Date('2032-04-05')})
  const d = cards.find(x=>x.title==='가나정밀 1차 납품'), t = cards.find(x=>x.title==='고객사 착수 발표')
  assert.equal(d.topic,'납품 준비')
  assert.equal(d.line,'준비할 것: 출하 서류 · 운송 예약 · 검수 일정 확인')
  assert.equal(d.askLabel,'운송 예약 알아봐 줘')
  assert.deepEqual(d.items,[{label:'출하 서류'},{label:'운송 예약',look:true},{label:'검수 일정 확인'}])
  assert.equal(t.topic,'발표 준비')
  assert.equal(t.askLabel,'')
  await api('/agenda/'+t.id+'/trip/ask','POST',{},0,409)
  await api('/agenda/'+d.id+'/trip/ask','POST',{})
  assert.match(looks.at(-1).goal,/부산 화물 운송 업체/)
  assert.doesNotMatch(looks.at(-1).goal,/"preferences"/)
  const soon = notices.filter(n=>n.type==='agenda_trip').length
  await tick('2032-05-13T00:00Z')
  const sent = notices.filter(n=>n.type==='agenda_trip').slice(soon)
  assert.ok(sent.some(n=>n.title.startsWith('발표 준비 · ') && /준비할 것: 발표 자료 · 리허설/.test(n.text)), JSON.stringify(sent))
  console.log('PASS a delivery and a presentation: their own preparation, look only where the model says the web helps')
  // a model that does not answer: no card, asked again after retryMin, at most tries times
  failing = new Set(['부산 출장'])
  const flaky = await add({title:'부산 출장',kind:'event',date:'2032-06-10'})
  await refresh('2032-05-01T00:00Z')
  assert.equal((await q("select prep->>'state' as s from pro_agenda_items where source->>'milestone'=$1",[flaky.id]))[0].s,'failed')
  await refresh('2032-05-01T00:05Z')
  assert.equal(asked.filter(x=>x.title==='부산 출장').length,1)
  ANSWERS['부산 출장']=stay('부산')
  failing = new Set()
  await refresh('2032-05-01T00:11Z')
  assert.equal(asked.filter(x=>x.title==='부산 출장').length,2)
  assert.ok((await TR.tripsOf({id:a},{now:new Date('2032-05-01')})).some(x=>x.title==='부산 출장' && x.topic==='출장 준비'))
  console.log('PASS a judgment that did not come: asked again after retryMin')
  // a milestone already past (written down late, or there before the first deploy): the model is not asked — no card would come of it
  const before = asked.length
  const pastOne = await add({title:'지난 현장 점검',kind:'event',date:'2032-04-20'})
  await refresh('2032-05-01T00:20Z')
  assert.equal(asked.length,before)
  assert.equal((await q("select prep from pro_agenda_items where source->>'milestone'=$1",[pastOne.id]))[0].prep,null)
  // moved to a day ahead: owed again, and asked
  await edit(pastOne,{date:'2032-06-20'})
  await refresh('2032-05-01T00:21Z')
  assert.deepEqual(asked.slice(before).map(x=>x.title),['지난 현장 점검'])
  console.log('PASS a milestone already past is not asked about; moved ahead, it is')
  // a slow model never holds a due reminder back: the run sends first, then asks about the milestones owed (the new cards' first notices
  // go at the next run)
  const order = []
  const slow = { ...deps, notifyUser: async (uid, notice) => { order.push('notice'); notices.push({ uid, ...notice }) },
    prep: { ask: async (system, user) => { order.push('ask'); return ask(system, user) } } }
  await add({ title:'부산 워크숍', kind:'event', date:'2032-06-24' })
  await syncMilestones(new Date('2032-06-20T00:00Z'))
  await fireDue({ now: new Date('2032-06-20T00:01Z'), deps: slow })
  assert.ok(order.includes('notice') && order.includes('ask'), JSON.stringify(order))
  assert.ok(order.lastIndexOf('notice') < order.indexOf('ask'), JSON.stringify(order))
  console.log('PASS the due reminders go before the model is asked')
}
try { await verify() } finally { server.close(); await pool.end() }
