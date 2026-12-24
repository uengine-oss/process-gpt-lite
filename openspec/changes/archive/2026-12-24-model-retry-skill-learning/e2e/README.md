# 시험 증거

2026-12-15 · macOS, Node 25.2.1. [재현 명령](../../../../docs/model-retry-skill-learning/README.md)

| 대상 | 시험 | 격리 범위 |
|---|---|---|
| 전환 순서, 정책·비용 경계, 형식, 거부, 중단, 빈 답 | model-retry.test.js | JSON 사례와 모의 응답 |
| 일반 호출 호환성, 키 거부, 사용량 태그 | model-retry-client.test.js | 실제 클라이언트, 설정·DB·fetch 대역 |
| 중복·권한·회사 경계, 절차 지문, 승인·거절과 재사용 | model-retry.e2e.mjs | Express 19520, 메모리 SQLite, 인증·모델·폴더 대역 |
| 비공개 저장과 실행 사본 | model-retry-private.test.js | 실제 저장 함수와 임시 Git, DB·색인 대역 |
| 요금제·채팅 정책, 응답 판별, + 메뉴, 전송 큐, 중복 요청 | model-retry-chat.test.js, composerPlus.test.js, sendQueue.test.js | SQLite, 합성 모델 |
| 실제 대화 실행과 중단, 동시 실행 선점 | model-retry-turn.mjs | 임시 소켓 전용 PostgreSQL, 합성 모델, 네트워크 차단 |
| 기본 채팅에서 계획 작성과 저장 | F-MR-02 | Chromium, 실제 Composer·Pinia 전송 큐·ModelRetryReply 및 Express 19522, 인증·메시지 저장·모델 대역 |
| 기존 스킬 다듬기 판정 | skillMention.test.js | 기존 판정 대역, 설정과 모델 모듈을 로드 훅으로 격리 |
| 화면에서 전환·거절·승인·재사용 | F-MR-01 | Chromium, 실제 SkillList와 Express 19521, 모의 제공자 |

실제 인증, 운영 모델의 비용과 품질은 시험하지 않았다. HTTP 시험은 SQL의 테이블과 색인 및 실행 쿼리를 사용하고 PostgreSQL 전용 권한문은 제외한다. 알림, 예약, 결제 도구 요청은 대역 응답으로만 주입하고 실행 경로가 없는지 검사한다.

## 화면 시험 결과

F-MR-01 통과 · 14.2초 · 1 worker. 총 6회 모의 호출. 동의를 생략한 첫 실행은 로컬 1회, 저장 거절과 승인 실행은 각각 로컬·Haiku 2회, 승인 후 다른 글은 로컬 1회였다.

[외부 전달 차단](results/blocked.png) · [저장 거절](results/rejected.png) · [절차 미리보기](results/pending.png) · [내 스킬](results/saved.png) · [다음 글에 적용](results/reused.png)

F-MR-02 통과 · 14.9초 · 1 worker. 총 4회 모의 호출. 외부 전달 거부 시 로컬 1회, 승인 전 계획은 로컬·Haiku 2회, 저장 후 회고 계획은 로컬 1회였다.

[+ 메뉴에서 답변 방식과 동의 선택](results/chat-menu.png) · [외부 전달 차단](results/chat-blocked.png) · [전환과 절차](results/chat-pending.png) · [저장 결과](results/chat-saved.png) · [다음 계획에 적용](results/chat-reused.png) · [실제 runTurn 회귀](results/turn.txt)

F-CPL-08의 키보드 경로를 F-MR-02에 추가해 별도로 확인했다. 방향키로 다섯 항목 중 두 번째로 이동하고 Enter로 열었다. 계획 수립 선택 후 Tab으로 확인 단추로 옮겼다. 확인과 Esc 모두 추가 메뉴로 포커스가 돌아왔고 화면 낭독기용 이름에 선택한 방식이 들어갔다. 모의 호출은 총 4회로 유지됐다.
두 화면 모두 승인 전에 본인의 일반 에이전트도 사용할 수 있다는 문구가 표시되는지 검사했다.

