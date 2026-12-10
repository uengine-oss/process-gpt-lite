# 작업 — search-result-jump

채팅 요청(결함 수정)이므로 계획 검토 없이 바로 구현한다. 수정 전 코드로 먼저 재현했고, 스펙 델타와 design.md 초안은 구현 전에 독립 검증(spec-check)을 받는다.

## 1. 재현 · 원인

- [x] 1.1 수정 전 코드(origin/main `aea5e41f`)에서 F-SRJ-00 재현 — 결과를 눌러도 주소 `/chat` · 맨 아래 유지 · 강조 없음(`srj-00-before.txt`)
- [x] 1.2 원인: 메시지 id를 전달하지 않음 · 목록 밖 메시지 아님(방 전체 읽음) · 휴대폰 22vh 배치와 visual viewport · 결과 종류별 결함 4가지(design 원인)

## 2. 구현

- [x] 2.1 서버 검색(`server/lib/search.js`): 화면이 있는 방(chat · project · process)만 검색 · note 줄 제외 · 프로세스 `inst`(방의 ref) · `%` `_` `\` 이스케이프 처리 · 빈 검색어는 빈 결과
- [x] 2.2 `src/searchJump.js`(새 파일): 주소(jumpPath · wholePath) · 메시지 위치(placeParts · placeLabel) · 잘라 낸 글(snippet) · 일치하는 메시지(findMatches) · 띠 순서(stepFind · findCount) · 렌더링된 줄(focusTarget) · 할 일(placeOf)
- [x] 2.3 검색 창(`SearchOverlay.vue`): 결과 줄(메시지 위치 · 날짜 · 잘라 낸 글 · mark) · 결과 없음 · 실패 안내 · 선택 시 포커스 해제 → 홈 탭 · 목록 닫기 → 이동 → 찾기 시작 · 휴대폰 상단 배치 · 결과 높이 = `visibleBottom`(`src/viewport.js`에 추가) · `enterkeyhint="search"` · Enter로 포커스 해제 · 띠의 검색어로 다시 열기
- [x] 2.4 채팅 칸(`ChatColumn.vue`): 가져오기 함수 하나(`bringUp` — 기존 `?m=`에도 사용, 파일 묶음 · 작업 카드 대응) · seek(대기 · 표시 · 방 전체로 이동 · 다시 읽기 · 찾지 못함 안내) · srj-hit · srj-now 표시 · CSS.highlights 낱말 표시 · 띠가 있으면 목록 위 여백 추가
- [x] 2.5 찾기 띠(`FindBar.vue`, 새 파일): 「N개 중 k」(aria-live) · ↑ · ↓ · × · Esc / 스토어 상태(`stores/app.js` find · startFind · moveFind · closeFind, 페이지 전체 순번) / 다른 방으로 이동하거나 페이지를 떠나면 닫기(`MainView.vue`)
- [x] 2.6 한 · 영 사전 7줄(`src/i18n/ko-en.json`)

## 3. 시험

- [x] 3.1 단위 SRJ-U-01~05 5/5 (`server/test/searchJump.test.js`)
- [x] 3.2 통합 SRJ-I-01~02 2/2 (`server/test/searchJump.integration.test.js`, 로컬 DB)
- [x] 3.3 Playwright F-SRJ-00~07(자체 스택, 스크린샷 PC 1280 · 휴대폰 390 · 야간 · 영어) — 수정 전 F-SRJ-00 실패 기록
- [x] 3.4 관련 시험(단위 93/93 · guardrails 4/4 · project-milestones F-PMS-06~10) · `vite build`

## 4. 문서 · 영상

- [x] 4.1 스펙 델타 · design을 구현에 맞추고 spec-check 재실행
- [x] 4.2 CHANGELOG · e2e/README §172 · record.md
- [x] 4.3 데모 영상(수정 전/후) https://youtu.be/3TZAeVqmbAg · 구현 설명 영상 https://youtu.be/ygSSfoeYSNU · 업로드 후 제작 파일 삭제
