# 검증 — artifacts-download-all (2026-12-10 13:25 · 단계 A+B)

## 요약
proposal, 스펙 델타 2개(chat-artifacts는 추가 2 · 수정 5, messenger-drop-folder는 수정 1), design, tasks와 지난 verify.md(13:22, 고칠 것 2)를 읽었습니다. 관련 기존 스펙(file-download · variation-seats)과 바뀐 코드도 함께 맞춰 봤습니다. 코드는 `server/lib/artifactsZip.js` · `server/lib/fileCards.js` · `server/routes/artifacts.js` · `src/artifactsZip.js`입니다. 지난번 ❌ 두 건은 풀렸습니다. 하나는 messenger-drop-folder 조건을 맞춘 것이고, 다른 하나는 design 3에 「위임 판단」을 적고 대조 시험 ADA-I-03을 둔 것입니다. 남은 것은 ⚠️뿐입니다. 이 가운데 눈에 띄는 것은 파일 하나 내려받기의 이름 규칙(확장자 보정)이 file-download와 다르다는 점과, `GET /api/artifacts/:id/raw`에 상한이 없다는 점입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal ↔ 델타 | What Changes의 다섯 줄(상자 머리 · 더미 메뉴 · 파일 메뉴 · 채팅 · 오른쪽 목록 · 재사용)이 모두 「산출물을 한꺼번에 zip 하나로 내려받는다」 · 「파일 메뉴와 폴더 메뉴의 「내려받기」」와 그 시나리오에 대응합니다 | ✅ | — |
| A1 | 「내려받기」가 보이는 조건 | 지난번에 갈렸던 조건이 이제 같습니다. messenger-drop-folder 델타의 「내려받기」 항목과 chat-artifacts가 둘 다 「주소 · 작업 공간 경로 · 프로젝트 폴더 · 비공개 사본 · 정리한 폴더」입니다 | ✅ | — |
| A1 | 이름 규칙의 범위가 문장마다 다름 | zip 요구는 file-download 「화면에 표시된 이름으로 내려받는다」 가운데 일부(NFC · 금지 글자 · `\p{Cf}` · 240바이트)만 골라 「그대로 쓴다」고 합니다. 파일 하나 요구는 「이름 규칙 … file-download 와 같다」고 합니다. 그런데 서버 `artifactFile`은 `zipSegment(name)`만 쓰고, 확장자 붙이기 · 바이트 종류 따르기(「견적서.hwp」인데 바이트가 hwpx인 경우)는 하지 않습니다 | ⚠️ | 파일 하나의 이름 규칙을 「file-download 와 같다」 대신 실제로 쓰는 항목으로 적거나, 확장자 규칙까지 적용합니다 |
| A2 | 예외 흐름 | 빈 상태(404, 파일 없는 더미에는 메뉴 없음), 권한 없음(F-ADA-05), 한도(F-ADA-06), 차례 · 두 번 요청(F-ADA-07 · mine), 같은 단추를 다시 누름(하나만 만듦)에 모두 요구와 시나리오가 있습니다 | ✅ | — |
| A2 | 취소 | 취소 단추를 두지 않는 까닭이 design 5에 「위임 판단」으로 적혀 있습니다. 페이지를 떠나면 연결이 끊기고 서버가 그 zip을 그만둡니다 | ⚠️ | — |
| A2 | 범위별 시나리오 | 요구는 채팅 전체 · 대화 하나 · 하위 주제 · 하위 방의 범위와 zip 이름, 그리고 「찾는 중이어도 목록 전체」를 정합니다. 그런데 시나리오는 프로젝트 방(F-ADA-01~07)뿐입니다 | ⚠️ | 채팅 · 하위 방의 zip 범위 · 이름 시나리오를 한 줄씩 더합니다 |
| A3 | 권한 · 보안 | 서버가 카드마다 `cardsFor`로 확인합니다(`fileCards.js:39-63`). 열 수 없는 카드는 담지도 세지도 않습니다. 로그에 파일 이름을 남기지 않고, `no-store` · `nosniff`를 붙입니다(`routes/artifacts.js`) | ✅ | — |
| A3 | 로그인 표가 주소에 들어감 | 300 MB를 넘는 파일 하나는 `?token=`을 주소에 실어 받습니다(`src/artifactsZip.js:104`). 기존 「따로 남긴 파일」 방식과 같고, 그 경우로만 줄였다고 design 7에 적혀 있습니다 | ⚠️ | 짧게 쓰고 버리는 표로 바꾸는 일을 Risks에 한 줄 적습니다 |
| A3 | 사람별 · 회사별 상한 | 사람마다 하나(mine)는 프로세스 메모리(`going` Set)로 셉니다. 회사별 상한은 없습니다. 둘 다 design 5와 「여러 사용자 · 여러 대일 때」 절에 「위임 판단」으로 적혀 있고, 확장 방법(Redis 임대)도 있습니다 | ⚠️ | — |
| A3 | 운영 설정 · 문서 | 설정 4개를 기본값과 함께 `server/.env.example:148-151` · `install/README.md:118-121`에 적었습니다 | ✅ | — |
| A3 | 다국어 · 휴대폰 · 접근성 | 한 · 영 글귀, 390px, Shift+F10 · Esc 초점 돌려주기가 요구와 F-ADA-01~03에 있습니다 | ✅ | — |
| A4 | MODIFIED가 원래 요구를 빠짐없이 옮겼는가 | 다음 다섯 요구와 messenger-drop-folder 「채팅의 파일 카드는 정리 제안을 카드의 메뉴에 두고 …」를 줄 단위로 대조했습니다. 더해진 것은 「내려받기」 · 「모두 내려받기」뿐이고, 빠진 문장은 없습니다 | ✅ | — |
| A4 | (위 대조의 대상) | chat-artifacts 「한 턴의 많은 파일은 카드 하나」 · 「프로젝트 방의 더미에는 계획도 있다」 · 「파일 공유는 파일 메뉴에 있다」 · 「프로젝트의 산출물은 폴더로 본다」 · 「폴더 메뉴에서 팀원에게 폴더 링크를 보낸다」 | ✅ | — |
| A4 | file-download | 「이미 보유한 주소로만 내려받고, 공개 주소를 새로 만들지 않는다」와 맞습니다. 단추를 누를 때 권한을 다시 확인하고, 아무것도 게시하지 않습니다(`cardSource`) | ✅ | — |
| A4 | variation-seats 동시 수 | 「한 서버에서 동시에 만드는 zip은 2개」(`PRO_KEPT_ZIPS_AT_ONCE`)를 두 zip이 함께 셉니다. 그래서 「따로 남긴 파일」도 409를 받을 수 있습니다. design 2에 「위임 판단」으로 적혀 있습니다 | ⚠️ | — |
| A5 | 열린 change | edge-step-condition에서 이 기능과 겹치는 말은 `artifact:` 이벤트 이름 한 곳(design.md:13)뿐이고 다른 주제입니다. 같은 스펙 · 화면 · API를 바꾸지 않습니다 | ✅ | — |
| A5 | 이웃 PR | artifact-popup-taller(#259)가 같은 화면(ArtifactStack)을 바꿉니다. 열린 change 목록에 없어 직접 확인하지 못했고, proposal에 「병합 순서 주의」가 적혀 있습니다 | ⚠️ | 병합할 때 ArtifactStack의 충돌을 확인합니다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | zip 스트림 · 한도 | keptZip에서 `zipOut` · `zipLimits` · `zipsFull` · `zipsBusy` · `lazyFile`을 꺼내 함께 씁니다(`seats.js:1126`). 새 zip 모듈은 없습니다 | ✅ | — |
| B1 | 권한 규칙 | `cardFor`가 `cardsFor(user, [id])`의 한 개짜리가 되어 권한 규칙은 한 구현뿐입니다(`fileCards.js:64-67`) | ✅ | — |
| B1 | 「어디에 있나」가 두 벌 | `cardSource`(`fileCards.js:158`)와 `openFileCard`(`:69`)의 갈래 순서가 같습니다. 공유하는 것은 `projectFileAt` · `filedBlobFromTrash`이고, 나머지 중복은 design 3에 「위임 판단」으로 적혀 있습니다. 두 함수의 대조 시험 ADA-I-03도 있습니다(`server/test/artifactsZip.test.js:263`) | ⚠️ | — |
| B1 | 경로 · 이름 함수 | 서버의 `relPath` · `pathIn`은 화면 `src/fileGroups.js` · `src/folderView.js`와 같은 규칙을 한 번 더 구현합니다. 서버 이미지에 `src/`가 없다는 까닭과 같은 표로 대조하는 시험이 design 1에 「위임 판단」으로 적혀 있습니다. 이름은 기존 `fileNames.js`의 `zipSegment` · `distinctName`을 넓혀 씁니다 | ⚠️ | — |
| B1 | 폴더의 파일 모으기 | 새 함수 없이 이미 있는 `src/folderView.js` filesUnder를 다시 씁니다 | ✅ | — |
| B2 | 상태를 한 곳에서 다룸 | 동시 수 카운터는 seats.js 하나를 두 zip이 공유합니다. 「모두 내려받기」 쪽에서는 사람마다 하나를 세는 `going` Set 하나만 더했습니다 | ✅ | — |
| B2 | 파일 하나 경로의 상한 | `GET /api/artifacts/:id/raw`에는 동시 수도 사람별 상한도 없습니다(`routes/artifacts.js:41`). 스트림이라 가볍지만 config.yaml 27(사람별 상한)과 맞춰 보면, 상한을 두지 않는 까닭이 design에 없습니다 | ⚠️ | design 7에 상한을 두지 않는 까닭이나 확장 방법을 한 줄 적습니다 |
| B3 | design 형식 | ADR 머리말 · classDiagram · sequenceDiagram · 「배포 변화 없음」 · 「여러 사용자 · 여러 대일 때」 · Risks · 결과가 모두 있습니다 | ✅ | — |
| B3 | 무거운 일을 앱 서버에서 함 | zip을 앱 서버에서 만듭니다. keptZip과 같은 자리라는 까닭, 작업 파드로 옮길 기준과 방법이 「결과」 · 「여러 대」 절에 적혀 있습니다 | ⚠️ | — |
| B3 | 뜻을 코드로 읽는지 | STORE를 확장자로 정하는 것(`artifactsZip.js:95`), 경로 정규식(`relPath`), `.zip` 끝 검사는 모두 구조라서 괜찮습니다 | ✅ | — |
| B3 | 오류 종류를 문구로 가림 | `src/artifactsZip.js:98`이 `e.message.startsWith('너무 커서')`로 오류 종류를 가립니다. 앱이 바로 위에서 던진 자기 문구이긴 하지만 「오류 문구로 정하지 않는다」 원칙에 걸칩니다. 같은 파일 94줄의 이 문구는 한국어만 있습니다 | ⚠️ | 오류에 `code` 속성을 붙여 가리고, 영어 문구도 둡니다 |
| B4 | 요구 ↔ 설계 | 다음이 모두 설계와 코드에 있습니다: 상자 머리 · 더미 메뉴 · 오른쪽 목록(안내 줄 끝, 6-1), 파일 · 폴더 메뉴, 400 · 404 · 413 · 409 busy/mine, 2분 동안 받지 않으면 끊기(`IDLE_MS`), 헤더 3개, ids가 한도를 넘으면 확인 전에 413 | ✅ | — |
| B4 | 설계 머리말 상태 | 머리말은 「상태: 제안」인데, 「결과」 절은 「구현 · 시험 끝」이라고 합니다 | ⚠️ | 머리말 상태를 결과와 맞춥니다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-10 13:25 · 단계 all · 모델 opus · 93초 · docs=269565f97d470683 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
