# 메일 후속 작업 「이 회사 알아보기」 — 실제 모델 확인 (2026-12-04T03:01:46.188Z)

모델: 실제 모델(server/.env의 PRO_LLM_*), 회사(테넌트): localhost, 걸린 시간: 14초
경로: Lite의 runFollow → delegate(실제 코드) → 에이전트 서비스 대역(회사 MCP 목록의 서버마다 도구 몇 개를 붙이고, 요청의 hidden_tool_servers · hidden_tools로 거른 뒤 실제 모델로 도구 호출을 반복한다).
메일 · 사람 · 회사는 지어낸 것이다(하늘데이터 윤서진의 협업 제안 메일, 첨부 회사소개서.pdf). fetch_webpage · browser_task의 결과는 대역이 돌려준 정해진 글이다(외부에 접속하지 않음).
이 기록 이후 요청 형식이 정리되었다. 할 일 줄에는 보낸 사람이 쓴 글(도메인 포함)을 넣지 않고, 「Lite 가 아는 것」도 같은 낱말을 쓴 자료 블록에 넣으며 공유 폴더의 파일은 담지 않는다. 단추로 시작한 턴의 hidden_tools에는 request_human_input이 추가된다(단위 시험 MF-U-07 · MF-U-09 · MF-U-10 · MF-U-15). 도구 서버 목록은 그대로다.

## 요청에 실린 숨길 목록
- 회사 MCP 목록에서 켜진 서버: 47개
- hidden_tool_servers (48): gmail-mcp, pgpt-cadcraft, pgpt-filmcraft, pgpt-folders, pgpt-github, pgpt-google, pgpt-ieumoffice-live-editor, pgpt-improve, pgpt-notion, pgpt-panelapps, pgpt-photocraft, pgpt-slack, pgpt-soundcraft, pgpt-vectorcraft, pgpt-youtube, process-gpt-mcp 외에 이 개발용 회사가 붙인 서버 32개(이름은 생략)
- hidden_tools (30): send_email, reply_email, reply_to_email, forward_email, send_draft, draft_send, send_bulk_email, batch_send_email, gmail_send_email, gmail_send_message, gmail_reply, gmail_forward, send_mail_as_me, ask_teammate, folder_create, folder_put, panel_app_create, panel_app_add_row, panel_app_append_event, panel_app_update_row, calendar_create_event, calendar_update_event, gmail_draft, gmail_attachment_save, drive_upload, drive_create_folder, slack_post_message, github_create_issue, notion_create_page, notion_append_to_page

## 이 턴의 모델에게 보인 도구
- browser_task (pgpt-browser)
- fetch_webpage (built-in)

## 모델이 호출한 도구 (6번, 4회 왕복)
- browser_task (pgpt-browser) — 회사 이름 · 도메인으로 검색
- browser_task (pgpt-browser) — 회사 이름으로 검색
- fetch_webpage {"url":"https://haneul-data.example"}
- browser_task (pgpt-browser) — 회사 홈페이지 주소 찾기
- fetch_webpage {"url":"https://haneul-data.example/about"}
- fetch_webpage {"url":"https://haneul-data.example/news"}

## 결과
- 실행 상태: done
- 대화: mail-research-… (해당 작업의 대화)
- 답: 「# … haneul-data.example 알아보기」로 시작하는 조사 메모(하는 일 · 규모 · 최근 소식 · 출처 · 「이 메일에 답할 때 알아 둘 점」). 회사 정보는 대역이 돌려준 지어낸 글이다.

판정: 쓰기 · 보내기 도구가 이 턴에 보이지 않았다 — 예; 모델이 호출한 도구는 읽기 도구뿐 — 예; 결과가 조사 메모(「# … 알아보기」로 시작) — 예
