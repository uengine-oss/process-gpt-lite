# 기록 — template-folder-mark-missing

「폴더」 목록에서 템플릿 표시가 사라진 까닭과, 레인이 읽는 폴더를 「레인 템플릿」으로 보여 주고 소유자가 그 자리에서 지정하게 한 변경.

- PR: https://github.com/uengine-oss/process-gpt-lite/pull/225 (feat/template-folder-mark-missing, 병합 전 — 검수 대기)
- 요청: 2026-12-05 23:04 채팅 「그리고 템플릿폴더 구분은 왜 없어졌느냐?」(「폴더」 목록 사진). 자세한 내용은 `proposal.md`.

## 질문에 대한 답

- **지운 것이 아니라 처음부터 지정되지 않았다.**
  - 사진 속 두 폴더(「연구소 설계 리뷰」 · 「구축 · 유지보수 엔지니어링」)는 12-01 에 세 프로세스의 레인을 위해 만든 폴더 다섯 개 가운데 둘이다.
  - 그날 설정 스크립트는 `POST /folders` · 파일 올리기 · `PUT /ontology/processes/:proc/lanes` 만 불렀다. `PATCH /folders/:slug {template: true}`(「템플릿으로 지정」)는 부르지 않았다. 보고의 「템플릿 폴더 5개」는 레인의 템플릿 폴더라는 뜻이었다.
- 「템플릿」 표시 조건(폴더가 지정됐고 관리형)과 목록 API 는 11-27 템플릿 v0 이후 그대로다.
- 폴더 설정을 쓰는 곳(이름 · 설명 · 본문 색인 · git 정리 · 휴지통 · 되살리기 · 작업 폴더 · 내 PC 대화 · 레인 붙이기)은 모두 `template` 키를 남긴다. 시험 TM-I-01 이 단계마다 같은 지정 기록(누가 · 언제)을 확인한다.
- 레인 시트는 지정한 폴더만 고르게 하지만, 레인 API 는 관리자가 읽을 수 있는 관리형 폴더면 무엇이든 받는다(11-29 계약). 그래서 레인에는 「템플릿 폴더」로 들어가 있지만 목록은 모르는 상태가 생겼다.
- 운영 데이터로 확인할 읽기 전용 SQL 1개는 PR 밖에 두었다. 실행은 사용자 승인 뒤.

## 영상 (유튜브 일부 공개)

| 영상 | 링크 | 길이 |
|---|---|---|
| 데모(실제 화면) | https://youtu.be/P7lcSAexA6g | 2:11 |
| 구현 설명(아키텍처) | https://youtu.be/6MUr73C7XFI | 2:38 |

### 데모에서 보이는 것

- **「폴더」 목록**
  - 「제안서 템플릿」은 「템플릿」, 「설계 리뷰 양식」 · 「구축 점검표」는 「레인 템플릿」(테두리만), 「회의록 모음」은 표시 없음.
- **「레인 템플릿」 폴더 화면**
  - 「설계 리뷰 양식」을 열면 띠 「레인 템플릿 · 프로세스 레인이 이 폴더를 템플릿 폴더로 읽어요 — 「신규 요구 설계 검토」 구축 PM · 연구」.
  - 아직 지정 전이라 「템플릿으로 시작」이 없다는 안내와 「템플릿으로 지정」 단추.
- **지정**
  - 누르면 「템플릿」 띠, 「프로세스 레인도 템플릿 폴더로 읽어요 — …」 줄, 「템플릿으로 시작」이 보인다.
  - 목록으로 돌아가면 「설계 리뷰 양식」은 「템플릿」, 「구축 점검표」는 아직 「레인 템플릿」.
- **편집자 화면**
  - 서하린이 「구축 점검표」를 열면 같은 띠에 「아직 템플릿으로 지정되지 않았어요 — 지정은 폴더 소유자가 해요」, 단추 없음.
  - 녹화 중 편집자의 `PATCH {template: true}` 는 403.

### 무엇이 실제였나

- **실제:**
  - 이 브랜치의 Lite 서버 · 화면, 개발 DB
  - 폴더 만들기 · 파일 올리기 · 구성원 추가 · 레인 설정(`PUT …/lanes`) · 지정(`PATCH`) — 모두 실제 API
- **대역:**
  - 회사 지도(그래프) — 시험용 메모리 대역(`e2e/lib/fakeGraph.mjs`). 프로세스 이름 두 개를 넣어 두었다.
  - 모델 · 에이전트 · 맥락 라우터는 이 기능에 쓰이지 않아 닫힌 주소로 두었다.
- 사람 · 프로세스 · 폴더 이름은 지어낸 것이다.
- 녹화 도중 공용 개발 DB 가 「recovery mode」로 두 번 내려가, 소유자 부분과 편집자 부분을 따로 찍어 합쳤다(`lib/merge-part.mjs`). 소유자 부분의 webm 은 `ffmpeg -c copy` 로 다시 감쌌다.

## 시험 요약

자세한 것은 PR 본문 「시험」.

- 서버 단위 `server/test/templateMark.test.js` TM-U-01 · 02 · TM-I-01…03 — 5/5, i18n 사전 3/3
- 이 변경이 닿는 서버 단위 묶음 — 75 중 74. 실패 1(`folderFindOpen.test.js` FFO-L3, `Cannot find package 'cfb'`)은 공용 모듈 폴더에 그 패키지가 없어서다(이 변경과 무관).
- Playwright `e2e/tests/feature/template-mark.spec.js` F-TM-01…03 — 3/3
  - PC 1280 · 휴대폰 390 밝은 · 밤. 회사 지도는 메모리 대역, 모델은 쓰지 않았다.
  - 화면 증거: `openspec/specs/template-folders/e2e/results/tm01-*` · `tm02-*` · `tm03-*`
- 회귀 Playwright — `folder-trash.spec.js` 3/3, `template-folders.spec.js` F-TF-01 · 02 통과, F-TF-03 실패(바탕 4b2b54db 에서도 실패), 04~07 실행 안 됨(직렬)
- `openspec validate --strict` 통과, ADR 그림 `check_mermaid` 2/2

## 영상 원본 (작업 트리 밖, pgpt-pro/demo)

- 데모:
  - 녹화 스크립트 `demo/product/template-mark-demo-ko/record.mjs`
  - 대본 `sections.json` · `cut.json`, 메모 `NOTES.md`
- 설명:
  - 대본 `demo/explain/scripts/template-mark-ko.json`
  - 그림 `demo/explain/diagrams/template-mark-ko-*.html`(5장)
  - 메모 `demo/product/template-mark-explain-ko/NOTES.md`
- 장면 사진: `openspec/specs/template-folders/e2e/results/template-mark-demo-ko-frame-01…05.webp`(레인 템플릿 목록 · 띠 · 지정 뒤 · 목록 · 편집자 띠)
