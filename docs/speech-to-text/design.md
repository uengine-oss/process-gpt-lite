# 받아쓰기(음성 → 글) — 설계 노트

스펙 `openspec/specs/speech-to-text` · `openspec/specs/turn-plan` · `openspec/specs/agent-tools` · ADR `openspec/changes/archive/2026-12-03-litellm-models-tool-server/design.md` · 서버 `server/mcp/models.js` · `server/lib/speechFile.js` · `server/lib/meetings/transcribe.js`

이 노트에는 날짜별로 바뀐 내용을 적는다.

## 2026-12-03 채팅 에이전트의 받아쓰기 — LiteLLM 모델 공통 도구 서버 `pgpt-models`

작업 M-1203-05.

### 무엇이 있었나
운영 환경에서 사람이 채팅에 짧은 통화 녹음을 붙이고 받아써 달라고 했다. 20분이 지나도 진행 화면은 1단계 「녹음 파일 열기」에 머물렀다. 「한 일」에는 「실행하는 중 ×11」과 「실행하는 중 · <프로젝트>.supabase.co」가 있었다. 「메모」에는 영어로 「Model still downloading probably.」 · 「The model downloaded but the process seems to have died. Rerunning.」이 남았다.

코드에서 확인한 원인은 다음과 같다.
- 채팅 첨부는 `files` 버킷(`pgpt-pro/<사람>/att/<id>.<확장자>`, 공개 주소)에 저장된다. 에이전트(deepagents)에게는 메시지 끝의 「(첨부 파일: 이름 — 주소)」와 요청의 `files`로 전달된다(`lib/attachments.js` `attachmentHint` · `chatFiles`). 소리 파일은 memento가 색인하지 않으므로 주소만 전달된다. 운영 환경에서는 작업 공간이 다른 파드에 있어 경로(`/workspace/uploads/…`)가 붙지 않는다.
- 에이전트가 쓸 수 있는 도구 가운데 받아쓰기 도구는 없었다. 그래서 샌드박스에서 그 주소의 파일을 내려받고(그래서 「한 일」에 저장소 호스트가 보였다) 음성 모델을 설치했다.
- 서버는 회의에서 LiteLLM의 받아쓰기(`gpt-4o-mini-transcribe` → `whisper-1`)를 이미 쓰고 있었다(`lib/meetings/transcribe.js`). 하지만 이것은 화면 API였고, 에이전트에게는 열려 있지 않았다.
- 메모가 영어였던 까닭: 한국어 화면에서 사람의 메시지에 말이 있으면 언어 지시를 붙이지 않는다(`lib/lang.js` `langInstruction`). 그래서 도구 호출 사이의 글은 모델이 영어로 썼다.

