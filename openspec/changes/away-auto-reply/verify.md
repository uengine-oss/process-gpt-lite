# 검증 — away-auto-reply (2026-12-10 15:09 · 단계 A+B)

## 요약
proposal, 스펙 델타 2개(away-auto-reply 새 능력 · link-preview 수정), design, tasks, 앞선 verify.md 를 읽었습니다. 관련 기존 스펙(link-preview · guardrails · messenger-file-mention · ask-teammate)과 구현도 직접 맞춰 봤습니다. 구현은 `server/lib/awayReply/*` · `policy/pdp.js` · `sql/084` · `routes/away.js` · `RoomMessage.vue` · `notify.js` 입니다.
앞선 ⚠️(시간 초과를 정규식으로 가림, 30일 경계, 미리 보기 429, 「여러 대」 절의 회사 상한)는 모두 고쳐졌습니다. 새로 찾은 것도 모두 ⚠️ 입니다. 가장 큰 것은 둘입니다.
- 동시에 처리되면 조용한 시간 안에도 넘김 문구가 두 번 나갈 수 있습니다(A2-2).
- 다른 서버에 붙은 사람에게는 「확인 중」이 보이지 않는데, 이 한계가 design 에만 있고 스펙에는 없습니다(A1-2).

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal 과 스펙이 같은 말을 함 | proposal 「What Changes」와 spec 이 같은 것을 말합니다: 1:1 · 같은 회사 · 구성원, 문턱 0.7, 지어낸 id 는 넘김, 30초, 허용 정책은 꺼진 채로. `none` 과 남은 id 규칙도 spec 과 `core.js` settle 이 같습니다. 30일 경계(「시작하는 날 포함 30일」 · AWR-U-09c)도 `checkMode` 의 `>= 30` 과 맞습니다 | ✅ | — |
| A1-2 | 「확인 중」을 SHALL 로 보이게 하는데, 다른 서버에서는 안 보임 | spec 「받는 쪽은 「확인 중」을 보고…」는 방 사람들에게 SHALL 로 보이게 합니다. design 결정 9 는 묻는 사람이 다른 서버에 붙어 있으면 보이지 않는다고 적습니다(`lib/bus.js` 는 그 서버에 붙은 화면에만 보냄). @AI 와 같은 한계입니다 | ⚠️ | 스펙 요구에 「같은 서버에 붙은 화면에만 — 아니면 답만 온다」를 한 줄 더하기 |
| A1-3 | 「주인이 그 뒤에 쓴 글이 없다」의 시점 | spec 의 대상 확인은 모델을 부르기 전이고, 코드도 행을 잡기 전에 봅니다. 처리 중에 주인이 답하는 경우는 design 위임 판단 표에 까닭과 함께 있습니다 | ⚠️ | (위임 판단으로 적혀 있음) |
| A2-1 | 흐름이 고루 있음 | 다음이 다 있습니다: 대상 아님(AWR-U-02 · F-AWR-03) · 두 번(07) · 동시 카드(11) · 권한 없음(09b · 11b) · 실패(03 · 06) · 상한(07c) · 정책 끔(12) · 빈 자료(「조각 0개면 넘김」) · 정정 실패(문구) · 미리 보기 429 | ✅ | — |
| A2-2 | 조용한 시간이 동시 처리에서 깨짐 | spec 「답은 표시를 단 일반 텍스트…」는 넘김 문구를 「60분 안에 한 번만」(SHALL) 씁니다. 그런데 `service.js` work 는 판정이 끝난 뒤에야 `state='handoff' and posted` 행을 셉니다. 같은 사람의 두 질문이 1.5초보다 길고 30초보다 짧은 간격이면 둘 다 처리 중이라, 둘 다 넘김 문구를 쓸 수 있습니다 | ⚠️ | 넘김을 쓰기 전에 (방 · 묻는 사람) 단위 조건부 갱신이나 advisory lock 으로 한 번만 잡기. 또는 「동시이면 두 번일 수 있음」을 위임 판단으로 적기 |
| A3-1 | 권한 · 개인정보 | 서버가 확인합니다: 남의 프로젝트는 400, 남의 기록 · 정정은 404, 두 번째 정정은 409, 정책을 못 읽으면 막음, 원장에는 사실만(`facts` 에 글 없음). SQL 084 는 RLS 를 켜고 anon · authenticated 의 권한을 거둡니다 | ✅ | — |
| A3-2 | 보관 · 정리 | 90일 삭제는 주인이 설정 · 홈을 열 때만 돕니다(`service.js` prune). 주인이 퇴사하면 묻는 사람의 질문 원문이 무기한 남습니다. 위임 판단 표에 「주인이 열 때」로 적혀 있지만, 퇴사한 경우는 적혀 있지 않습니다 | ⚠️ | 한계로 적거나, 회사 상한을 셀 때 회사 단위로 지우기 |
| A3-3 | 「회사의 시간대」가 사실은 설치 하나의 값 | spec 「…주인이 켤 때만…」은 「회사의 시간대(기본 Asia/Seoul)」라고 합니다. 코드는 서버 env `PRO_TZ` 하나를 씁니다(`service.js` TZ). 이 변수는 원래 있던 것이지만 `install/.env.example` · `server/.env.example` 에 없습니다 | ⚠️ | spec 을 「설치의 시간대(`PRO_TZ`, 기본 Asia/Seoul)」로 고치고 .env.example 에 기본값과 함께 적기 |
| A3-4 | 다국어 · 휴대폰 · 밤 | AWR-U-03c(영어) · F-AWR-05(390 · 밤). 카드 · 오류 문구도 한영 둘 다 있습니다(`core.js` text · `checkMode`) | ✅ | — |
| A4-1 | link-preview MODIFIED | 원 요구 「링크가 있는 메시지 아래에 미리보기 카드를 단다」의 본문과 시나리오 4개를 빠짐없이 옮겼습니다. 더한 것은 한 문단과 시나리오 하나입니다. 화면도 `RoomMessage.vue:147` 에서 `kind !== 'away'` 일 때만 카드를 답니다 | ✅ | — |
| A4-2 | 정책 엔진 · 메신저 | guardrails 스펙에 「카탈로그 정책은 켜진 채로 들어간다」는 요구가 없어 `seedOff` 와 부딪치지 않습니다. messenger-file-mention 「AI 는 「AI」라는 이름으로 답한다」는 @AI 의 경우라, 「<주인>님의 에이전트」 행과 겹치지 않습니다. 약속 읽기는 사람 행만 읽습니다(`agenda/rooms.js` personRow: `role !== 'user'` 제외) | ✅ | — |
| A5 | 열린 change 와 겹침 | edge-step-condition 에는 메신저 · link-preview · 정책 카탈로그 · `context.` 가 없습니다(Grep 0건) | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 재사용 | 다음을 그대로 씁니다: `messenger.postAgent` · `post` · `onChat`(`feedRow` 가 `withTenant` 로 감싸 여러 회사에서도 맞음) · `projectMembers.projectFor` · `memberProjects` · `projectNote.noteRow` · `projectMilestones.rowOf` · `pdp.decide` · `policiesOf` · `skillPack` · `notify.listFor` · 'ai-status' · `askView.OPEN`. 두 번째 구현은 없습니다 | ✅ | — |
| B1-2 | 시간 초과 판별 | `pipeline.js:8` 은 이제 `e.name` 과 마감 시각만 봅니다. 그래도 `agent.js` · `browser.js` 의 비슷한 함수와 따로 있습니다 | ⚠️ | (선택) 공용으로 모으기 |
| B2-1 | 「켜야 허용」 정책 | 서비스는 `matched` 에 `away-reply-allow` 가 있는지 봅니다(`service.js:396`). `seedOff` 는 처음 넣을 때만 봅니다(`pdp.js:40`). 기존 정책의 계약을 깨지 않습니다 | ✅ | — |
| B2-2 | 범위 정책은 실제로 막는 일이 없음 | `facts` 를 늘 `direct/sameCompany/projectMember: true` 로 넣습니다(`service.js:394`). 그래서 `away-reply-boundary` 는 막는 일이 없습니다. design 결정 8 에 「겹쳐 지킴」으로 적혀 있습니다 | ⚠️ | (선택) 정책 화면 설명에 「서버가 먼저 확인함」을 밝히기 |
| B3-1 | 사람 말의 뜻을 코드로 읽지 않음 | 주제는 자연어 그대로 판정에 넘깁니다. `cleanReply` · `replyText` 의 정규식은 마크다운 · 주소 · 끝 문장부호의 꼴만 봅니다. `isMissing` 은 오류 코드 42P01 과 테이블 이름(구조)을 봅니다. `AwayReplySettings.vue` 에는 test · match · includes 가 없습니다 | ✅ | — |
| B3-2 | 미리 보기 상한을 서버 메모리에 둠 | `service.js:225` `previewed` Map 이라 서버가 N 대면 상한도 N 배가 됩니다. design 「여러 대」 절에 한계와 늘릴 때 바뀌는 점이 적혀 있습니다 | ⚠️ | (문서에 까닭이 있음) |
| B3-3 | 상한에 걸리면 줄을 세우지 않고 넘김 | config 원칙은 「줄 세우고 화면에 알림」입니다. design 결정 9 와 「여러 대」 절은 까닭(비동기 메신저, 넘김 문구가 알림 역할, 무거운 자원 없음)을 적고 넘김으로 정했습니다 | ⚠️ | (까닭이 적혀 있음) |
| B3-4 | design 형식 · 공개 저장소 | 다 있습니다: classDiagram · 실패 길이 있는 sequenceDiagram · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 · 위임 판단 표. 이름은 가상(소나무랩스)뿐이고 새 환경 변수가 없습니다 | ✅ | — |
| B4-1 | 요구와 설계가 맞음 | 결정 1~9 가 요구 11개를 덮습니다. 코드 순서(대상 → 유일 키 → 정책 → 상한 → 확인 중 → 자료 → 판정 → 답 쓰기 → 기록 · 원장)가 sequenceDiagram 과 같습니다. 카드는 `noticed_session`, 정정은 `corrected_at` 조건부 갱신으로 한 번만 쓰고, 실패하면 되돌립니다. 설계와 요구가 다른 곳은 A1-2 뿐입니다 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 15:09 · 단계 all · 모델 opus · 140초 · docs=2da7b791fda38608 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
