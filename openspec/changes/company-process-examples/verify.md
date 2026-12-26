# 검증 — company-process-examples (2026-12-26 13:02 · 단계 A+B)

## 요약
proposal · 스펙 델타 넷 · design · tasks · record, 앞 change 둘의 관련 스펙, 새 서버 코드(켜기 · 초안)와 지도 엔진을 읽었다. 권한 · 동시 켜기 · 보기용 건은 스펙과 코드가 대체로 맞고, 사람 말을 정규식으로 읽는 코드는 찾지 못했다.
가장 중요한 지적은 셋이다. 지도 엔진에서는 검수 피드백이 세 번 오면 건이 도중에 끝나 「두 엔진이 같다」는 요구가 깨진다. 영상 쓰기의 점유 시간이 실제로 걸릴 수 있는 시간보다 짧다. 영상 녹화가 앱 서버 안에서 돌면서 상한 · 확장 설명과 배포 그림이 빠져 있다.
코드를 돌리지는 않았다. Process GPT 본판 저장소는 확인하지 못했다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 「두 엔진에서 같은 다음 단계」(SHALL)가 지도에서 지켜지지 않는다. 길이 하나인 단계로 갈 때 그 단계를 이미 세 번 했으면 건이 끝난다. 소프트웨어 공장은 세 번째 피드백 뒤 「구현」을 내면 「검증」 대신 건이 끝난다. 갱신 · 현장 실패의 되풀이도 같은 규칙에 걸린다 | 스펙 「예제의 모든 길은 두 엔진에서 같은 곳으로 간다」 ↔ design 「통합 설계와 다른 점」 마지막 줄, `server/lib/ontology/mapengine.js:175-178`, `server/lib/examples/company/factory.js:26-37` | ❌ | 사람이 고른 되돌아가기는 상한에서 빼거나, 상한에서 끝내지 말고 사람에게 묻는다. 고치지 않으면 요구에 예외와 화면 안내를 적는다. 네 번 되풀이하는 시험을 더한다 |
| A1-2 | 모델이 답하지 않을 때의 결과가 두 가지로 읽힌다. 파워포인트 · 영상은 값으로만 쓴다고 하고, CPE-D-02 는 세 번 뒤 멈춘다고 한다 | 스펙 「초안에는 앞 단계의 값만…」 ↔ 「표시한 단계는 열리면…」 | ⚠️ | CPE-D-02 를 워드 단계로 한정한다 |
| A1-3 | proposal 은 저장소를 「엑셀 · Supabase 선택」이라 하지만 예제는 데이터베이스 · 「함께한 사람만」으로 시작한다. 이 범위에서는 엑셀을 고를 수 없다 | proposal What Changes 4, process-record 「저장소는 데이터베이스와 엑셀 가운데 고른다」, design 「위임 판단」 | ⚠️ | 엑셀로 바꾸려면 「팀 전체」로 넓혀야 한다고 스펙과 켜는 화면에 적는다 |
| A1-4 | 데모 영상은 제품 화면이 아니라 글로 된 설명 화면이다 | design D6 · Risks · 「PO 가 고를 것」 2 | ⚠️ | 한계가 적혀 있다. 검수 요청에서도 그대로 말한다 |
| A2-1 | 요구 일곱에 모두 시나리오가 있다. 403 `not_admin` · 400 `role` · 409 `taken` · 휴지통에서 다시 켜기는 본문에만 있다 | 스펙 「회사 예제 셋을 켜서 바로 쓴다」 | ⚠️ | 거절 시나리오를 하나 더한다 |
| A2-2 | 프로세스는 켜졌는데 업무 기록만 실패한 경우가 스펙에 없다. 코드와 화면은 이미 다룬다 | `server/lib/examples/company/install.js:76-86`, `src/components/board/ExampleSheet.vue:35` | ⚠️ | 실패 시나리오와 나중에 켜는 길(`/records`)을 적는다 |
| A3-1 | 새 환경 변수 `PRO_DRAFT_TICK_MS`(기본 5000, 0 이면 끔) · `PRO_DRAFT_VIDEO_SPEED` 가 설명서 어디에도 없다. record 는 「설정 없음」이라고 한다 | `server/lib/drafts/auto.js:13`, `server/lib/drafts/video.js:18`. 같은 성격의 `PRO_RECORDS_TICK_MS` 는 `server/.env.example:544` 에 있다 | ❌ | `server/.env.example` 에 기본값 · 0 의 뜻 · `PRO_BACKGROUND=0` 일 때를 적고 record 를 고친다 |
| A3-2 | 영어 사용자의 보드에서도 단계 · 칸 이름은 한국어다 | design Risks | ⚠️ | 적힌 한계다. 켜는 화면에도 알리면 좋다 |
| A4-1 | 받아쓰기 스펙은 「ffmpeg가 없으면(운영 서버 이미지)」라고 전제한다. 이 change 가 그 이미지에 ffmpeg 를 넣어 전제가 틀려지지만 델타가 없다 | speech-to-text 의 크기 · 시간 항목(`openspec/specs/speech-to-text/spec.md:95`), `install/docker/pgpt.Dockerfile:58-60` | ⚠️ | speech-to-text 델타로 괄호 안의 전제를 고친다 |
| A4-2 | MODIFIED 셋은 앞 change 의 요구와 시나리오를 빠짐없이 옮겼다. `record_sweep` 도 남아 있다 | process-board 「파일을 내는 단계는…」, process-record 「통계는 볼 때 셈하고…」, llm-usage-tags 「사람이 지금 부르지 않은 일은…」 | ✅ | — |
| A5 | MODIFIED 둘의 원래 요구는 아직 main 스펙에 없고 열린 두 change 의 ADDED 다. llm-usage-tags 는 process-system-of-record 와 같은 요구를 고친다 | `openspec/changes/process-board-case-flow` · `process-system-of-record` 의 specs, design 머리말 | ⚠️ | 두 change 를 먼저 병합 · 아카이브하고, 직전에 델타를 다시 견준다. 이 순서를 tasks 에 적는다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 업무 화면 · 워드 초안 · 업무 기록 · 주소 막기 · `ffmpegBin` 을 다시 쓴다 | design 「재사용한 것」, `server/lib/drafts/video.js:10-11` | ✅ | — |
| B1-2 | 「파워포인트의 초안을 쓰는 곳이 제품에 없었다」는 사실과 다르다. 메일 초안은 에이전트의 pptx 스킬로 만들고, 문서 채우기 모듈도 pptx 를 다룬다 | design Context · D5, `server/lib/mail.js:549-555`, `server/lib/ontology/docfill.js:19` | ⚠️ | D5 에 두 길을 「버린 길」로 넣고 까닭을 적는다. 본판의 구현은 확인 못 함 |
| B1-3 | 지도에 넣을 때 기존 「옮기기」 대신 그래프에 직접 쓴다. 까닭(되돌아가는 길 · 역할을 잃음)이 코드 주석에만 있다 | `server/lib/examples/company/install.js:101-133`, process-map-formal 「Classic 정의를 골라 지도로 옮긴다」 | ⚠️ | 까닭을 D2 에 옮겨 적는다 |
| B2-1 | 초안의 점유는 300초인데 영상은 시간 제한만 더해도 390초다(모델 90 + 차례 90 + 녹화 150 + 변환 60). 늦어지면 점유가 풀려 다른 서버나 사람이 같은 초안을 또 쓸 수 있다. 결과를 적을 때도 점유를 확인하지 않는다 | process-board 「파일을 내는 단계는…」의 「한 번에 하나」(SHALL), `server/lib/boards/work.js:358-364,421-431`, `server/lib/drafts/video.js:19,117-120`, `server/lib/drafts/outline.js:35` | ❌ | 쓰는 동안 점유를 늘리거나 전체 시간을 점유보다 짧게 묶는다. 저장할 때 내 점유인지 확인한다 |
| B2-2 | 지도에 켤 때는 그래프에 쓴 것이 DB 거래에 묶이지 않는다. 중간에 실패하면 단계 일부가 지도에 남는다 | design D2 「한 거래로 넣는다」, `server/lib/examples/company/install.js:65-75,104-133` | ⚠️ | 지도는 한 거래가 아니라고 적고, 남은 것의 처리와 다시 켜기를 시험한다 |
| B3-1 | 브라우저 녹화와 변환이 앱 서버 안에서 돈다. 서버마다 하나라는 제한뿐이고 사람별 · 회사별 상한이 없으며, 기존 브라우저 상한에도 세지 않는다. 예외로 둔 까닭 · 작업 파드로 옮기는 길 · 상한에 걸렸을 때의 시나리오가 없다 | `openspec/config.yaml` 설계 원칙 · specs/design rules, design D6 · 「여러 사용자 · 여러 대일 때」, `server/lib/browserCapacity.js` | ❌ | 작업 파드로 옮긴다. 지금 두려면 한계 · 확장 방법을 「위임 판단」으로 적고, 상한과 줄 서기 안내의 시나리오를 더한다 |
| B3-2 | 서버 이미지에 ffmpeg 를 더했는데 배포 그림도 「배포 변화 없음」도 없다 | design 「그림」, `openspec/config.yaml` design rules, `openspec/schemas/spec-driven-lite/schema.yaml` | ❌ | Lite 서버(Chromium · ffmpeg) · DB · 저장소 · 모델을 flowchart 로 그린다 |
| B3-3 | 형식이 일부 빠졌다. design 에 「결과」 절 · 결정 기록 번호, proposal 에 Capabilities · Impact 가 없다. 흐름 그림은 영상뿐이고 켜기 · 저절로 쓰기는 없다 | design, proposal, schema.yaml | ⚠️ | 빠진 절과 켜기 흐름(409 · 기록 실패)을 더한다 |
| B3-4 | 예제 · 초안 · 통계 코드에서 사람 말의 뜻을 정규식 · 낱말로 읽는 곳을 찾지 못했다. 길은 고른 값으로, 저절로 쓰기는 `auto` 표시로 정한다 | `server/lib/examples/company/**`, `server/lib/drafts/**`, `server/lib/records/stats.js` | ✅ | — |
| B4-1 | 「앞 단계의 값을 그대로 옮긴다」는 파워포인트 표가 값을 160자에서 말없이 자른다. 같은 key 는 마지막 값만 남는다 | 스펙 「초안에는 앞 단계의 값만…」, design D5, `server/lib/drafts/deck.js:47-50` | ⚠️ | 긴 값은 다음 줄 · 장으로 나누거나, 줄였다고 표시하고 스펙에 적는다 |
| B4-2 | 「자리가 90초 안에 나지 않으면 그만둔다」고 하지만, 기다리다 포기한 녹화도 차례가 오면 실행된다 | design D6, `server/lib/drafts/video.js:36-44` | ⚠️ | 포기한 차례는 실행하지 않고 건너뛴다 |
| B4-3 | 저절로 쓰기는 서버마다 하나씩 차례로 기다린다. 영상 하나가 다른 회사의 초안까지 늦출 수 있다 | `server/lib/drafts/auto.js:44-61` | ⚠️ | 영상은 따로 돌리거나 회사마다 나눠 돌린다 |
| B4-4 | 실제 모델 · 실제 엔진으로는 확인하지 않았고, 앞 change 의 화면 시험과 서버 전체 시험은 「돌리는 중」이다 | tasks 7, record 「시험」 | ⚠️ | 검수 요청 전에 결과를 채운다 |

