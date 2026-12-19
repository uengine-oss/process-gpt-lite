# 기록 — chat-link-contrast-dark

## 요청

- 2026-12-19 23:01 대시보드 · 결함 수정 · PO 요청: 「링크 글씨가 거의안보인다」
- 첨부 휴대폰 화면 `request/Screenshot_20261219_225801_Chrome.jpg`(22:58 · 밤 테마 · 밤하늘 사진 배경 · 프로젝트 채팅). 공개 저장소라 오른쪽 위 프로필 사진은 흐리게 가린 사본을 올렸다.

## 원인

- 답 표 안의 링크(「RDF 1.1 Primer」 · 「OWL 2 Primer」 …)가 브라우저 기본 링크 색 `#0000ee` 로 그려졌다. `src/safeMarkdown.js` 는 속성을 지우고(옳음 — 보안 경계), 답 말풍선(`Message.vue` `.md`)과 앱 전체(`base.css`)에는 링크 규칙이 없었다.
- Markdown 을 그리는 곳 14곳 가운데 링크 색을 정한 곳은 `LocalConversation.vue`(`--color-info`) 하나뿐이었다. 나머지 13곳이 같은 원인이다. 흰 종이(문서 미리 보기)는 기본 파랑이 우연히 읽혔다. 작업실의 어두운 보기에서는 같은 결함이 있었다(`#0000ee` 와 `#1b1d24`, 약 2.2:1).
- 고치기 전 코드(origin/main 184b744a)로 같은 화면을 띄워 실제 화소를 쟀다. 밤 테마 · 밤하늘 사진 · 휴대폰에서 1.15~1.18:1, 밤 테마의 모든 배경에서 1.00~1.86:1(눈밭 사진이 1.00), 방문한 링크 `#551a8b` 는 1.01:1 이었다.

## 고친 것

- `src/styles/base.css`: 링크 토큰 두 가족을 둔다. 어두운 면은 `#C2E1FF` · 방문 `#F0D4FF` · 올림 `#E3F1FF`, 밝은 면은 `#093E96` · 방문 `#5B2A91` · 올림 `#062F75` 다. 테마가 자기 가족을 `--link` · `--link-visited` · `--link-hover` 로 잇는다. 여기에 특이성 0 인 전역 규칙(`:where(a:any-link)` · `:where(a:visited)` · 마우스 올림 밑줄 2px · 키보드 포커스 2px 테두리)을 더했다.
- `src/components/files/FileView.vue`: 흰 종이는 밝은 가족을, `.dark` 는 어두운 가족을 쓴다. `src/components/CraftLiveOverlay.vue`: 어두운 답 상자는 어두운 가족을 쓴다.
- `src/components/LocalConversation.vue`: 따로 칠한 `--color-info` 를 지우고, 방문 · 올림 · 포커스까지 전역 규칙을 따르게 했다.
- 템플릿에 직접 쓴 `<a>` 51개는 모두 제 색이 있거나 `inherit` 다(전수 확인). 따라서 바뀌지 않는다. 서버 · DB · 설정은 바뀌지 않는다.

## 시험

