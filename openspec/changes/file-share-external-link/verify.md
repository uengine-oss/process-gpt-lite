# 검증 — file-share-external-link (2026-12-11 22:11 · 단계 A+B)

## 요약
proposal, 스펙 델타 2개(`file-share-link` 추가 · `chat-artifacts` 수정), design.md 를 읽었습니다. 관련 스펙(`team-sharing` · `answer-share` · `install-nudge` · `google-connect` · `knowledge-naming`)과, 설계가 다시 쓰겠다고 한 코드(`mediaLink.js` · `shares.js` · `artifactsZip.js` · `access.js` · `routes/team.js` · `routes/artifacts.js` · `index.js` 인증)를 대조했습니다.

가장 중요한 지적은 세 가지입니다.
- **내용 보기 경로가 요구를 채우지 못합니다.** 다시 쓰겠다는 두 경로로는 「PDF 그 자리에서 보기」와 「이어 받기(Range 206)」를 할 수 없습니다.
- **카톡 앱 안 브라우저 흐름이 빠졌습니다.** 회사 주소에서는 Google 로만 로그인하는데, Google 은 앱 속 브라우저에서 로그인을 막습니다. 기능의 주 시나리오인 「카톡으로 받아 열기」가 막힐 수 있습니다.
- **수정 델타 안에서 말이 엇갈립니다.** `chat-artifacts` 의 메뉴 목록 두 곳이 새 순서와 다릅니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1-1 | MODIFIED 델타 안의 메뉴 목록이 서로 다름 | `chat-artifacts` 「파일 공유는 파일 메뉴에 있다」 첫 항목 「메뉴는 채팅의 파일 카드와 같다(열기 · 언급하기 · 팀원에게 공유 · 내려받기 · 폴더에 정리…)」 · F-SPL-05 THEN 의 메뉴 목록 ↔ 새 항목 · F-FSL-00 의 여섯 항목 순서 | ❌ | 첫 항목과 F-SPL-05 의 목록에 「다른 앱으로 보내기」를 넣는다(공유할 수 있는 파일 기준) |
| A1-2 | PDF · 글을 「그 자리에서」 보인다는 요구와 설계의 응답 머리가 부딪침 | `file-share-link` 「로그인한 사람은 그 파일 하나만 보고…」(PDF 를 그 자리에서) ↔ design 결정 6 「응답 머리는 팀 공유의 raw 경로와 같다(`sandbox` CSP · 그림 · 소리 · 영상만 inline)」. 실제 `server/routes/team.js:157-160` 은 PDF 를 첨부(내려받기)로 보냄 | ❌ | PDF 를 어떻게 보일지 정한다(inline 허용과 sandbox CSP 를 함께 쓸 수 있는지, 휴대폰 브라우저가 iframe 안 PDF 를 보이는지 확인). 못 보이면 스펙을 「PDF 는 내려받기 · 새 창」으로 바꾼다 |
| A1-3 | proposal 의 위임 판단과 스펙이 다름 | proposal 「보낸 사람 회사의 「손님」으로 그 파일만 보고」 ↔ 스펙 「…회사에 들어가지 않는다」 · design 결정 2(까닭 있음) | ⚠️ | proposal 문장을 결정 2(어디에도 넣지 않는 손님 보기)에 맞춘다 |
| A1-4 | 공유할 수 있는 파일의 조건이 스펙마다 다름 | `file-share-link` 요구 1 은 「비공개 카드」만 뺌 ↔ `chat-artifacts` 는 「비공개 카드 · 작업실 파일」을 뺌. 서버 `myFiles` 는 작업실 파일을 받아 줌(`server/lib/team/shares.js:40,54`) | ⚠️ | 작업실 파일에 링크를 만들 수 있는지 한쪽으로 정해 두 스펙을 맞춘다 |
| A1-5 | 그 밖의 논리 | 404 를 같게 보이는 규칙, 30일 만료 · 끄기, 살아 있는 링크 하나, 서명 128/192비트 | ✅ | — |
| A2-1 | 카톡 · SNS 앱 속 브라우저에서의 로그인 흐름이 없음 | 스펙 F-FSL-03 은 「휴대폰 브라우저」를 전제함. 회사 주소에서 회사 밖 사람은 Google 로만 들어옴(요구 「로그인하거나 처음 가입한 뒤…」). Google 은 앱 속 웹뷰에서 OAuth 를 막음(disallowed_useragent). 이미 있는 규칙: `install-nudge` 「앱 속 브라우저에서는 외부 브라우저로 같은 주소를 연다」 | ❌ | 링크 화면에서 앱 속 브라우저를 알아보고 「Chrome · Safari 에서 열기」로 같은 `/s/<값>` 을 열게 하는 요구와 시나리오(안드로이드 · 아이폰 카톡)를 더한다 |
| A2-2 | 회사 주소에 Google 로그인이 꺼져 있을 때 | `/api/config` 의 `sso` 는 Google 공급자가 켜져 있을 때만 있음(`server/index.js:280-281` 주석). 스펙은 늘 「Google 로 계속해 주세요」라고 안내함 | ⚠️ | 이때 링크 화면이 무엇을 보일지(예: 「이 회사 계정으로만 볼 수 있어요」) 시나리오를 더한다 |
| A2-3 | F-FSL-04 의 메일 코드 가입은 설치형에서만 됨 | 같은 요구 둘째 문단(회사 주소의 메일 코드는 그 회사 사람에게만 감) | ⚠️ | F-FSL-04 에 「설치형 Lite」를 적고, 회사 주소용 시나리오는 Google 로 둔다 |
| A2-4 | 열어 본 사람 목록을 「다른 사람이 물으면 404」인데 묻는 API 가 없음 | 요구 「보낸 사람은 누가 몇 번 열었는지 보고…」 ↔ design 의 경로 목록에 목록 조회 경로가 없음(`viewers` 는 POST 응답에만 있음) | ⚠️ | 조회 경로를 정하거나, 「남의 카드로 POST 하면 404」로 문장을 고친다 |
| A2-5 | 그 밖의 흐름 | 취소(공유 창 닫기) · 실패(「다시 시도」) · 빈 상태 · 권한 없음(404/400) · 두 번 누름 · 동시에 누름(AP-FSL-01) · 끄기를 두 번 | ✅ | — |
| A3-1 | 회사 밖 사람의 개인정보(열어 본 사람의 이름 · 주소)를 지우지 않음 | design 「여러 사용자 · 여러 대일 때 · 정리」 — 「정리 작업을 두지 않는다」 | ⚠️ | 끝난 · 꺼진 링크의 열어 본 기록을 얼마 뒤 지울지 적는다(예: 90일) |
| A3-2 | 한도를 DB 로 세면 동시에 들어온 요청이 1분 20개를 조금 넘을 수 있음 | design 결정 12 | ⚠️ | 넘어도 괜찮은 허용치인지 적거나, 셈과 넣기를 한 문장으로 묶는다 |
| A3-3 | 보안 · 여러 대 · 운영 설정 | 서명 · 상수 시간 비교 · `nosniff` · 회사 경계 · DB 상태 · `PRO_SHARE_LINK_START_URL` 기본 빈 값과 `.env.example` 기재 | ✅ | — |
| A4-1 | 「Lite 에는 공개 공유 링크가 없다」는 기존 문장 | `answer-share` Purpose · design Context(팀 공유) | ⚠️ | 공개가 아니라 로그인해야 보는 링크라서 모순은 아니다. 다만 그 Purpose 에 「로그인해야 보는 파일 링크는 `file-share-link`」를 한 줄 더하면 좋다 |
| A4-2 | 열어 본 기록 규칙 | `team-sharing` 「받은 사람이 어떤 경로로 파일을 열어도 연 것으로 본다」 · 「같은 이름의 받은 사람은 주소로 구분한다」와 같은 생각이고 테이블도 따로 둠 | ✅ | — |
| A4-3 | 링크 미리보기 카드 · 로그인 완료 화면 | `install-nudge` 「공유한 링크에는 설명과 그림이 나온다」(고정 og), `google-connect` 「로그인 완료 화면은 그 창에서 시작한 로그인만 받는다」와 부딪치지 않음 | ✅ | — |
| A4-4 | MODIFIED 가 원래 요구를 빠짐없이 옮겼는지 | 원래 항목 8개와 F-SPL-05 · 06 이 모두 있음(목록 문제는 A1-1). 「폴더에 정리」는 `knowledge-naming` 규칙에 따라 「지식에 정리」로 읽으므로 design 의 표기와 맞음 | ✅ | — |
| A5-1 | 열린 change 와 겹침 | `edge-step-condition` 은 같은 스펙 · 화면 · API 를 건드리지 않음 | ✅ | — |
| A5-2 | `file-multi-select` 와의 겹침 | 이 저장소의 `openspec/changes/` 에 그 change 가 없음 — 확인 못 함 | ⚠️ | 그 change 가 어디 있는지 적거나 「아직 없음」으로 적는다 |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1-1 | 서명 · 공유 가능 판정 · 팀 확인을 다시 씀 | `server/lib/team/mediaLink.js` `linkKey(label)` · `signLink` · `verifyLink`, `server/lib/team/shares.js` `myFiles`, `server/lib/team/access.js` `isMember` 가 실제로 있음 | ✅ | — |
| B1-2 | 내용 읽기의 재사용 주장과 실제 코드가 다름 | `artifactFile` → `GET /api/artifacts/:id/raw` 는 Range 를 받지 않고 늘 `application/octet-stream` 첨부(`server/routes/artifacts.js:90-101`). Range 는 팀 공유 raw(저장소에서만 · `routes/team.js:145`)와 zip 작업(`routes/zip.js` `rangeOf`)에만 있음 | ❌ | 카드의 출처(저장소 · git · 작업 공간)마다 이어 받기와 inline 종류를 어디서 낼지 설계에 적는다. 두 번째 Range 구현이 생기지 않게 `rangeOf` 와 `openOf` 를 늘리는 쪽으로 |
| B1-3 | 앱 속 브라우저 판별 · 바깥 브라우저로 열기 | `src/installEnv.js`(카톡 판별, `kakaotalk://web/openExternal`, Android `intent://`) | ⚠️ | A2-1 을 구현할 때 새로 만들지 말고 이것을 다시 쓴다고 설계에 적는다 |
| B1-4 | 회사 주소 링크 만들기 | 게이트웨이는 Host 를 넘기지 않음(`install-nudge` 「공유한 링크에는…」 · `server/lib/workroom.js:410-422` `companyAddress`) ↔ design 은 `url: <회사 주소>/s/…` 를 어떻게 만드는지 적지 않음 | ⚠️ | 화면의 Origin 을 `companyAddress` 로 확인해 쓰는 등, 이미 있는 판정을 다시 쓰는 방법을 적는다 |
| B1-5 | Process GPT 본판에 같은 바깥 공유 링크가 있는지 | 본판 코드는 이 작업 트리에 없음 — 확인 못 함 | ⚠️ | 본판을 조사한 결과를 Context 에 한 줄 적는다 |
| B2-1 | 인증 경로를 둘로 나누는 점의 표기 | 회사 사람 확인(403)은 게이트웨이가 아니라 Lite 서버의 `auth`(`server/index.js:247`)가 함. 여러 회사 구성에서는 `req.tenantId = tenantOfAuthUser(u)`(248) | ⚠️ | 결정 2 · 9 에 「공용 `auth` 를 쓰지 않고 토큰만 확인(`userFromJwt`)한 뒤 주소의 회사로 실행」이라고 바로잡아 적는다 |
| B2-2 | 상태를 두는 곳 · 책임 | 새 테이블 2개(`pro_share_links` · `pro_share_link_views`)로, `pro_shares` 나 팀 공유 모듈과 겹치지 않음. 서명 표지를 따로 둠 | ✅ | — |
| B3-1 | 사람 말의 뜻을 코드로 읽는지 | 아직 구현이 없음(`share-links` · `PRO_SHARE_LINK` 를 Grep 해도 없음). 설계에도 문구 판정이 없음 | ✅ | — |
| B3-2 | design 형식 | 머리말 · Context · Goals/Non-Goals · classDiagram · sequenceDiagram(실패 · 다른 길) · 배포 flowchart · 여러 사용자 · 여러 대 · Risks · 결과가 다 있음. 다만 결정 9 · 11 · 12 에 「선택하지 않은 안」이 없고, tasks.md 도 없음 | ⚠️ | 세 결정에 「선택하지 않은 안」을 더하고, tasks.md 를 쓴다 |
| B3-3 | 여러 대 · 상한 · 무거운 일 | 상태는 모두 Postgres, 사람마다 상한, 앱 서버의 일은 흘려 보내기뿐, 지금 한 대인 부분 없음 | ✅ | — |
| B4-1 | Referer 요구가 설계에 없음 | 스펙 「링크는 추측할 수 없고…」 끝 문장 ↔ design 에 `/s/` 화면의 Referrer-Policy 가 없음(raw 경로들은 `no-referrer` 를 둠 — `routes/artifacts.js:100`) | ⚠️ | 링크 화면 · 내용 응답에 Referrer-Policy 를 두는 것을 결정 5 · 6 에 적는다 |
| B4-2 | 요구와 설계가 맞는 곳 | 만들기 · 끄기 · 만료 · 열어 본 사람 · 회사 경계 · 로그인 뒤 돌아오기 · 한도가 결정 1~12 와 그림에 각각 있음 | ✅ | — |

