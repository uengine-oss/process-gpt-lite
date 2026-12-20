# 설계 노트 — 잠금 화면에는 파일 이름만

## 결정
- 미디어 세션 메타데이터는 `src/mediaDock.js` 의 `mediaSessionOf().set()` 한 곳에서만 만든다. `title` 은 파일 이름 그대로, `artist` 는 앱 이름 「Process GPT Lite」, `album` 은 빈 값. 프로젝트 · 대화방 이름(`c.origin.place`)은 이 길로 나가지 않는다.
- 앱 안 미니 플레이어(`MiniPlayer.vue`)는 `origin.place` 를 직접 읽으므로 화면은 그대로다.
- artwork 는 원래 설정하지 않았고(브라우저가 앱 아이콘을 쓴다) 이번에도 건드리지 않는다.

## 고르지 않은 안
- artist 를 비우기: 일부 브라우저가 출처 주소를 대신 보여 줘서 앱 이름을 두었다.
- 설정으로 켜고 끄기: 기본이 안전해야 해서 하지 않았다(PO 가 「파일 이름만」 승인).

## 여러 사용자 · 상태
- 서버 · 공유 상태 변화 없음. 브라우저 안 메타데이터만 바뀐다.

```mermaid
flowchart LR
  C[미니 플레이어 항목: name, origin.place] -->|name| S[미디어 세션 title]
  C -->|origin.place| P[앱 안 미니 플레이어 화면]
  C -. 보내지 않음 .-> S
```
