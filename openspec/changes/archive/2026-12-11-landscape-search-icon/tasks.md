# 작업 — landscape-search-icon

대시보드에서 온 change 다. 스펙 델타 · design.md 초안 → spec-check → 구현 → 시험 → 스펙 · 설계를 실제에 맞춤 → spec-check → 영상 → PR · 검수 요청.

## 1. 검증 먼저

- [x] 1.1 스펙 델타(`specs/top-tabs/spec.md`) · `design.md` 초안
- [x] 1.2 `spec-check.sh` 통과

## 2. 구현(스펙 `top-tabs` 「머리줄의 검색 단추는 어느 폭에서나 같은 돋보기 단추다」)

- [x] 2.1 `src/components/SearchButton.vue`(새): 돋보기 둥근 단추 — 이름 「페이지와 메일 검색」 · 풀이 「검색」 · `app.searchOpen = true`
- [x] 2.2 `src/components/TopBar.vue`: 휴대폰 왼쪽 · 넓은 화면 오른쪽(「메시지」와 프로필 사이)에 같은 컴포넌트, `.pill-btn` 「검색」 없앰

## 3. 시험 · 회귀

- [x] 3.1 사례 JSON `server/test/landscape-search-icon-cases.json`(폭 × 언어 → 자리) · 단위 `server/test/landscapeSearchIcon.test.js`
- [x] 3.2 단위 `server/test/topBarFit.test.js`: 오른쪽 묶음 측정값을 새 값으로, 고치기 전 규칙(HTO-U-01)은 그때 값 그대로
- [x] 3.3 Playwright `e2e/tests/feature/header-search-icon.spec.js` F-LSI-01~05(자체 스택) · 화면 사진은 change 폴더 `e2e/results/` — F-LSI-05(휴대폰에서 프로젝트를 연 동안)는 검증 A1-3 으로 더함
- [x] 3.4 `e2e/tests/feature/header-tabs.spec.js`: 넓은 화면 검색 단추를 새 단추로 찾게 — F-HTO-00~07 통과
- [x] 3.5 이웃 시험: header-tabs · top-tabs · search-result-jump · left-list-width · home-dock-width 34/34 · 스모크 screens 15/15(자체 개발 스택)
- [x] 3.6 `e2e/README.md` 카탈로그 절

## 4. 마무리

- [x] 4.1 스펙 델타 · design.md 를 실제에 맞춤 → spec-check 다시
- [ ] 4.2 영상 두 편(데모 · 구현 설명) → record.md 「영상」
- [ ] 4.3 CHANGELOG · 커밋 · push · PR · review-request
