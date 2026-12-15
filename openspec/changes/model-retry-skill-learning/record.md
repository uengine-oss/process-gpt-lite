# 로컬 구현 기록

2026-12-15 · 갈래 A · 기존 제안 원문 보존. 구현 커밋 `a9dfacd8`.

- 도구 없는 글 추출 세 유형에 적용했다. 반복 시 외부 행동이 일어날 수 있는 에이전트 턴은 대상에서 제외했다.
- [서버 시험 20건](e2e/results/server.txt), [기존 판정 회귀 8건](e2e/results/skill-mention.txt), [Chromium 1건과 화면 5장](e2e/README.md) 통과 및 확인.
- OpenSpec strict 통과. spec-check는 외부 전송과 실사용 모델 호출 제한에 따라 dry 실행만 했다. 독립 검증 판정은 없다.
- PostgreSQL 전용 권한문과 운영 제공자는 실행하지 않았다. 배포, 검수 요청, 외부 게시, push, PR, 병합은 하지 않았다.

## PostgreSQL 권한 시험

- 임시 소켓 전용 PostgreSQL에서 `bash server/test/model-retry-postgres.sh`를 실행했다. SQL 087을 두 번 적용한 뒤 읽기 전용 확인 쿼리가 통과했다. 익명과 인증 역할 각각에서 직접 조회·삽입·수정·삭제가 거절됐다. 같은 실행 ID는 다른 회사나 사용자에게 허용되며 같은 회사와 사용자에게는 중복이 거절됐다. 개별 열에 시험용 읽기 권한을 부여하자 확인 쿼리가 오류를 냈고 롤백 후 재검증도 통과했다.
- 적용 목록과 확인 쿼리는 deploy.json에 기록했다. 운영 DB에는 적용하지 않았다.
