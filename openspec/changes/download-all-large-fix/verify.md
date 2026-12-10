# 검증 — download-all-large-fix (2026-12-10 19:49 · 단계 A+B)

## 요약
proposal · 스펙 델타(`chat-artifacts` 요구 둘을 MODIFIED) · design.md · tasks.md를 읽었습니다. 기존 `chat-artifacts` · `variation-seats` 스펙과 이미 들어간 구현(`server/lib/artifactsZipJobs.js` · `server/routes/artifacts.js` · `src/artifactsZip.js`)도 맞춰 봤습니다. 모순이나 원칙 위반(❌)은 찾지 못했습니다. 다만 다음 세 가지는 헌법(config 설계 원칙)과 다르게 갑니다. 모두 design에 「위임 판단」으로 까닭과 확장 방법이 적혀 있어 ⚠️로 봤습니다.
- 묶음 상태를 프로세스 메모리에 둡니다.
- 무거운 일을 작업 파드가 아니라 앱 서버에서 합니다.
- 회사별 상한이 없습니다.

새 환경 변수 넷은 아직 설명서에 없습니다. tasks 2.6으로 남아 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 델타의 방향 | proposal 「What Changes」(서버 zip · 서명 주소 · 서버 상태 진행 · 까닭 보이기) ↔ 델타 「받는 길」 · 「서명 주소와 상태」 | ✅ | — |
| A1 | 묶음 크기 초과 413의 자리가 두 문장에서 다름 | 델타 「요청」은 POST 거절에 「413 too-big」을 넣음. 그런데 같은 요구의 「한도」는 크기 초과를 만드는 중(묶음 실패)에 알림. 코드도 크기 초과를 `preparing` 의 `failed why:too-big` 로 냄(`artifactsZipJobs.js:159-167`) | ⚠️ | POST의 413은 「카드 수 한도」뿐이고, 크기 초과는 상태의 `failed` · `why: too-big` 이라고 나눠 적기 |
| A1 | 예전 zip을 지우는 때 | 델타 「한도 · 줄 · 정리」와 design 결정 2는 「새 묶음을 시작하면」 지운다고 함. design 순서도는 `ready` 때 지운다고 그림. 코드는 시작할 때 지움(`:140`) | ⚠️ | design 순서도를 시작할 때로 고치기 |
| A2 | 실패 · 빈 상태 · 권한 없음 · 두 번 · 동시 | 이 경우를 모두 시나리오로 다룸 — F-ADA-05(권한 밖 · 읽기 실패) · F-ADA-07(mine · 같은 묶음) · F-DLF-01(도중에 파일이 사라짐) · F-DLF-04(서명 · 만료 · 남의 상태 404) · F-DLF-05(줄 · 정리 · 10분 · 다시 뜸) | ✅ | — |
| A2 | 취소 | 그만두기 단추 없음. 델타에 「페이지를 닫아도 끝까지 만든다」, design 결정 2에 위임 판단으로 적힘 | ⚠️ | — |
| A2 | 줄이 가득 찼는지 셀 때 만드는 앞 단계(`preparing`)는 빠짐 | 코드 `startJob` 은 `queue.length` 만 셈(`:135`) | ⚠️ | 사람마다 하나라서 크게 늘지는 않음. design에 한 줄 적어 두기 |
| A3 | 권한 · 보안 | 「서명 주소와 상태」 — 주소가 곧 권한이고 15분 동안만 유효, 용도별 열쇠, 로그인 표는 주소에 넣지 않음, 남의 상태는 404. 경로는 `Cache-Control: private, no-store` · `Referrer-Policy: no-referrer` (`routes/artifacts.js:80-82`) | ✅ | — |
| A3 | 개인정보 · 운영 기록 | 「서명 주소와 상태」 마지막 항목 — 기록에 이름 · 내용 없음. `logFail` 도 카드 id · 바이트만 남김 | ✅ | — |
| A3 | 운영 설정 · 문서 | `PRO_ARTIFACTS_ZIP_MAX_MB` · `_SPACE_MB` · `_KEEP_MINUTES` · `_QUEUE` 가 코드에는 있지만, Grep 해 보면 `.env.example` · `install/README.md` 에는 아직 없음 | ⚠️ | tasks 2.6을 끝낸 뒤에 병합하기 |
| A3 | 다국어 · 휴대폰 | 델타는 한 · 영 문구를 요구함. F-DLF-02 · 03은 390 · 1200 · 1280 화면과 밤 테마를 다룸 | ✅ | — |
| A4 | MODIFIED가 원래 요구를 빠짐없이 옮겼는지 | `chat-artifacts` 「산출물을 한꺼번에 zip 하나로 내려받는다」에서 원래 있던 세 곳 · 범위 · 이름 규칙 · 권한이 그대로 옮겨짐. 예전 `POST /api/artifacts/zip` 과 그 한도(`PRO_KEPT_*`)도 「요청」 끝 항목에 남김. 「파일 메뉴와 폴더 메뉴의 「내려받기」」도 진행 글만 바뀜 | ✅ | — |
| A4 | `variation-seats` 와 동시 자리를 함께 씀 | 그 스펙은 「따로 남긴 파일」 zip이 `PRO_KEPT_ZIPS_AT_ONCE` 를 넘으면 409라고 함. 새 묶음은 모으기(느린 저장소에서는 몇 분) 동안에도 자리를 잡음. 그래서 그쪽 409가 더 잦아질 수 있음 | ⚠️ | design Risks에는 반대 방향(남긴 파일 zip이 자리를 먼저 차지함)만 있음. 이 방향도 적기 |
| A5 | 열린 다른 change와 겹침 | `edge-step-condition` 은 간선 · 단계 조건만 다룸. 「artifact」는 이벤트 이름에 한 번 나올 뿐이고, 같은 스펙 · 화면 · API는 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 서명 | 새 함수를 만들지 않고 `server/lib/team/mediaLink.js` 의 `linkKey(secret, label)` · `verifyLink(…, maxAheadS)` 를 다시 씀 | ✅ | — |
| B1 | zip 쓰기 · 자리 · 임시 폴더 | `folders/seats.js` 의 `zipOut` · `takeZipSlot` · `lazyFile`, `tempDirs.js` 의 `PREFIXES += 'pro-azip-'`, `artifactsZip.js` 의 `sourcesOf` · `zipPlan` · `openOf` 를 다시 씀. 두 번째 zip 구현은 없음(결정 3의 「고르지 않은 안」) | ✅ | — |
| B1 | Range | `routes/zip.js` 의 `rangeOf` 를 다시 씀 | ✅ | — |
| B2 | 예전 계약과의 관계 | 예전 「모두 내려받기」 설계의 결정 4(페이지가 받음)를 이 문서가 바꾼다고 머리말에 밝힘. 예전 길은 결정 7로 남겨 둠 | ✅ | — |
| B2 | 같은 상태를 두 곳에서 다루는가 | 동시 자리는 seats의 셈 하나를 함께 씀. 임시 자리는 이 모듈만 셈 | ✅ | — |
| B3 | 상태를 DB · 캐시에 두는가 | 상태가 프로세스 메모리(`jobs` Map)와 그 서버 디스크에 있음. 「여러 사용자 · 여러 대일 때」에 위임 판단 · `replicas: 1` 까닭 · 늘릴 때의 길(ㄱ · ㄴ)을 적음 | ⚠️ | — |
| B3 | 무거운 일을 작업 파드에서 하는가 | 모으기와 묶기를 앱 서버에서 함. 같은 절의 「무거운 일의 자리」에 까닭과 작업 파드로 옮기는 법이 있음 | ⚠️ | — |
| B3 | 회사별 상한 | design은 「서버 상한이 그 서버를 함께 쓰는 회사들의 상한」이라고 함. 그런데 코드의 회사는 서버 설정 하나(`config.tenantId`)라서 서버 한 대가 한 회사를 맡는 꼴임 | ⚠️ | design의 이 문장을 실제 배치(서버 한 대에 회사 하나)에 맞게 고치기 |
| B3 | 뜻을 코드로 읽는가 | 바뀐 코드의 정규식은 UUID · 경로 구조뿐임. 사람 말 · 오류 문구를 낱말로 읽는 곳은 없음 | ✅ | — |
| B3 | 서버가 권한을 확인하는가 | `cardsFor` 로 열기와 같은 확인을 함. 상태는 `mine()` 이 404를 냄. 파일 경로는 서명 · 회사 · 사람 · `ready` 를 확인함 | ✅ | — |
| B3 | design 형식 | classDiagram · sequenceDiagram · 배포 flowchart(임시 자리를 새로 씀) · 여러 대 절이 모두 있음. 머리말의 「결정 기록」은 D-번호 대신 「따로 남기지 않음(채팅 결함)」으로 적힘 | ⚠️ | 형식상 사소함. 그대로 둬도 됨 |
| B4 | 설계와 요구의 일치 | 줄 · 10분 · 사람마다 하나 · 예전 zip 지우기 · 403/410/206 · 30초 다시 묻기 · 뺀 파일 이름이 델타와 design 결정 2~6, 코드에서 서로 맞음. 남은 어긋남은 A1의 두 건(413의 자리 · 예전 zip 지우는 때)뿐임 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 19:49 · 단계 all · 모델 opus · 208초 · docs=7032aba4aadabd23 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
