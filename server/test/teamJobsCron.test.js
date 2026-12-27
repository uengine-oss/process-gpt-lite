// 정기 작업의 주기를 사람이 읽는 말로 (src/components/teamjobs/cron.js — change team-shared-jobs, spec shared-team-jobs)
import test from 'node:test'
import assert from 'node:assert/strict'
import { cronText, cronOf, presets, weekdays } from '../../src/components/teamjobs/cron.js'
import { validCron } from '../lib/teamJobs/rules.js'

const ko = (c) => cronText(c, { en: false })
const en = (c) => cronText(c, { en: true })

test('자주 쓰는 주기를 읽는다', () => {
  for (const [cron, k, e] of [
    ['0 8 * * *', '매일 오전 8시', 'Daily at 8 AM'],
    ['30 18 * * *', '매일 오후 6시 30분', 'Daily at 6:30 PM'],
    ['0 0 * * *', '매일 오전 0시', 'Daily at 12 AM'],
    ['0 12,21 * * *', '매일 오후 12시, 오후 9시', 'Daily at 12 PM and 9 PM'],
    ['0 9 * * 1-5', '평일 오전 9시', 'Weekdays at 9 AM'],
    ['0 9 * * 1,2,3,4,5', '평일 오전 9시', 'Weekdays at 9 AM'],
    ['0 10 * * 0,6', '주말 오전 10시', 'Weekends at 10 AM'],
    ['0 9 * * 1', '매주 월요일 오전 9시', 'Every Monday at 9 AM'],
    ['0 9 * * 0,1,3', '매주 월·수·일요일 오전 9시', 'Every Monday, Wednesday and Sunday at 9 AM'],
    ['0 9-15 * * 1-5', '평일 오전 9시~오후 3시 매시간', 'Weekdays hourly from 9 AM to 3 PM'],
    ['0 * * * *', '매시간', 'Every hour'],
    ['20 * * * *', '매시간 20분', 'Hourly at :20'],
    ['0 * * * 1-5', '평일 매시간', 'Weekdays, every hour'],
    ['0 */2 * * *', '2시간마다', 'Every 2 hours'],
    ['*/10 * * * *', '10분마다', 'Every 10 minutes'],
    ['* * * * *', '1분마다', 'Every minute'],
    ['0 9 1 * *', '매월 1일 오전 9시', 'Monthly on day 1 at 9 AM'],
    ['0 9 1,15 * *', '매월 1일·15일 오전 9시', 'Monthly on day 1 and 15 at 9 AM'],
    ['0 9 1 10 *', '매년 10월 1일 오전 9시', 'Every October 1 at 9 AM'],
    ['0 9 * * 0-6', '매일 오전 9시', 'Daily at 9 AM'],
  ]) { assert.equal(ko(cron), k, cron); assert.equal(en(cron), e, cron) }
})

test('고르게 나뉘지 않는 간격을 「N마다」라고 하지 않는다', () => {
  assert.equal(ko('*/7 * * * *'), '정해진 일정')        // 56분 뒤에는 4분 만에 다시 돈다
  assert.equal(ko('0 */5 * * *'), '하루 5번')
  assert.equal(ko('30 */6 * * *'), '하루 4번')          // 0시 30분부터 — 「6시간마다」만으로는 때를 잘못 읽는다
  assert.equal(ko('0 1/6 * * *'), '하루 4번')
})

test('모르는 모양과 틀린 글은 「정해진 일정」', () => {
  for (const c of ['', null, undefined, 'nonsense', '0 9 * *', '0 9 * * * *', '0 9 * * 7', '60 9 * * *', '0 24 * * *', '0 9 0 * *', '*/0 * * * *', '0 9 L * *', '0 9 * * MON',
    '5-1 9 * * *', '0 9 13 * 5', '0,30 9 * * *', '0 9 1,2,3,4 * *', '0 9 * 3 *', '0 9 1 1,7 *']) assert.equal(ko(c), '정해진 일정', String(c))
  assert.equal(en('nonsense'), 'Set schedule')
})

test('고른 보기는 서버가 받는 cron 이 되고, 읽으면 고른 그대로다', () => {
  for (const p of presets) assert.ok(validCron(cronOf(p.id, { time: '14:05', day: 0 })), p.id)
  assert.equal(ko(cronOf('hourly')), '매시간')
  assert.equal(cronOf('twice', { time: '09:00' }), '0 9,21 * * *')
  assert.equal(cronOf('twice', { time: '15:30' }), '30 3,15 * * *')
  assert.equal(ko(cronOf('weekdays', { time: '08:30' })), '평일 오전 8시 30분')
  for (const d of weekdays) assert.equal(ko(cronOf('weekly', { time: '09:00', day: d.value })), `매주 ${d.label} 오전 9시`)
})

test('시각이 비었거나 틀리면 cron 을 만들지 않는다', () => {
  for (const time of ['', null, '25:00', '9시', '10:75']) assert.equal(cronOf('daily', { time }), '', String(time))
  assert.equal(cronOf('weekly', { time: '09:00', day: 9 }), '')
  assert.equal(cronOf('none', { time: '09:00' }), '')
})
