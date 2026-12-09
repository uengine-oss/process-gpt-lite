# 시험과 증거 — 예약마다 로그인 동의

사이트는 지어낸 대역 「노트 서비스」(`server/test/fixtures/noteService.mjs` — 로그인해야 내 노트가 보이고, 2개월이 넘은 노트에 「오래된 노트」가 붙는다)이고,
사람은 지어낸 사람(가나정밀 윤가람)이다. 진짜 계정 · 사이트는 쓰지 않는다.

## 단위 (모델 · 판정 · 가드레일은 가짜)

```bash
cd server && node --test test/scheduleLogins.test.js              # 판정 · 상한 · consentFor · 동작 판정의 바닥 · 머무는 문 · startTask
cd server && node --test test/scheduleLogins.integration.test.js  # 개발 DB: 카드 · 답 · 두 번 답 · 거두기 · 원장 · 회사 범위 · 다시 묻기
```

| 스펙 시나리오 | 시험 |
|---|---|
| 공개 페이지만 읽는 예약 · 판정이 오지 않으면 | SLC-U-01 · 02 |
| 「안 함」 · 만료 · 거두기 · 예약을 지우면 · 할 일이 바뀐 예약 · 다른 사람의 예약 · 두 번 답하기 | SLC-U-03 · 04 · 05 · 06 · 07 · 08 · 09 |
| 동의 밖의 사이트 · 다른 호스트로 가려 한다 · PC 가 「모두」여도 서버에서 · 상한에 걸리면 | SLC-U-10 · 11 · 12 · 13 |
| 회사가 지우기를 「허용」으로 두었어도 (차단이면 안 함) | SLC-U-14 |
| 설치 설정 off · 가드레일 차단 · 「기록」 · 「묻기」 회사 · 회사가 나중에 「묻기」로 | SLC-U-19 · 20 · 21 · 25 · 26 |
| 「지금 실행」(by — 라우터 모델이 고른 것)만 사람이 있는 실행 · 그 범위 · 예약 시각의 실행 | SLC-U-22 · 28 · 23 |
| 두 사이트에 동의한 예약 · 목록은 지금 회사의 것만 · 기다리는 동안 에이전트가 받는 결과 | SLC-U-24 · 29 · 31 |
| 「묻기」 회사에서 설정으로 허락한다 | SLC-U-33 |

## 통합 (실제 Chromium · 개발 DB · 보관함 · 대본 모델 · 가짜 판정 서버)

```bash
cd server && node --test test/scheduleLogins.browser.e2e.mjs
```

| 스펙 시나리오 | 시험 |
|---|---|
| 예약 시각의 실행이 로그인한 채로 일한다 · 삭제는 승인을 기다린다 | SLC-I-01 |
| 기한이 지났다 · 취소 · 승인을 기다리는 중에 거둔다 | SLC-I-02(SLC-U-15 · 16 · 32) |
| 저장된 로그인이 여럿 · 비밀번호가 거부됐다 · 일회용 코드 · 멈춤 알림의 안내 | SLC-I-03(SLC-U-27 · 17 · 18 · 30) |

## 화면 (Playwright, `e2e/tests/feature/scheduled-login-consent.spec.js`, 자기 스택 9091~ · 5491~)

```bash
cd e2e && ~/.claude/tools/lite/reclock.sh run slc -- npx playwright test --project=feature tests/feature/scheduled-login-consent.spec.js --workers=1
# 고치기 전 코드의 기록(F-SLC-00): origin/main 의 코드로 SLC_BEFORE=1 — slc-00-before.txt · slc-00-before-chat-1280.png · slc-00-before-browser.jpg
```

| 스펙 시나리오 | 시험 | 사진(`results/`) |
|---|---|---|
| (고치기 전) 「지금 실행」도 읽기만 — 로그인 화면에서 멈춤 | F-SLC-00 | slc-00-before-chat-1280 · slc-00-before-browser |
| NotebookLM 노트 정리 예약 — 동의 카드 · 「허락」 · 휴대폰 390 밤 · 영어 화면 | F-SLC-01 | slc-01-card-1280 · slc-01-card-390-dark · slc-01-card-granted-1280 · slc-01-card-en-1280 |
| 채팅에서 시킨 「지금 실행」은 사람이 있는 실행 — 삭제는 승인 카드 | F-SLC-02 | slc-02-now-approval-1280 · slc-02-now-done-1280 |
| 예약 시각의 실행 — 보관함 로그인 · 기한 있는 승인 카드 · Home 알림 | F-SLC-03 | slc-03-card-approval-1280 · slc-03-home-approval-390 · slc-03-done-1280 |
| 설정의 「내 계정 로그인」 칸 · 거두기 뒤에는 읽기만 | F-SLC-04 | slc-04-settings-1280 · slc-04-settings-390-dark · slc-04-revoked-1280 · slc-04-readonly-1280 |
| 가드레일이 막은 회사 — 카드 없이 안내 · 「허락하기」 없음 · 409 capped | F-SLC-05 | slc-05-capped-1280 · slc-05-settings-capped-1280 |
| 「묻기」 회사 — 카드의 정책 줄 · 결정 원장 | F-SLC-06 | slc-06-policy-card-1280 · slc-06-ledger-1280 |
