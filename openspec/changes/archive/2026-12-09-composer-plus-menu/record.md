# 기록 — composer-plus-menu

입력창의 클립 · 에이전트 칩 · 새 패널 단추를 입력창 왼쪽의 「+」 하나로 모으고, 휴대폰 입력창 위의 에이전트 칩 줄을 없앤 개선.

- PR: [#249](https://github.com/uengine-oss/process-gpt-lite/pull/249) (feat/composer-plus-menu, 병합 전)
- 요청: 2026-12-09 12:24 채팅 「에이전트 선택 칩이 화면의 높이를 다 잡아먹고 있구나. 지금 입력창 부분의 첨부 클립 아이콘을 그냥 + 버튼으로 바꾸고 에이전트 변경, 파일첨부, 패널등록이 나오게 바꾸자」(휴대폰 프로젝트 방 사진). 자세한 내용은 `proposal.md` 참조.
- 수정 사항: 입력창 상자의 첫 단추로 「+」를 두었다(`ComposerPlus.vue`). 누르면 입력창 위에 메뉴가 열린다 — 휴대폰은 입력창 폭의 시트, 넓은 화면은 「+」 위의 260px 메뉴. 항목은 에이전트 변경(오른쪽에 현재 에이전트 이름 표시) · 파일 첨부 · 폴더 붙이기(새 프로젝트는 폴더 고르기) · 패널 등록이며, 각 항목은 원래 단추가 보이던 곳에서만 보인다(`src/composerPlus.js`). 휴대폰의 칩 줄, 넓은 화면의 입력창 안 칩, 클립(`ComposerClip.vue` 삭제), 채팅의 새 패널 ＋와 1초 지연 장치를 없앴다. 기본이 아닌 에이전트를 고르면 「+」 오른쪽 위에 점(초록 · PC 앱이 꺼져 있으면 주황)이 남고, 「+」의 이름이 「추가 메뉴 · 에이전트 Claude Code · 내 PC」가 된다.
- 판단(위임): 「+」는 클립 자리(오른쪽)가 아니라 글 칸 왼쪽에 두었다. 오른쪽에 두면 턴이 끝나 ■가 사라질 때 「+」가 ■ 자리로 밀려 들어온다(`design.md` 결정 1). 넓은 화면도 같은 「+」로 바꿨다(결정 5).

## 메뉴 모양과 표시 조건

| 위치 | 「+」 메뉴 |
|---|---|
| 채팅(본 스레드 · 대화 하나) | 에이전트 변경 · 파일 첨부 · 폴더 붙이기 · 패널 등록 |
| 채팅 · 답을 쓰는 중(■) | 에이전트 변경 · 파일 첨부 · 폴더 붙이기 |
| 프로젝트(자기 폴더 없음) | 에이전트 변경 · 파일 첨부 · 폴더 붙이기 |
| 프로젝트(자기 폴더에서 작업) | 에이전트 변경 · 파일 첨부 |
| 새 프로젝트 | 파일 첨부 · 폴더 고르기 |
| 인스턴스 화면 · 열린 앱 위의 입력창 | 파일 첨부 |
| 새 패널 만들기 중 | (없음 — 「+」도 없음) |

- 휴대폰: 입력창 바로 위에 입력창 폭의 시트(항목 52px). 넓은 화면: 「+」의 왼쪽 끝에 맞춘 260px 메뉴(항목 44px). 둘 다 「+」를 가리지 않는다. 열린 동안 「+」는 ×가 된다.
- 메뉴를 열어도 입력창에 포커스를 주지 않는다(휴대폰 자판이 올라오지 않음). 넓은 화면에서 「패널 등록」을 고를 때만 포커스가 입력창으로 이동한다.
- 키보드: 「+」에서 Enter · Space · ↓ → 첫 항목, ↑ → 마지막 항목, ↑ ↓ Home End로 이동, Esc → 닫고 「+」로 이동, Tab → 닫고 다음으로 이동. `aria-haspopup="menu"` · `aria-expanded` · `role="menu"` · `menuitem`.
- 메뉴 · 에이전트 목록 · 폴더 목록이 열린 동안 입력창 영역을 산출물 더미 위로 올린다(`ChatColumn.vue`). 첫 실행에서 휴대폰 시트의 오른쪽 위와 폴더 목록의 「닫기」가 더미 아래에 가려졌다.

## 측정한 높이(휴대폰 390×844, 답을 쓰지 않을 때 — 수정 전 · 후 코드에서 F-CPL-01 실행)

| | 입력창 영역 | 산출물 더미 윗변 | 대화 목록의 끝 | 대화가 보이는 높이 |
|---|---|---|---|---|
| 프로젝트 방(더미 있음) 수정 전 → 후 | 116 → **80 (−36)** | 207 → 207 | 232 → 232 | 516 → 516 (+0) |
| 채팅(더미 없음) 수정 전 → 후 | 116 → **80 (−36)** | — | 134 → 130 | 614 → 618 (+4) |

입력창 영역은 칩 줄만큼 줄었지만, 대화 목록이 끝나는 위치는 거의 그대로다. 산출물 더미는 알림 한 줄의 자리를 비워 두고 상자 위 60px에 떠 있으며(PR #119 결정), 칩은 그 영역 안에 있었다. 더미가 없을 때는 목록 아래 여백의 최솟값인 130px에 걸린다. 측정값: `openspec/specs/chat-composer/e2e/results/cpl-00-before-01-heights.json` · `cpl-01-heights.json`.

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/composerPlus.test.js` CPL-U-01~06 | 6/6. 인접 시험인 `chatAgentPick` · `i18n-dictionary` · `imeModel` · `homeDockPlace`와 함께 23/23. CPL-U-03은 수정 전 단추 조건(`oldChip` · `oldClip` · `oldFolder` · `oldPanel`)을 옮겨 적고 열한 곳에서 새 메뉴와 비교한다 |
| Playwright `e2e/tests/feature/composer-plus-menu.spec.js` F-CPL-01~07 (2026-12-09) | 7/7(1.0분, 자체 스택 — 회사 `plus-menu-ui`, 개발 DB, 내 PC는 데스크톱 앱 실행기 + 가짜 CLI). 출력: `openspec/specs/chat-composer/e2e/results/e2e.txt` |
| 수정 전 코드(origin/main a8b9f232를 꺼낸 작업 트리, `CPL_BEFORE=1`) | F-CPL-01 실패: `locator('.agentrow') Expected: 0 Received: 1`. 실패 전에 사진과 높이를 기록했다(`cpl-00-before-*`, 출력 `cpl-00-before-e2e.txt`) |
| 수정한 기존 시험 | compact-composer F-CC-01~04 · 06~11 10/10. chat-agent-picker F-CA-01~09 · 13~15 11/11. chat-agent-desktop F-CA-09~12 4/4. pc-proposals F-PCP-01~05 5/5. voice-dictation F-VD-01 · 06과 messenger-file-mention F-FM-10 3/3(이 작업 트리의 스택에 `PGPT_URL` · `API_URL` 설정) |
| F-CC-05(앞부분의 실패) | 「마지막 계획 카드가 입력창에 가려지지 않음」에서 실패 — 기댓값 ≤ 728.5, 실제 730.9. origin/main에서도 같은 지점에서 실패한다(823.9 — home-dock-tablet-width 기록). 이 줄만 `expect.soft`로 바꾼 사본을 실행해 이후 항목(휴대폰 홈 입력창에 위 줄이 없음 · 접힘)이 통과함을 확인했다 |
| `npx vite build` | 통과(기존의 500kB 초과 조각 경고만 발생) |
| `openspec validate composer-plus-menu --strict` · Mermaid(`check_mermaid.mjs`) 2/2 | 통과 |

화면 사진(직접 열어 확인): `openspec/specs/chat-composer/e2e/results/`

- `cpl-00-before-01-phone-room-light.png` · `cpl-00-before-01-phone-chat-light.png` — 수정 전(칩 줄 · 클립)
- `cpl-01-phone-room-light.png` · `cpl-01-phone-room-dark.png` · `cpl-01-phone-chat-light.png` — 수정 후 닫힌 상태
- `cpl-02-phone-menu-light.png` · `cpl-02-phone-menu-dark.png` — 휴대폰 메뉴가 열린 상태(시트)
- `cpl-03-phone-agents-light.png` · `cpl-03-phone-marked-light.png` · `cpl-03-phone-menu-marked-light.png` — 에이전트 목록 · 초록 점
- `cpl-04-phone-attached-light.png` — 파일 첨부 후의 첨부 칩
- `cpl-05-phone-chat-menu-light.png` · `cpl-05-phone-panel-mode-light.png` — 채팅의 패널 등록
- `cpl-06-desk-menu-light.png` · `cpl-06-desk-menu-dark.png` · `cpl-06-desk-agents-light.png` · `cpl-06-desk-panel-mode-light.png` — PC 1280 · 밤 테마
- 수정한 기존 시험의 사진도 새 입력창으로 다시 찍었다: `openspec/specs/turn-plan/e2e/results/cc-*`, `openspec/specs/local-agents/e2e/results/chat-agent/ca01 · ca06-picker-off · ca07 · ca08-desk-dark-menu · ca09`, `openspec/specs/messenger-file-mention/e2e/results/f-fm-10-*`

## 범위 밖에서 발견한 사항

- 대화가 실제로 36px 더 내려오지 않는 원인인 두 규칙(산출물 더미의 알림 자리 확보, 목록 아래 여백 최소 130px) — `design.md` 「잰 높이」.

## 실제로 사용한 것

- 실제: 이 브랜치의 화면 · BFF, 개발 DB, 저장소(첨부), 데스크톱 앱의 실행기(`desktop/src/runner`), Playwright Chromium(휴대폰은 터치 · isMobile).
- 대역: 내 PC의 Claude Code · Codex는 시험용 가짜 CLI(`desktop/test/helpers/fakeBin.js`). 모델 · 에이전트는 호출하지 않는다(대화 · 파일 카드는 DB에 미리 넣음). 사람 · 회사(윤가람, 가나정밀)는 가상이다.

## 사람이 확인할 사항

- 「+」를 사진의 클립 자리(오른쪽)가 아니라 글 칸 왼쪽에 둔 것(`design.md` 결정 1).
- 대화가 실제로 내려오게 할지 — 산출물 더미의 알림 자리 확보와 목록 아래 여백 최소 130px을 변경하는 일(PR #119 결정과 충돌).
- 실제 휴대폰(안드로이드 Chrome · iOS Safari)에서 「+」 → 파일 첨부로 파일 고르기 창이 열리는지, 메뉴를 열 때 자판이 올라오지 않는지.
- 에이전트를 바꾸는 데 필요한 누름이 한 번 늘었다(칩 → 「+」 › 에이전트 변경).

## 겹침

- 열린 PR #245(header-tabs) · #246(stall-card) · #247(browser-download-names)은 `Composer*`를 수정하지 않는다. `git merge-tree`(12-09) 결과, `CHANGELOG.md` · `e2e/README.md`에서만 텍스트 충돌이 발생한다. 같은 위치(「### 바뀜」 맨 위, 카탈로그 끝, 「단계별 시험 수」)에 추가한 글이므로 양쪽을 모두 남기면 된다. 카탈로그 번호는 §153이다(§152는 #247).

## 영상

- 데모(대역 — 내 PC의 Claude Code · Codex는 데스크톱 앱 실행기와 시험용 가짜 CLI이며, 모델 · 에이전트는 호출하지 않았다. 대화와 파일 카드는 DB에 미리 넣었다. Lite 서버 · 화면(수정 전 a8b9f232 빌드와 수정 후 빌드) · 개발 DB · 저장소는 실제): https://youtu.be/ftFK3ZWOddQ (1:30, 일부 공개). 휴대폰의 프로젝트 방에서 수정 전 화면(입력창 위 「● 기본」 칩 줄 · 클립)을 보여 준 뒤, 수정 후 화면에서는 칩 줄이 사라지고(입력창 영역 116 → 80px) 「+」를 누르면 입력창 위 시트에 에이전트 변경 · 파일 첨부 · 폴더 붙이기가 나타난다. 에이전트 변경에서 Claude Code를 고르면 「+」에 초록 점이 생기고, 파일 첨부에서 고른 파일은 첨부 칩으로 붙는다. 이어 채팅의 패널 등록(새 패널 만들기)과 PC 1280의 작은 메뉴 · 에이전트 목록을 보여 준다.
- 구현 설명: https://youtu.be/Ut4dJPK_sbI (2:36, 일부 공개). 문제(사진을 그림으로 재구성) · 「+」의 위치(클립 자리가 아니라 글 입력 칸 왼쪽) · 메뉴를 여는 위치 · 구성(변경된 파일) · 표시 조건 표 · 새로 정한 사항 · 측정한 높이(대화가 끝나는 위치가 그대로인 이유) · 실제 화면 · 시험 · 확인하지 않은 사항.
- 스펙 증거: `openspec/specs/chat-composer/e2e/results/plus-menu-demo-ko-frame-01~06.webp`(01 수정 전 칩 줄, 02 「+」 시트, 03 Claude Code 초록 점, 04 첨부 칩, 05 채팅의 새 패널 만들기, 06 PC 에이전트 목록)
- 데모 기록(rec/run.json): Lite a8b9f232 + 이 브랜치의 작업 트리 변경 사항 · 수정 전 a8b9f232 · 포트 9301(BFF) · 5701(수정 후 화면) · 5702(수정 전 화면) · 대역 9306 · 확인 사항 — 수정 전 칩 줄 1 · 입력창 영역 116px, 수정 후 칩 줄 0 · 입력창 영역 80px, 메뉴 「에이전트 변경 기본 · 파일 첨부 · 폴더 붙이기」, 채팅 메뉴의 패널 등록, 점 on · 페이지 오류 0 · 삭제 후 남은 행 0(사용자 · auth · 방 · PC · 저장소)
- 제작 파일: 두 편 모두 업로드하고 링크(oEmbed 200)를 확인한 뒤 지웠다(video-brief 8번 — 드라이브로 옮기지 않음). `pgpt-pro/demo/product/plus-menu-demo-ko/` · `pgpt-pro/demo/product/plus-menu-explain-ko/` · `pgpt-pro/demo/explain/`의 `diagrams/plus-menu-ko-*.html` · `extra/plus-menu-ko-*.png` · `narration/plus-menu-ko/` · `preview/plus-menu-ko/` · `out/00-plus-menu-ko.*` · `scripts/plus-menu-ko.json`(합계 75MB), 녹화 · 렌더용 빌드와 사본(scratchpad `plus-video` · `cpm-build` · `mmd`, 30MB), 고치기 전 코드의 작업 트리(377MB, `git worktree remove`). git이 추적하는 시험 사진 · 장면 · 기록은 남겼다.
- 제작 파일 삭제 · 2026-12-09 15:01 · 12곳 · 482MB

## 검수 요청

- 검수 요청 · 2026-12-09 15:03

## 피드백

- 2026-12-09T16:17:43+09:00 — 그래 글러게 하고 산출물 다이얼도 좀 아래로 내려쥬면 산출물 보는 높이가 좀더 확보될거 같다.
