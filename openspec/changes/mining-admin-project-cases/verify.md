# 검증 — mining-admin-project-cases (2026-12-09 21:57 · 단계 A+B)

## 요약
proposal · 스펙 델타 3개(mining-suggestion · project-room · process-map-formal) · design.md · tasks.md · 이전 verify.md를 읽었습니다. 기존 스펙 `mining-suggestion` · `process-map-formal` · `project-room` · `markdown-rendering` · `mail-card-actions`, 열린 change `edge-step-condition`과도 맞춰 보았습니다. 바뀐 코드(`server/lib/ontology/procSources.js` · `server/routes/mining.js` · `server/lib/mining/service.js` · `src/views/ProcessMapView.vue` · `src/components/RoutineList.vue` · `src/main.js` · `OntoCreatePanel.vue`)도 확인했습니다.

2회차의 고칠 것 둘은 반영되었습니다. 분기 조건의 문장을 정리했고, 지도가 없는 설치에서는 `scanOn`으로 주기 찾기를 끄고 안내 한 줄을 둡니다.

남은 지적은 하나입니다. 지도는 연결됐지만 회사 지도가 아직 비었거나 셈하는 중이면, 추천 알림을 눌러도 「＋ 새 프로세스」 패널이 열리지 않습니다(`ProcessMapView.vue:287` · `:1013-1015`). 이는 「알림은 패널을 연다(SHALL)」를 지킬 수 없는 경우인데, 스펙과 설계 어디에도 정해져 있지 않습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 2회차에서 지적한 「새로 정식 등록하는 길은 없다」와 정식 등록 · 관리자의 말을 전제로 한 문장이 부딪치던 것이 해소됨. WHEN은 「추천의 정의를 만들거나, 이미 정식 등록된 프로세스의 새 버전」, 관리자의 말은 「2026-12-09 전에 말해 둔 것」으로 좁혀짐 | 델타 `mining-suggestion` MODIFIED 「분기의 모든 흐름은 업무 조건을 가진다」 175 · 177 · 201행 | ✅ | — |
| A1-2 | 지도가 연결된 설치라도 회사 지도가 비었거나(`phase` empty) 셈하는 중(build · mail)이면 알림 링크가 패널을 열지 못함. 주기 찾기는 설치 단위(`scanOn`)라 그런 회사에도 추천과 알림이 생김 | MODIFIED 「새 추천의 이름·설명과 알림」(「열면 「＋ 새 프로세스」 패널이 … 열리고」 SHALL) vs `ProcessMapView.vue:280-287`(`phase==='map'`일 때만 엶, 셈하는 중이면 그 전에 return) · `:1013-1015`(「＋ 새 프로세스」는 map에서만) · `service.js:55` | ❌ | 그 상태의 동작을 정해 스펙 시나리오와 design 결정 3 · 6에 적습니다. 안은 셋입니다: 셈이 끝나면 패널을 엶 / 회사 그래프가 빌 때는 알림을 보내지 않음 / 빈 지도에서도 「＋ 새 프로세스」를 엶 |
| A1-3 | proposal · tasks가 아직 「design.md 결정 9」를 가리키는데, design에는 결정 1~6과 「겹침」 표만 있음(2회차 지적이 남음) | `proposal.md` 35 · 66행, `tasks.md` 7.2 | ⚠️ | 「겹침 표 · 결정 1」이나 「후속」으로 고칩니다 |
| A1-4 | MODIFIED 제목은 「반복 업무 찾기 주기와 수동 실행」 그대로인데, 본문은 수동 실행이 없어졌다고 함 | 델타 `mining-suggestion` 95-96행 | ⚠️ | 다음 손질 때 RENAMED로 제목을 맞춥니다 |
| A1-5 | 옛 주소 규칙(proposal · ADDED · process-map-formal MODIFIED · design 결정 3)이 서로 같은 말을 함. 「MODIFIED 6 · REMOVED 5」도 델타와 맞음 | 델타 3개 · design 머리말 | ✅ | — |
| A2-1 | 원천 필터: 켜기 · 끄기 · 마지막 하나 · 새로 고침 · 실패 · 빈 상태 · 캐시 · 구성원 · 휴대폰 · 지도가 없는 설치 시나리오가 다 있음 | ADDED 시나리오 10개 | ✅ | — |
| A2-2 | 없는 추천이나 다른 회사의 추천 id(`?suggestion=`)는 코드가 조용히 뺌. 스펙에는 이 시나리오가 없음 | `OntoCreatePanel.vue:113`(「one the list does not have … is left out」) | ⚠️ | 「찾지 못하면 빈 패널」 시나리오를 한 줄 더합니다 |
| A2-3 | 추천을 지도로 들인 뒤에도 「마이닝 추천」 목록에 남아 두 번 들일 수 있음(2회차 지적이 남음) | design 「Risks — 두 엔진」 · MODIFIED 「새 추천의 이름·설명과 알림」 | ⚠️ | 들인 추천을 표시하거나 빼는 것을 위임 판단으로 적습니다 |
| A2-4 | 링크(`?proc=`)로 연 흐름은 그 원천을 꺼도 남는데, 스펙은 「보던 흐름이 빠지면 전체 지도로」만 말함 | `ProcessMapView.vue:151-156` `keepShown` · ADDED 「원천 필터」 | ⚠️ | 예외를 스펙에 한 줄 적습니다 |
| A3-1 | 권한: 숫자 경로는 숫자만 보내고 `auth`(구성원)만 확인. 추천 목록은 서버가 관리자인지 확인함(403) | `routes/ontology.js:119` · `routes/mining.js:36,51` | ✅ | — |
| A3-2 | 운영 문서: 지도가 없는 설치에서는 마이닝이 꺼지는데(`PRO_ONTOLOGY_BOLT_URL`에 새 뜻이 생김), `server/.env.example` · `install`에는 이 변수가 없음. 「후속」(tasks 8.8)으로 까닭과 함께 미뤄 둠 | design 「후속」 첫 줄 · `routes/mining.js:60`(시작 기록만 남김) | ⚠️ | 업그레이드하면 추천이 조용히 꺼진다는 점을 CHANGELOG 같은 곳에 한 줄이라도 적습니다 |
| A3-3 | 튜토리얼 20장(한 · 영)과 D-1209-03이 아직 쓰이지 않음 | `tasks.md` 7.6b | ⚠️ | 병합 전에 마칩니다 |
| A4-1 | `project-room` · `process-map-formal` MODIFIED가 원래 요구를 빠짐없이 옮기고, 「`/mining`은 메일 건만」 · 「(마이닝 화면과 같다)」만 바꿈 | `openspec/specs/project-room/spec.md:1129` · `process-map-formal/spec.md:558` | ✅ | — |
| A4-2 | `mining-suggestion` MODIFIED가 원래 시나리오를 옮기고, 「지금 다시 찾기」 실패 시나리오를 주기 찾기로 바꿈. 「정식 등록된 프로세스가 맡은 메일」 · 「Lite 의 메일 업무만 추천한다」와는 충돌하지 않음 | `openspec/specs/mining-suggestion/spec.md:6-90` | ✅ | — |
| A4-3 | 없어진 화면 「프로세스 마이닝 대화」가 다른 스펙에 아직 적혀 있음 | `markdown-rendering` Purpose(4행) | ⚠️ | 다음 손질 때 지웁니다 |
| A5-1 | `edge-step-condition`과 같은 스펙은 없음. 다만 같은 파일 `refine.js` · `routes/ontology.js` · `ProcessMapView.vue`를 고침. 그 change가 `refine.js`에서 지우는 것은 단계 가르기 저장(`setClass` · `pinTask`)이고, 이 change가 쓰는 `caseSequences`는 남음 | `edge-step-condition/design.md:74,77,82` · `procSources.js:20` | ⚠️ | 나중에 병합하는 쪽이 MAP-U · MAP-I를 다시 돌립니다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 건의 단계와 프로세스 놓기를 「바로잡기」의 `stepsOf` · `caseSequences` 그대로 씀. 사건은 `loadEvents({ask:false})`, 문턱은 `rules.refine.minInside` | `procSources.js:19-20,45,58,105,115` | ✅ | — |
| B1-2 | 추천을 지도로 들이는 일은 이미 있던 「＋ 새 프로세스」 재료로 함(`initial` prop만 더함). 옛 주소는 라우터 redirect로 보냄 | `OntoCreatePanel.vue:25,112` · `main.js:50-51` | ✅ | — |
| B1-3 | process-miner와 지도 셈이 같은 메일 흐름을 따로 찾음(두 엔진). 합치기는 「후속」에 까닭과 함께 적혀 있음 | design 「엔진」 표 · 「후속」 | ⚠️ | 후속 change로 꼭 잡습니다 |
| B1-4 | 부르는 경로 없이 등록 · 보류 · 대화 함수가 남음 | design 결정 1 「남긴 것」 | ⚠️ | 까닭이 적혀 있음. 엔진을 합칠 때 지웁니다 |
| B2-1 | 「건이 어느 프로세스인가」를 정하는 규칙이 둘(지도 묶음 vs 바로잡기 건 고르기)이라, 필터 숫자와 칩의 「건 N」이 다를 수 있음 | ADDED 「숫자」 · design Risks 첫 줄 | ⚠️ | 스펙에 적혀 있음. 「후속」에서 그래프에 씁니다 |
| B2-2 | 화면만 쓰던 경로를 지우고 추천 목록 하나만 남김. 지도 쪽 계약(관리자 확인 · 근거 가림)을 바꾸지 않음 | `routes/mining.js:28-53` | ✅ | — |
| B3-1 | design 형식: ADR 머리말, Context · Goals/Non-Goals, 결정마다 「고르지 않은 안」, classDiagram · sequenceDiagram(실패 · 캐시 · 옛 링크 · 지도 없음), 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」가 있음 | `design.md` | ✅ | — |
| B3-2 | 뜻을 정규식 · 낱말로 읽지 않음. 원천은 사건의 `source` 값과 건 id 머리(`mail:`)로 가르는데, 이는 구조로 아는 것임 | `procSources.js:29-33` | ✅ | — |
| B3-3 | 숫자 캐시가 앱 서버 메모리에 있음(10분 · 회사 500곳 · 동시 요청은 한 번 · 실패는 두지 않음). 열쇠는 DB의 마지막 build임. N대면 최대 N번 센다는 점과 옮길 방법이 적혀 있음 | `procSources.js:92-124` · design 「여러 대」 | ⚠️ | 파생값이라 허용 범위입니다. 앱 서버가 늘면 「후속」으로 옮깁니다 |
| B3-4 | 숫자를 새로 셀 때 회사의 사건 전부를 앱 서버에서 읽음(작업 파드 아님). 사건 수에 상한이 없음 | design 「읽는 양과 상한」 · `procSources.js:115` | ⚠️ | 큰 회사의 응답 시간을 시험으로 확인하거나 상한을 정해 tasks에 더합니다 |
| B3-5 | 공개 저장소: 이름은 시험용 가상 인물(가나정밀 · 윤가람 · 정하윤)이고 비밀값은 없음 | 델타 · design 시퀀스 | ✅ | — |
| B4-1 | ADDED · MODIFIED 요구(필터 · 숫자 · 옛 주소 · 알림 · 경로 삭제 · 구성원 · 지도 없는 설치)가 결정 1~6과 그림에 모두 있음 | design 결정 1~6 · 클래스 · 시퀀스 | ✅ | — |
| B4-2 | 지도가 비었거나 셈하는 중인 회사에서 알림 · `?suggestion=`이 어떻게 되는지를 설계가 다루지 않음. 시퀀스의 「관리자 → 패널」 갈래는 map 상태만 가정함 | design 결정 3 · 시퀀스 246-252행 | ❌ | A1-2와 같은 건입니다. 동작과 까닭을 결정 3에 적습니다 |

## 고칠 것
1. 지도는 연결됐지만 회사 지도가 비었거나(empty) 셈하는 중(build · mail)이면, 추천 알림과 옛 `/mining/<추천>` 링크가 「＋ 새 프로세스」 패널을 열지 못합니다(`ProcessMapView.vue:280-287` · `:1013-1015`). 주기 찾기는 설치 단위라 그런 회사에도 추천과 알림이 생기므로, MODIFIED 「새 추천의 이름·설명과 알림」의 SHALL을 지킬 수 없습니다. 이 상태의 동작을 정해 스펙 시나리오와 design 결정 3에 적고, 구현을 맞춥니다(A1-2 · B4-2). 안은 셋입니다: 셈이 끝난 뒤 패널을 엶 / 회사 그래프가 빌 때는 알림을 보내지 않음 / 빈 지도에서도 「＋ 새 프로세스」를 엶. 구현자가 고르고 「위임 판단」으로 적으면 됩니다.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-09 21:57 · 단계 all · 모델 opus · 128초 · docs=8a3330dfdf7a90d9 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
