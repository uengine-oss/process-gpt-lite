# 이미지 PDF 읽기 · 오디오 받아쓰기 실패 — Claude Code 와 견주어 모자란 도구 · 스킬로 해결

## 요청

> 왜 ocr과 음성 딕테이션 둘다 실패할까... claude model 로는 충분히되는데... 하네스가 랭체인 deepagents 라 그런걸까 그냥 claude code 로는 잘 됐었는데.. 한번 비교해보고 어떤 툴, 스킬이 부족한건지... 가능한 스킬로 해결

- 받은 때: 2026-12-12 19:27 · 받은 곳: 대시보드 · 검토자
- 요청자 역할: PO(proposal 승인 없이 곧바로 구현)
- 유형: 결함 수정
- 고치는 change: lite/litellm-models-tool-server
- 같은 이슈: 같은 문제 다시 · 받아쓰기 도구로 고쳤던 녹음 받아쓰기 실패가 다시 남
- 첨부: [Screenshot_20261212_190737_Chrome.jpg](https://drive.google.com/file/d/1sircqSOAFqXlH08X009V2STZ3PHGQ3OW/view)
- 첨부: [Screenshot_20261212_190741_Chrome.jpg](https://drive.google.com/file/d/14DPxhrRWdOBup5lTFKCbubYBV5YR_5Y4/view)
- 첨부: [Screenshot_20261212_190746_Chrome.jpg](https://drive.google.com/file/d/1E89xZRGkRSPyJSJNHLfhlvEJc6mNU7JQ/view)

## 해석한 의도
휴대폰 캡처 셋: 프로젝트에서 「여기서 언급된 AI 광고 자판기 시스템을 설계해 봐」라고 하자, 에이전트가 계획 1단계(자료에서 내용 확인)를 못 했다며 멈췄다. 까닭 둘 — ① 슬라이드 PDF(13쪽)가 모두 이미지라 글을 꺼낼 수 없었고, 샌드박스 OCR 은 한국어를 못 읽어 결과가 깨졌다(「그림을 직접 보는 것도 이 환경에서는 안 돼요」). ② 오디오 오버뷰(m4a) 받아쓰기가 **http-401(인증 오류)** 로 두 번 실패했다. 사용자는 「claude 모델로는 충분히 되는데, 하네스가 랭체인 deepagents 라 그런 걸까 — claude code 로는 잘 됐었다. 비교해 보고 어떤 도구 · 스킬이 부족한지 찾아 가능한 스킬로 해결」을 원한다.

## Why
- 모델(Claude)은 그림을 직접 읽을 수 있는데, 하네스가 PDF 쪽을 그림으로 모델에 보여 주는 길이 없다.
- 받아쓰기는 지난 change `lite/litellm-models-tool-server`(LiteLLM 공통 받아쓰기 도구)로 고쳤던 문제가 다시 났다 — 같은 문제 재발.

## What Changes
- Claude Code 와 같은 조건(같은 PDF · 같은 m4a)으로 비교해, deepagents 하네스에 모자란 도구 · 스킬을 찾는다(보고서를 research/ 에).
- 이미지 PDF: 쪽을 그림으로 바꿔 **모델이 직접 보게** 하는 도구 · 스킬(멀티모달 입력), 샌드박스 OCR 은 쓰지 않거나 마지막 수단.
- 받아쓰기 401: 원인을 가린다(운영 받아쓰기 키 · 모델 설정인지, 도구가 쓰는 키 · 주소인지). 코드 원인이면 고치고, 운영 설정이면 바꿀 값을 보고한다(오케스트레이터가 운영에서 처리).
- 같은 두 자료로 회귀(실제 모델 평가는 오케스트레이터가 돌림).

## 범위 밖
- 하네스를 deepagents 에서 다른 것으로 바꾸기.

## 확인할 것 · 위임 판단
- 위임 판단: 고칠 곳이 deepagents 저장소면 그 저장소 작업 트리 · PR 로 하고 record.md 에 묶어 적는다.
