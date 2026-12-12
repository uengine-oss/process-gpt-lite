# 기록 — file-multi-select

## 진행

- 2026-12-11 22:16 첫 검증(구현 전 초안) — 고칠 것 3 · 물을 것 1 로 멈춤. 같은 날 절차가 바뀌어(사용자 결정: 기본은 곧바로 구현, PO 요청은 proposal 승인 없음) 오케스트레이터가 이어서 구현하라고 함.
- 물을 것 1(남의 프로젝트 파일을 자기 프로젝트로 사본) — 사용자 답 **(가) 내려받기와 같은 수준으로 허용**, 주인 알림 · 방 기록 없음.
- 고칠 것 3 — ① messenger-drop-folder 델타의 「누르면 연다 · 길게 누르면 메뉴」에 「고르기 상태가 아닐 때」 조건, ② 프로젝트로 보내기의 확인 대상을 사본을 실제로 보는 방 사람(수락 · 대기)으로, 사본은 방 카드라 폴더 쓰기 권한(403)은 두지 않음, ③ 서버 전체 동시 수 `PRO_FILE_SEND_AT_ONCE` 와 넘을 때의 안내, 한 파일씩 메모리(많아야 `FILE_MB × AT_ONCE`) — design 결정 4 · 6.
- PR: https://github.com/uengine-oss/process-gpt-lite/pull/275 (병합하지 않음)

## 시험 · 결과

2026-12-12, 이 작업 트리(origin/main 병합 eda7b6e7 뒤), 자체 스택(`e2e/lib/localStack.js` — BFF 는 `NODE_PATH` 로 `word-extractor`), 개발 DB · 로컬 저장소, 모델 · 에이전트 없음(닿지 않는 주소). 사진은 `openspec/specs/file-multi-select/e2e/results/`.

- 단위 · 통합 `server/test/fileSend.test.js` 8/8 — FMS-U-01(Shift 범위 · 고르고 빼기) · FMS-U-02(사례 JSON `server/test/file-multi-select-cases.json` 7 꼴: 공유 · 내려받기 · 프로젝트, 화면 규칙과 서버 `copyable` 이 같은 답, 띠 줄 수) · FMS-U-02b · FMS-U-03(ids 중복 · 21개 413 · 묶음 열쇠 순서 무관 · 무엇을 넣나 · 파일 카드의 대화 · 이름) · FMS-I-01(남의 파일은 세지 않음 · 비공개 `private` · 사라짐 `gone` · 사본이 원래와 같은 바이트) · FMS-I-02(한 파일 한도 · 합계 413 · 21개 413 · 같은 사람 동시 409 · 서버 전체 동시 수 409 「많아요」 · 끝나면 자리 반환) · FMS-I-03(방 사람 409 confirm_members · 칩 · 다시 보내면 already · 다른 프로젝트의 사본은 그 프로젝트를 가리키는 칩) · CP-U-30(모델 없이 첫 파일 이름 · 같은 묶음 같은 카드 · 동시 두 번 카드 하나 · 이어받은 만들기가 사본을 겹쳐 넣지 않음 · 먼저 누른 쪽 `taken`)
- 화면 `e2e/tests/feature/file-multi-select.spec.js` F-FMS-01~11 — 마지막 코드(칩 고침 뒤)로 한 번에 10/10 통과(1.2분 — 03 · 04 는 한 시험). 처음 돌릴 때 F-FMS-11 이 아래 결함을 잡았다. 사진: `f-fms-01-menu-phone-390` · `f-fms-01-picking-phone-390`, `f-fms-02-hover-1280` · `f-fms-02-range-1280`, `f-fms-04-bulk-menu-phone-390-dark`, `f-fms-05-bar-phone-360` · `-phone-390` · `-phone-390-dark` · `-desk-1280`, `f-fms-06-box-phone-390` · `f-fms-06-share-phone-390`, `f-fms-08-card-phone-390` · `f-fms-08-made-phone-390` · `f-fms-08-project-phone-390`, `f-fms-09-menu-1280` · `f-fms-09-card-1280`, `f-fms-10-pick-1280` · `f-fms-10-confirm-1280` · `f-fms-10-sent-1280` · `f-fms-10-project-1280`, `f-fms-11-download-1280` · `f-fms-11-share-private-1280`
- 찾은 결함(함께 고침): 띠의 「내려받기」(2개 이상)가 zip 이름을 만들다 「isEnglish is not a function」으로 실패 — 언어 판별은 함수가 아니라 상수였다. F-FMS-11 이 잡았다.
- `vite build` 통과 · `openspec validate file-multi-select --strict` 통과 · `node --test test/i18n-dictionary.test.js` 3/3
- 회귀(단위 · 통합): `answerShareProject.integration` · `mailProject.integration` · `convMove` · `artifactsZip` — 이 맥의 부하(load 150 안팎 · 개발 DB 연결 끊김)가 큰 때 함께 돌려 AP-U-05d · AP-U-11 · CP-U-30 이 흔들렸다. CP-U-30 은 혼자 다시 돌려 통과.
- 회귀(화면, 자체 스택): 파일 메뉴 · 상자 · 묶음 카드 이웃 — F-FMM-01~08 8/8(파일 메뉴의 「언급하기」 첫 두 항목 그대로) · F-SPL-01~03 · 05~07 통과(더미 · 채팅 카드를 길게 누르면 그 파일의 메뉴 그대로). 이 변경 전부터 main 에서 실패하는 것: F-SPL-04 · 08(더미 aria-label 끝의 「 · 사람」), F-CM-01 · 02(안내 · 묶음 이름이 「폴더」 → 「지식」으로 바뀐 뒤 시험이 옛 글자를 기다림 — 이 변경의 글이 아님) — 그래서 F-CM-03 · 04 는 차례 묶음에서 건너뛰어짐. `messenger-drop-folder.spec.js` 는 개발 스택(:8787)을 써서 이 맥에서 돌리지 않았다(그 포트는 건드리지 않음). 회귀 Playwright 가 다시 찍은 다른 스펙의 사진은 되돌렸다.
- 회귀 뒤 고친 것: 참여만 한 남의 프로젝트에서 온 사본의 칩이 그 프로젝트 이름을 받는 방 사람들에게 보이지 않게 「다른 프로젝트에서 파일 N개를 가져왔어요」로(검증 06:19 의 ⚠️). 단위 · 통합 8/8 다시 통과.
- 시험하지 않은 것: 실제 안드로이드 · iOS 기기의 길게 누르기 · 뒤로 몸짓(Chromium 터치 · `goBack` 으로만), 실제 모델이 쓴 카드 글, 여러 서버에서 동시에 같은 묶음, 50 MB 가까운 파일의 사본 시간 · 메모리, 고치기 전 코드에서의 실패(tasks 1.4).
- 검증 · 2026-12-12 06:19 · 단계 A+B · 통과 (verify.md)
- 검증 · 2026-12-12 06:24 · 단계 A+B · 통과 (verify.md)

