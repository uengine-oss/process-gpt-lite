## Why

에이전트가 시작한 브라우저 작업은 사람의 말이 가리키는 사이트에서만 그 사람의 계정으로 일한다. 그런데 서비스 하나가 여러 호스트를 쓰고(YouTube의 `youtube.com` · `studio.youtube.com`, 드라이브의 `drive.google.com` · `docs.google.com`), 한 회사의 여러 서비스는 같은 상위 도메인을 쓴다(`mail.google.com` · `drive.google.com`). 사용자가 2026-12-02에 둘을 어떻게 구분할지 물었고, 브라우저 스킬에 그 관계를 두는 안을 골랐다.

## What Changes

- 같은 서비스의 범위는 브라우저 스킬의 `metadata.hosts`가 정한다. YouTube 스튜디오 · Google 드라이브 · Gemini 스킬을 추가했다(로그인 호스트 `accounts.google.com`, 사이트 이용 요령).
- 스킬이 없으면 사이트 읽기가 실제 작업이 이루어지는 호스트를 답하고, 여러 서비스가 함께 쓰는 상위 도메인은 답하지 않는다.
- 다른 사람의 문서가 열리는 호스트는 스킬의 `shared_content`로 명시하고, 그곳에는 파일을 하나씩 카드를 거쳐 올린다.
- 방 규칙이 적용된 턴에서는 링크와 그 링크가 속한 서비스(하위 호스트 포함)를 이번 말의 사이트에서 뺀다.

## Capabilities

### New Capabilities
- 없음

### Modified Capabilities
- `agent-browser`: 「에이전트가 시작한 작업은 사람이 말한 사이트를 정해 둔다」에 시나리오 「같은 서비스의 다른 호스트」 · 「같은 회사의 다른 서비스」를 추가했다. 스펙은 PR #195에서 main 스펙에 직접 반영했다.

## Impact

- 저장소의 `skills/`에 브라우저 스킬 셋, 사이트 읽기 질문 한 줄, 스킬 호스트 시험.
- 운영: 서버 이미지만 바뀐다.
