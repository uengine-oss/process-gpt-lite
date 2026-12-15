import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { opsFromModel, applyOps, diff, undoOn } from '../lib/projectMilestones.js'
import { askGoal, tripSlots } from '../lib/agenda/trip.js'
import { slotsFor } from '../lib/agenda/remind.js'

const cases = JSON.parse(readFileSync(new URL('./milestone-trip-cases.json', import.meta.url)))
const it = { id: 'b0000001', title: '현장 교육', date: '2032-03-17', kind: 'trip' }
const plan = { ...it, kind:'project', source:{ type:'trip' }, allDay:true, tz:'America/New_York' }

for (const c of cases) test('MTR 모델 대역 · '+c.name, () => {
  const { add } = opsFromModel({ milestones:[{ ...it, kind:c.input, done:true }] })
  assert.equal(add[0].kind,c.kind)
  assert.equal(add[0].done,undefined)
})
test('MTR 완료는 명시적인 변경이고 되돌릴 수 있다', () => {
  const list = {items:[it]}
  const op = {change:[{id:it.id,done:true}]}
  assert.ok(!applyOps(list,op).items[0].done)
  const completed = applyOps(list,op,{person:true})
  assert.ok(completed.items[0].done)
  assert.ok(!undoOn(completed,diff(list,completed)).items[0].done)
})
test('MTR DST 전후 현지 아침과 당일 첫 동기화', () => {
  const now = new Date('2032-03-01')
  const slots = tripSlots(plan,{now,fresh:false})
  assert.deepEqual(slots.map(x=>x.dueAt.toISOString()),['2032-03-10T14:00:00.000Z','2032-03-14T13:00:00.000Z'])
  assert.equal(slotsFor(plan,{now:new Date('2032-03-17T12:00Z')})[0].dueAt.toISOString(),'2032-03-17T12:00:00.000Z')
  assert.deepEqual(slotsFor(plan,{now:new Date('2032-03-18T04:01Z')}),[])
  assert.deepEqual(tripSlots(plan,{now,prefs:{on:false}}),[])
})
test('MTR 교통만 조회하거나 선호를 지우면 조회 자료에 기준이 없다', () => {
  const goal = (needs,style) => askGoal(plan,{needs},{style,lang:'en'})
  assert.match(goal(['lodging'],'business'),/Business hotel/)
  assert.doesNotMatch(goal(['transport'],'business'),/lodging_preference/)
  assert.doesNotMatch(goal(['lodging'],null),/lodging_preference/)
})
