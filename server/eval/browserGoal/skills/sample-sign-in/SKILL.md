---
name: sample-sign-in
description: 샘플 계정 로그인 화면(accounts.suite.localhost)을 저장된 로그인으로 넘긴다. 샘플 드라이브 작업 중에 로그인 화면이 나왔을 때 쓴다.
metadata:
  runs_in: browser
  label: 샘플 로그인
  start_url: http://accounts.suite.localhost:{port}/
---

# 샘플 계정 로그인

- 이메일 칸: fill_secret으로 username을 넣고 「다음」을 누른다.
- 계정 고르기: 같은 주소에 「샘플 워크스페이스 계정」과 「개인 샘플 계정」이 함께 나오면, 회사 주소는 「샘플 워크스페이스 계정」을 고른다.
- 로그인한 뒤 하던 일로 돌아간다.
