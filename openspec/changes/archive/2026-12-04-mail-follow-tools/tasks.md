## 1. 일마다 붙일 도구

- [x] 1.1 스킬 규칙 `follow.tools`(keep · hide · hideTools)와 코드의 기본값, 회사 스킬에 표가 없거나 일부만 있을 때 — MF-U-02 · MF-U-05
- [x] 1.2 일마다 남기는 서버 · 숨기는 서버 — MF-U-01(`server/test/mail-follow-tools-cases.json`)
- [x] 1.3 회사 에이전트가 불러오는 서버 이름(회사 행 + 공통 목록 − 꺼 둔 것), 읽지 못하면 시작하지 않음 — MF-U-03 · MF-I-03 「도구를 정하지 못한다」

## 2. 요청의 숨김 목록

- [x] 2.1 회사 설정의 목록 + 턴의 목록을 한 도우미로(더하기만 · 겹치면 한 번 · 50 을 넘으면 보내지 않음) — MF-U-06
- [x] 2.2 후속 작업 요청의 `hidden_tool_servers` · `hidden_tools` — MF-I-01 「회사를 알아보는 턴의 도구」 · MF-I-02 「일마다 남기는 서버」
- [x] 2.3 숨긴 도구가 이름이나 서버로 시작되면 턴을 멈춤 — MF-I-04 「붙이지 않은 도구가 시작된다」
- [x] 2.4 이 턴에는 연결 도구 · 마켓 안내를 붙이지 않음 — MF-I-04

## 3. 받은 메일은 자료로

- [x] 3.1 턴마다 새 표시 줄의 자료 블록, 맺는 줄, AI 채팅의 메일 맥락은 그대로 — MF-U-04 · MF-I-01 · MF-I-02 「요청 안의 받은 메일」
- [x] 3.2 실제 모델로 알아보기 한 번(본문이 다른 곳에 올려 달라고 하는 메일) — `openspec/specs/mail-card-actions/e2e/results/mail-follow-tools-live.md` 「메일 본문이 다른 곳에 올려 달라고 한다」

## 4. 일의 프롬프트

- [x] 4.1 알아보기: 공유 폴더 도구 문장 빼기 · 회의 잡기: 일정 초안 · 검토해서 정리: 「첨부 확인 필요」와 「이 첨부로 묻기」

## 5. 문서 · 회귀

- [x] 5.1 스펙 `mail-card-actions` 요구사항 둘과 e2e 표, 설계 노트 `docs/mail-card-actions/design.md` 2026-12-04 절, 이 변경의 design.md, 카탈로그 §45, 변경 기록
- [x] 5.2 회귀: `mailFollow` · `mailFollow.integration` · `agentTools` · `mailOut.integration` · `ownConversations.integration` · `chatFolders.integration` · `localAgents` · `mailProject.integration` · `hitlResume.integration` · `turnPlan.integration` · `projectPlan.integration`
