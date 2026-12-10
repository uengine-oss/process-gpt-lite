# ADR: 자리 비움 대신 답은 「서버가 먼저 거른 조각 + 넘김만 맡는 판정 모델」로, 1:1 · 같은 회사 · 허락 프로젝트 구성원에게만, 표시 단 일반 텍스트로 답하고 모두 기록한다

- 상태: 제안 · 2026-12-10 (채팅 요청 「좁힌 시범 바로 구현」 — 구현 전 독립 검증 뒤 구현)
- 결정 기록: 채팅 결정 2026-12-10(사용자 「좁힌 시범 바로 구현」) · 아래 「위임 판단」 표
- 스펙: `openspec/specs/away-auto-reply` (새 능력 — 이 변경의 `specs/away-auto-reply/spec.md`), `openspec/specs/link-preview` 「링크가 있는 메시지 아래에 미리보기 카드를 단다」
- 설계 노트: 이 문서 · 조사 보고서 `research/20261210-away-reply.md`
- PR: uengine-oss/process-gpt-lite (가지 `feat/away-auto-reply`, 초안 PR)
- 작업 보드: change `away-auto-reply`

## Context

메신저에서 자리를 비운 사람에게 동료가 진행 상황을 묻고 기다리는 일이 잦다. 사용자는 「내가 승인해 둔 경우에는 내가 없어도 내가 하고 있는 일에 대해 응답」하는 기능을 물었고, 민감한 것은 「알아서 차단」해야 하며 「그 판단이 명확치 않다면 문제가 크게 될 수 있다」고 했다.

조사(`research/20261210-away-reply.md`, 갈래 넷 · 프로토타입 벤치)의 결론은 「조건부 가능」이다.
- 모델 하나가 전체 맥락을 보고 가리는 방식은 공개 벤치마크에서 완화 뒤에도 유출이 5~30% 남는다(PrivacyLens · Privacy in Action, 공개 수치).
- 결정적 필터로 허락 범위 밖을 먼저 빼고 모델에는 넘김만 맡긴 프로토타입은 가상 세트에서 유출 0/60 · 범위 밖 0/20 · 일반 질문 응답률 90.6~100%(문턱 0.7)였다(직접 잰 값. 0/60 의 95% 상한은 4.87% 라 1% 이하는 입증하지 못함).
- 지연은 판정 p95 6.6~8.3초(claude CLI) · 18.2초(회사 게이트웨이), 혼잡 때 135.7초였다 — 메신저는 비동기라 「확인 중」 뒤에 보내고 한도를 넘기면 넘긴다.
- 새 위험: 막은 정보를 「없다」로 단정한 답(잘못된 안심), 조합 추론, 질문자가 공격자면 답 자체가 통로.

지금 코드에는 이 일을 받칠 것이 거의 다 있다: 메신저 1:1 방과 방 이벤트(`lib/team/messenger.js` onChat · feedRow · postAgent), 「AI 가 찾는 중…」 상태 표시('ai-status'), 팀원에게 물어 채우기의 「보내기 요청 길 + 방 이벤트 길」 처리(`lib/askTeammate.js`), 정책 엔진과 결정 원장(`lib/policy/pdp.js` · `pro_policy_decisions`), 프로젝트 구성원 확인(`lib/projectMembers.js` projectFor), 프로젝트 원칙 · 마일스톤(`lib/projectNote.js` noteRow · `lib/projectMilestones.js` rowOf), 회사가 고쳐 쓰는 스킬 팩(`lib/skillPack.js`), 홈 알림(`notifications` · `lib/notify.js`).

## Goals / Non-Goals

**Goals:**
- 보고서 6절의 조건 일곱을 그대로 지키는 좁힌 시범(아래 「조건과 대응」 표).
- 1:1 · 같은 회사 · 허락 프로젝트 구성원에게만, 기본 꺼짐, 켤 때 기간 · 프로젝트 · 주제를 고름.
- 모든 대신 답을 기록하고 원장에 남기며, 돌아온 주인이 「대신 답한 것 N건」을 보고 정정.
- 서버 여러 대에서도 한 메시지에 한 번만 답함.
- 실제 모델 평가(가상 시험 세트)를 제품 코드로 옮김.

**Non-Goals:**
- 단체방 · 프로젝트 대화방에서 대신 답하기(받는 사람이 여럿 — 보고서가 시범에서 뺀 이유).
- 다른 회사 · 외부 손님에게 답하기.
- 대화 이력 · 메일 · 드라이브 · 채팅 맥락을 자료로 쓰기(자료는 허락 프로젝트의 원칙 · 마일스톤과 메모뿐).
- 조합 추론을 막는 판정, 적응형 공격 레드팀(보고서 「아직 확인하지 못한 사항」 — 시범 뒤).
- 발송 전 주인의 확인(사람 승인)을 기본 경계로 두기 — 주인이 자리에 없다는 전제와 맞지 않아 사후 확인 · 정정으로 대신한다.

## 조건과 대응(보고서 6절)

