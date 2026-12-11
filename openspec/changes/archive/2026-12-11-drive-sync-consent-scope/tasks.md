## 1. 시험 먼저
- [x] 1.1 동의 주소 범위 조합 단위 시험 — 기본 연결에 `drive.file` 없음, 「Drive 에 올리기 허용」은 `openid email drive.file` 만 · 오프라인 갱신(`access_type=offline` · `prompt=consent`), 어떤 동의에도 `include_granted_scopes` 없음, 같은 계정으로 다시 연결하면 이미 있는 시트 쓰기를 직접 넣고 다른 계정으로 옮길 때는 넣지 않음 (GS-SC-01 · 02 · 03)
- [x] 1.2 가짜 Google 에 Google 의 거절 규칙(`drive.file` + YouTube, `include_granted_scopes` 로 합쳐진 것 포함) · 토큰 범위 기억 — 고치기 전 코드로 돌리면 400 화면이 나오는지 확인
- [x] 1.3 동의 저장 시험 — Drive 올리기 항목 따로 저장(메일 권한 검사 `consent_dropped_mail` 에 걸리지 않음), 다시 허용하면 바꿔 끼움, 다른 계정 거절, 기본 연결 계정이 바뀌면 쓰지 않고 돌아오면 다시 씀, 기본 연결 없으면 연결 아님, 보관함에서 지우면 `upload` 거짓, 올리기 토큰 갱신이 `invalid_grant` 면 지우고 `drive_upload_scope`, 기본 연결 없음 409 · 다른 권한과 함께 · 서버 브라우저 400 (GS-SC-02 · 04 · 05 · 06 · 07 · 08 · 09)

## 2. 구현
- [x] 2.1 동의 주소 · 범위 나누기 · 추가 권한 직접 넣기
- [x] 2.2 Drive 올리기 연결 저장 · 상태 `upload` · 계정 바뀜 정리
- [x] 2.3 Drive 쓰기는 Drive 올리기 토큰, 동기화 읽기는 기본 연결 Drive 읽기 · `other_account` 판정 유지 · 올리기 연결만 거두어지면 「Drive 에 올리기 허용」(DS-I-07 · DS-I-26)

## 3. 흐름 · 회귀
- [x] 3.1 HTTP 통합 시험 — 옛 연결(YouTube 있음) → 동기화 켜기 409 → Drive 허용(가짜 Google 이 승인 오류 없이 동의 화면) → 돌아와 켜기 → 폴더 · 파일 (DS-I-25)
- [x] 3.2 Playwright — 휴대폰 390 · PC 1280: 동기화 시트 「Drive 에 올리기 허용」 → 동의 화면(오류 없음) → 허용 → 돌아와 켜기 → 띠 「드라이브 · 방금 맞춤」, 화면 사진 e2e 증거 폴더
- [x] 3.3 회귀 카탈로그(e2e/README.md) · 사례 줄. 기존 시험 가운데 옛 계약을 단언하는 것(시트 쓰기 동의의 `include_granted_scopes=true` · 기본 범위의 `drive.file` · 올리기에 기본 연결 토큰)을 새 계약으로 바꾸고, 나머지 drive-sync · google-connect · sheet-panels 시험은 그대로 통과
- [x] 3.4 실제 Google 동의 화면 확인 — 고친 코드가 만든 주소(운영 클라이언트 · 등록 리디렉션)로 공용 Chrome 탐침, 동의 단추 누르지 않음, 기록 · 가린 사진

## 4. 문서 · 영상
- [x] 4.1 스펙 델타 · design.md 를 구현에 맞추고 spec-check 다시
- [ ] 4.2 데모 영상 · 구현 설명 영상, record.md 「## 영상」
