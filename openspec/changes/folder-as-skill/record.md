# 기록 — folder-as-skill

폴더를 그냥 올려도 Lite가 `SKILL.md`를 알아보고 「스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?」라고 묻는다. 다른 스킬을 부르는 스킬은 해당 스킬도 가져오도록 안내한다. 「설정 › 스킬 › ＋ 스킬 추가」(폴더 · ZIP · 채팅)를 추가했다.

- PR: [#256](https://github.com/uengine-oss/process-gpt-lite/pull/256) (feat/folder-as-skill, 병합 전)
- 요청: 2026-12-09 18:25 채팅 「스킬을 등록하는방법? 폴더 추가할때 스킬이라고명시해주면 스킬로 등록? 되면 되는거 아닐지.. 지금 어떻게 추가할 수 있는지.. UI 가 안보여...」, 이어서 「폴더에 그냥 등록하면 분석해서 스킬이 포함된 경우 "스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요...?" 가 뜨면 어떨까나... ?? 그리고 스킬내에 다른 스킬을 언급한 스킬인 경우 해당 스킬을 가져오도록 유도해야 하지 않을까?」. 자세한 내용은 `proposal.md`를 참고한다.
- 수정 사항: 색인이 main에서 처음 보는 `SKILL.md`를 발견하면 묻는다(`skillOffer.noticeAdded`). 폴더 화면의 띠와 올린 사람의 채팅 카드에서 「등록」 · 「나중에」 · 「이 폴더는 묻지 않기」를 선택한다. 선택한 하위 폴더만 스킬 폴더가 된다. 기본은 비공개이며, 「회사에 공유」를 선택하면 설치한다. 원래 폴더는 그대로 남는다. 부르는 스킬은 모델이 판단하고(`skillDeps`), 같은 폴더 · 이미 있음 · 없음(가져오는 경로 세 가지)으로 안내한다. 미리 보기의 「스킬」 영역(맨 위 `SKILL.md`는 미리 선택 — 새 폴더면 스킬 폴더 하나만 생성)과 「설정 › 스킬 › ＋ 스킬 추가」도 추가했다. 같은 이름은 409(반영 권한이 있으면 「새 내용으로 바꾸기」 → 변형) · 403으로 처리한다. ZIP은 브라우저에서 한도를 먼저 확인한 뒤 푼다.

## 세 가지 추가 경로

| 경로 | 위치 | 결과 |
|---|---|---|
| 폴더 올리기(끌어다 놓기 · 「폴더 올리기」) | 폴더 목록 · 폴더 화면의 파일 칸 | 미리 보기의 「스킬」 영역. 맨 위 `SKILL.md`는 미리 체크하고, 새 폴더면 스킬 폴더 하나만 만든다. 하위 스킬은 올린 뒤 묻는다. 선택한 것은 바로 등록한다 |
| 「설정 › 스킬 › ＋ 스킬 추가」 | 설정 › 스킬 | 「폴더 고르기」(컴퓨터 브라우저 · 데스크톱 앱) · 「ZIP 고르기」(휴대폰에서도 가능, 화면에서 압축 해제) · 「채팅으로 만들기」. 스킬만 올라가고 일반 폴더는 생기지 않는다 |
| 기존 일반 폴더 | 띠 · 채팅 카드(새 `SKILL.md`가 들어올 때), 폴더 메뉴 ⋯ › 「스킬로 등록」(언제든, 모든 `SKILL.md`) | 선택한 하위 폴더만 스킬 폴더가 되고, 원래 폴더는 그대로 남는다 |

## 판단(위임받은 것 · 새로 정한 것 — `design.md` 결정)

- 묻는 시점: 색인이 직전 색인에 없던 `SKILL.md`를 발견했을 때다. 수정한 `SKILL.md`와 이 기능 전에 올린 폴더는 묻지 않는다(결정 1).
- 묻는 대상: 그 `SKILL.md`를 올린 사람(편집 권한) → 아니면 폴더를 만든 사람. 띠는 모든 편집자에게 보이고, 보기 권한만 있으면 403이다(결정 2).
- 기본은 비공개이며, 「회사에 공유」는 기존 공유 경로로 처리한다(결정 4). `SKILL.md`가 없으면 「SKILL.md 가 있어야 스킬이 돼요 — 채팅으로 만들기」를 보여 준다(결정 6).
- 맨 위에 스킬이 있는 폴더를 새 폴더로 놓으면 스킬 폴더 하나만 만든다. 일반 폴더는 만들지 않는다(같은 파일이 두 곳에 생기지 않도록 — 결정 7).
- 같은 이름의 스킬에서 「새 내용으로 바꾸기」를 선택하면 main에 쓰지 않고 변형 하나로 만든다(결정 8).
- ZIP은 기존 `pako`로 브라우저에서 푼다. 프런트에 jszip이 없어 새 패키지는 추가하지 않았다(결정 9).

## 같은 이름 · 안전

- 같은 이름의 스킬(회사 스킬 · 누구의 비공개 스킬이든)은 덮어쓰지 않는다. 서버가 409 `name_taken`과 `canReplace`를 반환한다. 반영 권한(작성자 · 그 스킬을 쓰는 에이전트의 담당자)이 있으면 「새 내용으로 바꾸기(변형 → 반영)」로 새 파일만 담은 변형(반영 대기)을 만들고 main은 그대로 둔다. 권한 없이 바꾸기를 요청하면 403이다. 다른 이름은 언제든 입력할 수 있다. 화면에서는 볼 수 있는 이름이면 미리 알린다.
- 검사: 미리 보기는 폴더 올리기와 같은 규칙(제외 · 비밀 · 열쇠 모양 · 큰 파일)을 적용하며, 스킬 하나의 한도는 300개 · 8 MB다. 서버는 받은 파일을 내 PC 에이전트의 스킬 제안과 같은 함수(`pcTools.checkSkillFiles`)로 다시 검사한다(경로 · 비밀 이름 · 열쇠 모양 · 크기). 스크립트 · 실행 파일과 front matter의 실행 설정(`hooks` · `allowed-tools` …)은 미리 알린다.
- ZIP: 폴더 밖 경로(절대 · 드라이브 · `..`)는 풀지 않고 「빠지는 것」에 표시한다. 크기 · 개수 · 압축률(ZIP 폭탄)은 풀기 전에 확인한다. 크기를 속인 항목 · 잠긴 항목 · 알 수 없는 압축 방식은 「읽지 못한 것」으로 표시한다.

## 에이전트의 실제 사용 여부

- 비공개: 윤가람이 「견적서 쓰기 스킬로 가나정밀 시제품 가공 2건 견적서 만들어줘」라고 보내면, 그의 실행은 비공개 사본 `/workspace/.pro-skills/<그>/견적서-쓰기/SKILL.md`를 받는다(`agent.js privateSkillFor` — 기존 경로). 대역 deepagents는 그 파일을 실제로 읽고, 파일에 적힌 견적 번호 규칙에 따라 「GN-견적-20261209-01」이라고 답했다(F-FSK-01, `fsk-01-chat-used-1280.png`).
- 공유: F-FSK-02에서 회사에 공유한 「견적서-정리」를 정하윤이 부르자, 대역 deepagents가 회사 설치본(`skills/<회사>/local/견적서-정리/SKILL.md`)을 읽고 같은 답을 했다(F-FSK-09, `fsk-09-company-run-1280.png`).
- **대역이다.** 실제 deepagents(:8888)는 수정하지 않았다. 대역은 실제 서버가 전달한 경로와 실제 서버가 작성한 사본 · 설치본의 파일을 읽는다. 따라서 확인한 범위는 「Lite가 사본 · 설치본을 만들고 실행을 그 스킬로 보낸다」까지다. 실제 deepagents가 설치본을 스킬 목록에 올리는 과정은 기존 스킬 공유(스펙 `pgpt-pro_skill-sharing`)와 같은 경로를 따른다.
- 시험 중 확인한 사항: 스킬 폴더 이름이 스킬 이름과 같아서, 「견적서 쓰기 스킬로 …」라는 말은 먼저 「이 폴더를 고치는 일인가」 판정(`threadFolders.readFolderEdit`)을 거친다. 실제 모델은 「그 밖의 일」로 판정한다(스킬을 사용하는 것이지 수정하는 것이 아니므로). 시험의 대역 모델도 그렇게 답하게 했다. 대역이 마지막 선택지(edit)를 고르면 「견적서-쓰기 스킬 고치기」 대화로 이어진다. 이번 변경으로 생긴 것이 아니라 기존 동작이다.

## 판단 평가(실제 모델)

`server/eval/skillDeps/cases.json` — 16가지(부름 9: 한국어 · `/이름` · 영어 · 여럿 · 없는 스킬 · 띄어 쓴 이름 · 섞임 · 상대 경로 / 안 부름 7: 비슷한 스킬 언급 · 도구 이름 · 파일 이름 · 대비 · 이전 버전 · 스킬이라는 말 · 낱말) × 3번, 2026-12-09, 회사 게이트웨이의 빠른 모델 `frentis-ai-model`.

| | 결과 |
|---|---|
| 정확히 일치 | **44/48 (92%)** |
| 정밀도 · 재현율(이름 기준) | 0.89 · 1.00 |
| 「확인 못 함」 | 0 |
| 소요 시간 | 중앙값 981 ms · p90 2.9초 · 최대 5.7초 |
| 오답 | N-02 × 3: 「gmail_send 도구로 보내요」를 같은 이름의 스킬 `gmail-send`를 부른 것으로 해석했다(이름이 같아 사람에게도 모호함 — 「이미 있음」으로만 표시하고 등록은 막지 않음). C-06 × 1: 「견적-PDF」와 함께 「견적서-쓰기」도 선택했다 |

출력: `openspec/specs/folder-skills/e2e/results/fsk-deps-eval-1209.json`.

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/folderSkill.test.js` FSK-U-01~06 | 6/6 — SKILL.md 찾기(맨 위 · 하위 여러 개 · 없음 · front matter 형식 오류) · 서버 = 화면 · 판단 결과 처리(같은 폴더 · 이미 있음 · 없음) · 판단 실패 → 「확인 못 함」 · 모델 입력 · ZIP 풀기(경로 탈출 · 크기 · 폭탄 · 잠김 · cp949) |
| 통합 `server/test/folderSkill.integration.test.js` FSK-I-01~07 | 7/7 — 개발 DB · 실제 git · 대역 deepagents: 비공개 · 공유 · 같은 이름(409/403/변형) · 감지 후 질문 · 둘을 선택해 등록 · 묻지 않기 · 동기화로 다시 묻기 · 미리 선택 · 서버 재검사 |
| Playwright `e2e/tests/feature/folder-skill.spec.js` F-FSK-01~09 (2026-12-09) | 9/9(1.1분, 자체 스택 — 회사 `folder-skill`, 개발 DB, 대역 모델 · deepagents). 출력: `fsk-e2e.txt` |
| 수정 전 코드(origin/main 5ed2b6eb를 체크아웃한 작업 트리, `FSK_BEFORE=1`) | F-FSK-00 1/1: 「테넌트 스킬 0개 · 채팅에서 "○○ 스킬 만들어줘"로 추가돼요.」 한 줄뿐이고 「스킬 추가」 단추가 없다(`fsk-00-before-settings-skills-1280.png`, `fsk-00-before-e2e.txt`) |
| 관련 시험(서버) | `pcProposals` · `championFolders` · `folderDrop` · `folderDropUpload` · `folderTrash` · `folderFindOpen` · `templateFolders` · `i18n-dictionary` + 위 두 시험 = 137/138. 실패 1: `folderFindOpen` FFO-L3 — 공용 node_modules에 개발 의존성 `cfb`가 없어 import 단계에서 중단(`ERR_MODULE_NOT_FOUND: cfb`). 이번 변경과 무관하다 |
| 관련 시험(Playwright) | folder-drop F-DR 10/10 · champion-folders F-CH 7/7 · pc-proposals F-PCP 5/5(첫 실행은 이 작업 트리에 `desktop/node_modules`가 없어 실패 → 다른 작업 트리의 해당 디렉터리를 링크한 뒤 통과) · template-folders F-TF 7/7. 출력: `fsk-regress.txt` |
| `npx vite build` · `openspec validate folder-as-skill --strict` · Mermaid 2/2 | 통과 |

화면 사진(직접 열어 확인): `openspec/specs/folder-skills/e2e/results/`

- `fsk-00-before-settings-skills-1280.png` — 수정 전(추가 단추 없음)
- `fsk-01-drop-sheet-1280.png` · `fsk-01-skill-folder-1280.png` · `fsk-01-settings-skills-1280.png` · `fsk-01-chat-used-1280.png` — 끌어다 놓기 → 「스킬로 등록」 켜짐 → 스킬 폴더 → 목록 → 채팅에서 사용
- `fsk-02-into-sheet-1280.png` · `fsk-02-band-1280.png` · `fsk-02-band-registered-1280.png` · `fsk-02-chat-card-later-1280.png` · `fsk-02-menu-register-1280.png` — 일반 폴더 → 띠 → 둘 등록 → 카드 「나중에」 → 메뉴 「스킬로 등록」
- `fsk-03-add-menu-1280.png` · `fsk-03-dep-here-1280.png` · `fsk-03-dep-have-1280.png` · `fsk-03-dep-missing-1280.png` · `fsk-03-needs-in-list-1280.png` — ＋ 스킬 추가 · 같은 폴더 · 이미 있음 · 없음 · 목록의 「필요한 스킬 1개 없음」
- `fsk-04-asked-again-1280.png` — 새 `SKILL.md`만 다시 묻기
- `fsk-05-taken-1280.png` · `fsk-05-variation-1280.png` — 같은 이름 → 새 내용으로 바꾸기 → 변형
- `fsk-06-add-menu-390.png` · `fsk-06-zip-sheet-390.png` · `fsk-06-registered-390.png` — 휴대폰 ZIP
- `fsk-07-no-skill-md-1280.png` — SKILL.md 없음
- `fsk-08-*-dark.png` — 밤 화면(PC · 휴대폰: 미리 보기 · 띠 · 카드 · 목록)
- `fsk-09-company-run-1280.png` — 회사 스킬을 다른 사람이 사용

## 실제로 사용한 항목

- 실제: 이 브랜치의 화면 · BFF, 개발 DB, 실제 git(폴더 · 스킬 폴더 · 변형), Playwright Chromium(휴대폰은 터치 · isMobile), 판단 평가에 사용한 회사 게이트웨이 모델.
- 대역: 화면 시험의 모델(「다른 스킬을 부르는지」는 정해 둔 답, 채팅 앞단), deepagents(설치 · 목록 · 채팅 실행 — 지정한 스킬 파일을 실제로 읽음). 끌어다 놓기는 브라우저가 전달하는 것과 같은 형식의 항목 트리를 페이지 안에 만들었고, 폴더 고르기 · ZIP 고르기는 Playwright의 파일 창을 사용했다. 사람 · 회사(윤가람 · 정하윤, 가나정밀)는 가상이다.

## 사람이 확인할 사항

- 맨 위에 스킬이 있는 폴더를 새 폴더로 놓으면 스킬 폴더 하나만 만든다(일반 폴더를 함께 만들지 않음 — 결정 7). 일반 폴더도 함께 만들려면 폴더 화면의 파일 칸에 놓으면 된다.
- 질문 카드는 올린 사람(또는 만든 사람) 한 명에게만 전달한다(결정 2). 다른 편집자는 띠에서 확인한다.
- 도구 이름과 스킬 이름이 같으면 모델이 「부른다」고 해석할 수 있다(평가 N-02).
- 실제 deepagents와 실제 휴대폰(안드로이드 Chrome · iOS Safari)의 ZIP 고르기 창은 확인하지 않았다.

## 겹침

- zip-as-folder(#252, 초안): `server/routes/folders.js` · `src/i18n/ko-en.json` · `CHANGELOG.md` · `install/README.md` · `install/docker-compose.yml` · `server/.env.example`이 겹친다. 이 변경에서는 `/folders/skills/*` · `/folders/:slug/skill-offer*` 라우트 묶음, 사전 끝의 항목, 설치 문서의 새 절, compose 환경 한 줄, `.env.example` 끝의 절을 추가했다. 상대 변경과 같은 줄은 수정하지 않았다. 상대 코드는 가져오지 않았다. 병합 순서는 상관없다(나중에 병합하는 쪽에서 같은 위치에 추가한 내용을 모두 남긴다). #252가 먼저 병합되면 그 위에 후속 후보 7.3(폴더 안의 ZIP에도 「스킬로 등록」)을 적용할 수 있다.
- 열린 PR #248 · #250 · #253과는 `CHANGELOG.md` · `e2e/README.md`(카탈로그 끝)만 겹친다. 카탈로그 번호는 §160이다(§154 #248 · §155 #250 · §156 bpmn-touch-pan · §158 #253 · §159 web-answer-evidence가 사용 중).
- `pcTools.js`에서는 파일 검사만 `checkSkillFiles`로 분리했다(동작 유지 — `pcProposals` 13/13 · F-PCP 5/5).

## 후속 후보

- 이 기능 전에 올린 폴더를 처음 열 때 한 번 살펴보고 묻기(현재는 폴더 메뉴 ⋯ › 「스킬로 등록」).
- 실행 중 빠진 스킬 때문에 막혔을 때 그 자리에서 가져오기.
- #252 병합 뒤: 폴더 안의 ZIP 파일에도 「스킬로 등록」.

## 영상

- 데모(대역 — 채팅 앞단의 모델과 에이전트 서비스(deepagents)는 시험용 대역이다. 대역 에이전트는 서버가 설치한 스킬 파일을 실제로 읽고 그 절차대로 답한다. 「다른 스킬을 부르는지」는 회사 게이트웨이의 실제 모델이 판단했다. Lite 서버 · 화면 · 개발 DB · 폴더 · 스킬 폴더(git)는 실제): https://youtu.be/_bXoFOniQro (1:24, 일부 공개). 가나정밀 윤가람이 공유 폴더 「가나정밀 영업 자료」에 내 PC의 「영업 키트」 폴더(skills/견적서-쓰기 · skills/단가표-찾기)를 그냥 끌어다 놓는다. 미리 보기가 「스킬 2개 — 올린 뒤 물어볼게요」라고 알린다. 올리면 띠 「스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?」가 뜨고, 견적서-쓰기가 부르는 스킬이 단가표-찾기(같은 폴더 — 함께 등록) · 견적-PDF(없음 — 가져오는 길 셋)로 표시된다. 「회사에 공유」 → 등록하면 둘 다 「등록 · 회사에 공유함」이 된다. 채팅 「견적서-쓰기 스킬로 가나정밀 시제품 가공 2건 견적서 만들어줘」에는 스킬의 견적 번호 규칙 · 단가표 단가대로 답한다. 설정 › 스킬에는 「필요한 스킬 1개 없음」과 「＋ 스킬 추가」 메뉴(폴더 고르기 · ZIP 고르기 · 채팅으로 만들기)가 보인다.
- 구현 설명: https://youtu.be/AGYmS6ZIBYg (1:53, 일부 공개). 문제(사용자 말 · 고치기 전 화면을 그림으로 재구성) → 구성도(새로 만든 skillOffer · skillDeps, 그대로 쓴 검사 · saveDraftPrivate · share) → 판단 순서(처음 보는 SKILL.md → 이름 · 머리말 → 띠 · 카드 → 등록, 부르는 스킬 — 모델 · here/have/missing/확인 못 함, 같은 이름 · 실행) → 새로 정한 것 · 고르지 않은 안 표 → 실제 화면(고치기 전 · 띠 · 부르는 스킬 · 같은 이름 → 변형 · 휴대폰 ZIP · 채팅 실행) → 시험 · 평가 → 확인하지 않은 것 → 맺음.
- 원본 폴더: `pgpt-pro/demo/product/folder-skill-demo-ko/` · `pgpt-pro/demo/explain/`(slug `folder-skill-ko`) · `pgpt-pro/demo/product/folder-skill-explain-ko/` — 올린 뒤 지웠다(아래).
- 스펙 증거: `openspec/specs/folder-skills/e2e/results/folder-skill-demo-ko-frame-01~06.webp`(01 미리 보기 「스킬 2개」, 02 띠, 03 부르는 스킬 — 같은 폴더 · 없음 + 길 셋, 04 「등록 · 회사에 공유함」, 05 채팅에서 스킬대로 만든 견적서, 06 설정 › 스킬 「필요한 스킬 1개 없음」 · ＋ 스킬 추가 메뉴), 화면 시험 사진 `fsk-*.png`.
- 데모 기록(rec/run.json): Lite `a1641768` + 이 작업 트리의 영어 사전 변경 · 포트 9221(BFF) · 5621(빌드본 vite preview) · 대역 9226 · 실제 모델 판정 2번(1.7초 — 단가표-찾기 · 견적-PDF, 0.9초 — 없음) · 대역 실행이 읽은 것: 견적서-쓰기 설치본(견적 번호 규칙 · 단가 1,200,000) · 페이지 오류 0 · 지운 뒤 남은 행 0(사용자 · auth · 폴더 · 스킬 · 설치본).
- 제작 파일: 두 편 모두 업로드하고 링크(oEmbed 200)를 확인한 뒤 지웠다(video-brief 8번 — 드라이브로 옮기지 않음). `pgpt-pro/demo/product/folder-skill-demo-ko/` · `pgpt-pro/demo/product/folder-skill-explain-ko/` · `pgpt-pro/demo/explain/`의 `narration/folder-skill-ko/` · `preview/folder-skill-ko/` · `out/00-folder-skill-ko.*` · `diagrams/folder-skill-ko-*.html` · `extra/folder-skill-ko-*.png` · `scripts/folder-skill-ko.json`, 녹화 · 렌더용 빌드와 사본(scratchpad `fsk-video` · `fsk-build` · `mmd` · `fsk-ex-frames`). 고치기 전 코드의 작업 트리는 시험 뒤 `git worktree remove`로 지웠다. git이 추적하는 시험 사진 · 장면 · 기록은 남겼다.
- 제작 파일 삭제 · 2026-12-09 20:27 · 12곳 · 107MB



## 피드백

- 2026-12-09T20:46:25+09:00 — 스킬의 전체적인 라이프사이클 관리가 어떻게 되고 있나? 작업자가 작업중에 스킬에 대하여 언급하면서 다듬는 작업을 시켰다면 해당스킬은 해당작업자 전용의 Fork 가 되고, 그것이 메인 스킬에서는 일종의 개선 후보로 (PR) 자동 수집되며, 그 후보들을 취사선택하여 개선해나갈 수 있다. 이때 해당 작업자의 결과물을 참고할 수 있다면 좋다.  팀이니까 사실 다 볼 수 있지만 허락하는 경우에 공유되어야 할것. 이 관점이 지금 기존 구현체에 존재하는가?
- 검증 · 2026-12-09 20:58 · 단계 A+B · 고칠 것 6 · 물을 것 2 → 계획 검토로 멈춤(검수 중이던 것을 되돌림 — 12-09 사용자 규칙) (verify.md)
