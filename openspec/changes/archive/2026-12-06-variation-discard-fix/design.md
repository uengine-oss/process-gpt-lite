# 설계 — variation-discard-fix

## 맥락

`src/foldersApi.js`의 `folders`는 화면이 호출하는 폴더 API를 이름별로 모은 객체다. 11-26 챔피언 폴더 P0(28d540d3)가 「올리기가 끝나지 않은 빈 폴더 치우기」를 `discard: (slug) => DELETE /folders/:slug`로 추가했다. 그런데 같은 객체 위쪽에 이미 변형 「버리기」 `discard: (slug, vid) => POST …/variations/:vid/discard`가 있었다. JavaScript 객체는 같은 이름 중 뒤의 것만 남기며, 빌드 · 린트 · 실행 어디에서도 오류를 내지 않는다. 그 결과 `VariationView.vue`와 `MergeSheet.vue`의 `F.discard(slug, vid)`는 `vid`를 무시한 채 폴더 지우기를 호출했다.

서버의 `DELETE /folders/:slug`는 `discardEmptyChampion`이다. 빈 챔피언 폴더가 아니면 요청을 거절하므로 데이터는 지워지지 않았다. 다만 변형은 하나도 버려지지 않았다.

## 결정

1. **빈 폴더 치우기의 이름을 `removeEmpty`로 바꾼다.** 변형 「버리기」의 이름 `discard`는 그대로 둔다.
   - 그 이름을 사용하는 화면이 두 곳(변형 화면 · 일괄 반영 시트)이고, 서버 경로 이름(`…/discard`)과도 일치하기 때문이다. 변경하는 곳은 챔피언 시트 한 곳뿐이다.
   - PR #226(GitHub 주소로 폴더)도 같은 요청을 `removeEmpty`라는 이름으로 추가했다. 두 PR이 같은 줄을 만들므로, 어느 쪽이 먼저 반영돼도 병합할 때 그 한 줄만 맞추면 된다.
2. **회귀는 두 단계로 막는다.**
   - **단위 시험:** 화면의 API 객체(`src/api.js` · `src/foldersApi.js`)를 읽어 이름이 겹치지 않는지 확인한다. 이 파일들은 브라우저 전용 모듈을 불러오므로 Node에서 바로 import할 수 없다. 그래서 「`export const 이름 = {` 블록 안의 첫 들여쓰기 줄의 이름」을 읽는 작은 파서로 확인한다. 이 파서도 시험한다(AK-U-01). 파서가 파일 형식을 더 이상 읽지 못하면 시험이 실패한다.
   - **화면 시험:** 실제 단추를 누르고, 화면이 보낸 요청 목록에 `DELETE /folders/:slug`가 없는지 확인한다(F-VD-01 · 02).
3. **영상은 만들지 않는다.** 새 기능이 아니라 이름 한 줄을 바로잡는 결함 수정이므로 영상 대신 시험 사진(전 · 후)을 남긴다. 사용자가 원하면 만든다.

## 구조

```mermaid
classDiagram
  class foldersApi {
    +discard(slug, vid) POST variations/vid/discard
    +removeEmpty(slug) DELETE folders/slug
  }
  class VariationView {
    +discard()
  }
  class MergeSheet {
    +drop variations
  }
  class SourceSheet {
    +send() cancelled or failed
  }
  class FoldersRoute {
    +POST variations/vid/discard
    +DELETE folders/slug (discardEmptyChampion)
  }
  VariationView --> foldersApi : discard(slug, vid)
  MergeSheet --> foldersApi : discard(slug, id)
  SourceSheet --> foldersApi : removeEmpty(slug)
  foldersApi --> FoldersRoute
```

## 흐름

```mermaid
sequenceDiagram
  actor P as 정하윤
  participant V as VariationView
  participant A as foldersApi
  participant R as server routes/folders.js
  P->>V: 「버리기」 → 확인
  V->>A: discard(slug, vid)
  Note over A: 11-26~12-06: 뒤의 discard(slug) 가 이겨 DELETE /folders/slug 로 갔다
  A->>R: POST /folders/slug/variations/vid/discard
  R-->>A: 변형 상태 discarded
  A-->>V: 다시 읽기
  V-->>P: 「버림」 · 「버리기」 단추 사라짐
```

## 위험 · 남은 사항

- 다른 API 객체에도 같은 종류의 이름 중복이 생길 수 있다. 단위 시험은 `src/api.js` · `src/foldersApi.js`만 확인한다. 새 API 클라이언트 파일이 생기면 `CLIENTS`에 추가한다.
- 11-26 이후 「버리기」를 눌렀지만 버려지지 않은 변형은 지금도 「작업 중」 · 「반영 대기」 상태로 남아 있다. 이 수정이 반영된 뒤 다시 누르면 버려진다. 자동으로 정리하지는 않는다.
