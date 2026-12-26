## ADDED Requirements

### Requirement: 저장소의 폴더 하나만 가져올 수 있다
시스템은 `POST /api/folders/github` 에 `subfolder: true` 가 오면 저장소 전체가 아니라 주소가 가리키는 폴더 하나만 가져와야 한다(SHALL). 바깥 스킬은 대개 저장소 하나에 여러 개가 폴더로 들어 있어서, 스킬 하나를 가져오려고 저장소 전체를 받지 않게 하려는 것이다(스펙 `project-goals` 의 「가져오기」가 쓴다). `subfolder` 가 없으면 지금까지처럼 그 브랜치 전체를 받는다(SHALL). 「새 폴더」 창에는 이것을 고르는 칸이 없다.

- **주소**: `https://github.com/<소유자>/<저장소>/tree/<브랜치>/<폴더>` 에서 브랜치 뒤의 부분이 폴더다. 브랜치 이름에 `/` 가 있어도 된다. 파일의 주소(`…/blob/<브랜치>/<폴더>/SKILL.md`)이면 그 파일이 든 폴더로 읽는다. 폴더 부분이 없으면 저장소 전체다.
- **들어오는 것**: 그 폴더의 파일과 하위 폴더가 새 폴더의 맨 위가 된다. 그래서 그 폴더에 `SKILL.md` 가 있으면 「내용을 보고 정하기」에서 스킬이 된다. 저장소의 다른 폴더와 맨 위의 `README.md` 는 오지 않는다.
- **라이선스**: 그 폴더에 라이선스 · 고지 파일(`LICENSE` · `LICENCE` · `COPYING` · `NOTICE`, 끝에 `.md` · `.txt` 가 붙은 것 포함, 대소문자 가리지 않음)이 하나도 없으면 저장소 맨 위의 그런 파일을 함께 넣는다. 그 폴더에 자기 것이 있으면 그것만 둔다. `COPYING` 은 끝에 아무것도 붙지 않은 이름만 본다.
- **이름과 기록**: 이름을 적지 않으면 폴더의 이름을 쓴다(저장소 이름이 아님). 가져온 곳에 그 폴더(`origin.dir`)와 저장소의 실제 커밋 번호가 남고, 커밋 글에도 `…/tree/<브랜치>/<폴더>` 가 적힌다.
- **다시 받기**: 「GitHub 에서 다시 받기」도 그 폴더만 새 판으로 받는다. 그 폴더에서 지워진 파일은 여기서도 지워진다. 받을 수 있는 조건은 지금 규칙과 같다.
- **거절**: 「GitHub 와 동기화」로는 폴더 하나를 가져올 수 없다(400 `gh_bad_folder`). `..` · `.` · `.git` 이 든 경로, 역슬래시나 제어 문자가 든 경로, 400자를 넘는 경로도 400 `gh_bad_folder` 다. 저장소에 없는 폴더이면 받는 중에 실패하고 까닭(`gh_no_folder`)이 남는다.

한도 · 비공개 저장소의 연결 · 받을 수 있는 곳 · 하위 저장소와 LFS 처리는 이 스펙의 다른 요구를 그대로 따른다.

#### Scenario: GH-I-11 폴더 하나가 스킬로 들어온다
- **GIVEN** 저장소의 맨 위에 `LICENSE` 와 `README.md`, `skills/` 아래에 스킬 폴더가 셋 있다
- **WHEN** 그중 하나의 주소를 `subfolder: true` 로 가져온다
- **THEN** 새 폴더에는 `LICENSE` · `SKILL.md` · `refs/a.md` 만 있고, 이름은 그 스킬 폴더의 이름이며, 유형은 스킬이다
- **AND** 가져온 곳에 `skills/<이름>` 과 40자리 커밋 번호가 남는다

#### Scenario: GH-I-11 SKILL.md 의 주소 · 자기 라이선스가 있는 폴더
- **WHEN** `…/blob/main/skills/own/SKILL.md` 를 가져오고, 그 폴더에 `LICENSE.txt` 가 있다
- **THEN** 폴더 `skills/own` 으로 읽어 `LICENSE.txt` 와 `SKILL.md` 만 들어온다. 저장소 맨 위의 `LICENSE` 는 더하지 않는다

#### Scenario: GH-I-11 다시 받기
- **GIVEN** 그 폴더에서 `refs/a.md` 가 지워지고 `SKILL.md` 가 바뀐 새 커밋이 저장소에 있다
- **WHEN** 「GitHub 에서 다시 받기」를 한다
- **THEN** 폴더에는 새 `SKILL.md` 와 `LICENSE` 만 있다. 다른 스킬 폴더는 들어오지 않는다

#### Scenario: GH-I-11 거절과 예전 그대로
- **WHEN** 오르는 경로(`main/../etc`)나 `.git` 이 든 경로를 읽거나, 동기화(`mode: 'sync'`)로 폴더 하나를 가져오려 한다
- **THEN** 400 `gh_bad_folder` 로 거절한다
- **AND** 저장소에 없는 폴더는 「실패」가 되고 까닭이 `gh_no_folder` 다
- **AND** 같은 주소를 `subfolder` 없이 가져오면 브랜치 전체가 들어온다

#### Scenario: F-PGO-06 추천 화면에서 가져온 스킬
- **WHEN** 목표 화면의 바깥 후보에서 「가져오기」를 누르고 확인한다
- **THEN** 새 폴더에는 그 스킬의 `SKILL.md` · `template.md` 와 저장소의 `LICENSE` 만 있다
- **AND** 가져온 사람이 공유하기 전에는 다른 사람의 폴더 목록에 보이지 않는다(사진 `openspec/specs/project-goals/e2e/results/f-pgo-06-imported.png`)
