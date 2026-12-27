// 정기 작업의 주기를 사람이 읽는 말로, 그리고 고른 보기를 5자리 cron 으로 (change team-shared-jobs). 시각은 모두 한국 시간이다 —
// 서버의 예약(server/lib/scheduler.js)이 읽는 그대로. 확실히 아는 모양만 말로 옮기고, 나머지는 「정해진 일정」이라고만 한다(틀린 말보다 낫다).
//   cronText('0 9 * * 1-5') → '평일 오전 9시'     cronText(x, { en: true }) → 'Weekdays at 9 AM'
// 요일과 시각은 엮이는 수가 많아 사전(i18n/ko-en.json)에 맡기지 않고 여기서 두 말로 만든다. 화면의 말은 <html lang> 을 따른다.
const screenEn = () => typeof document !== 'undefined' && document.documentElement?.lang === 'en'

const DAY_KO = ['일', '월', '화', '수', '목', '금', '토']
const DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const RANGE = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 6]]
const MANY = 3   // 시각 · 날짜를 이만큼까지는 하나씩 적는다

// 한 자리의 값들(작은 것부터). 모두면 '*', 읽지 못하면 null
function values(field, [min, max]) {
  const out = new Set()
  for (const part of field.split(',')) {
    const m = /^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/.exec(part)
    if (!m) return null
    const step = m[2] === undefined ? 1 : Number(m[2])
    let [a, b] = m[1] === '*' ? [min, max] : m[1].split('-').map(Number)
    if (b === undefined) b = m[2] === undefined ? a : max
    if (!step || a < min || b > max || a > b) return null
    for (let v = a; v <= b; v += step) out.add(v)
  }
  const list = [...out].sort((x, y) => x - y)
  return list.length === max - min + 1 ? '*' : list
}
// 처음부터 끝까지 같은 간격이면 그 간격(하루 · 한 시간을 고르게 나눌 때만)
function every(list, size) {
  if (list.length < 2 || list[0] !== 0) return 0
  const step = list[1]
  return size % step === 0 && list.length === size / step && list.every((v, i) => v === i * step) ? step : 0
}
const run = (list) => list.length > 1 && list.every((v, i) => !i || v === list[i - 1] + 1)
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i])

function clock(h, m, en) {
  if (en) return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`
  return `${h < 12 ? '오전' : '오후'} ${h > 12 ? h - 12 : h}시${m ? ` ${m}분` : ''}`
}
const listEn = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

// 하루 안의 때: { text, often } — often 은 하루 내내 되풀이하는 것(「매일」을 붙이지 않는다)
function timePart(min, hour, en) {
  if (min === '*' || min.length > 1) {
    const step = min === '*' ? 1 : every(min, 60)
    if (!step || hour !== '*') return null
    return { often: true, text: step === 1 ? (en ? 'Every minute' : '1분마다') : en ? `Every ${step} minutes` : `${step}분마다` }
  }
  const m = min[0]
  if (hour === '*') return { often: true, text: en ? (m ? `Hourly at :${String(m).padStart(2, '0')}` : 'Every hour') : m ? `매시간 ${m}분` : '매시간' }
  if (hour.length <= MANY) return { text: en ? `at ${listEn(hour.map((h) => clock(h, m, en)))}` : hour.map((h) => clock(h, m, en)).join(', ') }
  const step = every(hour, 24)
  if (step && !m) return { often: true, text: en ? `Every ${step} hours` : `${step}시간마다` }
  const a = clock(hour[0], m, en), b = clock(hour[hour.length - 1], m, en)
  if (run(hour)) return { text: en ? `hourly from ${a} to ${b}` : `${a}~${b} 매시간` }
  return { count: true, text: en ? `${hour.length} times a day` : `하루 ${hour.length}번` }
}
// 어느 날: '' = 날마다
function dayPart(dom, mon, dow, en) {
  if (dom === '*' && mon === '*') {
    if (dow === '*') return ''
    if (same(dow, [1, 2, 3, 4, 5])) return en ? 'Weekdays' : '평일'
    if (same(dow, [0, 6])) return en ? 'Weekends' : '주말'
    const days = [...dow].sort((x, y) => (x || 7) - (y || 7))   // 월요일부터
    return en ? `Every ${listEn(days.map((d) => DAY_EN[d]))}` : `매주 ${days.map((d) => DAY_KO[d]).join('·')}요일`
  }
  if (dow !== '*' || dom === '*' || dom.length > MANY) return null
  if (mon === '*') return en ? `Monthly on day ${listEn(dom)}` : `매월 ${dom.map((d) => `${d}일`).join('·')}`
  if (mon.length === 1 && dom.length === 1) return en ? `Every ${MONTH_EN[mon[0] - 1]} ${dom[0]}` : `매년 ${mon[0]}월 ${dom[0]}일`
  return null
}

export function cronText(cron, { en = screenEn() } = {}) {
  const other = en ? 'Set schedule' : '정해진 일정'
  const f = String(cron ?? '').trim().split(/\s+/)
  if (f.length !== 5) return other
  const v = f.map((x, i) => values(x, RANGE[i]))
  if (v.some((x) => !x)) return other
  const time = timePart(v[0], v[1], en), day = dayPart(v[2], v[3], v[4], en)
  if (!time || day === null) return other
  if (!day) return time.often || time.count ? time.text : `${en ? 'Daily' : '매일'} ${time.text}`
  return en && (time.often || time.count) ? `${day}, ${time.text[0].toLowerCase()}${time.text.slice(1)}` : `${day} ${time.text}`
}

// ── 고르기(주기 변경 요청) ─────────────────────────────────────────────
// at: 시각을 고르나 · day: 요일을 고르나. 「하루 두 번」은 고른 시각과 열두 시간 뒤다
export const presets = [
  { id: 'hourly', label: '매시간', at: false, day: false },
  { id: 'twice', label: '하루 두 번', at: true, day: false },
  { id: 'daily', label: '매일', at: true, day: false },
  { id: 'weekdays', label: '평일 하루 한 번', at: true, day: false },
  { id: 'weekly', label: '매주', at: true, day: true },
]
export const weekdays = [1, 2, 3, 4, 5, 6, 0].map((v) => ({ value: v, label: `${DAY_KO[v]}요일` }))

// 고른 것 → 5자리 cron(한국 시간). 시각이 잘못됐으면 ''
export function cronOf(id, { time = '09:00', day = 1 } = {}) {
  if (id === 'hourly') return '0 * * * *'
  const t = /^(\d{1,2}):(\d{2})/.exec(String(time || ''))
  const h = t ? Number(t[1]) : -1, m = t ? Number(t[2]) : -1
  if (h < 0 || h > 23 || m > 59) return ''
  if (id === 'twice') return `${m} ${[h, (h + 12) % 24].sort((a, b) => a - b).join(',')} * * *`
  if (id === 'daily') return `${m} ${h} * * *`
  if (id === 'weekdays') return `${m} ${h} * * 1-5`
  const d = Number(day)
  return id === 'weekly' && Number.isInteger(d) && d >= 0 && d <= 6 ? `${m} ${h} * * ${d}` : ''
}
