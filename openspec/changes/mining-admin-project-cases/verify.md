# 검증 — mining-admin-project-cases (2026-12-09 22:03 · 단계 A+B)

## 요약
proposal · 스펙 델타 3개 · design.md · tasks.md · 3회차 verify.md를 읽었습니다. 기존 스펙 `process-map-formal` 554행과 열린 change `edge-step-condition`과도 맞춰 보았습니다. 바뀐 코드 `ProcessMapView.vue:253-349,1009-1029` · `service.js:55,276` · `routes/mining.js:56-60`과 `e2e/.../mining-admin-project-cases.spec.js:404-421`도 확인했습니다.

3회차의 고칠 것 하나(지도가 비었거나 셈하는 중일 때의 추천 링크)는 반영되었습니다. 세 안 중 셋째 안을 골라 스펙 시나리오 · design 결정 3(고르지 않은 안 ① · ② 포함) · 시퀀스 · 코드(`keepMap`) · F-MAP-05에 똑같이 적었습니다.

새로 찾은 ❌는 없습니다. 이전 회차의 ⚠️(「결정 9」 참조, 제목 불일치, 운영 문서 후속 등)는 그대로 남아 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 「알림은 패널을 연다(SHALL)」와 빈 지도 · 셈하는 중의 상태가 부딪치던 것이 해소됨. ADDED 본문 · 새 시나리오 · MODIFIED 「새 추천의 이름·설명과 알림」(「지도가 비었거나 셈하는 중이어도」)이 같은 말을 함 | 델타 `mining-suggestion` 11 · 79-84 · 142행, design 결정 3 · 83행 | ✅ | — |
| A1-2 | proposal과 tasks가 아직 「design.md 결정 9」를 가리킴. design에는 결정 1~6과 「겹침」 표만 있음(이전 회차부터 남은 지적) | `proposal.md` 35 · 66행, `tasks.md` 7.2 | ⚠️ | 「겹침 표 · 결정 1」, 「후속」으로 고칩니다 |
| A1-3 | MODIFIED 제목은 「…주기와 수동 실행」인데, 본문은 수동 실행이 없어졌다고 함 | 델타 `mining-suggestion` 102-103행 | ⚠️ | RENAMED로 제목을 맞춥니다 |
| A1-4 | 옛 주소 · 알림 규칙이 proposal · ADDED · MODIFIED(process-map-formal) · design 결정 3 · 시퀀스에서 서로 같음 | 델타 3개 · design 247-256행 | ✅ | — |
| A2-1 | 원천 필터와 옛 주소의 흐름(켜기 · 끄기 · 마지막 하나 · 실패 · 빈 상태 · 캐시 · 구성원 · 휴대폰 · 지도 없는 설치 · 빈 지도 / 셈하는 중)에 시나리오가 다 있음 | ADDED 시나리오 11개 | ✅ | — |
| A2-2 | 없는 추천 id나 다른 회사의 추천 id(`?suggestion=`)로 열 때의 시나리오가 없음(코드는 조용히 뺌) | `OntoCreatePanel.vue` `initial` 처리 | ⚠️ | 「찾지 못하면 빈 패널」 한 줄을 더합니다 |
| A2-3 | 지도로 들인 추천이 「마이닝 추천」 목록에 남아 두 번 들일 수 있음 | design Risks 「두 엔진」 | ⚠️ | 위임 판단으로 적거나 후속에서 다룹니다 |
| A2-4 | 링크(`?proc=`)로 연 흐름은 그 원천을 꺼도 남음(`keepShown`). 스펙에는 「보던 흐름이 빠지면 전체 지도로」만 있음 | ADDED 「원천 필터」 7행 | ⚠️ | 예외를 한 줄 적습니다 |
| A2-5 | 추천 링크로 빈 지도에 들어오면 이 방문 동안은 「처음 읽기」 화면 대신 빈 지도가 보임. 「메일 다시 읽기」 · 「다시 셈하기」는 머리에 있음 | design 결정 3(「이 길은 추천 링크에만」) · `ProcessMapView.vue:279,1012,1017` | ✅ | — |
| A3-1 | 권한: 숫자 경로는 구성원에게 숫자만 보냄. 추천 목록과 패널 열기는 관리자만(서버 403, 화면은 `status.admin`) | `ProcessMapView.vue:286` · `routes/mining.js` · MODIFIED process-map-formal | ✅ | — |
| A3-2 | 지도가 없는 설치에서 마이닝이 꺼진다는 점이 `.env.example` · 설치 문서 · CHANGELOG에 없음(CHANGELOG에서 「찾아 드려요」 · 「추천 알림」을 찾아도 0건). 「후속」 8.8에 까닭과 함께 미뤄 둠 | design 「후속」 첫 줄 · `tasks.md` 8.8 | ⚠️ | 업그레이드 안내 한 줄을 CHANGELOG에 적습니다 |
| A3-3 | 결정 기록 D-1209-03과 튜토리얼 20장(한 · 영)을 아직 쓰지 않음 | `tasks.md` 7.6b | ⚠️ | 계획 승인 뒤, 병합 전에 마칩니다 |
| A4-1 | `process-map-formal` MODIFIED가 원래 요구를 빠짐없이 옮기고, 「(마이닝 화면과 같다)」만 추천 목록 · 옛 링크 문장으로 바꿈 | `openspec/specs/process-map-formal/spec.md:554-561` | ✅ | — |
| A4-2 | `project-room` · `mining-suggestion` MODIFIED가 원래 시나리오를 옮김. REMOVED 5개에는 Reason과 Migration이 있음 | 델타 · 3회차 A4-1 · A4-2 | ✅ | — |
| A4-3 | 없어진 화면 「마이닝 대화」가 다른 스펙과 문서에 남아 있음 | `markdown-rendering` Purpose · `CHANGELOG.md:332` | ⚠️ | 다음 손질 때 지웁니다 |
| A5-1 | `edge-step-condition`과 같은 스펙은 없지만 같은 파일(`refine.js` · `routes/ontology.js` · `ProcessMapView.vue`)을 고침. 이 change가 쓰는 `caseSequences`는 그 change 뒤에도 남음 | `edge-step-condition/design.md` · `procSources.js` | ⚠️ | 나중에 병합하는 쪽이 MAP-U · MAP-I · F-MAP을 다시 돌립니다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 숫자는 「바로잡기」의 `stepsOf` · `caseSequences`, `loadEvents({ask:false})`, `rules.refine.minInside`를 그대로 씀 | `procSources.js` · design 결정 2 | ✅ | — |
| B1-2 | 추천을 지도로 들이는 일은 이미 있던 「＋ 새 프로세스」 패널(`initial`)로 함. 빈 지도 · 셈하는 중도 새 상태 없이 기존 `followMail` · `followJob` · `rebuilding`(「셈하는 중…」)을 다시 씀 | `ProcessMapView.vue:289-299,307-349,1020` | ✅ | — |
| B1-3 | process-miner와 지도 셈이 같은 메일 흐름을 따로 찾음(두 엔진). 합치기는 「범위 밖」 · 「후속」에 까닭과 함께 적혀 있음 | proposal 「범위 밖」 · design 「엔진」 표 | ⚠️ | 후속 change로 꼭 잡습니다 |
| B1-4 | 등록 · 보류 · 대화 함수가 부르는 경로 없이 남음 | design 결정 1 「남긴 것」 | ⚠️ | 까닭이 적혀 있음. 엔진을 합칠 때 지웁니다 |
| B2-1 | 「건이 어느 프로세스인가」의 규칙이 둘이라, 필터 숫자와 칩의 「건 N」이 다를 수 있음 | ADDED 「숫자」 · design Risks | ⚠️ | 스펙에 적혀 있음. 후속에서 그래프에 씁니다 |
| B2-2 | `keepMap`은 추천 링크(관리자 · 지금 시점)일 때만 켜짐. 다른 때의 빈 지도 「처음 읽기」 계약은 바뀌지 않음 | `ProcessMapView.vue:259,286-291` | ✅ | — |
| B3-1 | design 형식: ADR 머리말 · Context · Goals/Non-Goals · 결정마다 고르지 않은 안 · classDiagram · sequenceDiagram(실패 · 캐시 · 옛 링크 · 빈 지도 opt · 지도 없음) · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」가 모두 있음 | `design.md` | ✅ | — |
| B3-2 | 뜻을 정규식 · 낱말로 읽지 않음. 원천은 사건의 `source`와 건 id 머리로 가르고, 지도 상태는 job `status`로 가름(둘 다 구조) | `procSources.js` · `ProcessMapView.vue:287-288` | ✅ | — |
| B3-3 | 숫자 캐시가 앱 서버 메모리에 있음(파생값 · 10분 · 500곳). N대면 N번 센다는 점과 옮길 방법이 적혀 있음 | design 「여러 대」 | ⚠️ | 앱 서버가 늘면 후속으로 옮깁니다 |
| B3-4 | 숫자를 새로 셀 때 회사의 사건 전부를 앱 서버에서 읽고, 사건 수에 상한이 없음 | design 「읽는 양과 상한」 | ⚠️ | 큰 회사의 응답 시간을 시험하거나 상한을 정합니다 |
| B3-5 | 공개 저장소에 쓴 이름은 시험용 가상 인물 · 회사이고, 비밀값은 없음 | 델타 · design · e2e | ✅ | — |
| B4-1 | ADDED · MODIFIED 요구(필터 · 숫자 · 옛 주소 · 알림 · 빈 지도 / 셈하는 중 · 경로 삭제 · 구성원 · 지도 없는 설치)가 결정 1~6과 그림에 모두 있고, 설계가 요구에 없는 일을 하지 않음 | design 결정 1~6 · 클래스 · 시퀀스 247-257행 | ✅ | — |
| B4-2 | 새 시나리오의 시험이 실제로 있음. 빈 지도 사진과 셈하는 중(`build running` 흉내 → `.busyl` 「셈하는 중」)을 확인함 | `e2e/tests/feature/mining-admin-project-cases.spec.js:404-421` | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-09 22:03 · 단계 all · 모델 opus · 76초 · docs=9cabef9bab6f76f6 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
