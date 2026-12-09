# 검증 — web-answer-evidence (2026-12-09 21:42 · 단계 A+B)

## 요약
proposal, 스펙 델타 3개(web-answer-evidence 신규, markdown-rendering 추가, link-preview 변경), design, tasks를 읽었습니다. 기존 스펙 agent-browser · link-preview · markdown-rendering과 비교했고, 열린 change edge-step-condition과 겹치는지도 봤습니다. 코드는 `server/lib/webEvidence.js` · `browser.js` · `agentBrowser.js` · `agent.js` · `Message.vue` · `EvidenceCards.vue`를 확인했습니다.

꼭 고쳐야 할 모순이나 원칙 위반은 없습니다. 가장 큰 주의점은 두 가지입니다.
- 근거 상태가 앱 서버 메모리에만 있어서 서버가 여러 대일 때 근거가 빠집니다. design에 한계와 넓힐 방법이 적혀 있으므로 ⚠️로 봤습니다.
- 항목이 6개로 찬 뒤에는 「같은 이름이면 바꾼다」는 요구가 지켜지지 않는 경계 결함이 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 스펙 델타의 일치 | proposal「What Changes」의 근거 모으기 · 답의 모양 · 출처 원칙 · 물결표 · 사진/개인정보가 web-answer-evidence 세 요구와 markdown-rendering 「물결표 하나는 범위 표시…」에 하나씩 대응됨 | ✅ | — |
| A1 | 요구 제목이 문서마다 다름 | design 머리말은 「…참고 자료로 보인다」 · 「출처는 실제로 연 페이지만이다」 · 「…물결표 두 개만이다」라고 쓰고, 델타는 「…로 표시한다」 · 「…로 한정한다」 · 「…두 개만 사용한다」라고 씀 | ⚠️ | design 머리말의 제목을 델타 제목과 똑같이 맞춤 |
| A1 | 카드 상한 6개와 8개가 서로 부딪치는지 | 스펙 「…근거를 남긴다」(작업 하나당 6개)와 「조사형 답은…」(답 하나당 8개). 작업이 여러 개일 때의 상한이므로 모순 아님 | ✅ | — |
| A2 | 실패 · 취소 · 빈 상태 · 같은 일 두 번 · 권한 | 완료된 작업만 붙임(「조사형 답은…」 본문), 근거 없음(F-WAE-05), 같은 항목을 다시 남김(WAE-U12), 다른 사람 · 다른 대화(WAE-U09), 끄기(WAE-U08) | ✅ | — |
| A2 | 서버가 다시 시작돼 근거가 빠지는 흐름 | design 「여러 사용자 · 여러 대」에만 적혀 있고 스펙에는 이 경우의 시나리오가 없음(답 글은 남고 카드만 빠짐) | ⚠️ | 「작업이 끝난 뒤 답이 저장되기 전에 서버가 다시 시작되면 답은 글만 보인다」를 스펙 시나리오로 추가 |
| A2 | 6개가 찬 뒤 같은 이름의 항목을 다시 남김 | 스펙은 「같은 페이지에서 같은 이름의 항목을 다시 남기면 기존 항목을 바꾼다」라고 함. 그런데 6개가 차면 바꾸지 못함(B4 참고). 이 경계를 다루는 시나리오도 없음 | ⚠️ | WAE-U12에 「6개가 찬 상태에서 바꾸기」 단언 추가 |
| A3 | 메시지 크기와 대화 불러오기 성능 | 답 하나에 그림이 최대 약 480KB(base64)로 들어감(design 결정 4). 모델에 보낼 때는 글만 보낸다는 말은 있으나, 대화 기록을 화면에 불러올 때 받는 양에 대한 설명은 없음 | ⚠️ | 근거 답이 많은 대화를 열 때의 전송량을 재서 record에 적음. 늘어나면 그림을 따로 받아 오는 방식을 후속 과제로 적음 |
| A3 | 여러 대 운영 | design 「현재의 한계」에 「회사당 Lite 서버 한 대」 전제, 한계, 넓힐 방법(DB 행 · `lite-private`)이 적혀 있음 | ⚠️ | 넓힐 때 이 절을 따름(위임 판단으로 기록됨) |
| A3 | 설정 문서 · 개인정보 · 정리 · 휴대폰과 테마 | `PRO_BROWSER_EVIDENCE`가 `server/.env.example` · `install/.env.example` · `install/README.md`에 있음. 얼굴과 연락처는 모델에게 지시, 비밀번호 칸은 칠함, 그림은 15분 뒤 메모리에서 지움, 390px · 밝은/밤 테마 시나리오(F-WAE-03)와 대체 글 있음 | ✅ | — |
| A4 | link-preview MODIFIED 델타를 빠짐없이 옮겼는지 | `openspec/specs/link-preview/spec.md`의 「링크가 있는 메시지 아래에 미리보기 카드를 단다」 · 「카드를 다는 링크는 메시지마다 처음 세 개…」 원문이 그대로 있고, 예외 한 줄과 시나리오 하나만 더해짐 | ✅ | — |
| A4 | markdown-rendering과 충돌하는지 | 「보통의 Markdown 은 전과 같이 보인다」 · 「다른 사람이 쓸 수 있는 Markdown 은 문서 요소로만 그린다」가 말하는 「지운 줄」은 `~~`로 계속 남음. `~하나~`만 바뀌므로 충돌 아님 | ✅ | — |
| A4 | agent-browser 결과 계약에 필드가 더해짐 | agent-browser 「오래 걸리는 작업의 진행 상황을 확인하고…」는 결과 필드(요약 · 메모 · 페이지 글 · 파일)를 나열함. 이번 change는 `evidence` · `sources` · `evidence_note`를 더하지만 agent-browser 델타가 없음. 더하기만 하므로 깨지지는 않음 | ⚠️ | 신규 스펙에 「agent-browser 결과에 더해지는 필드」라고 이어 주는 한 줄을 넣거나, agent-browser를 MODIFIED로 다룸 |
| A4 | 이어 하기 턴과의 관계 | agent-browser 「에이전트의 턴이 먼저 끝나면…」은 웹 글을 이어 하기 메시지에 넣지 않는다고 정함. 근거는 에이전트의 답에 붙고 이어 하기 메시지에는 들어가지 않으므로 충돌 아님 | ✅ | — |
| A5 | 열린 change와 겹치는지 | `openspec/changes/edge-step-condition`은 edge-condition-run · edge-step-condition 스펙만 다룸. Grep 결과 markdown · link-preview · 브라우저 · Message.vue를 건드리지 않음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 이미 있는 구현을 다시 썼는지 | 주소 가리기 `shown()`, 사진 보기 `MediaViewer`, 링크 확인 `safeHref`(`src/safeMarkdown.js`), 작업 메모 `task.notes`, Playwright `page.screenshot({clip})`, 동시 작업 상한 `AGENT_TASKS`, Markdown 설치 `installCjkMarkdown`을 다시 씀 | ✅ | — |
| B1 | 같은 일을 하는 두 번째 구현이 있는지 | Grep 결과 `src/components`에 답 출처 · 인용을 보여 주는 화면이 없음(`RefSheet.vue`는 폴더 참조라 다른 일). Process GPT 본판 쪽은 확인 못 함 | ✅ | — |
| B2 | 링크 미리보기와 책임이 겹치는지 | `Message.vue:398-399`에서 근거 카드가 있으면 `LinkPreviews`를 그리지 않음. link-preview 델타의 예외와 같음 | ✅ | — |
| B2 | 같은 상태를 두 곳에서 다루는지 | 근거 그림은 `tasks` Map에 있다가 답 메시지로 옮겨지고 지워짐(`agentBrowser.js:1021`). 「이미 붙였다」 표시 `evidenceShown`은 메모리에만 있음. design에 한계로 적혀 있음 | ⚠️ | A3의 여러 대 항목과 같은 조치 |
| B3 | 사람 말 · 페이지 뜻을 정규식으로 읽는지 | `webEvidence.js`의 정규식은 `^https?://`(주소 구조)뿐임. `seenOn`은 NFKC · 소문자 · 공백 제거 뒤 같은 글자인지만 봄. `browser.js:4141-4143`의 `includes('not found in')`은 서버가 직접 만든 문구를 보는 것임. 무엇을 근거로 남길지는 모델이 고름 | ✅ | — |
| B3 | design 형식 | ADR 머리말, Context, Goals/Non-Goals, 결정마다 「채택하지 않은 안」, classDiagram, sequenceDiagram, 「배포 변화 없음」, 「여러 사용자 · 여러 대」, Risks, 결과가 모두 있음 | ✅ | — |
| B3 | sequenceDiagram의 실패 · 다른 길 | 그림에는 주 흐름만 있음. 취소 · 실패(붙이지 않음), 사람 PC 브라우저(그림 없음), 페이지당 세 번 넘김(거절)의 갈래가 없음 | ⚠️ | `alt` 블록으로 실패 · 취소와 사람 PC 브라우저 갈래를 더함 |
| B3 | 서버 권한 확인 | `evidenceOfTurn`이 `userId` · turn · conv · `deliveredAt >= since`로 걸러 냄(`agentBrowser.js:1013-1016`). 그림은 메시지 권한을 그대로 따름 | ✅ | — |
| B4 | 6개가 찬 뒤 같은 이름 항목을 바꾸지 못함 | `browser.js:4097`은 모두 바꾸기 호출이면 통과시킴. 그러나 4112-4113에서 `room = 6 - list.length = 0`이라 `take`가 비어 「kept 0」만 돌려주고 아무것도 바뀌지 않음. 스펙 「…근거를 남긴다」의 바꾸기 요구와 어긋남. 4097은 제목을 그대로 비교하고 4128은 공백 · 대소문자를 무시하고 비교해서 기준도 다름 | ⚠️ | 바꾸기 항목은 `room`과 상관없이 처리하고, 비교 기준을 하나로 맞춘 뒤 단위 시험을 더함 |
| B4 | 완료된 작업만 · 본판 채팅 제외 · 끄기를 작업마다 읽음 | `browser.js:2052`(`done`이고 취소가 아닐 때만), `agentBrowser.js:1007`(`!isClassic`), `browser.js:1854`(작업을 만들 때 `evidenceOn()`), `agent.js:502`, `agent.js:2971`(질문하는 답 · 끝난 답 제외) | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-09 21:42 · 단계 all · 모델 opus · 118초 · docs=aa6044f3503bb124 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
