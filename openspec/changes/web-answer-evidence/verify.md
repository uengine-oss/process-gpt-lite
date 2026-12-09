# 검증 — web-answer-evidence (2026-12-09 21:19 · 단계 A+B)

## 요약
proposal · 스펙 델타 2개(web-answer-evidence 신규, markdown-rendering ADDED) · design · tasks를 읽었습니다. 관련 기존 스펙(markdown-rendering · agent-browser · messenger-one-list)과 변경된 코드(`server/lib/webEvidence.js` · `agentBrowser.js` · `browserServer.js`)도 대조했습니다.
기능 요구와 재사용은 대체로 잘 되어 있습니다. 가장 중요한 지적은 세 가지입니다.
- design에 「여러 사용자 · 여러 대일 때」 절과 「배포 변화 없음」이 없습니다. 답에 근거를 붙일 때 쓰는 상태가 프로세스 메모리(`tasks` Map)에만 있습니다.
- 새 환경 변수 `PRO_BROWSER_EVIDENCE`가 설명서에 없습니다.
- 스펙 델타에 파일 경로가 들어 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 스펙이 같은 말을 함 (근거는 모델이 고름 · 실제로 연 페이지만 출처 · 사진은 답 안에만 · `~~`만 취소선) | proposal 「What Changes」 ↔ 스펙 3요구 · markdown-rendering ADDED | ✅ | — |
| A1 | 카드 상한: proposal은 「5~6개 · 사진 1~2장」, 스펙은 「작업당 6 · 답당 8 · 항목당 1장」 | proposal 「위임 판단」 · design 결정 4 | ⚠️ | 위임 판단으로 적혀 있으니 그대로 둬도 됩니다. proposal 숫자만 스펙에 맞추면 좋습니다 |
| A1 | 휴대폰 기준 폭이 스펙은 「560px 이하」, tasks 3.1은 「560px 미만」 | 스펙 「조사형 답은 요약 · 항목 카드 · 참고 자료로 표시한다」 · tasks 3.1 | ⚠️ | 한쪽으로 맞춥니다 |
| A2 | 요구마다 관찰 가능한 결과와 시나리오가 있음: 반복 호출 · 화면 전체 요청 · 끄기 · 빈 상태(F-WAE-05) · 답 하나에만 붙음(U06) · 다른 사람 · 다른 대화에는 안 붙음 | 스펙 시나리오 WAE-U03/U08/U12 · F-WAE-05 · U06 | ✅ | — |
| A2 | 작업이 취소 · 실패 · 시간 초과로 끝났을 때 이미 남긴 근거를 붙이는지 정하지 않음 | 스펙 「조사형 답은 …」(질문 · 중단 · 대체된 답만 언급) | ⚠️ | 끝나지 않은 작업의 근거를 붙일지 말지 한 줄과 시나리오를 더합니다 |
| A2 | 그림 하나가 90KB를 넘으면 그림 없이 저장하는 흐름이 design 결정 2에만 있고 스펙에는 없음 | design 결정 2 · 스펙 「브라우저 작업은 … 근거를 남긴다」 | ⚠️ | 스펙에 「넘으면 그림 없이」를 적습니다 |
| A3 | 새 환경 변수 `PRO_BROWSER_EVIDENCE`가 설명서(.env.example · `install/README.md`)에 기본값과 함께 적혀 있지 않음. 코드 · 시험 · CHANGELOG에만 있음 | Grep 결과: `server/lib/webEvidence.js:37`. `install/README.md`의 브라우저 변수 표(`PRO_BROWSER_STALL_MS` 등)에 없음 | ❌ | .env.example과 `install/README.md` 표에 「기본 켬, `0`이면 끔」을 추가합니다 |
| A3 | 그림이 base64로 대화 메시지 안에 영구히 남음(답당 약 480KB). 저장 공간과 정리 기준이 스펙에 없음 | 스펙 「조사형 답은 …」 마지막 항목 · design Risks 「메시지 크기」 | ⚠️ | 메시지 보존 정책을 따른다는 사실, 대화를 지울 때 함께 지워진다는 점을 한 줄 적습니다 |
| A3 | 권한: 그림은 그 메시지를 볼 수 있는 사람만 봄. 링크는 웹 주소만, `noopener noreferrer`. 주소의 토큰은 가림 | 스펙 「출처는 실제로 연 페이지로 한정한다」 · design 결정 4 | ✅ | — |
| A3 | 접근성: 카드 그림 단추의 대체 글(이름)과 키보드 조작은 Esc만 적혀 있음 | 스펙 F-WAE-02 | ⚠️ | 그림 단추에 항목 이름을 대체 글로 쓴다고 적습니다 |
| A4 | 스펙 델타에 파일 경로가 들어 있음: `src/safeMarkdown.js` · `src/components/context/gradeKit.js`, 시나리오의 「record.md」. config 규칙은 specs에 파일 경로를 쓰지 않게 함 | markdown-rendering 델타 「물결표 하나는 범위 표시이며 …」 · web-answer-evidence F-WAE-07 · `openspec/config.yaml` rules.specs | ❌ | 화면 이름(「내 PC의 CLI 대화」 · 「공개 등급 화면」)만 남기고 경로를 뺍니다. 측정 기록은 tasks로 옮깁니다 |
| A4 | 기존 markdown-rendering 「보통의 Markdown 은 전과 같이 보인다」의 「지운 줄」 규칙을 좁히는데, ADDED로만 냄 | `openspec/specs/markdown-rendering/spec.md` | ⚠️ | 충돌은 아닙니다. 그 요구를 MODIFIED로 옮겨 「지운 줄 = `~~`만」을 같은 곳에 적으면 좋습니다 |
| A4 | agent-browser 「Process GPT 채팅방에서 호출한 브라우저 작업은 Lite에 아무것도 남기지 않고 …」: design은 본판 작업(classic)에서 근거를 빼지만 새 스펙에는 그 예외가 없음 | design 결정 4 · 신규 스펙 「조사형 답은 …」 | ⚠️ | 스펙에 「본판 채팅 작업은 근거를 붙이지 않는다」 한 줄과 시나리오를 둡니다 |
| A4 | 출처 링크 규칙이 기존 「링크와 파일 주소는 웹 주소만 연다」와 같음. messenger-one-list의 「같은 컴포넌트」와도 부딪치지 않음 | markdown-rendering · messenger-one-list | ✅ | — |
| A5 | 열린 change edge-step-condition은 대화 답 · 브라우저 · 마크다운 파일을 건드리지 않음 | `openspec/changes/edge-step-condition/**` Grep 결과 없음 | ✅ | PR #248과 겹치는 부분은 tasks 7.3에 적혀 있습니다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 이미 있는 것을 다시 씀: 사진 보기(MediaViewer), 토큰 가림(`shown`), `safeHref`, 작업 메모(`task.notes`), 비밀번호 칸 칠하기(`SECRET_SELECTOR`, 같은 `page.screenshot`), 작업 카드 `shot`의 base64 방식 | `server/lib/browserServer.js:368-382` · design 결정 2 · 4 | ✅ | — |
| B1 | 새 모듈 `webEvidence.js`와 `EvidenceCards.vue`는 같은 일을 하는 기존 구현이 없음. 「참고 자료」 · 출처 카드도 기존 스펙에 없음 | `openspec/specs` Grep 「참고 자료」 · 「출처 링크」 | ✅ | — |
| B2 | 근거가 있으면 링크 미리 보기를 감춤: 같은 메시지 안에서 두 표시가 겹치지 않게 정함 | design 결정 4 | ✅ | — |
| B3 | design에 「여러 사용자 · 여러 대일 때」 절과 「배포 변화 없음」 문장이 없음(「결과」 절도 없음). 그런데 답에 근거를 붙이는 상태(`delivered` · `deliveredAt` · `evidenceShown` · `result.evidence`)가 앱 서버 프로세스의 메모리 `tasks` Map에만 있음. 서버를 다시 시작하거나, 작업을 받은 서버와 답을 저장하는 서버가 다르면 근거를 잃음. 사람별 · 회사별 상한(근거 그림이 차지하는 메모리)도 적혀 있지 않음 | `server/lib/agentBrowser.js:246` · `:1006-1015` · config context 「설계 원칙」 · rules.design | ❌ | 절을 더합니다. 「지금은 회사당 Lite 서버 한 대 전제」(`docs/browser-parallel-tabs.md`와 같은 전제)라는 사실과 한계(다시 시작하면 근거를 잃음), 늘릴 때는 작업 기록(DB)에 근거를 둔다는 점, 「배포 변화 없음」을 적습니다 |
| B3 | 사람 말이나 페이지 뜻을 코드로 읽지 않음. 값 대조는 글자 포함 여부만 보고(NFKC · 소문자 · 공백), 정규식은 주소 형식(`^https?://`)에만 씀. 무엇을 근거로 남길지는 모델이 고름 | `server/lib/webEvidence.js:96,101,116` · design 결정 1 · 3 | ✅ | — |
| B3 | classDiagram과 sequenceDiagram이 있음. 다만 sequenceDiagram에 실패 · 다른 길(그림 없음 · 출처에 없음 · PC 브라우저 · 끄기)이 그려져 있지 않음 | design 「구성」 · 「흐름」 | ⚠️ | `alt` 갈래로 「clipShot 없음 · 90KB 초과 → 그림 없음」과 「seen:false」를 더합니다 |
| B4 | 요구와 설계가 대체로 맞음: 6/8 상한, 480KB, 세 번 제한, 끄기, 참고 자료 순서 · 8개 | design 결정 1~7 ↔ 스펙 | ✅ | — |
| B4 | 설계에만 있는 일: 본판 작업(classic) 제외, 근거가 있으면 링크 미리 보기를 감춤, 대화 기록을 모델에 보낼 때는 `text`만 보냄. 스펙에는 없음 | design 결정 4 · Risks | ⚠️ | 관찰할 수 있는 것(미리 보기를 감춤 · classic 제외)은 스펙에 올립니다 |

