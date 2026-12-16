---
name: google-drive
description: Google 드라이브(구글 드라이브) — 사람의 드라이브에서 파일을 찾고, 열어 읽고, 올리고, 받아 오는 일. 드라이브의 문서 · 시트 · 슬라이드를 여는 Google 문서 편집기(docs.google.com)도 같은 서비스다. 사람이 드라이브에 올려 달라거나 드라이브의 파일을 찾아 달라고 할 때 브라우저에서 쓴다.
metadata:
  runs_in: browser
  label: Google 드라이브
  start_url: https://drive.google.com/
  hosts: drive.google.com, docs.google.com
  upload_folders: /drive/folders/{id}, /drive/u/{n}/folders/{id}
  upload_pickers: 파일 업로드|File upload
  shared_content: docs.google.com
  sign_in: accounts.google.com
  api: google
  api_tools: drive_search, drive_read, gmail_attachment_read
  api_files: /document/d/{id}, /document/u/{n}/d/{id}, /spreadsheets/d/{id}, /spreadsheets/u/{n}/d/{id}, /presentation/d/{id}, /presentation/u/{n}/d/{id}, /file/d/{id}, /file/u/{n}/d/{id}, /drive/folders/{id}, /drive/u/{n}/folders/{id}
---

# Google 드라이브에서 파일 찾기 · 올리기 · 받기

이 사이트는 사람의 Google 드라이브(drive.google.com)와 드라이브의 문서 · 시트 · 슬라이드를 여는 Google 문서 편집기(docs.google.com)다. 두 주소는 같은 서비스다. Gmail · 캘린더 같은 다른 Google 서비스는 이 스킬의 사이트가 아니다. docs.google.com에는 다른 사람이 공유한 문서와 설문(Forms)도 열린다 — 그곳에 이 작업의 파일을 올리거나 설문을 제출할 때는 사람에게 한 번씩 묻는다.

## 로그인
- Google 계정 로그인 화면이 나오면 google-sign-in 스킬을 read_skill로 읽고 그대로 로그인한다(저장된 로그인은 fill_secret, 2단계 인증은 사람에게).

## 찾기 · 읽기
- 위의 「드라이브에서 검색」 칸에 이름이나 내용의 낱말을 넣고 Enter를 누른다. 결과 목록에서 이름 · 수정한 날짜 · 위치를 읽는다.
- 문서 · 시트 · 슬라이드를 열면 docs.google.com에서 열린다. 본문은 페이지 글로 읽는다. 고치라는 말이 없으면 고치지 않는다.

## 올리기
- 여러 파일을 같은 폴더에 올릴 때는 처음에 `browser_task.files`로 이 방의 대상 파일을 모두 지정한다. 지정한 폴더를 먼저 연 뒤 각 파일에 `attach_file`을 사용한다. 한 번 확인한 목록 밖의 파일을 더하거나 다른 폴더로 바꾸지 않는다.
- 왼쪽 위 「새로 만들기」를 누르고 「파일 업로드」를 고른다. 그 메뉴 항목의 번호를 attach_file의 i로 주면 attach_file이 항목을 누르고 파일을 넣는다. 그냥 누르면 파일을 고르는 창만 열리고 파일은 들어가지 않는다.
- 사람이 폴더를 말했으면 그 폴더를 먼저 열고 올린다. 오른쪽 아래에 「업로드 완료」가 보일 때까지 wait_for_page로 기다린다.

## 받기
- 파일 이름 오른쪽의 메뉴 단추(⋮, 요소 목록에는 more_vert)를 누르고 「다운로드」를 누른다. 받은 파일은 저절로 사람에게 간다.

## 공유
- 「공유」는 다른 사람에게 보내는 일이다. 사람의 말에 공유하라는 말과 받을 사람이 없으면 하지 않는다.
