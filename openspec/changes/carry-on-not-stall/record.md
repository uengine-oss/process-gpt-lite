# 기록 — carry-on-not-stall

## 요청

- 2026-12-12 19:27 · 대시보드 · 검토자(PO) · 원문은 proposal.md 「요청」. 유형: 결함 수정. 갈래 A(곧바로 구현, 스펙 · 설계는 구현 뒤).

## 조사

- origin/main `ea73a098` 기준. 근거는 코드와 개발 환경의 재현뿐(운영 대화는 보지 않음). 목록은 `research/stall-points.md`.
- 고치기 전 코드의 스냅숏 작업 트리(`/tmp/co-before`, 이 change 의 proposal 커밋)에서 `server/test/carry-on.test.js` 와 이어 하기 탐침을 돌렸다 — `research/before.txt` · `before-p01.txt` · `handback-before.txt`.
  - 「그래」 → 「…그대로 전했어요. 그 말대로 이어서 해요.」, 8초 뒤 승인 카드 `pending`, 작업 카드 `needs_input · approve · 받은 지시: 그래`(S1 · S2).
  - 「어느 노트북을 지울까요?」 보기 카드(S3). 판정 1.2초씩일 때 「요청을 읽는 중」 4.1초(S6). 이어 하기 `wrote` · `busy`(S7 · S8).

## 겹침

- 같은 날 열린 `router-short-answers`(짧은 말을 앞단 라우터가 바로 답하기)가 `server/lib/turnPlan.js` 를 고친다(이 change 와 다른 곳: 앞단 호출 뒤 · 새 함수). 「그래」 같은 말은 작업 판정이 라우터보다 먼저 돈다는 순서를 그쪽도 지켜야 한다 — design.md 「Risks」.
- e2e 카탈로그는 §181(§180 은 먼저 병합된 router-short-answers).

## 진행

- 2026-12-12 · 조사(S1~S11) · 고치기 전 재현.
- 2026-12-12 · 구현: 승인 카드의 입력창 답(0.85, 결제 · 계정 · 보관함 · 로그인 · 사람 확인 제외) · 누름만 받는 카드의 답 문구 · 맥락이 정한 고르기(스킬 `carry-on`) · 앞단 계획의 asks · 「어떻게 할지 정하는 중」 · 이어 하기(toTask · 다른 턴 뒤 한 번 더) · 이어 가기 실패의 한 줄 · 작업 카드 「맥락으로 골랐어요」 · 한영 사전.
- 2026-12-12 · 스펙 델타(browser-handoff ADDED 1 · MODIFIED 2, agent-browser MODIFIED 1, turn-plan MODIFIED 2) · design.md · `openspec validate --strict` 통과.
- 검증 · 2026-12-12 20:21 · 단계 A+B · 고칠 것 3 · 물을 것 1 → 곧바로 구현하는 change(verify.md)
- 2026-12-12 · 검증 1차 반영: ① 새 환경 변수 `PRO_QUEUE_APPROVE_BAR` · `PRO_HANDBACK_BUSY_MS` 를 `server/.env.example` 에 ② 입력창 승인은 그 작업 안에서만 덮고, 그 사람 × 사이트의 승인 기억은 카드에서 눌렀을 때만(기억 계약을 바꾸지 않는 닫힌 쪽 — 물을 것 1로 보고) ③ 사람이 시킨 작업의 승인 카드가 결제일 수 있는지를 목표 글의 정규식이 아니라 동작 판정(카드가 묻는 것을 한 번 읽음, 판정이 없으면 누름만)으로. 그 밖: 맥락 고르기 시나리오의 지우기는 「의도 판정이 시키지 않으면 한 번 묻는다」로, 꺼짐 시나리오, 스펙에서 내부 필드 이름 걷기, design 에 여러 대 한계 · 결정 기록 줄.
- 검증 · 2026-12-12 20:34 · 2차 · 고칠 것 0 · 물을 것 1(채팅 승인의 기억 범위 — 보고).

