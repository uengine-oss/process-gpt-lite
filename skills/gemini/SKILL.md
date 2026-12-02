---
name: gemini
description: Google Gemini(제미나이, 재미나이) 웹 — 사람의 Gemini 대화 기록에서 예전 대화 · Deep Research 보고서를 찾아 읽고, 보고서를 Google 문서로 내보내는 일. 사람이 제미나이에서 했던 조사나 대화를 찾아 달라고 할 때 브라우저에서 쓴다.
metadata:
  runs_in: browser
  label: Gemini
  start_url: https://gemini.google.com/app
  hosts: gemini.google.com
  sign_in: accounts.google.com
---

# Gemini에서 예전 대화 · 조사 보고서 찾기

이 사이트는 사람의 Google Gemini 웹(gemini.google.com)이다.

## 로그인
- 화면 오른쪽 위에 「로그인」 단추가 있으면 로그인되지 않은 것이다. 그 단추를 눌러 Google 로그인 화면으로 가고, google-sign-in 스킬을 read_skill로 읽어 그대로 로그인한다(저장된 로그인은 fill_secret, 2단계 인증은 사람에게).

## 예전 대화 찾기
- 왼쪽 칸에 최근 대화가 최신순으로 있다. 칸이 접혀 있으면 왼쪽 위 메뉴 단추를 눌러 편다. 제목으로 찾고, 없으면 왼쪽 칸의 「대화 검색」(또는 검색 아이콘)에 낱말을 넣는다.
- 사람이 말한 주제의 대화가 여럿이면 가장 최근 것을 연다. 무엇을 골랐는지 note로 남긴다.

## 조사 보고서(Deep Research)
- 보고서는 대화 오른쪽(또는 아래)의 문서 칸에 열린다. 본문은 페이지 글로 읽는다. 길면 화면을 내리며 끝까지 읽는다.
- 다른 곳(예: NotebookLM 소스)에 넣어야 하면 보고서의 「내보내기」 메뉴에서 「Docs로 내보내기」를 누른다. 새 Google 문서가 docs.google.com에서 열린다. 그 문서의 주소를 note로 남긴다. 내보내기가 없으면 보고서 본문을 페이지 글로 읽어 두고, 붙여 넣을 곳에 그 글을 넣는다.
