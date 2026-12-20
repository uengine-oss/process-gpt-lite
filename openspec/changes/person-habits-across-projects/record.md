# 기록 — person-habits-across-projects

## 요청 · 첨부

- 2026-12-19 23:06 대시보드 · PO. 휴대폰 녹화 23:01(51초) — 원문 · 해석은 proposal.md.
- 첨부(드라이브 「작업 요청 첨부/person-habits-across-projects」): https://drive.google.com/drive/folders/1I1amIx6Yn6hvDoxIM0obxcSea97vbpUN
  - 녹화: https://drive.google.com/file/d/1kxNowtQRxrT0OvOjd09pSzGjWWneEcSz/view
  - 장면 모음: https://drive.google.com/file/d/1Z_OY_nWAJ5NuGjF0dNBErVvEgnnXJuOG/view
  - 장면(계획 카드 「학습용 노트북 구조 설계 …」): https://drive.google.com/file/d/1NRc0aca6CEMw5IclfXqTxbE6lYu60b7V/view
  - 장면(답 화면의 게이트웨이 오류 글): https://drive.google.com/file/d/15oM6UA-RJLgF1KrozR46ZzxYRHXnCW_x/view
  - 장면(「노트북엘엠에 들어가서 생성해야해」 뒤의 답): https://drive.google.com/file/d/1FUMfa-Rmljtzbi1j0PRhVh7mbEHqtqoT/view

## 결정 · 번호

- 갈래 A(기본 — 곧바로 구현, 스펙 · 설계는 구현 뒤 역으로). PO 요청이라 proposal 승인 없음.
- 결정 D-1219-31 ~ D-1219-38(design.md 결정 1~8 — 구현자 위임 판단). SQL 번호 없음(새 SQL 없음), deploy.json 없음.
- 위임 판단 2(design 「위임 판단」 — PO 가 검수 때 확인): 채팅 탭에도 적용할지 · 한 번 더를 다른 모델로 할지 — 지금은 각각 「프로젝트 방만」 · 「같은 모델로 한 번」으로 구현.

## 한 일

- **내 방식(`server/lib/personWays.js`).** 그 사람이 주인인 다른 프로젝트(최근 40개)의 원칙에서 「쓰는 도구」 가운데 스킬(브라우저 · 에이전트, `ref` 있음)과 그 「어떻게」, 그 사람의 방에서 90일 안에 끝낸 브라우저 작업의 스킬(두 번 이상)을 읽을 때 모은다(사람마다 1분 기억). 다른 프로젝트 원칙의 브라우저 습관도 함께. 따로 저장하지 않는다.
- **세 곳이 함께 본다.** 프로젝트 방의 턴에서 앞단 계획(`turnPlan.js`) · 라우터(`agent.js routeTurn` — 원칙과 나란히 자료 메시지, 시스템엔 읽는 법 한 줄) · 에이전트(`delegate` — 원칙 뒤)가 「[내가 다른 프로젝트에서 쓰는 방식]」 블록(머리 · 읽는 법 · JSON 한 줄)을 받는다. 그 방식이 나온 프로젝트 자신 · 채팅 방 · 끈 방식은 받지 않는다. 이 프로젝트의 원칙이 다르면 원칙을 따르라고 블록이 말한다 — 판단은 모델.
- **그 방식의 브라우저 작업.** 에이전트가 그 방식의 스킬로 시작한 작업은 그 스킬의 사이트를 사람이 말한 사이트로 센다(`agentBrowser.js standingSitesOf` — 원칙의 도구 사이트와 같은 근거, 그 스킬 하나만, 가둠 `confinedBy: 'ways'`, 떠나기 카드의 말 「다른 프로젝트에서 쓰던 내 방식대로」). 다른 프로젝트의 브라우저 습관은 그 사람의 습관(`ownHabits`)으로 읽는다.
- **설정 › 습관 「다른 프로젝트에서 익힌 내 방식」(`PersonWays.vue`).** 방식 · 습관마다 이름표 · 하는 일 · 익힌 곳 · 횟수와 스위치 「모든 프로젝트에 적용」. 끈 표시는 `pro_profile.browser_allows` 의 새 갈래 `way_off`(`browserHabitsOwn.js` 의 compare-and-set 재사용, 새 SQL 없음). `GET · PUT /api/person/ways`. 영어 사전.
- **모델 게이트웨이 오류(`server/lib/modelErrors.js`).** 원인: deepagents 실행이 자기 모델 호출(회사 게이트웨이 → 회사 모델 GPU 메모리 부족)의 500 으로 끝났고, Lite 가 그 `error` 사건의 글을 답 끝에 그대로 붙였다. 이제 상태 코드 · 오류 클래스 이름으로 종류를 읽어 사람 말로 보이고, 작업 기록에는 주소 · 토큰을 가린 첫 줄만, 지나가는 오류면 같은 대화로 한 번 더(「같은 큰 호출 말고 나눠서 · 그 사람의 방식으로」 쪽지 — 첫 시도의 파일은 함께 카드로), 한 번 더도 실패하면 「한 번 더 해 봤지만」. 에이전트 서비스가 HTTP 오류로 돌려준 모델 실패도 같은 말, 연결 실패 괄호의 주소도 가림.