- 2026-12-12 · origin/main 병합(router-short-answers 가 먼저 들어옴): 앞단 계획 JSON 에 `talk` 과 `asks` 를 함께, e2e 카탈로그 이 change 는 §181, turn-plan 델타를 main 의 새 요구 글 위에 다시 씀. 병합 뒤 단위 · 통합(routerShortAnswers 포함) 72/72, 통합 CO 5/5, 화면 F-CO 3/3(사진 다시 찍음).
- 검증 · 3차(병합 뒤) · 고칠 것 1 · 물을 것 1 → 고칠 것: 입력창 승인을 agent-browser 「에이전트가 시작한 작업은 결제 · 보내기 · 게시 · 되돌릴 수 없는 일만 …」 · 「카드에서 승인한 동작의 바로 다음 확인은 …」, browser-handoff 「기다리는 작업은 한 곳에서 답한다」에도 MODIFIED 로 적음.

- 검증 · 4차 · 고칠 것 2 → 누름만 받는 카드의 답에 「입력창으로 답할 수 있는 카드에서 승인 · 거절로 읽히지 않은 말」도, 작업 안에서 덮는 조건(「다음부터 묻지 않기」가 보인 카드)과 agent-browser 「되돌릴 수 없는 일은 처음 한 번만 묻는다 — 판단 차례와 승인 기억」의 「같은 작업 안」을 MODIFIED 로.
- 검증 · 5차 · 고칠 것 1 → 동작 판정은 계정 바꾸기를 지우기와 같은 갈래로 읽어 계정 · 보안 승인이 입력창으로 열리던 길을 닫음: 입력창으로 답할 수 있는 카드를 「그 사람 자신의 항목을 지우는 승인」(「다음부터 묻지 않기」와 같은 판정 — 앞단 모델, 없거나 오지 않으면 누름만)으로 좁힘. 보내기 · 게시도 누름만. 시험 CO-U-10 · CO-I-03 · F-CO-03 을 그 판정에 맞춤, browser-queue-answers 는 main 그대로로 되돌림(그 시험의 결제 카드는 앞단 모델이 없어 누름만).
  - 영상(데모 · 구현 설명)은 좁히기 전에 만든 것이다 — 「결제 · 구매 · 계정 · 보관함은 누름만」이라고 말하고, 그 뒤 보내기 · 해지 · 남의 것도 누름만으로 좁혔다. 시연한 흐름(내 노트북 지우기에 「그래」)은 그대로다.

- 검증 · 6차 · 고칠 것 0 · 물을 것 1(채팅 승인을 다음 작업까지 기억할지 — 사람의 결정).
- 2026-12-12 · 좁힌 뒤 다시: 단위 CO-U 10/10, 통합 CO 5/5, 화면 F-CO 3/3, 이웃 브라우저 시험 39/39(browser-queue-answers 는 main 판 그대로 · BQ-R-14i 제외), 이웃 단위 · 통합 139개 중 RSA-U-02 하나가 같이 돈 시험의 팀원 데이터로 흔들림 — 혼자 돌리면 6/6.

## 시험

