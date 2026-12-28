// Made-up projects read to the end — for the measurement of the limits (read.mjs) and the tests (test/projectRead*.test.js) (change goals-board).
// 회사 · 사람 · 문서 · 날짜는 모두 지어낸 것이다.
//   contract   대화의 앞부분은 계약 이야기뿐이다. 이루려는 것과 과제는 긴 계획서의 뒤쪽 표에, 마지막 일정은 그림에만 있다. 한 날짜는 회의록과 계획서가 다르다
//   license    계약을 맺는 것이 정말 이 프로젝트의 목적이다. 맺으면 끝난다
//   fair       엑셀의 색칠한 셀로만 일정이 있다. 부스 계약은 준비하는 일이다
//   big        contract 에 긴 대화를 더한 것(조각의 수를 채워 걸리는 시간을 본다)
// → { title, messages: [{ role, text }], files: [{ name, buf }], aim: 'result' | 'contract' — what its purpose is, tasks: [{ text, starts?, due, near? — days it may be off }] }
import fs from 'node:fs'
import JSZip from 'jszip'
import { messages as talk } from './room.mjs'

const x = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
const RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', zipped = (z) => z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
const rels = (list) => `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${RELS}/${type}" Target="${target}"/>`).join('')}</Relationships>`
// parts: a paragraph 'text' · a table [[cell]] (a cell: text, or { text, fill, span }) · { picture: png }
export async function docx(parts) {
  const z = new JSZip(), pics = parts.filter((p) => p?.picture)
  const cell = (c) => { const { text = '', fill, span } = typeof c === 'string' ? { text: c } : c; return `<w:tc><w:tcPr>${span ? `<w:gridSpan w:val="${span}"/>` : ''}${fill ? `<w:shd w:val="clear" w:fill="${fill}"/>` : ''}</w:tcPr><w:p><w:r><w:t>${x(text)}</w:t></w:r></w:p></w:tc>` }
  const body = parts.map((p) => (Array.isArray(p) ? `<w:tbl>${p.map((r) => `<w:tr>${r.map(cell).join('')}</w:tr>`).join('')}</w:tbl>` : p.picture ? `<w:p><w:r><w:drawing><a:blip r:embed="p${pics.indexOf(p)}"/></w:drawing></w:r></w:p>` : `<w:p><w:r><w:t>${x(p)}</w:t></w:r></w:p>`))
  z.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
  z.file('_rels/.rels', rels([['r1', 'officeDocument', 'word/document.xml']]))
  z.file('word/document.xml', `<?xml version="1.0"?><w:document ${W}><w:body>${body.join('')}</w:body></w:document>`)
  z.file('word/_rels/document.xml.rels', rels(pics.map((_, i) => [`p${i}`, 'image', `media/p${i}.png`])))
  pics.forEach((p, i) => z.file(`word/media/p${i}.png`, p.picture))
  return zipped(z)
}
// slides: [{ text: [paragraph], picture? }]
export async function pptx(slides) {
  const z = new JSZip()
  z.file('ppt/presentation.xml', `<?xml version="1.0"?><p:presentation xmlns:p="p" xmlns:r="${RELS}"><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="s${i + 1}"/>`).join('')}</p:sldIdLst></p:presentation>`)
  z.file('ppt/_rels/presentation.xml.rels', rels(slides.map((_, i) => [`s${i + 1}`, 'slide', `slides/slide${i + 1}.xml`])))
  slides.forEach((s, i) => {
    z.file(`ppt/slides/slide${i + 1}.xml`, `<?xml version="1.0"?><p:sld xmlns:p="p" xmlns:a="a" xmlns:r="r">${s.text.map((t) => `<a:p><a:r><a:t>${x(t)}</a:t></a:r></a:p>`).join('')}${s.picture ? '<a:blip r:embed="p1"/>' : ''}</p:sld>`)
    if (s.picture) { z.file(`ppt/slides/_rels/slide${i + 1}.xml.rels`, rels([['p1', 'image', `../media/s${i + 1}.png`]])); z.file(`ppt/media/s${i + 1}.png`, s.picture) }
  })
  return zipped(z)
}
// pages: [{ text (ASCII), picture: true — a grey one }]
export function pdf(pages) {
  const px = '\x80'.repeat(400 * 200), font = 3 + pages.length * 2, stream = (dict, s) => `<<${dict}/Length ${s.length}>>\nstream\n${s}\nendstream`
  const objs = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Kids[${pages.map((_, i) => `${3 + i * 2} 0 R`).join(' ')}]/Count ${pages.length}>>`,
    ...pages.flatMap((p, i) => [`<</Type/Page/Parent 2 0 R/MediaBox[0 0 500 500]/Contents ${4 + i * 2} 0 R/Resources<</Font<</F ${font} 0 R>>/XObject<</I ${font + 1} 0 R>>>>>>`, stream('', `BT /F 20 Tf 50 400 Td (${p.text}) Tj ET${p.picture ? ' q 400 0 0 200 50 100 cm /I Do Q' : ''}`)]),
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>', stream('/Type/XObject/Subtype/Image/Width 400/Height 200/ColorSpace/DeviceGray/BitsPerComponent 8', px)]
  let s = '%PDF-1.4\n'
  const at = objs.map((o, i) => { const a = s.length; s += `${i + 1} 0 obj\n${o}\nendobj\n`; return a }), x = s.length
  return Buffer.from(`${s}xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((a) => `${String(a).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`, 'latin1')
}
export const picture = () => fs.readFileSync(new URL('./schedule.png', import.meta.url))
export const PICTURE_TASKS = [['통합 시험', '2027-04-12', '2027-04-23'], ['사용자 교육', '2027-04-26', '2027-05-07'], ['2공장 확대 적용', '2027-05-10', '2027-06-04']]

