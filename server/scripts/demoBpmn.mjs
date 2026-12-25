// The BPMN a demo definition is saved with (change process-board-map-bpmn — the board's 「BPMN」 view draws a Process GPT definition from the
// XML its designer saves, proc_def.bpmn): the demo definitions (salesBoardDemo · costReviewDemo) are written in the shape the designer saves
// as JSON (activities · gateways · events · sequences), so their XML is made from that JSON the way the map draws its processes
// (lib/ontology/casebpmn.js createBpmnXml — left to right, a lane per role). Example data only; the product never calls this.
import { createBpmnXml } from '../lib/ontology/casebpmn.js'

const GATEWAY = { parallelGateway: ['ParallelGateway', 'bpmn:parallelGateway'], inclusiveGateway: ['InclusiveGateway', 'bpmn:inclusiveGateway'] }
const EVENT = { startEvent: 'StartEvent', endEvent: 'EndEvent' }

export function demoBpmn(def = {}) {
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