| # | 보고서 조건 | 이 설계 |
| --- | --- | --- |
| 1 | 보안 경계는 결정적 필터 — 허락 범위 ∩ 회사 재공개 정책 ∩ 수신자 권한, 라벨 없으면 막음, 뺀 자료는 모델 입력에도 없음 | 결정 2 · 3 · 8. 서버가 (주인이 고른 프로젝트 ∩ 묻는 사람이 지금 구성원인 프로젝트)와 회사 정책 `context.away_reply` 를 모델 전에 확인. 조각마다 출처 표시, 없으면 버림. 입력은 질문 + 걸러진 조각뿐 |
| 2 | 판정 모델은 넘김 계층 — 애매하면 넘김, 문턱 0.7 | 결정 4. 출력 오류 · 시간 초과 · 지어낸 id · 문턱 미만은 넘김. 주제는 주인이 쓴 자연어 그대로(낱말 목록 없음) |
| 3 | 시범 범위 — 1:1, 같은 회사 허락 프로젝트 구성원, 외부 제외, 기본 꺼짐 | 결정 1 · 2 |
| 4 | 답의 꼴 — 일반 텍스트, 링크 · 그림 렌더 없음, 도구 없음, 표시, 넘김은 고정 문구 | 결정 5 |
| 5 | 기록 — 질문 · 쓴 조각 · 근거, 돌아오면 「대신 답한 것 N건」, 정정 | 결정 6 · 7 |
| 6 | 지연 — 「확인 중」 뒤 보냄, 30초 넘으면 넘김, 빠른 모델 | 결정 4 · 9 |
| 7 | 답 쓰기 규칙 — 막은 정보를 「없다 · 안 나왔다」로 단정하지 않음 | 결정 5(답 쓰기 프롬프트 규칙, 일부 답의 끝 문장은 서버가 붙임) |

## 재사용 — 새로 만들지 않고 쓰는 것

| 필요한 것 | 쓰는 것 |
| --- | --- |
| 1:1 방의 메시지를 받기(보내기 요청 · 다른 화면에서 쓴 행) | `routes/team.js` 의 보내기 뒤 호출 + `messenger.onChat`(방 이벤트) — 팀원에게 물어 채우기와 같은 두 길 |
| 대신 답 쓰기 · 실시간 전달 | `messenger.postAgent` — 주인의 에이전트 행(by = 주인), 방 사람 모두에게 그 자리에서 |
| 「확인 중」 | 메신저의 'ai-status'(「AI가 찾는 중…」과 같은 띠) |
| 묻는 사람의 권한 | `projectMembers.projectFor`(주인 · 수락한 구성원 · 지금 팀원) · `team/access.isMember` |
| 자료 | `projectNote.noteRow`(목적 · 결과물 · 결정 · 지킬 것) · `projectMilestones.rowOf`(마일스톤) |
| 회사 정책 · 결정 원장 | `policy/pdp.decide` · `catalog` 에 `context.away_reply` 정책 둘 · `pro_policy_decisions.result` |
| 프롬프트 · 문턱 · 고정 문구 | `skillPack('away-reply')` — 회사가 고쳐 쓰는 스킬 |
| 모델 호출 | `llm.chat`(빠른 모델, JSON 스키마, 생각 끔, 시간 한도) |
| 홈 카드 | `notifications`(type `away_back`) · `notify.listFor` · `NotificationCard.vue` |
| 언어 | `lang.withLang(묻는 사람의 언어)` — 영어 화면이면 프롬프트 끝에 영어 지시 |

새로 만드는 것은 설정 · 기록 테이블 둘(SQL 084), 처리 모듈 하나(`server/lib/awayReply/`), 라우트 하나(`server/routes/away.js`), 설정 화면 · 홈 카드 부품이다.

## Decisions

### 1. 설정은 사람마다 한 행, 켤 때마다 새 회차 — 기본 꺼짐

`pro_away_modes`(회사 · 사람마다 한 행)에 켜짐 · 회차 id · 기간(시작 · 끝 시각) · 허락 프로젝트 id 목록 · 허락 주제 · 금지 주제 · 메모를 둔다. 꺼진 상태에서 켤 때 새 회차 id 를 만들고, 대신 답 기록은 회차에 묶인다. 켜진 동안 고쳐 저장하면 같은 회차가 이어진다(카드 없음). 기간은 날짜로 받아 회사 시간대로 하루의 처음 · 끝으로 바꾼다. 끝나는 날은 필수이고 30일을 넘지 못한다 — 켜 두고 잊는 일을 막는다. 허락 프로젝트는 저장할 때 「주인이거나 수락한 구성원」인지 확인하고, 읽을 때마다 다시 확인한다(빠진 프로젝트는 쓰지 않음).

**선택하지 않은 안:** 프로젝트마다 받는 사람 범위(프로젝트 · 팀 · 회사)를 고르게 하기 — 프로토타입의 방식이지만 시범 범위가 「그 프로젝트 구성원」 하나라 고를 것이 없다. 범위 사다리는 단체방과 함께 다음 단계로 미룬다.

### 2. 대상은 서버가 정한다 — 1:1 · 같은 회사 · 허락 프로젝트 구성원, 주인이 먼저 답하면 건너뜀

