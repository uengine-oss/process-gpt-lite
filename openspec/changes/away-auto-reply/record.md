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

- 2026-12-10 · 구현 뒤 검증(14:43) 통과 · ⚠️ 정리: 시간 초과는 오류의 종류(TimeoutError · AbortError)와 마감 시각으로만 가림(오류 문구 정규식 없앰, 시험 더함) · 30일은 시작하는 날을 포함(spec 문구 · 경계 시험) · 미리 보기 상한(10분 20번 · 429)과 그 상한이 서버 메모리라는 한계를 spec · design 에 · 처리 중 주인의 직접 답은 막지 않음(위임 판단) · 범위 정책 설명에 「서버가 먼저 확인하고 원장에 남김」 · 메모 예시의 요일(12/15 는 화요일) 고침. 단위 8 · 통합 10 · 정책 회귀 31 · `vite build` 다시 통과.
- 2026-12-10 · 영상: 하위 에이전트가 화면 시험을 다시 돌리고(F-AWR 3/3) 데모 · 구현 설명을 올림(아래 「영상」). 초안 PR uengine-oss/process-gpt-lite#269.

- 2026-12-10 · 구현 뒤 검증 3차(⚠️ 정리 뒤) 통과. 남은 ⚠️(검수 때 볼 것): 서로 다른 두 질문이 동시에 처리되면 조용한 시간 안에도 넘김 문구가 두 번 나갈 수 있음(A2-2 — 넘김 문구만, 자료는 나가지 않음) · 다른 서버에 붙은 사람에게 「확인 중」이 안 보이는 한계는 design 에만 있음(A1-2). 화면 시험을 다시 돌려(F-AWR 3/3) 사진을 새로 찍음(메모 예시 요일 고침).

## 평가

- 실제 모델(AWR-E-01) — 오케스트레이터 실행 대기. 명령:
  `cd /Users/uengine/uengine-platform/process-gpt-lite-away-auto-reply/server && AWR_EVAL_ENV=<PRO_LLM_* 가 든 .env> NODE_PATH=/private/tmp/claude-501/s/590119941416/scratchpad/wx/node_modules node eval/awayReply/measure.mjs --runs 2 --workers 2 --out /private/tmp/claude-501/s/590119941416/scratchpad/req-1210-away/awr-eval.json`

## 영상

- 데모(대역 — 판정 · 답 쓰기 모델은 시연용 대본, 화면 · 서버 · 개발 DB · 정책 엔진 · 기록 · 홈 카드 · 정정은 실제): https://youtu.be/vXevSr3ZWIM (2:51, 일부 공개) — 가상 회사 소나무랩스. 도윤서의 설정 › 계정에서 「자리 비움 대신 답」이 회사 정책으로 잠겨 있다(「회사 정책으로 꺼져 있어요」). 관리자 권태오가 설정 › 정책에서 꺼져 있던 「자리 비움 대신 답 허용」을 켠다. 도윤서가 기간(오늘~4일 뒤) · ORCA 개편 · 답해도 되는 것 · 답하지 않을 것 · 메모를 고르고, 「ORCA 배포 언제예요?」로 「이렇게 답해요」 미리 보기(자료 7개 · 넘김 문구, 기록 없음)를 확인한 뒤 켠다. 송지후의 1:1 질문에는 「도윤서님 대신 확인 중…」이 나온 뒤 「도윤서님의 에이전트 · 자리 비움 대신 답」이라는 표시가 붙은 일반 텍스트로 답한다(링크 카드 없음). 「연봉 협상 어떻게 됐어요?」에는 고정된 넘김 문구만 보내고, 단체방 「플랫폼팀」에서는 답도 「확인 중」 표시도 기록도 남기지 않는다. 돌아온 도윤서가 끄면 홈에 「자리 비운 동안 대신 답한 것 1건 · 넘긴 것 1건」 카드가 뜨고, 「정정 보내기」를 누르면 송지후의 방에 도윤서 자신의 메시지로 전송된다.
  - 대역: 판정 · 답 쓰기 모델에는 녹화 스크립트가 띄운 대본 모델을 사용했다(시험 F-AWR과 같은 규칙 — 질문에 「배포」가 있으면 운영 반영 · 스테이징 배포 조각을 골라 답하고, 그 밖에는 넘김. 답 쓰기 대본에는 주소 없음). 실제 모델 측정은 별도다(「평가」 AWR-E-01). 대역 사용은 나레이션 첫 절과 영상 설명에 밝혔다. .env · 회사 게이트웨이 키는 쓰지 않았다.
  - 데모 판 1(rec/run.json): 작업 트리 `dca48361` · BFF :9061 · 화면 빌드본 vite preview :5461 · 대역 모델 :9066 · 회사 `away-reply-demo` · 녹화 중 단언 11개 통과 · 페이지 오류 0 · 기록 answered(조각 2) · handoff · 정정함 · 대역 호출 판정 3 · 답 쓰기 2. 데모 계정 `pro-rt-away-reply-a~d@uengine.org`과 회사 `away-reply-demo`의 행은 녹화 뒤 지웠다(users 0 · auth.users 0 · 남은 행 0).
  - 장면 사진: `openspec/specs/away-auto-reply/e2e/results/away-auto-reply-demo-ko-frame-01~07.webp`(정책 켬 · 미리 보기 자료 · 대신 답 · 넘김 · 단체방 조용 · 홈 카드 · 정정 받음).