## 시험

- 단위 · DB `server/test/personWays.test.js` PW-U-01~06 6/6(함께 쓰는 프로젝트의 작업 · 되돌린 습관 · 끝낸 작업으로만 생긴 방식은 사이트를 넓히지 않음 — spec-check 반영 포함).
- 단위 · 통합 `server/test/modelErrors.test.js` ME-U-01 · 02 · ME-I-01~04 6/6(DB · 흉내 낸 deepagents, 두 번 다 실패하면 괄호 없이 사람 말만).
- 회귀(같은 작업 트리): agentBrowser 46/46 · agentBrowser-room-rule 21/21 · agentBrowserGuard 8/8 · browserHabits 12/12 · browserHabitsOwn 5/5 · projectNote 18/18 · retryToAgent 7/7 · routerShortAnswers 6/6 · routerShortAnswers.integration 7/7 · turnPlan 23/23 · turnPlan.integration 9/9 · agentTurn.integration 10/11(1 실패는 개발 맥의 만료된 OpenAI 키 401 — 긴 답의 제목을 짓는 호출, 이 change 와 무관) · agentBrowser.integration 4/29 — origin/main 을 따로 꺼낸 작업 트리에서도 4/29 · agentTurn.integration 10/11 로 같다(개발 DB 의 「내 계정으로 하는 작업」 가드레일이 묻기 · 만료된 키). 한 번 더를 옮긴 뒤(아래) 다시 돌려도 같은 수.
- Playwright `e2e/tests/feature/person-habits-across-projects.spec.js` F-PHP-01~05 5/5(12-20 마지막 실행 36.6초) — 사진 `openspec/changes/person-habits-across-projects/e2e/results/php01~05-*.png`(PC 1280 밝은 · 휴대폰 390 밤). F-PHP-04 는 데모 녹화가 찾은 두 결함(아래 「## 영상」)을 단언한다: 다시 보내는 동안 카드의 진행 줄 「모델 서버 오류 — 다른 방법으로 다시 하는 중」(`php04-retrying-1280.png`), 답이 오면 카드가 8초 안에 사라짐.
- 실제 모델 평가(사례 18 — 방식으로 고를 것 9 · 고르지 않을 것 9, 이 change 전과 비교): 오케스트레이터가 회사 게이트웨이로 실행.

```bash
cd /Users/uengine/uengine-platform/process-gpt-lite-person-habits-across-projects/server
NODE_PATH=<word-extractor 가 든 폴더> node eval/personWays/live.mjs /Users/uengine/uengine-platform/pgpt-pro/server/.env 2 --front --baseline \
  --out ../openspec/changes/person-habits-across-projects/e2e/results/person-ways-eval.json
```
판정(이 change): 고르지 않아야 할 때 잘못 고름 0건 · 방식으로 고름 80% 이상. baseline 줄은 같은 사례를 내 방식 자료 없이(이 change 전의 문) 잰 것.
- 검증 · 2026-12-19 23:50 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 23:58 · 단계 A+B · 고칠 것 1 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)

## 데모 녹화가 찾은 결함 — 고침(12-20)

- 한 번 더 보내는 동안 진행 줄이 「에이전트가 준비하는 중」으로 덮이던 것, 답이 온 뒤에도 카드가 다음 메시지까지 남던 것: 다시 보내기를 스트림 함수 안의 `delegate` 재호출에서, `runDelegated` 가 그 시도의 폴더 일 · 감시 타이머를 다 끝낸 뒤 `delegate` 가 같은 턴을 다시 맡는 자리로 옮겼다(스트림 함수는 `{ modelRetry }` 만 돌려줌). 다시 보내는 판의 「준비 중」 단계도 그 말을 쓰고, 첫 시도의 쓰던 초안과 열린 메모 줄은 걷는다. 두 번 다 실패해 오류 말이 답의 전부면 괄호로 싸지 않는다. 시험의 임시 폴더는 파일을 읽을 때가 아니라 beforeAll 에서 만들고 afterAll 에서 지운다.
- 영상은 고치기 전(c32ad1e0)의 화면이다 — 데모의 오류 장면에서 진행 줄과 카드의 모습은 고친 뒤와 다르다(고친 뒤의 화면은 `e2e/results/php04-retrying-1280.png` · `php04-retried-1280.png`).

## 영상

