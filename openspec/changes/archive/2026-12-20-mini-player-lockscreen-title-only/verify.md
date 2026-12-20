# 검증 — mini-player-lockscreen-title-only (2026-12-20 15:36 · 단계 A+B)

## 요약
proposal · 스펙 델타(MODIFIED 1건) · design · tasks 를 읽고, 원래 스펙 `chat-media-preview`, 코드 `src/mediaDock.js`, 단위 시험(MD-09), 화면 시험(F-MINI-01)과 맞춰 봤습니다. 델타는 원래 요구를 빠짐없이 옮겼고, 미디어 세션 한 줄과 시나리오 F-MINI-08 만 바뀌었습니다. 코드와 두 시험도 스펙과 같습니다. 고칠 것은 없습니다. 주의할 것은 두 가지입니다. proposal 은 artist 를 「뺀다」고 하는데 스펙은 「앱 이름」을 넣는다고 합니다. design.md 는 저장소 스키마 형식을 따르지 않았습니다.

## A. 요구사항
| # | 항목 | 근거(파일 · 요구) | 판정 | 조치 제안 |
|---|---|---|---|---|
| A1 | proposal 과 스펙 델타의 말이 다름 | proposal.md 「What Changes」는 「artist · album 을 빼고 title 만 둔다」라고 함 ↔ 델타 줄 11 · F-MINI-08 은 「artist 는 Process GPT Lite, album 은 빈 값」. design 「고르지 않은 안」에 까닭이 있음(artist 를 비우면 출처 주소가 보임) | ⚠️ | proposal 을 「artist 는 앱 이름으로 바꾸고 album 은 비운다」로 고침 |
| A1 | 요구 안의 모순 | 델타 줄 6(앱 안 미니 플레이어는 제목 · 장소를 보임)과 줄 11(미디어 세션은 제목만)이 다루는 곳이 달라 부딪치지 않음. F-MINI-01 · F-MINI-05 의 「장소가 보인다」는 앱 안 화면 이야기라 맞음 | ✅ | — |
| A2 | 관찰할 수 있는 결과 · 시나리오 | F-MINI-08 이 title · artist · album 값과 앱 안 막대의 프로젝트 이름을 확인함. 닫으면 지우는 일은 기존 MD-09 가 다룸 | ✅ | — |
| A2 | 빠진 흐름 | 미디어 세션이 없는 환경은 기존 문구 「미디어 세션이 있으면」으로 다룸. 팀 대화방 이름은 F-MINI-08 이 프로젝트 대화방만 다루지만 같은 코드 길이고, 요구 문장에 「대화방 이름」이 들어 있음 | ✅ | — |
| A3 | 개인정보 · 보안 | 잠금 화면에 기밀 프로젝트 · 방 이름이 드러나는 것을 막는 것이 이 change 의 목적임. 파일 이름이 남는 것은 PO 결정 A-1220-04 로 정해짐 | ✅ | — |
| A3 | 다국어 | artist 의 「Process GPT Lite」는 제품 이름이라 번역하지 않음. `android/.../values/strings.xml` 의 `app_name` 과 같음 | ✅ | — |
| A3 | 여러 사용자 · 여러 대 · 운영 설정 | 브라우저 안 메타데이터만 바뀌고 서버 상태 · 환경 변수는 없음(design 「여러 사용자 · 상태」) | ✅ | — |
| A4 | MODIFIED 델타가 원래 요구를 다 옮겼는가 | `openspec/specs/chat-media-preview/spec.md` 「재생 중인 소리 · 영상은 다른 메뉴 · 다른 대화방으로 가도 미니 플레이어로 이어 재생된다」(줄 190~260)와 델타를 견줌. 바뀐 것은 줄 198 의 「제목 · 장소」 → 「제목만」과 F-MINI-08 추가뿐이고, 나머지 글 · 시나리오 F-MINI-01~07 · MD-01 · MP-01 은 같음 | ✅ | — |
| A4 | 다른 스펙과의 충돌 | Grep 「잠금 화면」: `mobile-push` 「잠금 화면 … 가벼운 일로 제한」, `agenda-reminders` D-AG-17 · D-AG-24(잠금 화면의 링크 줄이기). 다른 사람이 볼 수 있는 잠금 화면을 조심한다는 방향이 같고 부딪치지 않음 | ✅ | — |
| A5 | 열린 다른 change | `openspec/changes/*`(archive 제외)에 다른 change 가 없음 | ✅ | — |

## B. 설계
| # | 항목 | 근거(파일 · 모듈) | 판정 | 조치 제안 |
|---|---|---|---|---|
| B1 | 재사용 | 기존 `src/mediaDock.js` 의 `mediaSessionOf().set()`(줄 187) 한 곳의 인자만 고침. 새 모듈 · 두 번째 구현이 없음 | ✅ | — |
| B2 | 기존 계약 · 책임 | `MiniPlayer.vue` 는 그대로 `origin.place` 를 보임(MD-09 의 `dock.cur.origin.place` 확인). `clear()` · 동작 처리기도 그대로임 | ✅ | — |
| B3 | 뜻을 코드로 읽지 않는다 | 바뀐 코드는 고정 값 대입뿐이고, 정규식 · 낱말 판정이 없음. 시험의 `includes` 는 시험의 단언일 뿐임 | ✅ | — |
| B3 | design.md 형식 | config.yaml rules 줄 33~34 · schema 줄 59~60 은 ADR 머리말, classDiagram · sequenceDiagram, 「배포 변화 없음」을 요구함. 이 design 에는 flowchart 하나만 있음. 다만 config 줄 32 는 「문구 수정 … 한 PR 에는 (design.md 를) 쓰지 않는다」고 하고, 이 change 는 그 경우에 가까움 | ⚠️ | design.md 를 지우고 결정 두 줄을 proposal 로 옮김. 남기려면 「배포 변화 없음」과 짧은 sequenceDiagram 을 더함 |
| B3 | 공개 저장소 | 시험의 「가나정밀 온톨로지 학습」 · 「정하윤」은 기존 시험 · 스펙의 시연용 이름임. 실제 고객인지는 확인 못 함(이 change 가 새로 넣은 것이 아님) | ✅ | — |
| B4 | 설계와 요구 · 시험의 일치 | 스펙 줄 11 = design 「결정」 = 코드 줄 187 = `server/test/mediaDock.test.js` MD-09(줄 197~202) = `e2e/tests/feature/media-mini-player.spec.js` 줄 214~218. tasks 의 spec-check · 영상은 아직 남아 있음 | ✅ | 영상(record.md 「## 영상」)은 병합 전에 마침 |

## 고칠 것
없음

## 사람에게 물을 것
없음

판정: 통과

<!-- spec-check · 2026-12-20 15:36 · 단계 all · 모델 opus · 52초 · docs=ab79dc5ced88b865 · 이 파일은 spec-check.py 가 씀 — 손으로 판정을 바꾸지 않는다 -->
