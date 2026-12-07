## 받은 요청

- 2026-12-07 03:56 · 대시보드 「새 요청」(휴대폰 화면 녹화 4분 10초, 글 없음). 오케스트레이터가 세 change로 나눴고, 이 change는 녹화의 1:55~2:35(프로세스 미리 보기) 부분을 다룬다.
- 바로 구현하는 change다(계획 검토가 아님). 스펙 델타와 design.md는 구현 후 실제 내용에 맞춰 작성했다.
- 12-07 06:49 피드백(「거의 추가될게 없어야 맞음」): 둘째 판에서는 새 코드를 줄였다(어댑터 · 칸 · 보내기 연결만).
- 12-07 08:20 피드백(아래 「피드백」 원문): 이 change에서 만든 기능은 모두 버리고, 프로젝트 안의 위임 · 자발적 포크 · 병합과 그 수행자가 기존 「프로세스」 탭의 마이닝 재료로 쓰여 「새롭게 식별된 프로세스」로 제안되는지 시험하고 영상으로 남긴다.
- 조정자 지시(08:20 이후):
  - 폴더 맡기기 사건을 마이닝에 연결하는 일은 `project-folder-view-handover`가 해당 change 안에서 맡는다. 이 change는 위임 · 자발적 포크 · 병합과 수행자를 기존 마이닝 추천에 연결하는 데 집중한다.
  - 두 change가 같은 기록 함수를 수정하면 서로 다른 원천으로 등록해 겹침을 줄인다. 이 change는 표시 `kind: 'fork'`(트리거 `fork:<포크 id>:…`)로 연결했다. 폴더 맡기기를 연결할 위치는 design.md 「원천 구분 · 폴더 맡기기가 붙을 자리」에 적었다.

## 결정 · 번호

- 결정 기록: D-1207-23(포크의 전체 과정을 기존 프로젝트 마이닝 건에 수행자의 단계로 기록) · D-1207-24(찾아낸 흐름은 기존 「프로세스」 탭의 「새로 발견」에만 표시하고, 프로젝트 안의 칸 · 「틀」 저장은 두지 않음). 모두 위임받아 내린 판단이다. 08:20 피드백에 따라 같은 번호의 앞선 판(미리 보기 칸 · 칸의 보내기)을 이 내용으로 바꿨다. process-gpt `docs/decisions/2026-12.md`, uengine-oss/process-gpt#42.
- SQL: 없음. 새 테이블 · 열은 없다. 기존 `handover_events` · `pro_onto_labels`에 행만 추가한다. `deploy.json`에는 홈페이지 브랜치만 담는다.

## 수행한 작업

- **폐기.** 첫 판 · 둘째 판의 제품 코드(「찾아낸 흐름」 칸 `ProjectFlow.vue` · 경로 `routes/projectFlow.js` · 어댑터 `lib/projectFlow.js` · 화면 상태 · 영어 사전 · 시험)는 되돌림 커밋 `5db371cc`로 삭제했다(force-push · rebase 없음). 이후 제품 코드는 main과 같으며, 아래의 최소 연결만 추가했다.
- **조사.** 프로젝트에서 에이전트가 한 일(본 방 · 작업본의 하위 방)은 이미 `handover_events`의 `project:<방>` 건에 기록된다(`recordTurn`). 빠져 있던 것은 사람이 한 일(위임 · 자발적 포크 · 병합 요청 · 병합)과 그 수행자였다. 「프로세스」 탭의 계산(`build.js` `loadEvents` → `rebuild`)과 「새로 발견」(`fresh.js`)은 그대로 사용할 수 있었다. 표는 design.md 「기존 마이닝 기능 · 이번에 더한 것」에 있다.
- **최소 연결(서버).**
  - `projectMining`: `forkEvents`(순수) · `askedOf`(맡긴 말과 그 말을 한 사람) · `personOf` · `recordFork` · `recordForkSoon` · `fixLabels`. 기존 `writeEvents` · `rowOf`가 사람 단계(`agent.person`, 사건별 `ev.who`)를 받도록 확장했다.
  - `projectForks`: `create` · `request` · `afterMerge`(병합 · 충돌 해결 뒤 병합 · 일부 병합) 끝에 `recordForkSoon(...)` 한 줄씩 추가.
  - 원천: 표시 `kind: 'fork'`(포크 id · 수행한 사람), 트리거 `fork:<포크 id>:<단계>`(요청 · 병합은 `fork:<포크 id>:<시각>:<단계>`). 턴의 에이전트 단계는 기존처럼 `step`.
  - `ontology/build.js`(독립 검토): 사람 단계의 수행자는 해당 사람의 id 하나(`:<by>` 꼬리는 에이전트 행에만), 역할은 주인으로 속한 역할이며, 없으면 구성원으로 속한 역할.
