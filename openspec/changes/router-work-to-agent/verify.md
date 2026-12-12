# 검증 — router-work-to-agent (2026-12-12 22:28 · 단계 A+B)

## 요약
proposal · `turn-plan` 델타(MODIFIED 2) · design · tasks와 기존 `openspec/specs/turn-plan/spec.md`를 봤습니다. 변경 코드 `server/lib/shortAnswer.js` · `server/lib/agent.js` · `server/lib/judge.js`도 읽었습니다. 요구와 설계는 서로 맞고, 말뜻은 모델이 정합니다(모델 판정). 설계는 기존 `judge()`를 다시 씁니다. 가장 중요한 지적은 하나입니다. 새 환경 변수 `PRO_ROUTER_TALK_BAR` · `PRO_ROUTER_TALK_MS`가 `server/.env.example`에 없습니다. 이는 원칙 위반입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 델타가 같은 말을 하는가 | proposal 「What Changes」와 델타 「짧은 대화는 처리 방법 판단이 바로 답하고 끝낸다」 모두 「시키는 말이면 짧아도 에이전트로」, `PRO_ROUTER_REPLY` 그대로 둠 | ✅ | — |
| A1 | 시나리오의 전제가 새 정의와 어긋남 | 델타 「메시지를 보내면 몇 초 안에…」 시나리오 「짧은 대화로 읽은 말의 계획은 처리 주체를 기다린다」: 「…회의 메모 좀 정리해 줘」를 짧은 대화로 읽는다고 둠. 새 talk 정의로는 이 말은 일임 | ⚠️ | 「잘못 읽어도」처럼 잘못 읽은 경우의 안전망임을 밝히거나, 예문을 애매한 말로 바꾸기 |
| A2 | 관찰 가능한 결과와 실패 흐름 | 시나리오에 일이라 밝힘 · 두 번째 읽기 실패 · 보이는 글에 대한 일 · 보이는 사실 물음 · 빈 답 · 늦음이 다 있음 | ✅ | — |
| A2 | 두 번째 읽기가 늦을 때의 결과 | 델타는 「시간 초과면 에이전트」만 적음. 라우터는 먼저 reply했는데 판정이 늦을 때 바로 답이 몇 초까지 늦어도 되는지는 없음(design 2절은 「한도 6초」) | ⚠️ | 시나리오나 본문에 「두 번째 읽기는 6초 안, 넘기면 에이전트」를 적기 |
| A3 | 운영 설정 · 문서 | design 9행의 새 설정 `PRO_ROUTER_TALK_BAR`(0.7) · `PRO_ROUTER_TALK_MS`(6000)를 `server/.env.example`에서 Grep했으나 없음(`PRO_ROUTER_REPLY`만 41행에 있음) | ❌ | `.env.example`에 두 값을 기본값 · 설명과 함께 적기 |
| A3 | 비용 · 한도 | reply를 주는 턴마다 판정 모델 호출이 하나 더 생김. design 「Risks · 비용」에 까닭이 적혀 있음(위임 판단) | ⚠️ | 평가 결과와 함께 호출 수를 지켜보기 |
| A3 | 개인정보 · 로그 | `agent.js:1365`, `:1376`은 까닭 · 확률 · 출처 · 글자 수만 남기고 말 자체는 남기지 않음. 판정에는 그 사람의 방 마지막 네 줄만 감 | ✅ | — |
| A3 | 여러 사용자 · 여러 대 | design 「여러 사용자 · 여러 대」: 새 상태 없음. 판정은 턴 하나의 Promise | ✅ | — |
| A4 | MODIFIED가 원래 요구를 빠짐없이 옮겼는가 | `openspec/specs/turn-plan/spec.md:10-41`, `:392-431`과 대조함. 원래 항목 · 시나리오가 모두 있고 바뀐 것은 talk 정의 · 두 읽기 · 시나리오 4개 추가뿐 | ✅ | — |
| A4 | 이웃 요구와의 관계 | `turn-plan` 「처리 방법 판단이 실패하거나 늦어도 요청은 에이전트가 맡는다」를 델타가 그대로 가리키고, 「애매하면 에이전트」와도 같은 방향 | ✅ | — |
| A5 | 열린 다른 change와 겹침 | `openspec/changes/`에 archive 밖의 다른 change 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 판정 재사용 | `shortAnswer.js:10`, `:39`가 기존 `lib/judge.js judge()`를 씀(판정 서버, 없으면 빠른 모델). 다른 앞단 판정과 같은 길. `oddsOf` · 앞단 talk를 쓰지 않은 까닭은 design 2절 (c)(e)에 적힘 | ✅ | — |
| B1 | 직접 답하는 길 재사용 | `replyOffered` · `answeredHere` · `delegate`를 다시 씀(`agent.js:1331-1376`). 같은 일을 하는 두 번째 구현이 아님 | ✅ | — |
| B2 | 설정을 읽는 곳이 둘 | 다른 라우터 설정은 `server/config.js:135`(`llm.routerReply`)에서 읽는데, 새 값은 `shortAnswer.js:16-18`에서 `process.env`를 바로 읽음 | ⚠️ | `config.js`로 옮겨 한곳에서 다루기 |
| B2 | 시간 한도가 「6초」보다 길 수 있음 | `judge.js:121`, `:127-136`: timeoutMs가 판정 서버와 빠른 모델에 따로 걸림. 판정 서버가 있는 설치에서는 최대 약 12초. design 2절은 「라우터와 같은 6초」라고 함(운영은 판정 서버가 없어 6초) | ⚠️ | design에 이 경우를 적거나, readTalk 전체에 하나의 기한을 걸기 |
| B3 | 말뜻을 규칙으로 읽지 않음 | `shortAnswer.js`에는 낱말 · 정규식 판단이 없음. `REPLY_KINDS.includes(args.kind)`는 모델이 고른 enum 값을 보는 구조 검사. `config.js:135`의 정규식은 설정 값을 읽는 것 | ✅ | — |
| B3 | design 형식 | classDiagram · sequenceDiagram · flowchart · 「배포 변화 없음」 · 「여러 사용자 · 여러 대」 절이 다 있음 | ✅ | — |
| B3 | 새 설정 문서 | A3과 같은 지적 | ❌ | (A3 참조) |
| B3 | 공개 저장소 | 시나리오의 「윤가람」 · 「Mira Song」은 기존 스펙의 시험용 인물. 이메일 · 비밀값 없음 | ✅ | — |
| B4 | 설계와 요구의 일치 | 델타의 「두 읽기 모두 대화 · 0.7 · 읽기 실패면 에이전트 · 막히면 라우터 답을 안 보임」이 `replyVerdict` 순서(empty → kind → no-judge → judge)와 `agent.js:1364-1366`에 그대로 있음 | ✅ | — |
| B4 | 「버린다」와 실제 동작 | design 2절은 다른 길로 간 턴에서 판정을 「버린다」고 하지만, `agent.js:1332`의 `talkRead`는 취소되지 않고 끝까지 돎(비용은 Risks에 적힘) | ⚠️ | 「결과만 버리고 호출은 끝까지 돈다」로 고쳐 적거나 AbortSignal 넘기기 |
| B4 | 남은 작업 | tasks 3.3(영상) · 3.4(PR)가 아직 열림. 실제 모델 평가는 오케스트레이터에게 위임(tasks 2.5) | ⚠️ | PR 전에 평가 결과(잘못 답함 0 · 바로 답함 80% 이상) 첨부 |

## 고칠 것
1. `server/.env.example`에 `PRO_ROUTER_TALK_BAR`(기본 0.7, 「대화」로 볼 판정 확률의 기준)와 `PRO_ROUTER_TALK_MS`(기본 6000, 두 번째 읽기를 기다리는 시간)를 설명과 함께 적기. 설치 문서에 환경 변수 목록이 있으면 거기에도 적기(A3 · B3).

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-12 22:28 · 단계 all · 모델 opus · 64초 · docs=1ff7489f82a815fd · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
