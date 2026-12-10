# 검증 — delete-intent-approve-once (2026-12-10 10:13 · 단계 A+B)

## 요약
proposal, 스펙 델타 넷(agent-browser · scheduled-login-consent · guardrails · scheduled-task-run-and-telegram), design, tasks를 읽었다. 관련 기존 스펙과 바뀐 코드(`server/lib/browserAllows.js` · `scheduleIntent.js` · `index.js` 주소 · `.env.example`)도 대조했다. 판단 차례(차단 → 의도 → 승인 기억 → 묻기)는 proposal · 스펙 · design에서 같은 말을 하고, 기존 요구의 시나리오도 빠짐없이 옮겼다. 모순이나 원칙 위반(❌)은 찾지 못했다. 문서 안의 작은 어긋남은 둘이다. design §10은 「새 환경 변수 없음」이라고 적었는데 §5a에서 `PRO_INTENT_*` 둘이 새로 생겼다. 그리고 SQL 081이 설치 문서에 없다. 둘 다 ⚠️로 남긴다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 판단 차례가 문서마다 같은가 | proposal 「What Changes」 1~4 = agent-browser ADDED 「되돌릴 수 없는 일은 처음 한 번만 묻는다」 1~4 = design §1 | ✅ | — |
| A1-2 | 회사가 직접 「묻기」로 정한 지우기는 기억으로 건너뛴다 | guardrails MODIFIED 「…정책 엔진의 항목이다」 · agent-browser ADDED · design §1(사용자가 고른 안 A) | ✅ | 사용자가 이미 정했다. 결정 원장 한 줄도 구현됨(`browser.js:3883`) |
| A1-3 | design 안에서 환경 변수 말이 어긋남 | design §10 「새 환경 변수 없음」 ↔ §5a `PRO_INTENT_MAX_TOKENS` · `PRO_INTENT_JUDGE_MS`(`server/.env.example:51-52`, `browser.js:1336`) | ⚠️ | §10을 「새 환경 변수 둘(기본 1900 · 15000, .env.example에 적음)」로 고친다 |
| A1-4 | 끊긴 동의 작업을 「다시 하기」로 이을 때 기억을 쓰는지 | scheduled-login-consent 「동의받은 예약 실행의 지우기는…」의 「다시 하기」 단락은 「회사 가드레일 항목대로(기본 묻기)」라고만 적음 ↔ agent-browser ADDED는 「사람 × 호스트 기억을 쓴다」 | ⚠️ | SLC 단락에 「(지우기는 그 사람 × 호스트의 승인 기억을 따른다)」를 한 줄 더한다 |
| A1-5 | proposal의 기억 범위 「동작 갈래」와 design의 「내 항목 지우기만」 | proposal 「위임 판단」 ↔ design §2(내 항목 지우기만으로 좁힘) | ✅ | design이 더 좁게 잡았고 까닭도 적었다 |
| A2-1 | 요구마다 시나리오가 있는가 | 처음 묻기 DIA-U-01, 의도 DIA-U-02, 같은 작업 DIA-U-04, 범위 DIA-U-05, 거두기 · 지문 DIA-U-06, 결제 · 계정 · 남의 것 DIA-U-08, 차단 DIA-U-09, approve DIA-U-10, 예전 예약 DIA-U-14/15, 확인 창 DIA-U-07/21 | ✅ | — |
| A2-2 | 취소 · 기한 · 두 번 답하기 · 권한 없음 | SLC 「취소」(SLC-U-16: 기억 남지 않음) · 기한 SLC-U-15 · 409 `answered` · 다른 사람 404 · DIA-U-17 | ✅ | — |
| A2-3 | 거둔 기억이 다른 서버에서 이미 도는 작업에 남음 | agent-browser ADDED 「저장과 읽기」, design §2 | ⚠️ | 한계로 적었으니 그대로 둔다 |
| A3-1 | 회사 · 사람 분리 | `browserAllows.js` 항목마다 `tenant`(요청 회사 `config.tenantId` = tenantStore), 주인에게만 응답(`index.js:1401-1407`), 예약 기억 주소는 404 | ✅ | — |
| A3-2 | 한도 · 저장 공간 | 범위마다 여섯 줄, 행마다 60줄(`ROW_MAX`) | ✅ | — |
| A3-3 | 설치 문서 | SQL 081은 design §10과 Migration Plan에만 있고 `install/README.md`에는 없음(078은 적혀 있음) | ⚠️ | install/README에 081과 「SQL 전에는 같은 작업 안에서만 기억한다」를 한 줄 적는다 |
| A3-4 | 다국어 · 휴대폰 | `readOnlyHow` 한 · 영, 설정 목록은 390 · 밤 · 영어(DIA-U-17 · F-SLC-04) | ✅ | — |
| A4-1 | MODIFIED가 원래 요구를 빠짐없이 옮겼는가 | guardrails 시나리오 10개 → 델타 10개 + 1개, scheduled-task-run 시나리오 3개 → 3개, SLC 요구 다섯 개 MODIFIED에 RENAMED 하나 | ✅ | — |
| A4-2 | 바뀌지 않은 SLC 「설치 설정과 회사 가드레일이 바깥 상한이다」와 맞는가 | 「되돌릴 수 없는 일의 판정은 동작마다 회사 항목을 다시 읽는다(차단이면 하지 않음)」 — 차례 1과 같음 | ✅ | — |
| A4-3 | 12-09 「그때마다 승인」 대체 | SLC RENAMED 요구 · design 「결정 기록」 D-1210-01 | ✅ | 대체한 까닭을 원문 인용과 함께 적었다 |
| A5-1 | 열린 change edge-step-condition과 겹침 | 그쪽은 edge-condition-run · edge-step-condition 스펙, sql/047. 같은 스펙 · 화면 · API · SQL 번호 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 판정을 새로 만들지 않음 | 기존 의도 판정 `readIntent`에 보기 `by_schedule` · `by_approval`만 더함(design §1) | ✅ | — |
| B1-2 | 새 `browserAllows.js`와 습관(#221)이 비슷한 일을 함 | design §2 「습관과 합치지 않는 까닭(위임 판단)」 — 기준 · 수명 · 거두는 곳이 다르고, 판정 기준(0.7 · 0.15 · 0.4)은 함께 씀 | ⚠️ | 위임 판단으로 까닭을 적었다. 두 번째 구현이라고 보기는 어렵다 |
| B1-3 | 예약 기억을 동의 안에 둠 | `scheduleLogins.js` `state.login.allow` — 동의의 무효 · 만료 · 거두기를 그대로 다시 씀 | ✅ | — |
| B1-4 | 결정 원장 · 정책 엔진을 다시 씀 | `browser.js:3883-3900` | ✅ | — |
| B2-1 | 같은 상태를 두 곳에서 다룸 | 사람 기억은 `pro_profile.browser_allows`, 예약 기억은 `state.login.allow`. 읽는 범위를 나눠 적음(동의 실행은 예약 것만, design §2) | ✅ | — |
| B2-2 | `consentFloor`의 `explicit` 표시 | design §4 · §5 — 회사가 직접 정한 것만 넘겨 확인 창 이중 카드를 고침. 결제 · 보내기 · 게시 바닥은 그대로(DIA-U-12) | ✅ | — |
| B3-1 | 사람 말을 정규식으로 읽는 코드를 걷어 냄 | `wantsRunNow` 삭제(`scheduleIntent.js:2-3`, `agent.js:1169`), 회귀 시험 `mobile-review-1121.test.js:49-51` | ✅ | — |
| B3-2 | 이 change 밖에 남은 낱말 규칙 | `scheduleIntent.js:9-23` `telegramIntent`(정규식) — 11-21부터 있던 것 | ⚠️ | 이번 범위는 아니다. 따로 change를 연다 |
| B3-3 | 새 코드가 오류 문구를 정규식으로 읽음 | `browserAllows.js:20` `noColumn`이 SQLSTATE `42703` 다음에 메시지 정규식(`/does not exist\|column/`)도 봄. 같은 꼴이 저장소에 이미 있음(`localAgents/steps.js:696`) | ⚠️ | 구조 값인 `42703`만으로 충분하다. 메시지 정규식은 뺀다 |
| B3-4 | 오류 응답 | `index.js:1402,1407`이 500에 `e.message`를 그대로 돌려줌 | ⚠️ | 서버 기록에만 남기고 정해진 문구로 답한다 |
| B3-5 | design 형식 | sequenceDiagram(§1), classDiagram(§9), 배포 flowchart(§10), 「여러 사용자 · 여러 대」 절(§9) | ✅ | — |
| B3-6 | 권한은 서버가 확인 | `remember`는 서버가 표시한 카드에서만 받음(`index.js:1391-1392`), 기억 주소는 `req.user.id`에만 | ✅ | — |
| B3-7 | 여러 대 | 기억은 DB에만, 한 문장으로 덧붙여 씀, 예약 기억은 조건부 갱신, 의도 판정 때마다 다시 읽음 | ✅ | — |
| B4-1 | 요구가 설계에 다 반영됐는가 | 판단 차례 §1, 기억 §2, 예약 할 일 §3, 바닥 §4, 확인 창 §5/5a, approve §6, 예전 예약 §7, 지금 실행 §8 — 요구마다 결정이 있음 | ✅ | — |
| B4-2 | 설계가 요구에 없는 일을 하는가 | §5a 의도 판정 한도 · 기다림은 agent-browser MODIFIED 「에이전트가 시작한 작업은…」에 반영됨 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 10:13 · 단계 all · 모델 opus · 104초 · docs=30083a85ba22aea8 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
