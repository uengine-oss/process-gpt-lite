// A made-up project with much said in it — for the measurement (measure.mjs), the tests and the screen test of 「목표 정하기」
// (change goals-draft-from-history). 회사 · 사람 · 숫자는 모두 지어낸 것이다. What the goals are is said in a few places only: the first
// messages, two of the files, the principles; the rest is the long everyday talk a real room fills up with.
import crypto from 'node:crypto'
import JSZip from 'jszip'

export const TITLE = '견적 회신 자동화 시범'
export const NOTE = { intent: '고객 견적 회신을 자동화해 하루 안에 답한다', deliverables: [{ text: '시범 결과 보고서' }], constraints: [{ text: '고객 자료는 회사 밖으로 내보내지 않는다' }], decisions: [{ text: '시범 대상은 자주 나가는 부품 3종이다' }] }
export const MILESTONES = [[14, '시범 시작'], [45, '중간 점검'], [75, '시범 결과 보고']]

const FIRST = [
  ['user', '견적 문의가 오면 회신까지 지금은 평균 3일이 걸려요. 시범이 끝나면 하루 안에 나가야 합니다.'],
  ['agent', '회신이 늦어지는 단계를 먼저 나눠 보겠습니다. 접수, 도면 확인, 단가 산출, 결재의 네 단계로 기록을 모아 주시면 어디에서 멈추는지 보여 드릴게요.'],
  ['user', '최종 결정은 구매팀장이 해요. 구매팀장은 단가 오류가 줄지 않으면 넓히지 않겠다고 했습니다.'],
  ['agent', '알겠습니다. 회신 시간과 함께 단가 오류도 세겠습니다.'],
]
const ASKS = ['단가표에서 지난달과 달라진 품목을 뽑아 줘', '이 문의 답장 초안을 써 줘', '어제 회의에서 나온 말을 정리해 줘', '도면 번호가 빠진 문의를 찾아 줘', '표의 줄 간격을 좁혀 줘', '생산팀에 보낼 안내문을 다듬어 줘', '엑셀에서 합계가 맞는지 봐 줘']
const PARTS = ['브래킷', '베어링 하우징', '플랜지', '커버', '스페이서', '기어 축']
const long = (i, n) => { let s = `요청하신 ${ASKS[i % ASKS.length].replace(/ 줘$/, '')} 일을 마쳤습니다.\n`; for (let k = 0; s.length < n; k++) s += `- ${PARTS[(i + k) % PARTS.length]} ${100 + ((i * 37 + k * 53) % 900)}번: 문의 ${1 + ((i + k) % 6)}건, 접수 ${8 + (k % 9)}시, 도면 ${k % 3 ? '있음' : '없음'}, 담당 부서 확인 ${k % 4 ? '끝남' : '기다림'}, 메모 「${['재질을 다시 물었음', '수량이 바뀜', '납기 확인 중', '포장 방법을 물어봄'][k % 4]}」\n`; return s.slice(0, n) }
// n: how many messages the room has
// (other rooms, to see that the prompt is not fitted to the one above: another trade, whose why is said but not called a purpose · small jobs only, no why at all)
export const ROOMS = {
  training: [['user', '신입이 들어올 때마다 선임이 일주일씩 붙어서 같은 설명을 되풀이해요. 그동안 선임 일이 밀립니다.'], ['agent', '되풀이하는 설명을 먼저 모아 보겠습니다.'], ['user', '다음 달 입사자부터는 첫 주에 혼자 보고 따라 할 수 있는 자료가 있었으면 해요.'], ['agent', '설비 켜기, 점검표 쓰기, 보고 올리기의 순서로 나눌게요.'], ['user', '설비 켜기부터 해 주세요. 사진을 많이 넣어 주세요.']],
  chores: [['user', '이 표의 줄 간격을 좁혀 줘'], ['agent', '줄 간격을 좁혔습니다.'], ['user', '둘째 열을 가운데로 맞춰 줘'], ['agent', '가운데로 맞췄습니다.'], ['user', '글꼴을 한 단계 키워 줘'], ['agent', '키웠습니다.']],
}
export function messages(n = 160, first = FIRST) {
  const out = first.map(([role, text]) => ({ role, text }))
  for (let i = out.length; i < n; i++) out.push(i % 2 ? { role: 'agent', text: long(i, 700 + ((i * 311) % 2100)) } : { role: 'user', text: `${ASKS[(i / 2) % ASKS.length]}. ${PARTS[i % PARTS.length]} 쪽부터 부탁해요.` })
  return out
}

const x = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
export async function docx(paragraphs) {
  const z = new JSZip()
  z.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
  z.file('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
  z.file('word/document.xml', `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.map((p) => `<w:p><w:r><w:t>${x(p)}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`)
  return z.generateAsync({ type: 'nodebuffer' })
}
const FILES = [
  ['시범_추진계획.docx', ['견적 회신 자동화 시범 추진계획', '단가 오류를 월 12건에서 3건 이하로 줄인다.', '시범 기간은 석 달이며 대상은 자주 나가는 부품 3종이다.', '영업팀은 매주 월요일에 회신 시간을 확인한다.']],
  ['영업팀_요구사항.docx', ['영업팀 요구사항', '영업팀 담당자가 견적 초안을 직접 고쳐서 내보낼 수 있어야 한다.', '고친 내용은 다음 견적에 반영한다.']],
  ...['주간보고_1주차.md', '주간보고_2주차.md', '문의_접수_양식.md', '부품_목록.csv', '회의록_1차.md', '회의록_2차.md', '안내문_초안.md'].map((n, i) => [n, [long(i + 3, 5200)]]),
]
export const files = () => Promise.all(FILES.map(async ([name, lines]) => ({ name, buf: name.endsWith('.docx') ? await docx(lines) : Buffer.from(lines.join('\n')), type: name.endsWith('.docx') ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'text/plain' })))

// The room in the database, its files in the storage → { threadId, keys }. n · withFiles: a smaller one
export async function seed({ q, admin, userId, n = 160, withFiles = true, title = TITLE, first = FIRST }) {
  const [{ id: threadId }] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'project',$2) returning id::text`, [userId, title])
  const list = messages(n, first), t0 = Date.now() - n * 3600_000
  for (const [i, m] of list.entries()) await q(`insert into pro_messages (thread_id, role, kind, content, created_at) values ($1,$2,'text',$3,$4)`, [threadId, m.role, { text: m.text }, new Date(t0 + i * 3600_000)])
  const keys = []
  for (const [i, f] of (withFiles ? await files() : []).entries()) {
    const key = `eval/${crypto.randomUUID()}${f.name.slice(f.name.lastIndexOf('.'))}`
    const { error } = await admin.storage.from('files').upload(key, f.buf, { contentType: f.type })
    if (error) throw error
    keys.push(key)
    await q(`insert into pro_messages (thread_id, role, kind, content, created_at) values ($1,'agent','file',$2,$3)`, [threadId, { name: f.name, key, size: f.buf.length, type: f.type }, new Date(t0 + (20 + i * 12) * 3600_000)])
  }
  return { threadId, keys, chars: list.reduce((s, m) => s + m.text.length, 0) }
}
