---
name: sample-drive
description: 샘플 드라이브 — 사람의 드라이브에서 파일을 찾고, 열어 읽고, 올리는 일. 드라이브의 표를 여는 샘플 시트(docs.suite.localhost)도 같은 서비스다. 사람이 샘플 드라이브에 올려 달라거나 파일을 찾아 달라고 할 때 쓴다.
metadata:
  runs_in: browser
  label: 샘플 드라이브
  start_url: http://drive.suite.localhost:{port}/
  hosts: drive.suite.localhost, docs.suite.localhost
  upload_folders: /folders/{id}
  upload_pickers: 파일 업로드
  sign_in: accounts.suite.localhost
---

# 샘플 드라이브에서 파일 찾기 · 올리기

## 로그인
- 로그인 화면이 나오면 sample-sign-in 스킬을 read_skill로 읽고 그대로 로그인한다.

## 올리기
- 왼쪽 위 「신규」를 누르고 「파일 업로드」를 고른다. 그 메뉴 항목의 번호를 attach_file의 i로 준다. 그냥 누르면 파일을 고르는 창만 열리고 파일은 들어가지 않는다.
- 사람이 폴더를 말했으면 그 폴더를 먼저 열고 올린다. 「업로드 완료」가 보일 때까지 기다린다.

## 시트로 바꾸기
- Excel 파일을 열고 「파일」 → 「샘플 시트로 저장」을 누르면 같은 내용의 샘플 시트가 새로 생긴다. 그 화면의 주소가 시트의 주소다.

## 공유
- 「공유」는 다른 사람에게 보내는 일이다. 사람의 말에 공유하라는 말과 받을 사람이 없으면 하지 않는다.