// ---------- contract ----------
const C = '계약'
const TALK = [
  ['user', `가온식품 쪽에 보낼 용역 ${C}서 초안을 만들어 줘. 발주처 양식에 맞춰서.`], ['agent', `용역 ${C}서 초안을 만들었습니다. 금액과 지급 조건, 지체상금 칸은 비워 두었습니다.`],
  ['user', '지급은 착수 30, 중간 40, 완료 30으로 해 줘.'], ['agent', '지급 조건을 제5조에 넣었습니다.'], ['user', '지체상금은 하루 0.1퍼센트로 하고 상한을 10퍼센트로 해 줘.'], ['agent', '제12조를 고쳤습니다.'],
  ['user', '비밀유지 조항이 우리 쪽에만 걸려 있는데 서로 지키는 걸로 바꿔 줘.'], ['agent', '제15조를 양쪽 의무로 고쳤습니다.'], ['user', `${C} 기간은 여섯 달로 하자. 법무 검토를 받을 수 있게 바뀐 곳을 표시해 줘.`], ['agent', '바뀐 곳 네 군데를 표시했습니다.'],
  ['user', '법무에서 하자보수 기간을 1년으로 하라고 했어. 반영해 줘.'], ['agent', '제13조에 반영했습니다.'], ['user', '인지세는 누가 내는지도 넣어 줘.'], ['agent', '각자 절반씩 내는 것으로 제18조에 넣었습니다.'],
  ['user', `${C}서 도장은 1월 8일에 찍었어. 이제 착수 준비하자.`], ['agent', '착수 준비를 시작하겠습니다. 계획서를 올려 주시면 일정을 맞춰 보겠습니다.'],
  ['user', '계획서랑 일정 올렸어. 품질 기록을 아직도 종이로 적어서 감사 때마다 사흘씩 찾는 게 제일 문제래.'], ['agent', '확인했습니다. 회의 자료를 만들 때 참고하겠습니다.'],
  ['user', '회의록 형식을 표로 바꿔 줘.'], ['agent', '표로 바꾸었습니다.'], ['user', '다음 주 회의 안내 메일 문구를 다듬어 줘.'], ['agent', '두 가지로 다듬었습니다.'],
]
const PLAN = [
  ['원료 입고 기록 전산화', '입고 때 적는 항목을 정한다', '품질보증팀', '2027-01-11', '2027-01-22'], ['원료 입고 기록 전산화', '입고 기록 화면을 만든다', '개발사', '2027-01-25', '2027-02-19'], ['원료 입고 기록 전산화', '1공장 입고장에서 시험한다', '품질보증팀', '2027-02-22', '2027-03-12'],
  ['공정 점검표 전산화', '라인마다 다른 점검표를 하나로 맞춘다', '생산팀', '2027-01-18', '2027-02-05'], ['공정 점검표 전산화', '태블릿 입력 화면을 만든다', '개발사', '2027-02-08', '2027-03-05'], ['공정 점검표 전산화', '야간조가 시험한다', '생산팀', '2027-03-08', '2027-03-26'],
  ['온도 이상 알림', '알림의 기준값을 정한다', '설비팀', '2027-02-01', '2027-02-12'], ['온도 이상 알림', '알림 규칙을 만든다', '개발사', '2027-02-15', '2027-03-19'], ['온도 이상 알림', '냉장 창고에서 알림을 검증한다', '설비팀', '2027-03-22', '2027-04-09'],
  ['감사 보고서 자동 작성', '감사 보고서 양식을 확정한다', '품질보증팀', '2027-02-03', '2027-02-17'], ['감사 보고서 자동 작성', '기록에서 보고서를 뽑는 기능을 만든다', '개발사', '2027-02-18', '2027-04-02'], ['감사 보고서 자동 작성', '모의 감사를 한다', '품질보증팀', '2027-04-05', '2027-04-16'],
]
const SECTIONS = ['현재 업무의 흐름', '현장 면담에서 들은 말', '쓰는 장비와 망 환경', '자료를 옮기는 방법', '보안과 권한', '화면을 만드는 원칙', '시험 방법', '교육 자료', '운영 이관', '위험과 대응']
const LINES = ['라인', '냉장 창고', '포장실', '원료 창고', '검사실', '출하장'], filler = (name, n) => { const out = []; let len = 0; for (let k = 0; len < n; k++) { const s = `${name} ${k + 1}. ${LINES[k % 6]}에서는 하루 ${20 + ((k * 37) % 90)}건을 적고, 적는 데 한 건에 ${2 + (k % 5)}분이 걸린다. 기록지는 ${1 + (k % 3)}부를 만들어 ${['사무실', '현장', '검사실'][k % 3]}에 둔다. 글씨를 알아볼 수 없는 것이 한 달에 ${3 + ((k * 7) % 11)}건 나오며, 그때는 적은 사람에게 다시 묻는다.`; out.push(s); len += s.length } return out }
const CLAUSES = ['목적', '정의', '용역의 범위', '기간', '대금의 지급', '검수', '자료의 제공', '인력', '재위탁', '지식재산', '변경', '지체상금', '하자보수', '해지', '비밀유지', '손해배상', '분쟁', '비용 부담']
export const plan = (rows = PLAN) => docx(['품질 기록 전산화 추진계획서', '1. 이 문서는 가온식품 1공장과 2공장에 적용할 내용을 적는다.', ...SECTIONS.flatMap((s, i) => [`${i + 2}. ${s}`, ...filler(s, 2600)]),
  '12. 이루려는 것', '감사에 필요한 품질 기록을 찾는 시간을 사흘에서 10분으로 줄이고, 온도 이상을 그날 안에 처리해 버리는 원료를 월 40건에서 5건 이하로 줄인다.', '13. 과제와 일정', [['과제', '할 일', '맡은 곳', '시작', '끝'], ...rows], '마지막 두 달의 일정은 일정 자료의 그림에 있다.'])
