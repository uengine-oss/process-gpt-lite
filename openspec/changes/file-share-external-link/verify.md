# 검증 — file-share-external-link (2026-12-12 06:32 · 단계 A+B)

## 요약
proposal · 스펙 델타 2개(`file-share-link` ADDED 10, `chat-artifacts` MODIFIED 1) · design · tasks를 읽고, 기존 스펙 `chat-artifacts` · `install-nudge` · `answer-share` · `team-sharing` · `file-download`와 대조했습니다. 서버 · 화면 코드도 확인했습니다(`server/{lib,routes}/shareLinks.js`, `src/shareLink.js`, `ShareLinkView.vue`, `ShareLinkStep.vue`). 모순 · 원칙 위반 같은 ❌는 없습니다. 가장 중요한 것은 design 결정 14의 처음 안내(만 14세 이상 확인) 생략입니다. 문서 스스로 사람 확인을 요청한 상태라 「물을 것」으로 남겼습니다. 그 밖에 문서끼리 어긋난 곳(tasks의 15분 · 메뉴 묶음 이름)과 호스트로 회사를 나눈 설치에서 처음 가입하는 경우가 주의할 점입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal과 스펙 델타의 결정(로그인한 누구나 · 손님 보기 · 30일 · 하나의 링크 · 서명 값 · 고정 카드)이 같음 | proposal 「2026-12-11 사용자 결정」 ↔ `file-share-link` 전 요구 | ✅ | — |
| A1-2 | tasks 1.2는 「15분 서명 주소 둘」, 스펙 · design은 6시간 | tasks.md 1.2 ↔ 「로그인한 사람은 그 파일 하나만 보고…」 · 결정 6 | ⚠️ | tasks 1.2를 6시간으로 고침(3.2의 FSL-I-01~12도 ~13으로) |
| A1-3 | 같은 MODIFIED 요구 안에서 묶음 이름이 「폴더에 정리」(본문)와 「지식에 정리」(F-FSL-00)로 섞임 | `chat-artifacts` 「파일 공유는 파일 메뉴에 있다」 ↔ `knowledge-naming`(「폴더에 정리」 → 「지식에 정리」) | ⚠️ | 본문 · F-SPL-05의 메뉴 목록을 「지식에 정리」로 맞춤 |
| A1-4 | 로그인 전 정보의 404(같은 본문)와 서명 주소의 403 · 401은 다른 대상(링크 값과 내용 주소)이라 부딪치지 않음 | 「링크는 추측할 수 없고…」 · 「링크는 그 회사 주소에서만 열린다」 | ✅ | — |
| A2-1 | 취소(공유 창 닫기) · 실패(복사 · 공유 실패) · 빈 상태(「아직 열어 본 사람이 없어요」) · 권한 없음(404 · 400 · 401) · 두 번(created:false, 다시 끄기 200) · 동시(12번 동시 · 서버 두 대) · 사라진 파일(410) · 보낸 사람이 팀에서 빠짐이 모두 시나리오에 있음 | FSL-I-01~13, F-FSL-01~09 | ✅ | — |
| A2-2 | 링크를 만들지 못한 경우(429 · 503)의 화면 표시는 본문에만 있고 화면 시나리오가 없음 | 「파일 메뉴의 「다른 앱으로 보내기」는…」 마지막 항목 · FSL-I-09(서버만) | ⚠️ | 화면 시나리오(까닭 · 「다시 시도」) 하나를 더하면 좋음 |
| A3-1 | 보안: 192비트 서명 값, DB에 비밀 없음, 응답을 저장하지 않음(no-store), no-referrer, nosniff, 실행되는 형식은 첨부, 미리보기에 파일 정보 없음, 서버가 그때마다 다시 확인 | 「링크는 추측할 수 없고…」 · 「로그인한 사람은…」 | ✅ | — |
| A3-2 | 개인정보: 다른 회사 사람의 이름 · 주소가 열어 본 기록에 남음. 90일 뒤 지우는 일은 「그 회사에서 링크를 만들 때」만 돌아서, 그 회사가 링크를 더 만들지 않으면 남은 기록이 계속 있음 | 「링크는 30일 뒤 끝나고…」 · design 결정 13 「선택하지 않은 안」 | ⚠️ | 까닭은 적혀 있음(위임 판단). 보관 기한을 지키려면 기존 정리 주기에 끼우는 방법을 다음 change 후보로 적음 |
| A3-3 | 상한: 사람별 상한만 있고, 회사별 · 전체 상한과 큰 영상 흘려 보내기 상한은 없음 | design 「여러 사용자 · 여러 대일 때」 「상한」 · 「무거운 일」 | ⚠️ | 까닭(행이 작음, 메신저 미리 보기와 같음)이 적혀 있으므로 ⚠️ |
| A3-4 | 설정 · 문서: `PRO_SHARE_LINK_START_URL`이 기본 빈 값과 함께 적혀 있음 | `server/.env.example:184` · `install/README.md:118` | ✅ | — |
| A3-5 | 다국어 · 휴대폰 · 테마: 한국어 · 영어, 390 · 1280px, 밝은 · 어두운 테마가 적혀 있음 | 「로그인 전에는…」 · F-FSL-01 | ✅ | — |
| A3-6 | 호스트로 회사를 나눈 설치(`PRO_TENANT_HOSTS`)에서 메일 코드로 처음 가입하면, 기존 로그인 규칙(`server/lib/supa.js:55-81` `ensureUser`)이 계정을 그 주소의 회사에 묶고 `public.users` 행을 넣음. 스펙의 「회사에 들어가지 않는다」와의 관계가 적혀 있지 않음 | 「로그인한 사람은 그 파일 하나만 보고, 회사에 들어가지 않는다」 · design Context(호스트 구성) | ⚠️ | 이 구성에서 가입하면 무엇이 생기는지(users 행 · 회사 표지)를 스펙이나 Risks에 적음. 확인 못 함: 그 행이 회사 사람 판정에 쓰이는지 |
| A4-1 | MODIFIED 델타가 원래 요구의 모든 항목과 F-SPL-05 · 06을 빠짐없이 옮겼고, 메뉴 순서 · 새 항목 · F-FSL-00만 더함 | `openspec/specs/chat-artifacts/spec.md:415-436` ↔ 델타 | ✅ | — |
| A4-2 | 앱 안의 브라우저 규칙(안드로이드 intent, 아이폰 카톡)은 같은 규칙을 다시 씀. 다만 아이폰 라인(`openExternalBrowser=1`)은 델타에 적혀 있지 않음 | `install-nudge` 「앱 속 브라우저에서는 외부 브라우저로 같은 주소를 연다」 | ⚠️ | 「같은 규칙」이라 했으니 라인도 한 줄 적거나 「install-nudge 목록 그대로」라고 적음 |
| A4-3 | 미리보기 카드가 기존 고정 og 카드와 같음 | `install-nudge` 「공유한 링크에는 설명과 그림이 나온다」 ↔ FSL-I-12 | ✅ | — |
| A4-4 | 「Lite에는 공개 공유 링크가 없다」와 모순 아님(로그인해야 봄). 아카이브할 때 한 줄을 더하기로 계획함 | `answer-share` Purpose · design 「아카이브할 때」 | ✅ | — |
| A4-5 | 공개 주소를 만들지 않는다는 계약을 지킴(서명 주소, 사본 없음) | `file-download` 「이미 보유한 주소로만 내려받고, 공개 주소를 새로 만들지 않는다」 | ✅ | — |
| A5-1 | 열린 change `edge-step-condition`(온톨로지 간선 · 실행)과 스펙 · 화면 · API가 겹치지 않음 | `openspec/changes/edge-step-condition/proposal.md` | ✅ | — |
| A5-2 | `file-multi-select`는 `openspec/changes`에 없는 작업 보드 항목인데, 같은 파일 메뉴를 고칠 예정 | design Non-Goals · Risks | ✅ | 메뉴 순서(F-FSL-00)를 기준으로 맞추기로 적혀 있음 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 이미 있는 구현을 다시 씀: 공유할 수 있는 카드(`myFiles`), 팀 확인(`isMember`), 카드 확인 · 출처(`cardFor` · `cardSource`), 크기 · 범위 읽기(`sizeOf` · `openOf`), 범위 해석(`rangeOf`), 서명(`linkKey` · `signLink` · `verifyLink`, 용도마다 다른 표지) | `server/lib/shareLinks.js:17,107,165-168,204-221` · `server/routes/shareLinks.js:18-19` | ✅ | — |
| B1-2 | 화면도 다시 씀: 공유 창 판단(`canShareOut`), 앱 안 브라우저(`currentEnv` · `linkOut` → `installEnv.js`), 이 창 저장소에 두는 방식(`shareTarget.js`와 같은 꼴) | `src/components/ShareLinkStep.vue` · `src/views/ShareLinkView.vue` · `src/install.js` | ✅ | — |
| B1-3 | 팀 공유 raw · 내려받기 raw를 쓰지 않은 까닭(git · 작업 공간을 읽지 못함 / 보낸 사람 인증)이 적혀 있고, 범위 읽기는 기존 함수를 늘려 씀 | design 결정 6 「선택하지 않은 안」 | ✅ | — |
| B1-4 | Process GPT 본판에 같은 기능이 없다는 확인 기록이 있음 | design Context(12-12 코드 검색) | ✅ | — |
| B2-1 | 상태가 DB 한 곳에 있고, 팀 공유의 연 기록(`pro_shares`)과는 다른 개념이라 같은 상태를 두 곳에서 다루지 않음 | design 결정 9 · 「여러 사용자 · 여러 대일 때」 | ✅ | — |
| B2-2 | 링크 경로는 공용 `auth`를 거치지 않고 토큰만 확인하며(`signedIn`), 회사는 주소의 회사(`here`)로 정함. 회사의 다른 API 계약은 그대로임 | `server/routes/shareLinks.js:35-47,62-64` · `server/index.js:219,640` | ✅ | 운영 게이트웨이를 거친 경로는 확인 못 함(시험은 `PRO_TENANT_FROM_HEADER=1`로 흉내) — Accept 뒤 반영할 때 확인 |
| B3-1 | 뜻을 코드로 정하지 않음: 새 코드의 정규식 · includes는 UUID · 토큰 형식, http(s) 주소, 보기 방식 목록, 확장자뿐(구조) | `server/lib/shareLinks.js:48,55,109,140,153` · `routes/shareLinks.js:77` · `src/shareLink.js:14,23,47` | ✅ | — |
| B3-2 | design 형식: classDiagram · sequenceDiagram 3개(실패 · 다른 길 포함) · 배포 flowchart · 「여러 사용자 · 여러 대일 때」가 있고, 그림의 함수가 코드에 있음 | design 「그림」 · `FileCardMenu.vue:84` · `ShareLinkStep.vue:31-61` · `ShareLinkView.vue:39-95` | ✅ | — |
| B3-3 | ADR 머리말이 비어 있음(결정 기록 `D-1211-NN`, PR `#NNN`) | design.md 머리 | ⚠️ | PR을 열 때 실제 번호로 채움 |
| B3-4 | 권한을 서버가 확인함(만들기 · 끄기 · 목록 · 열기 · 내용 모두). 공개 저장소 규칙(실제 이름 · 비밀 · 운영 빈틈 없음)을 지킴 | `server/lib/shareLinks.js:106-230` · proposal 「보안」 | ✅ | — |
| B4-1 | 스펙은 「주소를 모르면 `url` 대신 `path`만」이라 했지만, 코드는 늘 `url`을 주고 그때 `url`이 `path`와 같음 | `file-share-link` 첫 요구 ↔ `server/lib/shareLinks.js:98-101` | ⚠️ | 스펙을 「`url`이 상대 주소이면 화면이 붙인다」로 고치거나, 코드가 `url`을 빼게 함 |
| B4-2 | 결정 1~14가 스펙 요구 10개와 서로 맞고, 설계가 요구에 없는 일을 하지 않음(로그인 전 정보에 상한을 두지 않은 것은 결정 5에 까닭이 있음) | design 결정 1~14 ↔ ADDED 10 | ✅ | — |

## 고칠 것
없음

## 사람에게 물을 것
1. 링크로 처음 가입한 사람에게 처음 안내(만 14세 이상 확인 · 이름)를 건너뛰어도 되는지 — 그 사람의 이름 · 주소는 보낸 사람에게 보이는 기록으로 남습니다(design 결정 14가 사람 확인을 요청한 상태). 고를 수 있는 안:
   - (가) 지금처럼 건너뜀. 나중에 앱을 열 때 안내받음.
   - (나) 링크 화면에서 처음 볼 때 생년만 확인.
   - (다) 「열어 본 사람」 기록을 남기기 전에만 확인.

판정: 고칠 것 0 · 물을 것 1

<!-- spec-check · 2026-12-12 06:32 · 단계 all · 모델 opus · 182초 · docs=01d71c378f1ab197 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
