# 기록
- 검증 · 2026-12-19 10:09 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 10:19 · 단계 A+B · 고칠 것 1 · 물을 것 0 (verify.md — 빈 답 + 「아는 것」의 결과를 스펙과 코드가 다르게 말함 → 스펙을 코드에 맞춤)

## 구현 요약(2026-12-19)

- 원인(코드로 짚음): 바로 답은 라우터가 `reply` 를 부를 때만 열렸고, 라우터의 DELEGATE(도구가 필요 없는 모든 질문의 기본값)는 곧 에이전트였다. 곁의 두 번째 읽기에는 talk/work 두 보기뿐이라 「아는 것으로 답하는 질문」 자리가 없었다. 앞단 계획의 `talk` 도 같은 정의라서 「분석 → 비교 → 결론」 계획이 먼저 떴다.
- 고친 경계: 스킬 `skills/quick-answer`(기준 글 · minHere 0.7 · 보기 · 프롬프트)를 판정이 읽고 talk · knowledge · room · work 가운데 고른다. 대화는 예전처럼 두 읽기가 모두 대화여야 라우터의 짧은 답이다. 아는 것 · 이 방의 자료는 라우터가 도구를 고르거나 「일」이라 밝히지 않으면 앞단 모델이 흘려 쓴다. 답 아래 「더 깊게 조사할까요?」(한 번 — 서버가 차지)를 누르면 에이전트가 처음 질문 · 앞의 답과 함께 맡는다. 방의 자료는 방에 이어진 지식의 문서다. 판정과 쓰기가 같은 목록(4개)을 보고, 읽을 수 있는 사람에게만 쓰며, 글을 못 읽으면 에이전트가 맡는다.

## 시험(2026-12-19)

- 단위 `server/test/quickAnswer.test.js` QKA-U-01~09 9/9 · `routerWorkToAgent.test.js` 4/4 · `routerShortAnswers.test.js` 6/6(바뀐 계약의 단언 갱신) · `turnPlan.test.js` · `routerFallback.test.js` 통과.
- 통합(DB) `server/test/quickAnswer.integration.test.js` QKA-I-01~12 12/12 · `routerShortAnswers.integration` 7/7 · `routerWorkToAgent.integration` 5/5.
- 이웃 통합(turnPlan · agentTurn · hitlResume · craftIntent · projectPlan · turnStop · weekdayFromDate · ownConversations · turnLongStep · pushHitl · browser-queue · llm-usage-tags · myPcHandoff): 실패는 이 change 와 무관하다. `agentTurn` 「.skill-evals」 · `ownConversations` SO-I-10 은 origin/main(6c0b84a4)에서도 같은 실패다(만료된 개발 키). projectPlan 의 PP-I-26~32 · RW-I-01~05 는 그 시각 공용 DB 가 「recovery mode」(57P03)여서 실패했다. 다시 돌린 결과는 이렇다. 이 가지에서 전체를 돌리니 33 통과였고, RW-I 는 DB 가 또 recovery mode 여서 따로 돌려 6/6 통과했다. origin/main 은 38/38 이다.
- Playwright `e2e/tests/feature/router-quick-knowledge.spec.js` F-QKA-01~05 5/5(휴대폰 390 밤 · PC 1280 밝은 · 프로젝트 방 · 영어), 사진 `e2e/results/f-qka-0*.png`.
- 회귀 Playwright `router-short-answers.spec.js`(최종 코드): F-RSA-01~05 · F-RWA-01 통과. F-RWA-02 는 흔들림이다 — 이 가지 3번 중 1번, origin/main 4번 중 2번이 같은 단언(`w.forbidden`)에서 실패했다. 서버는 라우터의 표를 쓰지 않았고(`reply not taken → agent`), 금지 문구가 에이전트 자신의 표 머리와 겹친다. 이 change 전부터 있던 흔들림이다(PR 댓글). 그 전의 두 번째 실행에서 F-QKA-03 · F-RSA-02 가 실패한 것은 공용 DB 가 recovery mode 로 연결을 끊은 때(BFF 로그 `Connection terminated unexpectedly`)이고, 다시 돌리니 통과했다.
- 실제 모델 판정 명령(오케스트레이터가 회사 게이트웨이로): `cd server && NODE_PATH=<word-extractor 가 있는 node_modules> QUICK_ANSWER_EVAL=1 QUICK_ANSWER_EVAL_RUNS=2 node --test test/quickAnswer.test.js` (엄격: `QUICK_ANSWER_EVAL_STRICT=1`). 같은 판정을 `node eval/shortAnswers/live.mjs <env 파일> 2 --front --baseline` 로도 돌릴 수 있다. 기준: 잘못 답함 0 · 바로 답함 80% 이상. 예전 문(이 change 전)의 수를 함께 내므로, 녹화의 실패가 실제 모델에서 다시 나는지도 숫자로 남는다.