## 고칠 것
1. `PRO_BROWSER_EVIDENCE`를 기본값(켬)과 함께 .env.example과 `install/README.md`의 환경 변수 표에 적습니다.
2. design.md에 「여러 사용자 · 여러 대일 때」 절, 「배포 변화 없음」, 「결과」 절을 더합니다. 근거 상태가 앱 서버 메모리(`agentBrowser.js`의 `tasks` Map)에만 있다는 한계(다시 시작하거나 서버가 여러 대이면 근거를 잃음), 회사당 한 대라는 전제, 늘릴 때 상태를 DB(작업 기록)로 옮기는 방법을 적습니다.
3. 스펙 델타에서 파일 경로(`src/safeMarkdown.js` · `src/components/context/gradeKit.js` · `record.md`)를 빼고 화면 이름으로 바꿉니다.

## 사람에게 물을 것
1. 근거 수집을 운영에서 **기본 켬**으로 둘지 정해야 합니다. 조사 시간과 모델 호출이 늘어나는 비용 판단이고, tasks 7.2도 사람 확인으로 남겨 두었습니다.
   - (가) 지금처럼 전체 기본 켬, 비용이 문제가 되면 `PRO_BROWSER_EVIDENCE=0`
   - (나) 기본 끔, 원하는 회사만 켬
   - (다) 회사 설정 화면에 항목을 더해 회사별로 고르게 함(이 change 범위가 넓어짐)

판정: 고칠 것 3 · 물을 것 1

<!-- spec-check · 2026-12-09 21:19 · 단계 all · 모델 opus · 95초 · docs=91b8aa3ba83eea92 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
