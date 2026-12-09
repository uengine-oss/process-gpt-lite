# 검증 — mining-admin-project-cases (2026-12-10 00:09 · 단계 A+B)

## 요약
proposal · 스펙 델타 3개 · design.md · tasks.md · 4회차 verify.md를 읽고, 기존 스펙(`mining-suggestion` · `process-map-formal` · `project-room` 등 「마이닝」이 나오는 스펙 8개)과 열린 change `edge-step-condition`에 맞춰 보았다. 바뀐 코드(`procSources.js` · `sourceFilter.js` · `routes/mining.js` · `routes/ontology.js:119` · `service.js:55,431` · `main.js:50-51`)도 확인했다.

계획 승인 뒤 고친 것들은 스펙에 반영되었다: RENAMED, 없어진 추천은 빈 패널, 링크로 연 흐름의 예외, CHANGELOG 업그레이드 안내. 새로 찾은 ❌는 없다. 남은 것은 ⚠️뿐이다: proposal · tasks가 아직 「결정 9」를 가리키는 것, 그리고 「후속」으로 미룬 엔진 합치기 · 캐시 · 상한.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 옛 주소 · 알림 · 빈 지도 / 셈하는 중의 규칙이 다섯 곳에서 서로 같다: ADDED 「「마이닝」은 따로 된 화면 없이…」, MODIFIED 「새 추천의 이름·설명과 알림」, `process-map-formal` MODIFIED, design 결정 3, 시퀀스 | 델타 `mining-suggestion` 11 · 79-95 · 153행, `process-map-formal` 7행 | ✅ | — |
| A1-2 | 제목과 본문이 어긋나던 것(「…주기와 수동 실행」)이 RENAMED 「반복 업무를 주기적으로 찾는다」로 풀렸다. MODIFIED도 새 제목을 쓴다 | 델타 `mining-suggestion` 113 · 284-287행 | ✅ | — |
| A1-3 | proposal과 tasks가 아직 「design.md 결정 9」를 가리킨다. design에는 결정 1~6과 「겹침」 표만 있다(이전 회차부터 남음) | `proposal.md:35,66`, `tasks.md` 7.2 | ⚠️ | 「겹침 표 · 결정 1」과 「후속」으로 바꾼다 |
| A2-1 | 필터의 흐름마다 시나리오가 있다: 켜기 · 끄기, 마지막 하나, 새로 고침, 실패 · 0, 캐시, 구성원, 휴대폰, 링크 예외, 없어진 추천, 지도 없는 설치, 지운 경로의 404 · 403 | ADDED 시나리오 13개 | ✅ | — |
| A2-2 | 이미 지도로 들인 추천이 「마이닝 추천」 목록에 남아 다시 들일 수 있다 | design Risks 「두 엔진」 | ⚠️ | 후속의 엔진 합치기에서 다룬다(까닭은 적혀 있다) |
| A3-1 | 권한은 서버가 확인한다. 숫자 경로는 `auth`만 요구하고 숫자만 보낸다(MAP-I-02). 추천 목록은 서버의 `admin()`이 403을 돌린다. 정하는 경로는 지도의 관리자 확인을 그대로 쓴다 | `routes/ontology.js:119`, `routes/mining.js:36,51` | ✅ | — |
| A3-2 | 지도가 없는 설치는 주기 찾기를 끈다(`scanOn`). 이 사실이 CHANGELOG에 업그레이드 안내로 적혀 있다. `.env.example` · 설치 문서에 「Ontological 필수」를 적는 일은 「후속」 8.8로 미뤘다 | `CHANGELOG.md:10`, design 「후속」 | ⚠️ | 후속 change에서 설치 문서에 적는다 |
| A3-3 | 결정 기록 D-1209-03과 튜토리얼 20장(한 · 영)을 아직 쓰지 않았다 | `tasks.md` 9.3 | ⚠️ | 병합 전에 마친다 |
| A4-1 | MODIFIED 6개가 원래 본문 · 시나리오를 빠짐없이 옮겼다. 바꾼 것은 「식별 화면 · 지금 다시 찾기 · 확인 필요 · 대화」 문장뿐이다. REMOVED 5개에는 Reason과 Migration이 있다 | `openspec/specs/mining-suggestion/spec.md:6-293` 대 델타 | ✅ | — |
| A4-2 | `process-map-formal`(554-561행의 「마이닝 화면과 같다」)과 `project-room`(1129행의 「`/mining`은 메일 건만」)을 델타가 고쳤다. 옛 화면을 가리키는 다른 스펙 요구는 남아 있지 않다. 그 밖의 스펙도 문제없다: `mail-work-folder`의 「마이닝으로 등록한 흐름」은 결정 4대로 계속 맞는 말이다 | Grep `/mining` · `식별 화면` · `마이닝 화면` | ✅ | — |
| A4-3 | 없어진 「마이닝 대화」가 `markdown-rendering` Purpose와 46행에 남아 있다 | `openspec/specs/markdown-rendering/spec.md:4,46` | ⚠️ | 다음에 손볼 때 지운다 |
| A5-1 | `edge-step-condition`과 같은 스펙은 없다. 다만 같은 파일(`refine.js` · `routes/ontology.js` · `ProcessMapView.vue`)을 고친다. 이 change가 쓰는 `caseSequences`는 그 change 뒤에도 남는다 | `edge-step-condition/design.md:74-83`, `procSources.js:20` | ⚠️ | 나중에 병합하는 쪽이 MAP-U · MAP-I · F-MAP을 다시 돌린다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 숫자를 셀 때 이미 있는 것을 그대로 쓴다: 「바로잡기」의 `stepsOf` · `caseSequences`, `loadEvents({ask:false})`, `rules.refine.minInside`. 추천을 들이는 일은 기존 「＋ 새 프로세스」 패널이 한다 | `procSources.js:19-20,105,115`, design 결정 2 · 3 | ✅ | — |
| B1-2 | process-miner와 지도 셈이 같은 메일 흐름을 따로 찾는다(두 엔진). 「범위 밖」 · 「후속」에 까닭과 함께 적혀 있다 | proposal 「범위 밖」, design 「엔진」 표 | ⚠️ | 후속 change로 꼭 잡는다 |
| B1-3 | 등록 · 보류 · 대화 함수가 부르는 경로 없이 남는다 | design 결정 1 「남긴 것」 | ⚠️ | 까닭이 적혀 있다. 엔진을 합칠 때 지운다 |
| B2-1 | 「건이 어느 프로세스인가」를 정하는 규칙이 둘(지도의 묶기와 바로잡기의 건 고르기)이라, 필터의 건 수와 칩의 「건 N」이 다를 수 있다 | ADDED 「숫자」, design Risks | ⚠️ | 스펙에 적혀 있다. 후속에서 그래프에 써 둔다 |
| B2-2 | 옛 주소는 라우터의 redirect 한 곳에서만 처리한다. 알림 주소는 `suggestionUrl` 한 곳에서 만든다 | `main.js:50-51`, `service.js:431` | ✅ | — |
| B3-1 | design 형식을 모두 갖췄다: ADR 머리, Context, Goals/Non-Goals, 결정마다 고르지 않은 안, classDiagram, sequenceDiagram(실패 · 캐시 · 옛 링크 · 빈 지도 · 지도 없음), 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」 | `design.md` | ✅ | — |
| B3-2 | 사람 말의 뜻을 정규식이나 낱말로 읽지 않는다. 원천은 구조로 가른다: 사건의 `source` 값, 그리고 건 id 머리의 `mail:` | `procSources.js:29-33` | ✅ | — |
| B3-3 | 숫자 캐시를 앱 서버 메모리에 둔다(파생값 · 10분 · 500곳 · 회사별 열쇠 · 실패는 두지 않음). 서버가 N대면 N번 센다는 점과 옮길 길이 적혀 있다 | `procSources.js:25-26,98-124`, design 「여러 대」 | ⚠️ | 앱 서버가 늘면 후속으로 옮긴다 |
| B3-4 | 새로 셀 때 회사의 사건을 앱 서버에서 모두 읽고, 사건 수에 상한이 없다 | design 「읽는 양과 상한」 | ⚠️ | 큰 회사의 응답 시간을 시험하거나 상한을 정한다 |
| B3-5 | 공개 저장소에 쓴 이름은 시험용 가상 인물 · 회사뿐이고, 비밀값은 없다 | 델타 · design · 시험 | ✅ | — |
| B4-1 | ADDED · MODIFIED 요구가 결정 1~6과 그림에 모두 있고, 설계가 요구에 없는 일을 하지 않는다. 확인한 요구: 필터 · 숫자, 링크 예외, 옛 주소 · 알림, 빈 지도, 없어진 추천, 경로 삭제, 구성원, 지도 없는 설치 | design 결정 1~6 · 클래스 · 시퀀스 | ✅ | — |
| B4-2 | 시나리오마다 시험 이름이 달려 있고, 실행 결과 F-MAP-01~05 · MAP-I-04가 통과했다 | `openspec/specs/mining-suggestion/e2e/results/mapa-e2e.txt` · `mapa-unit.txt` | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 00:09 · 단계 all · 모델 opus · 72초 · docs=2d728a43cafc53de · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