- 데모(대역 — 모델 · 판정 · deepagents · NotebookLM 사이트는 대역, 화면 · 서버 · 개발 DB 는 실제): https://youtu.be/-vkta2JSpR0 (2:42, 일부 공개) — 실제 Lite 화면(이 작업 트리 c32ad1e0을 `vite build`로 빌드해 `vite preview`로 고정 · 자체 BFF, 계정 `pro-rt-person-habits-across-projects-a@uengine.org` 윤가람 — 끝난 뒤 해당 계정의 방 · 메시지 · `browser_allows`를 지웠다). 프로젝트 목록 → 설정 › 습관 「다른 프로젝트에서 익힌 내 방식」 → 새 프로젝트 「그래프 DB 표준 공부」에서 NotebookLM을 언급하지 않고 학습 노트북을 요청 → 계획 「NotebookLM 에 새 노트북 만들기」 · NotebookLM(대역) 작업을 확장 화면으로 표시 → 스위치를 끄고 다른 새 프로젝트에서 같은 요청(예전처럼 에이전트) → 다시 켬 → 모델 게이트웨이 오류 → 같은 대화로 한 번 더 · 두 번째 답만 표시 → 두 번 다 실패하면 사람 말만 표시. 녹화 중에도 단언했다(라우터 · 앞단 계획이 받은 내 방식 자료, handler, 같은 conversation_id, 세 번째 시도 없음, 화면에 오류 문구 · 모델 이름 · 주소 없음). 나레이션은 로컬 Qwen3-TTS(안치윤 복제)를 썼고, 글은 codex astra로 다듬었다. 원본 `pgpt-pro/demo/product/person-habits-across-projects-demo-ko/`
- 구현 설명: https://youtu.be/0gBlTjw0qQY (1:25, 일부 공개) — 습관 · 방식에 「왜」 · 「언제 쓰나」 · 고친 때 칸(PO 승인 A-1220-03 안 A): 왜 바꿨나 → 설정 › 습관의 「왜」 · 「언제 쓰나」 줄(시험 사진 확대) → 채우는 길(사람의 말 인용 · 정해진 사건 이름만, 모델이 쓴 문장 · 시트가 보낸 값은 받지 않음) → 모델이 읽는 자료 블록의 why · when → 시험 · 다음 단계(안 B 는 계획만). 화면은 화면 시험(F-PHP-02) 사진이고 나레이션은 로컬 Qwen3-TTS(안치윤 복제), 설명 영상이라 녹화 대역 없음. 원본 `pgpt-pro/demo/explain/`(slug `person-habits-why-ko`). 이전 버전: https://youtu.be/WZtDl6ksZEA (3:05, 일부 공개 — 내 방식 · 오류 처리 구현 설명 원판: 문제(녹화 상황을 슬라이드로 제시) → 원인 두 가지 → 구성도(새로 만든 것 · 고친 것) → 한 턴의 흐름 → 오류 발생 시 흐름 → 새로 정한 것 · 선택하지 않은 안 · 독립 검토에서 고친 것 → 실제 화면(시험 사진 확대) → 시험 · 시험하지 않은 것 · 데모 녹화에서 발견한 것 → 맺음. 원본 `pgpt-pro/demo/explain/`(`scripts/person-habits-across-projects-ko.json` · `diagrams/person-habits-across-projects-ko-*.html`))
- 장면 사진: `openspec/changes/person-habits-across-projects/e2e/results/person-habits-across-projects-demo-ko-frame-01~06.webp`
- 영상 녹화 전에 화면 시험을 다시 돌렸다: F-PHP-01~05 5/5 통과(2026-12-20 00:37, 사진은 임시 폴더에 저장 — 이 폴더의 사진은 건드리지 않았다).
- 데모 녹화에서 발견한 결함(제품 코드 — 고치지 않고 보고):
  1. 한 번 더 보내는 동안 진행 줄 「모델 서버 오류 — 다른 방법으로 다시 하는 중」이 화면에 보이지 않는다(turn-plan 델타는 보인다고 적었다). `server/lib/agent.js`의 재시도(3255 `TP.stage(turn, 'working', { text: ME.retryingText() })`) 바로 뒤에 다시 호출한 `delegate`가 `TP.stage(turn, 'preparing')`(2646 · 2996)로 덮어써, 두 번째 시도 내내 「에이전트가 준비하는 중」만 보인다. F-PHP-04는 이 줄을 단언하지 않아 통과했다.
  2. 한 번 더 시도해 답이 나온 턴의 실행 카드(「에이전트가 준비하는 중 NN초」 · 멈추기 단추)가 답이 나온 뒤에도 다음 메시지를 보낼 때까지 남는다(녹화에서 11초 넘게). 보통 턴에서는 1초 안에, 두 번 다 실패한 턴에서는 약 4초 뒤에 사라진다.
