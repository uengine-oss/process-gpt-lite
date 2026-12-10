# 기록 — search-result-jump

## 요청

- 2026-12-10 10:47 · 채팅(휴대폰 화면 녹화 10:38) · 유형: 결함 수정 · 원문은 proposal.md 「요청」. 동일 이슈 판정: 동일 이슈 없음(후보 0).

## 진행

- 2026-12-10 · 재현(수정 전 코드 origin/main `aea5e41f`, 자체 스택 F-SRJ-00): 65일 전 결과를 눌러도 주소 `/chat` 그대로, 목록 맨 아래(scrollTop 19975 = 최대) 그대로, 강조 없음 — 메시지는 목록 안에 있었다(방 전체를 읽음). 결과 7건에 이동할 곳이 없는 방(메신저 도우미 작업 방)과 프로젝트 계획 줄이 섞여 있었고, 프로세스 건의 메시지는 「채팅」으로 표시되었다(`openspec/specs/chat-search/e2e/results/srj-00-before.txt`).
- 2026-12-10 · 스펙 델타(`specs/chat-search/spec.md`, 새 기능) · design.md 초안 · tasks.md 작성. proposal에 Capabilities · Impact · 범위 밖 · 위임 판단을 추가했다.
- 검증 · 2026-12-10 12:49 · 단계 A+B · 통과 (verify.md)
- 2026-12-10 · 1차 검증의 ⚠️(수정 사항 · 질문 사항 없음)를 구현 · 문서에 반영했다. 띠가 사라지는 시점(사용자가 다른 방으로 이동할 때만 — 시스템이 주제에서 프로젝트 전체로 이동할 때는 유지), 결과 없음 · 검색 실패 안내, 순번을 화면 읽기 프로그램에 알림(aria-live), 휴대폰 결과 높이를 `viewport.js` 한 곳에서 처리(visibleBottom), 결정 1에서 선택하지 않은 안의 사유(서버에도 주제 규칙이 있지만 검색마다 방 전체를 읽어야 함)를 바로잡았다.
- 2026-12-10 · 구현: 서버 검색(`server/lib/search.js` — 화면이 있는 방만 검색, note 줄 제외, 프로세스 건 번호 `inst`, `%` · `_`를 글자 그대로 검색, 검색어 200자까지), 화면 규칙 `src/searchJump.js`(새 파일), 검색 창 `SearchOverlay.vue`, 채팅 칸 `ChatColumn.vue`(기존 `?m=` 링크와 같은 가져오기 함수), 찾기 띠 `FindBar.vue`(새 파일), 스토어 상태 `find`, `MainView.vue`(다른 방으로 이동하거나 페이지를 떠나면 닫기), `viewport.js`(visibleBottom), 한영 사전 7줄.
- 2026-12-10 · 구현 중 발견해 수정한 것: ① 띠를 닫은 뒤 같은 결과를 다시 누르면 무시되었다(순번을 띠마다 1부터 셈 → 페이지 전체 순번, F-SRJ-05). ② 휴대폰 주제 화면에서 띠가 주제 막대를 가렸다(띠가 있으면 목록 위 여백을 늘림, `f-srj-04-project-390`). ③ 검색으로 찾은 메시지에는 `?m=` 링크의 붉은 빛남 대신 띠가 있는 동안 유지되는 표시를 쓴다(빛남이 줄 전체에 번져 보였다).
- 2026-12-10 · 관련 시험: 단위 · 통합 93/93(searchJump · searchJump 통합 · convOf · projectTopics · fileGroups · i18n-dictionary · topBarFit · appWindow · roomTrash 통합 · conversationMove 통합). Playwright(자체 스택) guardrails 4/4(F-GR-03 「지시한 메시지 보기」 `?m=`), project-milestones F-PMS-06~10 5/5(F-PMS-07 날짜 → 해당 메시지 `?m=`). F-PMS-01은 오늘부터 22일 뒤가 2027년이라 날짜 표시에 연도가 붙어 실패한다(이 변경에서 수정하지 않은 날짜 표시 — 시험의 기대값이 연도가 바뀌는 시점을 고려하지 않음). 이후 F-PMS-02~05는 F-PMS-01이 만든 상태에 의존하므로 건너뛰었다. 다른 스펙의 결과 스크린샷은 되돌렸다.
- 검증 · 2026-12-10 13:10 · 단계 A+B · 통과 (verify.md)
- 2026-12-10 · 2차 검증의 ⚠️ 반영: proposal의 「거른 목록」 문장, 더는 열 수 없는 프로세스 건 시나리오(F-SRJ-04 — 건 화면의 사유 · 「다시 시도」 · 「닫기」, 띠 없음), 빈 검색어 · 200자 상한, 띠의 Esc보다 다른 패널(검색 창 · 시트 · 메뉴 · 산출물 상자 · 채팅 위 목록) 우선(F-SRJ-01 — 「+」 메뉴), 권한 경계 · 주소 규칙(askPerson) · LIKE escape · note 조건을 design에 적고, 흐름 그림에 건을 열 수 없는 분기를 추가했다. proposal의 첨부 드라이브 링크는 저장소 관례(보관된 change 57개 중 22개)에 따라 유지했다.

## 겹침 · 병합 순서

- 열린 PR #259~#264와 진행 중인 작업 트리들이 e2e 카탈로그 §163~§166(및 이후 번호)을 사용하므로 이 변경은 §172를 사용한다(167~171은 비워 둠).
- 겹치는 파일: `src/i18n/ko-en.json` · `CHANGELOG.md` · `e2e/README.md`는 다른 PR과 같은 위치(끝)에 추가하므로 병합 시 양쪽 내용을 유지한다. `ChatColumn.vue` · `SearchOverlay.vue` · `server/lib/search.js`를 수정한 열린 PR은 없다(#264 폴더 → 지식은 문구만 변경).

## 후속 후보

- 메신저 방 · 1:1 메시지, 파일, 지식(공유 폴더), 사람을 상단 검색에 추가하기(이번 범위 밖 — 현재 검색에는 이 결과가 없음).
- LIKE escape 도우미를 공용 도우미 하나로 통합하기(`lib/folders/refs.js` · `lib/ontology/classic.js` · `lib/search.js`).
- 메시지가 아주 많은 사용자가 늘면 검색에 글자 색인(pg_trgm) 도입.
- 검증 · 2026-12-10 13:27 · 단계 A+B · 통과 (verify.md)
