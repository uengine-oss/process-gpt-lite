# 작업 — web-answer-evidence

브리프를 받아 바로 구현한 change다. 스펙 델타와 design.md는 구현에 맞춰 함께 작성했다. 완료한 항목에 표시했다.

## 1. 원인과 재현

- [x] 1.1 녹화의 흐름 확인: 에이전트(deepagents)가 `browser_task`로 카카오맵을 읽고 결과(글 — summary · notes · page_text)를 바탕으로 답을 작성했다. Lite의 브라우저 턴(`postBrowserResult`)도 글뿐이다
- [x] 1.2 브라우저 에이전트는 매 턴 화면 사진과 번호가 붙은 요소를 받지만, 남길 수 있는 곳은 `note`(글)뿐 · 연 페이지를 모아 두지 않음
- [x] 1.3 물결표: marked GFM의 `del`이 `~하나~`도 취소선으로 해석(「11~20시 … 4~5분」 사이에 `<del>` 적용), 렌더러는 `safeMarkdown.js` · `gradeKit.js`, 메신저 · Home 알림은 Markdown을 렌더링하지 않음
- [x] 1.4 수정 전 코드(origin/main 5804c1ee 사본)에서 F-WAE-01~06 재현 — 답은 글뿐이며 범위에 취소선 적용(record.md)

## 2. 근거 수집(서버)

- [x] 2.1 `server/lib/webEvidence.js` — 항목 정리(cleanItem) · 자를 영역(clipOf) · 값 대조(seenOn) · 연 페이지(visit) · 참고 자료(sourcesOf) · 에이전트용 형식(toAgent · AGENT_NOTE) · 답 하나에 모으기(forAnswer) · 끄기(evidenceOn)
- [x] 2.2 `browser.js` — `keep_evidence` 도구(한 번에 같은 페이지의 여러 항목 수집, 6개까지), 시스템 지시 한 줄(EVIDENCE_RULE), `toolsOf(task)`(PRO_BROWSER_EVIDENCE=0이면 제외), 매 턴 연 페이지 기록, keepEvidence(출처 = 현재 페이지 · 값 대조 · 자르기 · 메모 한 줄 · 작업 기록 `evidence`), 결과에 evidence · sources 포함, 진척으로 집계, 실행 기록 한 줄
- [x] 2.3 `browserServer.js` PageDriver.clipShot — 요소 상자 또는 화면 비율 → JPEG(비밀번호 칸을 칠하고, 90KB를 넘으면 품질을 낮춰 한 번 더 시도)
- [x] 2.4 `agentBrowser.js` — resultShape에 evidence(그림 없이) · sources · evidence_note 포함(본판 채팅 작업은 제외), markDelivered에 deliveredAt 추가, evidenceOfTurn(해당 턴의 답에 한 번만)
- [x] 2.5 `agent.js` — 에이전트 턴의 최종 답과 Lite 브라우저 턴의 결과 메시지에 `content.evidence` 추가(질문하는 · 중단된 · 대체된 답 제외)
- [x] 2.6 실제 모델 측정에서 발견한 사항 수정: 같은 페이지 · 같은 이름은 교체, 한 페이지에서 세 번까지, 새 항목이 있을 때만 진척으로 집계, 작은 요소는 주변을 포함해 320×160으로 확대, 값은 페이지 글을 한 조각씩 전달하고 그림 영역을 지정하라는 설명

## 3. 답 형식(화면)

- [x] 3.1 `src/components/EvidenceCards.vue` — 「근거 · N개 · M곳에서」 · 카드(그림 → 사진 보기 · 이름 · 값 · 「출처에 없음」 · 근거 한 줄 · 출처 링크) · 참고 자료, PC에서는 두 장씩 · 560px 이하에서는 한 장씩, 밝은 테마 · 밤 테마 변수
- [x] 3.2 `Message.vue` — 글로 된 답 아래(링크 미리 보기 대신) · 문서 카드 아래

## 4. 범위 표시