사진은 `openspec/specs/browser-handoff/e2e/results/co*.png`(PC 1280 낮 · 밤, 휴대폰 390 — 직접 열어 봄: 빈 화면 · 넘침 · 가림 없음).
- 단위 `server/test/carryOn.test.js` CO-U-01~10 10/10(08 · 09 는 개발 DB).
- 통합 `server/test/carry-on.test.js` CO-I-01~04 · CO-P-01 5/5(개발 DB · 실제 Chromium · 가짜 판정 · 가짜 모델) — `research/after.txt`. 같은 시험을 고치기 전 코드에서 돌린 것이 `research/before.txt`(문제 5개 기록 · CO-I-01~03 실패 · CO-P-01 「요청을 읽는 중」 4.1초 → 고친 뒤 1.2초 뒤 「어떻게 할지 정하는 중」).
- 화면 `e2e/tests/feature/carry-on-not-stall.spec.js` F-CO-01~03 3/3(자체 스택 8975~ · 5375~).
- 이웃 회귀: delete-intent · browserIntent · notebooklm-gate · i18n-dictionary · turnPlan(단위 · 통합) · hitlResume · browser-queue-review 126/126. agentBrowser.test.js 47개 중 1개 실패(「판정을 기억하는 범위」 5 !== 4)는 main(고치기 전 스냅숏)에서도 같은 실패 — 이 change 와 무관.
- 이웃 브라우저 시험(Chromium): `browser-queue-answers` · `browser-parallel-tabs` — 새 판정 질문 둘(맥락 고르기, 사람이 시킨 작업의 승인 카드가 묻는 것의 동작 판정)에 이 시험들의 가짜 판정이 예전처럼 답하게 고침(맥락 고르기 → 「사람이 골라야」, BQ-R-01i 의 결제 카드 → 결제로 읽음). BQ-R-14i(읽기만 하던 에이전트 작업에 「다시해봐」 — 「asks first」 카드에서 기다림)는 origin/main 스냅숏에서도 같은 실패라 빼고 돌림 — 39/39 통과.
- 실제 모델 평가: 돌리지 않음(오케스트레이터가 돌림) — `cd server && NODE_PATH=<word-extractor> node eval/carryOn/measure.mjs <env 파일> 2`(사례 `eval/carryOn/cases.json`: 승인 답 AP 10 · 고르기 CH 7 · 계획 PL 4).

## 승인

- 2026-12-12T21:21:51+09:00 · spec · 비즈니스 · 검토자
- 2026-12-12T21:21:51+09:00 · design · 아키텍트 · 검토자

## 결정

- (물을 것 1, 사람에게) 채팅의 「그래」로 한 지우기 승인을 그 사람 × 사이트의 승인 기억(다음 작업까지)으로도 남길까 — 지금은 닫힌 쪽(안 B: 그 작업 안에서만). 안 A(카드처럼 기억) · 안 C(기억 + 결정 원장 줄 + 거두기 링크)는 결정을 기다림.
- (위임 판단, proposal) 지우기는 처음 한 번 묻고 승인 뒤엔 막지 않는다 — 처음 한 번의 승인 카드는 그대로 두고, 그 답을 입력창으로도 받게 했다. 결제 · 계정 승인은 2026-11-25 결정대로 누름만.
- 검증 · 2026-12-12 20:21 · 단계 A+B · 고칠 것 3 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 20:34 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)

## 영상

- 데모: https://youtu.be/5esDk0aE1eY · 1:34 · 일부 공개 · 휴대폰 390 밤 — 한도로 멈춘 작업에 「삭제할 노트북 선택하자」 → 맥락으로 고름 → 첫 지우기 승인 카드 → 입력창 「그래」로 승인 → 지우고 새 노트북까지. 대역: 판정 모델 · 앞단 계획 · 브라우저 모델의 손놀림(정해 둔 답 — 시험 F-CO 와 같음), 지어낸 노트북 사이트(나레이션 첫 절 · 설명에 밝힘). 원본 `pgpt-pro/demo/product/carry-on-not-stall-demo-ko/`
- 구현 설명: https://youtu.be/XRhDU6aJe-M · 3:01 · 일부 공개 — 문제(캡처를 다시 그린 슬라이드) → 원인(멈추는 자리 열한 곳) → 구성 → 판단 순서 → 새로 정한 것 · 검증에서 고친 것 → 실제 화면(F-CO 사진) → 시험 → 맺음. 원본 `pgpt-pro/demo/explain/`(scripts · diagrams `carry-on-not-stall-ko*`)
- 장면 사진: `openspec/specs/browser-handoff/e2e/results/carry-on-not-stall-demo-ko-frame-01~04.webp`
- 제작 파일 삭제 · 2026-12-12 20:44 · 8곳(데모 폴더 · 설명 업로드 폴더 · explain 의 diagrams · extra · narration · preview · out · scripts) · 66.1MB
- 검증 · 2026-12-12 21:21 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 21:25 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 21:29 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-12 21:34 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
