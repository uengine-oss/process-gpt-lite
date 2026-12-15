# 로컬 구현 기록

2026-12-15 · 갈래 A · milestone-trip-reminders · feat/milestone-trip-reminders

## 결과

- 구현 커밋 `694898fe`. 기존 프로젝트 메모와 홈의 약속·출장 준비 카드를 연결했다. 최초 제안서와 README는 원문 그대로 두었다.
- 회귀 [86건](e2e/results/regression.txt) 통과. PostgreSQL을 임시 소켓에만 띄우고 SQL 087을 두 번 적용했다. [HTTP 시험](e2e/results/http.txt)에서 가상 세 계정, 두 회사, 동시 선점, 설정과 일광절약시간 전환을 확인했다.
- [Chromium 화면 시험](e2e/results/screen.txt) 통과. 실제 Vue 컴포넌트를 시험용 화면에 함께 배치했다. [추가](e2e/results/01-add.png) · [홈](e2e/results/02-home.png) · [조회](e2e/results/03-look.png) · [완료](e2e/results/04-complete.png) · [모바일](e2e/results/05-mobile.png).
- 초기 시험에서 참여자가 떠나면 다른 사람의 예정 알림이 사라지는 문제를 발견했다. 변경되지 않은 대기 행은 다음 버전에 유지한다. 첫 화면 시험의 설정 요청 오류는 가상 서버에 빈 설정 응답을 추가해 해결했다.
- Vite 8로 프런트엔드 전체 진입점과 화면 시험을 각각 빌드했다. 운영 설정을 읽지 않도록 기본 설정 로딩을 제외하고 로컬 Vue 플러그인을 사용했다.

## 검증 범위

- [OpenSpec 엄격 검증과 로컬 대조](e2e/results/spec-local.txt) 통과. 기존 본문과 추가 요구사항 제목 중복, 시나리오 형식과 두 그림을 확인했다. 로컬 Mermaid 11 렌더링도 2건 모두 통과했다.
- spec-check.sh --dry로 검토 입력만 확인했다. 실제 Claude 호출과 독립 검증 판정은 없고 verify.md도 생성하지 않았다.
- 가상 데이터만 사용했다. 운영 적용, 실제 모델 호출, 전송, 예약, 결제, 게시, 원격 Git 작업은 하지 않았다. 모델의 실제 출장 분류 품질이나 실제 호텔 검색 결과는 검증하지 않았다.

## 영상

로컬 파일은 docs/milestone-trip-reminders 아래 demo.webm와 explain.mp4다. 앞 영상은 통과한 화면 시험의 무음 녹화, 뒤 영상은 40초 분량의 무음 설명이다. 미디어 파일은 git 제외 대상이다.

## 배포 전 확인

- SQL 087과 읽기 전용 확인 쿼리를 deploy.json에 등록했다. 운영 DB에는 적용하지 않았다.
- 2026-12-15 09:59 전용 로컬 PostgreSQL에서 SQL 087을 두 번 적용하고 HTTP 5개 흐름을 다시 확인했다. 확인 쿼리는 읽기 전용 트랜잭션에서 통과했다. 익명 역할에 뷰 읽기 권한을 주거나 중복 방지 인덱스를 뺀 두 경우 모두 예외로 감지했다. 각각 롤백한 뒤 재검증을 통과했다.
