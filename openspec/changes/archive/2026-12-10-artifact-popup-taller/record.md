# 기록 — artifact-popup-taller

태블릿 · PC에서 산출물 더미를 눌러 연 상자를 위로는 머리줄까지 늘리고, 그래도 모자라면 열을 늘려 스크롤 없이 모두 보이게 하는 개선이다.

- 요청: 2026-12-10 00:19 대시보드 「새 요청」(화면 녹화 22초 · 손으로 그린 영역). 자세한 내용은 `proposal.md`에 있다.
- 가지: `feat/artifact-popup-taller`
- PR: [#259](https://github.com/uengine-oss/process-gpt-lite/pull/259) (feat/artifact-popup-taller, 초안 → 검수 요청)
- 수정 사항: 태블릿 · PC(창 폭 761px 이상, 창 높이 561px 이상)에서 더미를 눌러 연 상자의 최대 높이와 열 수를 그때의 화면과 상자 자리로 계산한다(`src/artifactScope.js` `boxFit` — 잰 값은 `ArtifactStack.vue` 가 넘긴다). 아래 끝은 그대로(더미 위 92px) 두고, 위 끝은 보이는 화면의 맨 위 8px 아래까지 늘어난다(머리 탭 줄을 덮음). 4열로 다 들어가지 않으면 채팅 영역 안에서 한 열씩, 많아야 6열까지 늘린다(타일 크기 그대로). 6열로도 넘치면 넘친 만큼만 상자 안에서 스크롤하고, 「N개 · 모두 공유」 줄은 위에 붙는다(밝은 · 밤 테마에서 띠가 타일을 가림). 상자를 열 때 · 내용이 바뀔 때(DOM 변화) · 창이나 보이는 영역이 바뀔 때(`src/viewport.js` 의 `viewH` · `seen` — 상자 쪽 `resize` 리스너는 없앰) 다시 계산한다. 펼친 동안에는 더미 층을 머리줄 위(22)로 올려 손가락 · 마우스로 머리줄을 누르면 상자만 닫히고, 키보드로 고른 탭은 상자를 닫고 그 화면으로 간다. 설치한 앱 · 데스크톱 앱의 창 단추에 걸치면 그 아래 8px에서 멈추고(`src/appWindow.js` `windowButtons`), 상자와 막은 창 끌기 영역에서 뺐다(`desktop.css`). 원칙을 읽는 화면도 같은 위 끝을 쓴다. 휴대폰과 휴대폰을 옆으로 든 낮은 화면(`shortWindow`)은 그대로다.
- 판단(위임): 열은 4열로 시작해 다 들어갈 때까지, 많아야 6열 — 녹화한 기기(약 920×610)에서 21개가 다 들어가는 가장 적은 열 수가 6이다(`design.md` 결정 2). 키보드 · 화면 읽기 프로그램은 「포인터 누름만 막는다」(결정 4). 옆으로 든 휴대폰(844×390)은 범위를 넓히지 않고 그대로 둔다(결정 6 — 기존 F-SPL-07).
- 검증 · 2026-12-10 00:30 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 계획 검토로 멈춤 (verify.md)

## 측정한 상자(산출물 21개 — 고치기 전 · 후 코드에서 F-APT-01 실행)

| 화면 | 고치기 전: 높이 · 보이는 수 · 스크롤 | 고친 뒤: 높이 · 열 · 보이는 수 · 스크롤 |
|---|---|---|
| 1200×900 | 504px · 16개 · 있음 | 627px · 4열 · 21개 · 없음 |
| 1024×768 | 430px · 16개 · 있음 | 527px · 5열 · 21개 · 없음 |
| 920×610(녹화한 기기) | 342px · 12개(세 줄) · 있음 | 441px · 6열 · 21개 · 없음 |
| 834×1194 | 627px · 21개 · 없음 | 같음(4열) |
| 휴대폰 390×844 | 473px · 폭 358 · 4열 | 같음 |

수치: `openspec/specs/chat-artifacts/e2e/results/apt-00-before-01-metrics.json` · `apt-01-metrics.json`(그 밖의 시험은 `apt-0N-metrics.json`).

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/chatArtifacts.test.js` | 19/19 — APT-U-01~04 새로(높이 · 열 · 넘침 · 폴더 이름 줄 · 창 높이 · 창 단추 영역 · 보이는 영역 위 끝 · 휴대폰) |
| Playwright `e2e/tests/feature/artifact-popup-taller.spec.js` F-APT-01~10 · 04b (2026-12-10) | 10/10(4.9분, 자체 스택 — 회사 `popup-taller-ui`, 개발 DB, 모델 · 에이전트 부르지 않음). 출력: `openspec/specs/chat-artifacts/e2e/results/apt-e2e.txt` |
| 고치기 전 코드(origin/main dc8e519e를 꺼낸 작업 트리, `APT_BEFORE=1`) | F-APT-01 실패 「1200x900: before — scrolls inside」(1200 · 1024 · 920에서 16 · 16 · 12개만 보임). 나머지는 사진 · 수치만 남기고 통과(휴대폰 · 옆으로 든 휴대폰은 고친 뒤와 같은 값). 출력: `apt-00-before-e2e.txt` |
| `npx vite build` | 통과 |

사진: `openspec/specs/chat-artifacts/e2e/results/apt-*.png`(태블릿 네 크기 · 30개 · 5개 · 머리줄 덮음 · 닫힘 · 창 높이 · 파일이 더 옴 · 프로젝트 방 · 대화 하나 · PC 1280 · 1600 · Home 위 · 밤 · 휴대폰 · 원칙 · 창 단추 세 꼴 · 옆으로 든 휴대폰), 고치기 전 `apt-00-before-*.png`. 직접 열어 보았다(넘침 · 가림 · 빈 화면 없음).

시험하지 않은 것: 실제 태블릿 기기(안드로이드 Chrome · iPad Safari)의 화면 자판, 설치한 앱 · 데스크톱 앱의 실제 창 단추와 창 끌기(표시 · CSS 변수로 흉내 냄).

## 이웃 시험

| 시험 | 결과 |
|---|---|
| chat-artifacts F-AS-01~08 | 8/8 — 이 작업 트리의 스택(`PGPT_URL` · `API_URL`, 회사 `apt-as`). 출력 `openspec/specs/chat-artifacts/e2e/results/apt-neighbors-f-as.txt` |
| pile-lower-more-room F-PLR-01~07 | 7/7 |
| composer-plus-menu F-CPL-01~07 | 7/7 |
| project-panel-files-room F-PPF-01~09 | 9/9 |
| stack-plan-share-menu F-SPL-01~03 | 통과 |
| 기존 실패 | F-SPL-04 · 08(영문 · 「· 사람」 이름표 — 브리프의 기존 실패). F-SPL-05 「같은 파일의 메뉴를 다시 열면 폴더 판정을 더 묻지 않음」(≤ 1) — 고친 코드 4번 · 고치기 전 코드(origin/main dc8e519e) 2번으로 둘 다 실패. 판정 결과가 카드에 돌아오는 실시간 갱신에 기대는 단계라, 이 저녁의 개발 DB 상태(아래)에서는 재현되지 않는다. 그 뒤의 F-SPL-06 · 07 은 같은 파일에서 직렬이라 돌지 않았다 |

개발 DB: 공용 supabase-db 가 저녁 내내 몇 분마다 recovery mode 로 들어갔다(17:06 · 17:24 · 17:31 · 17:40 · 18:28 · 18:42 · 18:54 · 19:04 · 19:20~19:50). 그때 돈 시험은 BFF 의 500 · 503 · 「schema cache」로 실패해 DB 가 돌아온 뒤 다시 돌렸다(F-CPL · F-AS). Docker 는 건드리지 않았다.

## 영상

- 데모(대역 없음 — 모델 · 에이전트는 쓰지 않았고, 채팅 글과 파일 카드 21개는 DB 에 넣고 40개 장면의 19개는 화면 상태에 넣었다. Lite 서버 · 화면(고친 뒤 75699e72 빌드와 고치기 전 294e3fc4 빌드) · 개발 DB 는 실제다. 고치기 전 · 후를 같은 순서 · 같은 시간으로 따로 찍어 나란히 붙였다): https://youtu.be/I_70_0kUYP0 (0:56, 일부 공개). 녹화한 기기와 같은 태블릿 920×610 에서 산출물 21개 채팅의 더미를 누르면 왼쪽(고치기 전)은 세 줄 · 스크롤, 오른쪽(고친 뒤)은 머리 탭 줄까지 6열로 21개 모두. 고친 뒤 머리줄의 Home 단추를 누르면 상자만 닫힘. 40개가 되면 넘친 만큼만 스크롤하고 「채팅의 산출물 40개 · 모두 공유」 줄이 위에 붙음.
- 구현 설명: https://youtu.be/u53mWoi1hfQ (1:34, 일부 공개). 문제(녹화를 옮겨 그린 그림) · 원인(56% 상한) · 새 규칙과 녹화한 기기의 잰 값(4 · 5 · 6열) · 구성(바뀐 여섯 파일) · 정한 것과 독립 검토에서 고친 것 · 실제 화면(고치기 전 · 후) · 시험 · 시험하지 않은 것.
- 스펙 증거: `openspec/specs/chat-artifacts/e2e/results/popup-taller-demo-frame-01~03.webp`(01 더미를 누른 직후 — 세 줄 · 스크롤 / 6열 21개, 02 머리줄을 누른 뒤 — 고친 뒤는 채팅 그대로, 03 40개 — 넘친 만큼 스크롤 · 위에 붙은 줄)
- 데모 기록(rec/run.json): 고친 뒤 75699e72 · 고치기 전 294e3fc4 · 포트 9231(BFF) · 5631(고친 뒤 화면) · 5633(고치기 전 화면) · 고치기 전 342px · 21개 중 12개 · 스크롤, 고친 뒤 441px · 6열 · 21개 모두, Home 단추 뒤 `/chat` 그대로, 40개 위 끝 8px · 6열 · 스크롤, 페이지 오류 없음, 데모 계정 행 지움.
- 제작 파일: 두 편 모두 올리고 링크(oEmbed 200)를 확인한 뒤 지웠다(video-brief 8번 — 드라이브로 옮기지 않음). `pgpt-pro/demo/product/popup-taller-demo-ko/` · `pgpt-pro/demo/product/popup-taller-explain-ko/` · `pgpt-pro/demo/explain/` 의 `narration/popup-taller-ko/` · `preview/popup-taller-ko/` · `diagrams/popup-taller-ko-*.html` · `extra/popup-taller-ko-*.png` · `out/00-popup-taller-ko.*` · `scripts/popup-taller-ko.json`, scratch 의 화면 빌드(`apt-video`), 녹화 · 비교용 작업 트리 두 개(origin/main dc8e519e · 바탕 294e3fc4 — `git worktree remove`).
- 제작 파일 삭제 · 2026-12-10 05:13 · 11곳 · 873MB

## 승인

- 2026-12-10T00:39:54+09:00 · proposal · PO · 검토자
- 2026-12-10T00:39:54+09:00 · spec · 비즈니스 · 검토자
- 2026-12-10T00:39:54+09:00 · design · 아키텍트 · 검토자
- 검증 · 2026-12-10 01:18 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 계획 검토로 멈춤(표시 줄 이미 있음) (verify.md)
- 검증 · 2026-12-10 01:38 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-10 03:57 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-10 05:13 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-10 05:16 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-10 05:21
