## 승인

- 2026-12-07T22:51:12+09:00 · proposal · PO · 검토자

## 검수 요청

- 검수 요청 · 2026-12-07 23:10

## 피드백

- 2026-12-08T03:13:52+09:00 — 테스트 영상을 만들어줘

## 영상 요청

- 영상 · 2026-12-08 03:25 · 만드는 중 · 대시보드 피드백 · 에이전트가 시험 화면 · 데모 · 설명 영상

## 영상

- 데모(대역 — 에이전트 서비스는 시연용 대역이며, 화면 · 서버 · 개발 DB · 이음오피스 편집기 · office_open · 앞단 계획과 계획 점검 · 그림 읽기(개발 게이트웨이의 실제 모델) · PyMuPDF 1.26.5 는 실제로 동작한다): https://youtu.be/-xn6paA4W44 (1:47, 일부 공개). 정하윤이 「가나정밀 납품 확인서.pdf」(지어낸 문서)를 이음오피스로 열어 달라고 하면 에이전트가 office_open 으로 연다. 서버(작업실)에서 수정한 새 판은 열린 편집기 위에 뜨는 띠(「이 판으로 바꾸기」)로 알린다. 이어서 빨간 펜으로 표시한 그림을 붙여 「이대로 반영해 줘」라고 하면 수량 · 금액 · 합계(150 · 150,000 · 290,000)가 바뀐 새 판이 전달되고, 브라우저는 열리지 않는다.
- 구현 설명: https://youtu.be/3yLHqfGNBt0 (3:20, 일부 공개). 문제(녹화 두 편) → 원인 넷 → 구성 → 판단 순서 → PDF 를 수정할 수 있는 범위 → 새로 정한 것 · 찾은 것 → 시험 화면 → 데모 → 시험 결과와 확인하지 않은 것 순서로 설명한다.
- 원본 폴더: `pgpt-pro/demo/product/open-doc-apply-in-office-demo-ko/` · `pgpt-pro/demo/explain/` (slug `open-doc-apply-in-office-ko`) · `pgpt-pro/demo/product/open-doc-apply-in-office-explain-ko/`
- 대역을 쓴 곳: 에이전트 서비스(SSE). 라우터는 도구 목록이 포함된 요청에 DELEGATE 를 반환한다. 계획 점검 요청은 글자 한도만 6000 으로 늘렸다(게이트웨이 모델이 생각한 뒤 답하므로, 1,200 으로는 답이 잘려 「확인 못 함」이 됐다).
- 스펙 증거: `openspec/specs/office-live-edit/e2e/results/open-doc-apply-in-office-demo-ko-frame-01~04.webp`(편집기를 연 장면 · 새 판 띠 · 계획과 「어떻게 했나요」 · 바뀐 새 판)
- 두 번째 반영 고침은 영상 뒤에 했다(12-08). 데모는 첫 반영과 그림 반영 장면이라 그대로 유효해서 다시 찍지 않았다.

## 시험(12-08)

- 화면(Playwright) F-OAP-01(휴대폰 390) · F-OAP-02(PC 1280, 밤 테마 한 장) — 2/2 통과했다(17.9초). 로그는 `openspec/specs/office-live-edit/e2e/results/oap-e2e-1208.txt`에 있다.
  - 사진: `oap01-1-phone-agent-opened-pdf.png` · `oap01-2-phone-new-version-band.png` · `oap02-1-pc-open-pdf-new-version.png` · `oap02-2-pc-dark-new-version.png` · `oap02-3-pc-switched-to-new-version.png`
  - F-OAP-01 은 첫 실행에서 실패했다(`Cannot read properties of undefined (reading 'result')`). 편집기가 office_open 의 응답보다 먼저 열리는데, 시험은 응답을 바로 읽으려 했다. 응답이 올 때까지 기다렸다가 읽도록 시험만 수정했다. 휴대폰 두 사진이 같지 않도록 에이전트가 새 판을 내기 전에 잠깐 멈추게 했다.
- 단위 · HTTP OAP-U-01~08 · OAP-H-01 은 9/9, 기존 열린 문서 OA-U-10~16 은 7/7 통과했다(`oap-unit-1208.txt`).
- 실행할 때: 서버 node_modules 에 word-extractor 가 없으면 `NODE_PATH=<그 패키지가 있는 node_modules>`로 설정하고, 포트는 `RT_OAP_PORTS=9141,5541,5545,9146`으로 설정한다(e2e/README §140).
- 로컬 샌드박스 이미지(python:3.13-slim)에는 PyMuPDF 가 없다(에이전트 서버 이미지에는 있다). 운영 샌드박스에서 `pip install pymupdf` 가 실행되는지는 아직 확인하지 않았다(D-1207-33).

