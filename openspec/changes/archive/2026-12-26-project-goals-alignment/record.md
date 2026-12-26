# 기록 — project-goals-alignment

## 요청 · 첨부

- 2026-12-26 08:38 PO 화면 녹화(08:32, 프로젝트 화면을 보며 말로) — 받아쓰기와 해석은 proposal.md. 녹화의 프로젝트 · 고객 · 사람 이름은 저장소에 옮기지 않음.

## 결정 · 번호

- 갈래 A(곧바로 구현 · 스펙 · 설계는 구현 뒤 역으로). PO 요청이라 proposal 승인 없음.
- 순서는 PO 가 정함: 조사 → 화면 견본 → 구현.
- 가지는 origin/main 8da7a7fb 에서 갈라짐.

## 결정

- 2026-12-26 PO 「추천안으로 가자」: 고를 것 1 = 원칙 · 마일스톤 · 목표를 한 번에. 고를 것 5 = `pro_projects` 를 새로 두고 `pro_threads` 와 같은 id 로 1:1(「일종의 다형성」 — 상위 · 하위 타입). 2 · 3 · 4 · 6 · 7 은 추천안.
- 메시지가 지워지면 근거의 인용도 함께 지운다.
- 바깥 스킬 찾기의 기본은 GitHub 검색만. skillsmp 는 약관을 확인하지 못해 회사가 켤 때만.
- 설계: `data-model.md`.

## 조사

- `research/00-conclusion.md` 가 결론, 01~04 가 자세한 내용.
- 「스킬 디렉터리 · 스킬을 위한 스킬」을 다룬 앞선 조사 문서는 찾지 못함. 닿아 있는 것은 `find-skills` 스킬과 archive 의 스킬 change 들(03 끝).
- 확인하지 못한 것: Essence 규격 PDF 직접 대조, 바깥 디렉터리 이용 약관, 보안 보고의 수치.

## 화면 견본

지어낸 예시 데이터(가나정밀 · 스마트 공장 견적 자동화 시범)로 실제 앱의 모양에 맞춰 그린 버리는 화면. 저장소에 넣지 않음. 드라이브 폴더: https://drive.google.com/drive/folders/1EGhvexfzQMRxeM5k67EngS1FBdkle0X5

