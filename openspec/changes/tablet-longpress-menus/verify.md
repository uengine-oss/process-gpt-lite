# 검증 — tablet-longpress-menus (2026-12-13 06:56 · 단계 A+B)

## 요약
이 change 의 proposal · 스펙 델타 2개(answer-share 수정 1 · 추가 2, file-multi-select 수정 1) · design · tasks 를 읽었습니다. 기존 스펙도 대조했습니다: answer-share, file-multi-select, chat-artifacts, project-thread-delete, room-reactions. 바뀐 코드도 확인했습니다: `holdMenu.js`, `RoomTrash.vue`, `fileRefs.js`, `pickedWords.js`, `fileSelectRules.js`, `Message.vue`, `app.js`.
글 언급은 파일 언급의 같은 길(`mentionFile` → `addFileRefs` → `turnRefs`)과 같은 읽기 규칙(`wordsFor`)을 다시 써서, 두 번째 구현이 없습니다. 서버가 칩을 붙일 때와 보낼 때 모두 그 사람의 권한으로 다시 읽습니다.
❌ 는 없습니다. 주의할 것은 세 가지입니다: 칩을 붙일 때 방이 빠지면 비공개 검사를 건너뜀(보낼 때 막힘), 공용 `v-hold` 변경이 메신저 반응 막대 회귀에서 빠짐, 보낸 글 칩의 첫 줄이 방 사람 모두에게 보임(위임 판단).

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 델타 일치 | proposal 「What Changes」 4항목이 각각 델타로 옮겨짐: answer-share 추가 「길게 눌러 연 메뉴는 …」, 추가 「답 · 글 메뉴의 「언급하기」 …」, 수정 「답의 행동은 …」(Lite 의 줄 제외) | ✅ | — |
| A1-2 | 「언급하기」 위치 · 조건 | answer-share 수정 요구는 「맨 위, 입력창이 있을 때만」. 추가 요구와 file-multi-select 수정(메뉴 항목 차례)도 같은 말을 함 | ✅ | — |
| A1-3 | 칩을 붙일 때 403 ↔ 코드 | 추가 요구는 「칩을 붙일 때와 보낼 때 모두 403」. design 결정 5 는 「누가 있는지 모르면 남도 보는 방으로 여긴다」. 그런데 `server/lib/fileRefs.js:216` 은 `room` 이 없으면 비공개 검사를 건너뜀(`/files/resolve` 의 room 은 골라서 넣는 값). 보낼 때는 `agent.js:817` 이 `room: threadId` 를 넘기므로 에이전트에게는 가지 않음 | ⚠️ | 스펙에 「칩 단계 검사는 방을 알 때, 마지막 확인은 보낼 때」라고 적거나, room 없는 비공개 글 칩을 거절 |
| A2-1 | 흐름: 취소 · 중복 · 빈 말 · 권한 없음 · 사이에 바뀜 | ✕ 로 빼기, 같은 글은 칩 하나, 칩만 있으면 「가리킨 글을 확인해 줘」, 읽을 수 없으면 「글을 찾지 못했어요.」, 보낼 때 다시 읽음(design 순서도 7번째) — 모두 요구 · 시나리오(F-TLM-04, TLM-I-01)에 있음 | ✅ | — |
| A2-2 | 보낸 칩을 눌렀지만 열 수 없는 사람 | 추가 요구 「칩을 눌러 원래 글로 가는 것은 … 볼 수 있는 사람에게만 열린다」. 못 여는 사람에게 무엇이 보이는지(누를 수 없음 / 알림)는 적혀 있지 않고 시나리오도 없음 | ⚠️ | 결과 한 줄과 시나리오 한 줄 더하기 |
| A2-3 | 길게 누르기 · 스크롤 | F-TLM-01~03 이 세 크기 × 기기 길게 누르기 시간 세 가지를 덮음. 메뉴 밖을 탭하면 닫힘도 적혀 있음 | ✅ | — |
| A3-1 | 권한 · 개인정보 | 서버가 다시 읽음(`wordsRef` → `PW.wordsFor`). 남의 비공개 글은 없음. 남도 보는 방의 내 비공개 글은 403. 「그 방이나 글을 말하지 않음」. 남이 쓴 글은 「자료로 읽기」 묶음으로 감쌈 | ✅ | — |
| A3-2 | 보낸 칩의 첫 줄이 방 사람에게 보임 | 추가 요구 다섯째 점과 design 결정 5 에 「위임 판단」으로 까닭(파일 칩 이름과 같음)이 적혀 있음 | ⚠️ | 위임 판단이므로 그대로 둬도 됨. PO 검수 때 한 번 보여 주면 좋음 |
| A3-3 | 한도 | 칩 10개 × 한 글 12,000자, 합계 상한 없음(위임 판단, design 결정 5 · Risks) | ⚠️ | — (까닭이 적혀 있음) |
| A3-4 | 다국어 · 휴대폰 · 접근성 | 사전(`src/i18n/ko-en.json`)에 새 문구가 있고 영어 문구는 `L()` 로 감쌈. 터치에서 초점 안 줌, 초점 테두리 안 잘림, 390 시나리오 있음 | ✅ | — |
| A4-1 | MODIFIED 를 빠짐없이 옮겼나 | answer-share 「답의 행동은 …」: 원래 6개 시나리오(F-AS-01 · 03, F-CM-01 · 03 · 04, F-MSM-01)와 본문 단락이 모두 있음. 안내 문구 「폴더 정리 → 지식 정리」 변경은 `HoldHint.vue:32` 와 같음. file-multi-select 「대화의 글 …도 고른다」의 본문과 시나리오 2개도 다 있음 | ✅ | — |
| A4-2 | chat-artifacts 「파일 메뉴의 「언급하기」로 파일 칩을 …」와의 관계 | 그 요구의 「파일 칩은 모두 10개까지」와, 새 요구의 「파일 · 메일 칩과 합쳐 10개」가 같은 상한임. 입력창이 없으면 안 보임, 터치 초점 규칙도 같음 | ✅ | — |
| A4-3 | project-thread-delete · chat-thread-list (목록 줄 길게 누르기) | 두 스펙 모두 「가림막의 contextmenu 로 닫힘」을 정하지 않아 부딪치지 않음. PC 오른쪽 클릭으로 닫는 것은 그대로 남음(`RoomTrash.vue:43`) | ✅ | — |
| A4-4 | room-reactions 「반응 막대 … 길게 누르면(약 0.45초)」 | 바뀐 `holdMenu.js` 를 메신저 말풍선도 씀(파일 머리 주석 · design 결정 1). 기기의 contextmenu 가 먼저 오면 0.45초보다 일찍 열림. 그 스펙의 「약 0.45초」와 어긋나지는 않지만 이 change 의 델타 · 회귀 목록에 없음 | ⚠️ | design 「시험」의 회귀 목록에 room-reactions 를 넣거나, 해당 없다는 까닭을 한 줄 적기 |
| A5 | 열린 다른 change | `openspec/changes/*` 에 이 change 말고 다른 change 가 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 글 칩 = 파일 칩과 같은 길 | `app.mentionFile` → `Composer` → `app.addFileRefs`(`src/stores/app.js:844`) → `fileRefs.resolveOne` / `turnRefs`(`server/lib/fileRefs.js:188, 450`). 새 신호 · 새 경로가 없음 | ✅ | — |
| B1-2 | 글 읽기 · 첫 줄 · 정리 | `pickedWords.wordsFor` · `firstLine` · `wordsOf` · `authorOf` 를 다시 씀(`fileRefs.js:214-219, 526`). 한도도 대화방 공유의 `SHARE_LIMIT` 를 그대로 씀 | ✅ | — |
| B1-3 | 스크롤 | 공용 `.menu-scroll`(`styles/base.css`) 하나를 다섯 메뉴가 씀(Grep 결과 6개 파일) | ✅ | — |
| B1-4 | 화면 · 서버의 「글」 규칙이 두 벌 | `src/fileSelectRules.js isWords` 와 `server/lib/pickedWords.js isWordsRow`. 원래 있던 꼴이고 사례 JSON 이 둘을 같이 돌림(design 「Risks / Trade-offs」에 적혀 있음) | ⚠️ | — (까닭이 적혀 있음) |
| B2-1 | 공용 `v-hold` 동작 변경 | contextmenu 가 먼저 오면 바로 엶 + `quiet(2000)`. Shift+F10 의 `quiet` 를 다시 씀. 앱의 모든 길게 누르기 메뉴가 영향을 받음 | ⚠️ | A4-4 와 같음(메신저 반응 막대 회귀) |
| B2-2 | 메신저 · 지식에서 거절 | `fileRefs.js:551` 은 지식에 놓을 때 400. 메신저 `forSend` 에는 `words` 분기가 없음(`fileRefs.js:250~`). 요구와 같음 | ✅ | — |
| B3-1 | 뜻을 코드로 읽지 않음 | 「Lite 의 줄」은 `content.handback` 구조 표시, 첫 줄은 Markdown 기호를 빼는 형식 규칙(`fileSelectRules.js:20`). 사람 말의 뜻을 정규식 · 낱말로 읽는 코드가 없음 | ✅ | — |
| B3-2 | 여러 사용자 · 여러 대 | 새 테이블 · 서버 메모리 없음. 요청마다 DB 를 읽음. 칩 상한은 화면과 서버가 같음(design 「여러 사용자 · 여러 대일 때」) | ✅ | — |
| B3-3 | 권한은 서버가 확인 | 비공개 · 남의 방은 서버가 거름. `othersRead` 는 DB 오류면 「남도 봄」으로 닫힌 쪽(`fileRefs.js:224`) | ✅ | (A1-3 의 room 이 없을 때만 주의) |
| B3-4 | design 형식 | ADR 머리말, Context · Goals · Decisions(고르지 않은 안) · classDiagram · sequenceDiagram 2개 · 「배포 변화 없음」 · 여러 대 · Risks · 결과가 있음. 「D 번호 없음」과 작업 보드가 M-… 가 아닌 것은 까닭(갈래 A)과 함께 적혀 있음 | ⚠️ | — |
| B3-5 | 설정 값 · 공개 저장소 | 새 환경 변수 없음(2초 · 450 ms 는 코드 상수). 사람 이름은 기존 스펙의 가상 인물. 녹화 링크는 이전 change 들과 같은 관행 | ✅ | — |
| B4-1 | 요구 ↔ 설계 | 길게 누르기(결정 1), 스크롤(결정 2), Lite 의 줄(결정 3), 언급(결정 4), 공개 범위 · 한도(결정 5)가 요구와 하나씩 맞음. 설계에만 있는 일 — 폴더 · 산출물 · 고른 것 메뉴도 스크롤 — 은 요구 「길게 눌러 연 메뉴 …」의 대상 목록에 들어 있음 | ✅ | — |
| B4-2 | 시트 높이 | 요구는 「화면의 80%(휴대폰 86%)까지」, 코드는 `min(80dvh, 640/680px)`(`FileCardMenu.vue:198`, `AnswerShareSheet.vue:390`). 「까지」라 어긋나지는 않지만 px 상한은 스펙에 없음 | ⚠️ | 스펙에 px 상한도 적기(선택) |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-13 06:56 · 단계 all · 모델 opus · 118초 · docs=dfb4bb941c780205 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