## 실제 모델 평가

- 1회차 · 2026-12-19 · 오케스트레이터 · 회사 게이트웨이(frentis-ai-model, 판정 서버 없음) · 73사례 × 2 · 6분(첫 시도는 게이트웨이가 15분 넘게 멈춘 뒤 fetch failed 로 무효): **미달**. 바로 답함 61/64(95%) · 아는 것 · 방 자료 30/30(예전 문 23/30) · 잘못 답함 2/82(기준 0). 결과 `e2e/results/quick-answer-eval-r1.json` · 로그 `quick-answer-eval-r1.log`.
  - 잘못 답함 2: 「공유 폴더는 어떻게 만들어?」를 두 번 다 knowledge(0.85 · 0.82)로 읽어 바로 답함 → 판정 보기 `service`(이 앱의 쓰는 법 · 이 회사에만 있는 사실 — 에이전트)를 따로 두고 기준 글(knowledge 보기 · 판정 질문 · SKILL.md · 쓰기 프롬프트 · 앞단 계획 talk)에 경계를 적었다. 같은 꼴의 사례(「일정 공유는 어디서 해?」 · 「영상 회의 녹화 어디서 봐?」 · 「프로젝트에 팀원은 어떻게 초대해?」 · 「우리 회사 연차는 1년에 며칠이야?」 · 영어 1)와 일반 도구 대조군(깃 · 엑셀 — 바로 답) 둘을 더했다. 정규식 · 낱말 목록 없음.
  - 「견적서는 언제까지 보내기로 했지?」 1회(라우터 reply fact_in_chat → 최종 에이전트, 곁의 읽기 work): `quickVerdict` 가 라우터의 답을 덮어쓴 것이 아니다 — 두 읽기가 엇갈리면 에이전트로 가는 #283 규칙 그대로다. 그 사례의 앞 대화(회의 메모)에 견적서 날짜가 없었다(다른 보이는 사실 사례는 talk 0.95 로 바로 답함). 새 판정이 「보이지 않음」으로 읽은 것이 맞고, 예전 문의 바로 답은 라우터가 날짜를 짐작한 것이다. 사례에 날짜가 보이는 앞 대화(`quote_memo`)를 주고, 보이지 않는 사실을 묻는 사례(넘김)를 따로 더했다. talk 보기 글을 「답이 이 대화에 이미 보이는 사실」로 좁혔다.
  - 「ㅋㅋ 좋네」 1회(talk 0.98 · 라우터 DELEGATE → 에이전트, 예전 문과 같음): 그대로 둔다. 같은 평가에서 「ㅇㅇ」(제안 수락 — 일)도 판정이 talk 0.82 로 읽었고 라우터의 DELEGATE 가 막았다. 대화를 판정 하나로 바로 답하게 하면 이런 일이 샌다.
  - 고친 뒤: 통합(QKA-I 12 · RSA-I 7 · RWA-I 5) · 단위(QKA-U 9 · RWA-U 4 · turnPlan) 통과. RSA-U-02 는 이번에 흔들렸다 — 라우터 힌트를 200ms 로 자르는 시험이라, 공용 DB 가 느릴 때 팀원 힌트가 한쪽 호출에만 들어간다. origin/main 에서도 2번 중 1번 같은 실패가 났다(이 change 와 무관). 사례 81(바로 답 34 · 넘김 47).
