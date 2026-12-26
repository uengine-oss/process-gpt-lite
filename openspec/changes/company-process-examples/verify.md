# 검증 — company-process-examples (2026-12-26 13:49 · 단계 A+B)

## 요약
proposal · 델타 다섯 · design · tasks · record, 앞 change 둘의 스펙, 관련 기존 스펙과 새 서버 코드를 읽었다. 돌려 보지는 않았고, Process GPT 본판 저장소는 확인 못 함.
앞선 검증의 ❌(스냅샷 정의로 도는 건의 초안이 앞 단계의 값을 잃음)는 스펙 · 코드 · 시험에서 고쳐졌다.
새 지적 가운데 중요한 것은 둘이다. 지도의 「제안」에서 누가 언제 「진행」을 누르는지가 스펙과 화면 · 앞 change 에서 다르다. 저절로 쓰는 초안은 그사이 사람이 올린 파일을 덮는다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 델타는 채택 전에는 「다음 단계마다 사람이 「진행」을 누른다」고 한다. 앞 change 는 「지도에서 바로」 도는 건에서 낸 사람이 시작한 사람이고 다음 단계도 그 사람의 것이면 묻지 않고 연다. 켜는 화면도 「다른 사람의 단계로 넘어갈 때마다」라고 말한다 | company-process-examples 「회사 예제 셋을 켜서 바로 쓴다」 ↔ process-board-case-flow 의 process-board 「지도 건의 업무 화면…」(방금 낸 사람의 다음 단계), `src/components/board/ExampleSheet.vue:80` | ❌ | 스펙 문장을 두 실행 방식에 맞게 고친다. 「프로세스 정의로」 도는 건은 늘 기다리므로 화면의 말도 함께 맞춘다 |
| A1-2 | 차례가 오지 않으면 「대화에서 말한다」와, 저절로 쓰다 실패하면 「대화에 글을 남기지 않는다」가 저절로 쓰는 영상에서 겹친다. 코드는 남기지 않는다 | 「영상은 서버마다 하나씩…」 ↔ 「표시한 단계는 열리면…」, `server/lib/boards/work.js:453` | ⚠️ | 앞 요구에 「사람이 누른 때만」을 적는다 |
| A2-1 | 요구 여덟에 모두 시나리오가 있다. 권한 없음 · 빠진 역할 · 함께 켜기 · 끊김 · 기록만 실패 · 차례가 오지 않음이 들어 있다 | company-process-examples 스펙 | ✅ | — |
| A2-2 | 지도에 프로세스를 적은 뒤, 단계 연결이나 역할을 적기 전에 끊기면 다시 켜도 409 `on` 이라 마저 넣지 못한다. 시험은 프로세스를 적기 전에 끊긴 경우만 본다 | CPE-I-02, `server/lib/examples/company/install.js:69-72,107-108,130-132`, `server/test/company-examples-run.integration.test.js:193` | ⚠️ | 프로세스를 맨 마지막에 적거나, 덜 끝난 표시를 두고 이어 넣는다 |
| A3-1 | 관리자 확인은 서버가 한다. 새 환경 변수 둘은 기본값과 함께 설명서에 있다 | `server/lib/examples/company/install.js:18,59,165`, `server/.env.example:545-546` | ✅ | — |
| A3-2 | 단계가 더는 가리키지 않는 영상 파일은 저장소에 남고 치우는 일이 없다 | design 「Risks」 | ⚠️ | 까닭이 적혀 있다. 치우는 일을 다음 change 로 남긴다 |
| A4-1 | MODIFIED 넷이 원래 요구와 시나리오를 빠짐없이 옮겼다. 쓰는 이가 없는 꼴의 보기에서 「영상」을 뺀 것은 바뀐 행위와 맞다 | process-board 「파일을 내는 단계는…」, process-record 「통계는 볼 때 셈하고…」, llm-usage-tags 「사람이 지금 부르지 않은 일은…」, speech-to-text 「채팅 에이전트는 첨부된 녹음…」 | ✅ | — |
| A4-2 | 「세 번」 규칙의 변화는 지도의 모든 프로세스에 적용되는데 요구는 예제 스펙에만 있다. 시뮬레이션은 세 번 그대로다 | proposal Impact, `server/lib/ontology/mapengine.js:177-180`, process-map-formal(「같은 일은 최대 세 번 거친다」) | ⚠️ | 까닭과 차이는 적혀 있다. 지도 실행을 다루는 스펙에도 한 줄 옮긴다 |
| A5 | process-board-case-flow · process-system-of-record 와 같은 요구를 고친다. 병합 순서가 적혀 있다. 나머지 셋은 이미 아카이브되어 사진만 남아 있다 | proposal 「Impact」, tasks 9, `openspec/changes/archive/2026-12-24-*` · `2026-12-25-*` | ⚠️ | 적힌 순서대로 앞 둘을 아카이브한 뒤 델타를 다시 견준다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 업무 화면 · 워드 초안 · 업무 기록 · BPMN 그리기 · 주소 막기 · `ffmpegBin` 을 다시 쓴다. 파워포인트를 새로 쓴 까닭과 버린 길이 있다 | design 「재사용한 것」 · D5, `server/lib/examples/company/bpmn.js:3`, `server/lib/drafts/video.js:10-11` | ✅ | 본판의 같은 구현은 확인 못 함 |
| B2-1 | 저절로 쓰는 동안 사람이 파일을 올리면 받아 두었다가, 초안이 끝날 때 덮는다. 올리기는 「쓰는 중」을 확인하지 않는다. 예전 판 목록도 쓰기 시작할 때의 것이라 올린 파일이 빠진다. 화면은 쓰는 중에 단추를 감추지만, 그 전에 열어 둔 화면은 막지 못한다 | 「표시한 단계는 열리면…」(이미 초안이 있으면 쓰지 않음) ↔ `server/lib/boards/work.js:359-366,379-387,458`, `src/components/board/StepDocument.vue:95` | ❌ | 쓰는 중의 올리기와 편집본 저장을 서버가 409 `drafting` 으로 거절하거나, 올리면 쓰던 자리를 풀어 늦은 초안을 버린다. 시나리오와 시험을 더한다 |
| B2-2 | 영상 녹화의 Chromium 은 브라우저 작업의 서버 전체 상한에 들지 않는다. 상한이 다 찬 서버에서도 하나가 더 뜬다 | `server/lib/drafts/video.js:61`, `server/lib/browserCapacity.js:21-27`, browser-handoff(`PRO_BROWSER_PARALLEL_ALL` · `PRO_BROWSER_OPEN_ALL`) | ⚠️ | 상한과 따로 센다는 것을 design D6 에 적는다 |
| B3-1 | 앱 서버 안에서 녹화하는 것은 원칙의 예외다. 까닭 · 한계 · 작업 파드로 옮기는 길 · 사람별 상한이 없다는 점이 적혀 있다 | design D6 · 「여러 사용자 · 여러 대일 때」, `openspec/config.yaml` | ⚠️ | 적힌 예외다. 차례가 오지 않은 횟수를 보고 옮길 때를 정한다 |
| B3-2 | classDiagram · sequenceDiagram 둘 · 배포 그림 · 여러 대 절이 있다. 머리말의 상태 「구현함」은 정한 낱말이 아니고, 위험 절이 둘로 나뉘어 있다 | design 머리말 · 「Risks」 · 「Risks / Trade-offs」, `openspec/schemas/spec-driven-lite/schema.yaml` | ⚠️ | 상태를 「채택」으로 바꾸고 위험 절을 합친다 |
| B3-3 | 읽은 예제 · 초안 코드에서 사람 말의 뜻을 정규식 · 낱말로 읽는 곳을 찾지 못했다. 길은 고른 값, 저절로 쓰기는 `auto` 표시로 정한다 | `server/lib/examples/company/**`, `server/lib/drafts/**` | ✅ | — |
| B4-1 | 등록된 정의로 켤 때 구현 · 분석 역할은 에이전트를 고를 수 있다. 스펙은 「맡을 사람」만 말한다 | design D2, `server/lib/examples/company/install.js:45-56,63` ↔ 「회사 예제 셋을 켜서 바로 쓴다」 | ⚠️ | 스펙에 에이전트를 고를 수 있는 역할과, 지도에서는 사람만이라는 점을 적는다 |
| B4-2 | 지도에 켠 예제의 초안이 정의의 남길 것에서 칸을 읽는다. 도는 길 셋의 모든 갈림길과 초안에 시험이 있다 | `server/lib/drafts/facts.js:35-38`, CPE-W-01~03 · 11~13 · 21~24 · 31 | ✅ | — |
| B4-3 | 실제 모델 · 실제 엔진으로 확인하지 않았다. 앞 change 의 화면 시험과 서버 시험 전체는 「돌리는 중」이다 | tasks 7, record 「시험」 | ⚠️ | 검수 요청 전에 결과를 채운다 |

## 고칠 것
1. **A1-1** — 지도의 「제안」에서 누가 언제 「진행」을 누르는지를 스펙 · 켜는 화면 · 앞 change 의 요구가 같은 말로 하게 고친다.
2. **B2-1** — 초안을 쓰는 동안 사람이 올린 파일이나 저장한 편집본을 늦게 끝난 초안이 덮지 않게 서버에서 막고, 시나리오와 시험을 더한다.

## 사람에게 물을 것
없음

판정: 고칠 것 2 · 물을 것 0

<!-- spec-check · 2026-12-26 13:49 · 단계 all · 모델 opus · 132초 · docs=39873bf2ad336f58 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
