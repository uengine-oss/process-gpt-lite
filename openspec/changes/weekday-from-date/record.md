## 받은 요청

- 2026-12-11 20:36 · 대시보드 · 검토자. 「요일이 질못됨. 입력단계에서 잘못 입력되었더라도 날짜기준으로 정확한 요일계산필요」 + 캡처 두 장(프로젝트 마일스톤 패널 · 휴대폰 달력 2026년 12월).
- 20:39 PO 가 proposal 을 승인했다(plan-approved). 틀린 요일이 보인 자리는 아직 묻는 중이라, proposal 의 위임 판단대로 전체 조사 범위로 진행했다.

## 조사 — 날짜와 요일을 함께 보이거나 말하는 자리

- 날짜로 계산해 맞던 곳: 마일스톤 칸 · 칩 · 모델에게 보이는 목록, 약속 알림 배지 · 3주 달력, 캘린더 일정 글, 메일 답장 시트, 대화 날짜 구분선, 예약 다음 실행. 캡처의 마일스톤 칸(12. 18.(금) ~ 20.(일))도 여기다.
- 입력의 요일을 옮기던 곳: 영어 화면이 한국어 날짜 글을 옮길 때 원문의 요일을 그대로 썼다(`src/i18n/translate.js`).
- 가장 유력한 원인: **에이전트(deepagents)는 오늘 날짜조차 받지 않았다.** Lite 가 턴 메시지에 날짜를 붙이지 않았고, deepagents(feat/pgpt-lite)의 시스템 프롬프트에도 날짜가 없다. 그래서 AI 답(실라버스 · 일정표)의 요일은 모델의 짐작이거나 입력 글의 요일을 옮긴 것이다. 앞단 라우터는 지금 시각을 받았지만 요일은 없었고, 브라우저 작업 에이전트는 날짜를 받지 않았다.
- 마일스톤 · 약속 · 메일 일정 모델은 오늘(요일 포함)만 받았다. 「12월 18일(목)」처럼 어긋날 때 무엇을 따를지에 대한 지시는 없었다. 원칙 · 시작 카드 · 메일 답장 · 대신 답 · 맡기기 의도 · 단계 초안 · 문서 채우기는 오늘이 없거나 요일 없는 날짜만 받았다.

## 한 일

- **달력(`server/lib/dayCalendar.js` · 스킬 `skills/weekday-calendar`).** 서버가 회사 시간대의 오늘과 달마다 한 줄씩 날짜별 요일을 계산한다(「2026-12 | 1(화) … / 14(월) … 18(금) …」). 지시 글은 스킬에 둔다: 턴용 `turn.md` 「달력으로 요일 · 어긋나면 날짜를 따르고 한 번 알린다 · 달력 밖은 확인 못 하면 요일 생략」, 읽기용 `read.md`. 범위는 `monthsBefore` 1 · `monthsAfter` 3 · `browserMonthsAfter` 1 · `turns` 다.
- **AI 답.** 에이전트에게 가는 턴마다 메시지 끝에 달력 블록을 붙인다. 스킬을 만드는 턴은 빼고, 예약 실행 · 메일 후속 · 프로젝트 방에는 붙인다. 라우터의 지금 시각에 요일을 붙였고, 브라우저 작업은 이번 달 · 다음 달 달력을 자료 메시지로 받는다. 답 글을 정규식으로 고치지 않는다.
- **마일스톤.** 모델 입력에 12달 달력(`project-milestones` 의 `calendarMonths`)을 넣었다. 프롬프트(한 · 영 6개)에 「날짜를 따른다」와 `saidWeekday` · `saidEndWeekday`(글에 적힌 요일 0~6)를 더했다. 서버는 그 숫자를 날짜의 요일과 비교해, 다를 때만 항목에 `said` 를 남긴다. 그러면 칩 끝에 「· 글에는 (목)으로 적혀 있었지만 12. 18.은 (금)이에요」가 붙고, 열린 줄에는 「글에는 (목)으로 적혀 있었어요 — 12. 18.은 (금)」이 보인다. 말로 고치기도 같다. 패널에서 날짜를 고치면 `said` 를 지우고, 이름만 고치면 그대로 둔다. 되돌리면 `said` 도 함께 돌아온다.
- **다른 날짜 읽기.** 약속 알림 · 메일 일정은 입력에 달 단위 달력(`months`, 그 호출의 시간대)을 넣고, 「어긋나면 날짜를 따르고 notes · description 에 한 줄」을 프롬프트에 더했다. 프로젝트 원칙 · 시작 카드 · 메일 답장(계획 · 초안) · 대신 답(답 쓰기) · 맡기기 의도 · 단계 초안 · 문서 채우기 · 단계 화면은 입력에 달력 블록을 넣는다.
- **서버의 요일 계산을 한 곳으로(spec-check B1).** `projectMilestones.weekday · dayOf` 는 `dayCalendar` 를 다시 내보낸다. `calendarEvent.whenText` 와 `agenda/read · store · trip` 의 요일 표는 지웠다.
- **영어 화면.** 한국어 날짜 글을 옮길 때 원문 요일 대신 날짜의 요일을 쓴다. 연도가 없으면 오늘과 가장 가까운 해로 본다.
- SQL · 환경 변수 · 새 서비스 없음.

