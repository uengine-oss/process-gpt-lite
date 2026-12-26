// 정의(JSON — activities · gateways · events · sequences)를 보드의 「BPMN」 보기가 그리는 XML 로 (패키지를 설치할 때 proc_def.bpmn 에 저장한다). 지도가 자기
// 프로세스를 그리는 것과 같은 그리기(ontology/casebpmn.js createBpmnXml)를 쓴다: 왼쪽에서 오른쪽으로, 역할마다 한 줄.
import { createBpmnXml } from '../ontology/casebpmn.js'

const GATEWAY = { parallelGateway: ['ParallelGateway', 'bpmn:parallelGateway'], inclusiveGateway: ['InclusiveGateway', 'bpmn:inclusiveGateway'] }
const EVENT = { startEvent: 'StartEvent', endEvent: 'EndEvent' }

export function defBpmn(def = {}) {
  const roleOf = new Map((def.activities || []).map((a) => [a.id, a.role]))
  // a gateway or an event sits in the lane of the step next to it (the one before; for a start, the one after)
  const before = (id) => (def.sequences || []).filter((s) => s.target === id).map((s) => roleOf.get(s.source)).find(Boolean)
  const after = (id) => (def.sequences || []).filter((s) => s.source === id).map((s) => roleOf.get(s.target)).find(Boolean)
  const lane = (id, fallback) => fallback || before(id) || after(id) || def.roles?.[0]?.name || ''
  const elements = [
    ...(def.events || []).map((e) => ({ elementType: 'Event', id: e.id, name: e.name || '', role: lane(e.id, e.role), type: EVENT[e.type] || 'IntermediateThrowEvent' })),
    ...(def.activities || []).map((a) => ({ elementType: 'Activity', id: a.id, name: a.name, role: a.role, type: 'UserActivity', description: a.description || '' })),
    ...(def.gateways || []).map((g) => {
      const [type, gateWayType] = GATEWAY[g.type] || ['ExclusiveGateway', 'bpmn:exclusiveGateway']
      return { elementType: 'Gateway', id: g.id, name: g.name || '', role: lane(g.id, g.role), type, gateWayType }
    }),
    ...(def.sequences || []).map((s) => ({ elementType: 'Sequence', id: s.id, source: s.source, target: s.target, condition: s.condition || '', ...(s.name ? { name: s.name } : {}) })),
  ]
  return createBpmnXml({ processDefinitionId: def.processDefinitionId, processDefinitionName: def.processDefinitionName, roles: def.roles || [], data: [], elements }, true)
}
