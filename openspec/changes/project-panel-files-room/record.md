# 기록 — project-panel-files-room

## 시험 · 결과

2026-12-09, 이 작업 트리. 결과 파일과 사진은 `openspec/specs/chat-artifacts/e2e/results/`에 있다.

- 단위 PPF-U-01~07 — `server/test/panelFolds.test.js` 7/7. `i18n-dictionary` · `chatArtifacts`와 함께 돌려 20/20
- `npx vite build` 통과
- `openspec validate project-panel-files-room --strict` 통과
- **Playwright F-PPF-01~09는 아직 돌리지 못했다.** 2026-12-08 18:58께부터(맥 디스크가 꽉 차서 — 사람이 처리할 일) 로컬 Supabase(Docker)가 응답하지 않는다. `docker info`가 30초 넘게 응답하지 않고, 54321(API) · 54322(Postgres) 연결은 시간 초과로 끝난다. 자체 스택(`e2e/lib/localStack.js`)은 이 DB가 있어야 실행된다. 관련 묶음 회귀 시험(F-PM · F-PFH · F-PMS · F-ME · F-SPL)도 같은 까닭으로 돌리지 못했다.
- 그 대신 **화면 대역 BFF**로 화면을 확인했다(`project-panel-files-room-standin.txt`). 작은 대역 서버가 고정 데이터(가나정밀 설비 점검 방 · 원칙 · 마일스톤 2 · 사람 3 · 산출물 36)를 돌려주고, 나머지 API에는 빈 값을 준다. 이 대역 서버에 이 작업 트리의 Vite와 고치기 전 코드(origin/main `09ad5da1`)의 Vite를 연결했다. 시험과 같은 측정 함수로 쟀다. 화면 코드는 실제 코드 그대로다. 대역 서버와 측정 스크립트는 `/private/tmp/claude-501/s/590119941416/scratchpad/ppf-mock/`(`fakebff.mjs` · `look.mjs` · `act.mjs`)에 있다.
  - 산출물 줄 수(고치기 전 → 고친 뒤): 1440×800 0 → 6(마일스톤이 높이 규칙으로 접힘), 1440×900 2 → 6, 1728×1117 6 → 10. 원칙 · 마일스톤을 펼쳐 고정하면 1440×800에서 4줄, 「크게 보기」를 누르면 7줄
  - 사람 펼침 → 원칙 · 마일스톤이 접히고 3줄(안내 두 단락 포함) → ⓘ로 안내를 접으면 5줄 → 「크게 보기」 7줄 → 새로 고쳐도 크게 보기 유지 → 다시 누르면 사람 펼침 · 안내 접힘으로 돌아와 5줄 · 저장값 `{"chosen":{"members":"open"},"big":null,"notes":"hidden"}`
  - Tab 순서: 원칙 머리 → 목록 접기 → 마일스톤 머리 → 사람 머리 → ⓘ → 대화방 → 초대 → 사람 줄 셋 → 폴더/최근 순 → 크게 보기 → 찾기
  - 밤 테마 1440×800, 묶음 상자 1280×800 · 휴대폰 390(마일스톤 펼침 · 사람 접힘, 가로로 넘치지 않음), 페이지 오류 0
  - 사진: `ppf-standin-before-1440x800.png` · `ppf-standin-before-1440x900.png`(고치기 전), `ppf-standin-after-1440x800.png` · `ppf-standin-after-1440x900.png` · `ppf-standin-after-1728x1117.png`(고친 뒤 기본값), `ppf-standin-members-open-1440x800.png`, `ppf-standin-big-1440x800.png`, `ppf-standin-dark-1440x800.png`, `ppf-standin-pile-1280x800.png`, `ppf-standin-pile-390.png`
- 대역으로 확인하며 찾아 고친 문제: 접힌 「사람」 머리가 좁아 「사\n람」으로 줄이 나뉘던 것, 셋째 얼굴이 반만 보이던 것(이제 공간에 맞는 얼굴만 온전히 보이고 「대화방」은 접혔을 때 아이콘만), 시험에서 줄을 셀 때 마일스톤의 `ul.rows`를 세던 것(`> .rows`로 고침)
- 기존 시험 수정: `project-members.spec.js` · `project-folder-handover.spec.js`는 사람 줄을 확인하므로 시작할 때 사람 칸을 펼친 채로 둔다(`pgl-panel-folds` = `{chosen: {members: 'open'}}`). 사람 칸이 기본으로 접히게 바뀌었기 때문이다.
- 시험하지 않은 것: 실제 스택의 F-PPF-01~09와 관련 묶음 회귀 시험, 고치기 전 코드에서 F-PPF-01 실패(Docker가 다시 응답하면 `/private/tmp/claude-501/s/590119941416/scratchpad/ppf-before`에 시험 파일을 복사해 돌린다), 실제 터치 기기, 영어 화면

## 남은 일(Docker가 돌아온 뒤)

- Playwright F-PPF-01~09 실행 · 사진(1440×800 · 1728×1117 · 밤 · 1280 묶음 상자 · 휴대폰 390), 결과 `project-panel-files-room-rows.json`
- 고치기 전 코드에서 F-PPF-01 실패 기록(`/private/tmp/claude-501/s/590119941416/scratchpad/ppf-before` — origin/main `09ad5da1` 작업 트리, 시험 파일만 복사)
- 이웃 묶음 회귀: `project-members` · `project-folder-handover` · `project-milestones` · `milestone-edit` · `stack-plan-share-menu`
- 데모 영상(가나정밀 · 윤가람 · 정하윤, 계정 `pro-rt-panel-files-a@uengine.org`, 끝나면 행 삭제) · 구현 설명 영상 → 일부 공개 → 이 파일 「## 영상」
- 그다음 `gh pr ready` → `review-request.sh`

## 영상

- 아직 없음 — 데모 녹화는 자체 스택(로컬 Supabase)이 있어야 해서 Docker가 다시 응답하면 만든다.
