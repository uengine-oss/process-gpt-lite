# Lite 건 이름도 같은 AI 이름 짓기 — 영문 정규식 바꾸기 없앰

## 요청

> > 프로세스 제목들이 뭔가 의미있는 이름들로 남아야 하는데, 그 인스턴스 네이밍 단계에서 이름을 정하는 방식을 한번 살펴보자. 지금처럼 uuid 는 의미로 구분이 안된다. 이름을 구분될 수 있는 명칭을 작명하는 AI 단계가 있어야 하는데. completion 이나 어딘가 그런게 있나?
> > (채팅 · 12-25 13:4x · 화면 기록 2026-12-25 오후 1.37.57 과 함께 — 보드 카드 · 업무 화면의 건 이름이 UUID 처럼 보여 서로 구분되지 않음)

- 받은 때: 2026-12-25 13:56 · 받은 곳: 채팅
- 요청자 역할: PO(proposal 승인 없이 곧바로 구현)
- 유형: 개선

## 해석한 의도

Lite 화면(보드 · 업무 화면 · 지도 건)의 건 이름도 같은 AI 이름 짓기 단계에서 나와야 한다. 한글 정규식 · 첫 짧은 값 고르기 같은 규칙으로 이름을 바꾸지 않는다.

## Why

12-25 조사: `server/lib/engine.js` 영문 모드가 `HANGUL` 정규식으로 한글 이름을 찾아 정의 이름 + 첫 짧은 폼 값으로 바꾼다(`englishName` · `keepEnglishName`) — 뜻을 규칙으로 판단하지 말 것([[no-regex-hardcode-use-skills]]) 위반. 지도 엔진은 `server/lib/ontology/mapengine.js` `instNameOf(proc.name, subject)` 로 따로 짓는다. 보드는 `server/lib/boards/work.js` 에서 `proc_inst_name || def.name || instId`.

## What Changes

- engine.js 영문 모드 이름 바꾸기를 completion 의 같은 이름 짓기 단계(언어 인자)로 바꾼다 — 정규식 · 첫 값 고르기를 지운다.
- 지도 엔진의 건 이름도 같은 단계(같은 프롬프트 계약)를 쓴다.
- 보드 · 업무 화면에서 이름이 아직 없으면 id 대신 「<프로세스 이름> · <시작 시각>」처럼 구분되는 자리 표시를 보이고, 이름이 생기면 바뀐다.
- completion/instance-semantic-naming 과 함께 간다.

## 범위 밖

- 운영 데이터 되채우기(completion change 에서 계획만).
