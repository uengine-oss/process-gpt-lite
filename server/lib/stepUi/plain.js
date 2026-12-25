// 모델 없이 서버가 만드는 입력 화면 — 같은 A2UI, 같은 카탈로그, 같은 렌더러 (change process-board-case-flow, design.md D8). 단계를 열면 이것이 먼저
// 보여 곧바로 쓸 수 있고, 모델이 만든 화면이 오면 바꾼다. 모델이 꺼졌거나 · 늦거나 · 틀린 화면을 내도 이것으로 낸다: 사람이 낼 길이 없는 때는 없다.
//   칸   — 정한 것 그대로(지도 단계의 결과 한 칸). 자기 양식이 있는 단계는 칸이 없다(양식이 그대로 있고, 여기는 결정 단추만).
//   단추 — 갈래(ways.js)마다 하나, 정의의 순서대로. 첫 길이 으뜸 단추.
import { CATALOG_ID } from './catalogInfo.js'

export const plainIdOf = (surfaceId) => `${surfaceId}_plain`
export const isPlain = (surfaceId) => String(surfaceId || '').endsWith('_plain')

// fields: [{key, label, value}] (long texts) · ways: ways.js → a createSurface message
export function plainSurface({ surfaceId, fields = [], ways = [] }) {
  const components = [], top = [], row = []
  for (const f of fields) {
    components.push({ id: `f_${f.key}`, component: 'TextField', label: f.label, variant: 'longText', value: { '@path': `/form/${f.key}` } })
    top.push(`f_${f.key}`)
  }
  ways.forEach((w, i) => {
    components.push({ id: `b${i}_text`, component: 'Text', text: w.label },
      { id: `b${i}`, component: 'Button', variant: i === 0 ? 'primary' : 'default', child: `b${i}_text`, action: { event: { name: w.event } } })
    row.push(`b${i}`)
  })
  components.push({ id: 'buttons', component: 'Row', children: row })
  return { version: '1.0', createSurface: { surfaceId: plainIdOf(surfaceId), catalogId: CATALOG_ID, sendDataModel: true,
    components: [{ id: 'root', component: 'Column', children: [...top, 'buttons'] }, ...components],
    dataModel: { form: Object.fromEntries(fields.map((f) => [f.key, typeof f.value === 'string' ? f.value : ''])) } } }
}