- 단위 `server/test/linkColors.test.js` LCD-U01~06: 고치기 전 **0/6** → 고친 뒤 **6/6**. 확인한 것은 토큰, 모든 유리 · 안쪽 면 · 배경(사진 · 일러스트 4,096색 × 가림막, 단색 베일, 하늘 팔레트)에서 4.5:1, 방문 · 올림, 규칙 · 순서, 고정 색 면의 가족, Markdown 화면이 링크 색을 따로 칠하지 않는지다. 이웃 단위(배경 · 단색 · 일러스트 · 창의 색 · 하늘 프레임 · 터미널 색 · 파일 묶음)와 함께 돌려 **63/63**.
- 화면 `e2e/tests/feature/chat-link-contrast.spec.js` F-CLC-01~05 **5/5**. 이 작업 트리 BFF 와 Vite 를 자기 스택으로 띄웠다. 링크마다 실제 화소의 잉크와 가장 나쁜 배경 화소를 견줬다.
  - F-CLC-01 휴대폰 · 밤 · 밤하늘 사진: 답 표 · 목록 7.97(가장 나쁜 「예제 모음」) · 문서 카드 6.89
  - F-CLC-02 PC: 낮 9.73 · 밤 7.97
  - F-CLC-03 사진 둘 · 일러스트 넷 · 하늘 × 낮 · 밤: 가장 어려운 밤 테마 눈밭 사진 6.84, 나머지 8.21~12.92(밤) · 9.56~9.79(낮)
  - F-CLC-04 방문(밤 `#f0d4ff` 8.24 · 낮 `#5b2a91` 9.53), 올림(낮 `#062f75` 12.46 · 밑줄 2px), 포커스 테두리(밤 8.19 · 낮 9.73, 기준 3:1)
  - F-CLC-05 흰 종이 문서 미리 보기(밤 테마): `#093e96` 9.81
- 고치기 전 작업 트리(origin/main, `git worktree` 사본)에서 같은 시험을 `CLC_BEFORE=1` 로 돌렸다. F-CLC-01~04 는 실패하고 F-CLC-05 는 통과했다(흰 종이 위 `#0000ee` 9.4:1). 사진은 `clc-00-before-*` 다.
- 회귀 `e2e/tests/feature/safe-html.spec.js` F-SH **6/6**. F-SH-06 은 이 맥에 nginx:1.27-alpine 이미지가 없어 건너뛰었다(이 change 와 무관). 다시 찍힌 f-sh 사진은 임시 폴더에 두어 커밋하지 않았다.
- 사진 · 출력은 `openspec/specs/markdown-rendering/e2e/results/clc-*.png` · `clc-unit.txt` · `clc-e2e.txt` · `clc-e2e-before.txt` · `clc-metrics.json` · `clc-00-before-metrics.json` 에 있다. 설명은 그 폴더 README 의 「링크 글씨의 색」 절에 있다.
- 시험하지 않은 것: 실제 안드로이드 기기 · 데스크톱 앱(같은 번들이라 CSS 는 같다), Shadow DOM(A2UI 단계 화면) · 틀(iframe — 이음오피스 · 패널 앱) 안의 링크(전역 규칙이 닿지 않는다 — 범위 밖).

## 시험 중 알게 된 것

- 방문한 링크는 Playwright 의 보통 컨텍스트(메모리 프로필)에서는 새 탭으로 열든 같은 탭에서 열든 `:visited` 로 칠해지지 않는다. 디스크에 프로필을 둔 브라우저(`launchPersistentContext` · `channel: 'chromium'`)에서만 칠해진다. F-CLC-04 는 그렇게 띄우고, 링크를 앱 화면에서 직접 눌러 연다.

## 독립 검증(spec-check) 반영

- 1차(00:01) 고칠 것 2. ① daily-background 의 「유리 패널의 글은 7:1 이상」과 기준이 다르다 → 스펙 델타에 링크 글씨 예외(4.5:1 · 까닭)를 밝혔다. ② proposal 에 요청자 실명과 외부 드라이브 주소가 있다 → 「PO」와 저장소 안 `request/` 경로로 바꿨다. 경고도 반영했다. LCD-U06 시나리오를 관찰할 수 있는 꼴로 바꿨고(「같은 면이면 같은 링크 색」), 틀 · Shadow DOM 제외, 적용 범위(색이 정해지지 않은 앱의 모든 링크), design 의 「배포 변화 없음」 · 결정 기록 줄, LCD-U06 이 `.md a` · `.mdv a` 꼴도 잡도록 시험을 넓혔다.
- 2차(00:04) 고칠 것 1. 같은 글자에 두 스펙이 다른 기준을 두지 않도록 daily-background 「단색 위의 글은 …」 · 「일러스트는 테마의 그림으로 보이고 …」를 MODIFIED 델타로 옮기고, 그 안의 「유리 패널의 글 7:1」에 링크 글씨 예외를 적었다.
- 3차(00:07) 통과.

