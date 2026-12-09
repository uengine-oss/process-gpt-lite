# 검증 — skill-size-no-limit (2026-12-10 08:25 · 단계 A+B)

## 요약
proposal, 스펙 델타 2개(folder-skills는 MODIFIED 1 · ADDED 2, local-agents는 MODIFIED 1), design(상태: 구현), tasks, record를 읽었습니다. 기존 `folder-skills` · `local-agents` 스펙과 구현 코드(`secrets.js`, `pcTools.js`, `skillOffer.js`, `skills.js`, `routes/folders.js`, `routes/pcProposals.js`, `nginx.conf`, `FolderDetail.vue`, 데스크톱 `tools.js`)를 대조했습니다.

- 스펙 · 설계 · 코드는 서로 맞습니다. 스킬만의 한도는 `skillLimits()` 하나로 모였고, 사람별 표 · `pending_too_big` · nginx 두 경로 · JSZip 공유도 설계대로 들어가 있습니다. ❌는 없습니다.
- 남은 것은 ⚠️입니다. tasks 체크와 record 시험 절이 구현 상태를 따라오지 못했습니다. 에이전트 서버 100 MB와 Lite 200 MB가 서로 다릅니다. 운영 게이트웨이의 본문 한도는 아직 확인하지 못했습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 델타가 같은 말을 하는가 | proposal 위임 판단 「스킬만의 한도 없음」 ↔ folder-skills 「올리는 스킬은 기존 검사를…」 SHALL NOT ↔ local-agents 「파일은 앱이 읽는다」 ↔ design 결정 1 | ✅ | — |
| A1-2 | 「스킬 등록은 폴더 올리기보다 엄격하지 않다」 ↔ GitHub 가져오기 2 GB | proposal Why · What Changes. GitHub 폴더 안의 200 MB 넘는 스킬은 여전히 등록할 수 없음. 까닭은 design 결정 1 (나)에 있음 | ⚠️ | proposal 문장을 「한 번 올리기 한도 안에서는」으로 좁힘(지난 검증과 같은 지적) |
| A1-3 | 이전 한도(300개 · 8 MB)가 남는 예외 | folder-skills MODIFIED 「예외는 하나다」 · local-agents LA-PP-12 · design 결정 3 | ✅ | — |
| A2-1 | 실패 · 동시 · 빈 상태 · 권한 | SSN-U-01(413) · SSN-I-04(429 `busy`) · SSN-I-02(에이전트 서버 413) · F-SSN-04(앞단이 끊음) · SSN-U-02(ZIP을 열지 못함) · LA-PP-13(총량 · 동시에 둘) · 「올리기 ▾」는 편집자 이상 | ✅ | — |
| A2-2 | 내 PC 제안 카드의 공유 실패 안내(지난 ⚠️) | local-agents LA-PP-12 마지막 AND 줄에 반영됨. `PcProposalCard.vue:88`의 `agent_too_big` 표시 | ✅ | — |
| A3-1 | 사람별 상한 · 임시 공간 | local-agents 「권한과 유효 기간이 제한된 토큰」 단락 · LA-PP-13. `pcTools.js:174-186 holdRoom` · `routes/pcProposals.js:70-76` | ✅ | — |
| A3-2 | 회사별 · 전체 상한 | design 「여러 사용자」: 회사 · 전체 상한은 따로 두지 않고 후속 「skill-upload-company-cap」으로 넘김(위임 판단) | ⚠️ | 후속 작업을 tasks에도 한 줄 남김 |
| A3-3 | 운영 설정 · 문서 | 새 환경 변수 없음(`secret-shapes.json`의 기존 값). nginx 두 경로는 `install/README.md`에 적힘. tasks 6.2는 아직 체크 전 | ✅ | — |
| A3-4 | 공개 저장소의 실제 이름 · 링크 | proposal · design Context에 실제 폴더 · 스킬 이름과 Drive 링크가 있음. design 머리말에 오케스트레이터 결정으로 까닭이 적힘. 스펙 시나리오는 지어낸 이름(「가나정밀-발표-템플릿」)만 씀 | ⚠️ | 까닭이 적힌 결정이라 ⚠️로 둠 |
| A3-5 | 휴대폰 · 밤 화면 · 다국어 | F-SSN-02 · F-SSN-03(390 · 밤 화면). `secrets.js:108-110` · `skills.js:182-183`에 영어 문구 있음 | ✅ | — |
| A4-1 | MODIFIED가 원래 요구를 빠짐없이 옮겼는가 | folder-skills 원래 줄 217~221과 FSK-U-06 · I-08 · U-08이 모두 남고 한도 문장만 바뀜. local-agents 원래 줄 611~620과 LA-PP-01~11이 모두 남음. LA-PP-03은 「파일 301개」를 「한도를 넘는 묶음」으로 바꿈 | ✅ | — |
| A4-2 | 기존 요구와 겹침 | ADDED 「큰 스킬도 회사에 공유하고…」가 기존 「등록한 스킬은 실행에서 쓰인다」와 FSK-I-09(「선택한 하위 폴더만…」)를 가리키고, 크기 안내만 더함 | ✅ | — |
| A4-3 | 「다른 스킬을 부르는 스킬은…」의 「폴더 · ZIP 올리기」 링크 | 기존 요구는 계속 설정 › 스킬을 엶. 새 자리와 부딪치지 않음 | ✅ | — |
| A4-4 | 시험 ID 범위의 숫자 | local-agents 델타는 「DT-01 ~ DT-11」, design 결과는 「DT-01~11(10/10)」 — ID는 11개인데 통과 수는 10 | ⚠️ | 빠진 ID가 있는지, 숫자를 잘못 적었는지 확인해 맞춤 |
| A5-1 | 열린 change와 겹침 | `edge-step-condition`에서 스킬 · upload · nginx를 Grep한 결과 0건 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 한도 값을 다시 씀 | `secrets.js:106 skillLimits()`가 기존 `BATCH.uploadFiles · uploadBytes · LIMITS.largeFileBytes`를 씀. `skillSize.test.js:74`가 `SKILL_MAX_*`이 사라졌는지 확인 | ✅ | — |
| B1-2 | 「올리는 중」 표를 함께 씀 | `routes/folders.js:128-141 takeSlot` · `:168 slotted`를 `/folders/skills/import`(:180) · `…/skill-offer/register`(:212)와 폴더 묶음(:524)이 함께 씀 | ✅ | — |
| B1-3 | 「＋ 스킬 추가」 부품 | `SkillAdd.vue` 하나를 설정 · 폴더 목록 · `FolderDetail.vue:40,609`에서 씀. 두 번째 구현이 아님 | ✅ | — |
| B1-4 | 데스크톱 인코더가 둘째로 생김 | 데스크톱 `tools.js batchOf`. 까닭(패키징된 앱이라 불러 쓸 수 없음)과 형식 시험(tasks 4.2)이 design 결정 3에 적힘 | ⚠️ | 형식 시험이 CI에서 늘 돌게 함 |
| B1-5 | ZIP 만들기가 둘로 갈림 | 회사 공유는 JSZip(`skills.js:198 zipDir`)으로 바꿨고, `missions.js` · `ways.js`는 여전히 `zip` 명령을 씀. 같은 한국어 이름 결함이 남는다고 design 결정 4에 「범위 밖 · 보고」로 적힘 | ⚠️ | 후속 change로 `zipDir`를 함께 쓰게 함 |
| B2-1 | 회사 공유 계약 | `skills.js:180-184`가 상태 코드 413만 보고 `agent_too_big`으로 알림(응답 문구는 해석하지 않음). 기존 FSK-I-09의 비공개로 남기는 동작은 그대로 | ✅ | — |
| B2-2 | 에이전트 서버 한도와 Lite 한도가 다름 | Lite는 200 MB까지 등록. deepagents `SKILL_UPLOAD_MAX_MB`는 100이라 압축해서 100~200 MB인 스킬은 공유가 늘 실패함. design 결정 4 · Non-Goals에 「보고만 함, 오케스트레이터가 맡김」으로 적힘 | ⚠️ | 그쪽 저장소 작업을 후속으로 등록함 |
| B2-3 | 앞단 본문 한도 | `nginx.conf:103-112`가 두 경로만 200m을 엶. 운영 게이트웨이 · 인그레스가 50 MB를 넘는 한 요청을 통과시키는지는 확인 못 함(design Risks · record 「남은 것」) | ⚠️ | Accept 때 실측해 record에 남김 |
| B3-1 | 사람 말을 코드로 해석하지 않음 | 한도는 개수 · 바이트로, 압축 여부는 확장자로(`skills.js:196 PACKED`), 공유 실패는 상태 코드로 판단함. 이번 변경분에서 뜻을 읽는 정규식은 찾지 못함 | ✅ | — |
| B3-2 | 같은 파일의 기존 코드 | `skills.js:217 privateSkillFor`가 사람 말을 `/스킬\|skill/i` · `includes`로 읽음. 이번 change가 고친 곳(`share` · `zipDir`) 밖의 기존 코드로 보이지만 diff로는 확인 못 함 | ⚠️ | 이번 범위가 아니면 별도 후속으로 원칙 위반을 등록함 |
| B3-3 | design 형식 | ADR 머리말 · Context · Goals · Decisions(고르지 않은 안 포함) · classDiagram · sequenceDiagram 2개 · 배포 flowchart · 여러 사용자 · Risks · 결과가 모두 있음 | ✅ | — |
| B3-4 | 앱 서버 여러 대 | 표와 받는 중인 본문은 서버마다 셈. 기다리는 총량은 잠시 「서버 수 × 200 MB」까지 넘을 수 있다고 design 「여러 사용자」에 적힘(개수 10개 상한은 그대로) | ⚠️ | 더 엄격해야 하면 사람 단위 advisory lock |
| B3-5 | 무거운 일을 요청 안에서 함 | 200 MB 커밋 · ZIP · 보내기를 요청 안에서 함. 22.2초를 재어 적었고, `proxy_read_timeout`에 가까워지면 작업 파드로 옮긴다는 조건이 적힘 | ⚠️ | 위임 판단으로 받아들임 |
| B4-1 | 요구와 설계 · 코드가 맞는가 | SSN-U-01 → 결정 1 · 2 · 6, SSN-I-04 → 결정 2, LA-PP-12 → 결정 3, LA-PP-13 → 결정 7(`holdRoom`), SSN-I-01 · 02 → 결정 4, F-SSN-03 → 결정 5. 그림의 이름(`skillLimits` · `holdRoom` · `zipDir` · `SkillAdd.vue` · `skillBatch`)이 모두 코드에 있음 | ✅ | — |
| B4-2 | 기록이 구현 상태를 따라오는가 | design 상태는 「구현」이고 record에도 구현이 적혀 있음. 그런데 tasks 1.4~6.4가 모두 체크 전이고, record 「시험」 절이 자리표시자 `TESTS_SECTION`으로 남아 있음 | ⚠️ | tasks를 체크하고 record 시험 절을 채움(tasks 6.1 · 6.2) |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 08:25 · 단계 all · 모델 opus · 96초 · docs=ad987295e1bf22ae · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
