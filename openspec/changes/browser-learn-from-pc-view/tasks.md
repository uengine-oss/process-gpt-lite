## 1. 손길 기록

- [x] 1.1 데스크톱: 보인 창의 왼쪽 `mouseDown`만 듣기, `PRESSED_AT_JS`(서버와 같은 사본), 에이전트 · 직접 제어의 누르기 빼기(±2px · 1.5초), 로그인 화면 · 칸 · 비밀 칸 · 이름 없음 · 쉬는 중 · 숨긴 창은 보내지 않기, `browser-event kind:'hand'` — `desktop/src/browser/host.js` · `pageScripts.js` · `protocol.js` · `runner/index.js`(`caps.handSteps`)
- [x] 1.2 데스크톱 `pressedAt` op(카드의 「직접 제어」가 PC로 돈 작업에서), 서버 `RemoteDriver.pressedAt`(옛 판은 null) — `lib/browserRemote.js` · `lib/localAgents/devices.js`
- [x] 1.3 서버 `noteHand`(다시 거름 · `via: pc`) · `keepStep` · `closeStep`(화면 전후) · 작업 기록 `hand` 행 — `lib/browser.js`
- [x] 1.4 시험: desktop browser.test · browserDriver(실제 Electron · 옛 데스크톱) · BI-U-43

## 2. 배우기 · 저장

- [x] 2.1 `lib/browserHabitsOwn.js` — `pro_profile.browser_allows`의 `habit` · `habit_off`, 6 · 60 · 100, compare-and-set, 칩 — BHO-U-01…05
- [x] 2.2 `lib/browserAllows.js` `remember`는 자기 갈래만 자름 — BHO-U-03
- [x] 2.3 `learnHabits`: 프로젝트가 아니면 그 사람의 습관(질문 · 보기), `then`, `via: pc`, 판정마다 `habit` 행 — BH-U-10 · 11 · 12
- [x] 2.4 `GET · DELETE /api/browser/habits`(그 사람의 것만, 칩 표시) — `server/index.js`

## 3. 쓰기

- [x] 3.1 `habitsHere`가 프로젝트 + 그 사람의 습관을 합침, 의도 판정의 말 — BI-U-44
- [x] 3.2 `habitNote` → 계획 · 작업 모델(사람이 있는 에이전트 작업만, 로그인 사이트 · 다른 사이트 없음) — BI-U-45 · browser-local
- [x] 3.3 `agentBrowser.js`가 그 사람의 습관을 작업에 넘김

## 4. 화면

- [x] 4.1 칩 「배웠어요: … · 되돌리기 · 보기」 — `Message.vue`
- [x] 4.2 설정 › 습관 「브라우저 습관」 — `BrowserHabits.vue` · `SettingsSheet.vue`
- [x] 4.3 작업 기록의 `hand` · `habit` 줄, 덮은 까닭 「브라우저 습관」 — `RunJournal.vue`
- [x] 4.4 영문 사전 — `src/i18n/ko-en.json`(i18n-dictionary 3/3)

## 5. 시험 · 문서

- [x] 5.1 browser-local 「이 PC에서 보기: …」(데스크톱 링크 → 판정 → 저장 → 다음 작업의 계획)
- [x] 5.2 Playwright F-AB-20(PC · 휴대폰 390, 화면 사진 8장), F-AB-13…19 회귀
- [x] 5.3 회귀 카탈로그 `e2e/README.md` 191, 증거 `openspec/specs/agent-browser/e2e/README.md`
- [x] 5.4 스펙 델타(agent-browser · project-room · run-journal) · design.md(구현 뒤 역으로)
- [ ] 5.5 실제 모델(앞단)로 습관 판정 · 계획 힌트 효과 재기 — 비밀값 파일을 읽지 않으므로 오케스트레이터에게 넘김
- [ ] 5.6 데스크톱 새 판(0.2.14) 배포 뒤 실제 PC 창에서 손 확인
