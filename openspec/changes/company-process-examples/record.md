# 기록 — company-process-examples

## 요청 · 첨부

- 2026-12-26 07:09 PO 대시보드 피드백(`process-board-case-flow` 에 단 글): 소프트웨어 공장 · 영업기회관리 · CS 관리 세 프로세스를 역할 권한 · 화면 생성 · 에이전트 초안 · 기록 · 통계가 모두 이뤄지는 예제로. 원문은 proposal.md.

## 결정 · 번호

- 갈래 A(곧바로 구현 · 스펙 · 설계는 구현 뒤 역으로). PO 요청이라 proposal 승인 없음.
- 가지는 병합되지 않은 두 가지(PR #332 · PR #333)를 합친 자리에서 시작함. 둘이 먼저 병합되어야 함.
- 결정은 design.md D1~D7. 통합 설계와 다른 점은 design.md 「통합 설계와 다른 점」. 고를 것은 「PO 가 고를 것」.
- 운영 SQL 없음(deploy.json 없음). 새 환경 변수 둘은 기본값으로 두면 됨: `PRO_DRAFT_TICK_MS`(기본 5000, 0 이면 저절로 쓰지 않음) · `PRO_DRAFT_VIDEO_SPEED`(시험용). `server/.env.example` 에 적음. 서버 이미지에 `ffmpeg` 더함.

## 한 일

- **예제 셋**: 자료 하나에서 등록된 정의 · 양식 · 그림 · 지도의 단계 · 기록 꾸러미를 만듦. 소프트웨어 공장 8단계, 영업기회 관리 9단계, CS 관리 7단계.
- **켜기**: 보드 목록의 「＋ 예제 프로세스」(관리자). 역할마다 사람, 보기용 건, 업무 기록을 고르고 켬. 두 번 넣지 않음.
- **결정**: 길마다 그 역할의 사람만. 되돌아가는 길과 까닭을 적는 끝.
- **초안**: 워드 아홉 가지(있는 쓰는 이), 제안서 파워포인트와 영상 둘(새 쓰는 이). 표시한 단계는 열리면 저절로 씀.
- **기록과 통계**: 꾸러미 셋, 보드의 「기록 · 통계」 링크, 통계에 네 가지 더함(날마다 · 주마다 고른 길, 좁히기, 단계의 무게, 담당별을 정해 둔 단계의 사람으로).
- 새 파일: `server/lib/examples/company/**` · `server/lib/drafts/**` · `server/routes/examples.js` · `server/assets/deck-template.pptx` · `server/scripts/deckTemplate.py` · `src/components/board/ExampleSheet.vue` · `src/components/records/WayBars.vue`.
- 앞 두 change 의 파일 가운데 고친 것
  - 업무 화면(PR #332): `server/lib/boards/{work,service,mapBoard}.js` · `src/components/board/{StepScreen,WorkPanel}.vue` · `src/components/TodoCard.vue` · `src/views/BoardView.vue` · `server/scripts/demoBpmn.mjs` · `server/lib/ontology/mapengine.js`(되풀이를 사람이 고른 뒤부터 셈) · 시험 `e2e/tests/feature/process-board-step-screen.spec.js`(F-PSS-05 의 「쓰는 이 없는 꼴」을 mp4 에서 mov 로).
  - 업무 기록(PR #333): `server/lib/records/{mapping,stats,index}.js` · `src/components/records/RecordStats.vue`.
  - 함께 쓰는 것: `server/index.js` · `server/lib/usage.js` · `docs/llm-usage-tags/README.md` · `install/docker/pgpt.Dockerfile` · `src/i18n/ko-en.json` · `e2e/README.md`.

### 화면을 보고 고친 것

- 「에이전트 초안」 목록에 파일이 `[object Object]` 로 보이던 것: 이 단계의 파일은 목록에서 빼고 다른 파일은 이름으로.
- 담당별 금액에서 수금 단계의 건이 경영지원의 것으로 보이던 것: 리드를 등록한 사람으로.
- 예제마다의 통계가 화면 맨 아래에 있던 것: 모든 프로세스에 있는 통계보다 먼저.
- 켜는 화면의 바탕이 비쳐 뒤의 글이 겹치던 것, 영어 화면의 어색한 말 넷.
- 보기용 제안 건이 14일보다 오래되어 초안이 저절로 쓰이지 않던 것: 날짜를 앞당김.

### 검증(verify.md)이 찾아 고친 것

- 지도에서 검수 피드백을 세 번 보내면 건이 도중에 끝나던 것(CPE-W-14 로 막음).
- 영상이 오래 걸리면 단계의 자리가 풀릴 수 있던 것: 이어 잡고, 자리를 잃은 파일은 남기지 않음(CPE-D-05).
- 기다리다 그만둔 녹화가 나중에 돌던 것, 저절로 쓰는 영상이 문서를 기다리게 하던 것, 파워포인트 표의 긴 값이 말없이 잘리던 것.
- 지도에 켠 예제가 스냅샷 정의로 돌 때 제안서와 영상에 앞 단계의 값이 빠지던 것(CPE-W-31 로 막음). 그 길에서 모든 갈림길을 도는 시험(CPE-W-21~24)을 더함.
- 시간을 넘긴 녹화의 브라우저가 남던 것(CPE-D-07), 지도에 넣다 끊긴 뒤 다시 켜기의 시험(CPE-I-02), 지도에서는 까닭이 기록에 들어가지 않는다는 말.
- 설정 설명 · 배포 그림 · 켜기 흐름 · 앱 서버 안에서 녹화하는 까닭과 늘리는 길 · 받아쓰기 스펙의 전제.

## 시험

### 2026-12-26

- 단위 CPE-R-01~06 21/21 · 두 엔진의 모든 길(CPE-I-01 · CPE-W) 63/63 · 초안과 통계(CPE-D-01~04 · CPE-S-01) 5/5. 두 부모의 최신을 합친 코드로 앞 두 change 의 시험과 함께 한 번에 돌려 186/186.
- 화면 F-CPE-01~05: 5/5. 제안서는 실제 이음오피스 편집기에서 열어 장을 넘겨 봄. 영상은 업무 화면의 재생기에서 재생해 봄.
- 앞 두 change 의 화면 시험: (돌리는 중)
- 서버 시험 전체: (돌리는 중)
- 서버 이미지와 같은 바탕(`node:22-bookworm-slim`, arm64)에 이미지와 같은 방법으로 Chromium · `ffmpeg` 를 넣고 영상 쓰는 이를 돌림: h264 1280×720 mp4 8.2초, 만드는 데 10초, 한글 글꼴 정상. 이미지 전체를 만들지는 않음.
- 갈림길 규칙: Process GPT 엔진의 갈림길 함수를 직접 불러(모델 자리는 부르면 오류를 내는 대역) 확인함. 실제 서비스로 제출부터 다음 단계까지는 돌리지 않음.
- 대역으로 한 것: Process GPT 엔진 · 모델 · 회사 그래프. 실제로 한 것: DB · Lite 서버의 경로 · 지도 엔진 · 문서 편집기 · 녹화와 변환.
- **실제 모델로 시험하지 못함**: 이 작업 트리에는 모델 설정이 없고, 비밀값을 읽거나 옮기지 않기로 했음. 초안의 글 품질은 확인하지 않았음.
- **실제 Process GPT 서비스 · 실제 회사 그래프로 시험하지 못함**: 같은 까닭.
- 시험하지 않은 것: 영상 차례가 90초 안에 오지 않는 경우, 실제 휴대폰 기기, 여러 서버에서의 영상 녹화(한 서버에서 함께 부른 것만), 앞 단계의 주소가 실제 바깥 사이트일 때의 녹화.
- 사진: `e2e/cpe*.png`.
- 검증 · 2026-12-26 13:02 · 단계 A+B · 고칠 것 5 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-26 13:20 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
