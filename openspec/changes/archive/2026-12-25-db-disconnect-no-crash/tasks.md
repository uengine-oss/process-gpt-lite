## 1. 재현

- [x] 1.1 DBX-U-01 · 02 고치기 전 코드로 재현: 시험 전용 임시 PostgreSQL(소켓 전용)에서 연결을 끊고 재시작하면 연결을 쥔 프로세스가 `Unhandled 'error' event`(FATAL 57P01)로 종료되는지 확인(`server/test/dbDisconnect.test.js`)
- [x] 1.2 F-DBX-01 고치기 전 코드(origin/main)의 실제 화면에서 재현: 단체방 이름 저장 중 이 BFF의 DB 연결이 모두 끊기면 서버가 종료되고, 다시 이은 뒤에도 저장이 실패한다(`DBX_BEFORE=1`, 사진 `f-dbx-00-before-*`)

## 2. 고침

- [x] 2.1 「데이터베이스가 연결을 끊어도 Lite 서버는 계속 응답한다」 연결 묶음이 새 연결을 만들 때 평생 남는 `error` 리스너를 다는 공용 도우미를 만들고, 서버의 세 연결 묶음을 모두 이 도우미로 만든다
- [x] 2.2 같은 요구 — 묶음 밖에서 따로 연 연결(회사 그래프 설치의 관리 연결 · 대화방 알림 수신의 옛 연결)에도 같은 보호

## 3. 시험 · 회귀

- [x] 3.1 DBX-U-01 · 02 · 03 단위 시험 통과(임시 PostgreSQL — 공용 DB 는 끄지 않음)
- [x] 3.2 F-DBX-01 · 02 「끊긴 동안의 요청은 그 요청만 실패하고, 다시 이어지면 서버가 스스로 회복한다」 실제 Lite 화면 Playwright(`e2e/tests/feature/db-disconnect.spec.js`, 이 BFF 와 DB 사이의 자기 TCP 중계 `e2e/lib/dbSwitch.js` 만 끊음) — PC 1280 · 휴대폰 390 밤, 회귀 카탈로그(`e2e/README.md`)에 추가
- [x] 3.3 관련 회귀: 잠금 묶음(projectMining.integration) · 대화방 이름 · 반응 · 초대 · 프로젝트 방 · 공유 폴더 임대(variationSeats.review6) · 반응 단위

## 4. 문서

- [x] 4.1 스펙 델타 `specs/db-resilience/spec.md` 와 `design.md` 를 구현에 맞춰 작성
- [x] 4.2 spec-check 독립 검증
