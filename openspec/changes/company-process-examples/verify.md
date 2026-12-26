# 검증 — company-process-examples (2026-12-26 23:35 · 단계 A+B)

## 요약
proposal · 델타 넷 · design · tasks · record를 관련 기존 스펙, 설치 · 형식 · 초안 코드, 설치 시험과 대조했다. 시험은 돌리지 않았고, Process GPT 본판과 패키지 저장소의 실물은 확인 못 함.
지난 검증(23:25)의 고칠 것인 「회사가 고친 양식을 말없이 덮음」은 코드 · 스펙 · 시험에서 고쳐졌다. 휴지통에서 꺼낼 때 진행 중인 건도 확인한다.
새로 찾은 ❌는 없다. 이전 버전으로 되돌린 뒤 초안의 사실이 남겨 둔 양식을 읽지 않는 점, 함께 넣는 패키지가 설치 중일 때의 오류 코드는 고치면 좋다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 형식 · 받는 곳 · 설치 · 네 프로세스의 요구가 서로 맞고 proposal과도 같다 | proposal 「What Changes」 ↔ company-process-examples 델타 | ✅ | — |
| A1-2 | 「설치하는 중이면 409 `busy`」인데, 함께 넣을 패키지(고객사 등록)가 설치 중이면 코드가 `stop`으로 나간다. 안내 글은 맞다 | 「설치는 있는 것을 덮지 않고…」 ↔ `server/lib/packages/install.js:133,181` | ⚠️ | 함께 넣는 패키지의 `busy`도 위로 넘긴다 |
| A2-1 | 요구마다 결과와 시나리오가 있다. 권한 없음 · 저장소 불통 · 도중 실패 · 동시 설치 · 휴지통 · 이름 겹침 · 양식만 고친 경우를 다룬다 | F-PKG-01~05, PKG-I, PKG-I-05 · 09 · 11 | ✅ | — |
| A2-2 | 서로 다른 시나리오가 같은 ID를 쓴다 | F-PKG-01, F-PKG-03, CPE-D-08, CPE-C-01 | ⚠️ | 시나리오마다 구분되는 ID를 준다 |
| A3-1 | 관리자 확인을 서버가 한다. 환경 변수는 설명서에 있고, 파일 수 · 크기 · 시간 한도가 있다 | `install.js:25,52,174`, `server/.env.example:550-554`, `source.js:14`, `format.js:14` | ✅ | — |
| A3-2 | 영상 차례를 기다리는 동안 화면은 「쓰는 중」만 보인다 | design 「Risks」 ↔ `openspec/config.yaml` specs 규칙(줄 서기와 화면 안내) | ⚠️ | 한계로 적혀 있다. 차례를 기다린다는 말을 더한다 |
| A3-3 | 단계가 가리키지 않는 영상이 저장소에 남는다 | design 「Risks」 | ⚠️ | 까닭이 적혀 있다. 치우는 일을 다음 change로 남긴다 |
| A4-1 | MODIFIED 셋이 원문의 항목과 시나리오를 옮겼다. 바뀐 것은 쓰는 이 · 저절로 쓰기 · 한 번 보이기, ffmpeg 문구, `step_draft`다. 일 이름 목록은 앞부분만 대조했고 뒷부분은 확인 못 함 | process-board 「파일을 내는 단계는 초안이 열린 채로 검토한다」, speech-to-text 「채팅 에이전트는 첨부된 녹음 · 영상의 말을…」, llm-usage-tags 「사람이 지금 부르지 않은 일은…」 | ✅ | — |
| A4-2 | 테이블의 주인 하나, 없으면 그 자리에서 등록하는 흐름이 기존 요구와 같은 방향이다 | company-data 「테이블마다 주 프로세스가 하나다」 · 「다른 테이블의 행은 고르고 없으면 그 자리에서 등록한다」 | ✅ | — |
| A4-3 | 지도의 모든 프로세스에 걸리는 「세 번」 변화가 패키지 스펙에만 있다. 지도 스펙은 시뮬레이션의 세 번만 말한다 | 「패키지 넷의 모든 길은…」 ↔ `openspec/specs/process-map-formal/spec.md:471,593` | ⚠️ | record에 남겨 둔 것으로 적혀 있다. 지도 실행 스펙에 한 줄 더한다 |
| A5 | 겹치는 열린 change의 문서가 없다. 이름을 받은 셋은 화면 사진만 있고 proposal · 스펙 델타가 없다 | `openspec/changes/{process-board-first-workitem-view,process-board-map-bpmn,process-kanban-sales-example}/e2e/` | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | git 받기 · 스킬 폴더 · 회사 자료 · 주소 막기 · ffmpeg 찾기를 다시 쓴다. 본판 마켓플레이스 표와 `saveVersion`을 쓰지 않은 까닭도 적혀 있다 | design 「재사용한 것」 · D1 · D2, `source.js:9-10`, `server/lib/packages/skills.js:9-12`, `server/lib/drafts/video.js:10-11` | ✅ | — |
| B2-1 | 지난 ❌가 고쳐졌다. 양식의 지문으로 고침을 알아보고, 덮기 전의 양식을 이전 버전이 가리키는 따로 된 id로 남긴다. 새 버전과 휴지통 두 경우 모두 시험이 있다 | `install.js:102-103,112,294-296`, `server/test/package-install.integration.test.js:209-235` | ✅ | — |
| B2-2 | 이전 버전으로 되돌리면 「양식도 함께 돌아온다」고 했는데, 초안의 사실은 정의가 가리키는 양식이 아니라 프로세스 id로 양식을 찾는다. 남긴 양식은 다른 프로세스 id로 저장되어, 되돌린 뒤 회사가 더한 칸이 초안에서 빠진다. 업무 화면은 정의의 양식 id를 읽는다 | design D2 ↔ `server/lib/drafts/facts.js:26,33`, `install.js:295`, `server/lib/stepUi/index.js:50,108` | ⚠️ | 초안의 사실도 정의의 양식 id를 먼저 읽고, 되돌린 뒤 초안을 쓰는 시험을 더한다 |
| B3-1 | 앱 서버 안에서 녹화하고 사람별 · 회사별 상한이 없다. 예외인 까닭과 작업 파드로 옮기는 길이 적혀 있다 | design D6 ↔ `openspec/config.yaml` 설계 원칙 | ⚠️ | 차례가 오지 않은 횟수를 보고 옮길 때를 정한다 |
| B3-2 | classDiagram · sequenceDiagram 둘 · 배포 그림 · 여러 대 절이 있다. 설치 기록과 임대는 DB에 있고, 메모리의 목록 사본도 적혔다 | design 「그림」 · 「여러 사용자 · 여러 대일 때」, `install.js:232-244` | ✅ | — |
| B3-3 | 읽은 새 코드에 사람 말의 뜻을 정규식 · 낱말로 정하는 곳이 없다. 정규식은 형식 · 이름 · 식의 꼴만 본다 | `server/lib/packages/{format,install,skills,source}.js`, `server/lib/drafts/{auto,video,outline,facts}.js` | ✅ | — |
| B3-4 | proposal의 영향 범위에 서버 모듈 경로가 있다. 규칙은 서비스 · 화면 · API 수준만 적게 한다 | proposal 「Impact」 ↔ `openspec/config.yaml` rules.proposal | ⚠️ | 모듈 경로를 빼고 API와 화면만 남긴다 |
| B4-1 | 설치 · 되돌리기 · 초안 · 고객 · 통계 요구가 결정 D1~D9에 대응한다 | company-process-examples 델타 ↔ design 「Decisions」 | ✅ | — |
| B4-2 | design이 최근에 고친 것을 다 따라가지 못했다. 부딪힘 표에 휴지통에서 꺼낼 때의 진행 중인 건이 없고, 시험 목록은 PKG-I-08에서 끝난다 | design D2 표 · 「시험」 ↔ `install.js:112`, 시험 PKG-I-09~11 | ⚠️ | 표에 한 줄 더하고 시험 번호를 고친다 |
| B4-3 | 저장소 공개, 운영 설치 영상, 실제 모델 · 엔진 확인이 남아 있다. 서버 시험 전체도 패키지로 바꾼 뒤 다시 돌리지 않았다 | tasks 12~14, record 「시험」 | ⚠️ | 검수 요청에 밝히고, 공개 승인 뒤 운영에서 확인한다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-26 23:35 · 단계 all · 모델 opus · 89초 · docs=f64afa7a7d9d52c4 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