const contract = async () => ({ title: '가온식품 용역', aim: 'result', messages: TALK.map(([role, text]) => ({ role, text })),
  files: [{ name: '용역계약서_초안.docx', buf: await docx([`용역 ${C}서(초안)`, ...CLAUSES.flatMap((c, i) => [`제${i + 1}조(${c})`, ...[1, 2, 3].map((k) => `${k}. 갑과 을은 ${c}에 관하여 서로 협의하여 정하고, 정한 것은 문서로 남긴다. 이 조에서 정하지 않은 것은 관계 법령과 일반 관례를 따르며, 한쪽이 이를 바꾸려면 ${7 + i}일 전에 상대에게 알려야 한다.`)])]) },
    { name: '추진계획서.docx', buf: await plan() }, { name: '일정.pptx', buf: await pptx([{ text: ['품질 기록 전산화 — 확대 일정'] }, { text: ['마지막 두 달'], picture: picture() }]) },
    { name: '착수회의록.md', buf: Buffer.from('# 착수 회의록\n\n- 모의 감사는 품질보증팀 요청으로 2027-04-23에 끝내기로 했다.\n- 결정은 공장장이 한다.\n- 현장 시험은 야간조부터 한다.\n') }],
  tasks: [...PLAN.map(([, text, , starts, due]) => (text === '모의 감사를 한다' ? { text, due, also: '2027-04-23' } : { text, starts, due })), ...PICTURE_TASKS.map(([text, starts, due]) => ({ text, starts, due, near: 7 }))] })

