# 기록 — craft-intent-by-judge

## 바꾼 것

- **판정 하나**(`server/lib/craftIntent.js`, 새 파일): 메시지를 ArtCraft 앱(CADCraft · VectorCraft · PhotoCraft · SoundCraft · FilmCraft)으로 바로 보낼지와 어느 앱의 도구 · 안내를 줄지는 이제 `lib/judge.js` 의 판정으로 정한다. 판정은 말, 화면에 열어 둔 앱이나 문서, 첨부 파일 이름, 최근 대화 4줄을 읽고, 다섯 앱 · `web`(다른 웹 서비스 · 사이트) · `schedule`(정해진 때마다) · `other` 가운데 하나를 고른다. 결과는 `{target, app, recurring, score}`이고, 문턱은 0.7, 제한 시간은 6초다. 앱 이름을 그대로 부른 말(이름 표 `craftNamed` — 남은 표는 이것 하나)은 판정 없이 그 앱으로 간다.
- **길**(`server/lib/agent.js`): 최근 대화를 만든 직후 판정을 시작하므로(`CI.begin` — 한 턴에 한 번), 판정은 다른 지름길과 함께 돈다. 앱 이름이나 열린 것이 있으면 고치기 전 1186행 자리에서 `toAgent`로 정한다. 그 밖의 말은 라우터와 나란히 읽고(`aboutOrRoute`), ArtCraft 앱 점수가 문턱을 넘으면 라우터 호출을 끊고 에이전트로 보낸다. 웹 서비스 · 반복 · 그 밖의 말과 판정이 늦거나 실패한 말은 라우터가 정한다. 열어 둔 것이 있으면 지금처럼 에이전트로 가고, 판정이 web 이나 schedule 을 문턱 이상으로 고를 때만 라우터로 간다. 반복 낱말 정규식은 지웠다.
- **도구 · 안내**: `delegate` 는 그 턴의 판정 결과로 `activateCraft` 와 `officeHint(text, url, apps)` 를 정한다. 턴의 판정이 없는 실행(예약 실행 · 메일 · 팀원의 일, 판정 전에 에이전트로 간 턴)은 실행할 때 한 번 판정하고, 이때는 `schedule` 보기를 내지 않는다. `office.js` 의 낱말 표(`MAKE` · `CRAFT_ASKS` · `MAKE_EN` · `CRAFT_ASKS_EN`)와 `craftAppsFor` 는 지웠다.
- 위임 판단: 문턱은 기존 관례 0.7 을 그대로 두었다(실제 모델 점수 0.92~0.98, 문턱 근처 사례 없음). 반복은 앱과 따로 묻지 않고 보기 하나로 묻는다(design 결정 5 — 브리프의 출력 꼴과 다른 점).

바꾼 파일: `server/lib/craftIntent.js`(새로), `server/lib/agent.js`, `server/lib/office.js`, `server/mcp/craft.js`(주석), `e2e/tests/feature/stall-card-after-10min.spec.js`(주석), 시험 `server/test/craftIntent.test.js` · `server/test/craftIntent.integration.test.js`(새로) · `server/test/en-fix.test.js` · `server/test/lang.test.js` · 판정 대역 `server/test/browser-replaces-turn.test.js` · `browser-queue-answers.test.js` · `agentBrowser.integration.test.js` · `projectPlan.integration.test.js` · `e2e/tests/feature/craft-intent-by-judge.spec.js`(새로), 평가 `server/eval/craftIntent/`(새로), `CHANGELOG.md`, `e2e/README.md` §154, `openspec/specs/craft-apps/e2e/README.md`.

## 시험 · 결과

2026-12-09, 이 작업 트리에서 확인했다. 결과 파일과 사진은 `openspec/specs/craft-apps/e2e/results/` 에 있다.