- 녹화하며 고친 것(제품 코드 아님): 확장 화면을 Escape로 닫지 못해 닫기 단추로 닫았다. 계획 지킴이 대역이 답하지 않아 계획 줄이 「확인 못 함」으로 보이던 문제는 녹화 대역이 최종 판정에 답하도록 고쳤다(성공한 턴 ✓, 실패한 턴 ✗와 까닭). 두 번째 시도 전에 개발 DB의 journal 쿼리가 시간 초과로 약 29초 멈춘 구간은 편집에서 압축했다.
- 제작 파일 삭제 · 2026-12-20 00:44 · 33곳 · 213MB(데모 폴더 · 설명 영상 그림 원본 8 · 그림 14 · 나레이션 · 미리 보기 · 완성본 4 · 대본, 녹화용 빌드 · 업로드 목록 · 작업 파일, 시험 임시 폴더 2)
- 검증 · 2026-12-20 00:54 · 단계 A+B · 통과 (verify.md)



## 피드백

- 2026-12-20T05:07:20+09:00 — 이라한 습관을 저장하는 방식이 디비에 들어가고 있니? 클로드 코드에서는 이런것을 memory md 로 스킬과 일반 makrdown 중간즘의 스펙으로 관리하던데.. 클로드 코드의 메모 포맷을 탐조하여 우리 습관테이블의 스키마와 한번 벤치마킹해봐... 거긴 why .. what todo ? 뭐 이런 게 나뉘고 매타데이터도 있었어
- 처리 · 2026-12-20 05:48 — 연구 보고 `research/habits-vs-claude-memory.md`(지금 저장 자리 다섯 곳 · Claude Code 메모 형식과 대조 · 옮기는 안 A/B/C). 코드는 바꾸지 않음. 추천: A(습관 · 방식 항목에 why · when · modified — 새 SQL 없음) 지금, B(사람 단위 메모 표 — 종류 · 까닭 · 적용 · 색인 먼저, DB 원천) 다음. PO 가 안을 고르면 구현.

- 처리(재작업) · 2026-12-20 — PO 결정 A-1220-03(「추천선택」): **안 A 를 지금, 안 B 는 다음 change**, 「왜」는 사람의 인용이나 정해진 사건 이름만(모델이 쓴 문장 금지). 한 일: `why` · `how_to_apply` · `modified` 칸을 프로젝트 원칙의 도구 · 브라우저 습관 · 그 사람의 브라우저 습관에 더함(새 표 · **SQL 없음**, `deploy.json` 없음). 계획 모델은 `said` · `when` 에 옮긴 토막만 내고 서버가 그 사람의 줄에 실제로 있을 때만 받음(`lib/habitWhy.js`). 습관은 `why` = 사건 이름(카드에서 승인함 · 직접 보여 줌), `how_to_apply` = 그 작업을 시킨 사람의 말 인용. 내 방식은 원천 칸을 이어받고(끝낸 작업만의 방식은 「N번 같은 작업을 끝냄」), 설정 › 습관 · 원칙 시트에 「왜」 · 「언제 쓰나」 한 줄, 모델 자료 블록에 `why` · `when` · `modified` 를 짧게. 하지 않은 것: `description`(`line` · `how` 와 겹침) · `pro_followups`(열 필요). 안 B 계획: `research/person-memory-table-plan.md`.
- 시험(재작업): `habitWhy.test.js` HW-U-01…05 5/5 · personWays · browserHabits(Own) · projectNote 41/41 · agentBrowser · agentBrowser-room-rule · agentBrowserGuard · turnPlan(통합 포함) · retryToAgent · routerShortAnswers(통합 포함) · modelErrors 133/133 · Playwright F-PHP-01~05 5/5(F-PHP-01 · 02 에 왜 · 언제 단언 추가, 사진 갱신). origin/main 은 이미 가지에 합쳐져 있음(병합 커밋 43893460).

- 제작 파일 삭제 · 2026-12-20 16:20 · 17곳(설명 영상 그림 2 · 그림 PNG 3 · 나레이션 · 미리 보기 · 완성본 4 · 대본, 업로드 임시 폴더) · 약 13MB
- 영상(재작업) · 2026-12-20 — A-1220-03 의 화면 변화는 짧은 설명 영상 한 편(위 「구현 설명」 1:25)으로 남겼다. 새 사진은 `e2e/results/php02-settings-on-1280.png`.

## 승인 요청

- 2026-12-20T15:44:04+09:00 · A-1220-03 · 승인 · PO · 검토자 · Lite 습관 저장 방식 — Claude 메모 형식 맞추기(추천 A 지금 + B 다음) · 글: 추천선택
- 검증 · 2026-12-20 15:59 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-20 16:02 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-20 16:05 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-20 16:15