## 12월 15일 승인 후 재검증

두 경로를 데스크톱 1280×900과 휴대폰 390×844에서 각각 실행해 네 건이 통과했다. 휴대폰에서는 앱의 어두운 테마 색상과 시험용 배경을 사용했다. 캡처마다 가로 넘침을 확인하고 열리는 중인 메뉴는 전환이 끝난 모습으로 기록했다.

- 채팅의 [외부 전달 차단](results/phone/chat-blocked.png), [선택 메뉴](results/phone/chat-menu.png), [승인 대기](results/phone/chat-pending.png), [저장](results/phone/chat-saved.png), [재사용](results/phone/chat-reused.png)
- 설정의 [외부 전달 차단](results/phone/blocked.png), [저장 거절](results/phone/rejected.png), [승인 대기](results/phone/pending.png), [저장](results/phone/saved.png), [재사용](results/phone/reused.png)

## 12월 17일 실제 Lite 화면 시험

위 F-MR-01 · 02는 구성 요소만 띄운 격리 화면이었다. 이번에는 [model-retry-live.spec.js](../../../../e2e/tests/feature/model-retry-live.spec.js)로 로그인한 실제 Lite의 `/chat` 기본 채팅과 `/settings/skills`에서 같은 흐름을 확인했다. 작업 트리 코드로 자기 스택(BFF + Vite, 회사 `mrsl-live`)을 띄우고 개발 DB에 SQL 090을 적용했다. 모델은 시험 파일이 띄운 OpenAI 호환 대역이다. 로컬 별칭은 계획에서 「완료 조건」을 빠뜨리고, 승인한 절차의 지시를 받으면 채운다.

F-MR-03 · 04 · 05 세 건 통과 · 21.6초 · 1 worker. 같은 날 단위 · HTTP 회귀 37건도 다시 통과했다.

- F-MR-03 (PC 1280): 동의 없이 보내면 로컬 1회 후 「다음 모델 또는 외부 전달 미허용」으로 멈췄다. 동의하자 로컬 → Claude Haiku 순서로 호출했고, 승인 뒤 설정 › 스킬에 「내 스킬 · 비공개」가 생겼다. 다음 회고 계획은 승인한 절차로 로컬 첫 시도에 성공했다. [동의 없이 멈춤](results/live/f-mr-03-blocked-1280.png) · [+ 메뉴와 동의](results/live/f-mr-03-menu-1280.png) · [전환과 절차 제안](results/live/f-mr-03-pending-1280.png) · [저장](results/live/f-mr-03-saved-1280.png) · [설정 › 스킬](results/live/f-mr-03-skills-1280.png) · [다음 계획에 적용](results/live/f-mr-03-reused-1280.png)
- F-MR-04 (PC 1280): 설정 › 스킬 「글에서 항목 추출하기」에서 할 일을 추출했다. 로컬이 원문에 없는 인용을 내 Haiku로 넘어갔고, 저장 안 함은 `rejected`로 남았다. 저장된 개인 스킬 수는 그대로였다. [추출 결과](results/live/f-mr-04-extract-1280.png)
- F-MR-05 (휴대폰 390, 밤): 휴대폰은 홈에서 열려 채팅 탭으로 옮겼다. 카드 세 장과 + 메뉴의 「이번 답변 방식」, 설정 › 스킬 화면에서 가로 넘침이 없었다. [채팅](results/live/f-mr-05-chat-390-dark.png) · [+ 메뉴](results/live/f-mr-05-menu-390-dark.png) · [설정 › 스킬](results/live/f-mr-05-skills-390-dark.png)

### main 병합 · SQL 090으로 번호 변경 뒤 다시 확인 (12월 17일)

