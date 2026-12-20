# 기록 — theme-ai-illustration-backgrounds

## 요청

- 2026-12-19 16:41 대시보드 피드백(lite/office-touch-text-select 에 남김): 「지금 이 설명 영상의 배경 그림이 너무 좋다. (아마 그려넣은듯한 일러스트) 이 ai로 그려넣은 이미지도 테마에서 선택할 수 있게해줘.」 — 영상 https://youtu.be/9bAs1V7xc2I (office-touch 구현 설명)
- 오케스트레이터가 새 change 로 옮김(17:31). office-touch-text-select 의 record.md 에 「피드백(일러스트 배경) → 새 change `lite/theme-ai-illustration-backgrounds` 로 옮김」을 남기고 검수 요청을 다시 걸었다(커밋 `5f029ada`, PR #310 — 그 기능 자체는 피드백 대상이 아님).

## 그 그림은 무엇이었나

- 영상 두 편(구현 설명 9bAs1V7xc2I · 데모 GaQJ5OPsPHE, 일부 공개)을 `yt-dlp` 로 받아 장면을 뽑아 보았다. 배경은 별이 뜬 남색 밤하늘과 두 겹의 어두운 산이다. 데모의 구석 출처는 「Night over the ridge · Jiho Kang · CC0 · Wikimedia Commons」였다.
- 출처는 지어낸 것이다. 시험의 가짜 사진 사이트(`e2e/lib/docScroll.js`, 커밋 `1cdd994c`)가 `nightPhoto(w, h)` 로 그린 SVG 를 돌려주고, 시험이 제목 · 작가 · 라이선스를 붙여 저장한 것이다(office-touch record 「대역: 배경 사진 사이트(지어낸 밤 SVG)」).
- 이미지 생성 모델의 그림이 아니다. 코딩 에이전트가 시험 코드로 쓴 SVG(그라데이션 하늘 · 격자로 놓은 별 140개 · 꺾은선 산과 곡선 산)이고, 그 위에 Lite 사진 배경의 밤 가림막이 덮였다. 이 저장소의 코드이므로 라이선스는 Lite 와 같다. 외부 약관 · 비용이 없다.
- 그래서 그림을 새로 **생성하지 않았다**. 그 그림을 「능선」의 밤 그림으로 옮기고(별만 0.79 → 0.55 로 흐리게 — 4.5:1), 같은 방식으로 낮 그림과 세 쌍(바다 · 숲 · 도시)을 코드로 그렸다. 붓 그림 같은 AI 래스터 그림을 원하면 쓸 방법 · 비용 · 라이선스를 design.md 7절에 정리했다(사용자 승인 필요).

## 고친 것

- `src/sky/illustrations.js`(새로): 일러스트 네 쌍(낮 · 밤), 크기별 그리기(넓은 창 1920×1280 · 세로 1080×1920 · 칸 184×124), 창의 색, 가림막의 가장 옅은 값.
- 서버: `server/lib/background/illustrations.js`(새로 — 이름 목록), `prefs.js`(cleanArt · artPrefOf · activeArt), `routes/background.js`(`PUT {illustration}`, `GET` 의 `illustration`). 새 SQL 없음(`pro_profile.background` 그대로).
- 화면: `stores/background.js`(art · pickArt), `sky/PhotoBackdrop.vue`(그림 층 — 가림막 · 하늘 숨김 · 테마 · 창 모양), `appWindow.js`(창의 색), `components/IllustrationTiles.vue`(새로), `BackgroundPicker.vue`(Home 「일러스트」 줄), `SettingsSheet.vue`(시스템 설정 › 테마 아래 「배경 일러스트」 · 「하늘로」, 테마 설명), `BackgroundAdmin.vue`(스위치 설명), `src/i18n/ko-en.json`.

## 시험

- 단위 `server/test/backgroundArt.test.js` U-ART-01~07 **7/7**, `backgroundArtStore.test.js` U-ART-11~14 **4/4**, 통합 `background.integration.test.js` **6/6**(I-ART-01 포함 — 모르는 이름 · 색이나 사진과 함께 온 요청은 400). 이웃 단위(배경 · 단색 · 창의 색 · 하늘 프레임 · 사전 · 위 막대) 105/105.
- 처음 쓴 그림을 시험이 고치게 한 것: 영상의 별을 그대로 쓰면 가림막을 지나도 글자와 3.0:1(U-ART-02 실패) → 별의 불투명도 상한 0.55. 숲의 반딧불이 서로 겹칠 수 있어 두 겹이면 4.19:1 → 격자 칸마다 하나(겹치지 않음) · 달을 조금 어둡게.
- 화면 `e2e/tests/feature/illustration-background.spec.js` F-ART-01~08 **8/8** — 자기 스택(이 작업 트리 BFF · Vite, 사진 사이트는 부르지 않음). 배경의 모든 화소의 가장 낮은 대비: 밤 능선 5.16 · 낮 바다 9.60 · 밤 숲(설정) 6.74 · 휴대폰 밤 도시 6.73 · 자동 숲 낮 8.46 / 밤 6.63.
- 회귀 `daily-background.spec.js` F-BG-01~15 **15/15** — 이 작업 트리 코드로 띄운 자기 스택(가짜 Commons 59971). 다시 찍힌 f-bg 사진은 커밋하지 않았다(되돌림).
- 사진 · 출력: `openspec/specs/daily-background/e2e/results/f-art-*.png` · `unit-art.txt` · `e2e-art.txt`, 설명은 그 폴더의 README 「일러스트」.

## 독립 검증(spec-check) 반영

- 1차(18:07) 고칠 것 1 — design.md 를 스키마 꼴(ADR 머리말 · Context · Goals/Non-Goals · Decisions · classDiagram · sequenceDiagram 의 alt · 「배포 변화 없음」 · Risks/Trade-offs · 결과)로 다시 씀. Mermaid 11 로 세 그림을 그려 확인.
- 경고 반영: proposal 에 조사 결과, 스펙에 「다른 판의 앱이 저장한 이름」 · 「색이나 사진과 함께 온 요청 400」(코드도 그렇게 고침 — I-ART-01) · 움직임 줄이기 · 하늘 숨기기 · 데스크톱 앱 끌기 띠 상호 참조 · 영어 화면 · 돌리기 시나리오, 스펙에서 내부 테이블 이름 · 영상 주소를 뺌, `installed-app-window` 「창의 색」을 MODIFIED 로, design 에서 운영 키 상태 문장을 뺌. 그림 코드 두 벌(시험 · 앱)은 U-ART-04 로 견주는 것으로 둠(Risks).

## 환경 메모

- 공용 `pgpt-pro/server/node_modules` 에 `word-extractor` · `utif` · `@xterm/headless` 가 없어 BFF 가 뜨지 않는다. 시험 동안 작업 트리의 `server/node_modules` 링크를 `process-gpt-lite-mailatt/server/node_modules` 로 잠깐 바꿨고, 커밋 전에 되돌렸다(공용에는 설치하지 않음). 루트 `node_modules` 는 `process-gpt-lite-videos` 것, `e2e/node_modules` 는 `process-gpt-lite` 것을 가리킴(커밋 안 됨).
- 회귀(`daily-background.spec.js`)는 기본 대상이 공용 개발 스택(:5180 → :8787)이라, 이 작업 트리의 `startStack` 으로 띄운 스택에 `PGPT_URL` · `API_URL` 을 맞춰 돌렸다.
- 검증 · 2026-12-19 18:07 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 18:14 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-19 18:19 · 단계 A+B · 통과 (verify.md)

## 영상

- 데모: https://youtu.be/2qUNQwMqm3E · 1:36 · 일부 공개 — 실제 Lite 화면(이 작업 트리 96441b96 을 `vite build` 해 `vite preview` 로 고정 · 자기 BFF). PC 1280(Home 「일러스트」 줄 → 능선 · 바다 · 숲 · 도시 → 설정 › 시스템 설정 › 테마 아래 → 낮 테마 → 자동 + 「하늘 미리보기」 12시 · 21시 → 「하늘로」)과 휴대폰 390(같은 계정 · 세로 그림 · 손가락으로 능선)을 16:9 안에. 나레이션은 로컬 Qwen3-TTS(안치윤 복제), 글은 codex astra 로 다듬음. 대역: 사진 띠의 사진 사이트(가짜 Wikimedia Commons, 지어낸 풍경 · 작가) — 나레이션 첫 절 · 설명에 밝힘. 모델 없음. 원본 `pgpt-pro/demo/product/theme-ai-illustration-demo-ko/`
- 구현 설명: https://youtu.be/tDL8lnSaTP8 · 3:16 · 일부 공개 — 무엇을 원했나(슬라이드) → 그 그림은 무엇이었나(데모 장면과 시험 코드 원본) → 네 쌍 → 구성도 → 흐름 · WCAG AA → 새로 정한 것 · 독립 검토에서 고친 것 → 실제 화면(시험 사진) → 시험 → 남은 결정(AI 래스터 그림) → 맺음. 원본 `pgpt-pro/demo/explain/`(`scripts/theme-ai-illustration-ko.json` · `diagrams/theme-ai-illustration-ko-*.html`)
- 장면 사진: `openspec/specs/daily-background/e2e/results/theme-ai-illustration-demo-ko-frame-01~05.webp`
- 녹화에서 고친 것(제품 코드 아님): 설정 목록의 스크롤이 시스템 설정 화면에 남아 테마 칸이 화면 밖에 있었음 → 녹화 스크립트가 제목으로 올림. 녹화 중 `page.screenshot` 이 Playwright 영상에 크기가 다른 프레임을 끼워 넣음 → 녹화 중에는 찍지 않고 최종본에서 뽑음.
- 제작 파일 삭제 · 2026-12-19 18:46 · 26곳 · 127MB(데모 폴더 · 설명 영상 그림 7 · 원본 그림 · 나레이션 · 미리 보기 · 완성본 4 · 대본, 녹화용 빌드 2 · 받은 영상 · 업로드 사본 · 작업 스크립트)

## 검수 요청

- 검수 요청 · 2026-12-19 18:46