## 고칠 것
1. **A1-1** — 지도에서 되풀이 상한 때문에 건이 도중에 끝나지 않게 하거나, 요구에 예외와 안내를 적는다.
2. **A3-1** — `PRO_DRAFT_TICK_MS` · `PRO_DRAFT_VIDEO_SPEED` 를 기본값과 함께 설명서에 적는다.
3. **B2-1** — 영상 쓰기의 점유를 실제 걸리는 시간에 맞추고, 저장할 때 점유를 확인한다.
4. **B3-1** — 영상 녹화를 작업 파드로 옮기거나, 예외의 까닭 · 상한 · 확장 방법 · 시나리오를 적는다.
5. **B3-2** — 배포 그림을 더한다.

## 사람에게 물을 것
1. **기준 금액(50,000,000원)을 넘는 견적의 팀장 승인을 강제할까요?** design 은 이 승인이 회사 규칙이 아니라 설계가 더한 것이라고 밝힌다. 지금은 영업 담당이 승인 없이 「계약으로」를 고를 수 있다.
   - 가: 지금처럼 지시 글로만 안내한다. 회사마다 고치기 쉽지만 승인을 빠뜨릴 수 있다.
   - 나: 기준을 넘으면 서버가 「계약으로」를 막고 「팀장 승인 요청」만 받는다. 빠짐이 없지만 기준 금액을 회사 설정으로 두어야 한다.
   - 다: 예제에서 팀장 승인 단계를 뺀다. 회사의 지금 방식과 같아진다.

판정: 고칠 것 5 · 물을 것 1

<!-- spec-check · 2026-12-26 13:02 · 단계 all · 모델 opus · 151초 · docs=2dc2809fe9f03de9 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
