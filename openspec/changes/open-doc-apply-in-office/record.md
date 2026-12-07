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

## 시험(12-08)

- 화면(Playwright) F-OAP-01(휴대폰 390) · F-OAP-02(PC 1280, 밤 테마 한 장) — 2/2 통과했다(17.9초). 로그는 `openspec/specs/office-live-edit/e2e/results/oap-e2e-1208.txt`에 있다.
  - 사진: `oap01-1-phone-agent-opened-pdf.png` · `oap01-2-phone-new-version-band.png` · `oap02-1-pc-open-pdf-new-version.png` · `oap02-2-pc-dark-new-version.png` · `oap02-3-pc-switched-to-new-version.png`
  - F-OAP-01 은 첫 실행에서 실패했다(`Cannot read properties of undefined (reading 'result')`). 편집기가 office_open 의 응답보다 먼저 열리는데, 시험은 응답을 바로 읽으려 했다. 응답이 올 때까지 기다렸다가 읽도록 시험만 수정했다. 휴대폰 두 사진이 같지 않도록 에이전트가 새 판을 내기 전에 잠깐 멈추게 했다.
- 단위 · HTTP OAP-U-01~08 · OAP-H-01 은 9/9, 기존 열린 문서 OA-U-10~16 은 7/7 통과했다(`oap-unit-1208.txt`).
- 실행할 때: 서버 node_modules 에 word-extractor 가 없으면 `NODE_PATH=<그 패키지가 있는 node_modules>`로 설정하고, 포트는 `RT_OAP_PORTS=9141,5541,5545,9146`으로 설정한다(e2e/README §140).
- 로컬 샌드박스 이미지(python:3.13-slim)에는 PyMuPDF 가 없다(에이전트 서버 이미지에는 있다). 운영 샌드박스에서 `pip install pymupdf` 가 실행되는지는 아직 확인하지 않았다(D-1207-33).

## 시험 · 시연에서 찾은 것(고치지 않음)

- 같은 문서에 두 번째로 반영하면 사용자의 PDF 와 첫 새 판의 이름이 같아 office_open 이 「여럿 있어요 … card id(card:…)로 하나를 주세요」라는 메시지로 요청을 거절한다. 그런데 해당 턴의 메시지에는 [이 방의 최근 결과물] card id 목록이 없어 에이전트가 다시 호출할 방법이 없다. 시연 대역은 안내대로 작업실 사본을 먼저 사용해 이 문제를 피했다.
- 휴대폰 390 에서 새 판 띠가 응답 미리보기 말풍선과 조금 겹친다(`oap01-2-phone-new-version-band.png`).
