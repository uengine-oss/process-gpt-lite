# 기록 — project-panel-files-room

## 시험 · 결과

2026-12-09, 이 작업 트리, 자체 스택(`e2e/lib/localStack.js` — 회사 panel-files-room, BFF 8860~ · web 5260~). BFF는 작업 트리의 `server/node_modules`에 `word-extractor`가 없어 `NODE_PATH`로 실행했다. 결과 파일과 사진은 `openspec/specs/chat-artifacts/e2e/results/`에 있다.

- 단위 PPF-U-01~07 — `server/test/panelFolds.test.js` 7/7. `i18n-dictionary` · `chatArtifacts`와 함께 20/20
- 화면 F-PPF-01~09 — 9/9(`project-panel-files-room-e2e.txt`)
  - 산출물 줄 수(`project-panel-files-room-rows.json`): 1440×800 6(높이 규칙에 따라 마일스톤이 접힘) · 1440×900 6 · 1728×1117 10. 원칙 · 마일스톤을 펼쳐 고정하면 1440×800에서 4줄
  - 사진: `f-ppf-01-default-1440x800.png` · `-1440x900.png` · `-1728x1117.png`(기본값), `f-ppf-02-members-open-1440x800.png`(사람 펼침 · 안내), `f-ppf-04-big-1440x800.png`(크게 보기), `f-ppf-06-default-1728x1117.png`, `f-ppf-07-dark-1440x800.png` · `f-ppf-07-dark-members-1440x800.png`(밤), `f-ppf-08-pile-1280x800.png` · `f-ppf-08-pile-members-1280x800.png` · `f-ppf-08-pile-phone-390.png` · `f-ppf-08-pile-members-phone-390.png`(묶음 상자), `f-ppf-09-milestones-opened-1440x800.png`
  - 첫 실행에서 F-PPF-09가 실패했다(`Expected: >= 6, Received: 5`). 사람이 마일스톤을 펼치면 원칙이 대신 접히지만, 마일스톤 두 줄이 원칙 카드보다 높아 산출물은 5줄만 보인다. 사람이 펼친 칸을 접지 않는 규칙이 6줄 확보보다 우선하므로 동작은 그대로 두었다. 시험은 「둘 다 펼쳐 둘 때(4줄)보다 많다」로 고쳤다. 스펙 시나리오에도 이를 반영했다. 수정 후 9/9.
- 고치기 전 코드(origin/main `09ad5da1`, 작업 트리에 시험 파일만 복사)에서 F-PPF-01 실패 — `1440x800: {"rows":0,…} Expected: >= 6 Received: 0`. 줄 수는 1440×800 0 · 1440×900 2 · 1728×1117 6(`project-panel-files-room-before.txt`, 사진 `f-ppf-01-before-1440x800.png` · `f-ppf-01-before-1440x900.png`)
- 관련 묶음 회귀 시험(`project-panel-files-room-regress.txt`) — `project-members` 9/9 · `project-folder-handover` 13/13 · `project-milestones` 10/10 · `milestone-edit` 7/7 · `stack-plan-share-menu` F-SPL-01~03 · 05~07 9/9. F-SPL-04 · 08은 이 변경 전부터 실패한다(묶음 단추 aria-label 끝의 「 · 사람」 / 「 · people」이 main에 있지만 기대값은 이전 상태). F-SPL-08은 1600 목록의 검증 항목(「프로젝트 원칙」 머리 · 원칙 줄 · 「산출물」 순서와 구분선)을 모두 통과한 뒤 390의 단추 이름에서 실패했다.
- `npx vite build` 통과 · `openspec validate project-panel-files-room --strict` 통과
- 로컬 Supabase(Docker)가 12-08 18:58께부터 멈춰 있어 화면 대역 BFF로 먼저 확인했다(`project-panel-files-room-standin.txt`, `ppf-standin-*.png`). 이때 고친 문제: 접힌 「사람」 머리가 「사\n람」으로 줄바꿈되던 것, 셋째 얼굴이 반만 보이던 것(이제 공간에 맞는 수의 얼굴만 온전히 보이고, 「대화방」은 접혔을 때 아이콘만 보임), 시험에서 줄을 셀 때 마일스톤의 `ul.rows`를 선택하던 것. 실제 스택의 측정값은 대역의 측정값과 같았다.
- 기존 시험 수정: `project-members.spec.js` · `project-folder-handover.spec.js`는 사람 줄을 쓰므로 시작할 때 사람 칸을 펼쳐 둔다(`pgl-panel-folds` = `{chosen: {members: 'open'}}`). 사람 칸의 기본 상태가 접힘으로 바뀌었기 때문이다.
- 시험하지 않은 것: 실제 터치 기기(사파리 · 안드로이드 크롬 — Chromium 터치 에뮬레이션만), 영어 화면의 머리글 길이

## 영상

- 데모: https://youtu.be/JSyFOBvIj4E (일부 공개, 1:04) — 윤가람(가상)의 「가나정밀 설비 점검」 방을 PC 1440×810에서 연다. 고치기 전 코드에서는 원칙 · 마일스톤 · 사람(안내 두 단락)이 늘 펼쳐져 산출물은 한 줄도 온전히 보이지 않는다. 고친 코드에서는 사람 칸이 얼굴 한 줄로 접히고 마일스톤은 다음 날짜만 남는다. 산출물이 6줄 보인다 → 사람 머리글을 눌러 펼치기 → ⓘ로 안내 접기 → 「크게 보기」 → 다시 눌러 돌아가기 → 새로 고쳐도 상태 유지. 이 작업 트리의 BFF(:9231)와 고친 뒤 · 고치기 전 빌드(vite preview :5631 · :5632), 개발 DB로 녹화했다. 대역: 모델 · 에이전트는 호출하지 않았고 방 · 원칙 · 마일스톤 · 사람 · 파일 36개는 DB에 직접 넣었다(내레이션 첫 부분과 영상 설명에 밝힘). 계정 `pro-rt-panel-files-a/b/c@uengine.org` · 회사 `panel-files-demo`의 행은 녹화 뒤 지웠다(남은 수 0). 이전 버전: https://youtu.be/bCGSbyrFalE (자막의 ⓘ 글자가 빈 네모로 표시됨)
- 구현 설명: https://youtu.be/_E6y_vFTUuE (일부 공개, 2:54) — 문제(사용자 녹화를 바탕으로 그린 그림) · 흔한 방식 셋 비교(접는 칸 · 탭 · 크기 조절 손잡이) · 바뀐 파일과 흐름 · 판단 순서 · 높이별 줄 수 · 새로 정한 것 · 실제 화면(F-PPF 사진) · 시험 결과와 시험하지 않은 것. 대역 없음(그림 · 시험 사진만). 이전 버전: https://youtu.be/tAKqwDdQ8Nw (같은 자막 문제)
- 데모 장면 사진: `openspec/specs/chat-artifacts/e2e/results/panel-files-demo-ko-frame-01~05.webp`(고치기 전 · 고친 뒤 · 사람 펼침과 ⓘ · 크게 보기 · 새로 고침 뒤)
- 제작 파일(데모 폴더 · explain의 slug 파일 · scratchpad 사본 · 고치기 전 작업 트리)은 업로드한 뒤 지웠다(video-brief 8).

## 검수 요청

- 검수 요청 · 2026-12-09 07:53