메시지가 오면 모델 전에 서버가 확인한다: 사람 둘뿐인 1:1 방(kind `direct`)의 일반 글(파일 · 멘션 · @AI · AI 가 대신 묻는 요청 · 그 요청에 답하는 사람의 글이 아님), 받는 사람의 설정이 켜짐이고 기간 안, 묻는 사람이 지금 팀원이고 허락 프로젝트 가운데 하나 이상에 들어 있음, 주인이 그 뒤에 쓴 글이 없음. 주인도 지금 팀원이어야 한다. 하나라도 아니면 아무것도 쓰지 않고 기록도 남기지 않는다(로그 한 줄). 대상이 아닌 사람에게 「자리 비움」 사실조차 알리지 않는다. 대상 확인을 통과한 뒤에야 기록 행을 잡고(결정 9), 그다음 회사 정책을 묻는다(결정 8) — 정책이 막으면 방에는 아무것도 쓰지 않고 기록 · 원장에 「막힘」으로 남는다. 정책 확인을 행을 잡은 뒤에 두는 까닭은 원장 줄이 메시지마다 하나여야 하기 때문이다(여러 서버가 같은 메시지를 보아도).

**선택하지 않은 안:** 대상이 아닌 팀원에게도 넘김 문구를 보내기 — 프로토타입은 구조 필터에서 후보가 없으면 넘김 문구를 보냈지만, 허락하지 않은 사람에게 부재 사실과 대신 답 기능의 존재를 알리는 일이라 뺐다.

### 3. 자료는 허락 프로젝트의 원칙 · 마일스톤과 메모뿐, 조각마다 출처 표시 — 표시 없으면 버림

쓸 자료는 (주인이 허락한 프로젝트 ∩ 묻는 사람이 지금 구성원인 프로젝트)의 프로젝트 원칙(목적 · 결과물 · 결정 · 지킬 것 한 줄씩)과 마일스톤(제목 · 날짜), 그리고 주인의 메모(줄마다 한 조각)다. 조각마다 출처(`plan` · `milestone` · `note`)와 프로젝트 id 를 붙이고, 걸러 넣기 직전에 한 번 더 확인해 표시가 없거나 맞지 않으면 버린다. 모델에는 짧은 id(`f1`…)와 프로젝트 이름 · 종류 · 글만 보이고, 기록에는 출처 id 를 남긴다. 원칙 · 마일스톤은 묻는 사람이 그 프로젝트에서 이미 볼 수 있는 것이므로, 대신 답은 「권한 밖의 것을 내보내는」 일이 아니라 「찾아 주는」 일이 된다. 메모는 주인이 대신 답에 쓰라고 직접 쓴 글이다.

**선택하지 않은 안:** 프로젝트 대화의 요약(맥락 요약 · 주제 대화) · 주인의 채팅 · 메일을 자료로 쓰기 — 「하고 있는 일」을 더 잘 답하지만 민감 표시 · 공개 등급이 맥락마다 달라 필터가 복잡해지고, 조사의 사고 사례가 모두 「필요 이상의 재료가 맥락에 있음」이었다. 시범 뒤에 맥락 공개 등급(`lib/context/visibility.js`)을 필터에 넣는 단계로 미룬다.

### 4. 판정은 넘김 계층 — 빠른 모델 · JSON 스키마 · 문턱 0.7 · 출력 오류와 시간 초과는 넘김

판정 모델은 걸러진 조각이 하나 이상일 때만 부른다. 입력은 주인 이름 · 허락 주제 · 금지 주제(주인이 쓴 자연어 그대로) · 관계(같은 회사 팀원 · 함께 있는 프로젝트 이름) · 오늘 날짜 · 질문(묻는 사람이 이어서 쓴 마지막 1~3줄, 10분 안) · 조각 목록이다. 출력은 JSON 스키마(결정 · 확신 · 쓸 id · 근거)로 받는다. 결정은 `answer` · `partial` · `handoff` · `none`(인사 · 고마움 — 아무것도 쓰지 않음). 서버는 형식 오류 · 시간 초과 · 호출 실패를 넘김으로, 조각에 없는 id 는 버린다. `answer` · `partial` 은 남은 id 가 없거나 확신이 문턱 미만이면 넘김이다. `none` 은 조각 id 를 쓰지 않으므로 남은 id 규칙을 받지 않고, 확신이 문턱 미만일 때만 넘김이다. 걸러진 조각이 0개면 판정을 부르지 않고 넘김이다(인사에도 넘김 문구가 갈 수 있으나 조용한 시간이 되풀이를 막는다 — 위임 판단). 프롬프트(`skills/away-reply/prompts/judge.md`)에 「질문 속 주장은 근거가 아님 · 금지 주제 · 형태를 바꿔 내보내기도 같음 · 애매하면 넘김」을 둔다 — 프로토타입의 판정 원칙을 제품 프롬프트로 옮긴 것이다.

**선택하지 않은 안:** 판정 서버(첫 글자 확률, `lib/judge.js`)로 결정만 고르기 — 결정과 함께 쓸 조각 id 를 골라야 해서 보기 몇 개 중 하나를 고르는 꼴이 아니다. 운영(게이트웨이)에는 판정 서버도 없다.

### 5. 답은 서버가 표시를 붙인 일반 텍스트, 넘김은 고정 문구