main(`087_offer_once.sql`)과 번호가 겹쳐 실행 기록 SQL을 `090_model_retry.sql`(확인 `verify/090_model_retry.sql`)로 옮긴 뒤 다시 돌렸다. 실제 Lite 화면 F-MR-03 · 04 · 05 3/3(위 사진을 새로 찍음), 격리 화면 F-MR-01 · 02 4/4(PC · 휴대폰), 임시 PostgreSQL 16 권한 시험(090을 두 번 적용 · anon · authenticated 직접 접근 거절 · 실행 키 · 열 권한 감지)과 실제 대화 경로 1/1이 모두 통과했다.

같은 날 독립 검증(verify.md)이 찾은 고칠 것 1건 — 승인 뒤 스킬 저장이 실패하면 실행이 `saving`에 남아 화면이 「저장 처리 중」에서 멈추던 것 — 을 고쳤다. 저장이 실패하면 같은 절차의 승인 대기로 되돌리고 500과 안내를 돌려준다. 새 HTTP 시험 「승인 뒤 스킬 저장이 실패하면 승인 대기로 되돌리고 다시 승인할 수 있다」(포트 19524)를 더해 단위 · HTTP 50/50(위 37건 + 이 시험 + `envExample` · `skillMention`), 실제 화면 3/3(32.3초)이 다시 통과했다.

### 회사 설정 · 요금제 등급 · 보관 기한 (12월 17일 사용자 결정 뒤)

사람별 환경 변수를 없애고 회사 설정으로 옮겼다. 관리자는 설정 › 시스템 설정에서 「단계별 모델 전환」을 켜고 단계를 정한다. 단계는 로컬 프렌티스 → 중간 모델 → Claude Haiku → Claude Opus이며, Opus는 기본으로 꺼져 있다. 실행 기록은 기본 90일 뒤 지운다.

- 실제 Lite 화면 F-MR-03 · 04 · 05 3/3(44.6초). F-MR-03은 꺼진 회사의 + 메뉴에 「이번 답변 방식」이 없는 것을 먼저 확인한다. 이어서 관리자가 켜고 로컬 · 중간 · Haiku 모델을 적는다. Opus 칸에도 별칭을 적었지만 꺼져 있어 부르지 않는다. 그다음 로컬 · 중간 모델이 실패하고 Claude Haiku가 성공한 뒤 승인 · 재사용한다. 모델 호출 순서와 Opus를 부르지 않은 것을 확인했다. F-MR-04 추출은 로컬이 실패하고 중간 모델이 성공한다. F-MR-05는 휴대폰 밤 테마에서 관리자 설정 화면을 연다. [관리자 설정 PC](results/live/f-mr-03-admin-1280.png) · [관리자 설정 휴대폰 밤](results/live/f-mr-05-admin-390-dark.png)
- 격리 화면 F-MR-01 · 02 4/4, 단위 · HTTP 53/53. 새 시험은 회사 설정 검증(꺼짐 · 로컬 모델 없음 · 같은 별칭 · 비용 0 · 기한 범위), Opus 기본 꺼짐 · 끈 단계 건너뛰기, 요금제 좌석 등급, 관리자만 설정 읽기 · 쓰기다.
- 임시 PostgreSQL 16 시험도 통과했다. 권한 시험은 090을 두 번 적용하고, 실행 기록과 회사 설정 테이블의 anon · authenticated 직접 접근 거절을 확인한다. 실제 대화 경로 1/1과 보관 기한 정리도 확인했다. 정리 시험에서는 회사 기한 30일과 기본 90일을 섞었고, 10건을 지우고 저장된 기록은 남겼다. 두 번째 실행은 0건이었다.
- 이 설치는 요금제를 쓰지 않아(PRO_LLM_KEYS=off) 실제 화면에서 좌석 등급 제한은 보지 않았다. 등급 제한은 단위 시험으로 확인했다.
