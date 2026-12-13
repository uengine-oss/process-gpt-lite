# 검증 — llm-usage-tags (2026-12-13 19:42 · 단계 A+B)

## 요약
proposal · 스펙 델타(새 capability, ADDED 6) · design.md · tasks.md를 읽었습니다. 관련 기존 스펙(`llm-model-compat`, `chat-file-read`, `mail-reply-review`의 deepagents metadata)과 구현 코드(`server/lib/usage.js` · `llm.js` · `config.js`)도 대조했습니다. 모순이나 원칙 위반은 없습니다. 가장 중요한 지적은 하나입니다. 운영은 LiteLLM 가상 키 하나를 여러 서비스가 같이 쓰기 때문에 사람별 집계가 흐려질 수 있습니다. design도 이것을 「사용자 결정」으로 남겼으므로 사람에게 물어야 합니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 스펙의 싣는 길 | proposal은 「본문 `metadata.tags` 또는 `x-litellm-tags`, 확인해 고른다」고 했습니다. 스펙 「모든 모델 호출은 … 꼬리표와 사람을 달고」는 머리로 정했고, 키 모드에서만 본문에도 넣습니다. | ✅ | proposal이 열어 둔 선택을 스펙이 확정한 것이라 모순이 아닙니다. |
| A1-2 | 이어받기 규칙과 시나리오 | 「사람이 지금 부르지 않은 일은…」에는 「안쪽 이름이 이긴다 · 주지 않으면 이어받음」이 있습니다. UT-02의 4번째 호출은 `feature:mail,job:mail_poll`입니다. | ✅ | 규칙과 시나리오가 서로 맞습니다. |
| A1-3 | 키 모드에서 deepagents 꼬리표 | 「에이전트(deepagents)에 맡긴 일도 같은 꼬리표로」는 「그 요청의 꼬리표」를 넘긴다고 합니다. design 결정 6에 따르면 키 모드에서 `llm_tags`에는 `pool:extra`가 없어 Lite 자신의 호출과 다릅니다. | ⚠️ | design에는 위임 판단으로 적혀 있습니다. 스펙 본문에도 「키 모드의 `pool:extra`는 넘기지 않는다」를 한 줄 적으면 좋습니다. |
| A1-4 | 회사 꼴이 정의되지 않음 | 「꼬리표와 사람에는 id와 정해진 낱말만」에는 「회사: 회사 id 꼴」이라고만 있고 꼴을 정의하지 않습니다. 기능 · 사람은 길이와 문자를 적었습니다. | ⚠️ | 허용 문자와 길이를 적어 시험할 수 있게 합니다. 코드에서는 영문 · 숫자 · `._-`, 64자입니다. |
| A2-1 | 요구마다 시나리오가 있는가 | UT-01~07, LUT-E-01, DA-UT-01이 있습니다. 빈 값 · 개인정보(UT-04), 거절하는 끝점(UT-05), 동시 요청(DA-UT-01), 예전 deepagents(본문)를 다룹니다. | ✅ | — |
| A2-2 | 시나리오가 빠진 SHALL | 요구 1의 「받아쓰기 · 회의 통역 음성 · 실시간 번역(본문 JSON 없음 → 머리만)」에 시나리오가 없습니다. 요구 2의 「브라우저 작업은 어디서 시작했든 `browser`, 주인이 사람」도 UT-07이 이름의 존재만 봅니다. | ⚠️ | 음성 호출의 머리를 보는 시나리오 1개와 예약 작업에서 시작한 브라우저 단계의 꼬리표를 보는 시나리오 1개를 더합니다. |
| A2-3 | LiteLLM이 아닌 끝점(OpenAI 직결) | 요구 1의 본문(「모르는 머리를 무시」)과 UT-01의 「본문에 `metadata`가 없다」가 있습니다. | ✅ | 설치판의 기본 경로가 깨지지 않는다는 점은 이 둘로 확인됩니다. |
| A3-1 | 개인정보 | 요구 「꼬리표와 사람에는 id와 정해진 낱말만」, UT-04, LUT-E-01 AND(「`@` · 이름 · 한글이 없다」)가 있습니다. 사람 id(UUID)는 `user`로 제공자(Anthropic `metadata.user_id`)까지 갑니다. design 결정 2가 「무작위 UUID」라고 까닭을 적었습니다. | ✅ | — |
| A3-2 | 여러 사용자 · 여러 대 | 맥락은 요청마다 다릅니다(AsyncLocalStorage / contextvar). 회사는 요청마다 `config.tenantId` getter로 정해집니다(`server/config.js:34`). `noUser`는 서버마다 메모리에서 배우는데, 기존 temperature 학습과 같아 손해는 400 한 번입니다. | ✅ | — |
| A3-3 | 저장 공간 · 꼬리표 수 | design 「여러 사용자 · 여러 대일 때」와 Risks에 하루 수백 줄 수준, 보관은 LiteLLM 설정을 따른다고 적혀 있습니다. | ✅ | — |
| A3-4 | 운영 설정 · 문서 | 새 환경 변수는 없습니다. `server/.env.example:39` 안내와 `docs/llm-usage-tags/README.md`(보는 법 · 공유 키 주의)가 있습니다. | ✅ | — |
| A3-5 | 공개 저장소의 운영 정보 | proposal · design · 운영 문서에 운영 비용($121), 운영 LiteLLM 설정값(`reject_clientside_metadata_tags` 꺼짐), 「서비스 키 `process-gpt` 하나를 여러 서비스가 같이 씀」이 적혀 있습니다. 비밀값은 아니지만 운영 구성 정보입니다. | ⚠️ | 공개 문서에서는 키 별칭과 운영 설정 상태를 「운영 설치에서는」 정도로 일반화하는 것을 검토합니다. |
| A4-1 | 기존 스펙과의 충돌 | `llm-model-compat` 「모델이 거절한 temperature는 빼고 다시 보내며 이를 기억한다」와 같은 방식(UT-05)이라 충돌하지 않습니다. `chat-file-read` 「작업 파드는 … 회사 B의 문맥(모델 · 키 · 사용량)」은 「대기열 일은 회사 · 사람 · 일 이름만 잇는다」와 맞습니다. | ✅ | — |
| A4-2 | deepagents metadata | `mail-reply-review`의 `metadata.hidden_tools` 계약에 `llm_tags` · `llm_user`를 더하기만 합니다. | ✅ | MODIFIED 델타가 없어 옮겨 적은 것을 따로 볼 필요도 없습니다. |
| A5 | 열린 다른 change | `openspec/changes/*`에는 이 change뿐입니다. | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 맥락 재사용 | 이미 있는 AsyncLocalStorage(`server/lib/usage.js` `withUsage` · `featureOf`)를 넓혔고 새 저장소는 없습니다(design 결정 3). | ✅ | — |
| B1-2 | 키 모드 · deepagents 길 재사용 | 키 모드 꼬리표는 `llmKeys.js`가 같은 `labels()`를 씁니다. deepagents에는 이미 있는 metadata 도우미(`agentMeta.js`)로 넘깁니다. 「거절하면 빼고 기억」은 기존 `quirks`(`server/lib/llm.js:23-63`)에 `noUser`만 더했습니다. | ✅ | — |
| B1-3 | Process GPT 본판의 같은 장치 | design은 deepagents에 X-LLM-Tags를 읽는 곳이 없음을 확인했습니다. 본판의 다른 서비스에 비슷한 꼬리표 장치가 있는지는 문서에 없습니다. | ⚠️ | 확인하지 못했습니다. 본판에 사용량 꼬리표 규약이 있으면 이름 규칙(`feature:`/`job:`)을 맞출지 한 줄 적습니다. |
| B2-1 | 상태 · 책임 중복 | 꼬리표는 `labels()` 한 곳에서 만들고, 머리 · 본문 · deepagents metadata는 그 결과를 씁니다. 집계는 LiteLLM에만 있습니다. | ✅ | — |
| B2-2 | 기존 사용량 읽기(키 모드 `feature:%`) | design 결정 7은 「그대로 둔다. 키가 꺼진 운영에서는 0」이라고 합니다. proposal What Changes 3은 「키 모드가 아니어도 읽히는지 본다」고 했습니다. | ⚠️ | 확인한 결과(읽히지 않음 · 화면은 범위 밖)가 design에 까닭과 함께 있습니다. 기존 사용량 화면이 운영에서 0으로 보인다는 점을 운영 문서에도 적으면 좋습니다. |
| B3-1 | 뜻을 코드로 읽는가 | 기능 · 일은 주소 영역 표와 고정된 일 이름 목록으로 정합니다. 둘 다 구조입니다. 사람 말에서 짐작하는 안은 design 결정 3에서 거절했습니다. `noUser` 정규식은 API 오류의 기계 문구를 읽는 것이라 기존 quirks와 같은 부류입니다(design 결정 2에 까닭이 있음). | ✅ | — |
| B3-2 | design 형식 | ADR 머리말, Context, Goals/Non-Goals, 결정마다 「고르지 않은 안」, classDiagram, sequenceDiagram(user 거절 · 키 모드 · 예전 deepagents · LiteLLM이 아닌 끝점), 「배포 변화 없음」, 여러 사용자 · 여러 대 절, Risks, 결과가 모두 있습니다. | ✅ | — |
| B3-3 | 스펙 작성 규칙 | 스펙에는 내부 함수 · 경로가 없습니다. 외부(LiteLLM) 테이블 이름 · 설정 키 · 머리 이름만 있습니다. | ✅ | — |
| B4-1 | 설계와 요구의 일치 | 요구 6개가 결정 1~7에 대응합니다. 프로젝트가 번지지 않는 것은 결정 4와 UT-03, `system`은 결정 2와 LUT-E-01이 맞춥니다. 대기열 일에서 프로젝트를 잇지 않는다는 점은 스펙과 Risks가 같은 말을 합니다. | ✅ | — |
| B4-2 | 설계에만 있는 동작 | 「웹소켓 · LISTEN으로 들어온 일은 만든 맥락을 이어받고, 아니면 `other`」가 Risks에만 있습니다. | ⚠️ | 결과는 `feature:other`로 관찰할 수 있습니다. 스펙 요구 1의 「모르면 `other`」로 덮이지만 한 줄 예시를 두면 좋습니다. |

