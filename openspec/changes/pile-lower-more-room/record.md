# 기록 — pile-lower-more-room

휴대폰 · 좁은 화면에서 산출물 묶음(「산출물 · 원칙」 아이콘)을 입력 상자 바로 위로 내려 대화가 보이는 높이를 늘린 개선이다(#249 후속).

- PR: [#253](https://github.com/uengine-oss/process-gpt-lite/pull/253) (feat/pile-lower-more-room, 병합 전)
- 요청: 2026-12-09 16:17 change 보드 피드백(lite/composer-plus-menu #249 검수) 「그래 그렇게 하고 산출물 다이얼도 좀 아래로 내려주면 산출물 보는 높이가 좀더 확보될거 같다.」 자세한 내용은 `proposal.md`에 있다.
- 수정 사항: 묶음의 「입력창 위」 위치를 다시 정했다(`src/artifactScope.js` `pilePlace`). 알림이 없으면 입력 상자 바로 위(10px)에 놓으며, 알림 한 줄 자리(50px)를 항상 비워 두지는 않는다. 입력 상자 바로 위 한 줄(받아쓰기 상태 · 진행 알약)은 묶음 왼쪽에서 끝나도록 했다(`ChatColumn`이 이 줄의 높이를 재고 `--pile-clear`를 설정하며, `Composer.vue` `.agentrow`의 오른쪽 여백은 그 값을 따른다). 따라서 턴이 시작되거나 끝나도 묶음은 움직이지 않는다. 입력 상자 위에 다른 요소(첨부 칩 · 멘션 · 보내지 못한 글)가 있으면 그 위로 한 줄 자리(36px)만큼 더 올라간다. 알림이 떠 있는 동안에만 알림 위로 비킨다. 묶음 폭(그 아래 이름이 더 넓을 때는 이름의 폭 — 영문 「Outputs · Principles」)은 `ArtifactStack`이 재서 알린다. 목록이 마지막 카드 아래에 비워 두는 높이(`pileRoom`)의 계산식은 그대로이며, 묶음이 내려온 만큼 이 높이도 줄어든다.
- 판단(위임): 묶음은 오른쪽 아래 구석(입력 상자 오른쪽 끝 위)에 그대로 두고 높이만 낮췄다. 입력 상자 옆으로 옮기는 안도 같은 화면에 그려 측정했다. 대화는 52px 더 보이지만 글 칸이 270 → 214px(−21%)로 좁아져 선택하지 않았다(`design.md` 결정 5, `plr-01-alt-beside-box-light.png`). 알림이 떠 있는 동안에는 목록 아래 여백도 묶음을 따라 커진다(결정 4 — 마지막 카드의 단추를 가리지 않기 위해).

## 새 위치 규칙(화면 아래에서 묶음 아래 끝까지)

| 경우 | 고친 뒤 | 고치기 전 |
|---|---|---|
| 알림 없음, 상자 위에 아무것도 없음 | 입력 상자 윗변 + 10 (휴대폰 90px) | 상자 윗변 + 60 (140px) |
| 상자 바로 위 한 줄(진행 알약 · 받아쓰기) | 그대로(90px) — 줄이 묶음 왼쪽에서 끝남 | 140px(줄을 포함하며, 받아쓰기 사유가 두 줄이면 올라감) |
| 상자 위에 다른 요소(첨부 칩 등) | 해당 요소 위 + 36(한 줄 자리) + 10 | 해당 요소 위 + 10 또는 140 |
| 알림이 떠 있음 | 알림 위 + 10 | 같음 |
| 넓은 화면(입력창 옆) | 그대로(30px) | 같음 |

## 측정한 높이(답을 쓰지 않을 때, 목록 맨 아래 — 고치기 전 · 후 코드에서 F-PLR-01 · 02 실행)

| | 묶음 아래 끝 · 위 끝 | 대화 목록의 끝 | 대화가 보이는 높이 |
|---|---|---|---|
| 휴대폰 390 프로젝트 방(산출물 3) 고치기 전 → 후 | 140 · 215 → **90 · 165** | 232 → **182** | 516 → **566 (+50)** |
| 휴대폰 390 채팅(산출물 2) 고치기 전 → 후 | 140 · 215 → **90 · 165** | 232 → **182** | 516 → **566 (+50)** |
| 휴대폰 360 프로젝트 방 · 채팅 고치기 전 → 후 | 140 · 215 → **90 · 165** | 232 → **182** | 452 → **502 (+50)** |
| 1100 프로젝트 방(큰 묶음) 고친 뒤 | 90 · 182 | 198 | 506 |

목표(+36px)보다 14px 더 늘었다. 입력 상자 윗변은 어느 휴대폰에서나 80px이다. 측정값: `openspec/specs/chat-artifacts/e2e/results/plr-00-before-0{1,2}-heights.json` · `plr-0{1,2}-heights.json`.

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/chatArtifacts.test.js` | 15/15. AS-U-05 · 05b는 새 값으로 고쳤고(입력 상자 바로 위 94 · 목록 여백 174), PLR-U-01~05를 추가했다(알림 없음 · 진행 알약과 받아쓰기 줄 · 알림 · 상자 위 다른 요소와 자판 · 넓은 화면 유지) |
| Playwright `e2e/tests/feature/pile-lower-more-room.spec.js` F-PLR-01~07 (2026-12-09) | 7/7(1.3분, 자체 스택 — 회사 `pile-lower-ui`, 개발 DB, 대역 모델 · deepagents · 음성 인식). 출력: `openspec/specs/chat-artifacts/e2e/results/plr-e2e.txt` |
| 고치기 전 코드(origin/main 5804c1e를 꺼낸 작업 트리, `PLR_BEFORE=1`) | F-PLR-01~07 모두 실패. 01~04 · 06: `the pile's stack is right over the box (gap 60px) Expected: <= 14 Received: 60`. 05: `the pile stays when the reason wraps Expected: <= 1 Received: 2`. 07: `--pile-clear`가 없음(입력창 옆 위치 · 여백 0은 같음). 실패 전에 사진과 높이를 기록했다(`plr-00-before-*`, 출력 `plr-00-before-e2e.txt`) |
| 관련 시험 | composer-plus-menu F-CPL-01~07 7/7. chat-artifacts F-AS-01~08 8/8(이 작업 트리의 스택에 `PGPT_URL` · `API_URL`) — F-AS-06은 새 위치에 맞게 고쳤다(「상자 위 40px 넘게」 → 「상자 바로 위 4~14px · 진행 알약과 겹치지 않음 · 줄이 와도 그대로」). answer-share-project 13/13(F-CP-04 밝은 · 어두운 포함). compact-composer F-CC-01~04 · 06~11 10/10. stack-plan-share-menu F-SPL-01~03 · 05~07 9/9 |
| 기존 실패 | F-CC-05 「마지막 계획 카드가 입력창 위 줄에 가려지지 않음」 — 기댓값 ≤ 728.5, 이번 737.9, 고치기 전 코드 730.9(같은 날 같은 스택). 계획 카드가 목록의 끝(고친 뒤 662 · 고치기 전 612)보다 아래에 있으므로, 목록이 맨 아래에 있지 않은 상태를 측정한 것이다. #249 기록에도 있다. 이 줄만 soft로 바꾼 사본에서 나머지(휴대폰 홈 입력창)는 통과했다. F-SPL-04 · 08은 더미 이름표의 「· 사람」 글자 때문(기존) |
| `npx vite build` | 통과(기존의 500kB 초과 조각 경고만 있음) |
| `openspec validate pile-lower-more-room --strict` · Mermaid(`check_mermaid.mjs`) 2/2 | 통과 |

화면 사진(직접 열어 확인): `openspec/specs/chat-artifacts/e2e/results/`

- `plr-00-before-01-phone-room-light.png` · `plr-00-before-01-phone-chat-light.png` · `plr-00-before-02-phone360-*` — 고치기 전(묶음이 상자 위 60px)
- `plr-01-phone-room-light.png` · `plr-01-phone-room-dark.png` · `plr-01-phone-chat-light.png` — 휴대폰 390 고친 뒤(밝은 · 밤)
- `plr-02-phone360-room-light.png` · `plr-02-phone360-chat-light.png` — 휴대폰 360, 맨 아래 확인 카드
- `plr-03-phone-working-light.png` — 답을 쓰는 동안(진행 알약이 묶음 왼쪽에 있음, ■)
- `plr-04-phone-notice-light.png` · `plr-04-phone-notice-dark.png` — 알림이 떠 있는 동안
- `plr-05-phone-dictation-light.png` · `plr-05-phone-dictation-reason-light.png` — 받아쓰기 · 중단 사유(여러 줄)
- `plr-06-phone-keyboard-light.png` — 자판이 올라왔을 때
- `plr-07-desk-room-light.png` · `plr-07-desk-room-dark.png` · `plr-07-wide-room-light.png` · `plr-07-medium-room-light.png` — PC 1280(입력창 옆) · 1600(목록) · 1100(입력 상자 바로 위)
- `plr-01-alt-beside-box-light.png` — 비교안(상자 옆 — 시험에서 스타일로 구현한 화면이며, 앱에는 없음)
- `f-as-06a-medium-dark.png` · `f-as-06b-medium-grid.png` — 수정한 F-AS-06의 1100 화면

## 범위 밖에서 발견한 사항

- 묶음이 없는 채팅은 목록 아래 최소 여백 130px(입력창 80 + 알림 한 줄 50과 같은 값)의 제약으로 그대로다(`design.md` 「범위 밖에서 찾은 것」).
- 시험 데이터로 넣은 파일 카드(저장소에 파일 없음)가 있는 방에서 첫 턴을 보내면 「이전 산출물 0개를 프로젝트 폴더로 가져왔어요 · 가져오지 못한 파일 3개」 줄이 생긴다(`plr-03-phone-working-light.png`). 시험 데이터의 구성 때문에 생기는 현상이며 이 change와는 관계없다.

## 실제로 사용한 것

- 실제: 이 가지의 화면 · BFF, 개발 DB, Playwright Chromium(휴대폰은 터치 · isMobile).
- 대역: 모델(앞 계획 · 길잡이 고정 답)과 deepagents(할 일을 쓰고 ■ 전까지 응답 없음)는 시험 파일이 띄운 가짜 서버다. 음성 인식은 가짜(F-PLR-05)이며, 알림은 화면 상태(`app.notice`)로 띄웠다(F-PLR-04). 방 · 메시지 · 파일 카드 · 확인 카드는 DB에 직접 넣었다. 사람 · 회사(윤가람, 가나정밀)는 가상이다.

## 사람이 확인할 사항

- 묶음을 오른쪽 아래 구석에 두고 높이만 낮춘 점(상자 옆 안은 대화 +52px 대신 글 칸 −56px — `design.md` 결정 5).
- 알림이 떠 있는 동안 맨 아래 대화가 묶음과 함께 올라갔다가 돌아오는 동작(결정 4).
- 휴대폰에서 진행 알약 · 받아쓰기 줄이 사용하는 폭이 묶음 이름 폭만큼 줄어든 점.
- 실제 휴대폰(안드로이드 Chrome · iOS Safari)에서 자판 · 받아쓰기와 함께 표시되는 모습.

## 겹침

- 열린 PR #248(craft-intent-by-judge) · #250(mining-admin-project-cases) · #251(graph-engineering-demo)은 묶음 · 입력창 파일을 수정하지 않는다. `CHANGELOG.md` · `e2e/README.md`에서만 같은 위치(「### 바뀜」 맨 위, 카탈로그 끝, 「단계별 시험 수」)에 글을 추가하므로 양쪽 내용을 남기면 된다. 카탈로그 번호는 §158이다(§154~§157은 진행 중인 change들).

## 영상

- 데모(대역 — 답을 쓰는 에이전트와 모델은 녹화 스크립트가 띄운 대역이고, 알림은 화면 상태로 표시했다. 주황 점선 「대화 끝」은 녹화용 안내선이다. Lite 서버 · 화면(수정 후 빌드와 수정 전 5804c1e 빌드) · 개발 DB는 실제다): https://youtu.be/wf1wxn0CHpY (0:55, 일부 공개). 휴대폰 390 가나정밀 「설비 점검」 프로젝트 방에서 수정 전 화면(묶음은 입력창 위 60px, 대화 끝은 232px)을 보여 준 뒤, 수정 후 화면에서 묶음이 입력 상자 바로 위로 내려오고 대화 끝이 182px로 내려오는 것을 보여 준다(대화 516 → 566px). 이어 메시지를 보내 진행 표시줄이 나타나도 묶음이 움직이지 않고, ■로 멈춰도 그대로 유지되는 것을 보여 준다. 알림이 뜨면 묶음이 그 위로 이동했다가 알림이 사라지면 제자리로 돌아오는 것도 보여 준다.
- 구현 설명: https://youtu.be/3V-cKB6atEg (2:49, 일부 공개). 문제(사용자의 말을 그림으로 표현) · 원인(알림 한 줄 자리를 늘 비워 두는 규칙, 칩 줄이 사라진 뒤 남은 50px) · 구성(변경한 다섯 파일과 흐름) · 새 배치 규칙 · 새로 정한 사항과 비교한 안(상자 옆에 두는 안) · 실제 화면(수정 전 · 후, 답을 쓰는 중 · 알림 · 받아쓰기 · 360) · 시험 · 시험하지 않은 사항을 설명한다.
- 스펙 증거: `openspec/specs/chat-artifacts/e2e/results/pile-lower-demo-ko-frame-01~04.webp`(01 수정 전 — 대화 끝 232px, 02 수정 후 — 182px, 03 답을 쓰는 동안 — 진행 표시줄 · ■ · 묶음 위치 유지, 04 알림이 떠 있는 동안 — 묶음이 알림 위에 위치)
- 데모 기록(rec/run.json): Lite 2b618a70 · 수정 전 5804c1e · 포트 9191(BFF) · 5595(수정 후 화면) · 5600(수정 전 화면) · 대역 9196 · 9200 · 확인 사항 — 수정 전 묶음과 상자 사이 60px · 대화 516px, 수정 후 10px · 566px, 답을 쓰는 중 · 멈춘 뒤 · 알림이 사라진 뒤 묶음 위치 동일(687), 알림이 떠 있는 동안 묶음 하단 681 · 알림 윗변 691, 페이지 오류 0 · 삭제 후 남은 계정 0
- 제작 파일: 두 편 모두 업로드하고 링크(oEmbed 200)를 확인한 뒤 지웠다(video-brief 8번 — 드라이브로 옮기지 않음). `pgpt-pro/demo/product/pile-lower-demo-ko/` · `pgpt-pro/demo/product/pile-lower-explain-ko/` · `pgpt-pro/demo/explain/` 의 `narration/pile-lower-ko/` · `preview/pile-lower-ko/` · `diagrams/pile-lower-ko-*.html` · `extra/pile-lower-ko-*.png` · `out/00-pile-lower-ko.*` · `scripts/pile-lower-ko.json`(합계 56MB), 녹화 · 렌더용 빌드와 사진 사본(scratchpad `plr-build` · `plr-rec-after` · `plr-rec-before` · `plr-view`, 24MB), 고치기 전 코드의 작업 트리(606MB, `git worktree remove`). git 이 추적하는 시험 사진 · 장면 · 기록은 남겼다.
- 제작 파일 삭제 · 2026-12-09 18:28 · 13곳 · 686MB

## 영상 요청

- 영상 · 2026-12-09 16:56 · 만드는 중 · 에이전트가 녹화

## 검수 요청

- 검수 요청 · 2026-12-09 18:29
