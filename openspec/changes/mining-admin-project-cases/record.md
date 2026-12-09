# 기록 — mining-admin-project-cases

승인 요청 A-1207-08 에서 — 2026-12-09 14:23 PO · 검토자가 대시보드에서 「승인」(덧붙인 글 없음). A(지금처럼 메일만)는 변경 사항이 없어 승인 대상이 아니므로 B(관리자 마이닝 화면에도 프로젝트 건을 원천별로 함께)로 해석했다.

## 결정 · 번호

- 결정 기록: D-1209-01(process-gpt `docs/decisions/2026-12.md`, PR uengine-oss/process-gpt#45) — D-1207-24의 세부 항목 「관리자용 「마이닝」 화면은 메일 건만」의 범위를 넓힌다. D-1207-24 상태 줄에 범위 확대를 한 줄로 명시했다.
- 위임 판단(proposal): 원천 필터는 기본으로 둘 다 켜고, 선택은 사용자별로 기억한다(해당 기기에). 같은 일을 가리키는 메일 건 · 프로젝트 건은 묶지 않고 기록만 했다.
- 이 change가 정한 것(design.md 「Decisions」): 프로젝트 흐름은 지도의 프로세스(새로 세지 않음) · 건 배치는 「바로잡기」 규칙(60% · 두 단계) · 화면을 열어도 모델에 묻지 않음(`loadEvents({ ask: false })`) · 마지막 하나는 끌 수 없음 · 프로젝트 흐름에는 정식 등록이 없고 「프로세스 탭에서 보기」로 연결한다.

## 한 일

- 서버: `server/lib/mining/projectFlows.js`(새 — 그래프의 Process + `markFresh` + `loadEvents({ ask: false })` → 프로젝트 건 → 프로세스 배치 → 흐름 · 단계 카드, 저장 없음), `server/lib/ontology/build.js`(`loadEvents`의 `ask` 선택지), `server/routes/mining.js`(`GET /mining/project-flows` · `/:key`, 관리자만).
- 화면: `src/components/mining/sources.js`(새 — 원천 필터 · 통합 목록 · 숫자), `src/views/MiningView.vue`(필터 줄 · 원천 표시 · 「새로 발견」 · 확인 필요는 메일이 켜졌을 때만 · 프로젝트 흐름 화면), `src/main.js`(경로 `/mining/project/:key`), `src/i18n/ko-en.json`(영어).
- 새 테이블 · SQL · 저장 · 배경 작업은 없다. 메일 쪽 API 응답은 이 change 전과 같다.

## 시험

2026-12-09, 이 작업 트리(`feat/mining-admin-project-cases`)에서 실행했다. 결과 파일과 사진은 `openspec/specs/mining-suggestion/e2e/results/`에 있다.

- 단위 MAP-U-01~07 7/7 · 통합 MAP-I-01~04 4/4(실제 로컬 DB · 실제 지도 계산 `rebuild` · 그래프 대역 · 실제 경로) — `mapa-unit.txt`. 통합 시험은 화면을 여는 동안 모델 호출 0 · 그래프 쓰기 0, 관리자가 아니면 403(목록 · 단건), 없는 키 404, 다른 회사(같은 모양의 프로젝트 건 6행)의 건 없음, 메일 추천 · 확인 필요 응답이 그대로임을 확인했다.
- 화면 F-MAP-01~05 5/5(자체 스택, 회사 그래프는 메모리 대역, 모델 대역, 마이닝 서비스 없음 — 메일 추천은 미리 넣음, `fb4ed544`) — `mapa-e2e.txt`. 시험이 끝난 뒤 남은 행 0(`users` · `auth.users` · `handover_events` · 추천) — 계정 id로 지우는 정리를 이 판에서 확인했다.
  - 들어가는 곳(F-MAP-05): `f-map-05-entry-1280.png`(지도 제목 아래 「프로세스 마이닝 ›」) · `f-map-05-entered-1280.png`(누르면 목록, 위 탭 「프로세스」 켜짐) · `f-map-05-entry-390.png`(휴대폰 같은 자리) · `f-map-05-member-1280.png`(관리자 아님 — 문 없음). 프로세스 목록 머리의 「프로세스 마이닝 →」도 누르면 목록이 열리고, 관리자가 아니면 없다.
  - PC 1280: `f-map-01-list-1280.png`(통합 목록 · 「보이는 흐름 3개 · 사례 12건」) · `f-map-01-flow-1280.png`(단계 카드 · 프로젝트 건 3) · `f-map-01-map-1280.png`(「프로세스 탭에서 보기」 → 지도에서 해당 프로세스가 선택됨) · `f-map-02-mail-only-1280.png`(「프로젝트」 끔 = 메일 추천 목록 그대로 · 「보이는 흐름 2개 · 사례 9건」) · `f-map-02-reloaded-1280.png`(새로 고쳐도 꺼진 상태 유지) · `f-map-02-project-only-1280.png`(「프로젝트」만 — 확인 필요 숨김) · `f-map-04-denied-1280.png`(관리자 아님).
  - 휴대폰 390 · 밤: `f-map-03-list-390-dark.png` · `f-map-03-flow-390-dark.png` · `f-map-03-cases-390-dark.png`.
  - 사진을 직접 열어 보며 휴대폰 화면의 두 가지 문제를 찾아 고쳤다: 긴 이름이 「새로 발견」 표시를 덮음(이름만 말줄임 처리 — F-MAP-03이 표시 폭 · 위치를 측정), 프로젝트 흐름의 안내 줄이 따라다니며 사례를 가림(sticky 해제, 휴대폰은 글 아래 단추 배치 — F-MAP-03이 위치를 측정).
- 수정 전 코드(origin/main `af18f11c`)에서 같은 F-MAP-01은 실패한다 — 메일 추천 둘만 있고 프로젝트 흐름 줄이 없다(`mapa-before.txt` · `f-map-00-before-main-1280.png`).
- 관련 회귀 시험(`mapa-unit.txt` 끝): `projectMining` 42/42 · `projectMining.integration` 15/15 · `projectForkMining.integration` 6/6 · `projectHandoverMining.integration` 1/1 · `mining-admin` 11 · `mining-branch` 20 · `mining-category-miner` 6 · `mining-intent` 6 · `mining-shape` 18 · `lang-mining-improve` 6 · `ontology-refine` 16 · `projectHandovers` 8 — 모두 통과. `i18n-dictionary` 3/3, `npx vite build` 통과, `openspec validate mining-admin-project-cases --strict` 통과, `check_mermaid` 2/2.
- 시험하지 않은 것: 실제 Ontological 그래프(메모리 대역만 사용), 메일 기록이 아주 많은 회사의 목록 표시 시간(design.md 「위험」), 실제 마이닝 서비스와의 연동(메일 추천은 DB에 미리 넣음), 영어 화면의 새 문구(사전에 넣고 `i18n-dictionary`만 실행).

## 튜토리얼

- 홈페이지 브랜치 `publish/mining-admin-project-cases`(uengine-new.github.io, main 아님): `tools/pgl-docs/src/mining.md` — 따라 하기 3에 원천 필터 안내, 따라 하기 6 마지막 단계에 관리자 화면의 프로젝트 흐름 · 필터 · 숫자(새 사진 `img/mining-admin-sources.webp` · `img/mining-admin-project-flow.webp` — F-MAP-01 화면), 표의 「관리자용 추천」 줄을 수정했다. `python3 tools/pgl-docs/build.py`로 다시 만들었다. `deploy.json`에 브랜치와 배포 확인 워크플로를 적었다.

## 영상

- 데모(대역 — 모델과 회사 지도 그래프는 정해 둔 답을 내는 대역, 화면 · 서버 · 개발 DB · 지도 계산은 실제): https://youtu.be/-nfDyt0yrpY (1:20, 일부 공개). 2판(12-09 피드백 뒤): 가나정밀(가상)의 관리자 윤가람이 「프로세스」 탭 지도 제목 아래 「프로세스 마이닝 ›」을 눌러 「마이닝」을 연다(녹화 중 검사 7/7, 페이지 오류 0, 지운 뒤 남은 행 0 — `users` · `auth.users` 포함). 이전 버전: https://youtu.be/WUDGBbF1ib8 (1:16, 주소로 바로 열던 1판). 1판 설명 — 「마이닝」을 연다 — 원천 필터 둘 다 켬 · 「견적 작업 맡기기 · 병합」(제안 · 프로젝트 · 새로 발견 · 3건)과 메일 추천 둘 · 「보이는 흐름 3개 · 사례 12건」 → 「프로젝트」 끄기(메일 추천만 · 흐름 2개 · 사례 9건) → 새로 고쳐도 그대로 → 「프로젝트」만(확인 필요 숨김) → 프로젝트 흐름 열기(단계 카드 · 프로젝트 건 3) → 「프로세스 탭에서 보기」. 메일 추천 · 사례와 프로젝트 기록(서버의 `projectMining.rowOf` 형식)은 녹화 전에 DB에 넣었고, 지도는 관리자의 「다시 셈하기」(`POST /ontology/build`)로 실제 계산했다. 화면은 이 작업 트리를 `vite build` 한 뒤 `vite preview`로 띄웠다(HMR 없음, BFF 9281 · 미리 보기 5691 · 그래프 대역 9176). 녹화 중 검사 6/6, 페이지 오류 0. 데모 회사 `mapa-demo`의 행과 데모 계정 `pro-rt-mining-admin-a@uengine.org` · `-b@`의 행(users · auth.users)은 녹화 뒤 지웠다(남은 행 0).
- 구현 설명: https://youtu.be/KYIVRubLXnQ (3:09, 일부 공개) — 들어가는 곳을 더하기 전에 만든 판이다(들어가는 곳은 design.md 결정 6 · 데모 2판에 있다). 승인 요청 A-1207-08(슬라이드) → 기존 · 추가 사항 표 → 구성도(바뀐 파일 · 흐름) → 판단 순서(건 → 60% 배치 → 흐름 · 숫자, 필터) → 새로 정한 것 · 달라진 것 · 사진을 보고 고친 것 표 → 실제 화면(F-MAP 사진 확대 · 휴대폰 밤) → 시험 · 시험하지 않은 것 → 맺음. 대역은 쓰지 않았다(그림 · 시험 사진만).
- 데모 장면 사진(2판): `openspec/specs/mining-suggestion/e2e/results/mining-admin-demo-ko-frame-01~06.webp`(「프로세스」 탭의 「프로세스 마이닝 ›」 · 통합 목록 · 「프로젝트」 끔 · 「프로젝트」만 · 프로젝트 흐름 · 「프로세스」 탭).
- 녹화 중 발견한 것: 녹화 첫 몇 초가 영상에 덜 담겨 영상 시각이 마크보다 약 2초 앞섰다 — `rec/marks.json`의 `garam:open`을 2.0으로 맞춰 편집했다(제품 결함 아님). 시험 · 데모 계정의 데모 로그인 코드로 생성된 `users` 행은 이 회사가 아니라 로그인 기본 회사에 생겨 `tenant_id`로 지우면 남는다 — 이번 시험 · 데모가 남긴 네 계정을 지웠고, `mining-admin-project-cases.spec.js`의 정리 과정은 계정 id로 지우도록 고쳤다.
- 첫 데모 업로드는 YouTube Studio가 「링크 생성 중」에서 30초 넘게 멈춰 실패했다(업로드 35%). Studio 목록에 남은 초안이 없음을 확인하고 다시 올렸다.
- 제작 파일 삭제 · 2026-12-09 16:01 · 지운 곳 10곳 · 약 108MB
  - 지운 곳: `pgpt-pro/demo/product/mining-admin-demo-ko/`(녹화 · 편집 · 나레이션 · 최종본, 71MB) · `product/mining-admin-explain-ko/`(6.7MB) · `demo/explain/` 의 `narration/mining-admin-ko/`(14MB) · `preview/mining-admin-ko/` · `diagrams/mining-admin-ko-*.html` 7 · `extra/mining-admin-ko-*.png` 13 · `out/00-mining-admin-ko.*` 4 · `scripts/mining-admin-ko.json` · `chapters/capture/yt/product-mining-admin-*.png` 6(업로드 단계 사진) · scratchpad 의 고치기 전 코드 작업 트리 `mapa-main`(git worktree remove) · 확인용 프레임. 녹화용 빌드 `mapa-rec-dist`는 녹화 스크립트가 지웠다. git이 추적하는 시험 사진 · 결과 · 장면 사진은 남겼다.
- 제작 파일 삭제 · 2026-12-09 17:03 · 지운 곳 4곳 · 약 76MB
  - 지운 곳(데모 2판): `pgpt-pro/demo/product/mining-admin-demo-ko/`(녹화 · 편집 · 나레이션 · 최종본) · `chapters/capture/yt/product-mining-admin-demo-ko-*.png` 3(업로드 단계 사진) · 확인용 프레임(scratchpad) · 녹화용 빌드 `mapa-rec-dist`(녹화 스크립트가 지움). 구현 설명 영상은 다시 만들지 않았다.



## 피드백

- 2026-12-09T16:13:08+09:00 — 근데 근데이 마이닝 기능이 어디서 지금 볼 수 있는 거야 어느
  - 반영(같은 change, `fb4ed544`): 그때까지 `/mining`은 마이닝 알림 카드의 「검토하기」나 주소로만 열렸다. 관리자만 보는 문을 「프로세스」 탭 맨 위 줄에 두었다 — 지도 제목 아래 「진행 중인 프로세스」 · 「새로 발견」 옆 「프로세스 마이닝 ›」(PC · 휴대폰 같은 자리), 지도가 없는 회사는 프로세스 목록 머리 「프로세스 마이닝 →」. `/mining`에서는 위 탭 「프로세스」가 켜진다. 왜 이 자리인지는 design.md 결정 6. 시험 F-MAP-05, 튜토리얼 20장 따라 하기 3 · 6(홈페이지 가지 `c92de50`), 결정 기록 D-1209-01 세부(process-gpt#45), 데모 2판.
  - 어디서 볼 수 있나: 관리자로 위 탭 「프로세스」 → 「회사 프로세스 지도」 제목 아래 「프로세스 마이닝 ›」(운영에는 #250이 병합 · 배포된 뒤).

## 검수 요청

- 검수 요청 · 2026-12-09 17:04
