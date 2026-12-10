# 기록 — skill-size-no-limit

스킬 등록 시 스킬에만 적용되던 300개 · 8 MB 한도를 걷어 내고, 폴더를 한 번 올릴 때의 한도만 남긴다. 「＋ 스킬 추가」를 폴더 탭(폴더 목록 · 폴더 화면 「올리기 ▾」)에도 둔다.

- 요청: 2026-12-10 07:20 대시보드(검토자) 「스킬등록 사이즈 한도가 있나? 없어야 할거 같은데... 그리고 스킬등록하는 버튼은 아직 반영이 안됐나? …」 — `proposal.md`
- 가지: `feat/skill-size-no-limit`(origin/main f9044ff6 기준) · PR [#260](https://github.com/uengine-oss/process-gpt-lite/pull/260)(초안 → 검수)
- 검증 · 2026-12-10 07:33 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 계획 검토로 멈춤 (verify.md)

## 승인

- 2026-12-10T07:35:52+09:00 · proposal · PO · 검토자
- 2026-12-10T07:35:52+09:00 · spec · 비즈니스 · 검토자
- 2026-12-10T07:35:52+09:00 · design · 아키텍트 · 검토자
- 검증 · 2026-12-10 07:40 · 단계 A+B · 통과 (verify.md)

## 진행

- 07:40 계획 승인 뒤 고칠 것 1(대기 중인 내 PC 제안의 사람별 총량)과 ⚠️(A1-2 · A1-3 · A2-2 · A2-3 · A4-3 · B1-3 · B1-4 · B2-3)를 문서에 반영했다. 다시 검증해 통과했다.
- 고치기 전 코드(이 가지, 구현 커밋 전)에서 F-SSN-00을 기록했다. 14 MB 스킬이 띠에서 「…(300개 · 8 MB 까지)」에 막히고, 서버도 400 `too_big`을 돌려줬다(`ssn-00-before-band-1280.png` · `-390.png`).
- 구현했다(design 결정 1~7). 구현 중 확인한 점: `zip` 명령으로 만든 ZIP은 한국어 이름에 UTF-8 표시가 없어 에이전트 서버(python `zipfile`)가 cp437로 읽는다. 그래서 회사 공유는 JSZip(UTF-8 표시) + `skill_name`으로 바꿨다(결정 4).

## 걷어 낸 한도 · 남긴 한도

| 자리 | 전 | 후 |
|---|---|---|
| 서버 파일 검사(모든 경로 — 폴더 띠 · 화면 등록 · 원본 후보 · 내 PC 제안) | 300개 · 8 MB | 한 번에 올리는 한도: 20,000개 · 200 MB · 파일 하나 50 MB(`secret-shapes.json` — 새 설정 없음) |
| 폴더 띠의 `too_big` | 300개 · 8 MB | 같은 한도, 문구에 한도 숫자 표시(「한 번에 올릴 수 있는 한도(파일 20,000개 · 200 MB)를 넘어 스킬로 등록할 수 없어요」) |
| 화면의 스킬 등록 요청(`/folders/skills/import`) | 본문 300개 · 8 MB | 본문에 한 번에 올리는 한도 적용, 수신 중 확인 · 초과하면 중단 |
| 미리 보기 · ZIP(화면) | 300개 · 8 MB · ZIP 2,000개 · 압축 해제 후 50 MB | 규칙에 정한 올리기 한도(20,000개 · 200 MB · 항목 50 MB, 압축률 200배는 그대로) |
| 내 PC 제안 | 서버 JSON 16 MB · 300개 · 8 MB, 데스크톱 300개 · 8 MB | 새 서버 + 새 앱: 묶음(`tools.skillBatch`) · 한 번에 올리는 한도. 이전 서버엔 JSON · 300개 · 8 MB(앱이 지킴), 이전 앱 JSON 16 MB 그대로 |
| 대기 중인 내 PC 스킬 제안 | 개수 10개 | 개수 10개 + 모두 합쳐 200 MB(수신 중 · 대기열 포함, 413 `pending_too_big`) |
| 앞단 nginx(설치판 · 운영 Lite 이미지) | `/api/` 100 MB | 같음. 스킬 등록 두 경로만 200 MB |
| 안전 검사 | 비밀 이름 · 열쇠 모양 · git 제어 파일 · 50 MB 넘는 파일 · 경로 · 링크 · 실행 파일 표시 · 실행 설정 확인 | 그대로 |

## 설치 경로 확인(대역 에이전트 서버 — 실제처럼 python `zipfile`로 풂)

- 비공개 사본 `/workspace/.pro-skills/<사람>/<이름>`: 크기 한도 없음. 15 MB · 500개 · 14 MB(ZIP 등록) 모두 지문이 같았다(SSN-I-01 · F-SSN-02).
- 회사 공유(`POST /skills/upload`): ZIP을 파일에서 바로 보낸다(메모리에 다 올리지 않음). 15 MB · 50 MB · 199 MB가 설치됐고, 받은 ZIP을 푼 파일의 이름(한국어 포함)과 지문이 스킬 폴더와 같았다(SSN-I-01 · 05).
- 실행: 에이전트 서버는 설치본을 샌드박스의 `/skills/<회사>`에 읽기 전용으로 붙여 읽는다. 실행마다 사본을 만들지 않는다(그쪽 `docker_sandbox._skill_volumes`, 읽기만). 그래서 Lite 쪽에서는 실행 사본 때문에 막히는 부분이 없다.
- **에이전트 서버 한도(고치지 않음, 보고):** process-gpt-deepagents `SKILL_UPLOAD_MAX_MB` 기본값은 100(압축 ZIP)이며, 넘으면 413을 반환한다. `upload_skill`은 받은 ZIP을 메모리에 다 읽는다. 413이면 Lite는 「내 스킬」로 남기고 「에이전트 서버가 받는 스킬 크기를 넘어 회사에 공유하지 못했어요(압축해서 N MB) — 스킬은 내 스킬로 남아 있어요. …」를 보여 준다(SSN-I-02).
- **찾은 결함(고침):** 회사 공유 ZIP의 한국어 이름이 에이전트 서버에서 깨지던 문제(Info-ZIP `zip`에는 UTF-8 표시가 없음). 같은 `zip` 명령을 쓰는 `server/lib/missions.js`(예약 작업의 스킬 묶음) · `server/lib/ontology/ways.js`(「방법」 → 스킬)는 이번 범위 밖이라 고치지 않았다.
- 199 MB · 60개 등록 + 회사 공유: 22.2초(이 맥, 대역 포함). 처음 구현(모두 deflate)은 38.7초였다.

## 「스킬 추가」를 둔 자리

- 설정 › 스킬: 그대로(같은 부품 `SkillAdd.vue`로 바꿈).
- 폴더 목록: 머리줄 「새 폴더」 옆 「＋ 스킬 추가」(폴더 · 스킬 탭 모두). 등록하면 그 스킬 폴더를 연다.
- 폴더 화면: 「올리기 ▾」 → 「스킬 추가」 → 폴더 고르기(PC만) · ZIP 고르기 · 채팅으로 만들기. 고른 스킬은 현재 폴더에 올라가지 않고 스킬 폴더가 된다.
- 휴대폰(390)에서는 메뉴가 아래에서 올라오고, 「폴더 고르기」는 없다.

## 시험

| 겹 | ID | 결과 | 사진 · 출력 |
|---|---|---|---|
| 고치기 전(이 가지, 구현 커밋 전) | F-SSN-00 | 1/1 — 띠 「…(300개 · 8 MB 까지)」 · 체크 꺼짐 · 서버 400 `too_big` | `openspec/specs/folder-skills/e2e/results/ssn-00-before-band-1280.png` · `-390.png` |
| 단위 | SSN-U-01~03 · FSK-U-01~08 | 11/11 | `server/test/skillSize.test.js` · `folderSkill.test.js` |
| 통합(개발 DB · git · 대역 에이전트 서버) | SSN-I-01 · 02 · 04 · 05 | 4/4 — 199 MB · 60개 등록 + 공유 22.2초 | `server/test/skillSize.integration.test.js` |
| 내 PC 제안 | PT-01~15 · pcProposals.e2e 1~8 | 15/15 · 8/8(새 서버 + 실제 데스크톱 runner — 묶음으로 전송) | `server/test/pcProposals.test.js` · `.e2e.mjs` |
| 데스크톱 | DT-01~11 | 10/10 | `desktop/test/tools.test.js` |
| 화면(Playwright) | F-SSN-01~04 | 4/4(두 번 돌림) | `openspec/specs/folder-skills/e2e/results/ssn-01-*` · `ssn-02-*`(390 밝은 · 밤) · `ssn-03-*`(1280 · 390 밝은 · 밤) · `ssn-04-cut-1280.png` |
| 이웃 Playwright | F-FSK-01~13 · F-ZIP-01~07 · F-DR-01~12 · F-PCP-01~05 | 13/13 · 7/7 · 10/10 · 5/5 | F-DR-04는 「올리기 ▾」 메뉴에 「스킬 추가」가 추가되어 기대값을 고쳤다 |
| 이웃 서버 | championFolders · folderDrop(Upload) · folderFindOpen · folderImportSize · folderSkill(통합) · folderTrash · folderGithub · i18n · lang-panels · pcProposals · skillSize · templateFolders · zipFolder · zipRead · zipView | 204/207 — 실패 1은 원래 있던 FFO-L3(공용 node_modules에 `cfb` 없음), 건너뜀 2 | — |
| 빌드 · 스펙 | `vite build` · `openspec validate --strict` | 통과 · 통과 | — |
| 구현 뒤 검증 | spec-check | 통과(08:25) | `verify.md` |

- **pc-proposals의 간헐적 실패(기록):** 이웃 묶음을 길게 한 번 돌렸을 때 F-PCP-02가 한 번 실패했다(「회사 스킬」 등록 뒤 카드가 20초 안에 「완료」가 되지 않았고 afterAll이 제한 시간을 넘김). 단독으로 다시 돌린 첫 실행은 F-PCP-01에서 채팅 실행 카드가 뜨지 않아 실패했다(스킬 제안 전 단계). 그 뒤 단독 1회 5/5, folder-drop과 함께 2회 15/15였다. 고치기 전 코드는 단독 3회 모두 5/5였다. 회사 공유의 업로드(파일 Blob)는 따로 200번 되풀이해 멈춤이 없음을 봤고, 같은 공유 경로는 통합 시험 · pcProposals.e2e에서 매번 통과했다. 실패한 두 실행의 BFF 기록은 시험이 afterAll에서만 기록을 남기므로 얻지 못했다. 검수 때 한 번 더 돌려 본다.

## 남은 것 · 시험으로 확인하지 못한 것

- 운영 앞단(게이트웨이 process-gpt-vue3 · 인그레스)이 200 MB짜리 요청 하나를 통과시키는지 — Accept 때 확인 항목.
- 실제 deepagents에 큰 스킬 설치(대역은 실제 코드의 압축 해제 방식 · 크기 확인을 따름), 실제 휴대폰에서 큰 ZIP 열기.
- 데스크톱 앱 새 판(묶음 · 한 번에 올리는 한도)은 다음 데스크톱 릴리스에 들어간다. 그 전에는 이전 앱이 8 MB로 제한한다.
- 회사별 동시 등록 상한은 후속 「skill-upload-company-cap」(design 여러 사용자 절).
- 검증 · 2026-12-10 08:25 · 단계 A+B · 통과 (verify.md)

## 영상

- 데모(대역 — 에이전트 서버는 python zipfile로 스킬 ZIP을 실제처럼 풀어 설치하는 대역이며, 모델은 사용하지 않는다. 화면 · 서버 · 개발 DB · git은 실제다): https://youtu.be/Rpzdl0XsxF0 (1:09, 일부 공개). 수정 전 코드(origin/main f9044ff6의 작업 트리)에서 14 MB 스킬이 안내 배너의 「…(300개 · 8 MB 까지)」 제한에 걸리는 장면과, 수정 후 같은 폴더에서 같은 파일을 선택하고 회사 공유를 설정한 뒤 두 번째 확인을 거쳐 등록 → 「등록 · 회사에 공유함」 → 폴더 › 스킬 탭의 「전사 공유」로 이어지는 과정을 담았다. 폴더 목록의 「＋ 스킬 추가」 메뉴와 폴더 화면의 「올리기 ▾ › 스킬 추가」까지 세 가지를 담았다.
- 구현 설명: https://youtu.be/Vs3txwOft7w (1:49, 일부 공개). 요청 사항 · 수정 전 화면 · 원인, 구성도(`diagrams/skill-size-ko-arch.html`), 제거한 한도와 유지한 한도를 정리한 표(`diagrams/skill-size-ko-limits.html`), 구현 중 발견한 사항과 결정한 사항(UTF-8 ZIP · 에이전트 서버 100 MB · 무거운 요청의 처리 위치 · 폴더 화면에서 선택한 스킬), 수정 후 화면, 테스트한 사항과 테스트하지 않은 사항을 담았다.
- 원본 폴더: `pgpt-pro/demo/product/skill-size-demo-ko/` · `pgpt-pro/demo/explain/`(slug `skill-size-ko`) · `pgpt-pro/demo/product/skill-size-explain-ko/`
- 스펙 증거: `openspec/specs/folder-skills/e2e/results/skill-size-demo-ko-frame-01~05.webp`(수정 전 안내 배너 · 등록 후 안내 배너 · 스킬 탭 「전사 공유」 · 폴더 목록 메뉴 · 「올리기 ▾ › 스킬 추가」), 화면 테스트 캡처 `ssn-*.png`
- 데모 판(rec/run.json): 대역 에이전트 서버가 받은 ZIP 14.0 MB · 압축을 푼 항목 30(폴더 포함) · 계정 pro-rt-skill-size-a@uengine.org · 회사 skill-size-demo — 녹화가 끝난 뒤 행 · 저장소 · 작업 폴더를 삭제했다
- 제작 파일 삭제 · 2026-12-10 09:00 · 지운 곳 10곳(데모 · 설명 업로드 폴더, explain 의 narration · preview · out · diagrams · extra · scripts, 녹화용 빌드, 고치기 전 작업 트리) · 약 81 MB

## 영상 요청

- 영상 · 2026-12-10 08:45 · 만드는 중 · 에이전트가 녹화
- 검증 · 2026-12-10 08:57 · 단계 A+B · 통과 (verify.md)

## 검수 요청

- 검수 요청 · 2026-12-10 09:00