## 함께 고친 결함(12-08)

시험과 시연에서 발견한 결함 두 가지를 이 PR에서 고쳤다. 두 번째 반영 시 발생하는 문제는 영상 촬영 뒤에 고쳤다(데모에는 첫 반영과 그림 반영 장면이 담겨 있어 다시 찍지 않았다).

- 같은 문서에 두 번째로 반영하면 사용자의 PDF와 첫 새 판의 이름이 같아 `office_open`이 「여럿 있어요 … card id(card:…)로 하나를 주세요」라며 요청을 거절했다. 해당 턴의 메시지에는 card id 목록이 없어 에이전트가 다시 호출할 방법이 없었다(시연 대역은 작업실 사본을 먼저 사용해 이 문제를 피했다).
  - 수정 방식: 화면이 메시지와 함께 보내는 열린 문서의 카드(`msgId`)를 턴에 저장하고(`turn.openDoc`), 같은 이름의 문서가 여럿이면 `office_open`이 사용자가 현재 열어 둔 판을 연다. 결과에는 `card` · `version`(원본 · 새 판 N)이 포함되며, `next`는 어느 판을 열었는지 먼저 알린다.
  - 그래도 문서를 특정할 수 없으면(열린 문서가 없거나 이름이 다름) 거절 메시지에 판마다 card id · 원본/새 판 N · 생성 시각(서울 시각) · 출처를 표시한다. 열린 PDF 안내에도 현재 열린 판의 card id를 제공한다.
  - 새 판의 이름은 바꾸지 않았다. 「이 판으로 바꾸기」 띠가 같은 이름을 기준으로 새 판을 인식하기 때문이다(design.md 결정 9).
- 휴대폰 390에서 새 판 띠가 답변 미리 보기 말풍선과 조금 겹쳤다. 이제 띠는 입력 버튼 왼쪽 공간에 한 줄로 표시되고, 말풍선은 띠 높이만큼 위로 올라간다.

## 시험(12-08 · 고친 뒤)

- 화면(Playwright) F-OAP-01 · 02 · 03 — 3/3 통과했다(30.2초). 로그는 `openspec/specs/office-live-edit/e2e/results/oap-e2e-1208b.txt`에 있다.
  - 새 사진: `oap03-1-phone-second-version-band.png`(밝은 테마) · `oap03-2-phone-dark-second-version-band.png`(밤 테마) · `oap03-3-phone-second-version-open.png`(둘째 새 판 1,300이 열린 상태). F-OAP-01 · 02 사진도 수정한 화면으로 다시 찍었다.
  - 수정 전 코드로 F-OAP-03만 실행하면 두 곳에서 실패한다. 서버를 이전 코드로 되돌리면 「이 대화에 '공문.pdf' 파일이 여럿 있어요 …」라는 메시지와 함께 실패하고, 화면을 이전 코드로 되돌리면 띠와 말풍선이 겹쳐 실패한다.
- 단위 OAP-U-01~10 · OAP-H-01 · OA-U-10~16은 18/18, 관련 단위 묶음(agentBrowser · browser-files · browser-long-work · browser-queue-review · live-links · officeAsk · roomOutputs · driveWrite · turnPlan · craftWork · officeEdits · officeSheetZoom · officeTouchPan)은 169/169 통과했다(`oap-unit-1208b.txt`). legacyOffice.test.js는 공용 node_modules에 `cfb`가 없어 실행하지 못했다(이 change와 관계없음).
- 기존 OA 회귀 시험(Playwright): office-ask F-OA-01~07 · 09 · 10과 open-doc-live-edit F-OA-16(.txt 새 판 띠)은 통과했다. F-OA-08(@ 가리키기)과 마크다운 · 엑셀을 그 자리에서 고치는 F-OA-11~15 · 17 · 18은 실패했다. 고치기 전 코드(9b6d9289)로 실행해도 같은 곳에서 실패했다(F-OA-14는 4분이 걸려 고치기 전 코드로는 실행하지 않았다). 이번 변경과 관계없는 실패이며, 원인은 확인하지 않았다(`oa-regress-1208b.txt`).