## 환경 메모

- 공용 `pgpt-pro/server/node_modules` 에 `word-extractor` · `@xterm/headless` 가 없어 BFF 가 뜨지 않았다. 시험 · 녹화 때만 `NODE_PATH=/Users/uengine/uengine-platform/process-gpt-lite-mailatt/server/node_modules` 로 찾게 했다(공용에는 설치하지 않음, 커밋되는 것 없음).
- 루트 `node_modules` 는 `process-gpt-lite-tiff` 것, `e2e/node_modules` 는 `pgpt-pro/e2e` 것을 가리키는 임시 링크다(.gitignore — 커밋 안 됨).
- 검증 · 2026-12-20 00:01 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-20 00:04 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-20 00:07 · 단계 A+B · 통과 (verify.md)

## 영상

- 데모: https://youtu.be/fTFknmw09MA · 1:23 · 일부 공개 — 실제 Lite 화면이다. 이 작업 트리(d857f7f2)를 `vite build` 해 `vite preview` 로 고정하고, 자기 BFF(`e2e/lib/localStack.js`)를 붙였다. 「고치기 전」 장면만 origin/main(184b744a)을 같은 방법으로 빌드해 같은 BFF 앞에 띄웠다. 장면 순서는 휴대폰 390 고치기 전 → 고친 뒤(표 · 문서 카드) → PC 1280 밤(마우스 올림 · 키보드 포커스) → 낮 테마 → 일러스트 능선(밤) · 바다(낮) · 눈밭 사진(밤) → 흰 종이 문서 미리 보기(밤 테마)다. 휴대폰은 16:9 안에 세로 화면을 그대로 넣었다. 나레이션은 로컬 Qwen3-TTS(안치윤 복제)로 만들었고, 글은 codex astra 로 다듬었다. 대역: 배경 사진(시험이 그린 밤하늘 · 눈밭 SVG 를 사진 주소에 대신 돌려줌)과 답 · 문서 카드(DB 에 바로 넣음 — 모델 없음). 나레이션 첫 절과 설명에 이를 밝혔다. 모델이 없어 오른쪽 「문서 카드」 안내가 「카드를 만들지 못했어요」로 떠서 그 줄은 가렸다. 원본은 `pgpt-pro/demo/product/chat-link-contrast-demo-ko/` 다.
- 구현 설명: https://youtu.be/snup20R7wTs · 3:12 · 일부 공개 — 무엇이 문제였나(슬라이드) → 고치기 전 화면(시험 사진) → 원인 → 구성도(두 가족 · 전역 규칙 · 고정 색 면) → 계산(겹치는 순서 · 후보 표) → 새로 정한 것 · 고르지 않은 안 → 고친 뒤 · 배경 7종 · 방문 · 포커스 · 흰 종이(시험 사진) → 시험 → 시험하지 않은 것 → 맺음. 원본은 `pgpt-pro/demo/explain/`(`scripts/chat-link-contrast-ko.json` · `diagrams/chat-link-contrast-ko-*.html`) 다.
- 장면 사진: `openspec/specs/markdown-rendering/e2e/results/chat-link-contrast-demo-ko-frame-01~06.webp`
- 녹화에서 찾은 결함: 없음. 녹화 스크립트의 결과 기록에서 `before` 세션 이름과 기록 키가 겹쳐, 고치기 전 커밋 줄이 세션 결과로 덮였다(제품 코드와 무관, 커밋은 위에 적음).
- 제작 파일 삭제 · 2026-12-20 00:21 · 22곳 · 약 84MB(데모 폴더 · 설명 영상 그림 2 · 원본 그림 6 · 나레이션 · 미리 보기 · 완성본 4 · 대본, 업로드 사본 · 녹화용 빌드 · 나레이션 작업 폴더 · 회귀 사진 사본 · 방문 링크 실험 폴더, 고치기 전 작업 트리(git worktree remove))

## 검수 요청

- 검수 요청 · 2026-12-20 00:21