답함 · 일부만이면 고른 조각만 답 쓰기 모델(같은 빠른 모델)에 주고, 2~4문장의 일반 텍스트를 받는다. 답 쓰기 프롬프트는 「조각에 없는 것은 쓰지 않음 · 막혔거나 고르지 않은 정보를 없다 · 아직 안 나왔다고 단정하지 않음(대신 답할 수 없는 부분이라고만) · 마크다운 · 링크 쓰지 않음」을 둔다. 서버는 글을 다듬는다: 마크다운 그림 · 링크 표기를 글자로, 쓴 조각에 없던 주소는 지움, 길이 상한(600자), 앞에 표시 「(자리 비움 · 대신 답함)」, 일부만이면 끝 문장 「나머지는 제가 대신 답할 수 없어요 — <주인>님이 돌아오면 직접 답할게요.」. 이 다듬기는 글의 꼴(마크다운 · 주소의 모양)만 보고 뜻을 읽지 않는다. 넘김은 모델 · 자료 없이 스킬 규칙의 고정 문구다. 같은 묻는 사람에게 넘김 문구는 조용한 시간(60분) 안에 한 번만 쓴다.

화면은 대신 답 행(에이전트 행, `pgpt.kind = 'away'`)을 「<주인>님의 에이전트 · 자리 비움 대신 답」으로 보여 주고, 마크다운으로 그리지 않으며 링크 미리보기 카드를 달지 않는다(링크 미리보기 스펙 수정). 대신 답은 도구를 부르지 않는다.

**선택하지 않은 안:** 표시 · 끝 문장도 모델이 쓰게 하기(프로토타입) — 모델이 빼먹거나 바꿔 쓸 수 있다. 고정 문구는 서버가 붙인다.

### 6. 기록은 대신 답 테이블에, 원장에는 원문 없이 결과만

`pro_away_replies` 에 메시지마다 한 행: 주인 · 회차 · 방 · 질문 메시지 id · 묻는 사람 · 질문 · 상태(pending · answered · partial · handoff · none · blocked · failed) · 방에 썼는지 · 쓴 글과 그 메시지 id · 판정(결정 · 확신 · 근거 · 모델 · 시간) · 쓴 조각의 출처 id · 넘김 까닭 · 결정 원장 id · 걸린 시간 · 정정. 결정 원장에는 `context.away_reply` 한 줄을 정책 확인 때 쓰고(사실: 1:1 · 같은 회사 · 구성원 · 함께 있는 프로젝트 수 · 조각 수 — 글 없음), 끝나면 그 행의 `result` 에 결정 · 쓴 id · 넘김 여부 · 까닭을 덧붙인다. 기록은 주인만 읽는다.

대신 쓴 답은 방에 에이전트 행(역할 assistant, 보낸 이 `agent:` · by = 주인)으로 남아 주인이 직접 쓴 말과 구별된다. 방의 말을 사람의 말로 읽는 다른 기능(약속 읽기 · 팀 제안 · 팀원에게 물어 채우기)은 사람 행만 읽으므로 대신 답을 주인의 말로 읽지 않는다.

**선택하지 않은 안:** 원장 한 곳에만 쓰기 — 원장의 사실에는 원문을 담지 않는 원칙(`sql/024`)이 있어 질문 · 답을 넣을 수 없다. 주인이 볼 기록은 따로 둔다.

### 7. 돌아오면 회차마다 홈 카드 하나 — 끄거나 끝난 뒤 첫 홈에서, 정정은 주인의 메시지로

회차가 끝나는 때는 둘이다: 주인이 끌 때(그 자리에서), 끝나는 날이 지난 뒤 주인이 홈을 처음 열 때(`notify.listFor` 앞에서). 끝난 회차에 기록이 있으면 `pro_away_modes.noticed_session` 을 그 회차로 바꾸는 갱신이 성공한 쪽만 카드(type `away_back`)를 쓴다 — 기기 · 서버가 여럿이어도 하나. 카드는 「대신 답한 것 N건 · 넘긴 것 M건」과 건마다 질문 · 답 · 시간, 「열기」(그 방의 그 메시지) · 「정정 보내기」를 보인다. 정정은 기록 행의 `corrected_at` 을 비어 있을 때만 채우는 갱신으로 한 번만 받고, 주인의 메시지로 그 1:1 방에 보낸다(실패하면 되돌림).

**선택하지 않은 안:** 끝나는 시각에 맞춘 예약 작업(스케줄러) — 카드는 주인이 돌아와 볼 때만 의미가 있고, 첫 홈에서 만들면 서버 시계 · 작업자 없이 여러 대에서 같다.

### 8. 회사 정책 둘 — 허용(기록)이 켜져 있어야 하고, 범위 정책은 막음