- 고치기 전 재현(`cij-before-1209.txt`): `craftAppsFor('NotebookLM 에서 이 노트북으로 오디오 오버뷰 만들어 줘')` → `["soundcraft"]`, 「캔바에서 포스터 디자인 만들어 줘」 → `["vectorcraft"]`, 「Make an audio overview of this notebook in NotebookLM」 → `["soundcraft"]`. 고치기 전 코드(origin/main `af18f11c`)에서 F-CIJ-01 은 「브라우저 작업 카드가 뜬다 … element(s) not found」로 실패했다. 이 말은 SoundCraft 도구 안내와 함께 대역 에이전트로 갔다(`cij-01-before-main-1280.png`).
- 단위 `craftIntent.test.js` CIJ-U-01~08 8/8(판정 대역). 통합 `craftIntent.integration.test.js` CIJ-I-01~06 6/6(실제 DB 위 `runTurn`, 판정 · 라우터 모델 · deepagents 대역)(`cij-unit.txt`).
- 실제 모델 평가(`server/eval/craftIntent`, 회사 게이트웨이 frentis-ai-model, 판정 서버 없이): 사례 26개 × 3번 = 78/78, 중앙값 0.97초, 최대 2.2초(`cij-judge-1209.json` · `.txt`).
- 화면 F-CIJ-01~03 3/3(자기 스택, 판정 · 모델 · deepagents · 사이트 대역)(`cij-e2e-1209.txt`). 사진은 직접 열어 확인했다. `cij-01-web-task-1280.png`(브라우저 작업 카드 · 「AI 오디오 오버뷰」 누르는 중), `cij-01-web-done-1280.png`(카드 완료 · 「… 오디오 오버뷰를 만들었어요」), `cij-02-craft-390.png`(휴대폰 — SoundCraft 도구 안내를 받은 대역 에이전트의 답, 작업 카드 없음), `cij-03-named-390-dark.png`(휴대폰 밤 — 앱 이름, 판정 없음).
- 기존 시험 이동: `en-fix.test.js` · `lang.test.js` 의 `craftAppsFor` 기대값을 이름 · 판정 대역으로 옮겼다.
- 이웃 회귀(`cij-regress.txt`): craft · en-fix · lang · office 단위 통과. `lib/agent.js` 를 부르는 단위 · 통합 시험 46개를 이 가지에서 파일 하나씩 돌렸다. 시험 4개의 판정 대역은 새 ArtCraft 질문을 자기 대본 답 · 호출 수로 세고 있었다(`browser-replaces-turn` · `browser-queue-answers` · `agentBrowser.integration` · `projectPlan.integration` PP-I-25). 그래서 그 질문에는 「그 밖」으로 답하고 세지 않게 고쳤다(`browser-replaces-turn` 8/8, PP-I-25 통과). 남은 실패는 origin/main `af18f11c` 에서도 시험 이름까지 같다. 공용 개발 DB 의 회사 가드레일(「내 계정으로 일하기」 묻기) 때문에 생기는 것(`agentBrowser.integration` 25 · `browser-queue-answers` 1 · `planSites` 1), 남은 폴더 이름(`mailAttachments.integration` 1), 원래 실패(`process-run-fixes` 1 · `agentTurn.integration` 1)다. `projectPlan.integration` 의 느린 시험(47~207초)은 90초 한도를 넘었고, 한도 없이 하나씩 돌리면 통과한다. `npx vite build` 통과, `openspec validate craft-intent-by-judge --strict` 통과, `check_mermaid` 2/2.
- 시험하지 않은 것: 실제 NotebookLM(대역 사이트로 대신함), 운영의 판정 서버(`PRO_JUDGE_URL` — 선택지 softmax)로 하는 판정.

## 영상

- 데모: https://youtu.be/Y23P5sMp0go (일부 공개, 1:03) — 가나정밀 윤가람(가상)이 채팅에서 「NotebookLM 에서 가나정밀 분기 보고 노트북으로 오디오 오버뷰 만들어 줘」라고 요청한다. 수정 전 서버(origin/main `af18f11c`)는 특정 낱말 때문에 이 요청을 SoundCraft 도구 안내와 함께 에이전트로 보내며, 브라우저 작업 카드는 뜨지 않는다. 수정한 서버(이 가지 `dc2aa4bf`)에서는 실제 모델(회사 게이트웨이 frentis-ai-model)이 같은 요청을 web 0.95(1.7초)로 판정한다. 요청이 라우터로 전달되면 브라우저 작업 카드(노트 스튜디오)가 뜨고, 생성이 끝나면 답이 온다. 「분기 보고 발표에 깔 배경음 만들어 줘」는 실제 모델이 soundcraft 0.85(1.5초)로 판정해 SoundCraft 도구 안내와 함께 에이전트로 전달된다. 서버 두 벌 · 화면(빌드본 vite preview) · 서버의 Chromium · 개발 DB · ArtCraft 판정은 실제다. 라우터 · 브라우저 에이전트 · 계획 카드의 모델, 에이전트(deepagents), 「노트 스튜디오」 사이트는 시연용 대역이며, 나레이션 첫 절과 영상 설명에 이를 밝혔다. 데모 계정 `pro-rt-craft-intent-a@uengine.org`과 회사 `craft-intent-demo`의 행은 녹화를 마친 뒤 삭제했다(남은 수 0).
- 구현 설명: https://youtu.be/AmMFjdtAtSw (일부 공개, 2:37) — 문제(그림으로 다시 표현) · 원인(낱말 표 하나가 지름길 · 도구 · 안내를 함께 결정) · 구성(변경한 파일) · 판단 순서(`toAgent` 표) · 새로 정한 사항과 설계에서 달라진 사항 · 실제 모델 평가 · 실제 화면(F-CIJ 사진) · 시험 결과와 시험하지 않은 사항을 설명한다. 대역은 없다(그림 · 시험 사진만 사용했다).
- 데모 장면 사진: `openspec/specs/craft-apps/e2e/results/craft-intent-demo-ko-frame-01~04.webp`(수정 전 SoundCraft 쪽 답 · 수정 후 판정 web 0.95 → 작업 카드 · 작업 완료 · 배경음 → SoundCraft).
- 제작 파일 삭제 · 2026-12-09 17:06 · 12곳 · 453 MB
  - 지운 곳: 데모 폴더 `pgpt-pro/demo/product/craft-intent-demo-ko/` · 설명 업로드 폴더 `craft-intent-explain-ko/` · `demo/explain/` 의 craft-intent-ko 나레이션 · 미리보기 · 그림 HTML 5 · 그림 PNG 5 · 결과(mp4 · jpg · srt · json) · 대본, scratchpad 의 녹화용 빌드 · 사본(cij-video · vite-dist · 그림 조각), 고치기 전 코드용 작업 트리(`git worktree remove`). 두 영상은 업로드 뒤 oEmbed 로 열리는 것을 확인했다(check_youtube_ids 2/2).

## 검수 요청

- 검수 요청 · 2026-12-09 17:06