## 결정 · 번호

- 위임 판단: 틀린 요일이 보인 자리를 답 받기 전까지는 전체 조사 범위로 진행했다(proposal). AI 에게는 도구가 아니라 달력 맥락을 준다(design 결정 1). 어긋나면 날짜를 따른다(요청 원문, 결정 3).
- spec-check: 1차에서 「요일 계산의 두 번째 구현」(B1), 2차에서 「보이는 요일의 시간대」(A1)를 지적받아 문서를 고쳤고, 3차에서 통과했다.

## 시험

- 단위 `server/test/weekdayFromDate.test.js` WD-U-01~06 6/6. 통합 `server/test/weekdayFromDate.integration.test.js` WD-I-01~05(시험 3개) 3/3 — 개발 DB, 가짜 판정 · 모델 · 에이전트.
- 화면 `e2e/tests/feature/weekday-from-date.spec.js` F-WD-01~03 3/3(자체 스택). 사진은 `openspec/changes/weekday-from-date/e2e/`: `f-wd-01-chip-1280` · `f-wd-01-opened-1280` · `f-wd-02-opened-dark-390` · `f-wd-03-answer-1280`.
- 이웃 시험: 마일스톤 단위 PMS-U · 통합 PMS-I-01~10 10/10, 약속 · 메일 카드 · 대신 답 · 메일 답장 · 단계 화면 단위 120/122. 실패 2개(TP-U-11 · 12, `agenda-trip`)는 origin/main 에서도 같게 실패한다. `handoverIntent` · `lang` · `turnPlan` · `projectNote` 62/62는 공용 설치에 `word-extractor` 가 없어 `NODE_PATH` 로 다른 작업 트리의 설치를 빌려 돌렸다.

- 서버 전체 회귀(동시 4개, `NODE_PATH` 로 다른 작업 트리 설치 사용): 약 1,280개를 돌린 뒤 한 파일에서 멈춰 중단했다. 그때까지의 실패는 대부분 파일 단위로 origin/main 작업 트리와 같은 조건에서 다시 돌려 비교했다. 아래 파일들은 두 쪽의 실패가 같았다.
  - `agentBrowser.integration` 25/29 실패
  - `agenda-review.integration` RV-I-11 · `agenda-review2.integration` R2-I-03
  - `planSites` PS-U-04 · `browser-files` BQ-F-06
  - `browser-queue-answers` BQ-R-14i~16i · `ownConversations.integration` SO-I-10
  - `projectMembers.integration` 은 따로 돌리면 두 쪽 모두 통과했다(동시 실행에서만 흔들림).
  - 그 밖의 파일 단위 실패(`legacyOffice` · `case-control-authz` · `eventStream` 등)는 공용 설치 모듈 · 기존 실패 목록과 같은 종류이며, 이 변경이 고친 모듈을 쓰지 않는다.