- **시험 대역.** `fakeGraph.mjs`가 지도 계산 문장을 받도록 확장했고, 스택의 그래프 대역은 `PRO_FAKE_GRAPH_VALID_READS=1`로 유효 시각을 읽는다(「새로 발견」).
- **독립 검토.** 새 에이전트에게 코드만 제공했다. 중간 3건 · 낮음 6건, 높음 없음. 7건은 수정했고 2건(맡김 시각 · 두 시계)은 그대로 두고 design.md 「위험 · 결과」에 적었다. 표는 design.md 「검토」에 있다.

## 커밋

- 폐기한 판: `032c9df1` · `6dac3af9` · `5e605258`(첫 판), `2dc38fcb` · `de483a64` · `c8daa922`(둘째 판 · 문서 · 영상)
- 08:20 이후: `a262a4fc` 피드백 기록 · `5db371cc` 되돌림 · `7d11dfcb` main 병합 · `0eeffa33` 최소 연결 · `ac6f884a` 원천 `kind: 'fork'` · `5479ddc5` 화면 시험 · 문서 · `fe3ea765` 독립 검토 반영 · `d51f5ed4` 문서 윤문 · 결과 사진, 이 기록과 카탈로그 결과를 작성한 커밋

## 시험

- 단위 `projectMining.test.js` 41/41(이번 MN-U-39~41). 통합 `projectForkMining.integration` PFM-I-01~06 6/6(개발 DB, 가짜 모델 · 가짜 그래프, 자기 테넌트), 기존 `projectMining.integration` 15/15 · `projectForks.integration` 16/16 · `ontology-editmap` 16/16.
- Playwright `project-process-preview.spec.js` F-PFV-01~03 3/3 — 세 프로젝트에서 맡김 → 포크 → 하위 방의 AI 작업 → 병합 요청 → 병합, PC 1280에서 관리자의 「다시 셈하기」 → 「새로 발견 1 ›」 · 흐름 · 담당, 휴대폰 390에서 밤 테마의 참여자 화면(화면 `openspec/specs/project-room/e2e/results/f-pfv-*.png`).
- 관련 화면 시험(검토 반영 후): `project-fork-thread` 5/5 · `project-mining` 2/2 · `process-formal` 19/19. `process-formal`의 F-PO-32는 데스크톱 실행기가 공용 설치에 없는 `js-yaml`을 찾다가 멈춰(`Cannot find module 'js-yaml'`) 제외하고 실행했다. 이 change와 무관한 환경 문제다. 검토 반영 전: `template-mark` 3/3 · `project-milestones` 10/10 · `project-members` 9/9.
- 서버 전체 회귀: 342개 파일 3161/3173. 실패한 9개 파일(`agentTurn.integration` · `folderFindOpen` · `legacyOffice` · `mailAttachments.integration` · `ontology-evidence` · `process-run-fixes` · `projectRoom.integration` · `review` · `scheduleTenant.integration`)의 실패는 기준 회귀와 같다. `browser-parallel-tabs` 3개는 회귀가 영상 렌더링과 겹치는 동안 시간 판정이 어긋난 것으로, 별도로 다시 실행하면 17/17이다. `threadFolders.e2e`는 영상 녹화 스택(:8793)에 연결되지 않도록 `PRO_E2E_API`를 접근할 수 없는 주소로 설정해 건너뛰었다.
- `openspec validate project-process-preview --strict` 통과, Mermaid 그림 2/2.

