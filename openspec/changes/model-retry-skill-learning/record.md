# 로컬 구현 기록

2026-12-15 · 갈래 A · 기존 제안 원문 보존. 구현 커밋 `a9dfacd8`.

- 도구 없는 글 추출 세 유형에 적용했다. 반복 시 외부 행동이 일어날 수 있는 에이전트 턴은 대상에서 제외했다.
- [서버 시험 20건](e2e/results/server.txt), [기존 판정 회귀 8건](e2e/results/skill-mention.txt), [Chromium 1건과 화면 5장](e2e/README.md) 통과 및 확인.
- OpenSpec strict 통과. spec-check는 외부 전송과 실사용 모델 호출 제한에 따라 dry 실행만 했다. 독립 검증 판정은 없다.
- PostgreSQL 전용 권한문과 운영 제공자는 실행하지 않았다. 배포, 검수 요청, 외부 게시, push, PR, 병합은 하지 않았다.