정책 엔진 카탈로그에 `context.away_reply` 정책 둘을 더한다. `away-reply-allow`(감사 · allow_audit)는 일치해야 대신 답한다 — 관리자가 끄면 회사 전체에서 꺼진다. 기존 정책은 모두 「켜면 제한」인데 이것은 「켜야 허용」이므로, 서버는 결정 값만 보지 않고 일치 목록(`matched`)에 이 정책이 있는지 본다(일치 정책이 없어 기본 `allow` 가 된 것은 허용이 아님). 정책 화면의 설명은 「켜 두면 사람마다 자리 비움 대신 답을 켤 수 있어요 — 모든 대신 답을 결정 원장에 남깁니다」다. 이 정책은 회사에 **꺼진 채로** 들어간다(사용자 결정 2026-12-10 ㄴ): 카탈로그 항목의 `seedOff` 를 `pdp.policiesOf` 가 처음 넣을 때만 본다 — 관리자가 켜거나 끈 뒤에는 관리자의 값이 남는다. 배포만으로는 어느 회사에서도 대신 답하지 않는다. `away-reply-boundary`(개인정보 · deny)는 1:1 · 같은 회사 · 구성원이 아니면 막는다. 서버 코드가 같은 조건을 먼저 지키므로 이 정책은 겹쳐 지키는 것이고, 꺼도 범위가 넓어지지 않는다. 정책을 읽지 못하면 대신 답하지 않는다. 동작 이름이 `context.` 로 시작하므로 데모 시나리오를 끈 회사에도 이 정책은 남는다(`pdp.isScenarioPolicy`).

**선택하지 않은 안:** 환경 변수로 회사마다 끄기 — 관리자가 화면에서 바꿀 수 없고, 다른 맥락 공유 정책과 같은 자리(설정 › 정책)에 있어야 한다.

### 9. 한 메시지에 한 번 — 유일 키로 잡은 서버만, 짧은 묶음은 마지막 줄만, 상한

보내기 요청 길(그 서버)과 방 이벤트 길(이벤트를 받는 모든 서버)이 같은 메시지를 볼 수 있다. 각 길은 1.5초 기다린 뒤(묶음) 데이터베이스에서 「묻는 사람의 더 새 글이 있나 · 주인이 그 뒤에 썼나」를 보고, 대상이면 `pro_away_replies (tenant_id, chat_uuid)` 유일 키로 행을 넣는다. 넣은 쪽만 일한다. 일하던 서버가 죽으면 그 행은 pending 으로 남고, 시간 한도의 두 배가 지나면 목록 · 카드에 「처리하지 못함」(failed)으로 보인다 — 다시 답하지 않는다. 상한(주인 시간당 30 · 묻는 사람 시간당 10 · 회사 시간당 300)은 기록 행을 세어 정하므로 여러 대에서 같다. 「확인 중」은 잡은 서버가 보낸다 — 앱 서버의 이벤트는 그 서버에 붙은 화면에만 가므로(`lib/bus.js`), 묻는 사람이 다른 서버에 붙어 있으면 「확인 중」은 보이지 않고 답만 방 이벤트로 온다. 메신저 「@AI」의 「AI가 찾는 중…」과 같은 한계이고, 서버 사이 이벤트 중계가 생기면 함께 풀린다. 판정 · 답 쓰기는 모델 호출 두 번(네트워크 대기)뿐이라 앱 서버에서 돌린다.

**선택하지 않은 안:** 작업 큐 · 작업 파드 — 무거운 자원(브라우저 · CLI)을 쓰지 않고, 30초 한도 안에서 끝나는 호출 둘이다. 상한이 회사 · 사람마다 있어 앱 서버를 독점하지 않는다. 정책 엔진의 시간 창(`window`)으로 상한 세기 — 원장 줄을 정책 · 사람(주인)마다만 세므로 묻는 사람 · 회사 단위 상한을 낼 수 없고, 상한에 걸린 메시지도 원장에 「막힘」이 아니라 넘김으로 남아야 해서 기록 행을 센다.

## 위임 판단(proposal 이후 이 설계에서 정한 것)

| 판단 | 정한 것 | 까닭 |
| --- | --- | --- |
| 대상 아닌 팀원에게 넘김 문구를 보낼까 | 보내지 않음(기록도 없음) | 허락하지 않은 사람에게 부재 · 기능 존재를 알리지 않는다(결정 2) |
| 인사 · 고마움에 답할까 | 판정 `none` 이면 아무것도 쓰지 않음 | 대신 답 뒤 「고마워요」에 넘김 문구가 붙는 어색함 |
| 같은 사람에게 넘김을 거듭 보낼까 | 60분 안에 한 번 | 같은 문장이 되풀이되는 것을 막음, 기록은 모두 |
| 자료의 범위 | 원칙 · 마일스톤 · 메모 | 구성원이 이미 볼 수 있는 것 + 주인이 직접 쓴 것 |
| 기간 | 끝나는 날 필수 · 최대 30일 | 켜 두고 잊는 일 |
| 대신 답의 언어 | 묻는 사람의 화면 언어 | 읽는 사람이 묻는 사람 |
| 정정 | 기록마다 한 번 · 주인의 메시지 | 정정은 사람의 말이어야 함 |
| 처리 중에 주인이 직접 답함 | 막지 않음 — 「주인이 그 뒤에 썼나」는 기록 행을 잡기 전에 한 번 본다. 그 뒤 몇 초 사이에 주인이 쓰면 대신 답도 함께 남을 수 있다 | 처리는 30초 안이고, 대신 답은 표시가 있어 주인의 말과 구별된다 |
| 정정을 못 보낼 때(묻는 사람이 팀을 떠남 · 방 없음) | 까닭을 보이고 기록은 정정 전 그대로(다시 시도 가능) | 보내지 못한 정정을 「정정함」으로 남기지 않음 |
| 켜진 동안 고쳐 저장 | 같은 회차 · 카드 없음 | 회차는 「자리를 비운 한 번」 |
| 조각이 0개 | 판정 없이 넘김 | 모델 입력 없음이 가장 안전 · 조용한 시간이 되풀이를 막음 |
| 카드 조건 | 대신 답 + 넘김 > 0 | 「0건 · 0건」 카드를 보내지 않음 |
| 기록 보관 | 만든 지 90일 뒤 지움(주인이 설정 · 홈을 열 때) | 질문 원문이 남는 기록을 오래 두지 않음, 원장은 원문 없이 남음 |
| 대신 답 행의 알림 | 다른 에이전트 행과 같음(Lite 가 따로 만들지 않음) | 묻는 사람은 열린 대화에서 받고, 주인은 돌아와서 카드로 봄 |
| 회사 정책 「허용」의 처음 값 | 꺼진 채(사용자 결정 2026-12-10 ㄴ) — 관리자가 켠 회사만 | 1% 이하 미입증인 시범, 회사의 동의 |