## 고칠 것
1. **(A1-1)** `chat-artifacts` 수정 델타의 첫 항목과 F-SPL-05 의 메뉴 목록에 「다른 앱으로 보내기」를 넣어, F-FSL-00 의 순서와 맞춥니다.
2. **(A1-2)** 「PDF 를 그 자리에서」라는 스펙과, design 결정 6 의 팀 공유 응답 머리(그림 · 소리 · 영상만 inline, sandbox CSP)가 부딪칩니다. 둘 중 하나로 맞춥니다.
3. **(A2-1)** 카톡 · SNS 앱 속 브라우저에서 링크를 열었을 때의 흐름을 더합니다(Google 로그인이 막힘). `install-nudge` 의 바깥 브라우저로 열기(`src/installEnv.js`)를 다시 쓰는 요구 · 시나리오 · 설계가 필요합니다.
4. **(B1-2)** 내용을 보낼 때 이어 받기(Range 206)와 inline 종류를 어디서 낼지 설계에 적습니다. `artifactFile` 내려받기 경로는 둘 다 하지 못합니다. 새 구현을 만들지 말고 `rangeOf` · `openOf` 를 늘리는 쪽으로 합니다.

## 사람에게 물을 것
1. **Process GPT 회사 주소에서 처음 오는 회사 밖 사람의 가입 길.** 이번 요청의 목적이 「플랫폼으로 끌어오기」인데, Google 로만 들어오게 하면 Google 계정이 없는 사람과 카톡 앱 안에서 연 사람이 빠집니다. 회사 주소에 Google 로그인이 꺼져 있으면 아무도 볼 수 없습니다.
   - (가) 이번에는 Google 로만 들어오게 하고, 앱 속 브라우저는 바깥 브라우저로 보냅니다. Process GPT 쪽은 바꾸지 않습니다. [design 의 제안]
   - (나) 링크로 온 사람에게는 메일 코드로 Process GPT 인증 계정을 만들게 합니다. Process GPT 의 가입 · 승인 규칙을 함께 바꿔야 합니다.
   - (다) 회사 주소에서는 이 기능을 끄고, 설치형에서만 엽니다.

   어느 쪽이든 「내 회사로 시작하기」에 넣을 운영 주소(`PRO_SHARE_LINK_START_URL`)도 정해야 합니다.

판정: 고칠 것 4 · 물을 것 1

<!-- spec-check · 2026-12-11 22:11 · 단계 all · 모델 opus · 265초 · docs=a7d4072910131b8f · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
