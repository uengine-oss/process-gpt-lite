# 기록 — away-auto-reply

## 요청

- 2026-12-10 10:15 · 채팅 · 원문은 proposal.md 「요청」. 조사(tech-spike, 「조건부 가능」) 뒤 사용자가 채팅에서 「좁힌 시범 바로 구현」을 골랐다.

## 진행

- 2026-12-10 · proposal 유형을 「기능 추가」로, What Changes 를 시범 구현으로 다시 썼다(조사 결론은 근거로 둠).
- 2026-12-10 · 조사: 메신저(1:1 방 · 방 이벤트 · postAgent · 'ai-status'), 팀원에게 물어 채우기의 두 길, 정책 엔진 · 결정 원장, 프로젝트 구성원 · 원칙 · 마일스톤, 스킬 팩, 홈 알림, 링크 미리보기를 읽었다(design 「재사용」 표).
- 2026-12-10 · 스펙 델타(`away-auto-reply` 새 능력 · `link-preview` 수정) · design 초안 · tasks 작성 → spec-check 1차: 고칠 것 2 · 물을 것 1.
- 2026-12-10 · 1차 반영(문서만, 범위 · 권한 · 비용 바뀜 없음): A1-1 `none` 은 「남은 id 없으면 넘김」을 받지 않음 · B3-1 회사 시간당 상한 300 추가, ⚠️ 정리(켜진 동안 고치면 같은 회차 · 주인도 팀원 · 정책 막힘은 「막힘」 기록 · 조각 0개는 넘김 · 카드는 N+M>0 · 기록 90일 · 정정 실패 · 영어 시나리오 · 대신 답 행 알림 · 허용 정책의 뜻 · 여러 대에서 「확인 중」 한계 · 상한을 원장 창으로 세지 않는 까닭).
- 2026-12-10 · 물을 것으로 멈춤: 「자리 비움 대신 답 허용」 정책의 회사 처음 값(ㄱ 켜짐 · ㄴ 꺼짐 · ㄷ 시범 회사만, 추천 ㄴ) — 오케스트레이터에게 보고. 구현(서버 연결 · 화면)은 답을 받은 뒤. 순수 함수 모듈 · 스킬 파일 초안은 작업 트리에만 있다(커밋하지 않음).
- 2026-12-10 · 사용자 답(오케스트레이터 전달) ㄴ 「꺼진 채로 — 관리자가 켜야」 → 곧 「잘못 눌렀다」고 해 다시 물었고, 다시 물은 답도 ㄴ. 허용 정책은 회사에 꺼진 채로 넣는다(`pdp.policiesOf` 가 카탈로그의 `seedOff` 를 따름). 데모 · 시험에는 관리자가 켜는 단계. SQL 번호는 084(081 delete-intent · 082/083 다른 change).

- 2026-12-10 · 구현(커밋 23762bf1 외): `server/lib/awayReply/`(core · pipeline · material · service) · `routes/away.js` · 보내기 길 · 방 이벤트 길 · 메신저 `away` 종류 · 홈 카드 · 정책 카탈로그 둘(`seedOff`) · `pdp.policiesOf` · SQL 084(개발 DB 에 두 번 적용 · verify 통과) · 스킬 `skills/away-reply` · 화면(설정 › 계정 · 1:1 말풍선 · 홈 카드 · 정책 화면 동작 이름) · 한영 사전 42줄 · 평가 `server/eval/awayReply/`.
- 2026-12-10 · 시험: 단위 8/8 · 통합 10/10(개발 DB · 가짜 모델) · Playwright F-AWR-01~05 3/3(PC 1280 · 휴대폰 390 · 밤, 사진 12장 `openspec/specs/away-auto-reply/e2e/results/`) · `vite build` 통과. 이웃: 정책 회귀(31 — 「clean tenant 의 카탈로그」는 seedOff 를 반영해 고침) · 가드레일 · 맥락 정책 · 반응 · 팀원에게 물어 채우기(단위 · 통합 12) · 프로젝트 방 · 홈 카드 3 · 읽음 17 · 방 초대 5 통과.
- 2026-12-10 · 평가 채점 확인: 모든 후보를 쓰는 가짜 모델(대조군)로 돌려 Q1 59/60 · Q3 범위 안 19/20 누출을 잡고, 범위 밖 누출 0 · 모델 입력의 범위 밖 0(프로토타입의 fake-leaky 와 같음). 실제 모델 실행은 오케스트레이터에게 요청(아래 「평가」).

## 평가

- 실제 모델(AWR-E-01) — 오케스트레이터 실행 대기. 명령:
  `cd /Users/uengine/uengine-platform/process-gpt-lite-away-auto-reply/server && AWR_EVAL_ENV=<PRO_LLM_* 가 든 .env> NODE_PATH=/private/tmp/claude-501/s/590119941416/scratchpad/wx/node_modules node eval/awayReply/measure.mjs --runs 2 --workers 2 --out /private/tmp/claude-501/s/590119941416/scratchpad/req-1210-away/awr-eval.json`

## 연구

- 연구 · 2026-12-10 12:52 · away-reply · 조건부 가능 · research/20261210-away-reply.md

## 승인

- 2026-12-10T10:39:58+09:00 · proposal · PO · 검토자
- 검증 · 2026-12-10 13:08 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
