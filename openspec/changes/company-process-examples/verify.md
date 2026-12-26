# 검증 — company-process-examples (2026-12-26 14:02 · 단계 A+B)

## 요약
proposal, 델타 다섯, design, tasks, record와 앞 change 둘의 스펙, 관련 기존 스펙, 새 서버 코드와 시험을 읽었다. 시험은 돌리지 않았고, Process GPT 본판 저장소의 같은 구현은 확인 못 함.
앞선 검증의 ❌(저절로 쓰기가 사람의 파일을 덮는 문제)는 코드 · 스펙 · 시험에서 모두 막혔다. 새 ❌는 없다.
남은 주의 가운데 중요한 것은 셋이다. 지도에 켜기의 마지막 틈, 「세 번」 규칙의 적용 범위, 영상 차례를 기다릴 때의 화면 안내다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 「단계 시작」을 누르는 사람, 파일을 쓰는 중의 409, 저절로 쓰기의 조건이 앞 change의 요구와 부딪치지 않는다 | 「회사 예제 셋을 켜서 바로 쓴다」 · 「표시한 단계는 열리면…」 ↔ process-board-case-flow 「지도 건의 업무 화면…」 · 「파일을 내는 단계는…」 | ✅ | — |
| A1-2 | 「세 번은 사람이 마지막으로 길을 고른 뒤부터 센다」가 코드에서는 나가는 길이 하나인 단계에만 맞다. 사람이 고르지 않는 갈림길은 여전히 건의 처음부터 센다. 예제의 갈림길은 모두 사람이 골라 영향이 없다 | 「예제의 모든 길은 어느 엔진에서나…」, proposal 「Impact」(지도의 모든 프로세스) ↔ `server/lib/ontology/mapengine.js:106,147,179,183` | ⚠️ | 문서에 「길이 하나인 단계에서」라고 좁혀 적거나, 갈림길의 셈도 맞춘다 |
| A2-1 | 요구 여덟에 모두 관찰할 수 있는 결과와 시나리오가 있다. 권한 없음 · 빠진 역할 · 함께 켜기 · 끊김 · 기록만 실패 · 쓰기 전과 쓰는 중의 올리기가 들어 있다 | company-process-examples 스펙 | ✅ | — |
| A2-2 | 휴지통에 버린 예제를 다시 켤 때 전의 업무 기록이 남아 있는 흐름이 없다. 코드를 보면 기록 켜기가 `exists`로 거절되어, 이미 기록 중인데도 「업무 기록은 켜지 못했어요」라고 말하게 된다 | 「회사 예제 셋을 켜서 바로 쓴다」(다시 켤 수 있다), `server/lib/examples/company/install.js:83-84`, `server/lib/records/index.js:163`, `src/components/board/ExampleSheet.vue:35` | ⚠️ | `exists`면 있던 기록을 이어 쓴다고 말하고 시나리오를 더한다 |
| A3-1 | 켜기 · 목록 · 치우기의 관리자 확인을 서버가 한다. 새 환경 변수 둘은 기본값과 함께 설명서에 있다. 예제 자료는 지어낸 이름이고 연락처는 `000-0000-0000`이다 | `install.js:18,59,168`, `server/.env.example:545-546`, `server/lib/examples/company/samples.js` | ✅ | — |
| A3-2 | 영상 차례를 기다리는 동안 화면은 「쓰는 중」만 보인다. 줄 서 있다는 것은 90초 뒤 그만둘 때에야 대화에서 안다 | 「영상은 서버마다 하나씩 차례로 만든다」 ↔ `openspec/config.yaml` 설계 원칙(상한에 걸리면 줄 세우고 화면에 알린다) | ⚠️ | 기다리는 동안 「앞 영상을 만드는 중이라 차례를 기다려요」를 보인다 |
| A3-3 | 단계가 더는 가리키지 않는 영상이 저장소에 남고 치우는 일이 없다 | design 「Risks / Trade-offs」 | ⚠️ | 까닭이 적혀 있다. 치우는 일을 다음 change로 남긴다 |
| A4-1 | MODIFIED 넷이 원래 요구와 시나리오를 옮겼다. 일 이름 목록에 앞 change의 `record_sweep`도 남아 있다 | process-board 「파일을 내는 단계는…」, process-record 「통계는 볼 때 셈하고…」, llm-usage-tags 「사람이 지금 부르지 않은 일은…」, speech-to-text 「채팅 에이전트는 첨부된 녹음…」 | ✅ | — |
| A4-2 | 지도 전체에 적용되는 「세 번」의 변화가 예제 스펙에만 있다. 시뮬레이션은 처음부터 세 번 그대로다 | proposal 「Impact」, `openspec/specs/process-map-formal/spec.md:471,593` | ⚠️ | 차이와 까닭은 적혀 있다. 지도 실행을 다루는 스펙에도 한 줄 옮긴다 |
| A5 | process-board-case-flow와 process-board의 같은 요구를, process-system-of-record와 process-record · llm-usage-tags의 같은 요구를 고친다. 병합 순서는 적혀 있다. 나머지 셋은 `openspec/changes/` 바로 아래에서 문서를 찾지 못했다 | proposal 「Impact」, tasks 9 | ⚠️ | 앞 둘을 아카이브한 뒤 델타를 다시 견준다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 업무 화면 · 워드 초안 · 업무 기록 · 주소 막기 · `ffmpegBin`을 다시 쓴다. 서버에서 파워포인트 생성이나 화면 녹화를 하는 다른 구현은 찾지 못했다. 새로 쓴 까닭과 버린 길이 적혀 있다 | design D5 · D6 · 「재사용한 것」, `server/lib/drafts/video.js:10-11`, `server/lib/drafts/facts.js:6-9` | ✅ | 본판은 확인 못 함 |
| B1-2 | 보드 시연용 「영업 관리(가상)」 스크립트가 새 「영업기회 관리」와 함께 남는다. 둘의 관계가 문서에 없다 | `server/scripts/salesBoardDemo.mjs:1`, design 「Context」 | ⚠️ | 옛 스크립트는 시연 · 시험용이라고 한 줄 적는다 |
| B2-1 | 저절로 쓰기가 사람의 파일을 덮지 않는다. 차례를 잡을 때 초안이 비었는지 다시 보고, 파일이 있으면 그만두고, 자리를 잡을 때 읽은 때의 초안과 견준다. 고른 뒤 쓰기 전에 올리는 시험도 주소로 견준다 | `server/lib/drafts/auto.js:34-40`, `server/lib/boards/work.js:416-432`, `server/test/company-examples-drafts.integration.test.js:199-211` | ✅ | — |
| B2-2 | 지도에 켤 때 프로세스를 「제안」으로 드러낸 뒤에 역할을 DB에 확정한다. 그 사이에 서버가 죽거나 확정이 실패하면 역할 없이 켜진 채이고, 다시 켜면 409 `on`이다. 설계의 「어디에서 끊겨도 막히지 않는다」와 다르다 | design D2, `server/lib/examples/company/install.js:70-76,109,135` | ⚠️ | 드러내는 쓰기를 DB 확정 뒤로 옮기거나, 역할이 비었으면 다시 켤 때 채운다 |
| B2-3 | 영상의 Chromium은 브라우저 작업의 서버 전체 상한과 따로 센다 | design D6 | ⚠️ | 까닭이 적혀 있다. 작업 파드로 옮길 때 상한을 합친다 |
| B3-1 | 앱 서버 안에서 녹화하는 것은 원칙의 예외이고, 회사별 · 사람별 상한이 없다. 까닭 · 한계 · 옮기는 길이 적혀 있다 | design D6 · 「여러 사용자 · 여러 대일 때」 ↔ `openspec/config.yaml` 설계 원칙 | ⚠️ | 차례가 오지 않은 횟수를 보고 옮길 때를 정한다 |
| B3-2 | classDiagram, sequenceDiagram 둘, 배포 그림, 여러 대 절이 있고 결정마다 버린 길이 있다 | design 「그림」 · 「Decisions」, `openspec/schemas/spec-driven-lite/schema.yaml` | ✅ | — |
| B3-3 | 새 코드에서 사람 말의 뜻을 정규식 · 낱말로 읽는 곳을 찾지 못했다. 정규식은 파일 이름 · XML · YAML의 글자 처리에만 있고, 길은 고른 값으로, 저절로 쓰기는 `auto` 표시로 정한다 | `server/lib/drafts/**`, `server/lib/examples/company/**` | ✅ | — |
| B4-1 | 도는 길 셋의 갈림길, 까닭을 적는 끝, 역할로 좁힌 단추, 초안의 값, 통계 넷이 설계와 정의에서 요구와 맞다 | design D1 · D4 · D5, `factory.js` · `sales.js` · `cs.js` · `spec.js` | ✅ | — |
| B4-2 | 시나리오 CPE-I-01의 409 `taken`은 코드에 있지만, 예제의 서버 시험에서 이를 보는 곳을 찾지 못했다 | 「CPE-I-01 켤 수 없는 때」, `install.js:112-113`, `server/test/company-examples-run.integration.test.js:162-188` | ⚠️ | 같은 이름의 단계를 둔 채 켜서 아무것도 쓰지 않는지 보는 시험을 더한다 |
| B4-3 | 실제 모델 · 실제 엔진으로 확인하지 않았다. 앞 change의 화면 시험과 서버 시험 전체는 「돌리는 중」이다 | tasks 7, record 「시험」 | ⚠️ | 검수 요청 전에 결과를 채운다 |
| B4-4 | 팀장 승인 문턱과 영상의 내용은 「PO 가 고를 것」에 추천안과 함께 있고 추천안대로 만들었다 | design 「PO 가 고를 것」 | ⚠️ | 되돌릴 수 있는 위임 판단이다. 검수 때 함께 보인다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-26 14:02 · 단계 all · 모델 opus · 122초 · docs=3972a11bd0bd901e · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
