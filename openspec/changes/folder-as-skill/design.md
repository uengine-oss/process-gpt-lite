# ADR: 폴더를 그냥 올려도 스킬을 알아보고 묻는다 — 다른 스킬을 부르면 그 스킬도 챙기고, 「설정 › 스킬」에 「＋ 스킬 추가」

- 상태: 계획 검토 중 · 2026-12-09. 독립 검증(verify.md)에서 나온 수정 사항 6개와 사용자에게 질문한 2개 항목에 대한 결정을 반영했다.
- 결정 기록: D-1209-NN. 2026-12-09 사용자 결정은 결정 3(카드는 폴더마다 하나, 넘김) · 결정 4(「회사에 공유」 두 번 확인) · 결정 5(원본이 바뀌면 개선 후보)에 있다. 위임받아 판단한 내용은 결정 1 · 2 · 6 · 8에, 구현하면서 정한 내용은 결정 7 · 9 · 10 · 11 · 12에 적었다. 결정 기록에 옮길 문장은 맨 아래에 있다.
- 스펙: `folder-skills`(새 capability)
- 설계 노트: 이 문서
- PR: #256(draft — 계획 검토)
- 작업 보드: change `folder-as-skill`

## Context

**2026-12-09 18:25** 사용자(채팅): 「스킬을 등록하는방법? 폴더 추가할때 스킬이라고명시해주면 스킬로 등록? 되면 되는거 아닐지.. 지금 어떻게 추가할 수 있는지.. UI 가 안보여...」
이어서: 「폴더에 그냥 등록하면 분석해서 스킬이 포함된 경우 "스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요...?" 가 뜨면 어떨까나... ?? 그리고 스킬내에 다른 스킬을 언급한 스킬인 경우 해당 스킬을 가져오도록 유도해야 하지 않을까?」

**2026-12-09(독립 검증 뒤)** 사용자 결정:
1. 폴더 · ZIP에서 「회사에 공유」할 때는 내 PC 에이전트 카드처럼 항상 한 번 더 확인한다. 서버도 확인 표시가 없으면 409로 거절한다.
2. 등록한 뒤 원래 폴더의 `SKILL.md`가 바뀌면 해당 스킬에 「새 내용으로 바꾸기」 변형과 반영 요청을 자동으로 만들고, 반영 권한이 있는 사람에게 알린다. 같은 원본의 후보가 아직 반영되지 않았다면 새로 만들지 않고 해당 후보를 갱신한다. 여러 후보를 모아 보는 목록은 skill-fork-lifecycle change에서 담당하고, 여기서는 기존 반영 요청 경로만 사용한다.
3. 같은 폴더에 다른 사람이 새로 올리면 기존 카드는 「다른 사람에게 넘김」으로 닫고, 새로 올린 사람에게 카드 하나를 보낸다. 열린 카드는 폴더마다 하나다.

수정 전(origin/main 5804c1ee)에는 스킬을 추가하는 경로가 모두 대화였다. 채팅의 「○○ 스킬 만들어줘」 → 초안 카드 → 저장, 데스크톱 앱 내 PC 에이전트의 「스킬을 등록할까요?」 카드, 온톨로지 「방법」(관리자)이 전부였다. 「설정 › 스킬」에는 목록 · 예약 · 삭제만 있었고, 안내도 「채팅에서 "○○ 스킬 만들어줘"로 추가돼요」 한 줄뿐이었다(`fsk-00-before-settings-skills-1280.png`). 목록에는 회사 스킬만 보였다.

스킬은 이미 폴더 형태(종류가 「스킬」인 공유 폴더)다. 비공개로 시작해 공유하면 설치하고, 수정은 변형 → 반영 요청을 거친다. 하지만 화면에서 폴더를 올리는 방식으로는 스킬을 만들 수 없었다.

## Goals / Non-Goals

**Goals:**
- 일반 폴더로 올려도 `SKILL.md`가 있으면 감지하고 묻는다(핵심 흐름). 동기화로 새 `SKILL.md`가 들어와도 묻는다. 열린 카드는 폴더마다 하나다.
- 등록하려는 스킬이 다른 스킬을 부르면(모델이 판단) 그 스킬의 위치를 알리고 가져오는 방법을 보여 준다.
- 미리 보기에서 「스킬로 등록」을 미리 선택할 수 있다. 「설정 › 스킬 › ＋ 스킬 추가」(폴더 · ZIP · 채팅)를 제공한다.
- 같은 이름의 스킬은 덮어쓰지 않는다. 기존 검사(제외 · 비밀 · 크기)를 그대로 거치고, 실행되는 파일을 알린다. 「회사에 공유」는 한 번 더 확인한다.
- 등록한 뒤 원래 폴더가 바뀌면 해당 스킬에 개선 후보를 만든다.
- 올린 스킬은 실행에서 실제로 사용된다(비공개 → 내 실행, 공유 → 회사 실행).
- 앱 서버가 여러 대여도 질문 상태 · 카드 · 후보는 하나로 유지된다.

