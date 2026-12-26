// The BPMN a demo definition is saved with (change process-board-map-bpmn — the board's 「BPMN」 view draws a Process GPT definition from the
// XML its designer saves, proc_def.bpmn): the demo definitions (salesBoardDemo · costReviewDemo) are written in the shape the designer saves
// as JSON (activities · gateways · events · sequences), so their XML is made from that JSON the way the map draws its processes
// (lib/ontology/casebpmn.js createBpmnXml — left to right, a lane per role). Example data only; the product never calls this.
// (the drawing itself is the product's since change company-process-examples: an example turned on saves its definition's XML with it)
export { defBpmn as demoBpmn } from '../lib/examples/company/bpmn.js'