## 영상

- 데모(이 시나리오 그대로, 일부 공개): https://youtu.be/OWqoPcDwZYA (2:17) — 세 번째 프로젝트에서 AI 답변을 포크 → 하위 방에서 견적서 → 병합 요청 → 검토 · 병합 → 「프로세스」 탭 「다시 셈하기」 → 「새로 발견」 → 휴대폰 밤 테마(앞의 두 프로젝트는 녹화 전에 같은 API로 완료, 모델 · 에이전트 · 그래프는 대역)
- 구현 설명(일부 공개): https://youtu.be/m4qQj0SxquI (3:40) — 그대로 사용한 것 · 확장한 것 · 연결만 한 것 · 새로 만든 것, 포크의 전체 과정 → 한 건의 순서, 공용 테이블에 남는 것, 원천 `kind`, 지도 계산, 독립 검토, 시험
- 예전 두 편(첫 판 「찾아낸 흐름」, 일부 공개 상태 유지): 데모 https://youtu.be/liNvd58lHKM (2:41) · 설명 https://youtu.be/yt_MHMU-g_s (3:22)

## 튜토리얼 · 제품 페이지

- `uengine-new.github.io` 브랜치 `feat/project-process-preview` 커밋 `8dd9e78`(push 전, `d3a981c` 위): 튜토리얼 20장 「따라 하기 6 — 프로젝트에서 맡기고 가져간 일이 「새로 발견」 프로세스로」(화면 3장 · 확인 문제 4개) · 제품 소개 페이지(기능 줄 · 카드 · 영상 갤러리 `OWqoPcDwZYA`), 옛 「찾아낸 흐름」 화면 5장 · 영상 `liNvd58lHKM`은 사이트에서 내림. 영문판은 만들지 않았다.

## 운영 SQL

- 없음.

## 남은 작업 · 사람이 결정할 사항

- 관리자용 「마이닝」 화면(`/mining`, 튜토리얼 20장 「따라 하기 3」)은 기존처럼 메일 건만 추천한다(프로젝트 건은 12-04에 의도적으로 제외했다). 이 화면에도 프로젝트 건을 넣을지는 사람이 결정한다.
- 폴더 맡기기 사건은 `project-folder-view-handover`가 다른 `kind`로 연결한다(design.md).
- 한 회사에서 화면 언어를 섞어 사용하면 정해 둔 단계 이름이 두 언어로 남는다(design.md 「위험 · 결과」).

## 승인

- 2026-12-07T06:47:01+09:00 · proposal · PO · 검토자
- 2026-12-07T06:49:32+09:00 · spec · 비즈니스 · 검토자

## 피드백

- 2026-12-07T06:49:17+09:00 — 기존에 존재하던 마이닝 기능과 추가될 부분을 명확히 해야함. 거의 추가될게ㅜ없어야 맞음



## 피드백

- 2026-12-07T08:20:25+09:00 — 프로젝트에서의 위임행위나 자발적으로 가져가서 처리하는 흐름이 그냥 기존 프로세스 탭에서 그냥 마이닝 할 대상으로 주어져서 새롭게 식별된 푸로세스로 제안되는 방법이 좋겠음. 여기서 만든 기능은 모두 불필요하니 버리고 테스트하기를 이렇게 프로젝트내에서 위임과 자발적 포크를 통한 임무 수행후 머지가 벌어진 상황과 그 수행자가 누군지를 바탕으로 알아서 마이닝에 추천ㄷ히고 있는지를 테스트하고 영상을 남겨줘

## 검수 요청

- 검수 요청 · 2026-12-07 10:55