- [x] 4.1 `src/markdownCjk.js` doubleTildeOnly(`~~`에만 취소선 적용) — installCjkMarkdown이 함께 등록(safeMarkdown의 두 인스턴스 · 전역 marked), `gradeKit.js`에도 적용

## 5. 시험

- [x] 5.1 단위 `server/test/webEvidence.test.js` WAE-U01~11(실제 Chromium으로 자르는 U11 포함)
- [x] 5.2 시험 사이트 `server/test/fixtures/places.mjs`(가나지도 · 가나몰 — 가상의 가게 · 제품, 그림은 SVG)
- [x] 5.3 Playwright `e2e/tests/feature/web-answer-evidence.spec.js` F-WAE-01~06(PC 1280 · 휴대폰 390 · 밝은 · 밤 테마)
- [x] 5.4 수정 전 코드에서 같은 시험의 실패 기록
- [x] 5.5 실제 모델 1회(위키백과) F-WAE-07 — 근거 켬 · 끔 상태에서 두 번 실행, 시간 · 동작 · 모델 호출 비교
- [x] 5.6 회귀: 서버 단위 시험 전체, 브라우저 관련 Playwright(agent-browser · browser-*), safe-html, `vite build`

## 6. 문서

- [x] 6.1 스펙 델타 `web-answer-evidence`(신규) · `markdown-rendering`(`openspec validate web-answer-evidence --strict`)
- [x] 6.2 design.md(ADR, Mermaid 클래스 · 시퀀스, `check_mermaid.mjs`)
- [x] 6.3 카탈로그 §159, `openspec/specs/web-answer-evidence/e2e/README.md`
- [x] 6.4 CHANGELOG
- [x] 6.5 한국어 문서 윤문(codex astra)
- [x] 6.6 데모 · 구현 설명 영상(일부 공개) → record.md 「영상」

## 7. 독립 검증(spec-check) 이후

- [x] 7.1 사용자 결정 (가) — 기본 켬, 회사가 `PRO_BROWSER_EVIDENCE=0`으로 끔(design 결정 7)
- [x] 7.2 `server/.env.example` · `install/.env.example` · `install/README.md` · `install/docker-compose.yml`에 기본값과 함께 기재
- [x] 7.3 design.md 「여러 사용자 · 여러 대」 · 「배포 변화 없음」 · 「결과」, 그림은 답에 붙인 뒤 · 15분 뒤 메모리에서 삭제, 완료된 작업의 근거만 사용
- [x] 7.4 스펙 델타의 파일 경로를 화면 이름으로 변경, 90KB · 대체 글 · 완료된 작업만 · 본판 채팅 · 링크 미리보기 관련 줄
- [x] 7.5 origin/main 병합(CHANGELOG · 영어 사전은 양쪽 유지, e2e/README는 main 판에 §159 추가) · 단위 · F-WAE 재실행 · `vite build`
- [x] 7.6 `spec-check.sh` 재실행
- [x] 7.7 두 번째 검증의 고칠 것: `link-preview` 스펙 MODIFIED 델타(두 요구의 원문을 그대로 옮기고 예외 「근거 카드가 붙은 답의 링크」와 시나리오를 더함), F-WAE-04 · 05 에 링크 미리보기 단언(근거 카드가 붙은 답에는 없음 · 근거 없는 답에는 있음), 다시 검증

## 8. 사람이 확인할 사항

- [ ] 8.1 운영 환경의 실제 deepagents가 `evidence_note`에 따라 짧은 요약을 작성하는지, 실제 지도 사이트(카카오맵 등)에서 근거 카드가 어떻게 보이는지
- [ ] 8.2 근거 수집으로 늘어난 조사 시간 · 비용이 적절한지(record.md 「시간 · 비용」) — 그렇지 않으면 운영에서 `PRO_BROWSER_EVIDENCE=0`으로 설정
- [x] 8.3 #248(craft-intent-by-judge) · #252 · #253 · #255가 main에 먼저 병합됨 — origin/main을 이 가지에 병합(7.5)
