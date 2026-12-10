# 작업 — artifacts-download-all

채팅으로 받은 요청이다(계획 검토 단계 없음). 스펙 델타와 design.md 초안을 먼저 쓰고 독립 검증(spec-check)을 통과한 뒤 구현했다. 끝낸 항목은 체크한다.

## 1. 확인 · 검증

- [x] 1.1 녹화(2026-12-10 10:18 휴대폰)와 받아쓴 말 확인 — 「모두 공유」 옆 · 길게 누르기 · 파일 메뉴에 내려받기 없음
- [x] 1.2 이미 있는 zip(「따로 남긴 파일」 keptZip — 스트림 · 한도 · 동시 수 · 413/409)과 파일 하나 내려받기(`file-download`) 확인, jszip 의 UTF-8 이름 표시 확인
- [x] 1.3 초안(스펙 델타 · design.md) → spec-check 4회(고칠 것 3 → 2 → 1 → 통과): 게시 없이 읽기 · 기존 이름 함수 재사용 · \p{Cf}/240바이트 · 파일 하나도 게시 없이 · 권한 확인은 cardFor 하나
- [x] 1.4 고치기 전 코드(origin/main aea5e41f)에서 F-ADA-01 · 02 · 04 실패 기록 — `openspec/specs/chat-artifacts/e2e/results/artifacts-download-all-before.txt`

## 2. 서버 (요구 「산출물을 한꺼번에 zip 하나로 내려받는다」 · 「파일 메뉴와 폴더 메뉴의 「내려받기」」)

- [x] 2.1 `POST /api/artifacts/zip` · `GET /api/artifacts/:id/raw` — 카드마다 열기와 같은 확인(cardsFor = cardFor 의 여러 개), 열 수 없는 카드는 담지도 세지도 않음, 없으면 404
- [x] 2.2 카드의 내용이 있는 곳을 게시 없이 읽기(cardSource — 프로젝트 폴더 git · 저장소 객체 · 비공개 사본 · 정리한 폴더 · 작업 공간 · 방의 저장소), 크기는 보내기 전에, 보내는 중 실패는 zip 실패
- [x] 2.3 「따로 남긴 파일」 zip 의 스트림 · 한도 · 동시 수를 공용(zipOut · zipLimits)으로 꺼내 함께 씀, 사람마다 하나(409 mine), 압축된 형식은 STORE
- [x] 2.4 zip 안 이름 — 폴더 보기와 같은 경로, file-download 이름 규칙(zipSegment), 겹침 「(2)」(distinctName 의 대소문자 선택지)
- [x] 2.5 설정 네 개를 `server/.env.example` · `install/README.md` 에 기본값과 함께

## 3. 화면

- [x] 3.1 상자 머리 「모두 공유」 옆 「모두 내려받기」 · 진행(준비 중 → 받는 중 N%) · 결과 · 까닭
- [x] 3.2 더미의 길게 누르기 · 오른쪽 클릭 · Shift+F10 → 더미 메뉴(펼치기 · 모두 공유 · 모두 내려받기), 휴대폰에서 더미 끌기 없음
- [x] 3.3 오른쪽 목록 — 안내 줄 끝의 「모두 내려받기」(머리 줄이 두 줄로 꺾여 자리를 옮김 — design 6-1)
- [x] 3.4 파일 메뉴 「내려받기」(채팅 카드 · 묶은 카드 줄 · 더미 · 목록 · 폴더 보기 공통), 폴더 메뉴 「내려받기」(그 폴더 zip)
- [x] 3.5 409 busy 면 「차례를 기다리는 중…」으로 1분까지 다시, 새 창 없이 저장(blob + `<a download>`)
- [x] 3.6 한 · 영 사전(새 글귀 13 · 패턴 6)
- [x] 3.7 (찾은 결함) 「팀원에게 공유」 창이 파일이 많으면 휴대폰 화면 오른쪽 밖으로 넓어짐 → `SharePicker.vue` 한 줄

## 4. 시험 · 스펙 · 기록

- [x] 4.1 단위 · 통합 `server/test/artifactsZip.test.js` ADA-U-01~06 · ADA-I-01~03 (9/9) — I-03 은 열기와 내려받기의 갈래 대조(구현 뒤 검증 지적)
- [x] 4.2 Playwright `e2e/tests/feature/artifacts-download-all.spec.js` F-ADA-01~07 (7/7) — 휴대폰 390(밝은 · 밤) · PC 1280(밤) · 1680, 받은 zip 을 풀어 확인
- [x] 4.3 「따로 남긴 파일」 zip 회귀(`variationSeats.review2~6`) · 내려받기 · 폴더 보기 · 사전 단위 82/82, 바꾼 모듈을 쓰는 단위 143/144(실패 1은 개발 DB 에 남은 폴더 이름 — 이 변경 전과 같음)
- [x] 4.4 이웃 Playwright 묶음 회귀(F-PLR · F-FMM · F-PFH · F-WF · 문맥 메뉴 · F-SPL · F-ZIP · 내려받기) — 결과는 record.md
- [x] 4.5 `npx vite build` 통과
- [x] 4.6 스펙 델타 `chat-artifacts`(추가 2 · 수정 5) · `messenger-drop-folder`(수정 1), `openspec validate --strict`
- [x] 4.7 design.md · CHANGELOG · e2e/README §166 · `openspec/specs/chat-artifacts/e2e/README.md`
- [x] 4.8 데모 영상 https://youtu.be/vkx6tEgiNjE (0:56) · 구현 설명 https://youtu.be/FrAQL5mgB6M (1:47), 일부 공개 → record.md 「## 영상」
