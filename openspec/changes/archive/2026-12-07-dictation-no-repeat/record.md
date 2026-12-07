# 기록 — dictation-no-repeat

휴대폰(안드로이드 Chrome)의 음성 입력이 같은 말을 중복으로 입력하던 결함.

- PR: https://github.com/uengine-oss/process-gpt-lite/pull/235 (feat/dictation-no-repeat, 병합 전)
- 요청: 2026-12-07 22:23 화면 녹화(안드로이드 태블릿 Chrome, 75초). 자세한 내용은 `proposal.md`.
- 원인: 입력창의 받아쓰기 기능이 결과 목록의 확정 결과를 모두 이어 붙였다. 예전 안드로이드 Chrome(연속 모드)은 이어지는 말의 중간 결과를 신뢰도 0인 확정 결과로 하나씩 추가로 넘긴다(Chromium becd144e 이전). 자세한 내용은 `design.md` Context.

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/dictation.test.js` DV-U-01~17 | 17/17. 고치기 전 코드에서는 DV-U-15 · 16이 녹화와 같은 텍스트가 나와 실패한다(결함을 잡는지 확인). 녹화에 나온 결과 15개를 고치기 전 코드에 넣으면 보낸 메시지와 한 글자까지 일치한다 |
| Playwright `e2e/tests/feature/voice-dictation.spec.js` F-VD-01~09 (2026-12-08) | 9/9. 이 작업 트리의 BFF(:9101), 빌드한 화면(:5501), 개발 DB(:54322)를 사용해 실행했다. F-VD-09는 휴대폰 390(밝은 테마)과 안드로이드 태블릿처럼 데스크톱 사이트를 요청한 1280 화면(밤 테마)에서 같은 순서로 입력한다(이번에 태블릿 화면을 추가했다). base(4aac5120)의 `src/useDictation.js`로 빌드한 화면에서는 4번째 결과에 「이응 이응 이응 오피스를 이응 오피스를 열어서」가 출력되어 실패한다 |
| 실제 Chromium(임시 하네스: 이 브랜치의 모듈 + 실제 `<textarea>` + 가짜 인식기) | 녹화 순서 → 한 번만, 세션 종료 → 새 세션에서 다시 붙이지 않음, 키보드로 「!」 입력 후 이어지는 부분만, 페이지 오류 없음 |
| 서버 단위 시험 전체(통합 시험 제외, 같은 플래그로 base와 비교) | 이 브랜치 2793개 중 통과 2137 · 실패 169 · 건너뜀 487, base(4aac5120) 2790개 중 통과 2134 · 실패 169 · 건너뜀 487. 실패 169개는 양쪽에서 이름까지 같다(이 PC에 개발 DB가 없음 — `127.0.0.1:54322` 연결 거부, 공용 node_modules에 없는 모듈 등, 21개 파일). 추가된 3개는 DV-U-15~17이고 모두 통과 |
| `openspec validate dictation-no-repeat --strict` · Mermaid 2/2 | 통과 |

## 영상

- 데모(대역 — 음성 인식은 안드로이드 Chrome의 이벤트 순서를 재현한 가짜 인식기이며, 모델과 deepagents는 모의 구현이다. 화면 · 서버 · 개발 DB는 실제다): https://youtu.be/XPgq0pdAwUA (1:36, 일부 공개). 영업 담당 윤가람이 휴대폰(390)에서 「다음 주 화요일 가나정밀 방문 일정 잡아 줘」라고 말한다. 수정 전 코드(base로 빌드한 화면)에서는 같은 말이 중복으로 누적되고, 수정 후 코드에서는 한 번만 입력된다. 쉬었다가 다시 말한 뒤 전송하는 장면과 메일 답장 「말로 답하기」 장면도 담았다.
- 구현 설명: https://youtu.be/_PJGlpWW0PU (3:38, 일부 공개). 원인(Chromium 소스로 확인) → 구성 → 판단 순서 → 그 밖의 경우 → 새로 정한 사항 · 설계와 달라진 사항 → 실제 화면(F-VD-09 사진) → 시험 결과와 시험하지 않은 항목.
- 원본 폴더: `pgpt-pro/demo/product/dictation-no-repeat-demo-ko/` · `pgpt-pro/demo/explain/` (slug `dictation-no-repeat-ko`) · `pgpt-pro/demo/product/dictation-no-repeat-explain-ko/`
- 스펙 증거: `openspec/specs/speech-to-text/e2e/results/dictation-no-repeat-demo-ko-frame-01~05.webp`, 화면 시험 사진 `f-vd-09-phone-light.png` · `f-vd-09-tablet-1280-dark.png` · `f-vd-09-before-fix-phone.png`(수정 전 화면에서 실패한 모습), 실행 기록 `f-vd-1208-dictation-no-repeat.txt`
- 녹화 중 발견한 제품 결함: 없다.

## 무엇이 실제였나

- 실제: 이 브랜치의 받아쓰기 모듈, Playwright Chromium. 화면 시험과 데모에서는 이 작업 트리의 Lite 서버 · 화면 · 개발 DB도 실제로 사용했다.
- 대역: 브라우저 음성 인식(가짜 인식기). 안드로이드 Chrome의 결과 형태는 Chromium 소스와 녹화 마지막에 보낸 메시지에서 복원한 순서로 재현했다. 데모의 모델(메일 답장 칸 채우기 포함)과 deepagents의 응답도 대역이다.

## 사람이 확인할 것

- 실제 안드로이드 기기에서 받아쓰기: 이전 Chrome(중복 입력이 발생하던 버전)과 수정된 버전의 Chrome에서 각각 길게 말하고, 쉬었다가 다시 말해 본다.

## 검수 요청

- 검수 요청 · 2026-12-07 22:51

## 피드백

- 2026-12-08T03:15:17+09:00 — 영상 만들어

## 영상 요청

- 영상 · 2026-12-08 03:25 · 만드는 중 · 대시보드 피드백 · 에이전트가 시험 화면 · 데모 · 설명 영상
