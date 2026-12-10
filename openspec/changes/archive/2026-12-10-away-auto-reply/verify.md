# 검증 — away-auto-reply (2026-12-10 15:22 · 단계 A+B)

## 요약
읽은 것은 proposal, 스펙 델타 2개(away-auto-reply 새 능력 · link-preview MODIFIED), design, tasks, 앞선 verify.md 입니다. 관련 기존 스펙(link-preview · guardrails), 열린 change edge-step-condition, 구현(`server/lib/awayReply/*` · `routes/away.js` · `policy/catalog.js` · `pdp.js` · `notify.js` · `RoomMessage.vue` · `AwayReplySettings.vue`)도 직접 맞춰 봤습니다. ❌ 는 없습니다. 다만 앞선 검증의 ⚠️ 넷이 문서에도 코드에도 그대로 남아 있습니다: 동시 처리 때 조용한 시간이 깨짐, 「확인 중」이 다른 서버에서는 안 보임, 퇴사한 주인의 기록 보관, `PRO_TZ` 문서. 새로 찾은 것은 둘입니다: 회사 정책이 꺼져 있어도 미리 보기가 모델을 부름, 스펙의 넘김 까닭 목록이 시나리오 · 코드와 다름.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal 과 스펙이 같은 말을 함 | 다음이 proposal 「What Changes」 · spec · `core.js` settle 에서 모두 같습니다: 1:1 · 같은 회사 · 구성원, 문턱 0.7, 지어낸 id 는 버림, 30초, 허용 정책은 꺼진 채로, `none` · `grounded` 규칙. 30일 경계(AWR-U-09c)도 `checkMode` 의 `daysBetween >= maxDays` 와 맞습니다 | ✅ | — |
| A1-2 | 넘김 까닭 목록이 시나리오 · 코드와 다름 | spec 「모든 대신 답은 기록되고…」의 까닭 목록은 「자료 없음 · 판정 오류 · 시간 초과 · 확신 낮음 · 상한 · 답 쓰기 실패」입니다. 그런데 AWR-U-03d 는 `not_grounded` 를 씁니다. `settle` 은 `judge_handoff` · `invented_ids` · `no_usable` 도 내고, 조용한 시간에는 `…:quiet` 를 붙입니다 | ⚠️ | 스펙 목록에 「판정이 넘김 · 지어낸 id · 질문과 맞지 않음(not_grounded) · 조용한 시간」을 더하기 |
| A1-3 | 「확인 중」을 SHALL 로 보이게 하는데, 다른 서버에서는 안 보임 | spec 「받는 쪽은 「확인 중」을 보고…」는 SHALL 입니다. design 결정 9 는 다른 서버에 붙은 화면에는 보이지 않는다고 적습니다(`lib/bus.js`). 앞선 검증의 지적이 스펙에 아직 반영되지 않았습니다 | ⚠️ | 스펙에 「같은 서버에 붙은 화면에만 — 아니면 답만 온다」 한 줄 |
| A1-4 | 처리 중에 주인이 직접 답함 | 주인이 먼저 답했는지는 행을 잡기 전에 한 번만 봅니다(`service.js` handle). design 「위임 판단」 표에 까닭이 적혀 있습니다 | ⚠️ | (위임 판단으로 적혀 있음) |
| A2-1 | 흐름이 고루 있음 | 시나리오가 다 있습니다: 대상 아님(AWR-U-02 · F-AWR-03), 두 번(07), 주인이 먼저(07b), 상한(07c), 동시 카드(11), 권한 없음(09b · 11b), 실패 · 시간 초과(03 · 06), 정책 끔(12), 빈 자료, 정정 실패 문구, 미리 보기 429 | ✅ | — |
| A2-2 | 동시 처리 때 조용한 시간이 깨짐 | spec 은 넘김 문구를 「60분 안에 한 번만」(SHALL) 씁니다. 그런데 `service.js` work 는 판정이 끝난 뒤에야 `state='handoff' and posted` 행을 셉니다. 같은 사람이 1.5초~30초 간격으로 두 번 물으면 두 질문이 함께 처리 중이라 넘김 문구가 두 번 나갈 수 있습니다. 상한 세기도 같은 꼴입니다. 앞선 검증의 지적인데 코드 · 위임 판단 표 어디에도 반영되지 않았습니다 | ⚠️ | 넘김을 쓰기 전에 (방 · 묻는 사람) 단위 조건부 갱신이나 advisory lock 으로 한 번만 잡기. 아니면 「동시이면 두 번일 수 있음」을 위임 판단 표에 적기 |
| A2-3 | 회사 정책이 꺼져도 미리 보기는 모델을 부름 | `service.js` preview 는 `companyOn` 을 보지 않습니다. 화면(`AwayReplySettings.vue:87`)도 미리 보기 단추를 막지 않습니다. 스펙 「켜기 전에 「이렇게 답해요」를 미리 본다」와 「회사는 정책으로 막거나 끈다」 어디에도 이 경우가 정해져 있지 않습니다 | ⚠️ | 둘 중 하나를 스펙 · 위임 판단으로 정하기: 꺼진 회사에서도 미리 보기를 허용, 또는 서버에서 409 |
| A3-1 | 권한 · 개인정보 | 서버가 확인합니다: 남의 프로젝트는 400(`checkMode` choosable), 남의 기록 · 정정은 404(`owner_id` 조건), 두 번째 정정은 409, 정책을 읽지 못하면 막음, 원장 `facts` 에는 글이 없음. 라우트는 모두 `auth` 뒤에 있습니다 | ✅ | — |
| A3-2 | 보관 · 정리 | 90일 삭제는 주인이 설정 · 홈을 열 때만 돕니다(`prune`). 주인이 퇴사하거나 다시 열지 않으면 묻는 사람의 질문 원문이 계속 남습니다 | ⚠️ | 한계로 적거나, 회사 단위로 지우는 길(정책 판정 때 · 상한 셀 때) 더하기 |
| A3-3 | 「회사의 시간대」가 사실은 설치 하나의 값 | spec 은 「회사의 시간대(기본 Asia/Seoul)」라고 합니다. 코드는 서버 env `PRO_TZ` 하나를 쓰고(`service.js` TZ), 이 변수는 `.env.example` 에 없습니다. 원래 있던 변수라 새 설정은 아닙니다 | ⚠️ | 스펙을 「설치의 시간대(`PRO_TZ`)」로 고치고 .env.example 에 기본값과 함께 적기 |
| A3-4 | 다국어 · 휴대폰 · 밤 | 다음이 있습니다: AWR-U-03c(영어), F-AWR-05(390 · 밤), `core.js` text 의 ko · en, 오류 문구의 한영 | ✅ | — |
| A4-1 | link-preview MODIFIED 를 빠짐없이 옮김 | 원 요구 「링크가 있는 메시지 아래에 미리보기 카드를 단다」의 본문과 시나리오 4개가 그대로 있습니다. 더한 것은 한 문단과 시나리오 하나입니다. 서버는 화면이 `GET /api/link-preview` 를 부를 때만 링크를 읽고(「화면에 들어올 때 읽고…」 요구), `RoomMessage.vue:147` 은 `kind !== 'away'` 일 때만 카드를 답니다. 그러니 「서버는 그 주소를 읽지 않는다」가 지켜집니다 | ✅ | — |
| A4-2 | 정책 엔진 · 결정 원장 | guardrails 스펙에 「카탈로그 정책은 켜진 채로 들어간다」는 요구가 없어 `seedOff` 와 부딪치지 않습니다. 결정 네 가지(`allow_audit` 등)의 뜻도 같게 씁니다 | ✅ | — |
| A5 | 열린 change 와 겹침 | edge-step-condition 은 프로세스 지도 간선 조건만 다룹니다. 메신저 · link-preview · 정책 카탈로그 · `context.` 는 없습니다(Grep: 「정책」은 간선의 「기본 정책」 뜻으로만 나옴) | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 이미 있는 것을 다시 씀 | 다음을 그대로 씁니다: `messenger.postAgent` · `post` · `onChat` · `split` · `membersOf`, `projectMembers.projectFor` · `memberProjects`, `projectNote.noteRow` · `projectMilestones.rowOf`, `pdp.decide` · `policiesOf`, `skillPack`, `notify.listFor`, 'ai-status', `askView.OPEN`, `lang.withLang` · `usage.withUsage`. 같은 일을 하는 두 번째 구현은 없습니다 | ✅ | — |
| B1-2 | 시간 초과 판별이 모듈마다 따로 있음 | `pipeline.js:8` timedOut 은 `mailReply.js:63` · `judge.js:143` · `transcribe.js:130` 과 같은 한 줄입니다 | ⚠️ | (선택) 공용 도우미로 모으기 |
| B2-1 | 「켜야 허용」 정책이 기존 계약을 깨지 않음 | 서비스는 `matched` 에 `away-reply-allow` 가 있는지 봅니다(`service.js:396`). `seedOff` 는 처음 넣을 때만 씁니다(`pdp.js:40`). 다른 정책의 결정 방식은 바뀌지 않습니다 | ✅ | — |
| B2-2 | 범위 정책은 실제로 막는 일이 없음 | `facts` 를 늘 `direct/sameCompany/projectMember: true` 로 넣습니다(`service.js:394`). design 결정 8 과 카탈로그 설명(`catalog.js:214` 「keeps the same rule twice」)에 이 점이 밝혀져 있습니다 | ⚠️ | (까닭이 적혀 있음) |
| B2-3 | 상태를 한 곳에서 다룸 | 설정 · 회차는 `pro_away_modes`, 기록은 `pro_away_replies`, 원장은 `pro_policy_decisions`, 카드는 `notifications` 에 둡니다. 같은 상태를 두 곳에서 다루지 않고, 원장에는 원문 없이 결과만 씁니다 | ✅ | — |
| B3-1 | 사람 말의 뜻을 코드로 읽지 않음 | 주제 · 메모는 자연어 그대로 판정에 넘깁니다. `cleanReply` · `replyText` 의 정규식은 마크다운 · 주소 · 끝 문장부호의 꼴만 봅니다. `isMissing` 은 오류 코드 42P01 과 테이블 이름(구조)을, `parseJudge` 는 JSON 꼴을 봅니다. 「없다」류 걸러내기도 낱말 검사가 아니라 판정의 `grounded` 로 합니다 | ✅ | — |
| B3-2 | 미리 보기 상한을 서버 메모리에 둠 | `service.js:225` 의 `previewed` Map 이라 서버가 N 대면 상한도 N 배가 됩니다. design 「여러 대」 절에 한계와 늘릴 때 바뀌는 점이 적혀 있습니다 | ⚠️ | (문서에 까닭이 있음) |
| B3-3 | 상한에 걸리면 줄을 세우지 않고 넘김 | config 원칙은 「줄 세우고 화면에 알림」입니다. design 결정 9 · 「여러 대」 절이 까닭(비동기 메신저, 넘김 문구가 알림 역할, 무거운 자원 없음)을 적었습니다 | ⚠️ | (까닭이 적혀 있음) |
| B3-4 | design 형식 · 공개 저장소 · 설정 | 다 있습니다: ADR 머리말, classDiagram, 실패 길이 있는 sequenceDiagram, 「배포 변화 없음」, 「여러 사용자 · 여러 대일 때」, 위임 판단 표. 사람 이름은 가상(소나무랩스 도윤서 · 송지후)이고, record.md 의 데모 계정은 시험용이며 지웠다고 적혀 있습니다. 새 환경 변수는 없습니다 | ✅ | — |
| B4-1 | 요구와 설계가 맞음 | 결정 1~9 가 스펙 요구 11개를 덮습니다. 코드 순서(대상 → 유일 키 → 정책 → 상한 → 확인 중 → 자료 → 판정 → 답 쓰기 → 기록 · 원장)가 sequenceDiagram 과 같습니다. 카드는 `noticed_session`, 정정은 `corrected_at` 조건부 갱신으로 한 번만 쓰고, 실패하면 되돌립니다. 다른 곳은 A1-2 · A1-3 · A2-3 뿐입니다 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 15:22 · 단계 all · 모델 opus · 150초 · docs=609f3734cca030e0 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
