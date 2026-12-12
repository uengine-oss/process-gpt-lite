# 작업 — arch-env-docs

대시보드(PO) 요청 · 개선(아키텍처 점검 V-44)이다. 기본 길 A 로 진행했다: 곧바로 구현하고, 스펙 델타 · design 은 구현 뒤에 썼다. 코드 동작은 바꾸지 않았다. 시험 ID 옆 괄호는 그 시험이 검증하는 시나리오다(스펙 `install-settings` 델타).

## 1. 문서 · 설치 설정
- [x] 1.1 서버 코드(`server/*.js` · `lib` · `routes` · `mcp` · 나중에 main 에 들어온 작업 파드 `workers`)가 읽는 `PRO_*` 353개를 모으고, 빠진 208개를 코드를 읽어 판단 — 191개는 `server/.env.example` 에 기본값 · 한 줄 설명(비밀값은 「설정 필요」), 17개는 시험 전용 주소라 허용 목록
- [x] 1.2 `install/docker-compose.yml` — 설명서 표에 있던 19개 + `PRO_HANDBACK_BUSY_MS` + 병합 때 main 이 표에 더한 `PRO_TYPE_STALE_MS` 를 `.env` 키로 넘김(기본값은 코드와 같음, `docker compose config` 로 확인)
- [x] 1.3 `install/.env.example` — Compose 가 서버로 넘기는 키 50개(주석, 기본값)
- [x] 1.4 `install/README.md` — `.env` 키 열 채움 · 「브라우저 작업 — 결과를 대화로 넘겨줄 때」 · 「그 밖의 서버 설정 — `server/.env.example`」(override 파일), `install/.gitignore` 에 override 파일

## 2. 시험
- [x] 2.1 단위 `server/test/envExample.test.js` 네 단언(「새 설정을 읽는 서버에 설명이 빠졌다」 · 「시험 전용 주소는 까닭과 함께 뺀다」 · 「문서에 서버가 읽지 않는 이름이 있다」 · 「설명서와 Compose 의 키나 기본값이 어긋난다」 · 「Compose 가 넘기는 키가 설치 설정 예시 파일에 없다」) — 줄을 지우거나 기본값을 바꾸면 실패하는 것을 확인(`e2e/results/envExample-missing.txt`)
- [x] 2.2 `docker compose config` 로 「설명서에 적은 한도를 Compose 설치에서 바꾼다」 확인(`e2e/results/compose-config.txt`)

## 3. 스펙 · 기록
- [x] 3.1 스펙 델타 `install-settings`(ADDED 1) · design.md · spec-check
- [x] 3.2 CHANGELOG · e2e/README 185절
- [x] 3.3 영상 두 편(데모 QvFNai0sA5Q · 구현 설명 bbLpeo5tz9E, 일부 공개) → record.md 「## 영상」 · 제작 파일 지움
- [x] 3.4 PR #285 · 검수 요청
