# 검증 — skill-size-no-limit (2026-12-10 08:57 · 단계 A+B)

## 요약
proposal, 스펙 델타 2개(folder-skills: MODIFIED 1 · ADDED 2, local-agents: MODIFIED 1), design · tasks · record를 읽었습니다. 기존 `folder-skills` · `local-agents` · `champion-folders` 스펙과 구현 코드(`secrets.js`, `skills.js`, `routes/folders.js`, `pcTools.js`, `SkillAdd.vue` 사용처, `nginx.conf`, 데스크톱 `tools.test.js`)를 대조했습니다.
❌는 없습니다. 스킬 한도는 `skillLimits()` 하나로 모였고, 사람별 「올리는 중」 표와 `SkillAdd.vue` 부품도 새로 만들지 않고 기존 것을 함께 씁니다.
남은 것은 모두 ⚠️입니다. 크게 셋입니다.
- 에이전트 서버 한도(100 MB)와 Lite 한도(200 MB)가 다릅니다.
- nginx 200m는 고정값인데 스펙은 「설정값이 바뀌면 함께 바뀐다」고 말합니다.
- 큰 단일 요청을 도중에 그만두는 흐름이 스펙에 없습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 델타 ↔ design의 「한도 없음」 해석 | proposal 위임 판단 「스킬만의 한도 없음」 ↔ folder-skills 「올리는 스킬은 기존 검사를…」 SHALL NOT ↔ local-agents 「파일은 앱이 읽는다」 ↔ design 결정 1 | ✅ | — |
| A1-2 | 「스킬 등록은 폴더 올리기보다 엄격하지 않다」 ↔ GitHub 가져오기 2 GB | proposal What Changes 첫 줄. GitHub 폴더 안의 200 MB 넘는 스킬은 여전히 막힘. 까닭은 design 결정 1 (나)에 있음. 지난 검증에서도 지적했는데 문장이 그대로임 | ⚠️ | proposal 문장을 「한 번 올리기 한도 안에서는」으로 좁힘 |
| A1-3 | 「설정값이 바뀌면 스킬 한도도 함께 바뀐다」 ↔ 앞단 200m 고정 | folder-skills MODIFIED 둘째 줄 ↔ `install/docker/nginx.conf:103-112`(200m) · design 결정 2. 설정값을 200 MB보다 올리면 앞단이 먼저 끊음 | ⚠️ | 스펙이나 install/README에 「한도를 올리면 nginx 두 경로도 함께 올린다」를 적음 |
| A1-4 | 이전 한도(300개 · 8 MB) 예외 | folder-skills 「예외는 하나다」 · local-agents LA-PP-12 · design 결정 3이 같은 말을 함 | ✅ | — |
| A2-1 | 실패 · 동시 · 권한 흐름 | SSN-U-01(413) · SSN-I-04(429 `busy`, 다른 사람은 막히지 않음) · SSN-I-02(에이전트 서버 413) · F-SSN-04(앞단이 끊음) · SSN-U-02(ZIP을 열지 못함) · LA-PP-13(총량 · 동시에 둘) · 「올리기 ▾」는 편집자 이상 | ✅ | — |
| A2-2 | 큰 단일 요청의 진행 표시 · 그만두기 | 200 MB 한 요청인데, 폴더 올리기의 「그만두기」(champion-folders F-DR-12) 같은 취소 · 진행 흐름이 스킬 등록 요구에 없음. 429를 받고 다시 보내기를 기다리는 중의 취소도 없음 | ⚠️ | 진행 중 표시와 「그만두기」(또는 「지원 안 함」)를 한 줄로 정함 |
| A2-3 | 같은 일을 두 번 | 같은 이름은 기존 「같은 이름의 스킬은 덮어쓰지 않는다」(409 `name_taken`)가 막음 | ✅ | — |
| A3-1 | 사람별 상한 · 임시 공간 | local-agents 「권한과 유효 기간이 제한된 토큰」 단락 · LA-PP-13(`pending_too_big`), design 결정 7 | ✅ | — |
| A3-2 | 회사별 · 전체 상한 | design 「여러 사용자」: 후속 「skill-upload-company-cap」으로 넘김(위임 판단, 까닭 있음). record.md:73에도 적힘 | ⚠️ | — (위임 판단) |
| A3-3 | 운영 설정 · 문서 | 새 환경 변수 없음. nginx 두 경로와 `SKILL_UPLOAD_MAX_MB`는 `install/README.md:158-159`에 적힘 | ✅ | — |
| A3-4 | 공개 저장소의 실제 이름 · 링크 | proposal · design Context에 실제 GitHub 폴더 · 스킬 이름과 Drive 링크가 있음. design 머리말에 오케스트레이터 결정으로 까닭이 적힘. 스펙은 지어낸 이름만 씀 | ⚠️ | — (까닭 적힘) |
| A3-5 | 휴대폰 · 밤 화면 · 다국어 | F-SSN-02 · F-SSN-03(390 · 밤 화면). `secrets.js:110` · `skills.js:182-183`에 영어 문구 있음 | ✅ | — |
| A4-1 | MODIFIED가 원래 요구를 빠짐없이 옮겼는가 | folder-skills 원래 줄 216~233(FSK-U-06 · I-08 · U-08)이 모두 남고 한도 문장만 바뀜. local-agents 원래 줄 609~672(LA-PP-01~11)가 모두 남음. LA-PP-03의 「파일 301개」는 「한도를 넘는 묶음」으로 바뀜 | ✅ | — |
| A4-2 | 기존 요구와의 관계 | ADDED 「큰 스킬도 회사에 공유하고…」는 「등록한 스킬은 실행에서 쓰인다」와 FSK-I-09(「선택한 하위 폴더만…」)를 가리키고 크기 안내만 더함. ADDED 「폴더 탭에서도…」는 「설정 › 스킬에 「＋ 스킬 추가」…」의 「일반 폴더는 만들지 않는다」와 같은 말을 함 | ✅ | — |
| A4-3 | 동시 요청 규칙 | champion-folders F-DR-08은 「같은 폴더 두 번째 429 · 사람당 둘」. 스킬 등록은 폴더 키 없이 사람당 둘만 셈(`routes/folders.js:169` `takeSlot(person)`). 델타 SSN-I-04와 맞음 | ✅ | — |
| A4-4 | 시험 ID 숫자 | 「DT-01~11(10/10)」: `tools.test.js`에서 DT-10은 DT-06 안(:413)에 들어 있어 시험 수가 10개임. 모순 아님 | ✅ | — |
| A5-1 | 열린 change와 겹침 | `edge-step-condition`에서 skill · 스킬 · upload · 올리기를 Grep한 결과 0건 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 한도 값을 다시 씀 | `secrets.js:106 skillLimits()`가 기존 `BATCH.uploadFiles · uploadBytes · LIMITS.largeFileBytes`를 씀. `skillOffer.js` · `pcTools.js` · `routes/folders.js:181` · `routes/pcProposals.js:70`이 모두 이 값을 씀. `skillSize.test.js:74`가 `SKILL_MAX_*`이 없어졌는지 확인함 | ✅ | — |
| B1-2 | 「올리는 중」 표를 함께 씀 | `routes/folders.js:131 takeSlot` · `:169 slotted`를 `/folders/skills/import`(:180) · `skill-offer/register`(:212) · 폴더 묶음(:524)이 함께 씀 | ✅ | — |
| B1-3 | 「＋ 스킬 추가」 부품 | `SkillAdd.vue` 하나를 `SkillList.vue:90` · `FolderList.vue:295` · `FolderDetail.vue:609`가 씀. 두 번째 구현이 아님 | ✅ | — |
| B1-4 | 데스크톱 묶음 인코더(둘째 인코더) | `desktop/src/runner/tools.js:290`. 까닭(패키징된 앱이라 화면 · 서버 모듈을 불러 쓸 수 없음)과 형식 시험이 design 결정 3에 적힘 | ⚠️ | — (까닭 · 형식 시험 있음) |
| B1-5 | ZIP을 만드는 코드가 갈림 | 새 `skills.js:198 zipDir`(JSZip 스트림)는 기존 `seats.js:1098 keptZip`(JSZip `generateNodeStream` · 지연 파일)과 같은 일을 함. `missions.js` · `ways.js`는 여전히 `zip` 명령을 씀(design 결정 4 「범위 밖 · 보고」) | ⚠️ | 후속으로 공용 「폴더 → UTF-8 ZIP 스트림」 하나로 모음 |
| B2-1 | 회사 공유 계약 | `skills.js:180-184`가 상태 코드 413만 보고 `agent_too_big`으로 알림(응답 문구는 해석하지 않음). FSK-I-09의 「비공개로 남김」은 그대로 | ✅ | — |
| B2-2 | 에이전트 서버 100 MB ↔ Lite 200 MB | 압축해서 100~200 MB인 스킬은 공유가 늘 실패함. design 결정 4 · Non-Goals에 「보고만 함, 오케스트레이터가 맡김」으로 적힘 | ⚠️ | — (범위 밖, 까닭 적힘) |
| B2-3 | 운영 앞단 본문 한도 | 설치판 nginx는 두 경로를 200m으로 엶. 운영 게이트웨이 · 인그레스가 50 MB 넘는 한 요청을 통과시키는지는 확인 못 함(design Risks) | ⚠️ | Accept 때 실측해 record에 남김 |
| B3-1 | 사람 말을 코드로 해석하지 않음 | 한도는 개수 · 바이트로, 압축 여부는 확장자(`skills.js:196 PACKED`)로, 공유 실패는 상태 코드로 판단함. 이번 변경분에서 뜻을 읽는 정규식은 찾지 못함 | ✅ | — |
| B3-2 | 같은 파일의 기존 위반 | `skills.js:217 privateSkillFor`가 `/스킬\|skill/i` · `includes`로 사람 말을 읽음. 근거가 folder-as-skill record에 있어 이번 change 앞의 코드로 보임(diff로는 확인 못 함) | ⚠️ | 별도 후속으로 원칙 위반을 등록함 |
| B3-3 | design 형식 | ADR 머리말 · Context · Goals · Decisions(고르지 않은 안 포함) · classDiagram · sequenceDiagram 2개 · 배포 flowchart · 여러 사용자 · Risks · 결과가 모두 있음 | ✅ | — |
| B3-4 | 앱 서버 여러 대 · 무거운 일 | 사람별 표는 서버마다 셈. 기다리는 총량은 잠시 「서버 수 × 200 MB」까지 넘을 수 있음. 커밋 · ZIP · 보내기는 요청 안에서 함(199 MB에 22.2초). 둘 다 design 「여러 사용자」에 까닭과 확장 방법이 적힘 | ⚠️ | — (위임 판단) |
| B4-1 | 요구와 설계가 맞는가 | SSN-U-01 → 결정 1 · 2 · 6, SSN-I-04 → 결정 2, LA-PP-12 → 결정 3, LA-PP-13 → 결정 7, SSN-I-01 · 02 → 결정 4, F-SSN-03 → 결정 5. 그림에 나오는 이름이 모두 코드에 있음 | ✅ | — |
| B4-2 | 설계가 요구 밖의 일을 함 | 결정 4의 JSZip · `skill_name`(한국어 이름 결함 수정)이 ADDED 「큰 스킬도 회사에 공유하고…」 본문에 들어가 있어 요구와 맞음 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 08:57 · 단계 all · 모델 opus · 120초 · docs=69dbf65fdf36af55 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