| 견본 | 패널 PC · 휴대폰 | 펼친 화면 PC · 휴대폰 | 멈춘 줄 · 스킬 추천 PC · 휴대폰 | 시작 인터뷰 PC · 휴대폰 |
|---|---|---|---|---|
| A 주판 | [PC](https://drive.google.com/file/d/1BU-b_iHoq4VAlxHJl022XAEx1FGfOffv/view) · [휴대폰](https://drive.google.com/file/d/12ldRmHgBP65Mz-6E5sG_S6vlhBZR_iwO/view) | [PC](https://drive.google.com/file/d/1HlhMp_OGzuXQ-hQZElqQrRmvB-gMoM00/view) · [휴대폰](https://drive.google.com/file/d/1-gJC_OLkMVg1UCKmT1u967gXXcR7XtRR/view) | [PC](https://drive.google.com/file/d/1dklhPgN3UdXQeNk39nFsvjdXB87ceBCy/view) · [휴대폰](https://drive.google.com/file/d/1ca9uc8K5gUjUFfElflE0glueMDxXrCI5/view) | [PC](https://drive.google.com/file/d/149CyvYGPaJ19SWCc4EBhsuwzYNSgkZMi/view) · [휴대폰](https://drive.google.com/file/d/134MDPW7GIlXX1-bTYPeRfX-rCJxjIitF/view) |
| B 목표 카드 | [PC](https://drive.google.com/file/d/1pD3PznLH9ZyPbZNGVfGj3ND_cFZWrnXA/view) · [휴대폰](https://drive.google.com/file/d/1N1pAMDdJmp8UMIZGzWNgCGdmD7QAqh_A/view) | [PC](https://drive.google.com/file/d/1XjibuAdDmfV-sMBIv3SCddw2dBO9Gv-c/view) · [휴대폰](https://drive.google.com/file/d/1hzJ_s6dyO1s_65-AHQozaFnSzvH9u9D7/view) | [PC](https://drive.google.com/file/d/1hTs3Li7DLOcHJUyxx90drGvQHIFSX9yp/view) · [휴대폰](https://drive.google.com/file/d/1g9CpkwXa0B3CPSkSfCXaCpbpxN3JZR6A/view) | [PC](https://drive.google.com/file/d/1BA6bBmHMnbLcT-igV5GekQdTOseiNWVs/view) · [휴대폰](https://drive.google.com/file/d/1fYoc4TnVgxFwBVFu_7dLeFdNeNJVqvag/view) |
| C 마일스톤 맞춤 | [PC](https://drive.google.com/file/d/1Yd_p6K03KgsJiGnMclV9LUwi2Q1hMw5D/view) · [휴대폰](https://drive.google.com/file/d/1m9F33x59X-Loi0cxigN4rdlV0sPRzgRV/view) | [PC](https://drive.google.com/file/d/1THVxpuytc6E9UFtVjbqkbYGUuE_QEUJY/view) · [휴대폰](https://drive.google.com/file/d/1D_Ffcg2zwPNbr0ue6jI3bUpPwvTlR1AD/view) | [PC](https://drive.google.com/file/d/1u6pWoB7JVvcCLcnWGBCy88WwuVb_MBMY/view) · [휴대폰](https://drive.google.com/file/d/1r3Y0ECb_Y1HMu21JLTrFsu5shYGjCDDJ/view) | [PC](https://drive.google.com/file/d/1gvit_oSoPKiZjWL4ClqvJcxXKd8LXOhY/view) · [휴대폰](https://drive.google.com/file/d/1Ik7zoEefZyy49WgbYBPAAQhIWjQvn6di/view) |

- 추천: **섞은 안** — 패널은 C 의 「다음 마일스톤까지 갖춤 · 남음 · 멈춤」 요약, 펼친 화면은 A 의 주판 + 누른 줄의 체크 포인트와 근거, 그 아래 목표 · KPI 목록, 인터뷰는 A 의 짧은 시트. 까닭: 패널에 일곱 줄을 다 놓으면 산출물이 밀리고(A), 목표 카드만 두면 목표에 안 달린 줄이 사라지며(B), 표 전체는 휴대폰에서 빽빽하다(C).
- PO 답을 기다리지 않고 이 안으로 구현을 시작함. 방향이 바뀌면 고침.
- 검증 · 2026-12-26 10:52 · 단계 A+B · 고칠 것 5 · 물을 것 1 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)

## 영상

- 데모(3:59): https://youtu.be/ee_erfDbVP0 — 저장을 테이블로 바꾼 뒤 다시 찍음. 실제 Lite 화면(PC · 휴대폰)을 자기 스택과 버리는 시험 DB 로 녹화. 모델의 답 · 판정 · 에이전트의 답 · 바깥 스킬 목록 · GitHub 저장소는 대역, 「몇 주가 지난 상태」는 시험 DB 에 넣은 자료. 이전 버전: https://youtu.be/zJeItGHzFCI
- 구현 설명(2:38): https://youtu.be/ZZU9VpLGONk — 문제 · 모델 · 저장 구조를 바꾼 까닭 · 단계 계산 · 옮기기 · 바깥 스킬 안전 순서 · 정한 것 · 시험 결과. 실제 모델 · 실제 바깥 목록 · 운영 데이터 옮기기 · 옛 서버와 새 서버가 함께 도는 동안은 시험하지 않았다고 밝힘. 이전 버전: https://youtu.be/LE8P9i-7Eq4
- 화면 시험 사진: `openspec/specs/project-goals/e2e/results/` (F-PGO-01~15, 15/15 통과 때의 것 — 영상 때 다시 돌리지 않음)
- 제작 파일 삭제 · 2026-12-26 11:26 · 9곳 · 196MB
- 제작 파일 삭제 · 2026-12-26 16:13 · 9곳 · 276MB

## 피드백

- 2026-12-26T11:27:36+09:00 — 기존의 프로젝트에 대한 메타정보를 테이블에 구조화하지 않고, 그냥 채팅 메시지내의 content.milestone 등으로 저장하고 있다고??? 그러면 안되고 정규화해서 project 에 대한 메타정보를 essence 의 메타모델을 참고하여 구조화하여 저장해야 한다. 그 설계안을 먼저 보여달라.

## 저장 구조 설계안(12-26 피드백의 답)

- PO: 메시지의 content 에 넣는 방식은 안 됨, 정규화해 Essence 메타모델을 참고한 구조로, 설계안 먼저.
- `data-model.md` 에 지금 저장 방식(파일:줄), 테이블 설계, 이관, 고를 것 7개를 적음. 승인 전에는 구현하지 않음.
- 그때까지 검수 요청과 영상은 멈춤. 올린 두 편은 옛 저장 구조를 설명하므로 다시 찍을 것.
- 12-26 10:52~11:13 Docker 멈춤 뒤 단위 · DB 시험을 다시 돌려 확인함.

## 저장 구현

- 2026-12-26 커밋 3c3ef4a7(바탕) · 3b90482f(읽기 · 쓰기 옮김). 설계와 달라진 곳은 `data-model.md` 11절.
- 옮긴 것: 원칙 · 마일스톤 · 목표와 그 바뀐 기록 → `pro_projects` 와 `pro_project_*`. 줄 · 단계의 이름 → `pro_methods` · `pro_alpha_defs` · `pro_alpha_state_defs`. 방의 칩에는 바뀐 기록의 번호만.
- 스크립트 10개(`server/scripts/project-*.mjs`): 심기 1 · 회사 정하기 2 · 옮기기 2 · 점검 1 · 내보내기 2 · 옛 행 지우기 2. 모두 사람이 돌린다. 하는 일과 차례는 `data-model.md` 7절.
- 시험한 곳: 따로 띄운 버리는 Postgres(compose 프로젝트 `goals-test-pg`). 로컬 공용 Supabase 에는 SQL 도 옮기기도 적용하지 않았다.
- 시험한 것(구현한 쪽의 기록): PST-I-01~10 · PST-U-01~05, PNS-I-01~09, MSS-I-01~09, PGS-I-01~12 · PGS-U-01, F-PGO-01~14. 이 문서를 맞추면서 다시 돌리지는 않았다.
- 그 DB 에서 이 change 앞의 코드로도 실패하던 시험(구현한 쪽의 기록): RV-I-11, R2-I-03, TP-I-12 · 16, AG-I-10 · 11 · 12, PM-I-23, PP-I-04 · 08 · 10 · 24 · 26 · 30 · 31. SH-I-02 는 가끔 실패한다.
- 원칙 시험(`projectPlan.integration`)의 가장 새 기록(12-26 14:56)에서는 끝난 29개 가운데 PP-I-04 만 실패했고 PP-I-08 · 10 · 24 · 26 은 통과했다. 그 기록은 끝까지 가지 않았다. PP-I-30 · 31 의 결과가 없으므로 다시 돌려야 한다.
- 시험하지 못한 것: 실제 모델 · 실제 바깥 디렉터리, 운영 데이터의 옮기기(걸리는 시간 · 회사를 정하지 못하는 프로젝트의 수), 운영에서 옛 서버와 새 서버가 함께 도는 동안.
- 검증 · 2026-12-26 15:28 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-26 15:32 · 단계 A+B · 고칠 것 1 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-26 15:38 · 단계 A+B · 고칠 것 2 · 물을 것 0 → 곧바로 구현하는 change — 계획 검토 없이: 고칠 것은 구현자가 고치고, 물을 것은 오케스트레이터가 사용자에게 (verify.md)
- 검증 · 2026-12-26 15:40 · 단계 A+B · 통과 (verify.md)

## 검수 때 알아 둘 것

- 영상을 찍다 본 것(고치지 않음):
  - 원칙에 「정한 것」만 있고 목적이 비면 패널 카드가 「아직 비어 있어요」라고 한다(`src/components/ArtifactStack.vue:298` — 전부터 있던 글).
  - 모델이 빈 답을 냈는데 바뀐 기록에 「프로젝트 원칙을 채웠어요」가 남는다(`server/lib/projectNote.js:559`).
  - 직접 체크했다가 되돌리면 그 줄의 「멈춤」이 풀린다(7일을 다시 센다). 풀리지 않게 할지는 PO 가 정할 것.
- 데모의 프로젝트 · 첫 메시지 셋 · 마일스톤 둘 · 구성원은 시험 DB 에 바로 넣은 것이다(영상에서 말하지 않음). 모델의 답과 바깥 스킬 목록은 대역이다.
- 시험하지 못한 것: 실제 모델, 실제 바깥 디렉터리(GitHub 검색), 운영 데이터 이관, 옛 서버와 새 서버가 함께 도는 동안.
- `projectPlan.integration` 은 37 통과 · 1 시간 초과(PP-I-04 — 갈라진 커밋에서도 실패).
- 로컬 공용 Supabase 에는 096 을 적용하지 않았다. 시험은 따로 띄운 Postgres 에서 했다. 병합 뒤 공용 로컬 DB 에도 096 과 옮기기 차례가 필요하다(`install/README.md` 「업그레이드 뒤 한 번」).
- 운영: `deploy.json` 은 SQL 096 과 확인 질의만 싣는다(보드가 아는 칸). 그 뒤의 차례(기본판 심기 → 프로젝트 행 채우기 → 회사 미정 목록 → 원칙 · 마일스톤 옮기기)는 저절로 돌지 않으니 `install/README.md` 「업그레이드 뒤 한 번」대로 사람이 돌린다. 돌리기 전에는 기존 프로젝트가 읽기 전용이다.
- 화면 구현 중 `scripts/i18n-check.mjs` 가 :8787 로 로그인 요청을 한 번 보냈다(404, 만든 것 없음).

- 12-26 Accept 뒤 고침: 확인 질의(`server/sql/verify/096_project_goals.sql`)가 끝에 개수 표를 돌려줘 배포 도구가 통과로 보지 못했다(운영에 096 은 적용됐고 검사 자체는 통과). 끝의 select 를 빼고, 그 개수는 `project-orphans.mjs` 가 직접 센다. 096 본문은 그대로다. 시험용 DB: 확인 질의 결과 행 없음 · PST-I 10/10 · PST-U 5/5 · 점검 스크립트는 채우기 전 끝값 1(행 없는 방 3) → 채운 뒤 0(만듦 2 · 회사 미정 1).

## 검수 요청

- 검수 요청 · 2026-12-26 16:15

## 승인 요청

- 2026-12-26T17:16:45+09:00 · A-1226-02 · 승인 · PO · 검토자 · 프로젝트 목표(#334) 병합 직후 운영 자료 옮기기
