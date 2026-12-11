# 검증 — file-multi-select (2026-12-12 06:19 · 단계 A+B)

## 요약
proposal · 스펙 델타 4개(file-multi-select 추가, chat-to-project 추가, chat-artifacts · messenger-drop-folder 수정) · design · tasks를 읽었습니다. 관련 기존 스펙(chat-to-project · chat-artifacts · messenger-drop-folder · project-drive-sync)과 서버 · 화면 코드(`server/lib/fileSend.js` · `server/routes/fileSend.js` · `src/fileSelectRules.js` · `src/fileBatch.js` · `FileSelectBar.vue` · `FileToProjectSheet.vue`)도 대조했습니다.
- **❌는 없습니다.** 수정 델타는 원래 요구를 빠짐없이 옮겼고, 묶음 동작은 이미 있는 흐름(팀원 공유 · zip 작업 · 확인 카드)을 다시 씁니다. 권한은 서버가 「열기」와 같은 규칙(`cardsFor`)으로 확인합니다.
- **가장 큰 주의점(⚠️)은 사본 복사가 앱 서버 안에서 돈다는 점입니다.** 동시 수 · 1분 상한도 서버 메모리로 셉니다. 둘 다 「작업 파드 · 여러 대」 원칙에서 벗어나지만, design에 까닭과 늘릴 때의 길을 적어 두었습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal ↔ 델타의 들어가는 길 | proposal 「확인할 것 · 위임 판단」(길게 누르기 뜻 유지) = file-multi-select 「파일 메뉴의 「여러 개 고르기」로 고르기 상태에 들어간다」 = design 결정 1 | ✅ | — |
| A1-2 | 보내기 알림 문구가 두 곳에서 다름 | 「고른 파일을 내 프로젝트로 보낸다」는 「「<프로젝트>」로 파일 N개를 보냈어요」, 같은 요구의 F-FMS-10 은 「「강의 기획」 프로젝트로 파일 2개를 보냈어요」 | ⚠️ | 한쪽으로 맞추기 |
| A1-3 | 카드 놓일 곳이 두 스펙에서 다르게 읽힘 | chat-to-project 「고른 파일로 시작하는 카드는 …」는 「카드는 그 대화에 함께 둔다」, file-multi-select 「고른 파일로 새 프로젝트를 시작한다」는 남의 방 파일이면 「그 사람의 채팅에 대화 묶음 없이」 | ⚠️ | chat-to-project 델타에 남의 방 파일일 때를 한 줄 더하기 |
| A1-4 | 「채팅에서 이어 온 프로젝트예요」 칩 | chat-to-project 델타는 이 칩을 「지금처럼」 둔다고 함. 그런데 자기 프로젝트 방에서 고른 파일로 시작해도 「채팅에서」라고 나옴 | ⚠️ | 출처가 프로젝트일 때 칩 글을 정하기 |
| A2-1 | 흐름 범위 | 취소(메뉴 닫기 F-FMS-01), 빈 상태(보낼 프로젝트 없음), 두 번(열린 카드 재사용 · `already`), 동시(`busy` · 한 서버 하나의 카드), 권한 없음(FMS-I-01 · I-03), 실패(띠 `role="alert"`)가 모두 있음 | ✅ | — |
| A2-2 | 응답이 끝점마다 다름 | 모두 비공개인 묶음이면 `project-offer` 는 400 `none`(`server/lib/fileSend.js` offerFiles), `to-project` 는 200 + 빈 `copied` 를 돌려줌. 스펙 「묶음 동작은 서버가 …」는 「열 수 없는 파일만 남지 않으면 404」만 말함 | ⚠️ | 「넣을 수 있는 파일이 하나도 없을 때」의 응답을 스펙에 정하기 |
| A2-3 | 「프로젝트로 보내기」 창을 닫을 때 | 창을 닫으면(취소) 고르기가 남는지 끝나는지 스펙에 없음 | ⚠️ | 시나리오 한 줄 더하기 |
| A2-4 | 아카이브한 프로젝트로 보내기 | `project-targets` 가 `kind='project'` 를 모두 돌려줌. project-drive-sync 「아카이브한 프로젝트를 되살린다」 · 「아카이브는 드라이브 사본을 대조한 뒤에만 …」와 어떻게 맞물리는지(목록에 둘지, 되살릴지) 정해지지 않음 | ⚠️ | 확인 못 함. 목록에서 빼든지 동작을 한 줄로 정하기 |
| A3-1 | 권한 · 개인정보 | 서버가 파일마다 열기 권한을 다시 확인하고, 비공개 카드는 빼며, 로그에 파일 이름이 없음(`fileSend.js` console.log 는 id · 수만) | ✅ | — |
| A3-2 | 다른 프로젝트 이름이 드러남 | 남의 프로젝트(참여만 한 곳) 파일을 보내면 칩 「「<그 프로젝트>」에서 파일 N개를 가져왔어요 · 열기」가 내 프로젝트 방 사람에게 그 프로젝트 이름을 보여 줌(`fileSend.js` toProject chip) | ⚠️ | 출처가 그 사람 소유가 아니면 「다른 프로젝트에서」로만 쓰기 |
| A3-3 | 상한 · 줄 | 413 · 409 `busy` · 429 와 화면 글이 있음. 다만 config rules 「상한에 걸리면 일을 줄 세우고」와 달리, 보내기는 줄을 세우지 않고 409로 거절함. design 결정 6에 위임 판단으로 까닭이 적혀 있음 | ⚠️ | — (기록됨) |
| A3-4 | 회사별 상한 | config 「사람별, 회사별, 전체 상한」 가운데 회사별이 없음. design 「여러 사용자 · 여러 대일 때」에 까닭이 적혀 있음 | ⚠️ | — (기록됨) |
| A3-5 | 저장 공간 정리 | 반쯤 끝난 업로드 객체와 사본은 「기존 정리 대상과 같은 자리」라고 했으나, 프로젝트를 지울 때 그 사람 저장소 접두어의 사본도 지워지는지는 확인 못 함 | ⚠️ | 정리 경로를 스펙이나 design에 인용하기 |
| A3-6 | 설정 · 문서 · 접근성 · 휴대폰 | 환경 변수 5개가 `server/.env.example:186-190` · `install/README.md:135-139` 에 기본값과 함께 있음. `aria-pressed` · `role="status"` · 대비 3:1 · 360 폭 요구도 있음 | ✅ | — |
| A4-1 | MODIFIED 델타가 원래 요구를 빠짐없이 옮겼는지 | chat-artifacts 「파일 공유는 파일 메뉴에 있다」(원본 `openspec/specs/chat-artifacts/spec.md:415`), messenger-drop-folder 「채팅의 파일 카드는 정리 제안을 …」(원본 `:98`). 둘 다 본문 · 시나리오가 다 있고, 메뉴 항목과 「고르기 상태가 아닐 때」 조건만 더해짐 | ✅ | — |
| A4-2 | 확인 카드 규칙과의 관계 | chat-to-project 「카드는 이름 · 목적 · …」 · 「만든 프로젝트는 …」의 「첫 문서」 · 「옮겼어요」를 대신하는 부분을 델타가 밝혀 둠. 「답의 메뉴 … 1분 8장」은 같은 상한(`offerBudget`)을 씀 | ✅ | — |
| A5-1 | 열린 change 와 겹침 | edge-step-condition 은 간선 조건 · 실행만 다루고 파일 메뉴 · 채팅 화면 · `/api/files/*` 는 건드리지 않음. design이 말한 `lite/file-share-external-link` 는 이 저장소의 열린 change 가 아니지만, 겹침 대응(메뉴 순서 시나리오)이 적혀 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 묶음 동작이 기존 흐름을 다시 쓰는지 | 공유는 `team.startShare`, zip은 「모두 내려받기」 작업(`FileSelectBar.vue:84,99`), 확인 카드는 `chatProject.js` offer · make, 권한은 `fileCards.js` cardsFor · cardSource, 크기 · 읽기는 `artifactsZip.js` sizeOf · openOf, 사본은 `office.js` publishBuffer | ✅ | — |
| B1-2 | 화면 쪽 프로젝트 시작 흐름 | `src/fileBatch.js` startFilesProject 가 `src/answerActions.js` startProjectFrom 과 비슷한 일(카드 받기 → 방 이동 → 가운데로)을 따로 함 | ⚠️ | 「카드로 가서 가운데로」 부분을 함께 쓰는 함수로 합치기 검토 |
| B1-3 | 1분 상한 셈 | `fileSend.js` budget 이 `team/access.js` rateLimit · `chatProject.js` offerBudget 과 같은 꼴의 세 번째 메모리 셈 | ⚠️ | 나중에 Redis로 옮길 때 한 모듈로 모으기 |
| B2-1 | 기존 계약 깨짐 | 「길게 누르면 그 파일의 메뉴」(F-SPL-06 · F-CM-02)를 그대로 지키고, 고르기 상태에서만 우선함을 델타에 밝혀 둠. 대화 옮기기의 `projectsOf` 는 「함께 보는 사람」의 뜻이 달라 쓰지 않은 까닭이 적혀 있음 | ✅ | — |
| B2-2 | 같은 상태를 두 곳에서 다루는지 | 고른 상태는 `src/fileSelect.js` 하나뿐이고, 다섯 꼴 화면이 같은 상태를 읽음(design 결정 3) | ✅ | — |
| B3-1 | 사람 말의 뜻을 코드로 읽는지 | `src/fileSelectRules.js` · `fileSend.js` 의 판정은 kind · private · url · id 같은 구조뿐임. 카드 글은 모델이 씀(`chatProject.js` 프롬프트) | ✅ | — |
| B3-2 | 무거운 일이 앱 서버 안에서 돎 | 사본 넣기(한 요청 최대 200 MB)를 HTTP 요청 안에서 앱 서버가 바이트로 읽어 올림(`fileSend.js` copyInto). design 「여러 사용자 · 여러 대일 때 — 무거운 일」에 까닭과 옮길 길(저장소끼리 복사 · 작업 줄)이 적혀 있음 | ⚠️ | — (기록됨). 큰 파일이 잦아지면 작업 줄로 옮기기 |
| B3-3 | 메모리에 둔 상태 | 사람별 · 서버 동시 수 · 1분 셈 · 같은 묶음의 진행 중 카드가 서버 메모리에 있음(`fileSend.js` going/active/sent, `chatProject.js` filesOffering). 한계(서버 수만큼 동시 실행, 카드 둘)와 Redis 임대로 옮기는 방법이 적혀 있음. 저장소 선례(`artifactsZipJobs.js`, replicas 1)와 같은 수준 | ⚠️ | — (기록됨) |
| B3-4 | design 형식 · 문서 원칙 | classDiagram · sequenceDiagram 2개(실패 · 다른 길 포함) · 「배포 변화 없음」 · 여러 대 절 · 결정마다 고르지 않은 안이 있음. 스펙에는 모듈 경로가 없음. 시나리오 인물은 가상 이름임 | ✅ | — |
| B3-5 | 권한을 서버가 확인하는지 | 화면의 `aria-disabled` 와 따로, 서버가 파일마다 cardsFor · 비공개 · 프로젝트 주인(404) · `membersOk` 를 확인함(`fileSend.js` toProject · offerFiles) | ✅ | — |
| B4-1 | 설계와 요구의 일치 | 요구 7개가 모두 결정 1~6과 그림에 대응함. 목록 60개 · 지금 프로젝트 제외(`FileToProjectSheet.vue:28`) · 찾기 칸 · 한도 다섯 개가 코드와 일치함 | ✅ | — |
| B4-2 | tasks 미완 | 1.4(고치기 전 실패 기록)와 3.4(영상)가 미완이고, 1.4는 까닭이 적혀 있음 | ⚠️ | 3.4는 병합 전에 마치거나 범위 밖으로 적기 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-12 06:19 · 단계 all · 모델 opus · 173초 · docs=eaf3d3725bcdd02c · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
