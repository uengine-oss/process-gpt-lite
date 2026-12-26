# 검증 — company-process-examples (2026-12-27 03:17 · 단계 A+B)

## 요약
proposal · 델타 넷 · design · tasks · record를 관련 기존 스펙, #333의 델타, 설치 · 형식 · 스킬 · 초안 · 지도 엔진 코드와 대조했다. 시험은 돌리지 않았고, 패키지 저장소의 실물과 Process GPT 본판 코드는 확인 못 함.
❌는 없다. 03:12 검증의 주의 가운데 공개 상태, `PRO_PACKAGES_REF` 기본값, 설치 문서, 휴대폰 요구, 스킬 교체 규칙, `runGit` 영향 범위는 고쳐져 있다.
남은 주의 가운데 중요한 것은 패키지 화면의 영어 요구가 없는 것, 받는 단계의 시간 한도(60초)가 스펙의 20초와 다른 것, 이전 버전으로 되돌린 뒤 다시 저장할 때 양식이 빠질 수 있는 것이다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 요구끼리 부딪치는 것은 찾지 못했다. 409 코드가 경우마다 나뉘고 코드와 맞는다 | 「설치는 있는 것을 덮지 않고, 멈추면 처음대로 되돌린다」 ↔ `server/lib/packages/install.js:179-186,240` | ✅ | — |
| A1-2 | 스펙은 20초 안에 답이 없으면 멈춘다고만 한다. 코드는 가지를 묻는 데 20초, 커밋을 받는 데 따로 60초를 둔다. 받는 도중 답이 멎으면 20초를 넘길 수 있다 | 「패키지는 서버가 정한 GitHub 저장소에서만 받는다」 ↔ `server/lib/folders/gitImport.js:57,240`, `server/lib/packages/source.js:14,48` | ⚠️ | 「처음 답은 20초, 받기는 60초까지」로 나눠 적는다 |
| A2-1 | 요구마다 관찰할 결과와 시나리오가 있다. 권한 없음 · 저장소 불통 · 도중 실패 · 동시 설치 · 휴지통 · 이름 겹침을 다룬다 | F-PKG-01 · 03 · 05, PKG-I, PKG-I-05 · 09 · 11 | ✅ | — |
| A2-2 | 서로 다른 시나리오가 같은 ID를 쓴다 | F-PKG-01(셋), F-PKG-03 · CPE-D-08 · CPE-C-01(각 둘) | ⚠️ | 시나리오마다 다른 ID를 준다 |
| A3-1 | 서버가 관리자를 확인하고, 받는 파일 수 · 크기에 한도가 있다. 새 설정은 기본값과 함께 설명서에 있다 | `install.js:25,52,174`, `format.js:14`, `server/.env.example:550-554`, `install/README.md:247-252`, `install/docker-compose.yml:464-465` | ✅ | — |
| A3-2 | 패키지 화면의 영어 요구가 델타에 없다. 시험은 있고, design은 영어로 읽힌다고 적는다. 스펙의 F-PKG-05는 저장소 불통만 말한다 | company-process-examples 델타 ↔ `e2e/tests/feature/company-process-examples.spec.js:448`, design 「Risks」 | ⚠️ | 영어 화면 한 줄과 시나리오를 더한다 |
| A3-3 | 영상 차례를 기다리는 동안 화면은 「쓰는 중」만 보인다 | design 「Risks」 ↔ `openspec/config.yaml` rules.specs(줄 서기와 화면 안내) | ⚠️ | 한계로 적혀 있다. 차례를 기다린다는 말을 더한다 |
| A3-4 | 단계가 가리키지 않는 영상이 저장소에 남는다 | design 「Risks」 | ⚠️ | 까닭이 적혀 있다. 치우는 일을 다음 change로 남긴다 |
| A4-1 | MODIFIED 셋이 원래 요구의 항목과 시나리오를 옮겼다 | process-board 「파일을 내는 단계는 초안이 열린 채로 검토한다」, speech-to-text 「채팅 에이전트는 첨부된 녹음 · 영상의 말을…」, llm-usage-tags 「사람이 지금 부르지 않은 일은…」 | ✅ | — |
| A4-2 | 기존 스펙은 같은 이름의 스킬을 변형 → 반영으로 바꾼다. 패키지의 새 버전은 고치지 않은 스킬의 main을 바로 바꾼다. 델타에 규칙은 있으나 변형을 거치지 않는 까닭이 없다 | folder-skills 「같은 이름의 스킬은 덮어쓰지 않는다」 ↔ `server/lib/packages/skills.js:52,74-80` | ⚠️ | design D2에 까닭을 한 줄 적는다 |
| A4-3 | 지도의 모든 프로세스에 걸리는 「세 번」 규칙의 변화가 패키지 스펙에만 있다 | 「패키지 넷의 모든 길은…」, `server/lib/ontology/mapengine.js:178-180` ↔ process-map-formal(시뮬레이션의 세 번만 있음) | ⚠️ | record에 남겨 둔 것으로 적혀 있다. 지도 스펙에 한 줄 더한다 |
| A5-1 | #333과 llm-usage-tags의 같은 요구를 함께 바꾼다. 이 델타는 `company_data`까지 담아 #333이 먼저면 맞는다. 순서가 바뀌면 `step_draft`가 빠진다 | 두 change의 `specs/llm-usage-tags/spec.md`, proposal 「순서」 | ⚠️ | 적힌 순서대로 병합 · 아카이브한다 |
| A5-2 | 나머지 열린 change 셋에는 화면 사진만 있어 문서로 드러나는 겹침이 없다 | `openspec/changes/{process-board-first-workitem-view,process-board-map-bpmn,process-kanban-sales-example}/e2e/` | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | git 받기 · 스킬 폴더 · 회사 자료 · 주소 막기 · ffmpeg 찾기를 다시 쓴다. 마켓플레이스 표와 `saveVersion`을 쓰지 않은 까닭도 있다 | design 「재사용한 것」 · D1 · D2, `source.js:9-10`, `skills.js:9-12`, `server/lib/drafts/video.js:10-11` | ✅ | — |
| B1-2 | 지도에 프로세스와 단계를 넣는 코드를 기존 것과 따로 썼다. 까닭(되돌아가는 길과 길의 역할이 남지 않음)은 코드 주석에만 있다 | `install.js:360-392` ↔ `server/lib/ontology/editmap.js:464-473` | ⚠️ | 까닭을 design D2에 옮기고, 합치는 일을 다음으로 남긴다 |
| B2-1 | 이전 버전으로 되돌린 프로세스를 「개선 적용」이나 마이닝 화면에서 다시 저장하면, 양식을 프로세스 id로만 모아 남겨 둔 양식이 빠질 수 있다. 실제 결과는 확인 못 함 | record 「알고 남겨 둔 것」, `server/lib/improve/apply.js:71`, `server/lib/mining/service.js:551` ↔ `install.js:293-296` | ⚠️ | 되돌린 뒤 개선을 적용하는 시험을 더한다 |
| B2-2 | 고친 모듈 둘이 구조 그림에 「있던 것」으로만 있다. D3 · D4 본문은 고쳤다고 적는다 | design 「구조」의 GitImport · CompanyData ↔ D3(`runGit`) · D4(`linkFor`) | ⚠️ | 그림에서 「고침」으로 바꾼다 |
| B3-1 | 앱 서버 안에서 녹화하고 사람별 · 회사별 상한이 없다. 예외인 까닭과 작업 파드로 옮기는 길이 적혀 있다 | design D6 ↔ `openspec/config.yaml` 설계 원칙 | ⚠️ | 차례가 오지 않은 횟수를 보고 옮길 때를 정한다 |
| B3-2 | classDiagram · sequenceDiagram 둘 · 배포 그림 · 여러 대 절이 있다. 설치의 소유와 되돌릴 것은 DB에 있다 | design 「그림」 · 「여러 사용자 · 여러 대일 때」, `install.js:232-244`, `server/sql/097_process_packages.sql` | ✅ | — |
| B3-3 | 읽은 새 코드에 사람 말의 뜻을 정규식 · 낱말로 정하는 곳이 없다. 정규식은 형식 · 이름 · 식의 꼴만 본다 | `server/lib/packages/{format,install,skills,source}.js`, `server/lib/drafts/{auto,video,outline,facts}.js` | ✅ | — |
| B4-1 | 설치 · 되돌리기 · 초안 · 고객 · 통계 요구가 결정 D1~D9에 대응한다. 자리 이어 잡기와 사람 파일 보호도 코드에 있다 | company-process-examples 델타 ↔ design 「Decisions」, `server/lib/boards/work.js:360-368,418-445` | ✅ | — |
| B4-2 | 운영 설치 영상과 실제 모델 · 엔진 확인이 남아 있다. `runGit`을 고친 뒤 서버 시험 전체는 다시 돌리지 않았다 | tasks 13 · 14, record 「2026-12-27 새벽」 | ⚠️ | 검수 요청에 밝히고, 병합 전에 서버 시험 전체를 한 번 돌린다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-27 03:17 · 단계 all · 모델 opus · 87초 · docs=9d79415fe2d31d60 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
