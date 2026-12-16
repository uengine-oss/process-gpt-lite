# 기록
- 검증 · 2026-12-13 05:53 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-13 05:58 · 단계 A+B · 통과 (verify.md)

## 영상
- 데모: https://youtu.be/QvFNai0sA5Q (일부 공개, 1:30) — 설정 문서와 설치 Compose 를 보여 주는 화면 녹화입니다(PC 1280). 순서는 이렇습니다.
  1. `server/.env.example` 의 새 절(초록 줄 191) · 브라우저 작업 절 · 「설정 필요」 비밀값 줄
  2. `install/docker-compose.yml` 이 새로 넘기는 내려받기 · 파일 보내기 한도와 `PRO_HANDBACK_BUSY_MS`
  3. `install/.env.example` 의 새 키
  4. 터미널: `docker compose config` — `.env` 에 넣지 않으면 1024 · 900000, `ARTIFACTS_ZIP_MAX_MB=512` · `HANDBACK_BUSY_MS=600000` 을 넣으면 그 값
  5. 설명서의 새 절 「그 밖의 서버 설정」
  6. 터미널: `node --test test/envExample.test.js` 4 통과 → 사본에서 `PRO_HANDBACK_BUSY_MS=` 줄을 지우면 이름과 파일을 알리며 실패
  - 대역 없음: 화면은 이 PR 의 실제 파일입니다. 터미널 출력은 녹화하면서 실제로 돌린 명령의 출력이고, 보일 줄만 골랐을 뿐 바꾸지 않았습니다. 한 줄을 지운 시험은 작업 트리가 아닌 `/tmp` 사본에서 돌렸습니다. 앱 · DB · 로그인은 쓰지 않았습니다.
- 구현 설명: https://youtu.be/bbLpeo5tz9E (일부 공개, 2:24) — 담은 내용: 문제(V-44 · 353 중 208 · 설명서 표 19) · 원인(네 곳을 맞추는 장치 없음) · 구성도 · 시험 네 단언과 실패 출력 · 새로 정한 것과 독립 검토에서 고친 것(허용 목록 17 · Compose 는 표에 적은 것만 · 기본값도 견줌) · 실제 화면 · 시험과 시험하지 않은 것(실제 설치판 재기동 · Kubernetes 목록).
- 데모 장면 사진: `openspec/changes/arch-env-docs/e2e/results/arch-env-docs-demo-ko-frame-01~04.webp`(비밀값 줄 · Compose 한도 · `docker compose config` 512 · 시험 실패). 시험 출력은 같은 폴더의 `envExample-unit.txt` · `envExample-missing.txt` · `compose-config.txt` 에 있습니다.
- 녹화 중 찾은 결함: 없음.
- 제작 파일 삭제 · 2026-12-13 06:24 · 지운 곳 25곳 · 약 155 MB (pgpt-pro/demo/product/arch-env-docs-demo-ko · arch-env-docs-explain-ko, demo/explain 의 diagrams · extra · narration · preview · out(segments 포함) · scripts 의 arch-env-docs-ko, 업로드 화면 사진 6장, /tmp 의 나레이션 초안 · 녹화용 사본)
- 검증 · 2026-12-13 06:25 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-13 06:26
