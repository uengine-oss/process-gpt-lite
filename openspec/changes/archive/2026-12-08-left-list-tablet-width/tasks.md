# 작업 — left-list-tablet-width

바로 수정하는 change다(계획 검토 단계가 아니다). 스펙 델타와 design.md는 구현을 마친 뒤 실제 구현에 맞춰 작성했다. 완료한 항목에는 표시했다.

## 1. 원인

- [x] 1.1 고치기 전 코드(origin/main `09ad5da1`)로 사용자 화면(가로 태블릿 1000 · 「프로젝트」 탭)을 재현했다. 목록(`aside.plist`)도, 접힌 목록 단추(`left-fold`)도 없었고, 안내 문구와 입력창만 있었다(`design.md` 재현 표 — 1000 · 900 · 800 · 768 × 프로젝트 · 프로세스 · 대화 목록 · 폴더 · 팀).
- [x] 1.2 원인은 #240과 같은 빈틈이다. 휴대폰(창 ≤ 760)과 넓은 페이지(> 1000) 사이에서 `leftColumnPlace`는 목록에 `none`을 반환했고, `MainView`는 `wide`일 때만 목록을 그렸다.
- [x] 1.3 같은 폭에서 다른 왼쪽 요소의 배치: 대화 목록은 채팅 위 시트로 보이고, 폴더 · 팀은 페이지 전체 화면이라 빈틈이 없다. Home은 #240에서 고쳤다.

## 2. 고침(스펙 `left-list-width`의 네 Requirement)

- [x] 2.1 `src/leftColumn.js`: 자리 `slim`(300px 칸), `SLIM_W` · `SLIM_CHAT_MIN` · `fitsSlim`을 더했다. `leftEdge('slim') = 300`이다. 넓지 않은 페이지의 프로젝트 · 프로세스 목록은 공간이 충분하면 `slim`, 부족하면 `folded`(단추를 누르면 `over`)다. 대화 목록은 그대로 `none`이다.
- [x] 2.2 `src/views/MainView.vue`: `ProjectList` · `RoutineList`를 `leftShown`(column · slim · over)일 때 그린다. 채팅 영역이 오른쪽으로 이동하는 폭(`--left-edge`) · 산출물 배치 · 머리줄 탭의 중앙 위치에 실제 칸 폭(`leftW`)을 쓴다. 접힌 목록을 여는 단추의 설명은 문서 · 좁은 화면을 구분한다.
- [x] 2.3 `src/components/ProjectList.vue` · `RoutineList.vue`: `.slim` 모양(너비 `--slim-w`, 여백 · 글자 크기)을 더했다.
- [x] 2.4 칸 폭 · 경계를 측정 사진으로 정했다(`design.md` 결정 2, `openspec/specs/left-list-width/e2e/results/measure/`).

## 3. 시험

- [x] 3.1 단위 시험 `server/test/leftListPlace.test.js` LLT-U-01~07. #240의 HW-U-07을 새 규칙에 맞게 고쳤다. `docLayout.test.js` · `homeDockPlace.test.js`도 함께 실행했다.
- [x] 3.2 Playwright `e2e/tests/feature/left-list-width.spec.js` F-LLT-01~08(자기 스택). 고치기 전 코드에서 F-LLT-01이 실패하는 것도 확인한다. — 8/8. 고치기 전 코드에서는 7건이 실패했다(`record.md`).
- [x] 3.3 관련 기존 시험을 다시 실행한다: doc-layout F-DL · home-dock-width F-HW · chat-thread-list · project-topics · project-thread-delete · 스모크 화면. — 51 통과, 실패 2건(F-CT-11 · F-PS-01)은 고치기 전 코드에서도 같다.
- [x] 3.4 `vite build`
- [x] 3.5 화면 사진(태블릿 1000 · 900 · 800 · 768 세로 · 휴대폰 390 · PC 1280 · 밤 테마)을 e2e 실행에서 찍고 직접 열어 본다. 측정 사진(고정 데이터)도 찍어서 열어 보았다.

## 4. 문서

- [x] 4.1 스펙 델타 `left-list-width`(새 capability)
- [x] 4.2 design.md(ADR · Mermaid 클래스 · 시퀀스 · 폭별 자리 표)
- [x] 4.3 카탈로그 §148, CHANGELOG
- [x] 4.4 한국어 문서 윤문(codex astra)

## 5. 영상

- [x] 5.1 데모(가나정밀 · 윤가람, 이 작업 트리로 띄운 자기 스택): 가로 태블릿 1000 「프로젝트」 → 기둥 → 고르기, 「프로세스」도 같게, 돌리기, 고치기 전 빈 화면과 견주기.
- [x] 5.2 구현 설명: 문제(슬라이드로 다시 그림) → 원인(#240과 같은 빈틈) → 자리 규칙 → 시험 결과.

## 6. 사람이 확인할 것

- [ ] 6.1 실제 가로 · 세로 태블릿에서 「프로젝트」 · 「프로세스」 목록이 왼쪽 기둥으로 보이고 고를 수 있는지
- [ ] 6.2 300px 칸 · 내용 영역 최소 440px(문서 창이 없는 태블릿은 늘 기둥으로 표시)이 적절한지
- [ ] 6.3 대화 목록을 그 사이 폭에서도 채팅 위 시트로 둘지(이번 change는 바꾸지 않음)
