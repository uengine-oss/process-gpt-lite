# 검증 — model-retry-skill-learning (2026-12-17 19:46 · 단계 A+B)

## 요약
proposal, 스펙 델타 두 개(model-retry-skill-learning · chat-composer), design, tasks, record를 읽었습니다. 기존 스펙 chat-composer와 이번에 바뀐 코드도 함께 봤습니다(`server/lib/modelRetry*.js` · `server/routes/modelRetry.js` · `server/sql/090_model_retry.sql` · `ModelRetryAdmin.vue` · `SettingsSheet.vue` · `server/index.js`).
08:36 검증에서 물을 것으로 남았던 두 가지는 12-17 사용자 결정으로 반영됐습니다. 하나는 회사 설정으로 켜기 · Opus 기본 꺼짐이고, 다른 하나는 90일 보관입니다. 관리자 권한은 서버가 확인하고, 설정은 요청마다 DB에서 읽습니다. 정리 작업은 SQL 한 문장이라 여러 대에서 같이 돌아도 됩니다.
❌는 없습니다. 주의할 점은 세 가지입니다. 화면에 보이는 단계 이름이 실제로 부른 모델과 다를 수 있습니다. 보관 기한 정리가 `running` · `saving` 기록도 지웁니다. 요청에 있던 「소넷」 단계가 왜 「중간 모델」로 바뀌었는지 문서에 까닭이 없습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 델타가 같은 말을 함(회사 설정 · 네 단계 · Opus 기본 꺼짐 · 90일 보관 · 승인 뒤에만 저장) | proposal 「What Changes」 · 「영향 범위」 ↔ spec 「회사 관리자가 단계 · 비용 한도 · 기록 보관 기한을 정한다」 · 「전환해도 비용과 외부 전달 및 중단 경계를 유지한다」 | ✅ | — |
| A1 | 요청은 「로컬 → 하이쿠 → 소넷 → 오퍼스」인데 proposal은 「로컬 → 중간 모델 → Haiku → Opus」(소넷이 빠짐). 12-15 비즈니스 승인은 받았지만 바꾼 까닭이 문서에 없음 | proposal 「요청」 ↔ 「What Changes」, record 「승인」 | ⚠️ | proposal 「해석한 의도」에 왜 바꿨는지 「위임 판단」으로 적기 |
| A1 | 단계 이름은 고정(「Claude Haiku」 등)인데 모델 별칭은 관리자가 마음대로 적음. 그래서 화면에 「Claude Haiku」라고 나와도 실제로는 다른 모델일 수 있음. 스펙은 「전환한 모델과 이유를 답변에 표시」를 요구함 | `modelRetry.js` STEPS · `runSteps`의 `row.model = model.name` ↔ spec 「기본 채팅의 단계별 답변은…」 | ⚠️ | 시도 내역에 실제 별칭도 함께 보여 주거나, 이름을 「2단계」처럼 중립적으로 바꾸기 |
| A1 | 「이번 답변 방식」의 「답을 기다리지 않는 동안」 조건이 F-CPL-08 시나리오에만 있고 본문에는 없음. 본문의 「정책이 켜진 사용자」도 이제는 회사 설정이라 낱말이 맞지 않음 | chat-composer 델타 본문 둘째 항목 | ⚠️ | 본문에 「답을 쓰는 동안(■)에는 없다」를 넣고, 「회사가 켠」으로 고치기 |
| A2 | 회사 설정이 꺼짐 · 관리자 아님 · 잘못된 설정 · 보관 기한 · 저장 실패 · 중복 · 중단 · 빈 목록 | spec 「회사 설정이 꺼져 있다」 · 「관리자가 아니다」 · 「잘못된 설정」 · 「보관 기한이 지났다」 · 「승인했지만 스킬 저장이 실패한다」 · 「같은 요청이 두 대에 도착한다」 | ✅ | — |
| A2 | 보관 기한이 지나 지워진 승인 대기 후보를 화면에서 승인하면 어떻게 되는지 시나리오가 없음. 서버는 409를 냄 | `routes/modelRetry.js` decision(`candidate` 없음 → 409) ↔ spec 「보관 기한이 지났다」 | ⚠️ | 「만료된 제안을 승인하면 저장하지 않고 만료를 알린다」 시나리오 추가 |
| A2 | 단계별 답변에도 4,000자 상한이 있는데 스펙에 없음(이전 지적이 남아 있음) | `modelRetryRuns.js` `retryForChat`(`text.length > 4000`) ↔ spec은 글 추출에만 4,000자를 적음 | ⚠️ | 채팅 요구에도 상한과 넘었을 때의 결과를 적기 |
| A3 | 정리 대상 상태가 스펙과 다름. 코드는 `state <> 'saved'`라서 `running`도 지우고, `saving`도 지움. `saving` 기록이 지워지면 design 「Risks」의 「실행 키로 저장 상태와 비공개 저장본을 대조한다」를 할 수 없게 됨 | `modelRetrySettings.js` `sweepExpired` ↔ spec 「보관 기한이 지났다」(running은 목록에 없음) | ⚠️ | 스펙에 `running`을 넣거나, `saving`은 정리에서 빼고 따로 알리기 |
| A3 | 권한 · 개인정보 · 비용 상한 · 설정 문서 | 관리자 확인 `adminOnly`(서버). 원문은 저장하지 않음. `checkSettings`가 단계 비용 0 · 같은 모델 · 기한 범위를 검사함. 새 환경 변수가 없고 `PRO_MODEL_RETRY_POLICY`도 지워짐. `docs/model-retry-skill-learning/README.md` 갱신됨 | ✅ | — |
| A3 | 다국어: 서버 오류와 관리자 설정 문구가 한국어로만 되어 있음 | `routes/modelRetry.js` · `checkSettings` 오류 문구. 이웃 서버 코드는 `L(ko,en)`을 씀(`server/index.js:914`) | ⚠️ | 서버 문구에 `L()` 쓰기 |
| A3 | 공개 저장소의 사람 이름: 「안치윤 복제」(음성 복제)는 실제 사람 이름으로 보임. 다만 예전 change들에도 같은 표기가 있음 | `record.md` 「영상」 | ⚠️ | 확인하지 못했습니다. 실제 사람이면 「복제 음성」으로만 적기 |
| A4 | chat-composer MODIFIED가 원래 요구를 빠짐없이 옮김. 「폴더 붙이기」 → 「지식 붙이기」는 knowledge-naming 스펙과 맞음 | `openspec/specs/chat-composer/spec.md` 「입력창의 「+」 하나로…」 본문 · F-CPL-01~07 · CPL-U | ✅ | — |
| A4 | temperature를 다시 보내지 않는 것과 기존 재전송 규칙의 관계가 어디에도 적혀 있지 않음(이전 지적이 남아 있음) | llm-model-compat 「모델이 거절한 temperature는 빼고 다시 보내며…」 ↔ spec 「첫 호출부터 호환성을 유지한다」 | ⚠️ | llm-model-compat 쪽에 「한 번만 보내는 호출은 예외」라는 참조 남기기 |
| A4 | 요금제 「모델 등급(빠른 · 표준 · 고급)」을 정의한 기존 스펙이 없음(`openspec/specs`에 「좌석」이 0건) | spec 「좌석 권한과 비용을 우회하지 않는다」 | ⚠️ | 등급의 뜻은 요금제 카탈로그(`fast · standard · pro`)를 따른다고 한 줄 적기 |
| A5 | 열린 다른 change가 없음 | `openspec/changes/*/proposal.md` → 이 change 하나뿐 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 회사 설정을 기능마다 테이블 하나로 두는 기존 방식을 따름 | `pro_link_preview_settings`(051) · `pro_background_settings`(054)와 같은 RLS · 서버 전용 방식. 관리자 화면도 `BrowserApprovalAdmin`과 같은 `app.me?.admin` 자리 | ✅ | — |
| B1 | 요금제 좌석 · 정기 작업 · 비공개 스킬 저장 · 모델 클라이언트를 다시 씀 | `seatTiersOf` → `plans/apply.js`의 `subscriptionOf` · `seatOf`, `catalog`. `every(24h)`. `skills.saveDraftPrivate`. `llm.chat`(사람별 LiteLLM 키). 새 한도 구조를 만들지 않음 | ✅ | — |
| B2 | 상태를 한 곳에서 다룸. 설정은 서버 메모리에 두지 않음 | `pro_model_retry`에서 조건부로 상태를 바꿈. `settingsOf`는 요청마다 DB에서 읽음. 읽을 수 없는 행은 꺼짐으로 봄 | ✅ | — |
| B2 | 좌석 등급은 단계 이름에 고정되고, 실제 모델 허용은 게이트웨이 키가 따로 정함. 그래서 관리자가 등급보다 비싼 별칭을 낮은 단계에 적어도, 막는 곳은 게이트웨이뿐임 | `STEPS` tier ↔ `llm.js` `llmKeys.send` | ⚠️ | design 결정 6에 「별칭과 등급이 맞는지는 게이트웨이 키 허용 모델이 최종으로 막는다」고 적기 |
| B3 | 사람 말의 뜻을 규칙으로 읽지 않음 | 거부 · 도구 필요 · 미완성은 모델이 낸 JSON `status`로만 판단함. 원문 일치(`text.includes`)와 중복(`Set`)은 바이트 · 구조 검사 | ✅ | — |
| B3 | 여러 대 · 권한 · 설정 문서 | DB에서 회사 · 사람 · 실행 키로 선점함. 설정은 다음 요청부터 모든 서버에 같음. 관리자 확인은 서버가 함. 정리는 한 문장이라 두 번째는 지울 것이 없음. 환경 변수 없음 | ✅ | — |
| B3 | design 형식: 머리말 · class · sequence · 배포 그림 · 여러 대 절이 있음. 다만 sequence에 관리자 설정 · 좌석 확인 · 비용 중단 · 저장 실패 분기가 없고, 결정 1 · 2 · 4 · 5에는 「고르지 않은 안」이 없음. 머리말 상태가 「검토 전」인데 record에는 승인이 기록돼 있음 | `design.md` 「그림」 · 「Decisions」 · 머리말 | ⚠️ | sequence에 실패 분기를 넣고, 결정마다 고르지 않은 안을 적고, 상태 고치기 |
| B3 | 앱 서버 안에서 동기로 부름(최대 30초 × 4). 사람별 동시 실행 상한이 없음. 까닭은 design 「여러 사용자 · 여러 대일 때」에 적혀 있음 | `design.md` 「여러 사용자 · 여러 대일 때」 | ⚠️ | 게이트웨이 동시 호출 한도와 사람별 상한을 수치로 적기 |
| B4 | 설계와 요구가 맞음 | 결정 6 ↔ 「회사 관리자가 단계…를 정한다」 · 「좌석 권한과 비용을 우회하지 않는다」. 결정 7 ↔ 「보관 기한이 지났다」. 지문 비교 ↔ 「승인 대기 중 절차가 바뀐다」. tasks 1.8 · 1.9 · 2.11 | ✅ | — |
| B4 | 시험 결과에 옛 단계 이름이 남아 있음(「로컬·Haiku·Sonnet·Opus 순서」) | `e2e/results/server.txt:11` | ⚠️ | 시험 이름을 지금 단계 이름에 맞추기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-17 19:46 · 단계 all · 모델 opus · 152초 · docs=a61995ae3045a61a · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
