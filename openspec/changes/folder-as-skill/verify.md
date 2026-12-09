# 검증 — folder-as-skill (2026-12-09 21:51 · 단계 A+B)

## 요약
proposal · 스펙 델타(`folder-skills`) · design · tasks · 지난 검증(verify.md 20:58)을 읽었습니다. 관련 기존 스펙(local-agents · champion-folders · variation-seats)과 바뀐 코드(`skillOffer.js` · `skillDeps.js` · `indexer.js` · `routes/folders.js` · `folders/skills.js`)도 다시 확인했습니다.

지난번 고칠 것 6개와 물을 것 2개는 코드와 문서에 모두 반영되었습니다. 반영된 것은 행 잠금 · 오류 문구 정규식 삭제 · 규칙 하나로 합치기 · 넘김 카드 · 한 번 더 확인 · 개선 후보입니다. 남은 지적은 모두 ⚠️ 입니다. 그중 중요한 것은 두 가지입니다.
- 카드 닫기가 잠금 밖에서 일어납니다.
- 모델 호출 상한을 앱 서버마다 메모리에서 셉니다. 이것은 「위임 판단」으로 적혀 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 카드 한 장 규칙과 받는 사람 바꾸기 | 스펙 「폴더를 그냥 올려도…묻는다」: 같은 사람이면 갱신하고, 다른 사람이면 「다른 사람에게 넘김」으로 닫은 뒤 새 카드를 보냄(F-FSK-11 · FSK-I-04~10). design 결정 3, `skillOffer.cardFor`와 같음 | ✅ | — |
| A1-2 | proposal · 스펙 · design의 ZIP 범위 | proposal: 「ZIP은 이 경로로만 받는다 · 서버 ZIP은 범위 밖(#252)」. 스펙 「＋ 스킬 추가」와 design Non-Goals도 같음 | ✅ | — |
| A1-3 | 이 기능 전에 올린 폴더를 열 때 묻기 | proposal 범위 밖: 「작으면 넣고, 아니면 후속」. design Non-Goals와 결정 6은 「폴더 메뉴 ⋯ › 스킬로 등록」으로 정했고, tasks 7.1은 후속 | ⚠️ | proposal 문장을 「후속(7.1)」으로 확정해 적는다 |
| A1-4 | 시나리오 ID 중복 | FSK-I-07(미리 보기)과 FSK-I-08(서버 재검사)로 나뉨 | ✅ | — |
| A2-1 | 실패 · 빈 상태 · 권한 · 동시 · 두 번 | 공유 실패(FSK-I-09), SKILL.md 삭제(FSK-I-12), 휴지통 · 권한 없음 문구, 보기 권한 403(F-FSK-04 · FSK-I-07), 동시 요청(FSK-I-13), 같은 이름 동시 등록(유일성 → 409), 판단 실패 → 「확인 못 함」(FSK-U-03~05) | ✅ | — |
| A2-2 | 10분 동안 묻지 않음 | 스펙 「올리기 전 미리 보기…」에 10분과, 실패했을 때 폴더 메뉴로 다시 등록하는 길이 적힘 | ✅ | — |
| A3-1 | 모델 호출 상한이 앱 서버마다 적용됨 | 스펙 「다른 스킬을 부르는 스킬…」: 「(한 사람 20번 · 한 회사 200번, 앱 서버마다)」. `skillDeps.js` `windows = new Map()`. config.yaml은 상태를 DB · 캐시에 두라고 함. design 「여러 사용자 · 여러 서버」에 N배 한계와 Redis · DB로 옮기는 길(tasks 7.4)이 「위임 판단」으로 적힘 | ⚠️ | 앱 서버를 늘리는 배포 전에 7.4를 하도록 기록을 유지한다 |
| A3-2 | 다른 사람의 비공개 스킬 이름이 띠 응답에 드러남 | 스펙 「같은 이름…」: 「내가 볼 수 있는 이름이면」 같은 이름이라고 알림. `offerView → takenOf`는 `SK.visibility(name)`로 모든 이름을 보며, 보기 권한만 있는 사람의 GET에도 `taken`이 담김. 다만 등록하면 409로 이름이 있다는 것은 어차피 알게 됨(F-FSK-05) | ⚠️ | 스펙 문구를 「누구의 이름이든 이미 있으면 알린다」로 맞추거나, GET에서 내가 볼 수 없는 이름은 `canReplace` 없이 「이미 있음」만 보인다 |
| A3-3 | 설정 문서 · 다국어 · 휴대폰 · 밤 화면 | `PRO_SKILL_DEPS_TIMEOUT_MS`가 `server/.env.example:176`, `install/README.md:130`, `install/docker-compose.yml:406`에 기본값 20000과 함께 적힘. F-FSK-06 · 08은 390 · 밤 화면, 영어 사전 71개 | ✅ | — |
| A3-4 | 공개 저장소 개인정보 | 시나리오 인물 · 회사(윤가람 · 정하윤 · 가나정밀)는 기존 스펙에도 쓰는 예시 인물임. 비밀값 · 실제 이메일은 찾지 못함 | ✅ | — |
| A4-1 | local-agents와 「회사에 공유」 확인 | local-agents 「채팅에서 내 PC의 스킬 · 폴더 등록 제안」 · LA-PP-02(`company_confirm` · 실행 설정 문구)와 folder-skills 「선택한 하위 폴더만…」의 409 `company_confirm` · `runs_confirm`이 같음 | ✅ | — |
| A4-2 | 스킬 한도 · 검사 | local-agents 같은 요구(맨 위 SKILL.md · 300개 · 8 MB · git 제어 파일 제외 · LA-PP-03 재검사)와 folder-skills 「올리는 스킬은 기존 검사를 그대로…」 · FSK-I-08이 같음 | ✅ | — |
| A4-3 | champion-folders 에이전트 자산 · 프로젝트 폴더 | champion-folders 「찾은 에이전트 자산」(플랫폼 위치)과 이쪽(어느 위치든)은 범위가 다르다고 design 결정 1에 적힘. 프로젝트 폴더는 묻지 않음(`settings.project` 제외) | ✅ | — |
| A4-4 | 변형 · 반영 요청 계약 | 후보는 기존 변형(반영 대기) + `resource_pull_requests`이고 main은 바꾸지 않음. variation-seats 「반영 · 버리기 · 인계는 작업본이 돌아온 뒤에」와 부딪치지 않음(작업본 없이 가지에만 커밋) | ✅ | — |
| A4-5 | MODIFIED 델타 | ADDED만 있음. 「설정 › 스킬」을 정한 기존 스펙 없음 | ✅ | — |
| A5-1 | 열린 change와 겹침 | edge-step-condition에는 스킬 · 폴더 관련 낱말이 없음(proposal Grep 0). zip-as-folder(#252)는 change가 아닌 PR이고, 겹치는 파일은 tasks 1.3 · record.md 「겹침」에 적힘 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 생성 · 검사 · 공유 · 변형 · 반영 요청 · 카드 재사용 | `SK.saveDraftPrivate` · `share` · `canMerge` · `visibility` · `requestMerge`, `pcTools.checkSkillFiles`, `kit.frontRuns` · `isSkillMd`, `S.createVariation`, `store.addMessage` | ✅ | — |
| B1-2 | 규칙 사본 제거 | `skillOffer.js:25` `skillName`(`lib/skills.js:26`)를 가져다 씀, `skillDeps.js:11` `nameKey`, `indexer.js:18` `isSkillMd`. server/lib에 `skillName` · `nameKey` 사본이 없음(Grep) | ✅ | — |
| B1-3 | 브라우저 ZIP 해제기 · 화면 쪽 규칙 사본 | design 결정 7 · 12: 화면은 서버 모듈을 가져올 수 없어 따로 구현함. FSK-U-02로 결과를 비교하고, #252 뒤 한도를 맞추는 일은 7.3 | ⚠️ | (위임 판단으로 적힘) 그대로 둔다 |
| B2-1 | 질문 상태 동시성 | `withState`: `select … for update` 트랜잭션, 카드를 만들고 넘기는 일도 그 안에서 함(`noticeAdded → cardFor`). 후보는 `pg_advisory_lock`으로 하나씩 만듦 | ✅ | — |
| B2-2 | 카드 닫기가 잠금 밖에서 일어남 | `registerFrom` · `dismiss` · `noticeChanged`는 `withState`가 커밋한 뒤 `closeCard(st)`를 따로 부름. 그 사이 같은 사람의 `noticeAdded`가 카드를 `ask`로 갱신하면, 오래된 `st`(pending 0) 기준으로 「등록함 · 나중에」로 닫혀 띠와 카드가 서로 다르게 보일 수 있음 | ⚠️ | `closeCard`를 `withState`의 change 안(행 잠금 안)으로 옮긴다 |
| B2-3 | 후보 알림이 두 번 갈 수 있음 | `requestMerge`가 담당자에게 알리고(같은 url이라 `tellMergers`는 건너뜀), process-gpt 트리거가 있으면 작성자에게도 알림. `tellMergers`는 작성자에게 한 번 더 보냄. 스펙 「알림을 한 번 보낸다」 | ⚠️ | 확인 못 함 — 트리거가 있는 환경에서 작성자 알림이 하나인지 시험한다 |
| B2-4 | 다른 사람이 원본을 고칠 때의 권한 경계 | 원본 편집자 ≠ 스킬 반영자. 후보는 변형 + 반영 요청이며 main을 바꾸지 않음(결정 5 · 「고르지 않은 안 (라) · (마)」) | ✅ | — |
| B3-1 | 사람 말의 뜻을 코드로 읽는지 | `skillDeps`: 모델 JSON. 정규식은 `../x/SKILL.md` 경로(구조)와 front matter 경계(형식)만 봄. 오류 판단은 `e.status === 409` · `e.code === '23505'`(`skillOffer.js:325`). 스크립트 판단은 확장자 | ✅ | — |
| B3-2 | design 형식 | ADR 머리말(D-1209-NN · PR #256), 결정마다 「고르지 않은 안」, classDiagram 1, sequenceDiagram 3(실패 · 다른 길 포함), 「배포 변경 없음」, 「여러 사용자 · 여러 서버 환경」, Risks, 결과 | ✅ | — |
| B3-3 | 스펙에 구현 이름 · 경로 | 스펙 델타에서 `.js` · 함수 · `settings.` · `server/` Grep 결과 0 | ✅ | — |
| B3-4 | 권한은 서버가 확인 | register · dismiss · expect · 폴더 deps는 `S.access(…,'editor')`, replace는 `canMerge` 아니면 403, 공유는 `companyOk` 아니면 409 | ✅ | — |
| B3-5 | 무거운 일 · 작업 파드 | 스킬 하나(≤ 8 MB) 커밋과 모델 한 번(20초)은 요청 안에서 끝나므로 작업 파드가 필요 없다고 design에 근거와 함께 적힘 | ✅ | — |
| B4-1 | 요구 ↔ 결정 ↔ API ↔ 시험 | 요구 10개가 결정 1~12, API 7개, FSK-U/I · F-FSK ID에 대응함. 개선 후보 요구 ↔ 결정 5 · 11 ↔ FSK-I-11 · F-FSK-12 | ✅ | — |
| B4-2 | 「띠는 편집 권한이 있는 사람에게 보인다」 | GET `skill-offer`는 보기 권한으로도 `ask:true`를 돌려주고, 화면이 `canRegister`로 감추는 것으로 보임. 등록은 서버가 403으로 막음 | ⚠️ | 서버가 보기 권한만 있는 사람에게 `ask:false`를 돌려주게 하여 스펙 문장과 맞춘다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-09 21:51 · 단계 all · 모델 opus · 106초 · docs=3f2c01f30e967854 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
