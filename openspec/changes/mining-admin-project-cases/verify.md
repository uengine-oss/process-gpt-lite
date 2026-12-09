# 검증 — mining-admin-project-cases (2026-12-09 21:00 · 단계 A+B)

## 요약
proposal · 스펙 델타(ADDED 1 · REMOVED 5) · design · tasks를 읽었습니다. 관련 기존 스펙(`mining-suggestion` · `project-room` · `process-map-formal`), 열린 change `edge-step-condition`도 대조했습니다. 바뀐 코드는 `procSources.js` · `routes/mining.js` · `routes/ontology.js` · `sourceFilter.js` · `main.js` · `service.js`를 봤습니다.

가장 큰 문제는 세 가지입니다.
- **기존 스펙 정리 누락:** 없앤 화면 · 경로(식별 화면, 「지금 다시 찾기」, 대화로 조건 묻기, 정식 등록 막기, `/mining`은 메일 건만)를 전제로 한 기존 요구가 MODIFIED · REMOVED 되지 않고 남아 있습니다.
- **같은 규칙의 두 번째 구현:** 원천 숫자를 세는 코드가 「바로잡기」의 건 고르기 규칙을 다시 만들었고, 기준값 0.6도 설정을 읽지 않고 코드에 박았습니다.
- **design.md 형식 누락:** 저장소가 정한 형식(여러 사용자 · 여러 대 절, 「배포 변화 없음」, Goals / Non-Goals, 「고르지 않은 안」)이 빠졌습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 스펙 델타가 같은 말을 한다(필터 기본 둘 다 켬, 마지막 하나는 못 끔, 구성원은 보기만 · 정하는 것은 관리자, 옛 주소 옮기기) | proposal 「What Changes」 · 「위임 판단」 ↔ ADDED 「「마이닝」은 따로 된 화면 없이 회사 프로세스 지도에 들어 있다」 | ✅ | — |
| A1-2 | 스펙은 「숫자는 지도의 셈에서 센다」고 하는데, design 「위험」에는 필터 건 수와 칩 「건 N」이 어긋날 수 있다고 적혀 있다 | design.md 「위험 · 결과」 첫 항목 | ⚠️ | 스펙에 「칩의 건 수와 다를 수 있다」를 쓰거나, 화면에 근사치라고 표시 |
| A1-3 | 델타는 「D-1207-24를 대신한다」고 하는데, D-1207-24가 실제로 적힌 요구(project-room)는 고치지 않았다 | ADDED 요구 본문 | ❌ (A4-3으로) | — |
| A2-1 | 주 흐름 · 끄기 · 기억 · 권한 없음 · 옛 주소 · 지운 경로 404 시나리오가 있다 | ADDED 시나리오 7개 | ✅ | — |
| A2-2 | 원천 숫자를 못 받을 때(design은 「필터만 감춘다」)와 회사 그래프가 없을 때(0건)의 시나리오가 없다 | design 「위험」 · `procSources.js:87` | ⚠️ | 실패 · 빈 상태 시나리오 한 줄씩 |
| A3-1 | 지도를 열 때마다, 누가 열든, 회사의 메일 · 인계 기록 전부를 앱 서버에서 읽는다. 캐시 · 상한이 없다 | design 「위험 · 읽는 양」, `procSources.js:90` | ⚠️ | 셈 결과에 붙여 저장하거나 회사별 캐시 · 상한을 둔다(위험으로는 적혀 있음) |
| A3-2 | 숫자만 내보내고, 회사 범위 · 구성원 보기 · 근거 가림은 지도 규칙을 그대로 쓴다. 휴대폰 390 · 밤 테마 시나리오도 있다 | ADDED 「보는 사람」 · 시나리오 F-MAP-03 · 04 | ✅ | — |
| A3-3 | 새 환경 변수가 없다 | design · 코드 | ✅ | — |
| A4-1 | 「반복 업무 찾기 주기와 수동 실행」은 「식별 화면에서 "지금 다시 찾기"(SHALL)」를 요구하고, 연결 실패 안내 시나리오가 있다. 「업무 범주 판단과 저장」의 시나리오 「관리자가 "지금 다시 찾기"를 누른다」 · 「관리자가 고른 범주 · 사례를 옮겨 정한 범주」도 남아 있다. 그런데 `POST /mining/scan` · 범주 정하기 · 사례 옮기기는 지웠다 | `specs/mining-suggestion` 두 요구 | ❌ | MODIFIED로 「수동 실행 · 관리자 범주」 부분을 걷어 낸다 |
| A4-2 | 「분기의 모든 흐름은 업무 조건을 가진다」는 확인 필요를 화면에 보이고 관리자에게 대화로 묻기, 「초안대로」, 정식 등록 막기, 「화면과 대화는 누가 정했는지 보여야」를 모두 SHALL로 요구한다. 그런데 화면 · talk · register 경로는 지웠고, 이 요구는 REMOVED 되지 않았다 | `specs/mining-suggestion` 해당 요구 | ❌ | REMOVED 하거나, 이미 등록된 흐름에 대해서만 남기도록 MODIFIED(아래 「물을 것」 참고) |
| A4-3 | 「되풀이된 포크 흐름은 기존 「프로세스」 탭의 「새로 발견」 제안이 된다」에 「관리자용 「마이닝」 화면(`/mining`)은 지금처럼 메일 건만 다룬다」가 남아 있다 | `specs/project-room` | ❌ | MODIFIED 델타로 그 문장을 지운다 |
| A4-4 | 「이미 있는 추천인지 가리기」의 「8건은 제안으로 보인다」, 「새 추천의 이름·설명과 알림」의 「관리자 목록에서 구분」은 보여 줄 화면이 없어졌다 | `specs/mining-suggestion` | ⚠️ | 「저장된다」로 고치거나, 목록이 이제 「새 프로세스」의 「마이닝 추천」 탭임을 적는다 |
| A4-5 | 「새로 찾은 프로세스는 「새로 발견」으로 보인다」(14일 안 제안 단계면 SHALL 표시)와, 필터를 끄면 「새로 발견」에서 빠진다는 새 요구가 부딪친다 | `specs/mining-suggestion` · ADDED 「원천 필터」 | ⚠️ | 「켠 원천 안에서」라는 단서를 기존 요구에 MODIFIED로 더한다 |
| A4-6 | 「새 프로세스 패널의 넓은 창…」에 「(마이닝 화면과 같다)」가 남아 있다 | `specs/process-map-formal` | ⚠️ | 문구 정리 |
| A4-7 | REMOVED 5개는 Reason · Migration을 모두 갖췄다. 다만 Reason에 파일 경로 `lib/mail.js`가 들어가 있다(config의 specs 규칙 위반) | 델타 REMOVED 「단계의 필수·옵션…」 | ⚠️ | 경로를 「메일 받기」 같은 행위로 바꾼다 |
| A5-1 | `edge-step-condition`도 `ProcessMapView.vue`(단계 규칙 패널 제거)를 고친다. 스펙은 다르다(edge-condition-run / edge-step-condition) | `changes/edge-step-condition/design.md:82` · `proposal.md:34` | ⚠️ | 같은 파일이라 병합 순서와 충돌 확인 |
| A5-2 | 두 change가 같은 스펙 · API를 바꾸지는 않는다 | Grep 결과 mining · process-sources 언급 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | `procSources.js` `casesOf`가 하는 일(건별로 묶기 → 시간순 → 이어진 같은 일 합치기)은 `conditions.js` `stepsOf`와 같다. `placeOf`는 `refine.js` `caseSequences`의 「60% · 두 단계」 규칙을 다시 만들었고, 합치는 순서도 다르다. 기준값 0.6은 `rules.refine.minInside`를 읽지 않고 코드에 박혀 있다 | `procSources.js:30-61` ↔ `conditions.js:23` · `refine.js:542,558` | ❌ | `stepsOf` · `caseSequences`의 판정을 함수로 빼서 같이 쓰고, 기준값은 같은 설정에서 읽는다 |
| B1-2 | 지도 셈의 사건 읽기(`loadEvents({ask:false})`), 근거 가림(`evidence.js`), 「새 프로세스」 재료(`OntoCreatePanel`), 기기 기억(`fresh.js`와 같은 방식)은 기존 것을 다시 썼다 | design 「옮긴 것」, `sourceFilter.js` | ✅ | — |
| B2-1 | process-miner와 지도 셈, 두 엔진이 같은 `handover_events`로 같은 메일 흐름을 따로 찾는다 | design 결정 9 「엔진」 · 「남은 질문」(범위 밖으로 적고 까닭을 둠) | ⚠️ | 남은 질문으로 둔 것 확인 |
| B2-2 | 이미 정식 등록된 마이닝 흐름은 메일을 계속 받는데, 고치기 · 보류하는 경로가 없어졌다. 등록 · 보류 · 대화 함수는 부르는 곳 없이 남았다 | design 「위험」 · 「없앤 것」 | ⚠️ | 아래 「물을 것」 |
| B2-3 | `GET /mining/suggestions`는 서버가 관리자인지 확인하고, `?suggestion`은 화면에서만 갈라도 서버가 403을 준다 | `routes/mining.js:36,51` | ✅ | — |
| B3-1 | design.md에 「여러 사용자 · 여러 대일 때」 절이 없다(상태 위치 · 상한 · 앱 서버를 늘릴 때). 「배포 변화 없음」 문구, Goals / Non-Goals, 결정마다 「고르지 않은 안」, sequenceDiagram의 실패 길도 없다 | `config.yaml` rules.design · context 「ADR」, design.md(Grep 결과 없음) | ❌ | 빠진 절과 그림을 채운다 |
| B3-2 | 사람 말의 뜻을 코드로 읽지 않는다. 원천은 `source` 필드와 건 id 접두사 `mail:`라는 구조로만 가른다 | `procSources.js:21-25` | ✅ | — |
| B3-3 | 필터 상태는 기기(localStorage)에만 둔다. 사람마다의 화면 선택이라 서버 상태 원칙과는 무관하다 | `sourceFilter.js:8-23` · proposal 위임 판단 | ✅ | — |
| B4-1 | ADDED 요구의 필터 · 숫자 · 옛 주소 · 지운 경로는 design 「옮긴 것 · 없앤 것」, 코드(`main.js:50-51`, `service.js:425`)와 맞는다 | 해당 파일 | ✅ | — |
| B4-2 | tasks.md 2 · 3절은 지금은 지운 첫 판 코드(`projectFlows.js` · `MiningView.vue`)를 끝낸 일로 두고 있다. 4.2는 MAP-I-01~05인데 design은 01~04다. 실패하면 필터만 감추는 동작은 design에만 있다 | tasks.md · design 「확인」 | ⚠️ | tasks에 지운 항목을 표시하고 시험 번호를 맞추며, 실패 동작을 스펙에 옮긴다 |