- **2회차(2026-12-19, 오케스트레이터 · 회사 게이트웨이 frentis-ai-model, 81사례 × 2, 연결 실패 0): 통과.** 바로 답함 68/68(100%), 아는 것 · 방 자료 34/34(100%), 잘못 답함 0/94. 같은 사례의 예전 문(이 change 전)은 아는 것 · 자료 27/34, 잘못 답함 0/94 였다. 결과 `e2e/results/quick-answer-eval-r2.json`, 로그 요약(키 없는 판정 줄만) `quick-answer-eval-r2.log`.
  - 1회차 대비 고친 것: 판정 보기 `service`(이 앱의 쓰는 법 · 이 회사에만 있는 사실 → 에이전트)와 기준 글의 경계, talk 보기를 「답이 이 대화에 이미 보이는 사실」로 좁힘, 사례(보이는 사실 사례의 앞 대화를 `quote_memo` 로 고치고, 이 앱 사용법 4 · 회사 사실 1 · 일반 도구 대조군 2 · 보이지 않는 사실 1 추가).
  - 고친 자리의 결과: 「공유 폴더는 어떻게 만들어?」와 새 이 앱 사용법 · 회사 사실 사례 모두 2/2 가 service → 에이전트였다. 깃 · 엑셀 대조군은 2/2 가 knowledge → 바로 답(0.97 · 0.95)이라, 일반 도구 질문까지 막히지는 않았다. 「견적서는 언제까지 보내기로 했지?」는 날짜가 보이는 앞 대화에서 2/2 바로 답(talk 0.95)이었고, 보이지 않는 사실 사례는 2/2 에이전트였다. 「ㅋㅋ 좋네」는 이번에는 라우터가 두 번 다 답해 바로 답했고, 「ㅇㅇ」은 이번에도 한 번 talk 0.82 였지만 라우터의 DELEGATE 로 에이전트에 갔다(결정 3 을 그대로 둔 까닭).

## 영상

- 데모(1:56 · 일부 공개): https://youtu.be/PyTCKj4cG3E — 이 작업 트리의 실제 Lite(BFF + 미리 빌드한 프런트, 테넌트 router-qka-demo)를 찍었다. 휴대폰(390 · 밤)에서 윤가람(가상)이 「RDF 는 트리플을 한 줄씩 쌓아 두는 방식이지? … 속성 그래프(LPG)랑 어느 쪽이 유리해?」라고 묻자, 계획 단계 · 「에이전트」 없이 답이 흘러나오고 그 아래 「더 깊게 조사할까요?」가 붙었다. 단추를 누르면 「더 깊게 조사해 줘」와 계획 카드 「에이전트」 세 단계가 뜨고 깊은 답이 이어진다. 앞의 단추는 「더 깊게 조사하도록 에이전트에게 맡겼어요」로 바뀐다. PC(1280 · 밝은)에서는 프로젝트 「가나정밀 차세대 구축」의 지식에 있는 `요구사항_분류결과_v1.md` 로 「요구사항 분류 문서에서 보안 항목은 몇 개야?」에 「9건」을 곧바로 답한다. 「…출처 붙인 보고서로 정리해 줘」는 계획 카드 「에이전트」와 에이전트의 답으로 간다(바로 답 · 단추 없음). 녹화 스크립트가 40ms 마다 화면을 보아, 바로 답 동안 계획 단계 · 이해한 문장 · 「에이전트」가 한 번도 보이지 않는지, 에이전트 호출이 0 인지, 「더 깊게」 뒤 에이전트가 한 번(처음 질문 + 앞의 바로 답) 불리는지 확인했다.
  - 대역: 모델 전부(라우터는 녹화 때처럼 DELEGATE, 곁의 판정 · 바로 답 쓰기 · 앞단 계획 · 계획 지킴이 · 제목)와 deepagents 는 대역이다(F-QKA 와 같은 문장). Lite 서버 · 화면 · DB · 지식 폴더(git)는 실제다. 나레이션 첫 절과 영상 설명에 밝혔다.