### 바꾼 것
- **도구 서버**: 처음에는 공유 폴더 서버(`pgpt-folders`)에 도구를 넣었다. 그 뒤 사용자가 다음과 같이 결정했다: 「우리 라이트 LLM 쪽에서 전체적으로 에이전트들한테 그런 모델들을 공급해주는 [인터페이스가] SDK 에 없어」 → 「LiteLLM 모델 공통 도구」. 그래서 새 기본 도구 서버 `pgpt-models`(`/mcp/models`)를 만들었다. 모델 종류마다 표에 한 줄(종류 · LiteLLM 경로 · 기존 설정 이름 · 준비 여부 · 도구 · 실행)을 둔다. 지금은 받아쓰기 `transcribe_audio` 한 줄이며, 음성 만들기 · 임베딩 · 이미지 생성도 같은 자리에 더한다. `server/mcp/toolServers.js`의 목록에 넣었으므로 허브 묶음, `/api/config`의 `agentTools.models`, 운영 점검 D-AT-models가 함께 참조한다. Docker 설치판에는 `install/db/seed.sql`에 한 줄을 더했다.
- **읽는 것(사람으로서)**: 도구를 호출할 때 사람의 토큰(`Bearer {{user_jwt}}`)으로 누구인지 확인한다. 주소는 이 배포 저장소의 객체로만 해석한다(`privateStore.objectOfUrl` — 서버의 주소와 office host가 내주는 주소). 그 사람의 것(`files`의 `pgpt-pro/<그 사람>/…`, 비공개 버킷의 `mail/<회사>/<그 사람>/…`)만 서버가 직접 읽는다. 주소 자체로는 요청하지 않는다(SSRF 없음). 작업 공간 경로 `/workspace/uploads/<그 사람>/<업로드>/<이름>`은 그 첨부의 저장소 사본으로 읽는다. 이 컴퓨터에 작업 공간이 있으면 링크를 따라간 실제 위치가 그 사람의 uploads 안에 있을 때만 읽는다. 공유 폴더 파일은 폴더 서버와 같은 규칙(구성원 · 참조 자리)으로 읽는다(`mcp/folders.js readFolderFile`, `folder_read`와 공유).
- **형식 · 크기 · 시간**(`lib/speechFile.js`): 형식은 파일 내용으로 알아본다(`lib/fileSniff.js speechFormat` — 기존 서명에 AMR · MPEG-PS를 더함). ffmpeg가 있으면 소리만 16kHz 모노 WAV로 바꿔 10분(19MB)씩 나누고, 두 조각씩 받아쓴 뒤 `[분:초]`로 잇는다. 운영 서버 이미지(`install/docker/pgpt.Dockerfile`)에도 ffmpeg가 있다(2026-12-26, change company-process-examples). ffmpeg가 없는 설치에서는 지원하는 형식이고 25MB 이하이면 그대로 보내고, 아니면 까닭과 나누는 방법을 알려 준다. 호출 전체는 240초(에이전트의 MCP 읽기 시간 300초 안), 한 번의 시도는 120초까지이다. 끝내지 못한 구간은 `missing`으로 알린다.
- **받아쓰기 모듈 일반화**(`lib/meetings/transcribe.js`): 형식(`ext` → `speech.<ext>`), 시도 시간(`timeoutMs`), 호출 마감 시각(`deadline` — 지나면 대체 모델을 부르지 않음)을 받는다. 실패에는 코드(`code` · `firstCode`)를 붙이고, 길이(`usage.seconds`)가 오면 돌려준다. 회의 · 입력창 받아쓰기는 이 값을 주지 않으므로 전과 같다.
- **에이전트 안내**(`lib/agent.js`): 첨부 가운데 종류가 `audio/*` · `video/*`인 것이 있으면 메시지에 「녹음 · 영상 첨부 — 「이름」 file: "<주소>"…」 한 줄을 붙인다. 브라우저가 종류를 주지 않았거나 다른 종류를 주었으면, 올릴 때(`saveAttachment`) 파일 내용으로 확인한 종류를 쓴다. 사람이 쓴 말의 뜻은 읽지 않는다.
- **진행 메모의 언어**(`lib/turnPlan.js notesInstruction`): 한국어 화면에서는 사람의 주 언어(`lib/mainLang.js`)를 밝혀, 메모도 답과 같은 언어로 쓰라는 지시를 그 언어로 붙인다(한국어는 한국어로, 다른 언어는 언어 이름을 밝힌 영어로). 영어 화면에서는 기존 영어 지시가 진행 메모를 다룬다. 쓴 뒤 번역하지 않는다.
- **「한 일」의 저장소 주소**(`lib/workTrail.js` · `lib/agent.js storageNamer`): 도구 입력의 주소가 이 배포 저장소의 객체이면 호스트 대신 파일 이름(이 턴의 첨부면 첨부 이름)이 보인다. 단계 이름 「녹음 받아쓰는 중」을 더했다.

### 검토 반영 (같은 날) — 도구가 연결되어 있을 때만 그 도구를 가리킨다
Lite는 운영 공통 MCP 목록에 `pgpt-models` 줄이 들어가기 전에 나올 수 있고, 회사가 그 이름의 도구를 꺼 둘 수도 있다. 그동안 녹음 줄이 늘 `transcribe_audio`를 가리키면, 에이전트는 없는 도구를 쓰라는 안내를 받는다. 그래서 녹음 · 영상 첨부가 있는 턴에서는 먼저 그 턴의 회사(`config.tenantId` — 턴마다 해당 회사의 값)에 `pgpt-models`가 연결되어 있는지 확인한다(`lib/agentTools.js toolState` — `/api/config`의 `agentTools.models`와 같은 기준으로 판단, 회사마다 1분 동안 기억). 2초 안에 답이 없거나 오류가 나면 연결되어 있지 않은 것으로 본다. 연결되어 있지 않으면 녹음 줄은 받아쓰기 도구가 아직 연결되어 있지 않다고 알린다. 샌드박스에 모델을 설치하지 말고, 사람에게 바로 알리며, 입력창의 마이크로 말해 받아쓰는 방법과 관리자에게 연결을 요청하는 방법을 안내하라고 한다. 주소와 도구 이름은 적지 않는다. 시험: TA-U-13(두 경우의 문구) · TA-U-14(참 · 거짓 · 오류 · 시간 초과), TA-I-04(실제 턴 · 실제 판단 — 공통 목록에 없을 때). F-TA의 스택은 가짜 deepagents의 공통 목록에 `pgpt-models`를 두고 허브를 없애, `/api/config`가 `agentTools.models: true`라고 답하는지도 함께 확인한다.

