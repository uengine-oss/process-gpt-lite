# 검증 — company-process-examples (2026-12-26 13:20 · 단계 A+B)

## 요약
proposal · 델타 다섯 · design · tasks · record, 열린 change 둘의 스펙, 관련 기존 스펙과 새 서버 코드를 읽었다. 앞선 검증의 ❌ 다섯(되풀이, 환경 변수 설명, 자리 이어 잡기, 녹화 예외의 까닭, 배포 그림)은 문서와 코드에서 고쳐졌다.
가장 중요한 지적은 새것 하나다. 지도에 켠 예제가 제품 기본 실행 방식인 「프로세스 정의로」 돌면, 제안서와 영상 초안이 앞 단계의 값을 읽지 못한다. 이 경로는 스펙 · 설계 · 시험에 모두 없다.
코드를 읽어 내린 판단이고 돌려 보지는 않았다. Process GPT 본판 저장소는 확인하지 못했다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 실행 길을 둘로만 적었다. 지도에 켠 예제는 회사 설정에 따라 「지도에서 바로」나 「프로세스 정의로」 돌고, 제품 기본은 뒤쪽이다 | 스펙 「예제의 모든 길은 두 엔진에서…」, design Context, `skills/process-discovery/rules.json:408`, `server/lib/ontology/run.js:403` | ⚠️ | 세 길(등록된 정의 · 지도에서 바로 · 지도의 스냅샷 정의)을 스펙과 design 에 적는다. 결함은 B4-1 |
| A1-2 | 팀장 승인 문턱은 회사 규칙이 아니라 설계가 더한 것이고, 영업 담당이 건너뛸 수 있다. 영상은 제품 화면이 아니라 설명 화면이다 | design 「통합 설계와 다른 점」 · 「PO 가 고를 것」 1 · 2 | ⚠️ | 추천안과 까닭이 적혀 있고 되돌리기 쉽다. 검수 요청에서 PO 에게 그대로 알린다 |
| A2-1 | 요구 여덟에 모두 시나리오가 있다. 권한 없음 · 빠진 역할 · 함께 켜기 · 기록만 실패 · 차례가 오지 않음이 들어 있다 | company-process-examples 스펙 | ✅ | — |
| A2-2 | 지도에 넣다 끊긴 뒤 다시 켜기가 design 에만 있고, 시험하지 않았다 | design D2, record 「시험하지 않은 것」 | ⚠️ | 시나리오와 시험을 하나씩 더한다 |
| A2-3 | 지도에 켜면 결정 단추로 적은 까닭(실주 · 버림 등)이 기록 꾸러미에서 빠진다. 스펙은 이 차이를 말하지 않는다 | `server/lib/examples/company/spec.js:82`, 스펙 「예제는 기록과 통계까지 함께 켠다」 | ⚠️ | 지도에서도 잇거나, 빠진다고 스펙과 켜는 화면에 적는다 |
| A3-1 | 새 환경 변수 둘이 기본값과 함께 설명서에 있다 | `server/.env.example:545-546` | ✅ | — |
| A3-2 | 받아쓰기 설계 문서는 아직 「운영 서버 이미지에는 ffmpeg가 없다」고 한다 | `docs/speech-to-text/design.md:23,62`, `install/docker/pgpt.Dockerfile:58-60` | ⚠️ | 두 줄을 고친다 |
| A3-3 | 다시 쓴 영상과 자리를 잃은 뒤 올라간 파일을 언제 치우는지 없다 | `server/lib/drafts/video.js:122`, `server/lib/boards/work.js:366,456-458` | ⚠️ | 저장 공간과 정리를 Risks 에 적는다 |
| A4-1 | MODIFIED 넷이 원래 요구와 시나리오를 빠짐없이 옮겼다. 받아쓰기는 ffmpeg 전제만 바뀌었다 | process-board 「파일을 내는 단계는…」, process-record 「통계는 볼 때 셈하고…」, llm-usage-tags 「사람이 지금 부르지 않은 일은…」, speech-to-text 「채팅 에이전트는 첨부된 녹음…」 | ✅ | — |
| A4-2 | 지도 엔진의 「세 번」 규칙이 모든 지도 프로세스에서 바뀌는데 예제 스펙에만 적혔다. proposal 에 없고, 스킬 설명은 예전 규칙이며, 시뮬레이션은 여전히 세 번까지다 | `server/lib/ontology/mapengine.js:178-180`, `skills/process-discovery/SKILL.md:72`, process-map-formal(시뮬레이션 「같은 일은 최대 세 번 거친다」) | ⚠️ | proposal 의 Impact 와 스킬 설명을 고치고, 시뮬레이션과의 차이를 적는다 |
| A5 | process-board-case-flow · process-system-of-record 와 같은 요구를 고친다. 병합 순서와 델타 다시 견주기가 적혀 있다 | proposal Impact, tasks 9 | ⚠️ | 적힌 순서대로 두 change 를 먼저 아카이브하고 직전에 다시 견준다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 업무 화면 · 워드 초안 · 업무 기록 · 주소 막기 · `ffmpegBin` 을 다시 쓴다. 파워포인트를 새로 쓴 까닭과 버린 길이 있다 | design 「재사용한 것」 · D5, `server/lib/drafts/video.js:10-11` | ✅ | 본판의 같은 구현은 확인 못 함 |
| B2-1 | 초안의 자리를 1분마다 이어 잡고, 저장할 때 내 자리인지 확인한다 | `server/lib/boards/work.js:359-364,426-432,457-458` | ✅ | — |
| B2-2 | 녹화가 150초를 넘으면 기다림만 끝나고 브라우저는 닫지 않는다. 멈춘 녹화가 남은 채 다음 녹화가 시작돼 「한 번에 하나만」이 깨질 수 있다 | 스펙 「영상은 서버마다 하나씩…」, `server/lib/drafts/video.js:37-45,58-93,117` | ⚠️ | 시간이 넘으면 브라우저를 닫고, 닫힌 뒤 차례를 넘긴다 |
| B3-1 | 앱 서버 안에서 녹화하는 것은 원칙의 예외다. 까닭 · 한계 · 작업 파드로 옮기는 길과 상한이 없다는 점이 적혀 있다 | design D6 · 「여러 사용자 · 여러 대일 때」, `openspec/config.yaml` | ⚠️ | 적힌 예외다. 차례가 오지 않은 횟수를 보고 옮길 때를 정한다 |
| B3-2 | classDiagram · sequenceDiagram 둘 · 배포 그림 · 여러 대 절 · 결과 절이 있다 | design 「그림」 · 「결과」 | ✅ | — |
| B3-3 | 읽은 예제 · 초안 코드에서 사람 말의 뜻을 정규식 · 낱말로 읽는 곳을 찾지 못했다. 길은 고른 값, 저절로 쓰기는 `auto` 표시로 정한다 | `server/lib/examples/company/**`, `server/lib/drafts/**` | ✅ | — |
| B4-1 | 지도에 켠 예제가 스냅샷 정의로 돌면 초안이 앞 단계의 값을 잃는다. 스냅샷 양식의 칸은 `result` 와 결정뿐인데 `factsOf` 는 양식이 있으면 그 칸만 읽는다. 이때 단계 기록의 `act` 도 비어 있다. 고객사 · 요구 · 금액 · `demo_url` 이 파워포인트와 영상에 들어가지 않는다. 시험은 모두 `PRO_ONTO_ENGINE: 'map'` 이라 잡지 못했다 | 스펙 「초안에는 앞 단계의 값만…」(SHALL) ↔ `server/lib/drafts/facts.js:26-33`, `server/lib/stepUi/fields.js:49-51`, `server/lib/ontology/run.js:199-200`, `server/lib/ontology/runmode.js:446`, `server/test/company-examples-run.integration.test.js:15` | ❌ | 스냅샷 단계는 정의의 `outputs` 에서 칸을 읽는다(`server/lib/stepUi/index.js:110-115` 와 같은 규칙). 「프로세스 정의로」 켠 예제의 모든 길과 초안을 시험한다 |
| B4-2 | 실제 모델 · 실제 엔진으로 확인하지 않았다. 앞 change 의 화면 시험과 서버 전체 시험은 「돌리는 중」이다 | tasks 7, record 「시험」 | ⚠️ | 검수 요청 전에 결과를 채운다 |

## 고칠 것
1. **B4-1** — 지도에 켠 예제가 「프로세스 정의로」(제품 기본) 돌 때도 제안서와 영상이 앞 단계의 값을 읽게 고치고, 그 경로를 시험한다. 스펙과 design 에도 이 길을 적는다(A1-1).

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-26 13:20 · 단계 all · 모델 opus · 144초 · docs=b31e508f67934093 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
