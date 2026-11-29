// 한빛정밀(지어낸 회사)의 Classic 정의 「견적 요청 처리」 — 시험 ontology-classic.test.js · ontology-classic.e2e.mjs · ontology-simulate.e2e.mjs 가 함께 쓴다.
// as Process GPT saved it (proc_def.definition: activities · sequences · gateways · events · roles)
export const QUOTE_DEF = () => ({
  processDefinitionId: 'hanbit_quote', processDefinitionName: '견적 요청 처리', description: '고객 견적 요청부터 회신까지',
  data: [{ name: 'amount', type: 'number' }],
  roles: [{ name: '영업', endpoint: '', resolutionRule: '' }, { name: '재무', endpoint: '', resolutionRule: '재무팀 담당자' }, { name: '대표', endpoint: ['b0b0b0b0-0000-4000-8000-000000000001'], resolutionRule: '' },
    { name: 'AI 리서처', endpoint: 'agent-1', resolutionRule: '' }],
  events: [{ id: 'start', name: '견적 요청 도착', type: 'startEvent' }, { id: 'end', name: '끝', type: 'endEvent' }, { id: 'end_rejected', name: '반려 종료', type: 'endEvent' }],
  gateways: [{ id: 'gw_amount', name: '금액', type: 'exclusiveGateway' }, { id: 'gw_ceo', name: '대표 결정', type: 'exclusiveGateway' }, { id: 'start', name: '견적 요청 도착', type: 'startEvent' }],
  activities: [
    { id: 'receive', name: '요청 접수', role: '영업', type: 'userTask', tool: 'formHandler:hanbit_quote_receive_form', agentMode: 'none', description: '요청 메일의 품목 · 수량을 확인해요.', checkpoints: [] },
    { id: 'research', name: '자료 조사', role: 'AI 리서처', type: 'userTask', agentMode: 'complete', orchestration: 'deepagents', description: '단가 이력을 찾아요.', skills: ['price-history'] },
    { id: 'draft', name: '견적서 작성', role: '영업', type: 'userTask', tool: 'formHandler:hanbit_quote_draft_form', agentMode: 'draft', orchestration: 'pgpt-pro-onto',
      description: '견적서 양식에 단가 · 수량 · 납기를 채워요.', instruction: '지난 견적 단가를 먼저 확인한다.', checkpoints: ['단가는 지난 견적과 비교', '납기 기재'], duration: 2 },
    { id: 'finance', name: '재무 검토', role: '재무', type: 'userTask', agentMode: 'none', description: '1천만 원 이상 견적의 마진을 봐요.' },
    { id: 'ceo', name: '대표 승인', role: '대표', type: 'userTask', agentMode: 'none' },
    { id: 'reply', name: '고객 회신', role: '영업', type: 'userTask', agentMode: 'none', inputData: ['견적서'] },
  ],
  sequences: [
    { id: 's1', source: 'start', target: 'receive', condition: '' },
    { id: 's2', source: 'receive', target: 'research', condition: '' },
    { id: 's3', source: 'research', target: 'draft', condition: '' },
    { id: 's4', source: 'draft', target: 'gw_amount', condition: '' },
    { id: 's5', source: 'gw_amount', target: 'finance', condition: '1천만 원 이상', properties: '{"conditionFunction": "amount >= 10000000"}' },
    { id: 's6', source: 'gw_amount', target: 'ceo', condition: '1천만 원 미만' },
    { id: 's7', source: 'finance', target: 'ceo', condition: '' },
    { id: 's8', source: 'ceo', target: 'gw_ceo', condition: '' },
    { id: 's9', source: 'gw_ceo', target: 'reply', condition: '승인' },
    { id: 's10', source: 'gw_ceo', target: 'end_rejected', condition: '반려' },
    { id: 's11', source: 'reply', target: 'end', condition: '' },
  ],
})