### 검토 반영 (같은 날) — 독립 보안 검토
- **사진이 영상으로 처리되던 문제(MEDIUM)**: `ftyp` 상자로 시작하는 파일은 모두 mp4로 보았다. 그래서 휴대폰의 HEIC · HEIF · AVIF 사진이 `video/mp4`로 저장되고, 화면에서는 영상으로 표시되었으며, 에이전트는 받아쓰라는 안내를 받았다. 이제 브랜드(주 브랜드, 주 브랜드가 `mif1` · `msf1`이면 호환 브랜드)로 사진을 구분한다(`fileSniff.js` — heic · heif · avif, 카메라 원본 CR3는 어느 것에도 해당하지 않음). 올린 파일의 종류는 브라우저가 종류를 주지 않았을 때(없음 · `application/octet-stream`)만 파일 내용에 따라 바꾼다(`attachments.js attachmentType`). 시험 TA-U-01.
- **크기 · 시간 · 동시 호출(MEDIUM)**: 크기를 먼저 확인한다 — 저장소는 메타데이터(`storage.info`), 공유 폴더는 `git cat-file -s`(`folders/service.js blobSize`), 작업 공간은 `stat`. ffmpeg가 없으면 한도는 25MB이다(서비스가 받는 전체 크기). 호출 제한 시간(240초)은 도구가 호출된 때부터 센다. 내려받기에는 남은 시간의 절반이 지나면 중단하는 신호를 준다. 한 사람당 2개 · 서버 하나당 6개까지만 동시에 실행하고, 한도를 넘으면 바로 `busy`(429)로 답한다. 파드가 여러 개면 파드마다 센다. 시험 TA-U-15 · 16, TA-M-04.
- **ffmpeg(LOW)**: 확인한 형식의 디먹서(`-f`), 로컬 파일만(`-protocol_whitelist file`), 처음 2시간만(`-t`, `PRO_TRANSCRIBE_FILE_MAX_S`) — 넘으면 `truncated`. 임시 폴더는 작업이 끝나면 지운다(남은 것은 `pro-speech-` 정리). 시험 TA-U-17.
- **세 갈래 안내(LOW)**: 점검이 느리거나 실패하면 「연결되어 있지 않다」고 하던 것을 「알 수 없음」으로 바꿨다. 이때는 도구가 있으면 쓰고, 없으면 사람에게 알리라고 한다(`agentTools.js toolState` — wired · not_wired · unknown, `forTenant`가 회사 목록을 읽지 못했는지(`failed`)도 알림). 시험 TA-U-13 · 14, TA-I-04.
- **ffmpeg가 읽지 못한 큰 파일(LOW)**: 「ffmpeg가 없다」가 아니라 「변환 도구가 읽지 못했다」(`unreadable`)로 답한다. 시험 TA-U-18.
- **오류 문구(LOW)**: 이 도구가 만든 거절(`expose`)과 공유 폴더 규칙에 따른 거절(상태 400대)만 그대로 답한다. 그 밖의 오류(파일 시스템 · 라이브러리 오류)는 일반 문장(`server`)으로 답하고, 원래 오류는 서버 기록에만 남긴다(`models.js publicError`). 작업 공간 파일이 처리 중에 사라지면 경로 없는 `not_found`로 답한다. 시험 TA-U-15 · 19.