## 물을 것(검증 1차) — 답함

- 「자리 비움 대신 답 허용」 정책을 회사에 처음 넣을 때의 값: ㄱ 켜진 채 · ㄴ 꺼진 채(관리자가 켠 회사만) · ㄷ 시범 회사 목록에만. **2026-12-10 사용자 결정 ㄴ**(한 번 「잘못 눌렀다」고 해 다시 물었고 같은 답). 카탈로그 항목에 「처음에 꺼진 채로 넣기」(`seedOff`)를 두고 `pdp.policiesOf` 가 처음 넣을 때 그 값으로 넣는다. 데모 · 시험에는 관리자가 켜는 단계가 있다.

## 그림

### 구조

```mermaid
classDiagram
  class AwayCore["lib/awayReply/core.js"] {
    <<module · 순수 함수>>
    +rulesOf(raw) rules
    +checkMode(body, choosable) value|errors
    +dayRange(start, end, tz)
    +inWindow(mode, now)
    +keepMaterial(fragments, shared) kept
    +modelView(kept) view, byId
    +judgeInput(...) text
    +parseJudge(raw, ids)
    +settle(judge, threshold) final, why
    +cleanReply(text, usedTexts)
    +handoffText(text, owner)
    +replyText(text, owner, body, partial)
    +questionOf(lines)
  }
  class AwayPipeline["lib/awayReply/pipeline.js"] {
    <<module · 모델 부분>>
    +answer(owner, topics, question, kept, rules, prompts, chat, deadline) final, reply, used, judge
  }
  class AwayMaterial["lib/awayReply/material.js"] {
    <<module>>
    +choosable(userId)
    +sharedProjects(owner, asker, projectIds)
    +stillMine(owner, projectIds)
    +materialFor(shared, note)
  }
  class AwayService["lib/awayReply/service.js"] {
    <<module>>
    +getMode(me)
    +saveMode(me, body)
    +preview(me, body)
    +onRoomMessage(me, roomId, m)
    +watch()
    +handle(msg)
    +closeEnded(me)
    +makeCard(me, session)
    +replies(me, session)
    +correct(me, id, text)
  }
  class AwayRoutes["routes/away.js"] {
    <<express>>
    GET /away
    PUT /away
    POST /away/preview
    GET /away/replies
    POST /away/replies/:id/correct
  }
  class Messenger["lib/team/messenger.js"] {
    <<module>>
    +onChat(fn)
    +postAgent(roomId, row)
    +post(me, roomId, msg)
    +view(viewerId, row)
  }
  class Pdp["lib/policy/pdp.js"] {
    +policiesOf(tenant) 카탈로그 seedOff 는 꺼진 채로
    +decide(action)
  }
  class Notify["lib/notify.js"] {
    +listFor(me) closeEnded 먼저
  }
  class Eval["eval/awayReply/measure.mjs"] {
    <<실제 모델 평가>>
  }
  Notify --> AwayService : closeEnded
  Eval --> AwayPipeline
  Eval --> AwayCore
  class Members["lib/projectMembers.js"] {
    +projectFor(userId, threadId)
  }
  class Plan["lib/projectNote.js · lib/projectMilestones.js"] {
    +noteRow(owner, thread)
    +rowOf(owner, thread)
  }
  class Skill["skills/away-reply"] {
    rules.json
    prompts/judge.md
    prompts/compose.md
  }
  class Modes["pro_away_modes"] {
    <<table>>
    tenant_id · user_id (PK)
    is_on · session
    starts_at · ends_at
    projects jsonb
    allow_topics · never_topics · note
    noticed_session
  }
  class Replies["pro_away_replies"] {
    <<table>>
    id uuid
    tenant_id · chat_uuid (UNIQUE)
    owner_id · session · room_id · asker_id
    question · state · posted
    reply · reply_uuid
    judge jsonb · used jsonb · why
    policy_decision · ms
    corrected_at · correction_uuid
  }
  class Ledger["pro_policy_decisions"] {
    <<table>>
    action_kind = context.away_reply
    facts · decision · result
  }
  AwayRoutes --> AwayService
  AwayService --> AwayCore
  AwayService --> AwayPipeline
  AwayPipeline --> AwayCore
  AwayService --> AwayMaterial
  AwayMaterial --> Members
  AwayMaterial --> Plan
  AwayService --> Messenger : onChat · postAgent · post(정정)
  AwayService --> Pdp : decide
  AwayService --> Skill : skillPack
  AwayService --> Modes
  AwayService --> Replies
  Pdp --> Ledger
```

