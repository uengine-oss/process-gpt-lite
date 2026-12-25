# 내 산출물 목록 정리
12월 22일 보드 924행. 기존 공유·다중 선택과 폴더 원본 삭제는 용도가 다르므로 별도로 처리했다.

- 60개 단위 시험 통과. node --test server/test/{artifactRemoval,chatArtifacts,fileGroups,folderView,projectTopics}.test.js
- Vite 빌드 및 실제 Lite 화면에서 합성 API로 PC 우클릭과 태블릿 길게 누르기, 취소, 삭제, 새로고침, 원래 대화에서 복원 확인. 파일 수 3 → 2 → 3.
- 빌드 결과 dist가 있는 임시 디렉터리에서 Playwright가 설치된 Python으로 e2e/check.py 실행. 산출물은 현재 폴더에 생성한다.
- 로컬 화면 녹화는 e2e/demo.webm에 있다. 원본 데이터 및 서비스에는 변경 없음.
- 구현 설명은 e2e/implementation.webm에 무음으로 기록했다.

## 영상 요청

- 영상 요청 · 2026-12-23 10:12 · PO · (글 없음)
- 영상 · 2026-12-23 10:13 · 만드는 중 · 에이전트가 녹화

## 영상

- 데모(대역 없음 — 실제 Lite 화면 · BFF · 개발 DB · 저장소. 대화와 파일 카드는 미리 넣었고 모델 · 에이전트는 호출하지 않았다): https://youtu.be/0QQPm4dGqfs (2:00, 일부 공개). PC 1440: 오른쪽 목록에서 「견적 비교 초안」을 오른쪽 클릭 → 「내 산출물 목록에서 삭제」 → 확인 화면(초점은 「취소」) → 취소 → 다시 삭제(5 → 4, 채팅 카드는 남음) → 새로고침해도 제외된 상태 유지 → 같은 경로에 두 판이 있는 「납품 일정표」를 빼도 이전 판이 대신 나오지 않음(4 → 3) → 채팅 카드에서 복원(3 → 4). 태블릿 1024 터치(새 브라우저라 일정표도 보임): 더미 부채꼴의 「현장 사진 목록」을 길게 누름 → 확인 → 더미 5 → 4. 녹화 중 확인한 20개 항목은 모두 통과했다(rec/run.json — DB 메시지 수는 그대로, localStorage에는 [사람, 방] 키 하나에 카드 ID 하나).
- 구현 설명: https://youtu.be/G0xcnb7J9gc (2:14, 일부 공개). 문제(태블릿 녹화 상황을 재현한 슬라이드) → 「삭제」가 뜻할 수 있는 네 가지 → 변경한 곳(화면 쪽 세 파일, 서버는 그대로) → 판단 순서(경로를 묶은 뒤 거르기 · 확정할 때 다시 확인) → 결정한 사항 · 설계와 달라진 사항(없음) 표 → 화면 시험 사진 → 시험 결과와 시험하지 않은 항목 → 맺음.
- 원본 폴더: `pgpt-pro/demo/product/artifact-list-remove-demo-ko/` · `pgpt-pro/demo/explain/` (slug `artifact-list-remove-ko`)
- 스펙 증거: `e2e/artifact-list-remove-demo-frame-01~07.webp`(01 파일 메뉴의 삭제 항목 · 02 확인 화면 · 03 목록 4 · 채팅 카드는 그대로 · 04 일정표를 빼도 이전 판 없음 · 05 카드 메뉴의 복원 · 06 태블릿 길게 누르기 메뉴 · 07 태블릿 더미 4), 화면 시험 사진 `e2e/f-alr-*.png` 22장(PC 1440 · PC 1280 밤 · 휴대폰 390 밝음 · 밤 · 태블릿 1024)
- 시험(12-23 11:15): 단위 60/60(신규 artifactRemoval 3 + 회귀 chatArtifacts · fileGroups · folderView · projectTopics 57) · F-ALR-01~06 8/8(`e2e/tests/feature/artifact-list-remove.spec.js`, 회귀 목록 205)
- 데모 판(rec/run.json): 포트 BFF 19760 · 화면 19784(vite build + preview) · 페이지 오류 0 · 데모 계정 행을 삭제한 뒤 남은 행 0
- 시험 · 녹화 중 발견한 점(코드는 수정하지 않음):
  1. 복원 경로는 원래 대화의 카드 하나뿐이다. 제외한 파일 목록이나 되돌리기 알림이 없어 긴 대화에서는 카드를 찾기 어렵다(설계 그대로 — 다음 단계 후보).
  2. 저장 실패 알림(`<p role="alert">`)에 data-test가 없어 시험에서는 문구로 찾는다.
  3. `src/stores/app.js`에서 `artifactRemovalRevision: 0`이 artifactsFolded의 주석과 해당 줄 사이에 끼어 있어, 주석이 엉뚱한 줄을 설명한다(동작 영향 없음).
  4. 시험 환경(이 change와 무관): 부하가 높을 때 BFF가 pg 연결 끊김(`Connection terminated unexpectedly`)을 처리하지 못해 멈췄고, 사용자가 1000명을 넘는 개발 DB에서 `authUserByEmail`의 listUsers 대체 경로가 첫 1000명만 조회해 422(이미 있는 이메일)가 발생했다. 다시 실행해 통과했다.
  5. 태블릿 부채꼴이 펼쳐지는 도중에 길게 누르면 그 자리로 이동한 옆 파일이 선택된다(시험에서 한 번 「납품 회의 안건」 메뉴가 열림). 손가락 아래의 파일을 여는 올바른 동작이므로 결함으로 보지 않았고, 시험에서는 항목이 멈춘 뒤 누르도록 했다.
- 구현 에이전트가 남긴 `e2e/check.py` · `e2e/demo.webm` · `e2e/implementation.webm`(합성 API로 촬영한 것)은 증거로 사용하지 않았고 커밋하지 않았다.
- 제작 파일 삭제 · 2026-12-23 11:38 · 4곳 · 약 130MB (데모 폴더 `artifact-list-remove-demo-ko/` 93MB · explain 의 slug 파일 diagrams · extra · narration · preview · out · scripts 19MB · 임시 폴더 `/tmp/alr`(vite 빌드 · 업로드 목록 · 로그) 17MB · 작업 트리 `e2e/reports` 12KB). 시험용으로 걸어 둔 node_modules 바로가기 2개도 지움

## 승인

- 2026-12-25T09:35:11+09:00 · spec · 비즈니스 · 검토자
- 2026-12-25T09:35:11+09:00 · design · 아키텍트 · 검토자
- 검증 · 2026-12-25 09:42 · 단계 A+B · 고칠 것 3 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
