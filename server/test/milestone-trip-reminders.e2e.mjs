// Run in a fresh disposable cluster only, see the change's e2e/README.md.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import express from 'express'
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
const S = await import('../lib/agenda/store.js')
const TR = await import('../lib/agenda/trip.js')
const { lodgingOf } = await import('../lib/agenda/lodging.js')
const { withTenant } = await import('../lib/tenant.js')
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
const [a,b,c,project] = Array.from({length:4},()=>randomUUID())
for (const uid of [a,b,c]) {
  await q("insert into users values ($1,'fixture')",[uid])
  await q("insert into pro_team_members values ('fixture',$1)",[uid])
}
await q("insert into pro_threads(id,user_id,kind,title) values ($1,$2,'project','현장 교육')",[project,a])
await q("insert into pro_project_members values ('fixture',$1,$2,'accepted'),('fixture',$1,$3,'invited')",[project,b,c])
await q("insert into pro_messages(thread_id,role,kind,content) values ($1,'system','note',$2)",[project,{projectMilestones:{items:[]}}])
const notices=[], looks=[]
const deps={ memberHere:async uid=>[a,b].includes(uid),notifyUser:async (uid,notice)=>notices.push({uid,...notice}) }
const tick = time=>fireDue({now:new Date(time),deps})
const ask={wait:true,agent:{},browser:{runBrowserTask:async args=>{
  looks.push(args)
  return {state:'done',summary:'시험용 숙소 후보'}
}}}
const app=express()
app.use(express.json())
const auth=(req,res,next)=>{ req.user={id:[a,b,c][Number(req.get('fixture-user')||0)]}; next() }
app.use('/api',agendaRoutes(auth,{ask}),projectMilestoneRoutes(auth))
const port=process.argv.includes('--screen') ? 19510 : 19512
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
const lodging='/agenda/lodging'
async function verify(){
  const due=await add({title:'교재 제출',kind:'due',date:'2032-03-01',end:'2032-03-12'})
  const trip=await add({title:'부산 교육',kind:'trip',date:'2032-03-12',end:'2032-03-14'})
  await api(panel+'/'+trip.id,'PATCH',{done:true},1,403)
  await q('insert into pro_profile(user_id,agenda) values ($1,$2)',[b,{tz:'America/New_York'}])
  await syncMilestones(new Date('2032-03-01T01:00Z'))
  await Promise.all([tick('2032-03-01T15:00Z'),tick('2032-03-01T15:00Z')])
  assert.equal(notices.length,2)
  const [card]=await TR.tripsOf({id:a})
  assert.equal(card.source.url,'/projects/'+project)
  assert.equal((await TR.tripsOf({id:c})).length,0)
  await api('/agenda/'+card.id+'/trip/done','POST',{},2,404)
  assert.equal((await S.upcoming({id:a},{now:new Date('2032-03-10')})).length,2)
  console.log('PASS HTTP project writes, owner + accepted only, parallel tick, source links')
  await api(lodging,'PUT',{style:'quiet',userId:b})
  assert.equal((await api(lodging,'GET',undefined,1)).style,null)
  assert.equal(await withTenant('elsewhere',()=>lodgingOf(a)),null)
  await api(lodging,'PUT',{style:'pay now'},0,400)
  await api(lodging,'PUT',{style:'station'})
  await api('/agenda/'+card.id+'/trip/ask','POST',{})
  assert.equal(looks.length,1)
  assert.match(looks[0].goal,/역 근처/)
  assert.match(looks[0].goal,/2032-03-14/)
  assert.ok(looks[0].lookOnly && looks[0].noVault && !looks[0].own)
  await api(lodging,'PUT',{style:null})
  assert.equal(await lodgingOf(a),null)
  assert.ok(!JSON.stringify(notices).includes('역 근처'))
  console.log('PASS preference isolation, edit/delete, read-only browser double')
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
  const old = await add({title:'취소 예정',kind:'trip',date:'2032-04-11'})
  await syncMilestones(new Date('2032-03-20T00:03Z'))
  await api(panel+'/'+old.id,'DELETE')
  assert.equal((await TR.tripsOf({id:a},{now:new Date('2032-03-20')})).length,0)
  assert.deepEqual(await tick('2032-04-04T00:00Z'),[])
  console.log('PASS same-day catch-up, rename deduplication, cancellation before next tick')
  const revised = await add({title:'부산 워크숍',kind:'trip',date:'2032-05-12'})
  const refresh = () => syncMilestones(new Date('2032-04-05T00:00Z'))
  await refresh()
  const [personal] = await TR.tripsOf({id:a},{now:new Date('2032-04-05')})
  const state = async () => (await q('select state from pro_agenda_trips where item_id=$1 and user_id=$2',[personal.id,a]))[0]?.state
  await api('/agenda/'+personal.id+'/trip/done','POST',{})
  await edit(revised,{title:'부산 현장 교육'})
  await refresh()
  assert.equal(await state(),'done')
  await edit(revised,{date:'2032-05-13'})
  await refresh()
  assert.equal(await state(),'open')
  await api('/agenda/'+personal.id+'/trip/skip','POST',{})
  await edit(revised,{date:'2032-05-14'})
  await refresh()
  assert.equal(await state(),'not_needed')
  await edit(revised,{kind:'event'})
  await refresh()
  assert.equal(await state(),undefined)
  assert.equal((await q('select 1 from pro_agenda_reminders where item_id=$1 and sent_at is null and cancelled_at is null and slot like \'trip%\'',[personal.id])).length,0)
  console.log('PASS trip rename, reschedule, personal opt-out and conversion to event')
}
try {
  if (process.argv.includes('--screen')) {
    await add({title:'교육 자료 제출',kind:'due',date:new Date(Date.now()+2*86400000).toISOString().slice(0,10)})
    app.use(express.static(dir+'/screen'))
    app.get('/api/config',(_,res)=>res.json({}))
    app.get('/fixture',(_,res)=>res.json({project}))
    app.post('/fixture/tick',async (_,res)=>{await syncMilestones();res.json({ok:true})})
    console.log('READY')
    await once(process,'SIGTERM')
  } else await verify()
} finally { server.close(); await pool.end() }
