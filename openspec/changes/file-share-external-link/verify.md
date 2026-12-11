# 검증 — file-share-external-link (2026-12-12 06:14 · 단계 A+B)

## 요약
proposal, 스펙 델타 2개(`file-share-link` ADDED 10 · `chat-artifacts` MODIFIED 1), design.md, tasks.md, 첫 검증(12-11 22:11)을 읽었습니다. 관련 스펙(`answer-share` · `install-nudge` · `team-sharing`)과 구현 코드(`server/routes/shareLinks.js` · `server/lib/shareLinks.js` · `src/views/ShareLinkView.vue` · `ShareLinkStep.vue` · `FileCardMenu.vue` · `lib/team/shares.js`)도 맞춰 보았습니다.

첫 검증의 고칠 것 4개는 모두 반영됐습니다. 메뉴 목록, PDF 를 새 창으로 여는 것, 앱 안의 브라우저에서 바깥 브라우저로 여는 것, `rangeOf` · `openOf` 를 늘린 것이 그것입니다. 남은 지적은 모두 ⚠️ 입니다. 그중 가장 무거운 것은 「이미 로그인한 사람은 안내 없이 이름 · 주소가 보낸 사람에게 기록된다」는 점입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 메뉴 목록 일치(첫 검증 고칠 것 1) | `chat-artifacts` 「파일 공유는 파일 메뉴에 있다」 첫 항목 · F-SPL-05 · F-FSL-00 이 모두 「… 내려받기 · 다른 앱으로 보내기 · 폴더(지식)에 정리」 순서 | ✅ | — |
| A1-2 | PDF 보기(첫 검증 고칠 것 2) | `file-share-link` 「로그인한 사람은 그 파일 하나만 보고…」에서 PDF 는 「PDF 열기(새 창)」이고, design 결정 7 과 같음 | ✅ | — |
| A1-3 | proposal ↔ 스펙 | proposal 「위임 판단」과 12-11 사용자 결정은 「어느 회사에도 넣지 않는 손님 보기」로, 스펙 · design 결정 2 와 같음 | ✅ | — |
| A1-4 | 시나리오 ID 가 겹침 | `file-share-link`: F-FSL-05 가 두 개(「이미 로그인한 사람」 · 「PDF 는 새 창」), F-FSL-06 도 두 개(「추측한 주소」 · 「다른 회사 주소」) | ⚠️ | 겹치는 쪽에 새 번호(예: F-FSL-05b · F-FSL-06b)를 주어 시험과 하나씩 짝지운다 |
| A1-5 | 「작업실 파일」을 공유할 수 있는지 스펙마다 다름(첫 검증부터 남음) | `chat-artifacts` 는 「비공개 카드 · 작업실 파일」에 항목이 없다고 함. `file-share-link` 요구 1 은 비공개 카드만 뺌. 서버 `myFiles` 는 `/workspace/` 카드를 받음(`server/lib/team/shares.js:40,54`) | ⚠️ | 작업실 파일에 링크를 만들 수 있는지 한쪽으로 정하고 두 스펙을 맞춘다 |
| A2-1 | 취소 · 실패 · 빈 상태 · 권한 없음 · 두 번 · 동시에 | F-FSL-01(취소), 「다시 시도」, 「아직 열어 본 사람이 없어요」, FSL-I-02 · I-05 · I-06(남의 것 404 · 다시 끄기), FSL-I-01(동시 12번) | ✅ | — |
| A2-2 | 앱 안의 브라우저 · Google 이 꺼진 회사 주소(첫 검증 고칠 것 3 · A2-2) | 새 요구 「앱 안의 브라우저에서는 바깥 브라우저로 연다」 · F-FSL-03k. 「로그인 전에는…」 둘째 문단에 Google 이 꺼져 있을 때의 문구 | ✅ | — |
| A2-3 | 「파일 없음」 상태가 스펙에 없음 | 구현은 카드가 남아 있고 출처가 없으면 410 · `file-gone` 「이 파일은 더 이상 볼 수 없어요…」(`server/lib/shareLinks.js:184,221` · `ShareLinkView.vue:55`). 스펙은 카드를 지운 경우(404)만 정함 | ⚠️ | 「로그인한 사람은…」에 출처가 사라진 경우의 응답 · 화면과 시나리오를 더한다 |
| A3-1 | 이미 로그인한 사람에게는 이름 · 주소 공개 안내가 없음 | 「열어 보면 보낸 사람에게 내 이름과 주소가 보여요」는 로그인 전 화면에만 있음(`ShareLinkView.vue:127`). 로그인돼 있으면 곧바로 `open` 해서 기록함(`ShareLinkView.vue:69`, 스펙 F-FSL-05 「곧바로 파일이 보인다」). 다른 회사 계정도 마찬가지 | ⚠️ | 보기 화면에도 같은 안내 한 줄을 두고 스펙 · F-FSL-05 에 적는다 |
| A3-2 | 개인정보 정리 · 한도 · 여러 대 · 운영 설정(첫 검증 A3-1 · A3-2) | 「링크는 30일 뒤 끝나고…」(90일 뒤 열어 본 기록까지 지움), 「한도와 여러 대」(DB 로 셈, 조금 넘는 것은 허용이라고 적음), `PRO_SHARE_LINK_START_URL` 이 `server/.env.example` · `install/README.md` 에 있음 | ✅ | — |
| A3-3 | 스펙 작성 규칙 | 「로그인한 사람은…」에 파일 경로 `server/.env.example` 이 있음. 요구 제목 「한도와 여러 대」는 능력을 말하는 꼴이 아님(`config.yaml` rules.specs) | ⚠️ | 경로는 「설정 예시 · 설치 문서」로 바꾸고, 제목은 「링크 만들기는 사람마다 한도가 있고, 서버가 여러 대여도 같게 동작한다」 정도로 고친다 |
| A4-1 | `answer-share` 의 「Lite에는 공개 공유 링크가 없다」 | `answer-share` Purpose(8행). 이 링크는 로그인해야 보는 링크라 모순은 아님 | ⚠️ | 아카이브할 때 그 Purpose 에 「로그인해야 보는 파일 링크는 `file-share-link`」를 한 줄 더한다 |
| A4-2 | 다른 스펙과의 충돌 | `install-nudge` 고정 og 카드 · 바깥 브라우저 규칙과 같고, `team-sharing` 의 열어 본 기록과 같은 생각(design 결정 9). 「다른 앱으로 보내기」의 공유 창 판단은 `answer-share` 와 같음 | ✅ | — |
| A4-3 | MODIFIED 가 원래 요구를 빠짐없이 옮겼는지 | 원래 `chat-artifacts` 415~436행의 항목 8개와 F-SPL-05 · 06 이 모두 있고, 새 항목 하나와 F-FSL-00 이 더해짐 | ✅ | — |
| A5-1 | 열린 change 와 겹침 | `edge-step-condition` 에는 파일 메뉴 · `chat-artifacts` · `share-links` 가 없음(Grep 0건) | ✅ | — |
| A5-2 | `file-multi-select` 와 겹침 | 같은 메뉴 파일을 고침(design Risks). 그런데 `openspec/changes/` 에 그 change 가 없음 — 확인 못 함 | ⚠️ | 그 change 를 열 때 메뉴 순서(F-FSL-00)를 기준으로 맞춘다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 서명 · 공유 가능 판정 · 팀 확인 · 카드 출처를 다시 씀 | `server/lib/shareLinks.js` 가 `mediaLink` (`linkKey` · `signLink` · `verifyLink`), `shares.myFiles`, `access.isMember`, `fileCards.cardFor` · `cardSource` 를 씀 | ✅ | — |
| B1-2 | 이어 받기(첫 검증 고칠 것 4) | `server/routes/shareLinks.js:18,70-73` 이 `routes/zip.js` `rangeOf` 와 `AZ.openOf(src, size, range)` 를 씀. 두 번째 Range 구현이 없음 | ✅ | — |
| B1-3 | 앱 안 브라우저 · 공유 창 · 회사 주소 | `ShareLinkView.vue:17` `currentEnv` · `linkOut`(`src/install.js`), `ShareLinkStep.vue:15` `canShareOut`(`answerActions.js`), 링크 주소는 `googleConnect.pageBase`(`routes/shareLinks.js:48-52`) | ✅ | — |
| B1-4 | Process GPT 본판에 같은 기능이 있는지 | design Context 에 본판을 조사한 결과가 없음(첫 검증 B1-5 그대로). 본판 코드는 이 작업 트리에 없음 — 확인 못 함 | ⚠️ | 본판에 바깥 공유 링크가 없음을 확인했다는 한 줄을 Context 에 더한다 |
| B2-1 | 인증 경계 | `signedIn` 은 `userFromJwt` 만 쓰고, 회사는 `here`(주소의 회사)로 정함. 공용 `auth` 와 팀 합류를 거치지 않고, 다른 앱 API 는 그대로 | ✅ | — |
| B2-2 | 상태와 책임 | 새 테이블 2개는 `pro_shares` 와 겹치지 않음. 서명 표지를 따로 둠(`share-link/v1` · `share-link-raw/v1`) | ✅ | — |
| B3-1 | 사람 말의 뜻을 코드로 읽는지 | `server/lib/shareLinks.js` 의 규칙은 확장자 목록(`TEXT`) · 토큰 형식 · UUID 뿐이고(구조), 앱 안 브라우저 판별은 UA 로 함(기존 `installEnv` 재사용). 문구 · 뜻 판정은 없음 | ✅ | — |
| B3-2 | design 형식 | 머리말, Context, Goals/Non-Goals, 결정 13개 모두에 「선택하지 않은 안」, classDiagram, sequenceDiagram 3개(실패 · 다른 길), 배포 flowchart, 여러 사용자 · 여러 대, Risks, 결과가 다 있음. tasks.md 도 있음 | ✅ | — |
| B3-3 | 여러 대 · 상한 · 설정 문서 | 상태는 모두 Postgres. 사람마다 1분 20개 · 살아 있는 링크 500개. 무거운 일 없음(흘려 보내기). 새 설정은 기본 빈 값으로 `.env.example` · `install/README.md` 에 있음 | ✅ | — |
| B4-1 | 요구 ↔ 설계 | 만들기 · 미리보기 · 로그인 전 · 앱 안 브라우저 · 돌아오기 · 보기 · 끄기 · 만료 · 회사 경계 · 한도가 결정 1~13 과 그림에 각각 있음. `no-store` · `no-referrer` 는 결정 5 에 있고 `quiet` 에 구현됨 | ✅ | — |
| B4-2 | 설계에만 있는 상태 | 결정 12 · 그림의 「파일 없음」 화면(410)은 스펙에 없음(A2-3 과 같은 문제) | ⚠️ | A2-3 으로 스펙에 더한다 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-12 06:14 · 단계 all · 모델 opus · 125초 · docs=a1e17be0aa715d50 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