## 실제 모델 평가(오케스트레이터가 돌림)

- `cd server && WD_EVAL_ENV=<PRO_LLM_* 가 든 .env> node eval/weekday/measure.mjs --n 1 --out /tmp/weekday-eval.json`
- 에이전트 답 10사례(판정 모델이 「요일이 맞다」 · 「어긋남을 알렸다」를 따로 판정)와 마일스톤 채우기 5사례(날짜 · 끝날 · 적힌 요일)로 잰다. 기준은 두 묶음 모두 90%다. 대역 모델로 실행 흐름만 확인했다(실제 모델 결과는 없음).

## 남은 것

- 틀린 요일이 보인 정확한 자리(사용자 답 대기). 그 자리가 이 change 의 범위 밖이면 이어서 고친다.
- 이미 저장된 AI 답 · 파일 · 원칙 글의 요일은 그대로다(새로 쓰는 글부터 맞음).
- 약속 알림 · 메일 일정의 어긋남은 모델이 메모에 한 줄 남기는 데까지다(칩 알림 없음).

## 영상

- 데모(대역 — 방 판정 · 모델 · 에이전트는 가짜, 채팅 답은 미리 적은 녹음 응답 · 화면 · 서버 · 개발 DB 는 실제): https://youtu.be/NBaetZAxu8U (2:03, 일부 공개)
- 구현 설명: https://youtu.be/08yJ7fv37cw (3:32, 일부 공개)
- 원본 폴더: `pgpt-pro/demo/product/weekday-from-date-demo-ko/`(record.mjs · sections.json · cut.json · upload.json · NOTES.md) · `pgpt-pro/demo/explain/`(slug `weekday-from-date-ko`) · `pgpt-pro/demo/product/weekday-from-date-explain-ko/`
- 데모 장면: 정하윤(가상)이 「1차 교육은 12월 18일(목)부터 20일(토)까지예요. 마일스톤에 넣어 줘」 → 칩 「… · 글에는 (목)으로 적혀 있었지만 12. 18.은 (금)이에요」 → 패널 12. 18.(금) ~ 20.(일) · 열린 줄의 「글에는 …」 → 채팅 「사내 교육 12월 21일(화)부터 3일 일정표 만들어 줘」에서 에이전트가 받은 메시지 끝의 서버 달력(녹화 도구가 띄움) → 녹음한 답 → 휴대폰 390 밤 화면.
- 스펙 증거: `openspec/changes/weekday-from-date/e2e/weekday-from-date-demo-ko-frame-01~05.webp`, 화면 시험 사진 `f-wd-*.png`
- 녹화 중 찾은 결함: 없음(첫 판은 휴대폰 상자 단추 tap 이 시간 초과 — 녹화 스크립트를 click 으로 바꿔 다시 찍음, 제품 문제 아님).
- 제작 파일 삭제 · 2026-12-11 21:43 · 32곳 · 112.0 MB

## 승인

- 2026-12-11T20:39:16+09:00 · proposal · PO · 검토자
- 검증 · 2026-12-11 20:49 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 계획 검토로 멈춤 (verify.md)
- 검증 · 2026-12-11 20:54 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 계획 검토로 멈춤(표시 줄 이미 있음) (verify.md)
- 검증 · 2026-12-11 20:55 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-11 21:17 · 단계 A+B · 통과 (verify.md)
- 2026-12-11T21:58:00+09:00 · spec · 비즈니스 · 검토자
- 2026-12-11T21:58:00+09:00 · design · 아키텍트 · 검토자

## 검수 요청

- 검수 요청 · 2026-12-11 22:17