### 배포 순서
Lite의 배포 워크플로(`.github/workflows/deploy.yml`)는 이미지를 만들고 process-gpt-k8s의 태그만 올린다(Argo CD가 반영). 배포 뒤 점검(`e2e/tests/deploy/*`)은 실행하지 않으므로, D-AT-models가 실패해도 배포를 막거나 되돌리지 않는다. 점검은 런북에 따라 사람이 직접 실행한다. 그래서 점검은 바꾸지 않았다. 공통 목록에 줄이 없으면 「missing tenant MCP registration」으로 실패해 남은 단계를 알린다. 순서는 다음과 같다.
1. Lite를 병합하고 배포한다. 이때 에이전트는 `pgpt-models`를 보지 못한다. `agentTools.models`는 `false`이고, 녹음 줄은 「아직 연결되어 있지 않아요」라고 알린다(에이전트는 모델을 설치하지 않고 사람에게 알린다).
2. 사용자가 승인하면 process-gpt-k8s의 공통 목록에 아래 줄을 넣고 `uengine.org/common-mcp-rev`를 올린다.
3. Argo CD가 deepagents를 다시 시작하면, 이미 실행 중인 대화별 실행 파드는 유휴 정리 뒤 새 목록을 받는다. 그 뒤 D-AT-models가 통과하고 녹음 줄이 도구를 가리킨다.

### 운영 공통 목록에 더할 줄(이 PR에서는 바꾸지 않음)
`process-gpt-k8s`의 `deployments/process-gpt-deepagents-config.yaml`에 있는 `COMMON_MCP_SERVERS`에 `pgpt-google` 다음 줄로 넣는다. 그리고 `deployments/process-gpt-deepagents.yaml`의 `uengine.org/common-mcp-rev`를 `"3"`으로 올려 deepagents를 다시 시작한다.

```
      "pgpt-models": {"url": "http://process-gpt-lite-server.default.svc.cluster.local:8787/mcp/models", "type": "streamable-http", "headers": {"Authorization": "Bearer {{user_jwt}}"}}
```

### 시험
- 단위 TA-U-01…12(`server/test/speechFile.test.js`): 형식, 읽는 곳(남의 것 · 다른 호스트 · file: · 경로 거절, 주소로 요청하지 않음), 작업 공간의 링크, ffmpeg 없는 경로(그대로 · 25MB 초과 · 지원하지 않는 형식), ffmpeg로 나누기(30초 × 3, 영상의 소리, 소리 없는 영상), 설정 없음 · 두 모델 실패 · 한 조각 실패, 응답 없음(정해진 시간 안), 첨부 안내, 메모 언어, 「한 일」, 단계 이름.
- MCP TA-M-01…04(`server/test/modelsMcp.test.js`): `/mcp/models`의 도구 목록, 토큰 없음 · 모르는 토큰, 사람의 토큰으로 실제 로컬 저장소의 첨부 읽기, 공유 폴더의 녹음.
- 통합 TA-I-01…03(`server/test/chatTranscribe.integration.test.js`): 종류 없는 녹음 올리기 → 메시지의 안내 줄, 문서만 있으면 안내 줄 없음, 메모 지시(한국어 · 일본어).
- Playwright F-TA-01 · 02(`e2e/tests/feature/chat-transcribe.spec.js`): 가짜 에이전트가 `/mcp/models`를 불러 받아쓴 글로 답한다(PC 밝은 · 휴대폰 밤).
- 기본 도구 목록: `server/test/agentTools.test.js`, 운영 점검 D-AT-models.

### 확인하지 못한 것
- 운영 LiteLLM의 서비스 키가 이 용도의 `gpt-4o-mini-transcribe` · `whisper-1`을 실제로 허용하는지(런북의 2026-11-25 허용 목록에는 둘 다 있다), 실제 모델이 한국어 통화를 얼마나 정확히 받아쓰는지(이 개발 환경의 OpenAI 키는 만료됨). 운영에 반영한 뒤 `/lite/api/config`의 `transcribe.ok`와 실제 녹음으로 확인한다.
- 운영 이미지에 ffmpeg를 넣을지: 넣었다(2026-12-26, change company-process-examples — 영상 초안의 mp4 변환과 함께 쓴다). ffmpeg가 없는 설치에서는 25MB(보통 20분 안쪽)를 넘는 녹음을 나눠 올려야 한다.
- 로컬 mcp-hub에 `pgpt-models`가 등록되어 있지 않으면 로컬의 `agentTools.models`는 `hub-filtered`로 인해 거짓이 된다.
