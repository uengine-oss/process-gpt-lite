# 기록 — variation-discard-fix

변형 「버리기」가 변형 대신 폴더 지우기를 부르던 결함.

- PR: https://github.com/uengine-oss/process-gpt-lite/pull/227 (feat/variation-discard-fix, 병합 전)
- 요청: 사용자 요청이 아니라 오케스트레이터가 찾은 결함(12-06, PR #226 「GitHub 주소만으로 폴더 추가」 작업 중). 자세한 내용은 `proposal.md`.
- 원인 · 시작: 11-26 챔피언 폴더 P0(28d540d3)이 `src/foldersApi.js` 에 같은 이름 `discard` 를 하나 더 추가 → 변형 화면 · 일괄 반영 시트의 「버리기」가 `DELETE /folders/:slug` 로 감. 서버가 빈 챔피언 폴더가 아니면 거절해 지워진 것은 없음.

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/apiClientKeys.test.js` AK-U-01~03 | 3/3. 고치기 전 코드에서는 AK-U-02 · 03 이 실패한다(결함을 잡는지 확인) |
| Playwright `e2e/tests/feature/variation-discard.spec.js` F-VD-01(1280) · F-VD-02(390) | 2/2. 「버리기」 → 「버림」, 폴더 그대로, 화면이 보낸 요청에 `DELETE /folders/:slug` 없음 |
| `openspec validate --strict` · Mermaid 2/2 | 통과 |

사진: `openspec/specs/variation-seats/e2e/results/vd-1280-before.png` · `vd-1280-after.png` · `vd-390-before.png` · `vd-390-after.png`.

## 영상

만들지 않았다. 새 기능이 아니라 이름 한 줄을 바로잡은 결함 고침이라, 시험 사진(전 · 후)으로 대신한다(design.md 결정 3). 사용자가 원하면 만든다.

## 무엇이 실제였나

- 실제: 이 브랜치의 Lite 서버 · 화면, 개발 DB, 폴더 · 변형 API.
- 대역: 없음(모델을 부르지 않는 흐름).
- 사람과 폴더는 지어낸 것이고, 시험이 끝나면 지운다.

## 함께 볼 것

- PR #226 도 같은 줄(`removeEmpty`)을 더한다. 어느 쪽이 먼저 들어가도 병합할 때 그 한 줄만 맞추면 된다.
- 11-26 이후 「버리기」를 눌렀는데도 남은 변형은 이 고침이 들어간 뒤 다시 누르면 버려진다.
