# 검증 — tablet-longpress-menus (2026-12-13 07:06 · 단계 A+B)

## 요약
읽은 것: proposal, 델타 두 개(answer-share 수정 1 · 추가 2, file-multi-select 수정 1), design, tasks. 비교한 기존 스펙: `answer-share`, `file-multi-select`, `chat-artifacts`. 확인한 코드: `fileRefs.js` · `pickedWords.js` · `fileSelectRules.js` · `holdMenu.js` · `.menu-scroll` · `/files/resolve`.
- 수정 델타 두 개는 원래 요구를 빠짐없이 옮겼습니다.
- 글 언급은 이미 있는 파일 언급 경로를 그대로 다시 씁니다(`app.mentionFile` → `addFileRefs` → `fileRefs.turnRefs`).
- 글을 읽는 권한은 서버가 칩을 붙일 때와 보낼 때 모두 다시 확인합니다.
- ❌ 는 없습니다. 「길게 누르기 · 스크롤」 요구가 `answer-share` 에 놓인 것, 메신저 말풍선이 요구의 메뉴 목록에서 빠진 것은 ⚠️ 입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal 의 네 문제와 델타가 같은 말을 함 | proposal 「What Changes」 ↔ answer-share 추가 2 · 수정 1, file-multi-select 수정 | ✅ | — |
| A1 | Lite 의 줄에 메뉴 없음: 같은 결과로 적힘 | answer-share 수정 「… 브라우저 기본 동작」 ↔ F-TLM-03 「Lite 의 메뉴가 열리지 않는다」 | ✅ | — |
| A1 | 안내 문구 「폴더 정리」→「지식 정리」가 델타에서 말없이 바뀜(코드 `HoldHint.vue:32` 와는 맞춤) | answer-share 수정 요구의 안내 문단 | ⚠️ | design 또는 proposal 에 「folders-to-knowledge 에서 남은 옛 말을 맞춤」 한 줄 |
| A2 | 언급하기: 실패(404 「글을 찾지 못했어요.」 · 403 비공개) · 같은 글 두 번 · 칩만 보내기 · ✕ 로 빼기 · 입력창 없음 · 10개 상한 시나리오가 있음 | 「답 · 글 메뉴의 「언급하기」로 …」 F-TLM-04 · TLM-I-01 · TLM-U-01 | ✅ | — |
| A2 | 칩을 붙인 뒤, 보내기 전에 원래 글이 지워지거나 권한이 바뀌는 흐름: design 의 그림에만 있고 시나리오가 없음 | design 시퀀스 「보낼 때마다 다시 읽기」 | ⚠️ | TLM-I-01 에 「붙인 뒤 지움 → 보낼 때 그 칩은 까닭만」 AND 추가 |
| A2 | 길게 누르기와 스크롤: 기기의 길게 누르기 시간 세 가지 · 메뉴 밖 탭으로 닫기 · 가로 · 세로 · 짧은 가로 시나리오 | F-TLM-01 · 02 | ✅ | — |
| A3 | 권한 · 개인정보: 서버가 다시 읽음, 비공개 글은 남도 보는 방에서 403, 방을 모르면 남도 보는 방으로 여김 | 추가 요구 3번째 줄 · `fileRefs.js:216,223-230` | ✅ | — |
| A3 | 한도: 10칩 × 12,000자, 합계 상한 없음(위임 판단) | 추가 요구 마지막 줄 · design 결정 5 | ⚠️ | 위임 판단으로 적혀 있음 — 그대로 둠 |
| A3 | 다국어: 새 보조 글 2줄은 `ko-en.json:5184-5185` 에 있음, 서버 문구는 `L()` | `fileRefs.js:215-216,516,551` | ✅ | — |
| A3 | 보낸 글 칩(첫 줄 · 쓴 사람)이 그 방의 다른 사람에게 보임(위임 판단, 파일 칩과 같음) | 추가 요구 「보낸 글 아래의 칩 …」 · design 결정 5 | ⚠️ | 위임 판단으로 적혀 있음 |
| A4 | 수정 델타가 원래 요구를 빠짐없이 옮김(항목 · 시나리오 F-AS-01 · 03, F-CM-01 · 03 · 04, F-MSM-01 · 02) | `openspec/specs/answer-share/spec.md:12-57`, `file-multi-select/spec.md:159-180` | ✅ | — |
| A4 | 파일 언급과 같은 규칙(칩 하나 · 10개 · 터치는 초점 안 줌 · 입력창 없으면 숨김) | `chat-artifacts` 「파일 메뉴의 「언급하기」로 파일 칩을 입력창에 넣는다」 | ✅ | — |
| A4 | 「길게 눌러 연 메뉴 …」 요구가 파일 · 폴더 · 산출물 · 목록 줄 메뉴까지 정하는데 `answer-share` 에만 있음(그 메뉴들의 주인 스펙은 `chat-artifacts` · `file-multi-select` 등) | answer-share 추가 요구 2 | ⚠️ | 관련 스펙(`chat-artifacts` 파일 메뉴, 목록 삭제 스펙)에 「answer-share 의 이 요구를 따른다」는 참조 한 줄 |
| A5 | 열린 다른 change 없음 | `openspec/changes/*`(archive 제외) | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 글 언급은 새 신호 · 새 경로를 만들지 않고 `app.mentionFile` · `addFileRefs` · `/files/resolve` · `turnRefs` 를 다시 씀 | `fileRefs.js:68,188,213,449-453`, `routes/filing.js:36` | ✅ | — |
| B1 | 글 읽기 권한은 `pickedWords.wordsFor` · `wordsOf` · `firstLine` 을 다시 씀(두 번째 읽기 규칙 없음) | `fileRefs.js:214,219,527` | ✅ | — |
| B1 | 스크롤은 공용 `.menu-scroll` 하나를 메뉴 다섯 개가 같이 씀 | `base.css:149-150`, `AnswerShareSheet.vue:285,300` · `FileCardMenu.vue:125` · `FileSelectBar.vue:183` · `FolderMenu.vue:72` · `PileMenu.vue:35` | ✅ | — |
| B1 | 화면 · 서버에 「글」 · 「첫 줄」 규칙이 두 벌(이미 있던 구조). 사례 JSON 으로 같이 시험함 | design 「Risks」 · `fileSelectRules.js:14` · `pickedWords.js:28` | ⚠️ | 이미 있던 이중화. 사례 JSON 유지 |
| B2 | 길게 누르기 고침은 공용 `holdMenu.js` 한 곳에서 함. 가림막의 PC 오른쪽 클릭 닫기는 유지 | `holdMenu.js:10-29,50,77` · design 결정 1 | ✅ | — |
| B2 | answer-share 의 첫 항목이 「언급하기」로 바뀜: F-CM-03 · 04 기대값을 같이 고침 | 델타 F-CM-03 · F-CM-04 | ✅ | — |
| B3 | 사람 말의 뜻을 코드로 읽지 않음: Lite 의 줄은 구조 플래그 `content.handback` 으로 가림 | `pickedWords.js:28`, `fileSelectRules.js:14` | ✅ | — |
| B3 | 여러 사용자 · 여러 대: 새 상태 · 테이블 · 메모리 없음, 요청마다 DB 에서 다시 읽음. 「배포 변화 없음」 · 클래스 그림 · 시퀀스 그림 · 「여러 사용자 · 여러 대일 때」 절이 있음 | design 「그림」 · 「여러 사용자 …」 | ✅ | — |
| B3 | 권한을 화면에서만 감추지 않음: 칩을 붙일 때와 보낼 때(turn room) 모두 서버가 확인 | `fileRefs.js:235,438` | ✅ | — |
| B3 | 새 환경 변수 없음 | design 「운영 SQL · 설정 값은 없다」 | ✅ | — |
| B4 | 요구의 메뉴 목록(답 · 글 · 파일 · 폴더 · 산출물 · 고른 것 · 목록 줄)에 메신저 말풍선이 없음. 설계는 `v-hold` 를 쓰는 메신저 말풍선에도 같은 고침이 간다고 적음 | design 결정 1 ↔ answer-share 추가 요구 2 | ⚠️ | 요구 목록에 메신저 말풍선을 넣거나, 「공용 코드라 따라서 바뀜」 한 줄 |
| B4 | design 이 TLM-U-02 시험을 대지만 스펙 델타에는 그 시나리오가 없음 | design 「시험」 · tasks 4.2 | ⚠️ | 시나리오를 더하거나 시험 ID 를 스펙의 것과 맞춤 |
| B4 | 메뉴 시트 높이(80% · 휴대폰 86%)는 요구에 있고 설계는 `.menu-scroll` 만 말함. 시트 높이 값은 확인 못 함 | answer-share 추가 요구 2 「스크롤」 | ⚠️ | 확인 못 함 — design 에 시트 높이 값의 자리(파일 · 값)를 적기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-13 07:06 · 단계 all · 모델 opus · 76초 · docs=a2cb5c4cd5c5d339 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