## 고칠 것
1. (A4-1) `mining-suggestion` 「반복 업무 찾기 주기와 수동 실행」 · 「업무 범주 판단과 저장」을 MODIFIED합니다. 식별 화면 「지금 다시 찾기」, 관리자가 범주를 고르거나 옮기는 부분을 걷어 냅니다.
2. (A4-2) `mining-suggestion` 「분기의 모든 흐름은 업무 조건을 가진다」를 REMOVED 또는 MODIFIED합니다. 이 요구가 쓰는 화면 · 대화 · 정식 등록 경로는 이미 지웠습니다.
3. (A4-3) `project-room` 「되풀이된 포크 흐름은 기존 「프로세스」 탭의 「새로 발견」 제안이 된다」의 「`/mining`은 메일 건만」 문장을 MODIFIED 델타로 고칩니다.
4. (B1-1) `procSources.js` `casesOf` · `placeOf`가 `conditions.js` `stepsOf` · `refine.js` `caseSequences`를 다시 만들었습니다. 한 구현을 같이 쓰고, 기준값은 설정(`rules.refine.minInside`)에서 읽습니다.
5. (B3-1) design.md에 다음을 더합니다: 「여러 사용자 · 여러 대일 때」(매번 전체 읽기의 상한 · 캐시 포함), 「배포 변화 없음」, Goals / Non-Goals, 「고르지 않은 안」, sequenceDiagram의 실패 길.

## 사람에게 물을 것
1. **이미 정식 등록된 마이닝 프로세스의 앞날.** 이 흐름들은 메일을 계속 받지만, 고치기 · 보류 · 조건 확인 필요를 다룰 화면 · 경로가 없어졌습니다. 「분기의 모든 흐름은 업무 조건을 가진다」를 어떻게 정리할지도 이 답에 달려 있습니다. 고를 수 있는 안은 셋입니다.
   - (가) 그대로 메일을 받게 두고, 관리는 「＋ 새 프로세스」로 지도에 옮긴 뒤에만 한다. 지금 구현이 이 길입니다.
   - (나) 등록된 흐름의 메일 받기를 끄고 지도 채택으로 모두 옮긴다. 엔진 하나로 합치기를 앞당기는 셈입니다.
   - (다) 관리자에게 「보류」 경로 하나만 남긴다.

판정: 고칠 것 5 · 물을 것 1

<!-- spec-check · 2026-12-09 21:00 · 단계 all · 모델 opus · 132초 · docs=788e52df48bcd4d6 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
