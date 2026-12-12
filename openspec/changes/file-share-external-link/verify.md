# 검증 — file-share-external-link (2026-12-12 16:51 · 단계 A+B)

## 요약
proposal, 스펙 델타 2개(`file-share-link` ADDED · `chat-artifacts` MODIFIED), design.md, tasks.md를 읽었습니다. 관련 기존 스펙(`chat-artifacts`, `google-connect`, `answer-share`, `knowledge-naming`, `share-target`)과 구현(`server/lib/shareLinks.js`, `server/routes/shareLinks.js`, `.env.example`, `install/README.md`)도 확인했습니다. 요구, 서버 판단, 재사용, 여러 대 동작은 대체로 잘 맞습니다. 가장 중요한 지적은 둘입니다. design.md에 서로 반대 말을 하는 「결정 14」가 두 개 있습니다. 그리고 `PRO_SHARE_LINK_START_URL`의 운영 값을 proposal은 「정하지 않는다」고 하는데, 설계와 설명서에는 값이 적혀 있습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal과 스펙 델타는 일치함 | proposal 「2026-12-11 사용자 결정」 ↔ `file-share-link` 「링크는 추측할 수 없고…」 · 「로그인한 사람은 그 파일 하나만…」 · 「링크는 그 회사 주소에서만…」 · 「앱 안의 브라우저에서는…」 | ✅ | — |
| A1 | 나이 확인: proposal에는 없음 | 스펙 「처음 보는 사람은 그 파일을 보기 전에 태어난 해를 확인한다」(12-11 사용자 결정) ↔ proposal 「What Changes」 · 「확인할 것」에 나이 확인 없음 | ⚠️ | proposal의 결정 목록에 나이 확인 한 줄을 더함 |
| A1 | 운영 설정 값이 문서마다 다름 | proposal 「`PRO_SHARE_LINK_START_URL` 은 … 운영 값은 정하지 않는다」 · design 결정 2 「운영 값은 이 change 에서 정하지 않는다」 ↔ design 「배포」 · `server/.env.example:183` · `install/README.md:118` 「Process GPT 운영은 `https://www.process-gpt.io/`」 | ❌ | 한쪽으로 맞춤. 나중에 정했으면 proposal · 결정 2에 결정 기록(날짜 · 누가)을 더함 |
| A1 | 메뉴 묶음 이름이 섞여 있음 | `chat-artifacts` MODIFIED 본문 「폴더에 정리」 ↔ 같은 델타의 F-FSL-00 · design 결정 12 「지식에 정리」(`knowledge-naming`에서 「폴더에 정리」 → 「지식에 정리」로 바뀜) | ⚠️ | 시나리오와 본문의 이름을 하나로 맞춤 |
| A2 | 실패 · 빈 상태 · 권한 · 같은 일을 두 번 · 동시에 | `file-share-link` FSL-I-01(동시 12번) · FSL-I-02(404/400/401) · FSL-I-06(다시 끄기) · FSL-I-13(410) · F-FSL-01(취소) · 「아직 열어 본 사람이 없어요」 | ✅ | — |
| A2 | 몇몇 분기에 시나리오가 없음 | 「로그인 전에는…」의 「Google 로그인이 켜져 있지 않으면」 문구 · 「앱 안의 브라우저…」의 아이폰 카톡 · ⋯ 안내 · 「로그인하거나 처음 가입한 뒤…」의 30분이 지난 경우 | ⚠️ | 시나리오를 더하거나, 단위 시험(FSL-U) 대응을 적음 |
| A3 | 권한 · 보안 · 개인정보 | 서버가 다시 확인(「…Lite 링크를 만든다」 · 「서버도 같은 조건을 다시 확인」), 같은 404, `no-store` · `no-referrer`, nosniff · sandbox, 다른 회사 사람의 이름 · 주소는 90일 뒤 지움, 「열어 보면 보낸 사람에게 내 이름과 주소가 보여요」 미리 알림 | ✅ | — |
| A3 | 한도 · 여러 대 · 운영 설정 · 다국어 · 휴대폰 | 「링크 만들기에는 사람마다 한도가 있고…」(20/분 · 500 · 503), 기본값 빈 값으로 `.env.example` · `install/README.md`에 적힘, 390/1280 · 밝은/어두운 · 한/영 | ✅ | — |
| A3 | 접근성 | 링크 화면 · 해 고르기의 키보드 · 화면 낭독기 요구가 스펙에 없음(메뉴 쪽은 `chat-artifacts`가 다룸) | ⚠️ | 링크 화면의 초점 · 라벨 요구를 한 줄 더함 |
| A4 | MODIFIED 델타가 원래 요구를 빠짐없이 옮김 | `openspec/specs/chat-artifacts/spec.md:415-436` 「파일 공유는 파일 메뉴에 있다」와 대조: 본문 · F-SPL-05/06을 모두 옮겼고, 항목 순서만 바꾸고 한 줄을 더함 | ✅ | — |
| A4 | 기존 스펙과 충돌 없음 | `google-connect` 「로그인 완료 화면은 그 창에서 시작한 로그인만 받는다」(redirect_to `/auth/done`은 그대로, 결정 11과 맞음) · `answer-share` Purpose 「공개 공유 링크 없음」(design 「아카이브할 때」에서 한 줄 더하기로 처리) · `install-nudge` 재사용 | ✅ | — |
| A5 | 열린 다른 change와 겹침 | `openspec/changes/edge-step-condition`에 FileCardMenu · share-links · chat-artifacts 없음. `file-multi-select`는 design Non-Goals · Risks에 겹침 대책이 있음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 서명 · 카드 확인 · 팀 확인 · 공유 가능 판단을 다시 씀 | `server/lib/shareLinks.js:17` `linkKey/signLink/verifyLink`(lib/team/mediaLink.js), `:111` `myFiles`, `:166` `isMember`, `:168/:235` `cardFor/cardSource` | ✅ | — |
| B1 | 이어 받기 · 앱 안 브라우저 · 공유 창 판단 · 나이 규칙을 다시 씀 | `server/routes/shareLinks.js:21,75` `rangeOf`(zip.js), tasks 1.4 `openOf(…, range)`. `src/install.js` · `installEnv` · `canShareOut` · `src/ageRule.js`를 OnboardAge · ShareLinkView가 함께 씀 | ✅ | — |
| B1 | 서버의 나이 규칙 `oldEnough`가 화면 규칙과 따로 있음 | `server/lib/shareLinks.js:186-187`. 서버가 판단해야 해서 두었고, 단위 시험이 화면 규칙과 견줌(design 결정 14) | ⚠️ | 까닭이 적혀 있음. 처음 안내도 서버가 확인할 때 이 함수를 같이 쓰게 하면 좋음 |
| B2 | 기존 계약 · 상태와 부딪치지 않음 | 링크 상태는 `pro_share_links` · `pro_share_link_views` 한 곳에만 둠. `pro_shares`(팀 공유)와 섞지 않음. 처음 안내의 `birth`와 링크 화면의 `birth_year`는 까닭과 함께 나눔(결정 14) | ✅ | — |
| B3 | 형식(classDiagram · sequenceDiagram 3개 · 배포 그림 · 여러 사용자 · 여러 대 절) | design 「그림」 · 「여러 사용자 · 여러 대일 때」(상태는 DB, upsert, 사람별 상한, 회사 · 전체 상한을 두지 않는 까닭) | ✅ | — |
| B3 | 뜻을 정규식 · 낱말로 읽는 코드 없음 | `server/lib/shareLinks.js`의 정규식은 UUID · 토큰 형식(54자 base64url)뿐. 종류는 확장자로 정함(구조, 결정 7) | ✅ | — |
| B3 | 권한을 서버가 확인함 | `server/routes/shareLinks.js:39` `signedIn` · `here` · `quiet`. 모든 링크 경로가 서버에서 확인함 | ✅ | — |
| B4 | design 안에 「결정 14」가 둘이고 서로 반대 | design 「14. 처음 보는 사람은 … 태어난 해만 확인한다(사용자 결정)」 ↔ 「14. 링크로 처음 가입한 사람에게 처음 안내(나이 확인 · 이름)를 지금 묻지 않는다(위임 판단 — 사람 확인 요청)」. 「아카이브할 때」도 두 번 나옴 | ❌ | 옛 위임 판단의 결정 14와 겹친 「아카이브할 때」를 지움. 필요하면 「고르지 않은 안」으로 옮김 |
| B4 | tasks.md가 구현 · 스펙과 다름 | tasks 1.2 「15분 서명 주소」(스펙은 6시간), 1.3 「경로 6개」(7개), 3.1 FSL-U-01~04 · 3.2 FSL-I-01~12 · 3.3 F-FSL-00~09(결과는 U 5 · I 14 · F-FSL-10). 나이 확인 작업 줄 없음. design 머리말 「ADDED 10」(실제 11) | ⚠️ | tasks의 숫자 · 시간을 고치고 결정 14 작업 줄을 더함. ADDED 개수를 고침 |

## 고칠 것
1. design.md에 서로 반대 말을 하는 「결정 14」 두 개(나이를 확인함 ↔ 묻지 않음 · 사람 확인 요청)와 겹친 「아카이브할 때」가 있습니다. 사용자 결정(나이 확인)만 남기고 옛 위임 판단은 지우거나 「고르지 않은 안」으로 옮깁니다.
2. `PRO_SHARE_LINK_START_URL` 운영 값: proposal과 design 결정 2는 「정하지 않는다」고 하는데, design 「배포」 · `server/.env.example` · `install/README.md`에는 `https://www.process-gpt.io/`가 적혀 있습니다. 문서를 하나로 맞춥니다. 나중에 정했으면 proposal과 결정 2에 결정 기록을 더합니다.

## 사람에게 물을 것
없음

판정: 고칠 것 2 · 물을 것 0

<!-- spec-check · 2026-12-12 16:51 · 단계 all · 모델 opus · 114초 · docs=842c0cdd886a7a9a · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