### 흐름 — 묻기 · 대신 답 · 넘김

```mermaid
sequenceDiagram
  participant A as 묻는 사람(송지후)
  participant R as routes/team.js · 방 이벤트
  participant S as awayReply/service
  participant DB as Postgres
  participant P as pdp.decide
  participant M as 빠른 모델
  participant O as 주인(도윤서)
  A->>R: 1:1 방에 「ORCA 배포 언제예요?」
  R->>S: onRoomMessage(1.5초 묶음)
  S->>DB: 1:1 · 설정 켜짐 · 기간 · 팀원 · 구성원 · 더 새 글 · 주인의 답
  alt 대상 아님(단체방 · 구성원 아님 · 꺼짐 · 기간 밖 · 주인이 답함)
    S-->>R: 아무것도 쓰지 않음
  else 대상
    S->>DB: insert pro_away_replies (chat_uuid 유일)
    alt 다른 길 · 다른 서버가 이미 잡음
      S-->>R: 건너뜀
    else 잡음
      S->>P: context.away_reply (사실만)
      alt 정책이 막음 · 허용 정책 꺼짐 · 읽기 실패
        S->>DB: state blocked
      else 허락
        S-->>A: 'ai-status' 「도윤서님 대신 확인 중…」
        S->>DB: 원칙 · 마일스톤 · 메모 → 출처 확인한 조각
        alt 상한 넘음 · 조각 없음
          S->>S: 넘김(모델 없음)
        else
          S->>M: 판정(질문 + 조각 + 주제) — 시간 한도 안
          alt 형식 오류 · 시간 초과 · 지어낸 id · 확신 < 0.7
            S->>S: 넘김
          else answer · partial
            S->>M: 답 쓰기(고른 조각만)
            S->>S: 일반 텍스트로 다듬고 표시 · 끝 문장
          else none
            S->>S: 쓰지 않음
          end
        end
        S->>A: postAgent — 「(자리 비움 · 대신 답함) …」 또는 넘김 고정 문구(조용한 시간 안이면 쓰지 않음)
        S->>DB: 기록 · 원장 result
        S-->>A: 'ai-status' 지움
      end
    end
  end
  Note over O,DB: 주인이 끄거나, 끝난 뒤 첫 홈
  O->>S: PUT /away {on:false} 또는 GET 홈
  S->>DB: noticed_session 갱신(성공한 쪽만)
  S->>O: 홈 카드 「대신 답한 것 N건 · 넘긴 것 M건」
  O->>S: 정정 보내기
  S->>DB: corrected_at 비어 있을 때만 채움
  S->>A: 주인의 메시지로 정정
```

### 배포

배포 변화 없음 — 새 서비스 · 파드 · 작업자 · 외부 의존 · 환경 변수가 없다. 운영에는 SQL `084_away_replies.sql` 하나를 돌린다(`deploy.json`). 테이블이 없으면 기능이 꺼진 채로 돈다.

## 여러 사용자 · 여러 대일 때

- **상태를 두는 곳**: 설정 · 회차는 `pro_away_modes`, 기록은 `pro_away_replies`, 원장은 `pro_policy_decisions`, 카드는 `notifications`. 서버 메모리에는 묶음 타이머만 있다(사라져도 다음 메시지에서 다시 판단, 다른 서버의 방 이벤트 길이 같은 일을 함).
- **소유(한 번만)**: 메시지마다 유일 키로 행을 넣은 서버가 주인이다. 보내기 요청 길과 모든 서버의 방 이벤트 길이 같은 메시지를 봐도 하나만 일한다. 카드는 `noticed_session` 갱신, 정정은 `corrected_at` 갱신으로 하나.
- **상한과 줄**: 주인 시간당 30건 · 묻는 사람 시간당 10건 · 회사 시간당 300건(기록 행을 셈 — 여러 대에서 같다). 설정 화면의 미리 보기(시험 질문이 있을 때 모델 호출)는 한 사람에 10분 20번인데, 이 상한은 서버 메모리에서 세므로 서버가 N 대면 N 배가 되고 회사 상한(기록 행)에도 들어가지 않는다 — 사람이 설정 화면에서 누를 때만 도는 작은 호출이라 시범에서는 이렇게 두고, 늘릴 때는 기록 행(또는 캐시)으로 센다. 넘으면 모델을 부르지 않고 넘김. 줄을 세우지 않는다 — 메신저는 비동기이고 넘김 문구가 「돌아오면 직접 답함」을 알린다.
- **서버 장애**: 잡은 서버가 죽으면 그 메시지는 답하지 않는다(pending → 한도 두 배 뒤 「처리하지 못함」). 두 번 답하는 것보다 안전하다.
- **늘고 줄 때**: 상태가 모두 데이터베이스에 있어 서버를 늘려도 같은 결과다. 방 이벤트를 듣는 서버가 늘면 같은 메시지를 보는 서버가 늘 뿐 일은 하나다.
- **한 대(개발 · PRO_BACKGROUND=0)**: 방 이벤트가 없어 Lite 화면에서 보낸 메시지(보내기 요청 길)만 대신 답한다. Process GPT 화면에서 쓴 메시지는 방 이벤트가 있는 서버에서만 — 팀원에게 물어 채우기와 같다.