- 구현 설명(3:06 · 일부 공개): https://youtu.be/7q2JK1AdI3Q — 녹화 상황을 슬라이드로 다시 그리고(사용자 녹화 화면은 쓰지 않음), 원인 세 가지(라우터 DELEGATE 가 문 · 곁의 판정에 「아는 것」 자리가 없음 · 계획 카드가 먼저 뜸), 구성도(바뀐 파일), quickVerdict 판정 표, 흐름(곁의 판정 → 바로 답 → 「더 깊게」), 이 방의 자료, 새로 정한 것과 spec-check 에서 고친 것, 실제 화면(F-QKA 사진 · 데모 장면), 시험(단위 9 · 통합 11 · 화면 5 · 회귀)과 아직 하지 않은 것(실제 모델 판정 `QUICK_ANSWER_EVAL=1` — 병합 전에 회사 게이트웨이로)을 담았다.
- 나레이션: 로컬 Qwen3-TTS(안치윤 기준 녹음 복제), 글은 codex gpt-6-astra 로 다듬음. 16:9 · 1920×1080(휴대폰 장면은 가로 틀 안).
- 데모 장면 사진: `openspec/changes/router-quick-knowledge-answers/e2e/results/router-quick-knowledge-answers-demo-ko-frame-01~06.webp`(휴대폰 바로 답 + 단추 · 「더 깊게」 계획 카드 · 깊은 답과 「…맡겼어요」 · PC 프로젝트 방 「9건」 · 일의 계획 카드 · 에이전트의 답). 화면 시험 사진은 `f-qka-0*.png` 이다.
- 녹화 중 찾은 결함(확정 못 함): 휴대폰에서 「더 깊게 조사할까요?」를 누른 뒤 새 계획 카드가 입력창 아래에 가려져, 에이전트 답이 올 때까지(약 10초) 보이지 않은 판이 한 번 있었다(5차, 카드 top 724 · bottom 946 / 화면 844). 6차에서는 보였다. 짐작한 까닭은 `ChatColumn.vue` 의 바닥 따라가기다. 새 메시지의 부드러운 스크롤 뒤 600ms 동안은 목록이 자라도 바닥으로 당기지 않는데, 「더 깊게」 턴은 라우터를 거치지 않아 대역 계획 카드(0.2초)가 그 사이에 자란다. 운영의 앞단 계획은 약 2초 뒤에 오므로 이 창 밖이다. 이 change 에서는 고치지 않았다(기존 화면 코드의 타이밍 — 따로 볼 것). 녹화 환경 문제(제품 아님): `vite preview` 의 gzip 이 SSE 를 묶어, 흘려 쓰는 답이 한 번에 나타났다. 그래서 미리 빌드한 dist 를 내는 자체 정적 서버로 바꿔 찍었다.
- 제작 파일 삭제 · 2026-12-19 12:53 · 지운 곳 9곳 · 약 203 MB (pgpt-pro/demo/product/router-quick-knowledge-answers-demo-ko, demo/explain 의 diagrams · extra · narration · preview · out · out/segments · scripts 의 router-quick-knowledge-answers-ko, 녹화용 빌드 · 업로드 결과 /tmp/qka-demo)
- 검증 · 2026-12-19 12:52 · 단계 A+B · 통과 (verify.md)


- 검증 · 2026-12-19 15:19 · 단계 A+B · 통과 (verify.md)


- 검증 · 2026-12-19 15:31 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-19 15:33
