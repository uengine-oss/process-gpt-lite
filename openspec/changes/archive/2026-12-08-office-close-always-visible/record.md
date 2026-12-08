# 기록 — office-close-always-visible

태블릿에서 채팅 옆에 연 문서 창의 머리줄에 닫기(×) 단추와 파일 이름이 보이지 않던 결함.

- PR: https://github.com/uengine-oss/process-gpt-lite/pull/239 (feat/office-close-always-visible, 병합 전)
- main 합침: 2026-12-08 origin/main 003ea2b7(#237 open-doc-apply-in-office 병합)을 이 가지에 merge(a325d4e6). 충돌은 `e2e/README.md` 끝(§142 · §144)뿐이었다. #237은 머리줄에 단추 · 배지를 더하지 않아 줄이는 순서는 그대로이고, 합친 뒤 F-OAP-02가 대화 배지의 글을 그대로 견주다 실패해(아래 「합친 뒤」) 짧은 글을 `data-short`로 옮겼다.
- 요청: 2026-12-08 10:40 채팅 「닫기 버튼이 없다.」(태블릿 화면 사진). 자세한 내용은 `proposal.md`.
- 원인: 머리줄(`.bar`)의 단추와 배지가 모두 `flex: none`이고 문서 창(`.oef`)은 `overflow: hidden`이었다. 폭이 줄어드는 칸은 이름(`min-width: 0`)뿐이었고, 폭 규칙은 고정된 `@container` 구간(520 · 640 · 800 · 960 · 1000)뿐이었다. 칸의 너비 합이 창보다 커지면 이름 폭이 0이 되고 맨 끝의 닫기가 창 밖으로 밀려 잘렸다. 사용자 화면의 조합(PDF · 「연결 끊김」 · 「대화와 연결됨 · 새 판으로 고쳐요」 · 글자가 붙은 최대화 · 전체 화면)이 640~960 구간에서 함께 나오면 넘친다. ArtCraft 창(`CraftEditorFrame.vue`)에도 같은 결함이 있었다. 자세한 내용은 `design.md` Context.
- 고침: 각 칸의 표시 형태별 너비를 재고(`src/useBarFit.js`), 순수 함수 `fitBar`(`src/barFit.js`)가 덜 중요한 것부터 줄인다. 줄이는 순서: 장식 숨김 → 배지 짧은 글 → 대화 배지 점 → 단추 글자 떼기 → 「더 보기(⋯)」로 접기 → 저장 배지 점. 닫기와 ⋯는 머리줄 끝에 붙는다(sticky). 브리프의 차례와 다른 점(저장 배지 점을 맨 뒤로)은 `design.md` 결정 2에 있다.

## 시험

| 시험 | 결과 |
|---|---|
| 단위 `server/test/barFit.test.js` BF-U-01~09 | 9/9. BF-U-02는 사용자 화면(태블릿 1000 · 창 안쪽 약 646px)에서 잰 실제 너비로, 고치기 전처럼 모두 그대로 두면 칸 합이 머리줄보다 넓고, 고친 뒤에는 저장 배지 짧은 글 · 대화 배지 점 · 리본 아이콘으로 맞는 것을 확인한다 |
| Playwright `e2e/tests/feature/office-close-always-visible.spec.js` F-OC-01~09 (2026-12-08) | 9/9. 자기 스택(BFF · Vite 빈 포트, 개발 DB). F-OC-01은 실제 이음오피스 PDF 편집기와 연결을 끊는 시험용 중계를 쓰고, 나머지는 같은 postMessage를 보내는 시험용 편집기 페이지를 쓴다. 폭 360 · 390 · 520 · 650 · 768 · 1000 · 1280 · 1600마다 닫기 상자가 머리줄 · 화면 안에 있는지, 가운데를 누르면 닫기가 눌리는지, 이름 폭 > 0, 머리줄 넘침 없음, 줄인 순서를 확인한다 |
| 관련 기존 시험 | `file-download.spec.js` F-FD-01~11 11/11 · `chat-doc-save.spec.js` F-CS-01 · 02 · 05~08 6/6(휴대폰 390에서 「저장 안 됨」 글 포함). 처음에는 닫기에 붙인 `data-testid` 때문에 F-FD-01(머리줄 단추 순서)이 실패해, 닫기는 `data-fit-close`로만 찾게 고쳤다 |
| `npx vite build` · 사전 단위 시험(`i18n-dictionary`) 3/3 | 통과 |
| `openspec validate office-close-always-visible` · Mermaid(`check_mermaid.mjs`) 2/2 | 통과 |
| 합친 뒤(main 003ea2b7) | 처음 실행: F-OC 9/9 · F-FD 11/11 통과, F-OAP-02가 `toHaveText('대화와 연결됨 · 새 판으로 고쳐요')`에 「대화와 연결됨 · 새 판으로 고쳐요새 판으로」를 받아 실패(대화 배지에 새로 단 `.t-short` 칸의 글이 textContent에 섞임), F-CS-01은 TXT 편집기가 90초 안에 뜨지 않아 실패. 고침: 새로 단 짧은 글(대화 연결 · 다시 연결 · 연결 안 됨 · ArtCraft 두 배지)을 `data-short` 속성 + `::after`로 옮기고, `src/i18n/translate.js`가 번역하는 속성에 `data-short`를 더함 · F-OC-01 · 09에 「배지 글은 긴 글 그대로」 검사 추가. 다시 실행: F-OC-01~09 9/9 · F-OAP-01~03 3/3 · F-FD-01~11 11/11 · F-CS-01 · 02 · 05~08 6/6 · BF-U 9/9 · 사전 3/3 · `vite build` 통과 |
| 배지 글을 그대로 견주는 다른 시험(`open-doc-live-edit.spec.js`) | 배지 검사 세 곳(F-OA-11 「대화와 연결됨」 · F-OA-16 「대화와 연결됨 · 새 판으로 고쳐요」 · F-OA-13 「대화와 연결됨」)은 모두 통과(F-OA-16 전체 통과). F-OA-11은 그 뒤 에이전트의 `office_live_read` 결과를 30초 안에 받지 못해, F-OA-13은 엑셀 편집기의 통합 문서가 열리지 않아(`timed out: workbook`) 실패했다 — 둘 다 머리줄 검사 다음, 편집기 · 오피스 호스트 쪽 단계다. main에서 같은 시험을 돌려 비교하지는 않았다 |
| 고치기 전 코드(base 426d0eb1로 빌드한 화면, 태블릿 1000 · 같은 배지) | 닫기 상자 976~1006이 창 316~984 밖, 이름 폭 0(데모 녹화 `before` 측정). 고친 뒤: 닫기 946~976 · 이름 100px · 넘침 없음 |

화면 사진(직접 열어 확인): `openspec/specs/office-live-edit/e2e/results/`

- `oc01-tablet-1000-pdf-gone-later.png` — 사용자 상황 그대로(실제 이음오피스 PDF 편집기 · 연결 끊김)
- `oc02-pc-1280-pdf-gone-later.png` · `oc02-tablet-1000-pdf-gone-later.png` · `oc02-phone-390-pdf-gone-later.png`
- `oc03-pc-1600-docx-saving.png` · `oc07-phone-390-more-menu.png`(⋯ 메뉴) · `oc08-dark-tablet-1000-pdf.png` · `oc08-dark-phone-390-pdf.png` · `oc09-craft-768-live-unsaved.png`
- 폭 · 조합별로 측정한 표시 형태: `oc-forms.json`

## 영상

- 데모: https://youtu.be/rfCE2_oJtsc (1:13, 일부 공개). 가로 태블릿(1000)에서 영업 담당 윤가람이 가나정밀 납품 공문 PDF를 연다. 고치기 전 코드(base로 빌드한 화면)에서는 「연결 끊김」이 뜨면 닫기와 이름이 사라지고, 고친 뒤에는 닫기 · 이름 · 「연결 끊김」이 남으며 닫기를 누르면 닫힌다. 이어서 세로 태블릿(768)과 휴대폰(360)에서 「더 보기(⋯)」 메뉴를 열고, 바깥을 눌러 닫고, 「리본 펴기」를 고른 뒤 닫는다.
- 구현 설명: https://youtu.be/cVtYs-EhpME (3:10, 일부 공개). 문제(사용자 화면 재현) → 원인 → 구성(측정 · 판단) → 줄이는 순서 → 폭별 결과 → ⋯ 메뉴 → 새로 정한 것 · 브리프와 달라진 것 → 실제 화면(F-OC 사진) → 시험.
- 데모는 main을 합치기 전 이 가지의 코드(3d935cd8과 같은 내용)로 녹화했다. 그 뒤 바뀐 것은 새 짧은 글을 `data-short`로 옮긴 것뿐이고, 화면에 보이는 글과 모양은 같다(F-OC 사진 다시 확인).
- 원본 폴더: `pgpt-pro/demo/product/office-close-demo-ko/` · `pgpt-pro/demo/explain/`(slug `office-close-ko`) · `pgpt-pro/demo/product/office-close-explain-ko/`
- 스펙 증거: `openspec/specs/office-live-edit/e2e/results/office-close-demo-ko-frame-01~04.webp`
- 녹화 중 발견한 제품 결함: 없음. 첫 녹화에서는 휴대폰 390에서 리본 단추가 ⋯ 안에 없어(아이콘으로 남음) 대본에 있는 「리본 펴기」 항목을 찾지 못했다. 이는 정상 동작이라 휴대폰 폭을 360으로 바꿔 다시 녹화했다.

## 무엇이 실제였나

- 실제: 이 브랜치의 화면 · BFF, 개발 DB, 이음오피스 오피스 호스트와 PDF 편집기(F-OC-01 · 데모), Playwright Chromium(터치 에뮬레이션).
- 대역: 편집기 연결이 끊기는 장면(화면과 편집기 호스트 사이의 시험용 중계를 끊음), F-OC-02~09의 편집기(같은 postMessage를 보내는 시험용 페이지), F-OC-09의 CADCraft(설정만 켠 시험용 페이지). 사람 · 회사(윤가람 · 가나정밀)는 지어낸 것이다.

## 사람이 확인할 것

- 실제 태블릿(가로 화면, 채팅 옆 PDF)에서 닫기와 이름이 보이고, 닫기를 누르면 닫히는지.
- 저장 배지를 단추 글자보다 늦게 점으로 줄인 순서(브리프의 순서와 다름 — `design.md` 결정 2)가 맞는지.
- 영문 화면에서 폭별 머리줄 모양(같은 규칙이 적용되지만 화면 시험은 한국어로만 했다).

## 검수 요청

- 검수 요청 · 2026-12-08 11:55
