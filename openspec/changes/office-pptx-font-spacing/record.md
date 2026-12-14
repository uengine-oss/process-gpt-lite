# 기록 — office-pptx-font-spacing

2026-12-15. Lite의 office-host 포인터를 e7d376f에서 094f8bc로 변경했다. 호스트는 fix/office-pptx-font-spacing 브랜치에 있다. 이음오피스 포크 f56f06f는 그대로다. 두 저장소 모두 로컬에서만 변경했다.

## 시험

원본 녹화에 나온 문구로 [시험 문서](evidence/font-runs.pptx)를 만들었다. 위에서부터 Gmarket Sans 굵게, Pretendard 보통체, Calibri 보통체로 같은 제목을 각각 다섯 구간으로 나눴다. macOS에서 호스트의 슬라이드 글꼴 검색을 Linux 조건으로 맞춘 뒤 실제 슬라이드 화면을 열었다.

- [수정 전 Chrome](evidence/before.png)에서 첫 줄 AX와 School의 글자가 겹쳤다. [수정 후 Chrome](evidence/after.png)에서는 단어 간격이 보였다. AX의 너비가 51.92px에서 67.36px로 바뀌었다.
- [Electron 43.7.6의 iframe](evidence/electron.png)에서 Pretendard 400 및 700 로드를 확인했다. Canvas로 잰 48px 굵은 AX와 호스트가 배정한 너비는 모두 67.359375px이었다.
- office-host에서 `node host/build.mjs`로 8개 편집기의 호스트와 프리로드를 빌드했고 `EDITORS=slides node host/build-web.mjs`로 슬라이드 화면을 빌드했다. `node --test host/*.test.mjs` 35건 통과. 새 테스트는 글꼴 파일 데이터, 서체와 굵기에 따른 너비, 한국어와 영문 대체 글꼴을 검사한다.
- Lite에서 `openspec validate office-pptx-font-spacing --strict` 통과.

## 남은 확인

원본 PPTX와 설치된 Lite 제품 전체, 운영 Linux 이미지는 직접 시험하지 않았다. 생성한 시험 문서와 독립 Electron 창에서 확인한 결과다. 배포 전 호스트 커밋을 먼저 원격에서 사용할 수 있게 해야 한다. Gmarket Sans 자체를 추가하지 않았으므로 설치된 컴퓨터와 글자 모양은 다를 수 있다.
- 검증 · 2026-12-15 06:01 · 단계 A+B · 고칠 것 2 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-15 06:04 · 단계 A+B · 고칠 것 0 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)

## 검증 의견 반영

- 제안에 이미 포함된 대체 규칙을 적용한다. 원본이 없을 때 기존 OFL 글꼴인 Pretendard로 단어 겹침을 해결하고 원본을 보존한다. 원본 서체의 재배포와 문서 변경은 범위 밖이다.
- 원본 캡처와 비공개 요청 정보는 로컬에서만 보존했다. Git에 포함된 자료는 생성한 시험 문서와 시험 결과다.
- Mermaid 두 그림을 파싱했고 템플릿 폴더가 없을 때 AX의 추정 폭 51.9168px을 확인했다.
- 검증 · 2026-12-15 06:05 · 단계 A+B · 통과 (verify.md)