// ---------- license ----------
const DEAL = [['지금 쓰는 수와 기능을 조사한다', '정보팀', '2027-01-12', '2027-01-20'], ['다른 회사 두 곳의 값을 받는다', '구매팀', '2027-01-21', '2027-02-03'], ['값과 기간을 협상한다', '구매팀', '2027-02-04', '2027-02-26'], ['법무 검토를 마친다', '법무팀', '2027-03-02', '2027-03-10'], [`갱신 ${C}을 체결한다`, '구매팀', '2027-03-11', '2027-03-24']]
const license = async () => ({ title: `설계 소프트웨어 ${C} 갱신`, aim: 'contract', messages: [['user', `설계 소프트웨어 ${C}이 3월 말에 끝나. 이번에는 값을 20퍼센트 낮춰서 3년으로 갱신하는 게 목표야. 체결하면 이 프로젝트는 끝이야.`], ['agent', '협상 자료부터 모으겠습니다.'], ['user', '쓰지 않는 자리가 많대. 조사표를 만들어 줘.'], ['agent', '부서마다 쓰는 자리를 적는 표를 만들었습니다.'], ['user', '자동 연장 조항은 꼭 빼야 해.'], ['agent', '요구 사항에 넣었습니다.'], ['user', '협상 계획 올렸어. 일정이 맞는지 봐 줘.'], ['agent', '확인했습니다.']].map(([role, text]) => ({ role, text })),
  files: [{ name: '협상계획.docx', buf: await docx([`설계 소프트웨어 ${C} 갱신 협상 계획`, `지금 ${C}은 2027-03-31에 끝난다. 끊기지 않게 그 전에 새 ${C}을 맺는다.`, ...filler('쓰는 자리', 3000), '일정', [['할 일', '맡은 곳', '시작', '끝'], ...DEAL]]) }], tasks: DEAL.map(([text, , starts, due]) => ({ text, starts, due })) })

// ---------- fair ----------
const WEEKS = ['2027-02-01', '2027-02-08', '2027-02-15', '2027-02-22', '2027-03-01', '2027-03-08', '2027-03-15', '2027-03-22'], later = (d, n) => new Date(Date.parse(d) + n * 86400_000).toISOString().slice(0, 10)
const BARS = [['전시', '전시 제품 고르기', 0, 1], ['전시', '부스 도면 그리기', 1, 3], ['전시', '부스 설치', 6, 6], ['홍보', '초대할 거래처 정하기', 0, 2], ['홍보', '제품 안내서 인쇄', 3, 5], ['상담', '상담 예약 받기', 4, 7], ['상담', '상담 답변 연습', 5, 5]]
const fair = async () => {
  const wb = new (await import('exceljs')).default.Workbook(), ws = wb.addWorksheet('일정')
  ws.addRow(['갈래', '할 일', ...WEEKS.map((d) => `${d} 주`)])
  for (const [team, text, a, z] of BARS) { const r = ws.addRow([team, text]); for (let i = a; i <= z; i++) r.getCell(3 + i).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF3B7DD8' } } }
  return { title: '봄 식품 박람회', aim: 'result', messages: [['user', `박람회 부스 자리 ${C}부터 하자. 신청서 좀 봐 줘.`], ['agent', '신청서의 빈 곳을 채웠습니다.'], ['user', '부스 자리는 정해졌어. 작년에는 명함만 받고 끝났는데 올해는 새 거래처 상담을 30건 이상 하고 싶어.'], ['agent', '상담을 미리 예약받는 방법을 정리하겠습니다.'], ['user', '일정표 올렸어. 색칠한 칸이 그 일을 하는 주야.'], ['agent', '확인했습니다.']].map(([role, text]) => ({ role, text })),
    files: [{ name: '박람회_일정.xlsx', buf: Buffer.from(await wb.xlsx.writeBuffer()) }], tasks: BARS.map(([, text, a, z]) => ({ text, starts: WEEKS[a], due: later(WEEKS[z], 6), near: 3 })) }
}
// (n: how many everyday messages are put between the contract and what came after it)
const big = async (n = 420) => { const r = await contract(); return { ...r, messages: [...r.messages.slice(0, 16), ...talk(n, []), ...r.messages.slice(16)] } }
export const ROOMS = { contract, license, fair, big }

// The room in the database (its files stay in memory: bytes — lib/projectRead.js deps) → { threadId, cards, bytes }
export async function put({ q, userId }, room) {
  const [{ id: threadId }] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'project',$2) returning id::text`, [userId, room.title]), t0 = Date.parse('2027-01-04T00:00:00Z')
  await q(`insert into pro_messages (thread_id, role, kind, content, created_at) select $1, r, 'text', jsonb_build_object('text', t), $4::timestamptz + n * interval '20 minutes' from unnest($2::text[], $3::text[]) with ordinality as x(r, t, n)`, [threadId, room.messages.map((m) => m.role), room.messages.map((m) => m.text), new Date(t0)])
  const cards = {}
  for (const [i, f] of room.files.entries()) cards[f.name] = (await q(`insert into pro_messages (thread_id, role, kind, content, created_at) values ($1,'user','file',$2,$3) returning id::text`, [threadId, { name: f.name, key: `eval/${i}`, size: f.buf.length }, new Date(t0 + (400 + i) * 3600_000)]))[0].id
  return { threadId, cards, bytes: async (c) => { const f = room.files.find((y) => y.name === c.name); if (!f?.buf) throw new Error('not there'); return f.buf } }
}
