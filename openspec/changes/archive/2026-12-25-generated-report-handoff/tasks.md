## 1. 구현
- [x] 1.1 URL 없는 보고서의 저장소와 로컬 작업실 구분 (chat-artifacts GRH-01 · GRH-02)
- [x] 1.2 브라우저 작업에 지정한 완료 카드의 보관본 조회 (browser-handoff GRH-04)
- [x] 1.3 NotebookLM에서 보고서와 최근 Drive 항목 구분 (browser-handoff GRH-05)
- [x] 1.4 검증 반영 — 스킬의 보고서 절을 기존 링크 · 파일 순서(「언제 아닌가」) 뒤로 옮기고, 그 순서가 파일을 골랐을 때만 쓰게 함 · 「파일 고르기」 카드를 따름 (browser-handoff GRH-05b · GRH-05c, design 결정 6)
- [x] 1.5 검증 반영 — 보관본을 열 때 바이트를 받지 않고 저장소 표에서 키 · 크기만 확인 · 서명이 「없음」이면 404 (chat-artifacts GRH-02 · GRH-03b · GRH-03d, design 결정 3)
- [x] 1.6 검증 반영 — 브라우저 넘기기에서 저장소 장애를 「없음」과 구분해 작업에 알림 (browser-handoff GRH-04b, design 결정 4)
- [x] 1.7 검증 2회차 반영 — 보기 전용 보관본은 사람이 카드를 누를 때(`preferRoom=1`)만, 에이전트의 `office_open`은 예전처럼 편집기용 사본 (chat-artifacts GRH-02b, design 결정 2)
- [x] 1.8 검증 2회차 반영 — 작업 공간이 없는 서버에서도 진행 중인 턴의 파일에는 앞 턴의 보관본을 쓰지 않음 (browser-handoff GRH-04c, design 결정 5)
- [x] 1.9 검증 2회차 반영 — 이 대화의 파일 읽기도 저장소 장애면 「잠시 뒤 다시 읽기」로 알림 (chat-file-read GRH-06 · GRH-06b, design 결정 4)
- [x] 1.10 검증 3회차 반영 — 보기 전용 보관본의 「내려받기」도 `preferRoom=1`로 새 서명 주소(게시 · 카드 주소 없음), 넘기기 장애 문구에서 도구 이름을 뺌(`read_links`도 같은 사본 길) · 저장소의 400도 「없음」으로(소리 파일과 같게) (chat-artifacts GRH-07, design 결정 2 · 4)

## 2. 검증
- [x] 2.1 권한·경로·보관본 유무와 작업실 회귀 시험 — 단위 `server/test/generated-report-handoff.test.js` · `openPlan.test.js` · `officeOpen.test.js`, 화면 F-GRH-01~04 (GRH-01 · GRH-02 · GRH-02b · GRH-03a~d · F-GRH-02의 내려받기 GRH-07)
- [x] 2.2 브라우저 파일 전달 · 이 대화의 파일 읽기 및 NotebookLM 지침 회귀 시험 — 단위 `generated-report-handoff.test.js`(GRH-04 · GRH-04b · GRH-04c) · `chatFileRead.test.js`(GRH-06 · GRH-06b) · `browser-pdf-upload.test.js`(GRH-05 · GRH-05b · GRH-05c 스킬 문구)
- [x] 2.3 운영과 같은 배치를 로컬에서 — 작업 공간이 없는 두 번째 Lite 서버(운영의 Lite 파드와 같은 조건: 에이전트는 다른 파드, 디스크 공유 없음)와 작업 공간이 있는 서버를 같은 회사 · DB · 저장소로 함께 띄워 같은 카드를 화면 · API · 이 대화의 파일 읽기로 연다. 화면 F-GRH-05 (GRH-02 · GRH-03a · GRH-03b · GRH-04 · 실제 저장소의 「없음」 GRH-06b)
- [ ] 2.4 운영 화면 최종 확인 — 로컬에서 확인할 수 없는 것만 남김: ① 실제 deepagents 파드(다섯)가 턴 끝에 대화방 폴더를 올리는 순서와 카드가 생기는 때의 간격(로컬은 저장소에 직접 올린 대역), ② 운영 게이트웨이 뒤 서명 주소를 운영 이음오피스 파드가 읽는지(주소 형식 · 망), ③ 실제 NotebookLM 사이트에서 Drive 최근 파일 창을 닫고 로컬 업로드로 보고서가 들어가는지(GRH-05 — 외부 사이트 · 실제 Google 계정). 병합 · 배포 뒤 운영 회사에서 보고서를 만든 대화로 확인한다
- [ ] 2.5 실제 모델 계획 평가 — 서버 평가 `sourcePlan`(개발 세트에 「보고서 파일 자체를 올려」 사례 D-6 추가). 모델 키가 필요해 이번에 돌리지 않았다