## 고칠 것
없음

## 사람에게 물을 것
1. **사람별 집계를 믿으려면 Lite에 전용 가상 키를 줄 것인가** (design Risks 「공유 키에서 사람별 보기가 흐려짐」, 「사용자 결정」으로 남김)
   - 배경: 운영에서는 Lite, deepagents, 다른 Process GPT 서비스가 LiteLLM 가상 키 하나를 같이 씁니다. 이 키로 사람을 밝히지 않은 다른 서비스의 호출은 LiteLLM이 그 키에서 처음 본 Lite의 한 사람 몫으로 셀 수 있습니다. 꼬리표와 비용 합계는 영향을 받지 않습니다.
   - 안 A: Lite(와 deepagents)에 전용 가상 키(`PRO_LLM_API_KEY`)를 발급합니다. 사람별 Customer Usage를 믿을 수 있지만 운영 키 관리가 늘어납니다.
   - 안 B: 사람을 end user 대신 꼬리표 `user:<id>`로 보냅니다. 다른 서비스와 섞이지 않지만 LiteLLM의 Customer Usage와 사람별 예산을 쓰지 못합니다. proposal의 「사람은 `user` 필드로」와도 다릅니다.
   - 안 C: 지금대로 둡니다. 사람별 보기는 참고용으로만 쓰고 운영 문서의 경고로 대신합니다.

판정: 고칠 것 0 · 물을 것 1

<!-- spec-check · 2026-12-13 19:42 · 단계 all · 모델 opus · 94초 · docs=53df54ae279a018d · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
