# 기록 — office-pptx-font-spacing

2026-12-15. Lite의 office-host 포인터를 e7d376f에서 094f8bc로 변경했다. 호스트는 fix/office-pptx-font-spacing 브랜치에 있다. 이음오피스 포크 f56f06f는 그대로다. 호스트 변경은 [office-host PR #7](https://github.com/uengine-oss/process-gpt-office-host/pull/7)에서 검수한다.

## 시험

원본 녹화에 나온 문구로 [시험 문서](evidence/font-runs.pptx)를 만들었다. 위에서부터 Gmarket Sans 굵게, Pretendard 보통체, Calibri 보통체로 같은 제목을 각각 다섯 구간으로 나눴다. macOS에서 호스트의 슬라이드 글꼴 검색을 Linux 조건으로 맞춘 뒤 실제 슬라이드 화면을 열었다.

- [수정 전 Chrome](evidence/before.png)에서 첫 줄 AX와 School의 글자가 겹쳤다. [수정 후 Chrome](evidence/after.png)에서는 단어 간격이 보였다. AX의 너비가 51.92px에서 67.36px로 바뀌었다.
- [Electron 43.7.6의 iframe](evidence/electron.png)에서 Pretendard 400 및 700 로드를 확인했다. Canvas로 잰 48px 굵은 AX와 호스트가 배정한 너비는 모두 67.359375px이었다.
- office-host에서 `node host/build.mjs`로 8개 편집기의 호스트와 프리로드를 빌드했고 `EDITORS=slides node host/build-web.mjs`로 슬라이드 화면을 빌드했다. `node --test host/*.test.mjs` 35건 통과. 새 테스트는 글꼴 파일 데이터, 서체와 굵기에 따른 너비, 한국어와 영문 대체 글꼴을 검사한다.
- Lite에서 `openspec validate office-pptx-font-spacing --strict` 통과.

## 남은 확인

원본 PPTX와 설치된 Lite 제품 전체, 운영 Linux 이미지는 직접 시험하지 않았다. 생성한 시험 문서와 독립 Electron 창에서 확인한 결과다. 호스트 커밋은 전용 원격 브랜치에서 확인할 수 있다. Gmarket Sans 자체를 추가하지 않았으므로 설치된 컴퓨터와 글자 모양은 다를 수 있다.
- 검증 · 2026-12-15 06:01 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-15 06:04 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)

## 검증 의견 반영

- 제안에 이미 포함된 대체 규칙을 적용한다. 원본이 없을 때 기존 OFL 글꼴인 Pretendard로 단어 겹침을 해결하고 원본을 보존한다. 원본 서체의 재배포와 문서 변경은 범위 밖이다.
- 원본 캡처와 비공개 요청 정보는 로컬에서만 보존했다. Git에 포함된 자료는 생성한 시험 문서와 시험 결과다.
- Mermaid 두 그림을 파싱했고 템플릿 폴더가 없을 때 AX의 추정 폭 51.9168px을 확인했다.
- 검증 · 2026-12-15 06:05 · 단계 A+B · 통과 (verify.md)

## 영상 요청

- 영상 · 2026-12-15 06:20 · 만드는 중 · 실제 화면 데모와 구현 설명 영상 제작
- 영상 · 2026-12-15 09:43 · 못 만듦 · 두 편 제작 완료 · 지정 채널에 업로드 권한이 없어 일부 공개 링크 등록 보류

## 12월 15일 재현 시험

동일한 [시험 문서](evidence/font-runs.pptx)를 두 버전에서 열었다. macOS에서 글꼴 검색만 Linux 조건으로 맞췄다. 두 버전의 호스트와 프리로드 8종을 빌드하고, 수정한 슬라이드 웹 화면과 Lite의 OfficeEditorFrame을 각각 고정 빌드했다. 시험용 페이지에서 이 컴포넌트와 실제 호스트를 연결했다. 모델이나 서버 대역은 사용하지 않았다.

| Playwright 시험 | 확인 결과 |
|---|---|
| F-PPTX-01 · 수정 전 | 굵은 AX에 51.9168px를 배정해 School과 겹쳤다. [확대 화면](evidence/frames/demo-02.webp) |
| F-PPTX-02 · 수정 후 | 호스트와 캔버스 모두 67.359375px였다. [확대 화면](evidence/frames/demo-06.webp) |
| F-PPTX-03 · 어두운 테마 | 같은 폭과 Pretendard 400·700 등록을 확인했다. [화면](evidence/frames/demo-10.webp) |
| F-PPTX-04 · 390px | 글꼴과 폭은 일치했다. 단독 호스트에서는 패널이 본문을 가려 아래 Lite 프레임에서 표시를 다시 확인했다. |
| F-PPTX-05~07 · Lite 프레임 | [휴대폰 390×844](evidence/lite-phone.png), [PC 1280×720](evidence/lite-desktop.png), [어두운 테마](evidence/lite-dark.png)에서 글꼴 동기화가 끝나고 세 줄이 모두 보였다. |

호스트 시험 35건과 화면 시험 7건이 통과했다. 첫 프레임 시험은 미리보기 서버가 `Error: The directory "dist" does not exist. Did you build your project?`로 기동하지 못했다. 빌드와 같은 출력 폴더를 지정하고 세 화면을 다시 확인했다. OpenSpec 엄격 검증을 통과했고 기존 검증의 문서 지문도 일치했다.

설치된 Lite 전체와 운영 Linux 이미지, 사용자 원본, 저장 후 서체 이름과 중간 굵기별 결과는 이번에 확인하지 않았다.

## 영상

- 데모: https://youtu.be/arbOxw8xvzY (1분 52초) · 실제 시험 문서에서 굵은 제목과 보통체를 비교했다.
- 구현 설명: https://youtu.be/kXG-0Cb02_Y (2분 22초) · 글꼴 선택과 화면에 그리는 과정, 시험 결과와 한계를 설명한다.
- 두 편 모두 한국어 나레이션과 자막을 넣었다. 지정 채널에 일부 공개로 올리고 두 영상 ID를 확인했다.
- 원본 폴더: `pgpt-pro/demo/product/office-pptx-font-spacing-demo-ko/` · `pgpt-pro/demo/explain/` (slug `office-pptx-font-spacing-ko`) · `pgpt-pro/demo/product/office-pptx-font-spacing-explain-ko/`
- 제작 파일 남김 · 2026-12-15 09:43 · 사용자 지시로 보존(삭제 승인 범위 밖)

## 검수 요청

- 검수 요청 · 2026-12-15 09:44