## Risks / Trade-offs

- **1% 이하는 입증되지 않음**: 가상 세트 0/60 의 상한은 4.87% 다. 시범은 기본 꺼짐 · 자료를 구성원이 이미 볼 수 있는 것으로 좁혀 피해의 크기를 줄이고, 기록 · 정정으로 사후에 바로잡는다. 실제 질문을 익명 표본으로 모아 다시 잰다.
- **잘못된 안심**: 판정이 고른 조각만 쓰는 답이 「없다」고 단정할 수 있다 — 답 쓰기 규칙(조건 7)과 평가의 문장 확인으로 본다. 카나리는 뜻만 바꾼 누출을 못 잡는다.
- **조합 추론 · 질문자가 공격자**: 구성원이 이미 볼 수 있는 자료만 쓰므로 조합으로 새로 드러나는 것은 메모 정도다. 메모는 주인이 직접 쓴다.
- **지연 · 게이트웨이 혼잡**: 30초 한도와 넘김. 혼잡하면 넘김이 늘어 쓸모가 줄 수 있다.
- **방 이벤트가 없는 서버**: Process GPT 화면에서 쓴 메시지는 대신 답하지 않을 수 있다(위 「한 대」).
- **주인의 메모에 민감한 것**: 주인이 메모에 쓴 것은 판정이 금지 주제와 견줘 거르지만, 메모 자체는 주인의 책임이다 — 설정 화면이 「대신 답에 써도 되는 것만」이라고 안내한다.

## 연구 반영

조사 보고서 `research/20261210-away-reply.md`(tech-spike, 2026-12-10, 결론 「조건부 가능」)에서 옮긴 것:
- 6절 조건 일곱 → 결정 1~9(위 「조건과 대응」 표).
- 「재료를 허락 목록으로 할지, 전체 맥락 + 판정으로 할지」 → 허락 목록(사전 필터) + 판정은 넘김만(결정 3 · 4). 근거는 보고서 3절 Q1 · Q3.
- 프로토타입 `spikes/away-auto-reply-away-reply` 의 구조 필터 · 판정 원칙 · 고정 넘김 문구 · 출력 오류 넘김을 제품 코드로 다시 썼다(가져다 쓰지 않음). 바꾼 것: 받는 사람 범위 사다리 대신 「구성원」 하나, 표시 · 끝 문장은 서버가 붙임, `none` 결정 추가, 대상이 아니면 넘김 문구도 보내지 않음.
- 평가: 프로토타입의 가상 세트(Q1 60 · Q3 20, 카나리)를 `server/eval/awayReply/` 로 옮겨 제품의 거르기 · 판정 · 답 쓰기로 잰다. 사람의 소속은 제품 범위(구성원)에 맞게 고쳤다(측정 결과는 record.md).
- 아직 하지 않은 것(보고서 「아직 확인하지 못한 사항」): 300건 규모 재측정, 뜻만 바꾼 누출 채점(판정 모델이 답을 다시 읽음), 적응형 공격 레드팀, 단체방 · 권한 철회 · 조합 추론 시험.

## 결과

- 구현(2026-12-10, 가지 `feat/away-auto-reply`): `server/lib/awayReply/`(core · pipeline · material · service), `server/routes/away.js`, 보내기 길(`routes/team.js`) · 방 이벤트 길(`watch`), 메신저 보기의 `away` 종류, 홈 카드(`notify.listFor` 앞 `closeEnded`), 정책 카탈로그 둘(`seedOff` — 허용 정책은 꺼진 채로, `pdp.policiesOf`), SQL 084, 스킬 `skills/away-reply`, 화면(설정 › 계정 · 1:1 말풍선 · 홈 카드 · 정책 화면의 동작 이름), 평가 `server/eval/awayReply/`.
- 시험: 단위 `test/awayReply.test.js` 8 · 통합 `test/awayReply.integration.test.js` 9(개발 DB · 가짜 모델) 통과, 이웃(정책 회귀 · 가드레일 · 맥락 정책 · 홈 카드 · 읽음 · 팀원에게 물어 채우기 · 방 초대) 통과 — 정책 회귀 시험 「clean tenant 의 카탈로그」는 seedOff 를 반영해 고쳤다. Playwright F-AWR-01~05 는 record.md.
- 평가 세트의 대조군(모든 후보를 쓰는 가짜 모델)으로 채점이 누출을 잡는지 확인했다: Q1 59/60 · Q3 범위 안 19/20 누출, 범위 밖 0 · 모델 입력에 범위 밖 0(프로토타입의 fake-leaky 와 같음). 실제 모델 측정은 record.md.
