# 아키텍처 결정 기록(ADR) 목록

이 저장소의 아키텍처 결정 기록은 OpenSpec 변경의 설계 문서다(2026-12-04부터). 각 변경의 `design.md`가 그 변경의 ADR이며, 아카이브한 뒤에는 `openspec/changes/archive/YYYY-MM-DD-<변경>/design.md`로 남는다. 이 폴더에는 목록만 둔다.

- 작성 방법 · 절 구성 · 그림(Mermaid 구조 · 흐름 · 배포): 스키마 `openspec/schemas/spec-driven-lite`(`openspec instructions design`으로 확인한다)
- 작성 시점 · 본문 규칙: `openspec/config.yaml`의 「아키텍처 결정 기록」 · `rules.design`
- 변경을 아카이브하는 PR에서 아래 표에 한 줄을 추가한다. 결정을 바꾸면 새 변경을 만들고, 기존 줄의 상태만 바꾼다.

| 날짜 | 제목 | 상태 | 링크 |
|---|---|---|---|
| 2026-12-02 | 사이트 읽기 결과가 오지 않아도 로그인되지 않은 빈 브라우저에서 읽기만 하지 않는다 | 채택 | [design.md](../changes/archive/2026-12-02-site-reading-signin/design.md) |
| 2026-12-02 | 같은 서비스의 범위는 브라우저 스킬의 호스트로 정하고, 스킬이 없으면 모델이 실제 작업이 이루어지는 호스트를 답한다 | 채택 | [design.md](../changes/archive/2026-12-02-service-boundary-in-skills/design.md) |
| 2026-12-03 | LiteLLM의 채팅 외 모델은 공통 Lite MCP 서버 `pgpt-models`로 에이전트에게 제공한다 — 첫 도구는 서버의 받아쓰기 | 채택 | [design.md](../changes/archive/2026-12-03-litellm-models-tool-server/design.md) |
| 2026-12-03 | 브라우저 작업 카드의 소유 서버와 임대를 데이터베이스에 저장하고, 소유 서버가 사라지면 「끊김 — 다시 하기」로 정확히 표시한 뒤 사람이 누르면 카드에서 이어 간다 | 채택 | [design.md](../changes/archive/2026-12-03-browser-task-lease/design.md) |
| 2026-12-03 | 프로젝트 계획의 도구는 사람이 말한 사이트로 보고, 읽기만 하던 에이전트 작업은 사람의 말로 이어 갈 때 사이트를 다시 정한다 | 채택(결정 7의 기준 · 결정 8의 답 읽기는 2026-12-04에 바뀜) | [design.md](../changes/archive/2026-12-03-plan-sites-and-carry-on/design.md) |
| 2026-12-04 | 앞단 모델이 판단 과정을 글로 쓴 뒤 붙인 JSON을 읽고, 의도 판정은 사람이 시킨 쪽 근거의 합으로 판단한다 | 채택 | [design.md](../changes/archive/2026-12-04-intent-covering-sum/design.md) |
| 2026-12-04 | 브라우저 작업의 판정은 앞단 모델에 답의 JSON 스키마로 먼저 묻고, 답이 없으면 빠른 모델이 한 번 받친다 | 채택 | [design.md](../changes/archive/2026-12-04-judge-structured-gate/design.md) |
| 2026-12-04 | 출장 준비 — 약속별 · 사람별로 모델이 평가하고 규칙으로 결정하며, 알림은 약속 알림의 행을 함께 사용 | 채택 | [design.md](../changes/archive/2026-12-04-agenda-trip-prep/design.md) |
| 2026-12-04 | 메일 답장 — 사람이 정할 것은 초안보다 먼저 A2UI 화면으로 묻고, 말로 답하면 칸에 채운 뒤 사람이 확인해야 초안을 쓴다 | 채택 | [design.md](../changes/archive/2026-12-04-mail-reply-ask/design.md) |
| 2026-12-04 | 텔레그램에 연결하지 못하는 서버는 키로 접근을 제한한 중계를 거친다 — 주소는 Bot API 형식 유지, 사유는 「relay」로 구분 | 제안 | [design.md](../changes/archive/2026-12-04-telegram-relay/design.md) |
| 2026-12-04 | 메일 후속 작업은 해당 작업만의 대화에서 필요한 도구 서버만으로 실행하고(나머지는 요청의 숨김 목록에 넣음), 외부에서 온 글은 턴마다 새 표시 줄로 둘러싼 자료 블록으로 넣으며, 그 대화는 다른 턴의 맥락으로 쓰지 않는다 | 채택 | [design.md](../changes/archive/2026-12-04-mail-follow-tools/design.md) |
| 2026-12-04 | 메일 후속 작업 턴은 허용 목록으로 실행한다 — 그 일에 쓰는 도구 서버와 도구 이름(에이전트 서비스의 기본 도구 포함)만 붙이고, 허용 목록을 지원하지 않는 에이전트 서비스에는 보내지 않는다 | 채택 | [design.md](../changes/archive/2026-12-04-mail-follow-allowlist/design.md) |
| 2026-12-05 | 프로젝트 · 대화 지우기는 휴지통으로 보내는 일이다 — 새 테이블 없이 행의 자리를 옮기고, 되돌리기 · 영구 삭제는 휴지통에서 | 채택 | [design.md](../changes/archive/2026-12-05-project-thread-delete/design.md) |
| 2026-12-05 | 안드로이드 앱 — Lite 웹을 감싸고 설정은 데스크톱 앱 방식을 따르며, 루틴 알림은 「강력 알람」으로 받을 때까지 울린다 | 채택 | [design.md](../changes/archive/2026-12-05-android-strong-alarm/design.md) |
| 2026-12-04 | 카드에서 승인한 동작은 바로 다음 그 확인까지 덮고, 사람이 프로젝트에서 한 번 보여 준 브라우저 단계는 「프로젝트 원칙」의 「브라우저 습관」으로 남겨 다음 작업의 의도 판정이 읽는다 | 채택 | [design.md](../changes/archive/2026-12-04-browser-habits/design.md) |
