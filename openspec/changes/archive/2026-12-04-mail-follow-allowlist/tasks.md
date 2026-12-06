## 1. 허용 목록

- [x] 1.1 스킬 규칙 `follow.tools.allowTools`(일마다 쓰는 도구 이름)와 코드의 기본값(없으면 이름으로 허용하는 도구 없음) — MF-U-02
- [x] 1.2 일마다 허용 목록 = 남기는 서버 + 쓰는 도구 이름(숨길 이름은 뺌) — MF-U-01(`server/test/mail-follow-tools-cases.json`의 `allowTools`)
- [x] 1.3 요청 metadata에 `allowed_tool_servers` · `allowed_tools`(비어 있어도 둘 다), 목록마다 50개까지 — MF-U-06 · MF-I-02 · MF-I-04 · F-MF-02
- [x] 1.4 단추로 시작한 턴: 사람에게 묻는 도구는 숨기고 허용 목록에서 뺀다 — MF-U-10

## 2. 지원 확인

- [x] 2.1 `/mcp/common`의 `capabilities`를 서버 이름과 함께 읽음(읽지 못하면 없음) — MF-U-03 · MF-U-12
- [x] 2.2 허용 목록 키가 없으면 누른 자리에서 503 `tools_unsupported`, 카드 · 채팅에 남지 않음 — MF-U-03 · MF-I-03 「에이전트 서비스가 허용 목록을 지원하지 않는다」
- [x] 2.3 그 대화로 가는 다음 턴도 보내지 않고 같은 이유를 남김 — MF-U-13 · MF-I-06

## 3. 그 대화로 가는 다음 턴 · 턴 중 확인

- [x] 3.1 다음 턴의 허용 목록 = 그 일의 허용 목록 + 사람에게 묻는 도구, 보내는 쪽 목록과는 교집합 — MF-U-06 · MF-U-13 · MF-I-06 「알아본 대화에서 이어서 말한다」
- [x] 3.2 허용 목록 밖의 도구가 시작되면 턴을 멈춤 — MF-U-06 · MF-I-04 「붙이지 않은 도구가 시작된다」

## 4. 문서

- [x] 4.1 스펙 `mail-card-actions`의 두 요구사항과 시나리오
- [x] 4.2 ADR(이 폴더의 `design.md` — 구조 · 흐름 그림), 설계 노트 `docs/mail-card-actions/design.md`, `SKILL.md`, 변경 기록, 시험 카탈로그