- 구현 설명: https://youtu.be/kRWQ7bN_NM0 (3:26, 일부 공개) — 문제(사용자 요청 · 보안 우려를 그림으로 다시 표현) · 조사 결론(모델 단독 5~30% · 서버가 먼저 거르고 판정은 넘김만 0/60 · 0/20 · 1% 이하 미입증) · 구성(`lib/awayReply/{core,pipeline,material,service}.js` · `routes/away.js` · 메신저 · 정책 엔진 · SQL 084 · 스킬) · 판단 순서 8단계 · 조건 일곱 ↔ 설계 표 · 설계에서 정한 것(none · 넘김은 60분에 한 번 · 정책은 꺼진 상태로 · 대상이 아니면 기록도 없음) · 실제 화면(F-AWR 사진, 01e 확대) · 시험(단위 8 · 통합 10 · F-AWR 3)과 시험하지 않은 것(실제 모델 평가 실행 대기 · 적응형 공격 레드팀 · 단체방) · 맺음. 화면 사진에 사용된 모델은 시험 대역이라고 그림에 명시했다.
- 화면 시험(다시 돌림 · 2026-12-10 14:46): `e2e/tests/feature/away-reply.spec.js` F-AWR-01~05 3/3 통과(35.5초) — 사진 12장 `openspec/specs/away-auto-reply/e2e/results/f-awr-*.png`(PC 1280 · 휴대폰 390 · 밤). 직접 열어 확인했으며, 빈 화면 · 넘침 · 가림은 없다. 수정한 「켜기」 단추는 `f-awr-01b-settings-preview.png`에서 글자가 세로 가운데에 놓여 있다.
- 원본 폴더(올린 뒤 지움): `pgpt-pro/demo/product/away-auto-reply-demo-ko/` · `pgpt-pro/demo/product/away-auto-reply-explain-ko/` · `pgpt-pro/demo/explain/`(slug `away-auto-reply-ko`)
- 제작 파일 삭제 · 2026-12-10 15:07 · 지운 곳 12곳 · 약 226 MB — `pgpt-pro/demo/product/away-auto-reply-demo-ko/`(녹화 · 편집 · 나레이션 · 최종본, 139 MB) · `away-auto-reply-explain-ko/`(8.4 MB), `pgpt-pro/demo/explain/` 의 `diagrams/away-auto-reply-ko-*.html` 5 · `extra/away-auto-reply-ko-*.png` 7 · `narration/away-auto-reply-ko/` · `preview/away-auto-reply-ko/` · `out/00-away-auto-reply-ko.*` · `out/segments/away-auto-reply-ko/` · `scripts/away-auto-reply-ko.json`, 업로드 화면 사진 `chapters/capture/yt/product-away-auto-reply-*.png` 6, scratchpad 의 녹화용 빌드 `awr-rec-dist` · 작업 기록 `awr-video`. 두 영상은 업로드 뒤 oEmbed 200 을 확인했다.

## 연구

- 연구 · 2026-12-10 12:52 · away-reply · 조건부 가능 · research/20261210-away-reply.md

## 승인

- 2026-12-10T10:39:58+09:00 · proposal · PO · 검토자
- 검증 · 2026-12-10 13:08 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 채팅 요청이라 계획 검토 없이 — 구현자가 고치고, 물을 것은 채팅으로 (verify.md)
- 검증 · 2026-12-10 14:43 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-10 15:09 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-10 15:12
