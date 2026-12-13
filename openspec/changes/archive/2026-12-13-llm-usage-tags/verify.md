# 검증 — llm-usage-tags (2026-12-13 20:54 · 단계 A+B)

## 요약
proposal · 스펙 델타(6개 요구) · design · tasks, 관련 기존 스펙(`llm-model-compat` · `speech-to-text` · `chat-file-read`), 그리고 변경된 코드(`server/lib/usage.js` · `llm.js` · `llmKeys.js` · `agentMeta.js`), `docs/llm-usage-tags/README.md`, `server/.env.example` 를 읽었습니다. 원칙 위반이나 기존 스펙과의 충돌은 찾지 못했습니다. 가장 큰 지적은 proposal 이 아직 「사람 = OpenAI `user` 필드(end_user)」라고 말한다는 점입니다. 스펙과 design 결정 2 는 사용자 결정에 따라 「사람 = `user:` 꼬리표, end user 는 대지 않음」으로 바뀌었는데, proposal 만 옛 내용으로 남았습니다. 이 결정은 design 에 까닭과 함께 적혀 있어 ⚠️ 로 봤습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal 과 스펙이 사람을 다르게 보냄 | proposal 「What Changes」 1 은 사람을 `user` 필드(→ LiteLLM end_user)로 보낸다고 함. 스펙 「사람은 LiteLLM 의 end user 가 아니라 user 꼬리표로 센다」와 design 결정 2(2026-12-13 사용자 결정)는 반대로 정함 | ⚠️ | proposal 의 해당 줄을 고치거나 「사용자 결정으로 바뀜(design 결정 2)」이라는 주석을 단다 |
| A1-2 | 꼬리표 값과 시나리오 수치가 맞는가 | LUT-E-01 의 호출 수를 더해 봄: feature 합 10 = tenant 7+3 = user 4+3+1+2. UT-01~06 의 꼬리표 순서는 `labels()` 순서(feature·job·project·tenant·user)와 같음 | ✅ | — |
| A1-3 | 일 → 기능 표의 기준이 두 곳 | 요구 1 은 「운영 문서의 목록이 기준」이라 하고, 요구 2 는 스펙 안에 목록을 직접 둠. 코드 `JOBS` 까지 셋이 따로 있음(UT-07 은 코드와 스펙 목록만 견줌) | ⚠️ | 기준 하나를 정해 적는다(예: 스펙 목록이 기준, 운영 문서는 옮겨 적은 것) |
| A2-1 | 주요 흐름의 시나리오 | 사람의 요청 UT-01, 뒷일 · 타이머 · 도구 서버 UT-02, 프로젝트 UT-03, 개인정보 UT-04, `user` 필드를 거절하는 끝점 UT-05, 키 모드 UT-06, deepagents 동시 요청 · 꼬리표 없음 DA-UT-01 | ✅ | — |
| A2-2 | 번역 · 받아쓰기 · 회의 통역의 시나리오 없음 | 요구 1 의 적용 대상에 들어 있음. tasks 1.4 에는 시험 ID 가 없음 | ⚠️ | UT 하나를 더하거나, 기존 UT 에 「음성 · 번역 호출도 같은 머리」를 AND 로 넣는다 |
| A2-3 | 예전 deepagents · LiteLLM 이 아닌 끝점(실패 · 다른 길) | 요구 「에이전트(deepagents)에 맡긴 일도…」의 「예전 deepagents 는 무시」, 요구 1 「모르는 머리를 무시」 | ✅ | — |
| A3-1 | 개인정보 | 요구 「꼬리표에는 id 와 정해진 낱말만 간다」, 코드의 `usage.js` 꼴 검사(WORD · ID · TENANT)는 뺄 뿐 다듬지 않음 | ✅ | — |
| A3-2 | 사람 id 의 보관 · 삭제 | `user:<id>` 가 LiteLLM SpendLogs · DailyTagSpend 에 남음. 운영 문서 137행은 보관 설정만 안내하고, 사람(계정)을 지울 때의 처리는 적혀 있지 않음 | ⚠️ | 운영 문서에 「계정을 지워도 LiteLLM 집계에 id 가 남는다 — 가명 id 이며 보관 기간은 LiteLLM 설정을 따른다」를 한 줄 적는다 |
| A3-3 | 여러 회사 · 여러 대 | 회사는 요청별 맥락(`config.tenantId` = tenantStore)에서 오고, 사람 · 기능은 AsyncLocalStorage 에서 옴. design 「여러 사용자 · 여러 대일 때」 | ✅ | — |
| A3-4 | 운영 설정 · 문서 | 새 환경 변수 없음. `server/.env.example` 38–39행과 운영 문서가 보는 법 · `enable_tag_filtering` · `reject_clientside_metadata_tags` 를 안내함 | ✅ | — |
| A4-1 | 기존 스펙과 충돌 | `openspec/specs` 를 LiteLLM · 사용량 · `PRO_LLM_KEYS` · `metadata.tags` 로 Grep 함. 사용량 · 꼬리표 capability 는 없음. `llm-model-compat` 「모델이 거절한 temperature 는 빼고 다시 보내며…」와 겹치지 않음(이번 판은 다시 보내지 않음) | ✅ | — |
| A4-2 | 기존 스펙과 이어지는 곳 | `chat-file-read` 의 「회사 B 의 문맥(모델 · 키 · 사용량)」은 이 change 의 「작업 파드는 회사 · 사람 · 일 이름을 잇는다」와 맞음. `speech-to-text` 의 받아쓰기는 머리만 하나 더 붙음. MODIFIED 델타는 없음(ADDED 만) | ✅ | — |
| A5 | 열린 다른 change | `openspec/changes/*`(archive 제외)에 다른 change 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 이미 있는 맥락을 다시 씀 | `server/lib/usage.js` 의 AsyncLocalStorage · `featureOf` 를 넓힘. `asUser` 에 인자 하나를 더함. 키 모드 `llmKeys.js current()` 의 tags 도 `labels()` 에서 옴(40행). 두 번째 구현 없음 | ✅ | — |
| B1-2 | deepagents 로 넘기는 길 | 모든 `/chat/stream` 이 지나는 `agentMeta.js` 도우미 하나에 `labelMeta()` 를 넣음(49행). 이미 있는 metadata 길을 다시 씀 | ✅ | — |
| B1-3 | deepagents 쪽 구현 | `core/llm/usage_tags.py` 는 다른 저장소(PR #23)라 직접 읽지 못함 | ⚠️ | 확인 못 함 — deepagents PR 검수에서 확인한다 |
| B2-1 | 키 모드의 계약 변화 | 키 모드의 본문 `metadata.tags` 가 `feature:` 하나에서 job · project · tenant · user 까지 늘어남. 이를 다룬 기존 스펙은 없음. 예산 확인이 늦어질 위험은 design 「Risks」에 적힘 | ⚠️ | 키 모드를 켜는 change 에서 지연을 잰다(design 에 적힌 대로) |
| B2-2 | 같은 상태를 두 곳에서 다룸 | 꼬리표는 `labels()` 한 곳이 만들고, 머리(`usageHeaders`) · 본문(`bodyTags`) · deepagents(`labelMeta`)는 그 결과만 씀 | ✅ | — |
| B3-1 | 뜻을 규칙으로 읽는가 | `usage.js` 70–72행의 정규식은 id · 낱말의 꼴(구조) 검사. `featureOf` 는 URL 경로의 영역(구조). 사람 말을 읽는 코드는 없음 | ✅ | — |
| B3-2 | design 형식 | ADR 머리말 · Context · Goals/Non-Goals · Decisions · classDiagram · sequenceDiagram(키 모드 · 예전 deepagents · 다른 끝점의 alt/opt) · 「배포 변화 없음」 · 여러 사용자 · 여러 대 · Risks · 결과가 모두 있음. 다만 결정 5(개인정보)와 결정 7(보는 법)에는 「고르지 않은 안」이 없음 | ⚠️ | 두 결정에 「고르지 않은 안」을 한두 줄씩 더한다(예: 다듬어 보내기, 사용량 화면 만들기) |
| B3-3 | 공개 저장소에 운영 정보 | design 「Context」가 운영 LiteLLM 의 서비스 키 이름(`process-gpt`, 비밀값 아님), 여러 서비스가 키 하나를 같이 쓴다는 것, 그리고 LiteLLM end user 캐시의 동작을 적음. 비밀값 · 실제 사람 이름은 없음(시험 이름은 꾸민 것) | ⚠️ | 키 이름은 「공유 서비스 키」로 일반화하는 것을 검토한다 |
| B4-1 | 요구와 설계의 대응 | 요구 1 → 결정 1, 사람 요구 → 결정 2, 일(job) 요구 → 결정 3, 프로젝트 요구 → 결정 4, 개인정보 요구 → 결정 5, deepagents 요구 → 결정 6, 보는 법 → 결정 7. 설계에만 있는 일은 없음 | ✅ | — |
| B4-2 | 키 모드의 deepagents 꼬리표 | design 결정 6 은 「키 모드에서 deepagents 로 가는 `llm_tags` 에 `pool:extra` 가 없다」고 함. 스펙 deepagents 요구는 「그 요청의 꼬리표」라고만 해서 그 차이가 드러나지 않음 | ⚠️ | 스펙 deepagents 요구에 「`pool:extra` 는 넘기지 않는다」를 한 줄 적는다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-13 20:54 · 단계 all · 모델 opus · 90초 · docs=d4ddc2e722323caf · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