**Non-Goals:**
- 이 기능 전에 올려 둔 폴더를 한꺼번에 살펴보고 묻기. 대신 폴더 메뉴 ⋯ › 「스킬로 등록」으로 언제든 찾을 수 있다(결정 6).
- 실행 중 빠진 스킬 때문에 막혔을 때 그 자리에서 가져오기. Cursor rules · AGENTS.md 변환. 마켓플레이스.
- 여러 개선 후보를 모아 보는 화면(skill-fork-lifecycle change).
- 서버 측 ZIP 보기(zip-as-folder #252). 이 기능에서는 올리기 전에 브라우저에서 푼다.

## Decisions

### 1. 질문 시점 = 색인이 main에서 「처음 보는」 `SKILL.md`를 찾았을 때 (위임 판단)
색인은 main이 바뀔 때마다 실행된다(폴더 올리기 · 파일 올리기 · 내 PC 폴더 동기화 · GitHub 가져오기 · 이음오피스 저장 · 반영). 이때 직전 색인의 파일 목록이 이미 있으므로, 해당 목록에 없던 경로 중 이름이 `SKILL.md`인 것을 새 스킬로 본다. 따라서 입력 경로마다 질문 시점을 따로 정하지 않아도 된다.
- 기존 `SKILL.md`를 수정한 경우에는 묻지 않는다(결정 5의 후보 대상이다). 이 기능 전에 올려 둔 폴더도 묻지 않는다.
- 일반 폴더에서만 묻는다. 프로젝트 자체 폴더 · 스킬 폴더 · 연결형 폴더에서는 묻지 않는다.
- 「에이전트 자산」 탭의 발견(kit)과의 관계: kit은 에이전트 플랫폼이 정한 **위치**(`.claude/skills/*` 등)의 자산을 탭에 보여 주기 위해 찾는다. 여기서는 **어느 위치에서든** `SKILL.md`를 찾는다. 같은 색인 실행에서 둘 다 동작하며, `SKILL.md`인지 판단하는 함수 하나와 front matter를 읽는 함수 하나를 공유한다. 범위가 달라 합치지 않았다.
- 선택하지 않은 안: (가) 경로(올리기 · 동기화 · GitHub)마다 질문 코드를 따로 둔다 — 누락되는 경로가 생긴다. (나) 폴더를 열 때마다 살펴본다 — 이미 등록한 것까지 다시 묻고, 열 때마다 git을 읽는다.

### 2. 질문 대상 = 업로드 요청을 보낸 사람 → 최근 커밋을 작성한 회사 사람 → 폴더를 만든 사람 (위임 판단, 검증 A3-2 반영)
대화 카드는 한 사람에게만 보낸다. 색인을 시작하게 한 업로드 요청의 세션 사용자를 색인에 전달한다. 그 사람에게 편집 권한이 있으면 그 사람에게 묻는다. 동기화처럼 요청자를 알 수 없으면 해당 `SKILL.md`의 가장 최근 커밋 작성자 이메일로 같은 회사 사용자를 찾고, 그 사람이 편집자일 때만 묻는다. 둘 다 해당하지 않으면 폴더를 만든 사람에게 묻는다. 폴더 화면의 띠는 편집 권한이 있는 사람이라면 누구에게나 보인다. 보기 권한만 있는 사람은 등록할 수 없다(403).
- 커밋 작성자 이메일은 올린 사람이 임의로 적을 수 있다. 따라서 세션 사용자를 우선하고, 이메일은 해당 사용자가 편집자일 때만 사용한다. 엉뚱한 사람이 선택되더라도 등록에는 편집 권한이 필요하므로 피해는 카드가 다른 편집자에게 전달되는 정도다.
- 알림은 기존 체계(대화 카드 종류 하나와 폴더 갱신 신호)를 사용한다. 새 알림 테이블은 만들지 않았다.
- 선택하지 않은 안: 편집자 모두에게 카드를 보낸다 — 큰 폴더에서는 알림이 쏟아지고, 한 사람이 등록한 뒤에도 다른 카드가 남는다.

### 3. 열린 카드는 폴더마다 하나 — 다른 사람이 새로 올리면 기존 카드는 넘김으로 닫는다 (사용자 결정 3, 검증 A1-1)
질문 상태(질문 목록 · 열린 카드 · 카드 소유자)는 폴더 설정에 둔다. 새 `SKILL.md`가 들어오면 질문 대상을 정한 뒤 다음과 같이 처리한다.
- 열린 카드의 소유자와 같으면 해당 카드를 갱신한다(질문 목록 전체).
- 소유자가 다르면 기존 카드를 「다른 사람에게 넘겼어요 — 이 폴더에 새로 올린 ○○ 님에게 물었어요」로 닫고, 새 대상에게 카드를 만든다. 새 카드에는 아직 응답을 기다리는 스킬이 모두 담긴다.
- 질문 목록이 비면 카드는 결과(「등록함」 · 「나중에」 · 「묻지 않음」 · 「빠짐」)를 표시하며 닫힌다. 질문 중이던 `SKILL.md`가 모두 삭제되면 「빠짐」이다.
- 이 판단과 카드 생성은 폴더 행을 잠근 상태에서(결정 11) 한 번에 처리한다. 따라서 두 사람의 알림이 동시에 와도 열린 카드는 하나다(FSK-I-13).
- 선택하지 않은 안: (가) 처음 사람의 카드를 계속 갱신한다 — 새로 올린 사람은 자신이 올린 스킬의 등록 여부를 묻고 있다는 사실을 모른다. (나) 사람마다 카드를 하나씩 둔다 — 「카드 하나」 규칙이 깨지고, 한 사람이 등록해도 다른 카드는 계속 묻는다.

### 4. 기본은 비공개 — 「회사에 공유」는 한 번 더 확인하고, 서버도 확인 표시를 요구한다 (위임 판단 + 사용자 결정 1, 검증 A4-1)
비공개 스킬은 등록한 사람의 실행만 읽을 수 있는 사본에 둔다. 회사에 공유하면 기존 설치 경로를 거쳐 회사 설치 위치에 둔다. 반영 권한(작성자 + 해당 스킬을 쓰는 에이전트의 담당자)은 바꾸지 않았다.
- 「회사에 공유」를 체크하면 내 PC 에이전트의 스킬 제안 카드와 같은 확인 항목이 나타난다. 「회사 사람들의 에이전트가 이 스킬을 사용하게 된다는 점을 확인했어요」를 체크해야 「등록」이 활성화된다. 선택한 스킬에 실행 설정(front matter의 `hooks` · `allowed-tools` 등, 또는 실행 설정 파일)이 있으면 문구가 「실행 설정이 회사 사람들의 PC에 적용된다는 점을 이해하고 등록해요」로 바뀐다.
- 서버는 공유 요청에 `companyOk: true`가 없으면 아무것도 만들지 않고 409 `company_confirm`을 반환한다. 실행 설정이 있으면 409 `runs_confirm`과 해당 설정 이름(`runs`)을 반환한다. 페이지에서 보낸 스킬과 폴더의 하위 폴더 등록에 모두 동일하게 적용한다.
- 공유가 실패하면(설치 거절) 스킬은 비공개로 남는다. 응답의 `shareError`로 이유와 「스킬 폴더에서 다시 공유할 수 있어요」를 알린다(FSK-I-09).
- 선택하지 않은 안: (나) 사람이 직접 체크했으므로 한 번만 체크하게 한다 — 스크립트 · hooks가 포함된 스킬도 체크 한 번으로 회사 전체의 실행에 들어간다. (다) 실행 설정이 있을 때만 확인한다 — 내 PC 에이전트 카드와 규칙이 달라진다.

### 5. 등록 = 선택한 하위 폴더의 파일로 새 스킬 폴더 생성 — 원래 폴더가 바뀌면 개선 후보 생성 (사용자 결정 2, 검증 B2-2)
하위 폴더를 「스킬로 바꾸는」 대신 해당 파일을 가져와 새 스킬 폴더를 만든다. 원래 폴더는 일반 폴더로 남는다. 스킬 폴더에는 출처(폴더 · 위치)를 기록하고, 원래 폴더의 상태에는 「이 위치는 이 스킬로 등록됨」을 남긴다.
- 생성 · 검사 · 공유는 기존 함수를 그대로 사용한다. 파일 검사는 내 PC 에이전트의 스킬 제안과 같은 검사를, 생성은 채팅 「스킬 만들어줘」와 같은 저장 방식을, 공유는 같은 설치 경로를 사용한다. 실패하면 확보해 둔 이름을 해제한다.
- 색인이 등록된 위치 아래의 변경(추가 · 수정 · 삭제)을 감지하면 해당 위치의 새 파일로 스킬의 개선 후보를 만든다. 후보는 「새 내용으로 바꾸기」 변형(새 파일만 담은 커밋, main은 그대로)과 기존 반영 요청으로 구성된다. 반영 권한이 있는 사람(작성자 · 담당자)에게 알림을 보내되, 같은 후보에 아직 확인하지 않은 알림이 있으면 다시 보내지 않는다.
- 같은 원본(폴더 · 위치)의 후보가 아직 열려 있으면 해당 변형에 커밋을 하나 더 추가한다. 반영되거나 닫힌 뒤에 바뀌면 새 후보를 만든다. 새 내용이 현재 후보나 스킬과 같으면(등록 직후의 색인 등) 아무것도 하지 않는다. 새 내용이 스킬 검사를 통과하지 못하거나, 원본 `SKILL.md`가 삭제되었거나, 스킬이 삭제되었으면 후보를 만들지 않는다.
- 선택하지 않은 안: (가) 따로 관리한다 — 사본 둘이 알림 없이 달라진다. (다) 원본 폴더 화면에 「등록한 스킬과 달라졌어요」만 표시한다 — 반영하려면 사람이 다시 등록해야 한다. (라) 원본이 바뀌면 스킬 main에 바로 넣는다 — 병합 전 검증 없이 회사 실행에 들어간다. (마) 스킬이 하위 폴더를 직접 가리키게 한다(참조) — 실행 사본의 동기화와 권한 경계(폴더 편집자 ≠ 스킬 반영자)가 복잡해진다.

### 6. 「스킬로 등록」은 `SKILL.md`가 있을 때만 — 없으면 「SKILL.md 가 있어야 스킬이 돼요 — 채팅으로 만들기」 (위임 판단)
스킬인지는 파일 이름(`SKILL.md`, 대소문자 · 끝의 점 · 공백 무시)과 front matter 형식만으로 판단한다. front matter가 없거나 닫히지 않으면 `no_front`, description이 없으면 `no_description`이다(에이전트가 언제 사용해야 할지 알 수 없다). 이름을 스킬 이름으로 사용할 수 없으면 `bad_name`(다른 이름을 입력하면 된다), 300개 · 8 MB를 넘으면 `too_big`이다.
- 이 기능 전에 올린 폴더에서도, 「나중에」 · 「묻지 않기」를 선택한 뒤에도 폴더 메뉴 ⋯ › 「스킬로 등록」에서 해당 폴더의 모든 `SKILL.md`를 볼 수 있다.

### 7. 규칙은 하나로 통일 — 스킬 이름 · 이름 대조 · `SKILL.md` 판단 (검증 B1-2)
스킬 이름 생성, 표기만 다른 이름 대조(대소문자 · `-` · `_` · 공백 무시), `SKILL.md` 여부 판단 함수는 서버에 하나씩만 둔다. 폴더 · ZIP 등록, 내 PC 에이전트의 스킬 제안, 스킬 목록, 색인이 모두 이 함수를 사용한다(FSK-U-08이 같은 함수를 사용하는지 확인한다). 처음 구현에는 사본이 세 개 있었다.
- 화면(브라우저)은 서버 모듈을 가져올 수 없어 미리 보기의 스킬 검색에 같은 규칙을 별도로 구현한다. FSK-U-02가 같은 입력에 대한 화면과 서버의 결과를 비교한다.

### 8. 다른 스킬의 호출 여부는 모델이 판단한다 — 구조를 나타내는 상대 경로만 구조로 해석하고, 호출 횟수에 상한을 둔다 (위임 판단, 검증 A3-1)
`SKILL.md` 본문(12 KB까지)과 후보 이름 · 설명(같은 폴더 · 같은 묶음의 스킬, 내가 볼 수 있는 회사 스킬 · 내 스킬, 자기 자신 제외)을 빠른 모델에 전달하고 `{calls:[{name, why}]}`을 받는다(온도 0, 짧은 추론, 시간 제한 `PRO_SKILL_DEPS_TIMEOUT_MS` 기본 20초). 사람이 쓴 글을 정규식 · 낱말 목록으로 해석하는 코드는 없다. `../x/SKILL.md` 같은 상대 경로는 파일 구조이므로 구조를 기준으로 찾아 모델의 답과 합친다.
- 답에 나온 이름을 후보와 대조해 같은 폴더(`here`) · 이미 있음(`have`: 회사 · 내 것) · 없음(`missing`)으로 나눈다. 빠진 스킬은 스킬 폴더에 기록하고, 목록에는 아직 없는 것만 세어 「필요한 스킬 N개 없음」으로 표시한다.
- 상한: 한 사람은 1분에 20번, 한 회사는 1분에 200번까지 호출할 수 있다(앱 서버마다). 상한을 넘으면 모델을 호출하지 않고 「확인 못 함」(`unknown`, `error: 'limit'`)으로 둔다. 상대 경로로 찾은 것은 그대로 보여 준다.
- 실패(모델 오류 · 시간 초과 · 형식이 다른 답 · 상한 초과)는 모두 「확인 못 함 — 등록은 할 수 있어요」로 표시하고, 등록을 막지 않는다.
- 선택하지 않은 안: (가) 낱말 목록 · 정규식으로 「○○ 스킬」을 찾는다 — 사용자 원칙을 위반하고, 이름만 비슷한 글을 잘못 찾는다. (나) 상한을 두지 않는다 — 한 사람이 미리 보기를 반복하면 모델 비용이 그대로 늘어난다. (다) 상한에 걸리면 대기시킨다 — 판단 결과는 참고 정보이고 등록을 막지 않으므로, 기다리게 하기보다 「확인 못 함」으로 바로 알리는 편이 낫다.

### 9. 미리 보기에서 선택한 것은 올린 뒤 10분 동안 묻지 않는다 — 최상위에 `SKILL.md`가 있는 새 폴더는 스킬 폴더 하나만 생성
- 폴더 목록에 놓은 새 폴더의 최상위에 `SKILL.md`가 있으면 해당 폴더 자체가 스킬이다. 일반 폴더도 함께 만들면 같은 파일이 두 곳에 생기므로, 「스킬로 등록」을 켠 채 누르면 스킬 폴더 하나만 만든다.
- 일반 폴더의 파일 칸에 놓았거나 하위 스킬(`.claude/skills/*`)이면 평소대로 폴더를 올린다. 체크한 하위 폴더는 올리기 전에 서버에 알려 두고(10분 동안 묻지 않음), 올린 뒤 바로 등록한다. 등록이 실패하면(예: 같은 이름) 미리 보기에 이유가 표시되고, 폴더 메뉴 ⋯ › 「스킬로 등록」으로 다시 등록한다. 10분은 업로드와 등록 사이에 카드가 나타나지 않도록 둔 여유 시간이다.
- 선택하지 않은 안: 선택한 것도 묻는다 — 방금 선택한 사람에게 같은 질문이 다시 전달된다.

### 10. 같은 이름의 스킬은 덮어쓰지 않는다 — 반영 권한이 있으면 「새 내용으로 바꾸기」를 변형으로 생성
서버가 판단한다. 이름이 이미 있으면(회사 스킬이든 누구의 비공개 스킬이든) 409 `name_taken`과 `canReplace`(해당 스킬에 반영 권한이 있는지)를 반환한다. 바꾸기는 반영 권한이 있는 사람만 할 수 있고, 다른 사람에게는 403을 반환한다. 두 사람이 같은 이름을 동시에 등록하면 이름을 확보하는 테이블의 유일성 제약으로 한쪽만 통과한다. 실패한 쪽은 오류 문구가 아닌 상태 · 코드(409 또는 유일성 위반 코드)로 판단해 409를 반환한다(검증 B3-1 — 오류 문구 정규식은 삭제했다).
- 바꾸기는 main에 쓰지 않는다. 새 파일만으로 구성한 트리(임시 인덱스 — 작업 사본은 그대로)를 커밋 하나로 만들어 새 변형(반영 대기)에 둔다. 변형 화면에서 확인하고 기존 반영 절차(병합 전 검증 · 실행 사본 동기화)를 거친다. 결정 5의 후보도 같은 커밋 방식을 사용한다.
- 선택하지 않은 안: 덮어쓰기 확인 상자 — 회사 스킬이 검증 없이 바뀐다.

### 11. 질문 상태는 DB 행을 잠근 채 변경하고, 후보는 원본마다 하나씩 순서대로 만든다 (검증 B2-1)
질문 상태(폴더 설정 안)는 트랜잭션에서 해당 폴더 행을 `for update`로 잠근 채 읽고 수정한다. 색인의 알림 · 등록 · 「나중에」 · 사전 선택 · 삭제 정리가 모두 이 경로를 거치므로, 앱 서버가 여러 대여도 서로의 결과를 지우지 않는다. 카드 생성 · 넘기기도 같은 잠금 안에서 처리한다.
- 개선 후보는 (스킬, 원본) 키의 advisory lock(해당 연결의 세션 잠금)을 획득한 뒤 만든다. 두 서버가 같은 변경을 색인해도 후보는 하나다. 연결이 끊기면 잠금도 해제된다.
- 선택하지 않은 안: (가) 프로세스 메모리 잠금 — 처음 구현한 방식이다. 서버 한 대에서만 일관성을 유지한다. (나) jsonb 경로 단위 원자 갱신만 사용한다 — 「열린 카드가 누구 것인가」를 확인하고 카드 생성 여부를 정해야 하므로 읽기와 쓰기를 한 번에 묶어야 한다. (다) Redis 잠금 — Lite 단일 구성에는 Redis가 필수가 아니다.

### 12. ZIP은 브라우저에서 푼다 — 풀기 전에 한도를 확인하고, 새 의존성은 추가하지 않음
「＋ 스킬 추가 › ZIP 고르기」는 휴대폰에서도 사용할 수 있어야 하고, 서버에는 선택한 스킬만 보내야 한다. 따라서 브라우저에서 푼다. 화면 의존성에 jszip이 없어 기존 inflate(pako)로 ZIP 중앙 디렉터리를 직접 읽었다.
- 풀기 전에 확인한다. 폴더 밖 경로(절대 · 드라이브 · `..` · `.`)는 풀지 않는다. 항목 하나 50 MB · 전체 50 MB · 항목 2,000개를 넘거나, 1 MB 이상 항목의 압축률이 200배를 넘으면(ZIP 폭탄) 풀지 않는다. 압축을 푼 크기가 목록과 다르면 읽기 실패로 처리한다. 잠긴 항목 · stored/deflate가 아닌 압축 · ZIP64는 읽지 않는다. `__MACOSX` · `.DS_Store`는 파일로 보지 않는다. UTF-8 표시가 없는 이름은 UTF-8로 읽어 보고, 실패하면 cp949(Windows 한국어 「압축 폴더」)로 읽는다.
- 압축을 푼 결과는 폴더 끌어다 놓기와 같은 형식이므로 미리 보기 검사를 그대로 거친다. 서버도 받은 파일을 다시 검사한다.
- 후속(검증 B1-3): zip-as-folder(#252)가 병합되면 경로 검사 · 폭탄 한도를 서버 측 ZIP 보기와 같은 값으로 맞춘다(tasks 7.3).
- 선택하지 않은 안: 서버에서 푼다 — ZIP 전체를 올려야 하고, 선택하지 않은 스킬까지 서버로 전송된다.

## 그림

### 구조

```mermaid
classDiagram
  direction LR
  class indexer_js {
    reindex(folder, by)
    새 경로 · 바뀐 경로 → noticeAdded · noticeChanged
  }
  class skillOffer_js {
    withState(folder, change) 행 잠금
    askWhom(folder, rel, by)
    noticeAdded(folder, added, by)
    cardFor(folder, user, st) 갱신 · 넘김
    noticeChanged(folder, changed, present)
    offerView · dismiss · expect
    registerFrom · importSkill → createSkill
    replaceWith() → 변형
    proposeFromSource(folder, dir, name, by)
    oneAtATime(key) advisory lock
    tellMergers(skill, v)
  }
  class skillDeps_js {
    allow(keys) 1분 상한
    linkedSkills(md) 구조
    askModel(md, self, candidates)
    classify(calls, here, have)
    depsOf() → ok · unknown
  }
  class kit_js {
    isSkillMd(rel)
    frontRuns(text)
    discover(folder) 에이전트 자산
  }
  class skills_js {
    skillName(v)
  }
  class folders_skills_js {
    nameKey(n)
    saveDraftPrivate · share
    canMerge · visibility · bossesOf
    requestMerge · skillFolder
  }
  class pcTools_js {
    checkSkillFiles(list)
    proposeSkill() 내 PC 에이전트
  }
  class service_js {
    createVariation(folder, …)
    access(…, editor)
  }
  class pro_folders {
    <<table>>
    settings.skill_offer
    pending · card · by · never · registered · quiet
  }
  class pro_folder_variations {
    <<table>>
    source.origin · candidate
  }
  class resource_pull_requests {
    <<table>>
  }
  class notifications {
    <<table>>
  }
  class SkillOfferPanel_vue {
    띠 · 카드 공용
    회사에 공유 → 한 번 더 확인
  }
  class SkillOfferCard_vue {
    ask · done · later · never · handed · gone
  }
  class FolderDropSheet_vue {
    스킬 절 · 미리 체크
    회사에 공유 → 한 번 더 확인
  }
  class SkillList_vue {
    ＋ 스킬 추가(폴더 · ZIP · 채팅)
  }
  indexer_js --> kit_js
  indexer_js --> skillOffer_js
  skillOffer_js --> pro_folders : for update
  skillOffer_js --> pcTools_js
  skillOffer_js --> folders_skills_js
  skillOffer_js --> service_js
  skillOffer_js --> kit_js
  skillOffer_js --> skills_js
  skillOffer_js --> pro_folder_variations
  skillOffer_js --> notifications
  folders_skills_js --> resource_pull_requests
  pcTools_js --> skills_js
  skillDeps_js --> folders_skills_js : nameKey
  SkillOfferCard_vue --> SkillOfferPanel_vue
  SkillList_vue --> FolderDropSheet_vue
```

### 흐름 — 일반 폴더로 올리면 묻고, 둘을 선택해 회사에 공유한다

```mermaid
sequenceDiagram
  autonumber
  actor 윤가람
  participant 화면 as 미리 보기 · 띠
  participant BFF as routes/folders.js
  participant IDX as indexer.reindex
  participant SO as skillOffer
  participant DB as pro_folders(for update)
  participant DEP as skillDeps
  participant LLM as 빠른 모델
  participant SK as skills · deepagents
  윤가람->>화면: 「영업 자료」 끌어다 놓기(.claude/skills 셋)
  화면-->>윤가람: 스킬 3개 · 체크 없음 · 「올린 뒤 물어볼게요」
  윤가람->>BFF: 올리기(files/batch, 세션 사용자)
  BFF->>IDX: reindexSoon(folder, by=윤가람)
  IDX->>SO: noticeAdded(처음 보는 SKILL.md 셋, by)
  SO->>DB: begin · select … for update
  SO->>SO: askWhom → 윤가람(편집자) · cardFor → 새 카드
  SO->>DB: pending += 셋 · card · by → commit
  SO-->>윤가람: 채팅 카드 · emit folders
  윤가람->>BFF: GET skill-offer
  BFF-->>윤가람: 띠 「스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?」
  윤가람->>BFF: POST skill-offer/deps
  BFF->>DEP: depsOf(md, 후보, who)
  DEP->>DEP: allow(사람 · 회사) 통과
  DEP->>LLM: SKILL.md + 후보 이름
  LLM-->>DEP: calls 단가표-찾기
  DEP-->>윤가람: here · have · missing
  윤가람->>화면: 둘 체크 · 회사에 공유 · 한 번 더 확인 체크
  윤가람->>BFF: POST skill-offer/register(share, companyOk)
  BFF->>SO: registerFrom
  SO->>SO: 파일 꺼내기 · checkSkillFiles
  SO->>SK: saveDraftPrivate → share → /skills/upload
  SO->>DB: registered += dir · pending −= dir
  SO-->>윤가람: 「등록 · 회사에 공유함」(원래 폴더 그대로)
```

### 흐름 — 다른 사람이 올리면 넘기고, 원본이 바뀌면 개선 후보 생성

```mermaid
sequenceDiagram
  autonumber
  actor 정하윤
  participant BFF as routes/folders.js
  participant IDX as indexer.reindex
  participant SO as skillOffer
  participant DB as pro_folders(for update)
  participant LOCK as advisory lock
  participant SKF as 스킬 폴더(git)
  participant RPR as 반영 요청 · 알림
  정하윤->>BFF: 같은 폴더에 새 SKILL.md 올리기
  BFF->>IDX: reindex(by=정하윤)
  IDX->>SO: noticeAdded(by=정하윤)
  SO->>DB: select … for update
  SO->>SO: 열린 카드 주인 = 윤가람 ≠ 정하윤
  SO->>SO: 윤가람 카드 → handed(to 정하윤) · 정하윤에게 새 카드
  SO->>DB: card · by 바꾸기 → commit
  정하윤->>BFF: 등록한 위치의 SKILL.md 고치기
  BFF->>IDX: reindex(by=정하윤)
  IDX->>SO: noticeChanged(바뀐 경로, present)
  SO->>SO: registered 위치 아래 바뀜 · SKILL.md 있음
  SO->>LOCK: pg_advisory_lock(스킬 · 원본)
  alt 열린 후보 있음
    SO->>SKF: 커밋 하나 더 · update-ref
  else 열린 후보 없음
    SO->>SKF: createVariation(source origin) · 커밋
    SO->>RPR: requestMerge(제목 「원본 폴더 「…」의 새 내용」)
  end
  SO->>RPR: 반영 권한자에게 알림(안 읽은 알림이 있으면 건너뜀)
  SO->>LOCK: unlock
```

### 흐름 — 실패와 대체 경로

```mermaid
sequenceDiagram
  autonumber
  actor 사람
  participant BFF as routes/folders.js
  participant SO as skillOffer
  participant DEP as skillDeps
  participant LLM as 빠른 모델
  participant SK as skills · deepagents
  사람->>BFF: POST skill-offer/deps
  BFF->>DEP: depsOf
  alt 1분 상한을 넘음
    DEP-->>사람: unknown(error limit) · 상대 경로 링크만
  else 모델 오류 · 시간 초과 · 형식이 다른 답
    DEP->>LLM: 판단 요청
    LLM--xDEP: 실패
    DEP-->>사람: unknown 「확인 못 함 — 등록은 할 수 있어요」
  end
  사람->>BFF: register(share, companyOk 없음)
  BFF->>SO: createSkill
  SO-->>사람: 409 company_confirm(실행 설정이 있으면 runs_confirm + runs), 만든 것 없음
  사람->>BFF: register(같은 이름)
  SO->>SK: visibility(이름)
  alt 반영 권한 있음
    SO-->>사람: 409 name_taken(canReplace true)
    사람->>BFF: register(replace)
    SO->>SK: 새 변형(새 파일만 · main 그대로)
    SO-->>사람: replaced · 변형 열기
  else 반영 권한 없음
    SO-->>사람: 409 name_taken(canReplace false) · replace면 403
  end
  사람->>BFF: register(share, companyOk)
  SO->>SK: saveDraftPrivate
  SO->>SK: share
  SK--xSO: 설치 거절
  SO-->>사람: 비공개로 등록 · shareError 「스킬 폴더에서 다시 공유할 수 있어요」
```

### 배포

배포 변경 없음. 새 서비스 · 파드 · 작업자 · 테이블 · 외부 의존성은 없다. 모두 현재 Lite 앱 서버(BFF) 안에서 실행되며, 기존 테이블(폴더 · 변형 · 반영 요청 · 알림 · 메시지)과 폴더 git 저장소, deepagents 설치 경로, 모델 게이트웨이를 사용한다. 환경 설정에는 선택 키 하나(`PRO_SKILL_DEPS_TIMEOUT_MS`, 기본 20000)만 추가했고, 설치 문서 · `.env.example`에 기록했다.

### API

| 경로 | 권한 | 하는 일 |
|---|---|---|
| `POST /api/folders/skills/import` | 로그인 | 페이지에서 보낸 스킬 하나(폴더 올리기와 같은 묶음 본문, 300개 · 8 MB 한도). meta `{name, share, companyOk, replace, needs}` → `{slug, name, visibility, shareError?}` · `{replaced, slug, variation}` · 409 `company_confirm` · `runs_confirm`(+`runs`) · `name_taken`(+`canReplace`) · 403 · 400 · 413 · 422 |
| `POST /api/folders/skills/deps` | 로그인 | `{md, name, here}` → `{state, calls:[{name, why, state, where}], error?}` |
| `GET /api/folders/:slug/skill-offer[?all=1]` | 보기 | 질문 중인 스킬(또는 전체) · 같은 이름 · 등록 여부 · `canRegister` |
| `POST /api/folders/:slug/skill-offer/deps` | 편집 | `{dir}` → 해당 스킬이 호출하는 스킬 |
| `POST /api/folders/:slug/skill-offer/register` | 편집 | `{dir, name, share, companyOk, replace, needs}` → 하위 폴더 하나를 스킬로 등록(응답은 import와 같음) |
| `POST /api/folders/:slug/skill-offer/dismiss` | 편집 | `{never}` — 「나중에」 · 「이 폴더는 묻지 않기」 |
| `POST /api/folders/:slug/skill-offer/expect` | 편집 | `{dirs}` — 미리 보기에서 선택한 항목(올린 뒤 10분 동안 묻지 않음) |

`/folders/skills/*`는 `/folders/:slug`보다 앞에 둔다(「skills」는 어떤 폴더의 slug도 아니다).

### 검토 대상(구현 위치)
- 서버: `server/lib/folders/skillOffer.js`(새 파일) · `skillDeps.js`(새 파일), 색인(`indexer.js`), 폴더 라우트, 공통 규칙 위치(`lib/skills.js` · `lib/folders/skills.js` · `kit.js`), 내 PC 에이전트의 파일 검사(`pcTools.js`).
- 화면: 미리 보기(`FolderDropSheet.vue`), 띠 · 카드(`SkillOfferPanel.vue` · `SkillOfferCard.vue` · `SkillDeps.vue`), 「설정 › 스킬」(`SkillList.vue`), 브라우저 측 스킬 검색 · ZIP(`src/skillFind.js` · `src/skillZip.js`).

## 여러 사용자 · 여러 서버 환경

- **상태 저장 위치**: 질문 목록 · 열린 카드와 소유자 · 「묻지 않기」 · 등록한 위치 · 10분간 질문을 보류하는 시각은 모두 폴더 행의 설정(DB)에 저장한다. 프로세스 메모리에 의존하는 상태는 없다. 어느 앱 서버가 요청을 받아도 같은 결과를 낸다.
- **동시성**: 상태를 바꾸는 경로는 모두 폴더 행을 `for update`로 잠근 트랜잭션 하나를 거친다(결정 11). 카드 생성 · 넘기기도 그 안에서 처리한다. 각각 다른 연결로 사전 선택 12개를 동시에 보내고, 이어서 두 사람의 새 `SKILL.md` 알림 둘을 동시에 보내 시험했다. 선택은 하나도 유실되지 않았고 열린 카드는 하나였다(FSK-I-13). 개선 후보는 (스킬, 원본)마다 advisory lock으로 하나씩 만든다. 같은 이름 등록은 이름 테이블의 유일성 제약으로 한쪽만 통과한다.
- **상한과 대기열**: 호출하는 스킬 판단(모델 호출)은 한 사람 1분 20번 · 한 회사 1분 200번까지다. 상한을 넘으면 대기시키지 않고 「확인 못 함」으로 바로 답한다(결정 8). 현재는 **앱 서버마다** 메모리의 시간 구간별로 횟수를 센다. 서버가 N대면 실제 상한은 최대 N배다. 서버를 늘릴 때는 같은 키를 공유 저장소(Redis의 INCR + 만료, 또는 DB)로 옮기면 된다. 스킬 하나의 파일 한도(300개 · 8 MB)와 업로드 요청 한도(한 사람 · 한 폴더에 한 요청씩)는 기존 폴더 올리기 한도를 그대로 따른다.
- **부하가 큰 작업**: 새로 추가되는 고부하 작업은 없다. git에서 스킬 하나(최대 8 MB)를 꺼내 커밋 하나를 만드는 작업과 모델 호출 한 번(시간 제한 20초)은 앱 서버 요청 안에서 끝난다. 작업 파드 · 임대가 필요 없다.
- **파드가 종료될 때**: 상태 트랜잭션은 롤백되고, advisory lock은 연결이 끊기면 해제된다. 색인 뒤 알림이 실패해도 폴더 올리기는 성공으로 유지되며, 폴더 메뉴 ⋯ › 「스킬로 등록」으로 언제든 다시 볼 수 있다. 개선 후보는 다음 변경 때 다시 만들어진다(같은 원본의 열린 후보를 찾아 커밋을 추가한다).
- **서버 증감 시**: 앱 서버를 늘려도 바꿀 것은 위 모델 호출 횟수의 집계 위치뿐이다.

## Risks / Trade-offs

- **도구 이름 = 스킬 이름**: 평가에서 `gmail_send 도구`를 같은 이름의 스킬(`gmail-send`)로 해석한 경우가 3번 중 3번 나왔다(N-02). 이름이 같아 사람에게도 모호하다. 「이미 있음」으로만 표시되고 등록은 막지 않으므로 영향은 작다.
- **카드 소유자의 이메일**: 요청자를 알 수 없는 동기화에서는 커밋 작성자 이메일을 사용한다. 이메일은 임의로 적을 수 있으므로 해당 사용자가 편집자일 때만 사용하며, 피해는 카드가 다른 편집자에게 전달되는 정도다(결정 2).
- **10분간 질문 보류**: 그사이 등록이 실패해도 다시 묻지 않는다. 미리 보기에서 즉시 실패를 알리고, 폴더 메뉴로 다시 등록할 수 있다.
- **이 기능 전에 올린 폴더**: 자동으로 묻지 않는다. 폴더 메뉴 ⋯ › 「스킬로 등록」으로 찾는다. 폴더를 열 때 한 번 살펴보는 기능은 후속 후보이다.
- **개선 후보의 범위**: 등록한 위치 아래가 바뀌면 후보를 만든다. 사람이 원본을 잠깐 수정했다가 되돌려도 후보에 커밋이 쌓일 수 있다. 같은 트리면 커밋을 만들지 않으므로 완전히 되돌린 경우는 남지 않는다. 후보를 버릴지는 반영 권한자가 변형 화면에서 정한다.
- **모델 호출 상한은 서버별 적용**: 위 「여러 사용자 · 여러 대일 때」 참고.
- **겹치는 파일**: zip-as-folder(#252)와 폴더 라우트 · 영어 사전 · CHANGELOG가 겹친다. 서로 다른 위치에 추가한 것이므로 양쪽을 모두 남기면 된다(record.md 「겹침」).

## 결과

- 서버: 색인이 새 `SKILL.md`와 변경된 경로를 알린다(올린 사람도 함께 전달). 질문 상태는 행 잠금 안에서 변경되고, 열린 카드는 폴더마다 하나다(넘김 · 빠짐 포함). 등록은 기존 생성 · 공유 · 검사를 사용하고, 공유에는 확인 표시가 필요하다(409 `company_confirm` · `runs_confirm`). 같은 이름은 409/403 · 변형으로 처리한다. 등록한 위치가 바뀌면 개선 후보(변형 + 반영 요청 + 알림, 원본마다 하나)를 만든다. 호출하는 스킬 판단에는 상한이 있다. 규칙 사본 셋과 오류 문구 정규식은 삭제했다.
- 화면: 미리 보기 · 띠 · 카드 · 「설정 › 스킬 › ＋ 스킬 추가」 · 호출하는 스킬 · 한 번 더 확인 · 넘김 카드 · 휴지통으로 이동한 폴더 안내.
- 시험: 단위 FSK-U-01~08, 통합 FSK-I-01~13(실제 DB · git · 대역 deepagents, 별도 연결의 동시 요청 포함), Playwright F-FSK-00(수정 전) · 01~12(자체 스택 · 대역 모델 · 대역 deepagents, PC 1280 · 휴대폰 390 · 밤 화면), 판단 평가(실제 모델 16가지 × 3). 결과와 화면 사진은 record.md와 `openspec/specs/folder-skills/e2e/results/`에 있다.

## 결정 기록에 옮길 문장

- D-1209-NN(사용자 결정): 폴더 · ZIP에서 스킬을 「회사에 공유」로 등록할 때는 내 PC 에이전트 카드처럼 항상 한 번 더 확인한다(실행 설정이 있으면 해당 문구 사용). 서버도 확인 표시가 없으면 409(`company_confirm` · `runs_confirm`)로 거절한다.
- D-1209-NN(사용자 결정): 폴더에서 스킬로 등록한 뒤 원래 폴더의 해당 위치가 바뀌면 해당 스킬에 「새 내용으로 바꾸기」 변형 + 반영 요청을 자동으로 만들고 반영 권한자에게 알린다. 같은 원본의 열린 후보가 있으면 해당 후보를 갱신한다. 모아 보는 목록은 skill-fork-lifecycle에서 담당한다.
- D-1209-NN(사용자 결정): 스킬 등록 여부를 묻는 카드는 폴더마다 하나다. 다른 사람이 새로 올리면 기존 카드는 「다른 사람에게 넘김」으로 닫고 새로 올린 사람에게 카드 하나를 보낸다.
- D-1209-NN(위임 판단): 호출하는 스킬 판단은 한 사람 1분 20번 · 한 회사 1분 200번(앱 서버마다)까지이며, 상한을 넘으면 대기시키지 않고 「확인 못 함」으로 처리한다. 질문 카드는 업로드 요청을 보낸 사람에게 우선 전달한다.