## 영상

- 데모(대역 — 모델 · 에이전트는 연결하지 않았다: 확인 카드에는 첫 파일 이름이 표시되어 사람이 화면에서 고쳐 적었다. 파일 카드 · 저장소 객체는 녹화 스크립트가 넣었다. 화면 · 서버 · 개발 DB · 로컬 저장소는 실제다): https://youtu.be/puHYBlMuY_g (2:24, 일부 공개). 휴대폰 390(터치)에서 카드를 길게 눌러 파일 메뉴의 「프로젝트로 시작」 · 「여러 개 고르기」 → 고르기 · 더하기 · 빼기 → 다시 길게 눌러 「고른 파일 2개」 → 「새 프로젝트로 시작」 → 확인 카드의 「가져갈 파일」 → 이름을 고쳐 「만들기」 → 새 방의 사본 두 개를 확인한다. PC 1280에서 포인터 체크 칸 → Shift 범위 3개 → 「프로젝트로 보내기」 → 「라인2 개선 과제」(정하윤) 확인 → 알림 · 칩 「「가나정밀 설비 점검」에서 파일 3개를 가져왔어요」 · 사본 세 개 → 정하윤 화면의 같은 방을 확인한다.
- 구현 설명: https://youtu.be/lEFecGb4_RY (3:31, 일부 공개). 문제 슬라이드(녹화 내용을 그림으로 재구성했다) · 원인 · 결정 1(길게 누르기 메뉴 유지 · 선택하지 않은 안) · 바뀐 파일 구성도 · 두 흐름 · 판단 순서와 한도 · 정한 것 · 바뀐 것 · 검토 중 수정한 내용을 정리한 표 · 시험 사진(휴대폰 · PC) · 시험 결과와 시험하지 않은 항목을 담았다.
- 원본 폴더: `pgpt-pro/demo/product/file-multi-select-demo-ko/` · `pgpt-pro/demo/explain/`(slug `file-multi-select-ko`) · `pgpt-pro/demo/product/file-multi-select-explain-ko/` — 업로드 뒤 삭제했다(아래 줄).
- 사진: 데모 장면 `openspec/specs/file-multi-select/e2e/results/file-multi-select-demo-ko-frame-01~07.webp`(파일 메뉴 · 고른 파일 세 개와 띠 · 묶음 메뉴 · 만든 카드 · PC 범위 · 방 사람 확인 · 보낸 방의 칩과 사본), 화면 시험 사진은 `f-fms-*.png`다.
- 데모 판 3(rec/run.json): Lite b48e987a(코드는 63fc7efa와 같다) · BFF 8981 · 녹화용 프런트 `vite preview` 5391(고정 빌드) · 회사 `fms-demo` · 페이지 오류 0 · 삭제 후 남은 행은 0이다(회사 행 · 데모 계정 · 저장소 객체).
- 녹화 중 찾은 결함: 없다. 관찰 사항은 두 가지다. Shift 범위로 고른 파일의 사본이 방의 순서(점검표 · 녹음 · 보고서)가 아니라 고른 순서(점검표 · 보고서 · 녹음)로 들어간다(범위는 산출물 목록의 최근순을 따른다). 휴대폰 390에서 확인 카드가 화면 아래쪽에 있으면 오른쪽 아래 「산출물 · 원칙」 더미가 「만들기」 단추 모서리에 걸친다(스크롤하면 해소된다).
- 제작 파일 삭제 · 2026-12-12 06:48 · 지운 곳 10곳(데모 폴더 · 설명 영상 업로드 폴더 · explain 의 diagrams · extra · narration · preview · out · scripts · 업로드 화면 사진 6장 · /tmp 녹화 빌드 · 작업 사본) · 약 153MB

## 검수 요청

- 검수 요청 · 2026-12-12 06:49

## 승인

- 2026-12-12T10:58:57+09:00 · spec · 비즈니스 · 검토자
- 2026-12-12T10:58:57+09:00 · design · 아키텍트 · 검토자

## 피드백

- 2026-12-12T12:07:26+09:00 — 모든 병합 충돌 해결해
- 2026-12-12T13:33:50+09:00 — 병합해줘
