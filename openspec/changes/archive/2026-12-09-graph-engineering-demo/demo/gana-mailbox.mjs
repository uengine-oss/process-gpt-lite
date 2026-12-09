// 가나공간(지어낸 실내 설계 · 시공 회사)의 데모 메일함 — 데모 A 「메일함이 일의 그래프가 된다」.
// 저장소의 고정 메일함(server/scripts/fixtures/ax-demo-mailbox.json — gen-ax-demo-mailbox.mjs 가 고정 난수로 만든 90일 치)을 읽어 메모리에서 사본을 만든다.
// 바꾸는 것은 메일함 주인의 이름 · 주소, 회사 사람들의 주소, 대화 인계의 건 번호뿐이다. 원본 파일은 고치지 않는다.
//   주인(원본 파일의 owner) → 윤가람(pro-rt-graph-demo-a@uengine.org) · 회사 사람 pro-ax-<x>@ → pro-rt-graph-demo-<x>@
// 고객 · 거래처는 원본 그대로(지어낸 이름, 예약된 example 도메인만). 원본의 주인 이름 · 주소는 이 파일에 적지 않고 원본에서 읽는다.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
export const REPO = path.resolve(here, '../../../..')
export const FIXTURE = path.join(REPO, 'server/scripts/fixtures/ax-demo-mailbox.json')
export const TEMPLATES = path.join(REPO, 'server/scripts/fixtures')
export const TENANT = 'graph-demo-a'
export const OWNER = 'pro-rt-graph-demo-a@uengine.org'
export const OWNER_NAME = '윤가람'
const SRC_TENANT = 'ax-demo'

// the cast of the copy: the owner and the teammates (the same fictional teammates as the original, new addresses)
export const CAST = {
  a: { email: OWNER, name: OWNER_NAME, role: '제안팀장', admin: true },
  doyun: { email: 'pro-rt-graph-demo-doyun@uengine.org', name: '이도윤', role: '영업' },
  minji: { email: 'pro-rt-graph-demo-minji@uengine.org', name: '김민지', role: '디자이너' },
  seoyeon: { email: 'pro-rt-graph-demo-seoyeon@uengine.org', name: '박서연', role: '재무 담당' },
  yuna: { email: 'pro-rt-graph-demo-yuna@uengine.org', name: '최유나', role: '영업' },
  jiho: { email: 'pro-rt-graph-demo-jiho@uengine.org', name: '한지호', role: '영업' },
  hana: { email: 'pro-rt-graph-demo-hana@uengine.org', name: '정하나', role: '영업' },
}
export const ROLES_ALL = { 제안팀장: 'a', 영업: 'doyun', 디자이너: 'minji', '재무 담당': 'seoyeon' }

// what of the original's owner the copy must not keep: the name, the address, the address's local part, the chat case ids
function originalOf(src) {
  const owner = String(src.owner)
  return { owner, name: src.people?.[owner]?.name || null, local: owner.split('@')[0], domain: owner.split('@')[1] }
}

// the original mailbox → the copy (a new object; the file is read only)
export function ganaMailbox(file = FIXTURE) {
  const src = JSON.parse(fs.readFileSync(file, 'utf8'))
  const o = originalOf(src)
  // the company's own addresses (the owner's domain) → this copy's
  const inside = new RegExp(`[a-z0-9.-]+@${o.domain.replace(/\./g, '\\.')}`, 'g')
  const addr = (a) => (a === o.owner ? OWNER : `pro-rt-graph-demo-${a.split('@')[0].split('-').pop()}@${o.domain}`)
  const fix = (v) => {
    if (typeof v === 'string') {
      let s = v.replace(inside, (m) => addr(m)).replaceAll(`chat:${SRC_TENANT}:`, `chat:${TENANT}:`)
      if (o.name) s = s.replaceAll(o.name, OWNER_NAME)
      return s
    }
    if (Array.isArray(v)) return v.map(fix)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [fix(k), fix(x)]))
    return v
  }
  const out = fix(src)
  out.owner = OWNER
  return out
}

// a check for the public repository: nothing of the original owner is left in the copy (read from the original, not written here)
export function leftovers(box, file = FIXTURE) {
  const o = originalOf(JSON.parse(fs.readFileSync(file, 'utf8')))
  const s = JSON.stringify(box)
  return [o.name, o.owner, `${o.local}@`, `chat:${SRC_TENANT}:`].filter((w) => w && s.includes(w)).map((w, i) => `original #${i + 1}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const box = ganaMailbox()
  const left = leftovers(box)
  console.log(JSON.stringify({ owner: box.owner, mails: box.mails.length, chat_handovers: box.chat_handovers.length, people: Object.keys(box.people).filter((k) => k.endsWith('@uengine.org')), left }, null, 1))
  if (left.length) process.exit(1)
}
