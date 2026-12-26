# 검증 — company-process-examples (2026-12-26 23:40 · 단계 A+B)

## 요약
proposal · 델타 넷 · design · tasks · record를 관련 기존 스펙, 설치 · 형식 · 스킬 · 초안 코드, 설치 시험과 대조했다. 시험은 돌리지 않았고, 패키지 저장소의 실물과 Process GPT 본판 코드는 확인 못 함.
지난 검증(23:35)의 주의 가운데 셋(함께 넣는 패키지의 `busy`, 되돌린 뒤 초안이 읽는 양식, 설계의 표와 시험 번호)은 고쳐져 있다.
❌는 없다. 새 주의 가운데 중요한 것은 둘이다. 되돌린 프로세스를 다시 저장하는 기존 길이 남겨 둔 양식을 넘기지 않고, 스킬의 새 버전이 기존 「변형 → 반영」을 거치지 않는다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타가 같은 말을 하고, 409 코드가 경우마다 나뉜다. 함께 넣는 패키지가 설치 중일 때도 `busy`다 | 「설치는 있는 것을 덮지 않고, 멈추면 처음대로 되돌린다」 ↔ `server/lib/packages/install.js:133,181` | ✅ | — |
| A2-1 | 요구마다 결과가 있고, 권한 없음 · 저장소 불통 · 도중 실패 · 동시 설치 · 휴지통 · 이름 겹침 · 양식만 고침을 시나리오로 다룬다 | F-PKG-01~05, PKG-I, PKG-I-05 · 09 · 11 | ✅ | — |
| A2-2 | 서로 다른 시나리오가 같은 ID를 쓴다 | F-PKG-01(셋), F-PKG-03 · CPE-D-08 · CPE-C-01(각 둘) | ⚠️ | 시나리오마다 다른 ID를 준다 |
| A3-1 | 관리자 확인을 서버가 하고, 파일 수 · 크기 · 시간 한도가 있으며, 새 설정 값이 기본값과 함께 적혀 있다 | `install.js:25,52,174`, `source.js:14`, `format.js:14`, `server/.env.example:550-554` | ✅ | — |
| A3-2 | 영상 차례를 기다리는 동안 화면은 「쓰는 중」만 보인다 | design 「Risks」 ↔ `openspec/config.yaml` rules.specs(줄 서기와 화면 안내) | ⚠️ | 한계로 적혀 있다. 차례를 기다린다는 말을 더한다 |
| A3-3 | 단계가 가리키지 않는 영상이 저장소에 남는다 | design 「Risks」 | ⚠️ | 까닭이 적혀 있다. 치우는 일을 다음 change로 남긴다 |
| A4-1 | MODIFIED 셋이 원문의 항목과 시나리오를 빠짐없이 옮겼다. 바뀐 것은 쓰는 이 · 저절로 · 한 번 보이기, ffmpeg 문구, `step_draft`다 | process-board 「파일을 내는 단계는 초안이 열린 채로 검토한다」, speech-to-text 「채팅 에이전트는 첨부된 녹음 · 영상의 말을…」, llm-usage-tags 「사람이 지금 부르지 않은 일은…」 | ✅ | — |
| A4-2 | 테이블의 주인은 하나이고, 없으면 그 자리에서 등록한다는 기존 요구와 맞는다 | company-data 「테이블마다 주 프로세스가 하나다」 · 「다른 테이블의 행은 고르고 없으면 그 자리에서 등록한다」 | ✅ | — |
| A4-3 | 기존 스펙은 같은 이름의 스킬을 새 내용으로 바꿀 때 변형을 만들고 main을 그대로 둔다. 패키지의 새 버전은 회사가 고치지 않은 스킬의 main에 바로 커밋한다. 델타는 고친 스킬만 말한다 | folder-skills 「같은 이름의 스킬은 덮어쓰지 않는다」 ↔ `server/lib/packages/skills.js:52,74-79` | ⚠️ | 「고치지 않은 스킬은 새 내용으로 바꾼다」와 변형을 거치지 않는 까닭을 적는다 |
| A4-4 | 지도의 모든 프로세스에 걸리는 「세 번」 규칙의 변화가 패키지 스펙에만 있다 | 「패키지 넷의 모든 길은 어느 엔진에서나 같은 곳으로 간다」 ↔ `openspec/specs/process-map-formal/spec.md:471,593`(시뮬레이션만) | ⚠️ | record에 남겨 둔 것으로 적혀 있다. 지도 스펙에 한 줄 더한다 |
| A5 | 이름을 받은 열린 change 셋에는 화면 사진만 있고 proposal · 스펙 델타가 없어, 문서로 드러나는 겹침이 없다 | `openspec/changes/{process-board-first-workitem-view,process-board-map-bpmn,process-kanban-sales-example}/e2e/` | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | git 받기 · 스킬 폴더 · 회사 자료 · 주소 막기 · ffmpeg 찾기를 다시 쓴다. 마켓플레이스 표와 `saveVersion`을 쓰지 않은 까닭도 적혀 있다 | design 「재사용한 것」 · D1 · D2, `source.js:9-10`, `skills.js:9-12`, `server/lib/drafts/video.js:10-11` | ✅ | — |
| B2-1 | 덮기 전의 양식을 이전 버전이 가리키는 id로 남기고, 되돌린 뒤 초안의 사실도 그 양식을 읽는다. 시험이 있다 | `install.js:293-296`, `server/lib/drafts/facts.js:28-31`, `server/test/package-install.integration.test.js:209-245` | ✅ | — |
| B2-2 | 이전 버전으로 되돌린 프로세스를 「개선 적용」이나 마이닝 화면에서 다시 저장하면, 양식을 프로세스 id로만 모은다. 남긴 양식은 다른 프로세스 id로 저장되어 빠진다. 저장 결과가 어느 양식을 가리키는지는 확인 못 함 | `server/lib/improve/apply.js:71-75`, `server/lib/mining/service.js:551-555` ↔ `install.js:295` | ⚠️ | 되돌린 뒤 개선을 적용하는 시험을 더하고, 필요하면 정의가 가리키는 양식 id도 함께 읽는다 |
| B3-1 | 앱 서버 안에서 녹화하고 사람별 · 회사별 상한이 없다. 예외인 까닭과 작업 파드로 옮기는 길이 적혀 있다 | design D6 ↔ `openspec/config.yaml` 설계 원칙 | ⚠️ | 차례가 오지 않은 횟수를 보고 옮길 때를 정한다 |
| B3-2 | classDiagram · sequenceDiagram 둘 · 배포 그림 · 여러 대 절이 있다. 설치의 소유와 되돌릴 것은 DB에 있다 | design 「그림」 · 「여러 사용자 · 여러 대일 때」, `install.js:232-244`, `server/sql/097_process_packages.sql` | ✅ | — |
| B3-3 | 읽은 새 코드에 사람 말의 뜻을 정규식 · 낱말로 정하는 곳이 없다. 정규식은 형식 · 이름 · 식의 꼴만 본다 | `server/lib/packages/{format,install,skills,source}.js`, `server/lib/drafts/{auto,video,outline,facts}.js` | ✅ | — |
| B3-4 | ADR 머리말에 이 change의 PR 번호와 작업 보드 번호가 없다. 결정 번호는 「별도 번호 없음」으로 적혀 있다 | design 머리말 ↔ `openspec/schemas/spec-driven-lite/templates/design.md` | ⚠️ | PR을 만들 때 두 줄을 채운다 |
| B4-1 | 설치 · 되돌리기 · 초안 · 고객 · 통계 요구가 결정 D1~D9에 대응한다. 부딪힘 표와 시험 번호도 지금 코드와 맞는다 | company-process-examples 델타 ↔ design 「Decisions」 · 「시험」 | ✅ | — |
| B4-2 | 저장소 공개, 운영 설치 영상, 실제 모델 · 엔진 확인이 남아 있다. 서버 시험 전체도 패키지로 바꾼 뒤 다시 돌리지 않았다 | tasks 12~14, record 「시험」 | ⚠️ | 검수 요청에 밝히고, 공개 승인 뒤 운영에서 확인한다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-26 23:40 · 단계 all · 모델 opus · 98초 · docs=e4f0c87ea3e46b91 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
