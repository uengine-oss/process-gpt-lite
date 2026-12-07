# 기록 — dictation-no-repeat

휴대폰(안드로이드 Chrome)의 음성 입력이 같은 말을 겹쳐 넣던 결함.

- PR: (PR_URL)
- 요청: 2026-12-07 22:23 화면 녹화(안드로이드 태블릿 Chrome, 75초). 자세한 내용은 `proposal.md`.
- 원인: 입력창 받아쓰기가 결과 목록의 확정 결과를 모두 이어 붙였다. 예전 안드로이드 Chrome(연속 모드)은 이어지는 말의 중간 결과를 신뢰도 0인 확정 결과로 하나씩 더 넘긴다(Chromium becd144e 이전). 자세한 내용은 `design.md` Context.

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/dictation.test.js` DV-U-01~17 | 17/17. 고치기 전 코드에서는 DV-U-15 · 16이 녹화와 같은 글로 실패한다(결함을 잡는지 확인). 녹화의 결과 15개를 고치기 전 코드에 넣으면 보낸 메시지와 글자 하나까지 일치한다 |
| Playwright `e2e/tests/feature/voice-dictation.spec.js` F-VD-09(휴대폰 390) | 작성 · 목록 확인(9개). 이 PC에 개발 DB가 없어(Docker 꺼짐) 실행하지 못했다 |
| 실제 Chromium(임시 하네스: 이 브랜치의 모듈 + 실제 `<textarea>` + 가짜 인식기) | 녹화 순서 → 한 번만, 세션 끝 → 새 세션에서 다시 붙이지 않음, 키보드로 「!」 입력 뒤 이어지는 부분만, 페이지 오류 없음 |
| 서버 단위 시험 전체(통합 시험 제외, 같은 플래그로 base와 비교) | (UNIT_RESULT) |
| `openspec validate dictation-no-repeat --strict` · Mermaid 2/2 | 통과 |

## 영상

만들지 않았다. 지시에 따라 영상은 이번 범위에 넣지 않았다.

## 무엇이 실제였나

- 실제: 이 브랜치의 받아쓰기 모듈, Playwright Chromium.
- 대역: 브라우저 음성 인식(가짜 인식기). 안드로이드 Chrome의 결과 모양은 Chromium 소스와 녹화 끝에 보낸 메시지에서 되살린 순서로 흉내 냈다.

## 사람이 확인할 것

- 실제 안드로이드 기기에서 받아쓰기: 예전 Chrome(겹쳐 들어가던 판)과 수정된 버전의 Chrome에서 각각 길게 말하고, 쉬었다가 다시 말해 본다.
- 개발 DB가 있는 PC에서 F-VD-01~09 실행.
