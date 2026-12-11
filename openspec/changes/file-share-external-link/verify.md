# 검증 — file-share-external-link (2026-12-12 06:23 · 단계 A+B)

## 요약
proposal · 스펙 델타 2개(`file-share-link` ADDED 10, `chat-artifacts` MODIFIED 1) · design · tasks를 읽었습니다. 서버 구현(`server/lib/shareLinks.js` · `server/routes/shareLinks.js` · `085_share_links.sql`)과 화면 구현(`ShareLinkView.vue` · `AuthDone.vue` · `src/shareLink.js`)도 기존 스펙(answer-share · install-nudge · team-sharing · file-download · google-connect · knowledge-naming)과 맞춰 봤습니다.
기존 모듈은 잘 다시 썼습니다(`myFiles` · `isMember` · `cardFor` · `openOf` · `linkKey`/`signLink` · `canShareOut` · `installEnv`).
가장 중요한 지적은 하나입니다. 내용 주소가 15분 뒤 끝나는데, 그다음 화면이 어떻게 해야 하는지 정해져 있지 않습니다. 그래서 15분보다 긴 영상 · 소리를 끝까지 재생할 수 없고, 오래 열어 둔 화면의 「내려받기」 · 「PDF 열기」가 실패합니다. 사람에게 물을 것도 하나 있습니다. 링크로 가입한 사람에게 나이(만 14세) 확인을 건너뛰어도 되는지입니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | proposal(로그인한 누구나 · 손님 보기 · 30일 · 고정 미리보기 카드)과 델타가 일치함 | proposal 「확인할 것 · 위임 판단」 2026-12-11 사용자 결정 ↔ `file-share-link` 1~10번 요구 | ✅ | — |
| A1-2 | 「소리 · 영상은 이어 받기(Range)로 재생된다」와 「15분이 지나면 401」이 함께 있으면 15분보다 긴 미디어는 재생 중에 끊김. 지킬 수 없는 조건이 됨 | `file-share-link` 「로그인한 사람은 그 파일 하나만 보고…」. `ShareLinkView.vue`에는 401일 때 서명 주소를 다시 받는 흐름이 없음(`openIt`는 처음 열 때만 부름) | ❌ | 내용 주소가 끝나기 전 · 401을 받았을 때 화면이 「열기」를 다시 불러 새 주소로 바꾼다는 요구와 시나리오(긴 영상 · 16분 뒤 내려받기)를 더하기. 또는 유효 시간 · 영상 재생 방식을 바꾸기 |
| A1-3 | 델타 본문의 메뉴는 「… · 폴더에 정리」, 같은 델타의 F-FSL-00은 「지식에 정리」 묶음. 이름은 이미 바뀌었음 | `chat-artifacts` MODIFIED 「파일 공유는 파일 메뉴에 있다」 ↔ `knowledge-naming`(「폴더에 정리」 → 「지식에 정리」) | ⚠️ | MODIFIED 본문 · F-SPL-05의 항목 이름을 「지식에 정리」로 맞추기 |
| A1-4 | 같은 이름 「다른 앱으로 보내기」인데 보이는 조건이 다름. 답 메뉴에서는 공유 창이 없으면 숨기고, 파일 메뉴는 PC에서도 보임(복사만 됨) | `answer-share` 「「다른 앱으로 보내기」는 정리된 글을…」 · F-AS-05 ↔ F-FSL-02 | ⚠️ | 의도한 차이(링크 복사가 본래 기능)라고 델타에 한 줄 적기 |
| A2-1 | 취소 · 실패 · 빈 목록 · 권한 없음 · 두 번 누르기 · 동시 누르기 · 끄기 · 만료 · 파일이 사라진 경우 · 다른 회사 주소 시나리오가 다 있음 | F-FSL-01~09, FSL-I-01~13 | ✅ | — |
| A2-2 | 15분 지난 화면의 흐름이 없음(A1-2와 같은 지적) | — | (A1-2) | — |
| A2-3 | 메일 코드로 처음 가입한 사람은 처음 안내를 건너뛰므로 이름을 묻는 단계도 없음. 「열어 본 사람」 목록에 메일 앞부분이 이름으로 보일 수 있음 | `OnboardAge.vue`의 `askName`. `file-share-link` 「로그인하거나 처음 가입한 뒤…」 | ⚠️ | 링크로 가입한 사람의 이름이 어떻게 보이는지 델타에 적기 |
| A3-1 | 보안: 192비트 서명 값, 404가 서로 구별되지 않음, `no-store` · `no-referrer`, `nosniff` · 실행되지 않는 문서(sandbox), SVG는 첨부로만 | `file-share-link` 「링크는 추측할 수 없고…」 · 「로그인한 사람은…」 | ✅ | — |
| A3-2 | 개인정보: 다른 회사 사람의 이름 · 주소를 저장함. 「90일 뒤 지운다」는 그 회사가 다음 링크를 만들 때만 실행되므로, 링크를 더 만들지 않는 회사에서는 끝없이 남음 | `file-share-link` 「링크는 30일 뒤 끝나고…」, design 결정 13 | ⚠️ | 까닭은 적혀 있음. 열기 · 목록을 부를 때도 함께 지우게 하거나, 스펙에 「최대 보관 기간은 보장하지 않음」을 밝히기 |
| A3-3 | 상한: 사람별 만들기 상한은 있음. 회사 · 전체 상한, 보는 사람별 열기 · 내용 받기 상한은 없음(큰 파일이 앱 서버를 거쳐 흐름) | design 「여러 사용자 · 여러 대일 때」 상한 항목 | ⚠️ | 까닭(「행이 작다 · 메신저 미리 보기와 같다」)은 적혀 있음. 받기 상한은 다음 change 후보로 적기 |
| A3-4 | 설정 `PRO_SHARE_LINK_START_URL`이 기본값과 함께 문서에 있음 | `server/.env.example:182-184`, `install/README.md` | ✅ | — |
| A3-5 | 다국어 · 휴대폰 390 · 밝은/어두운 테마 · 앱 안 브라우저 | `file-share-link` 「로그인 전에는…」 · 「앱 안의 브라우저…」 | ✅ | — |
| A4-1 | `answer-share` Purpose의 「Lite에는 공개 공유 링크가 없다」와 모순되지 않음(이 링크는 로그인해야 봄). 아카이브할 때 한 줄을 더하기로 계획됨 | design 「아카이브할 때」 | ✅ | — |
| A4-2 | `install-nudge` 「공유한 링크에는 설명과 그림이 나온다」(고정 og 카드 · `og:url` 없음)와 맞음 | FSL-I-12 | ✅ | — |
| A4-3 | 앱 안 브라우저 안내 문구가 다름: 델타는 「다른 브라우저로 열기」, install-nudge는 「Safari로 열기」나 「외부 브라우저로 열기」. 아이폰 라인(`openExternalBrowser=1`)도 델타 목록에 없음 | `install-nudge` 「앱 속 브라우저에서는 외부 브라우저로 같은 주소를 연다」 | ⚠️ | 「같은 규칙」이라고만 쓰고 앱별 목록 · 문구는 install-nudge를 가리키기 |
| A4-4 | 링크 화면의 「내려받기」가 공통 「내려받기」 단추가 아니라 그냥 `<a download>`임. 실패할 때 문구(401 「주소가 만료됐어요…」)가 나오지 않음 | `file-download` 「파일이 열리는 모든 곳의 헤더에 동일한 「내려받기」가 있다」 · 「이미 보유한 주소로만 내려받고…」, `ShareLinkView.vue:148` | ⚠️ | 대상 목록에 링크 화면이 없어 ❌는 아님. 그 스펙을 따를지(공통 단추 사용) 델타에 정하기 |
| A4-5 | 「이미 로그인한 사람 → 채팅으로」인데, 보관한 링크 값이 있으면 링크 화면으로 감 | `google-connect` 「로그인 완료 화면은 그 창에서 시작한 로그인만 받는다」 시나리오 「이미 로그인한 사람」, `AuthDone.vue:21` | ⚠️ | 예외를 델타에 적기(세션은 그대로 두므로 영향은 작음) |
| A4-6 | MODIFIED가 원래 요구를 빠짐없이 옮겼음(본문 8개 항목 · F-SPL-05/06). 항목 하나와 F-FSL-00을 더하고 메뉴 목록을 고쳤음 | `openspec/specs/chat-artifacts/spec.md:415-436` | ✅ | — |
| A5-1 | 열린 change `edge-step-condition`은 프로세스 단계 조건만 다룸. 같은 스펙 · 화면 · API를 건드리지 않음. `file-multi-select`는 changes 폴더에 없음(design에 겹침 대비가 적혀 있음) | `openspec/changes/edge-step-condition/*` | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 다시 쓴 것: 팀 공유 `myFiles` · `isMember`, 카드 확인 `cardFor`/`cardSource`, 출처 읽기 `openOf`(범위 인자를 더함), `rangeOf`, 서명 `linkKey`/`signLink`/`verifyLink`(용도별 표지), `canShareOut`, `install.js`/`installEnv.js` | `server/lib/shareLinks.js:17,103,161-164,199-204`, `routes/shareLinks.js:17-18` | ✅ | — |
| B1-2 | `viewOf`의 확장자 → 종류 표가 `team/shares.js` `MEDIA_TYPES` · `fileCards.js` `MEDIA`와 또 겹침 | `server/lib/shareLinks.js:65-79`, `server/lib/team/shares.js:175-181` | ⚠️ | 공용 표를 쓰고, SVG 제외 · 글 판정 같은 정책만 덧붙이기 |
| B1-3 | 「열어 봄 · 시각」 줄과 상대 시각을 새로 만듦. 팀 공유의 `shareReceipts.js` · 기존 「분 전」 포맷과 겹침 | `src/shareLink.js:52-69`, `src/shareReceipts.js:20-22` | ⚠️ | 기존 포맷 함수를 다시 쓰기(proposal의 「「열어 봄」과 같은 꼴」) |
| B1-4 | 보기 화면이 `MediaViewer`(앱 store에 묶인 덮개 화면) 대신 그냥 `img`/`video`를 씀. 손님 화면이라 앱 store를 쓰지 않으므로 그럴 만함 | `ShareLinkView.vue:138-140` | ✅ | — |
| B2-1 | 상태는 `pro_share_links` · `pro_share_link_views` 한 곳에만 있음. 팀 공유 `pro_shares`와 겹치지 않음. 권한은 열 때마다 보낸 사람 기준으로 다시 확인 | design 결정 4 · 8, `085_share_links.sql` | ✅ | — |
| B2-2 | google-connect · file-download 계약과 어긋나는 점 | A4-4 · A4-5 | ⚠️ | 위와 같음 |
| B3-1 | design 형식: classDiagram · 실패 갈래가 있는 sequenceDiagram 3개 · 배포 flowchart(설정 · 테이블이 바뀜) · 「여러 사용자 · 여러 대일 때」 절이 모두 있음 | `design.md` 「그림」 · 「여러 사용자…」 | ✅ | — |
| B3-2 | 여러 대: 상태 · 한도 · 끄기가 모두 DB에 있음. 부분 고유 색인 + `on conflict`, upsert로 횟수 더하기. 키는 설정에서 끌어냄 | `shareLinks.js:113-128,187-190` | ✅ | — |
| B3-3 | 뜻을 정규식으로 판정하는 코드 없음. 정규식은 확장자 · 토큰 형식 · UUID · UA처럼 구조에만 씀 | `shareLinks.js:26,51,64`, `src/shareLink.js:9` | ✅ | — |
| B3-4 | 권한은 서버가 확인함(만들기 404/400/401, 목록 · 끄기는 보낸 사람만, raw 서명) | `routes/shareLinks.js:57-63` | ✅ | — |
| B3-5 | ADR 머리말 자리표시가 남아 있음(D-1211-NN, PR #NNN, 작업 보드가 `M-…` 꼴이 아님) | `design.md:4,7,8` | ⚠️ | PR을 열 때 채우기 |
| B4-1 | 요구와 설계가 대응함(경로 6개, 30일 · 90일, 한도, 410 `file-gone`, 회사 주소 · Google, 돌아오기) | design 결정 1~13 ↔ 델타 요구 10개 | ✅ | — |
| B4-2 | 15분 서명 주소를 다시 받는 일이 설계에도 없음(A1-2) | design 결정 6 | (A1-2) | — |

## 고칠 것
1. 15분 서명 주소가 끝난 뒤의 링크 화면 흐름(A1-2): 15분보다 긴 소리 · 영상의 이어 받기, 오래 열어 둔 화면의 「내려받기」 · 「PDF 열기」가 401 JSON으로 실패합니다. 다음 둘 중 하나를 해야 합니다.
   - 끝나기 전이나 401을 받았을 때 「열기」를 다시 불러 주소를 바꾸는 요구 · 시나리오를 `file-share-link`에 더하고 화면에 구현하기
   - 미디어용 주소의 유효 시간 · 방식을 바꾸기

## 사람에게 물을 것
1. 링크로 처음 가입한 사람에게 나이 확인(`/welcome/age` — 만 14세 이상만 고를 수 있음)과 이름 묻기를 건너뜁니다. 그런데 그 사람의 이름 · 메일 주소는 저장되어 보낸 사람에게 보입니다. 나이 확인을 건너뛰어도 되는지는 법 · 사업 판단이 필요합니다.
   - (a) 지금처럼 건너뛰기(보기만 하므로 수집 최소)
   - (b) 링크 화면에서 처음 볼 때 생년(만 14세 이상)만 확인하고 보여 주기
   - (c) 「열어 본 사람」 기록을 남기기 전에만 확인하기(확인하지 않으면 이름 · 주소를 기록하지 않음)

판정: 고칠 것 1 · 물을 것 1

<!-- spec-check · 2026-12-12 06:23 · 단계 all · 모델 opus · 223초 · docs=b463322d03592cce · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
