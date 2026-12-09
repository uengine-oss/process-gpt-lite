# ADR: ZIP 은 중앙 디렉터리만 읽어 폴더처럼 보여 주고, 안의 파일은 연 것 하나만 풀어 서버 임시 캐시에 짧게 둔다 · 권한은 원본의 확인을 그대로 거친다

- 상태: 제안 · 2026-12-09
- 결정 기록: 별도 기록 없음. 사용자가 맡긴 판단(푸는 방법 · 임시 위치 · 보관 시간 · 한도 값)은 아래 결정 1~6이다.
- 스펙: `openspec/specs/zip-folder`(새 능력), `openspec/specs/mail-attachments` 「첨부를 누르면 알맞은 도구로 열린다」 · 「휴대폰에서도 화면 안에 있다」, `openspec/specs/chat-media-preview` 「보여 줄 수 있는 파일에는 경고를 표시하지 않고 …」
- 설계 노트: 이 문서
- PR: uengine-oss/process-gpt-lite (초안, record.md 에 번호)
- 관련 변경: 메일 첨부 열기(#66 — 비공개 사본 · 서명 경로), `keep-file-name-on-edit`(#238 — `Content-Disposition` 이름 규칙)

## Context

**2026-12-09 15:59** 사용자 휴대폰 화면: Home 「검토」 카드의 메일(광고 플랫폼의 잠재 고객 알림)에 첨부 `New_Leads_after_….zip`(704B)이 있었고, 그 아래에는 「앱 안에서 열지 않는 형식이에요 · 내려받기」뿐이었다. 사용자는 메일 첨부든 올린 파일이든 폴더의 파일이든 ZIP 을 「하나의 폴더처럼 눌러서」 안을 보고 파일을 열 수 있기를 원했고, 보기만 할 때는 「한번 풀어서 임시 쪽에다가 뒀다가」 해도 된다며 방법은 맡겼다.

코드로 확인한 지금의 길:

- **메일 첨부.** 서버가 첨부의 종류를 보고 계획(`office` · `view` · `download`)을 돌려준다. ZIP 은 `download` 였고, 화면은 칩 아래에 「앱 안에서 열지 않는 형식이에요 · 내려받기」를 그렸다. 바이트는 주인의 메일함에서 한 번 받아 비공개 버킷(`lite-private`)에 둔 사본이고, 보기 · 내려받기는 그 사람에게 15분 서명한 이 서버의 경로로 나간다.
- **채팅의 파일 카드.** 여는 방법을 정하는 규칙이 ZIP 에 `link`(「앱 안에서 열 수 없는 형식이에요」 + 새 창)를 주었다. 휴대폰에서는 새 창이 곧 내려받기다.
- **공유 폴더의 파일.** 미리보기는 형식별 보기(글 · 표 · 그림 · 소리 · 영상 · 이음오피스 · ArtCraft)를 쓰고, ZIP 은 「미리 볼 수 없는 형식이에요」였다. 작업실의 파일 보기는 ZIP 을 글로 읽어 깨진 글자를 보이기도 했다.
- **서버의 jszip.** 받은 파일의 형식을 알아볼 때(`fileSniff`) Office · HWPX 를 구분하는 데만 쓴다. jszip 은 압축 파일 전체를 메모리에 올려 읽고, 암호가 걸린 항목이 하나라도 있으면 압축 파일 전체를 거부하며(암호 알림을 줄 수 없음), 풀린 크기를 푸는 도중에 끊을 수 없다.
- **에이전트.** 「에이전트에게 맡기기」 · 「이 첨부로 묻기」는 ZIP 을 다른 첨부와 똑같이 파일로 넘긴다(작업 공간이 이 서버에 있으면 그 경로, 아니면 30분 서명 주소). 에이전트의 샌드박스는 파이썬 이미지라 `zipfile` 로 풀 수 있다.

**재현.** 이 change 의 Playwright `F-ZIP-00` 을 고치기 전 코드(origin/main)에서 실행해 PC 1280 · 휴대폰 390 모두 「앱 안에서 열지 않는 형식이에요」만 보이는 것을 남겼다(record.md 「고치기 전 재현」).

## Goals / Non-Goals

**Goals:**
- 메일 첨부 · 채팅 카드 · 공유 폴더 파일의 ZIP 을 같은 모양의 폴더 보기로 연다(들어가기 · 나오기 · 경로).
- 안의 파일은 앱이 그 형식에 이미 쓰는 보기로 그 자리에서 연다. 이음오피스 형식은 읽기 전용. 못 여는 형식은 그 파일만 내려받는다.
- 목록을 위해 압축을 풀지 않는다. 파일을 열 때 그 항목 하나만 푼다. 임시로 둔 것은 짧게 두고 저절로 지운다.
- 압축 폭탄 · 경로 탈출 · 링크 · 암호 · 깨진 ZIP 을 바이트로 가려 막고 까닭을 말한다. CP949 한글 이름이 깨지지 않는다.
- 볼 수 있는 사람은 원본과 같다. 새 우회 경로를 만들지 않는다.
- 새 npm 패키지 없이(서버에 이미 있는 것과 Node 내장 기능으로).

**Non-Goals:**
- ZIP 이 아닌 압축(7z · rar · tar.gz). 원본을 찾는 부분과 압축 파일을 읽는 부분을 나눠 두어 같은 길로 늘릴 수 있게만 한다.
- ZIP 안의 파일을 고쳐 다시 압축해 저장하기. 암호를 묻고 풀기.
- 「공유 폴더에 풀기」(편집 권한이 있는 폴더에 안의 파일을 풀어 넣기) — 결정 8, 후속 후보.

## Decisions

### 1. 목록은 중앙 디렉터리만, 파일은 그 항목만 — 직접 읽는다(Node 내장 zlib), jszip 은 그대로 둔다

압축 파일의 끝 레코드(EOCD, ZIP64 이면 그 레코드)를 찾아 중앙 디렉터리만 읽어 목록을 만든다. 각 항목의 이름 · 크기 · 압축 크기 · 방식 · 플래그 · 유닉스 모드가 거기 다 있으므로 파일 데이터는 한 바이트도 읽지 않는다. 파일을 열 때는 그 항목의 로컬 헤더를 읽어 데이터 위치를 알고, 그 범위만 읽어 저장(0)은 그대로, deflate(8)는 스트림으로 푼다. 풀린 바이트를 세어 중앙 디렉터리의 크기를 넘으면 그 자리에서 끊고, 끝에서 CRC-32 를 확인한다.

- 고르지 않은 안: **jszip 으로 목록과 풀기.** 압축 파일 전체를 메모리에 올리고 모든 로컬 헤더를 읽는다(「중앙 디렉터리만」이 아님). 암호 항목이 하나라도 있으면 전체를 거부해 「암호가 걸린 압축 파일이에요」를 말할 수 없다. 이름이 UTF-8 이 아닐 때 판단을 맡길 수는 있지만, 푸는 도중 크기를 끊을 수 없다. 새 패키지(yauzl 등)는 이번 지시(공용 node_modules 에 설치 금지)와 맞지 않는다.
- 고르지 않은 안: **`unzip` 명령.** 운영 서버 이미지에 없고(폴더 본문 읽기에서 겪은 일), 이름 해석과 폭탄 한도를 우리 쪽에서 쥘 수 없다.

### 2. 임시 캐시 — 서버 임시 폴더에 압축 파일 한 벌과 연 항목만, 60분 · 1GB, 큰 항목은 디스크에 두지 않음

- 압축 파일은 원본의 내용 식별자(비공개 · 공개 저장소 키, 폴더 파일의 git blob)로 이름 지은 폴더에 한 번 가져온다. 같은 원본은 같은 폴더, 원본의 새 판은 새 폴더다. 같은 압축 파일을 동시에 여럿이 열어도 한 서버에서는 한 번만 가져온다.
- 목록(중앙 디렉터리를 읽은 결과)은 그 옆에 둔다. 연 항목은 `PRO_ZIP_CACHE_ENTRY_MB`(20MB) 이하이면 그 옆에 풀어 두고, 다시 열면 그것을 쓴다(그림 · 영상의 구간 요청도 그 파일에서). 더 큰 항목은 디스크에 쓰지 않고 열 때마다 압축 파일에서 풀면서 보낸다 — 운영 서버의 `/tmp` 는 크기 한도가 있는 emptyDir 이다.
- 마지막으로 쓴 뒤 60분(`PRO_ZIP_CACHE_MINUTES`)이 지나면 지우고, 합이 1GB(`PRO_ZIP_CACHE_MAX_MB`)를 넘으면 가장 오래 쓰지 않은 것부터 지운다. 10분마다, 그리고 서버 시작 1분 뒤 점검한다. 읽는 중인 폴더는 지우지 않는다.
- 고르지 않은 안: **압축 파일 전체를 임시 폴더에 풀기.** 사용자가 말한 「한번 풀어서 임시 쪽에」에 가장 가깝지만, 보지 않을 파일까지 디스크를 쓰고 폭탄을 풀어 버린다. 목록은 중앙 디렉터리로 충분하다.
- 고르지 않은 안: **메모리에만 두기.** 큰 압축 파일이 서버 메모리를 쓰고, 서버가 여럿이면 어차피 서버마다 따로다.
- 고르지 않은 안: **풀린 항목을 모두 저장소 버킷에.** 저장소가 계속 커지고 지울 때를 따로 챙겨야 한다. 저장소에는 이음오피스용 사본만 둔다(결정 4).

### 3. 권한은 원본의 확인 그대로 — 원본을 찾는 길 셋, 요청마다

원본은 셋 중 하나로 가리킨다(`from`): `{kind: 'mail', card, i, room?}` · `{kind: 'card', msg}` · `{kind: 'folder', slug, path, ref?}`. 목록 · 파일 · 편집기 사본 · 서명 주소의 요청은 모두 먼저 원본을 그 사람으로 찾는다 — 메일 첨부는 첨부의 바이트를 내주는 기존 확인(주인, 또는 주인이 공유한 대화방의 구성원), 카드는 카드를 여는 기존 확인(방 주인 · 비공개 카드의 그 사람 · 프로젝트 사람), 폴더 파일은 폴더 파일 원문 경로의 확인(구성원 역할 · 볼 수 있는 판 · 참조 자리는 원본 폴더의 구성원). 폴더 쪽 확인은 원문 경로 안에 있던 것을 그대로 꺼내 둘이 함께 쓴다(새 확인을 쓰지 않음). 캐시는 그 확인을 통과한 뒤에만 쓴다 — 캐시에 이미 있어도 볼 수 없는 사람은 404 · 403 이다.

안의 파일의 보기 · 내려받기 주소는 메일 첨부의 것과 같은 방식으로 서명한다: 회사 · 원본 · 항목 경로 · 사람 · 만료(15분, 5분 단위) · 보기/내려받기에 서버만 아는 열쇠(서비스 키에 이 기능의 이름표)로 HMAC 을 건다. 로그인 토큰은 주소에 넣지 않는다. 서명이 맞아도 그 사람으로 원본을 다시 찾으므로, 공유를 거두거나 폴더에서 빼면 받아 둔 주소도 막힌다.

- 고르지 않은 안: **주소에 로그인 토큰(`?token=`).** 공유 폴더 원문 경로가 쓰는 방식이지만, 프록시 기록 · 브라우저 기록에 토큰이 남는다. 메일 첨부(#66)가 서명 경로를 고른 까닭과 같다.
- 고르지 않은 안: **ZIP 보기만의 권한 표.** 원본과 어긋날 수 있다(공유를 거둬도 ZIP 보기는 열림).

### 4. 이음오피스로 여는 항목 — 그 사람의 비공개 사본 하나, 10분 서명 주소

이음오피스 · ArtCraft 는 문서를 저장소에서만 읽는다. 문서 형식 항목을 열면 그 항목 하나를 비공개 버킷의 `zip/<회사>/<사람>/<원본>/<항목>.<확장자>` 에 한 번 올리고 10분 서명 주소로 연다. 편집기는 읽기 전용으로 열려 저장하지 않는다. 사본은 캐시와 같은 보관 시간이 지나면 정리 때 지운다.

- 고르지 않은 안: **공개 버킷.** 메일 첨부가 공개 주소를 갖지 않는다는 약속(#66)과 어긋난다.
- 고르지 않은 안: **편집기가 이 서버의 서명 경로를 읽기.** 운영의 편집기 호스트는 다른 파드이고 저장소 주소만 읽는다.

### 5. 한도 — 압축 파일 전체를 거절할 때와 그 항목만 막을 때

| 설정 | 기본값 | 넘으면 |
|---|---|---|
| `PRO_ZIP_MAX_ARCHIVE_MB` | 200 | 압축 파일을 가져오지 않음(가져오는 도중에도 끊음) |
| `PRO_ZIP_MAX_ENTRIES` | 10000 | 압축 파일 전체를 열지 않음 |
| `PRO_ZIP_MAX_TOTAL_MB` | 500 | 압축 파일 전체를 열지 않음(중앙 디렉터리의 풀린 크기 합) |
| `PRO_ZIP_MAX_ENTRY_MB` | 100 | 그 항목만 열지 않음 |
| `PRO_ZIP_MAX_RATIO` | 100 | 그 항목만 열지 않음(풀린 크기 1MB 넘는 항목) |
| `PRO_ZIP_CACHE_MINUTES` | 60 | 캐시 · 편집기 사본을 지움 |
| `PRO_ZIP_CACHE_MAX_MB` | 1024 | 오래 쓰지 않은 캐시부터 지움 |
| `PRO_ZIP_CACHE_ENTRY_MB` | 20 | 그 항목은 디스크에 두지 않고 풀면서 보냄 |

- 200MB 는 공유 폴더 올리기 한도와 같다(메일 첨부는 이미 50MB 에서 막힌다). 압축 비율 100 은 보통 문서 · CSV(수 배~수십 배)를 막지 않고, 0 으로 채운 파일(수백~천 배)을 막는다. 1MB 이하의 작은 파일은 비율을 묻지 않는다.
- 경로 탈출(`..`) · 절대 경로 · 제어 문자 이름은 폴더의 파일로 넣지 않고 따로 보여 준다(어디에도 풀지 않으므로 위험은 「그런 이름이 폴더에 섞여 보이는 것」뿐이지만, 풀어 넣는 후속 기능을 위해서도 같은 규칙을 둔다). 링크 항목(유닉스 모드 `0120000`)은 따라가지 않는다. 암호 항목(플래그 bit 0 · 강한 암호 bit 6 · AES 방식 99)은 열지 않고 맨 위에 알린다.
- 고르지 않은 안: **풀어 보고 크기를 알기.** 폭탄을 푸는 일 자체가 문제다. 중앙 디렉터리의 크기로 미리 막고, 거짓 크기는 푸는 도중 센 바이트로 끊는다.

### 6. 한글 이름은 바이트로 — UTF-8 표시 · 유니코드 필드 → 올바른 UTF-8 → CP949 → Latin-1

ZIP 의 이름에는 인코딩이 적혀 있지 않은 경우가 많다. UTF-8 표시(bit 11)나 Info-ZIP 유니코드 경로 필드(그 이름의 CRC 가 맞을 때)가 있으면 그것을 따른다. 없으면 바이트가 올바른 UTF-8 인지 본다 — 맥의 압축은 표시 없이 UTF-8(NFD)로 쓴다. 아니면 CP949(윈도 한국어; WHATWG 의 `euc-kr` 디코더가 CP949 전체를 읽는다), 그것도 아니면 Latin-1. CP949 의 한글 두 바이트는 첫 바이트가 대부분 UTF-8 의 이어지는 바이트 범위라 올바른 UTF-8 이 되지 않으므로, 이 순서로 둘을 가를 수 있다. 사람 말의 뜻을 읽는 규칙이 아니라 바이트 형식의 규칙이다. 보여 주기 전 NFC 로 합친다. 안의 글(CSV 등)도 같은 방식으로 UTF-8 이 아니면 CP949 로 읽는다(옛 한국어 엑셀의 CSV).

### 7. 화면 — 보기 하나를 두 자리에, 안의 파일은 공유 폴더 미리보기의 보기로

폴더처럼 보는 부분(경로 · 폴더 · 파일 · 연 파일)은 하나로 만들어 두 자리에 둔다: 메일 시트 · 채팅 · 메신저에서 여는 ZIP 은 앱 전체에 하나 있는 시트(휴대폰은 화면 전체, PC 는 오른쪽 패널)로, 공유 폴더의 ZIP 은 그 파일의 미리보기 안에. 경로 · 폴더 칸의 모양은 프로젝트 폴더 보기의 탐색(경로 알약 · 폴더 줄 · 파일 수)을 따랐다. 안의 파일은 공유 폴더 미리보기와 작업실이 쓰는 형식별 보기를 그대로 써서, 글 · 표 · 그림 · 소리 · 영상 · 이음오피스 · ArtCraft 가 앱의 다른 곳과 같게 보인다. 여는 쪽(메일 첨부의 계획, 채팅 카드의 여는 규칙)은 ZIP 이면 `zip` 계획을 돌려 이 시트를 연다. 공유 폴더의 형식 표에는 `zip` 을 더해 작업실 · 회의 화면에서도 ZIP 을 글로 읽지 않게 했다.

- 고르지 않은 안: **프로젝트 폴더 보기를 그대로 쓰기.** 그 보기는 채팅 카드 목록을 받아 맡기기 · 언급하기 메뉴를 붙인다. ZIP 안에는 그런 일이 없고 원본도 다르다.
- 고르지 않은 안: **안의 파일을 기존 보기 화면 · 문서 패널로 넘기기.** 메일 시트 · 패널 · 보기 화면이 서로 덮이고, 「‹ 목록」으로 돌아오는 길이 끊긴다.

### 8. 에이전트와 「공유 폴더에 풀기」 — 이번에는 바꾸지 않는다

- **에이전트는 이미 읽는다.** 「에이전트에게 맡기기」 · 「이 첨부로 묻기」는 ZIP 파일 자체를 넘기고(작업 공간 경로 또는 비공개 서명 주소, 공개 사본 없음), 샌드박스(파이썬 이미지)가 `zipfile` 로 푼다. 같은 목록 · 항목 읽기를 도구로 따로 열지 않았다. 다만 파이썬 `zipfile` 은 표시 없는 이름을 CP437 로 읽어 CP949 한글 이름이 깨진다(`metadata_encoding='cp949'` 로 열면 바로 읽힘) — 턴의 파일 줄에 목록을 함께 주거나 도구로 여는 것은 후속 후보로 남긴다(record.md).
- **「공유 폴더에 풀기」는 후속 후보.** 편집 권한 확인, 같은 이름의 파일, 한 번에 커밋할 크기 · 개수 한도(폴더 올리기 한도와 맞추기), 비밀 파일 규칙, 폴더 색인까지 함께 정해야 해서 이번 change 의 크기를 넘는다. 경로 규칙(결정 5)은 그때 그대로 쓴다.

## 그림

### 구조

```mermaid
classDiagram
  direction LR
  class ZipSheet_vue {
    app.zipView from name size
    Esc: 파일 먼저 then 닫기
  }
  class ZipBrowser_vue {
    from
    load() POST /zip/list
    open(f) POST /zip/link
    editorUrl() POST /zip/editor
    back()
  }
  class FileView_vue {
    path text url editorUrl
  }
  class FilePreview_vue {
    view zip 이면 ZipBrowser embedded
  }
  class zipView_js {
    zipTree() zipAt() blockedOf()
    whyText() viewKind() decodeText()
    isZipFile() zipOfMail() zipOfCard() zipOfFolder()
  }
  class openPlan_js {
    openPlan() how zip
  }
  class mailAttach_js {
    carryOut() how zip
  }
  class routes_zip_js {
    POST /zip/list
    POST /zip/link
    POST /zip/editor
    GET /zip/raw
    rangeOf()
  }
  class zipFolder_js {
    LIMITS CACHE
    fromOf() sourceOf()
    list() link() editor() rawOf()
    signEntry() verifyEntry()
    sweep()
  }
  class zipRead_js {
    findEnd() readEnd64() parseDirectory()
    entryOf() safePath() decodeName()
    readDirectory() entryStream()
  }
  class mailAttachments_js {
    open() how zip
    openRef() how zip room
    rawOf()
    isZip()
  }
  class fileCards_js {
    openFileCard()
    cardFor()
  }
  class readThrough_js {
    through()
    blobFor()
  }
  class privateStore_js {
    put() exists() signedUrl()
    zip/tenant/person/...
  }
  ZipSheet_vue --> ZipBrowser_vue
  FilePreview_vue --> ZipBrowser_vue
  ZipBrowser_vue --> FileView_vue
  ZipBrowser_vue --> zipView_js
  openPlan_js --> zipView_js
  mailAttach_js --> ZipSheet_vue : app.zipView
  openPlan_js --> ZipSheet_vue : artifacts.js app.zipView
  ZipBrowser_vue --> routes_zip_js
  routes_zip_js --> zipFolder_js
  zipFolder_js --> zipRead_js
  zipFolder_js --> mailAttachments_js : mail rawOf
  zipFolder_js --> fileCards_js : card openFileCard
  zipFolder_js --> readThrough_js : folder blobFor
  zipFolder_js --> privateStore_js : 편집기 사본
```

### 흐름

```mermaid
sequenceDiagram
  autonumber
  actor P as 윤가람(휴대폰)
  participant MS as 메일 시트
  participant ZS as ZipSheet · ZipBrowser
  participant R as routes/zip.js
  participant ZF as zipFolder.js
  participant MA as mailAttachments.rawOf
  participant ST as 저장소(lite-private)
  participant C as 임시 캐시(/tmp/pro-zip-cache)
  participant ZR as zipRead.js
  participant OH as 이음오피스
  P->>MS: ZIP 칩 누름
  MS->>MA: POST /mail/attachments/:card/:n/open
  MA-->>MS: {how: zip, from: {kind: mail, card, i}}
  MS->>ZS: app.zipView = {from, name, size}
  ZS->>R: POST /zip/list {from}
  R->>ZF: list(user, from)
  ZF->>MA: rawOf(user, card, i, room) — 원본 권한
  alt 주인도 공유받은 방 사람도 아님
    MA-->>ZF: 404
    ZF-->>ZS: 404 「첨부를 찾지 못했어요」
  end
  MA-->>ZF: {key, name}
  alt 캐시에 없음
    ZF->>ST: 그 키를 받아 archive.zip 으로(한도 200MB)
  end
  ZF->>ZR: readDirectory(archive.zip) — 끝 레코드 · 중앙 디렉터리만
  alt 깨짐 · 항목 수 · 풀린 합 초과
    ZR-->>ZF: broken · too_many · too_big
    ZF-->>ZS: 422 · 413 까닭
  end
  ZR-->>ZF: entries (why: escape · link · encrypted · big · ratio …)
  ZF-->>ZS: 목록
  P->>ZS: 리드 목록.csv 누름
  ZS->>R: POST /zip/link {from, path}
  R->>ZF: link() — 원본 권한 다시, 그 항목만 풀어 캐시에(20MB 이하)
  ZF->>ZR: entryStream(e) — 센 바이트 · CRC
  ZF-->>ZS: {url, download} 서명 경로(15분)
  ZS->>R: GET /zip/raw?f&e&u&exp&sig
  R->>ZF: checkLink → rawOf({id: u}) — 원본 권한 다시
  ZF->>C: 풀어 둔 항목(또는 큰 항목은 풀면서)
  R-->>ZS: 바이트(nosniff · sandbox) → 표
  P->>ZS: 견적 › 견적서.pdf 누름
  ZS->>R: POST /zip/editor {from, path}
  R->>ZF: editor() — 원본 권한 다시
  ZF->>ST: zip/<회사>/<사람>/<원본>/<항목>.pdf 한 번 put
  ZF-->>ZS: 서명 저장소 주소(10분)
  ZS->>OH: 읽기 전용으로 열기
  Note over C,ST: 10분마다 sweep — 60분 지난 캐시 · 사본, 1GB 넘으면 오래된 것부터
```

### 배포

배포 변화 없음. 새 서비스 · 파드 · 작업자는 없다. 서버 파드의 임시 폴더(`/tmp/pro-zip-cache`, 운영은 크기 한도가 있는 emptyDir)와 비공개 버킷의 `zip/` 접두어를 더 쓴다. 설정은 서버 환경 변수 여덟 개(결정 5 표, 설치 · 운영 문서 「ZIP 을 폴더처럼 열기 — 한도와 임시 캐시」).

## 사용자와 서버가 여러 개일 때

- **상태를 두는 곳.** 옳고 그름을 가르는 상태는 없다. 캐시는 각 서버 파드의 임시 폴더에만 있고, 없으면 원본에서 다시 가져온다. 같은 파드 안에서만 같은 압축 파일 · 같은 항목의 가져오기 · 풀기를 하나로 묶는다(메모리의 진행 중 표). 서버가 여럿이면 같은 압축 파일이 파드마다 한 벌씩 생길 수 있다 — 크기 한도(`PRO_ZIP_CACHE_MAX_MB`)가 파드마다 걸리므로 디스크는 그 안에서 머문다.
- **서명 주소는 어느 파드나.** 서명 열쇠는 모든 파드가 같은 서비스 키에서 만들고, 주소를 받은 파드는 그 사람으로 원본을 다시 찾으므로 목록을 만든 파드와 달라도 된다.
- **무거운 일.** 압축 파일 하나를 받아 두는 일(200MB 이하)과 항목 하나를 푸는 일(100MB 이하, 스트림)은 앱 서버 안에서 한다. 한 번에 하나의 항목만, 정해진 크기 안에서 끝나므로 작업 파드로 보내지 않았다. 사람별 동시 요청 상한은 두지 않았다 — 같은 압축 파일은 한 번만 가져오고, 다른 압축 파일을 한꺼번에 많이 여는 쓰임이 보이면 사람별 상한(동시 가져오기 수)과 줄을 더한다.
- **파드 장애.** 캐시는 사라져도 된다. 가져오는 도중의 파일은 임시 이름(`.part-…`)으로 쓰고 다 받은 뒤 이름을 바꾸므로 반쯤 받은 압축 파일을 읽지 않는다. 남은 폴더는 다음 정리에서 지운다.

## Risks / Trade-offs

- **[파드마다 같은 압축 파일]** 서버가 늘면 캐시 적중률이 떨어진다 → 원본이 저장소에 있으므로 다시 받으면 되고, 디스크는 파드마다 한도 안이다. 많아지면 공유 저장소(비공개 버킷)에 풀린 항목을 두는 쪽으로 옮길 수 있다.
- **[중앙 디렉터리를 믿음]** 중앙 디렉터리가 거짓 크기를 말하면 목록의 크기가 틀린다 → 풀 때 실제 바이트를 세어 크기를 넘으면 끊고(broken), CRC 를 확인한다. 로컬 헤더와 중앙 디렉터리가 다른 이름을 말해도 목록 · 경로 판단은 중앙 디렉터리로만 한다.
- **[암호 ZIP]** 이름은 보이지만 열 수 없다 → 맨 위에 알리고 내려받기를 안내한다. 중앙 디렉터리까지 암호화한 ZIP(강한 암호의 디렉터리 암호)은 이름이 깨져 보일 수 있다.
- **[CP949 판단]** 아주 드물게 CP949 바이트가 올바른 UTF-8 이 되는 이름은 UTF-8 로 읽힌다 → 한글 음절 위주의 이름에서는 생기지 않는다(시험 ZIP-U-02).
- **[이음오피스 사본]** 문서 형식 항목을 열면 비공개 버킷에 사본이 생긴다 → 그 사람의 키 아래에, 보관 시간이 지나면 지운다.
- **[deflate 외 방식]** deflate64 · bzip2 · LZMA · zstd 로 압축한 항목은 열지 못한다 → 「이 앱이 풀지 못하는 압축 방식이에요」로 알리고 내려받기.

## 결과

- 메일 첨부 · 채팅 카드 · 메신저 공유 · 공유 폴더의 ZIP 이 같은 폴더 보기로 열린다. 「앱 안에서 열지 않는 형식이에요」는 다른 압축(7z 등)과 정말 못 여는 형식에만 남는다.
- 서버에 `POST /api/zip/list` · `POST /api/zip/link` · `POST /api/zip/editor` · `GET /api/zip/raw` 가 생긴다. 설정 여덟 개(결정 5).
- 공유 폴더 원문 경로의 권한 확인을 다른 기능이 함께 쓰도록 한곳으로 꺼냈다(동작 변화 없음).
- 에이전트 쪽 변화 없음(이미 ZIP 을 파일로 받아 샌드박스에서 푼다). 「공유 폴더에 풀기」 · 에이전트에게 목록 함께 주기는 후속 후보.
