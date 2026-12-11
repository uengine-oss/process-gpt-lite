# 검증 — file-share-external-link (2026-12-12 06:19 · 단계 A+B)

## 요약
proposal, 스펙 델타 두 개(`file-share-link` ADDED 10 · `chat-artifacts` MODIFIED 1), design.md, tasks.md, 이전 verify.md를 읽었습니다. 관련 스펙(`answer-share` · `install-nudge` · `team-sharing` · `knowledge-naming`)과 구현(`server/routes/shareLinks.js` · `server/lib/shareLinks.js` · `server/index.js` · `src/shareLink.js` · `ShareLinkView.vue` · `ShareLinkStep.vue`)도 대조했습니다. 재사용 · 인증 경계 · 여러 대 설계는 문제가 없습니다.

가장 중요한 지적은 하나입니다. 내용을 받는 서명 주소(raw)의 캐시 규칙을 두 요구가 다르게 정합니다. 한쪽은 `no-store`, 다른 쪽은 `private`이고, 구현은 `private, max-age=60`입니다. 그래서 「끄면 다음 요청부터 404」라는 약속도 흔들립니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | 내용 주소(raw)의 캐시 규칙이 요구끼리 다름 | `file-share-link` 「링크는 추측할 수 없고…」: 「링크 화면이 부르는 서버 응답은 어디에도 저장되지 않고(`no-store`)」. 같은 스펙 「로그인한 사람은 그 파일 하나만 보고…」: raw 는 「`Cache-Control: private`」. 구현은 `private, max-age=60`(`server/routes/shareLinks.js:82`, raw 에는 `quiet` 없음). 그래서 「끄기 → 이미 받은 서명 주소도 다음 요청부터 404」(「보낸 사람은 … 링크를 끈다」)가 브라우저 캐시에서는 60초까지 지켜지지 않을 수 있음 | ❌ | 둘 중 하나로 정한다. ① `no-store` 문장을 「정보 · 열기 응답」으로 좁히고, raw 는 `private, max-age=60`으로 적은 뒤 끄기 요구에 「이미 받은 내용은 최대 60초」를 더한다. ② raw 도 `no-store`(이어 받기는 Range 로 동작)로 바꾼다 |
| A1-2 | proposal ↔ 델타 | proposal 「2026-12-11 사용자 결정」(손님 보기 · 만든 회사 주소에서만 · 30일 · 링크 하나 · 서명 값 · 고정 카드 · Google 로만 · 앱 안 브라우저는 바깥으로)이 델타의 요구 10개와 같음 | ✅ | — |
| A1-3 | 정리 약속이 조건부임 | 「링크는 30일 뒤 끝나고, 끝난 링크와 그 기록은 지워진다」는 「90일 지나면 지운다」고 하지만, 지우는 때는 「그 회사에서 링크를 만들 때」뿐임. 그 뒤 링크를 만들지 않는 회사에는 다른 회사 사람의 이름 · 주소가 기한 없이 남음. design 결정 13 에 고르지 않은 안과 까닭이 있음 | ⚠️ | 스펙 문장을 「다음에 그 회사에서 링크를 만들 때 지운다(그때까지 남을 수 있다)」로 정확히 적는다 |
| A1-4 | 메뉴 묶음 이름이 섞임 | MODIFIED 본문은 「폴더에 정리」, 같은 델타의 F-FSL-00 은 「지식에 정리」. `knowledge-naming`은 「폴더에 정리」 → 「지식에 정리」로 바꿈 | ⚠️ | 새로 쓴 줄(「다른 앱으로 보내기」 항목)과 F-FSL-00 이라도 한 이름으로 맞춘다 |
| A2-1 | 취소 · 실패 · 빈 상태 · 권한 없음 · 두 번 · 동시에 | F-FSL-01(취소는 조용히), 만들기 실패 시 「다시 시도」, 「아직 열어 본 사람이 없어요」, FSL-I-02(404·400·401), FSL-I-06(다시 끄기 200), FSL-I-01(동시 12번), FSL-I-10(두 서버), FSL-I-13(파일 사라짐 410) | ✅ | — |
| A2-2 | 링크 화면의 정보 요청이 서버 오류 · 네트워크로 실패할 때 | 「로그인 전에는 …」은 404 화면만 정함. 5xx · 503(테이블 없음)일 때 무엇이 보이는지 없음 | ⚠️ | 「잠시 후 다시 시도」 화면 한 줄과 시나리오를 더한다(404 화면과 섞지 않기) |
| A3-1 | 개인정보 안내 | 로그인 전 화면과 보기 화면 모두 「내 이름 · 주소가 보여요」(F-FSL-05). 목록은 보낸 사람만 봄(FSL-I-05) | ✅ | — |
| A3-2 | 보는 쪽 한도 | 만들기는 사람마다 1분 20개 · 살아 있는 500개. 열기 · raw 흘려 보내기에는 사람마다 상한이 없음. design 「여러 사용자 · 여러 대」에 「메신저 미리 보기와 같다」는 까닭이 있음 | ⚠️ | 위임 판단으로 둔다. 회사 밖 사람이 큰 영상을 끌어갈 때의 대역 상한은 다음 change 후보로 Risks 에 한 줄 적는다 |
| A3-3 | 설정 · 다국어 · 휴대폰 | `PRO_SHARE_LINK_START_URL`(기본 빈 값)이 `server/.env.example` · `install/README.md`에 있음. 한영 문구와 390/1280 · 밝은 · 어두운 테마 시나리오가 있음 | ✅ | — |
| A3-4 | Process GPT 회사 주소의 Google 가입이 만드는 계정 | 회사 밖 사람이 Google 로 들어오면 Process GPT Supabase 에 인증 계정이 생김. 그 프로젝트에 새 계정을 회사 · `users` 행에 넣는 장치(트리거 등)가 있는지 이 저장소에서 찾지 못함(Grep 0건) — 확인 못 함 | ⚠️ | design Context 에 「본판에 새 인증 계정을 회사에 넣는 장치가 없음」을 확인한 근거를 한 줄 더한다 |
| A4-1 | MODIFIED 가 원래 요구를 빠짐없이 옮겼는지 | `openspec/specs/chat-artifacts/spec.md:415-436`의 항목 8개와 F-SPL-05 · 06 이 모두 있고, 메뉴 목록에 「다른 앱으로 보내기」가 끼어 들어감. 새 항목 하나와 F-FSL-00 이 더해짐 | ✅ | — |
| A4-2 | `answer-share` Purpose 「Lite에는 공개 공유 링크가 없다」 | 이 링크는 로그인해야 보므로 모순은 아님. design 「아카이브할 때」에 한 줄 더한다고 적혀 있음 | ⚠️ | 아카이브할 때 적는다(계획되어 있음) |
| A4-3 | `install-nudge` 「앱 속 브라우저에서는 외부 브라우저로 같은 주소를 연다」 | 같은 판별 · intent 주소 · 카톡 바깥 주소를 쓴다고 명시함. 델타는 아이폰 라인(`openExternalBrowser=1`)을 따로 적지 않았지만 「같은 규칙」으로 위임함 | ✅ | — |
| A4-4 | `team-sharing` 「받은 사람이 어떤 경로로 파일을 열어도 연 것으로 본다」 · 「누가 열었는지는 보낸 사람만 본다」 | 테이블이 따로(`pro_share_link_views` ↔ `pro_shares`)이고, 「보낸 사람만 본다」는 같은 생각이라 부딪치지 않음 | ✅ | — |
| A5-1 | 열린 change `edge-step-condition` | 파일 메뉴 · `chat-artifacts` · share 관련 낱말이 그 change 에 없음(Grep 0건) | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 공유 가능 판정 · 팀 확인 · 카드 출처 · 서명 | `server/lib/shareLinks.js:17,103-107,161-164,200-203`가 `mediaLink`(`linkKey` · `signLink` · `verifyLink`), `shares.myFiles`, `access.isMember`, `fileCards.cardFor` · `cardSource`, `artifactsZip.sizeOf`를 씀 | ✅ | — |
| B1-2 | 이어 받기 · 내려받기 머리 | `server/routes/shareLinks.js:15,18,70-73`이 `zip.js rangeOf` · `AZ.openOf` · `fileNames.contentDisposition`을 씀. 두 번째 Range 구현이 없음 | ✅ | — |
| B1-3 | 공유 창 · 앱 안 브라우저 · 로그인 뒤 돌아오기 | `ShareLinkStep.vue:15` `canShareOut`(`src/answerActions.js:17`), `ShareLinkView.vue:17` `currentEnv` · `linkOut`. 로그인 뒤 돌아가는 기존 범용 장치는 없음(`src/` 의 `sessionStorage.setItem`은 `api.js:144`뿐). `src/shareLink.js`를 새로 둔 것은 중복이 아님 | ✅ | — |
| B2-1 | 인증 경계 | 회사 사람 확인(403)은 공용 `auth`(`server/index.js:249`)에 있음. 링크 경로는 `here`와 `signedIn`(`userFromJwt`만)으로 `auth`를 건너뜀. 만들기 · 목록 · 끄기는 `auth`를 거침(`routes/shareLinks.js:57-62`). 서버가 권한을 확인함 | ✅ | — |
| B2-2 | 상태와 책임 | 새 테이블 두 개와 따로 둔 서명 표지(`share-link/v1` · `share-link-raw/v1`)가 `pro_shares`나 메신저 서명 주소와 겹치지 않음 | ✅ | — |
| B3-1 | 사람 말의 뜻을 코드로 읽는지 | 새 코드의 정규식 · `includes`는 토큰 형식 · UUID · http(s) · 보기 방식(`mode`) 목록뿐임(`server/lib/shareLinks.js:44,51,105`, `routes/shareLinks.js:76`, `src/shareLink.js:14,23,47`). 종류는 확장자로 정함(구조) | ✅ | — |
| B3-2 | design 형식 | ADR 머리말, Context, Goals/Non-Goals, 결정 13개마다 「선택하지 않은 안」, classDiagram, sequenceDiagram 세 개(실패 · 다른 길 포함), 배포 flowchart, 여러 사용자 · 여러 대, Risks, 운영 SQL, 결과가 다 있음 | ✅ | — |
| B3-3 | 여러 대 · 상한 · 새 설정 | 상태는 모두 Postgres에 있고, 동시성은 부분 고유 색인과 한 문장 upsert로 처리함. 사람마다 상한이 있고 무거운 일은 없음. 새 설정은 기본값과 함께 문서에 있음. 공개 문서에 운영 빈틈은 적지 않음 | ✅ | — |
| B4-1 | 요구 ↔ 설계 | 요구 10개가 결정 1~13과 그림에 각각 있음. 410 `file-gone`도 결정 12와 스펙(FSL-I-13)에 둘 다 있음 | ✅ | — |
| B4-2 | 결과 기록이 스펙보다 뒤처짐 | design 「결과」 · tasks 3.2 는 「FSL-I-01~12 12/12」. 스펙에는 FSL-I-13 이 더해짐(커밋 `184c645d`, `7ba322f2`) | ⚠️ | design 「결과」와 tasks 3.2 를 FSL-I-01~13 과 그 결과로 고친다 |
| B4-3 | raw 캐시가 설계와 스펙 사이에서 다름 | design 결정 5 는 「링크 화면이 부르는 응답에 `no-store`」라고 함. 구현 raw 는 `private, max-age=60`(A1-1 과 같은 문제) | ⚠️ | A1-1 을 고칠 때 결정 5 · 6 도 같이 맞춘다 |

## 고칠 것
1. (A1-1) 내용 주소(raw)의 캐시 규칙을 하나로 정한다. 지금은 「링크는 추측할 수 없고…」의 `no-store`, 「로그인한 사람은 그 파일 하나만 보고…」의 `private`, 구현의 `private, max-age=60`이 서로 다르다. 고칠 때 「링크를 끄면 이미 받은 서명 주소도 다음 요청부터 404」와 맞도록 스펙 · design 결정 5 · 6 · 코드를 함께 고친다.

## 사람에게 물을 것
없음

판정: 고칠 것 1 · 물을 것 0

<!-- spec-check · 2026-12-12 06:19 · 단계 all · 모델 opus · 155초 · docs=eabd96a741072ef2 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
