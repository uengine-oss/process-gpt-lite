# 검증 — web-answer-evidence (2026-12-09 21:38 · 단계 A+B)

## 요약
검토한 문서는 proposal, 스펙 델타 2개(web-answer-evidence 신규, markdown-rendering ADDED), design, tasks, 그리고 지난 검증(verify.md 21:19)입니다. 관련 기존 스펙(link-preview · markdown-rendering · agent-browser)과 바뀐 코드(`server/lib/webEvidence.js` · `agentBrowser.js` · `browser.js` · `src/components/Message.vue` · `EvidenceCards.vue`)도 맞춰 보았습니다. 지난 검증에서 「고칠 것」 3개와 「물을 것」 1개가 나왔는데, 넷 다 반영됐습니다(설명서에 환경 변수 추가, design에 「여러 사용자 · 여러 대」 · 「배포 변화 없음」 · 「결과」 절 추가, 스펙에서 파일 경로 제거, 기본 켬은 사용자 결정 (가)로 정함).
새로 찾은 가장 중요한 지적은 하나입니다. 기존 스펙 link-preview의 「링크가 있는 메시지 아래에 미리보기 카드를 단다」(SHALL)와 새 스펙이 부딪칩니다. 새 스펙은 근거 카드가 붙은 답에서 링크 미리보기를 표시하지 않는다고 정했는데(코드 `Message.vue:398-399`도 그렇게 동작), link-preview 스펙을 MODIFIED로 고치지 않았습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 스펙이 같은 말을 함: 근거는 모델이 고름, 실제로 연 페이지만 출처, 사진은 답 안에만, `~~`만 취소선. 메신저 · Home 알림은 Markdown을 렌더링하지 않는다고 스펙에서 분명히 함 | proposal 「What Changes」 ↔ 신규 스펙 3요구 · markdown-rendering ADDED | ✅ | — |
| A1 | 사진 수: proposal은 「항목당 1~2장 · 카드 5~6개」, 스펙 · design은 「항목당 1장 · 작업당 6 · 답당 8」 | proposal 「위임 판단」 · design 결정 4 | ⚠️ | 위임 판단으로 적혀 있으니 그대로 둬도 됩니다. proposal 숫자만 스펙에 맞추면 좋습니다 |
| A1 | WAE-U03은 화면 전체를 요청하면 「가운데 부분」만 남긴다고 하고, design 결정 2는 「넓으면 가운데, 길면 위쪽」 | 신규 스펙 시나리오 WAE-U03 · design 결정 2 | ⚠️ | 시나리오 문구를 「가로는 가운데, 세로는 위쪽」으로 맞춥니다 |
| A2 | 흐름이 대부분 있음: 빈 상태(F-WAE-05), 같은 일을 두 번(WAE-U12), 한도(6 · 8 · 480KB · 세 번), 끄기(U08), 취소 · 실패 · 한도에 걸려 멈춘 작업은 근거 없음, 본판 채팅 작업은 근거 없음, 다른 사람 · 다른 대화에는 안 붙음(U09). 코드도 완료된 작업만 근거를 붙임 | 신규 스펙 「조사형 답은 …」 · `server/lib/browser.js:2052` | ✅ | — |
| A2 | 요구 본문에만 있고 시나리오가 없는 다른 길: 사용자 PC 브라우저 작업(그림 없이 남김), 그림이 90KB를 넘을 때(그림 없이 남김), 화면과 겹치는 부분이 8px 미만일 때 | 신규 스펙 「브라우저 작업은 … 근거를 남긴다」 | ⚠️ | 「그림 없이 남는다」 시나리오 하나에 세 경우를 묶습니다 |
| A3 | 새 환경 변수가 기본값과 함께 설명서에 있음 | `server/.env.example:78` · `install/.env.example:95` · `install/README.md:181,184` · `install/docker-compose.yml:383` | ✅ | — |
| A3 | 권한 · 개인정보: 그림은 메시지 권한을 그대로 따르고 대화와 함께 지워짐. 대체 글 있음. 링크는 웹 주소만, `noopener noreferrer`. 토큰은 가림. 얼굴 · 연락처는 모델이 판단 | 신규 스펙 「조사형 답은 …」 · 「출처는 …」 · `EvidenceCards.vue:13,38-39` | ✅ | — |
| A3 | 여러 대: 「답에 붙이기 전 상태는 앱 서버 메모리에만 있다(서버를 다시 시작하거나 서버가 여러 대이면 근거를 잃음)」는 한계가 design에만 있고 스펙에는 없음. config context는 스펙에도 지금 한 대로 운영한다는 사실과 늘릴 때 바뀌는 점을 적으라고 함 | design 「여러 사용자 · 여러 대」 · `openspec/config.yaml` context 「설계 원칙」 | ⚠️ | 스펙 「조사형 답은 …」에 「서버가 다시 시작되면 그 답에는 근거가 붙지 않고 글만 남는다(회사당 서버 한 대 전제)」 한 줄을 더합니다 |
| A4 | **link-preview 「링크가 있는 메시지 아래에 미리보기 카드를 단다」(SHALL, 에이전트 답 포함)와 충돌.** 그 스펙의 예외 목록(「카드를 다는 링크는 … 뺀다」의 MUST NOT)에 「근거 카드가 붙은 답」이 없음. 새 스펙은 ADDED로만 「링크 미리보기를 따로 표시하지 않는다」를 정했고, 코드도 미리보기를 감춤 | `openspec/specs/link-preview/spec.md:8-15,37-41` · 신규 스펙 「조사형 답은 …」 마지막 항목 · `src/components/Message.vue:398-399` | ❌ | link-preview 「카드를 다는 링크는 …」 요구를 MODIFIED 델타로 옮기고(원문 전부), 예외에 「근거 카드가 붙은 답(출처와 겹침)」과 시나리오를 더합니다 |
| A4 | markdown-rendering 「보통의 Markdown 은 전과 같이 보인다」의 「지운 줄」을 새 요구가 `~~`만으로 좁히는데, ADDED로만 냄 | `openspec/specs/markdown-rendering/spec.md:42` | ⚠️ | 충돌은 아닙니다. 그 요구를 MODIFIED로 옮겨 「지운 줄 = `~~`만」을 같은 곳에 적으면 좋습니다 |
| A4 | agent-browser 「Process GPT 채팅방에서 호출한 브라우저 작업은 Lite에 아무것도 남기지 않고 …」와 맞음. 신규 스펙이 본판 채팅 작업에는 근거를 넣지 않는다고 명시함 | `openspec/specs/agent-browser/spec.md:96-97` · 신규 스펙 「조사형 답은 …」 | ✅ | — |
| A5 | 열린 change edge-step-condition은 브라우저 · 대화 답 · Markdown · 링크 미리보기를 건드리지 않음 | `openspec/changes/edge-step-condition/**`를 Grep한 결과 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 이미 있는 것을 다시 씀: `safeHref`, 앱의 사진 보기(MediaViewer), 토큰 가림(`shown`), 작업 메모(`task.notes`), 비밀번호 칸 칠하기 · `page.screenshot`, 작업 카드 `shot`과 같은 base64 방식, 기존 `AGENT_TASKS` 상한 | `EvidenceCards.vue:9` · `server/lib/browserServer.js:121,374` · design 결정 2 · 4 | ✅ | — |
| B1 | 새 모듈 `webEvidence.js`와 `EvidenceCards.vue`가 하는 일(출처 · 참고 자료 카드)은 기존 구현에 없음 | `src` Grep 「citation · 참고 자료」 → `EvidenceCards.vue` · `Message.vue`만, `RefSheet.vue`는 폴더 참조(다른 일) | ✅ | — |
| B2 | 같은 메시지에서 근거 카드와 링크 미리보기를 둘 중 하나만 표시: 기존 link-preview 계약을 바꾸는데 스펙에 반영되지 않음(A4 ❌와 같은 건) | `Message.vue:398-399` | ⚠️ | A4 조치로 해결됩니다 |
| B2 | 근거 상태(`delivered` · `deliveredAt` · `evidenceShown`)는 기존 `tasks` Map 한 곳에서만 다룸. 두 번째 저장소가 없음. 그림은 답에 붙이거나 15분이 지나면 메모리에서 지움 | `server/lib/agentBrowser.js:247-255,1013-1025` | ✅ | — |
| B3 | 사람 말이나 페이지 뜻을 코드로 읽지 않음. 값 대조는 글자가 들어 있는지만 봄(`includes`, NFKC · 소문자 · 공백 제거). `/^kept (\d+)/`는 자기 도구가 낸 출력 형식을 읽는 것이고, `/^https?:/`는 주소 형식. 무엇을 근거로 남길지는 모델이 고름 | `server/lib/webEvidence.js:96` · `browser.js:2595` · `EvidenceCards.vue:13` | ✅ | — |
| B3 | 여러 사용자 · 여러 대: 상태가 앱 서버 메모리에만 있지만, design에 한계(회사당 한 대 전제)와 확장 방법(DB 행 · 갱신으로 한 번만 가져옴 · `lite-private`)이 적혀 있음. 사람별 · 답별 상한과 메모리 정리도 적혀 있음 | design 「여러 사용자 · 여러 대」 · config rules.design | ⚠️ | 한계를 문서에 적었으므로 ⚠️입니다. 서버를 여러 대로 늘릴 때 같이 옮겨야 합니다 |
| B3 | 형식: classDiagram · sequenceDiagram · 「배포 변화 없음」 · Decisions마다 「채택하지 않은 안」이 있음. 다만 sequenceDiagram에 실패 · 다른 길(그림 없음 · `seen:false` · 끄기 · 답 저장 전 서버 재시작)이 없고, 머리말에 작업 보드 줄이 없음 | design 「흐름」 · 머리말 · config rules.design | ⚠️ | `alt` 갈래로 「clipShot 없음 · 90KB 초과 → 그림 없음」과 「질문하는 · 중단된 답 → evidence 없음」을 더합니다 |
| B4 | 요구와 설계가 맞음: 6/8 상한 · 480KB · 페이지당 세 번 · 끄기를 작업마다 읽음(`evidenceOff`) · 완료된 작업만 · 본판 채팅 작업 제외 · 링크 미리보기 대체 · 문서 카드 아래 배치 | design 결정 1~7 ↔ 스펙 · `browser.js:1854,2052` · `Message.vue:461` | ✅ | — |
| B4 | design 머리말의 요구 제목이 스펙 델타의 제목과 다름(「…로 보인다」 ↔ 「…로 표시한다」, 「실제로 연 페이지만이다」 ↔ 「…로 한정한다」, 「…물결표 두 개만이다」 ↔ 「…두 개만 사용한다」) | design 머리말 「스펙:」 · 스펙 델타 Requirement 제목 | ⚠️ | 머리말을 스펙 제목에 맞춥니다(아카이브 뒤 찾기 쉽게) |

## 고칠 것
1. 기존 스펙 link-preview 「링크가 있는 메시지 아래에 미리보기 카드를 단다」 · 「카드를 다는 링크는 메시지마다 처음 세 개, 코드 안과 이 앱 자신의 링크는 뺀다」는 에이전트 답의 링크에 카드를 달라고 정합니다(SHALL). 그런데 이 change는 근거 카드가 붙은 답에서 링크 미리보기를 감추고, link-preview 스펙에는 아무 델타도 없습니다. `specs/link-preview/spec.md` MODIFIED 델타를 더해 주세요. 예외 목록에 「근거 카드가 붙은 답(출처 링크와 겹침)」을 넣고 시나리오를 하나 둡니다. 원래 요구 본문과 시나리오는 빠짐없이 옮깁니다.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-09 21:38 · 단계 all · 모델 opus · 112초 · docs=1cfa1c691fbb290a · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
