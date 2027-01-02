# Gemini 딥리서치 — 데이터 레이크하우스 및 컬럼형 저장소 도입 검토 보고서

- 갈래: Gemini 딥리서치(독립 보고서 — 다른 갈래 결론을 주지 않음)
- 길: web · gemini.google.com Deep Research(u/1)
- 참조: https://gemini.google.com/u/0/app/4abaa41211961a56
- 시작: 2026-12-27 12:32:48 · 끝: 12:37:07 · 걸린 시간: 4.3분
- 도구: tech-spike/scripts/gemini_deep_research.py

## 질문

> # 조사 요청 — data-lakehouse-research / columnar-store
> 
> 이 글만 보고 조사한다. 다른 갈래(웹 · 제품 · 오픈소스 · Gemini · codex)의 결론은 일부러 주지 않는다.
> 
> ## 우려(검토자 원문)
> 
> > 기존에 프로세스 실행 데이터를 정보를 알아서 쌓도록 하는 기능이 있었다. 그 기반과 아래방식: parquet file 방식의 데이터레이크하우스 방식으로 확장하여 데이터 관리시 집계와 자주 볼 컬럼만 지정하여 rdb 사용을 극히 줄일 방법을 고민해보자. 심지어 데이터 복제본을 아예 만들지 않을 방법은 없는가? 물론 parquet file 자체는 append only로 하나의 복제본정도는 생기겠지만. 아니면 이게 더 복잡한 구조일까? 한번 조사해보자:
> > (이어지는 레이크하우스 설명 전문은 proposal.md 「요청」)
> 
> ## 질문 · 가설 · 판정 기준
> 
> 1. (Q1) 같은 값이 몇 곳에 저장되고 어느 것을 없앨 수 있나. — 가능: 없앨 수 있는 사본이 전체 용량의 절반을 넘음 · 불가: 10% 미만. 코드 읽기 + 합성 자료로 용량을 잰다.
> 2. (Q2) 사본 없이 원본 기록(JSON)을 뷰 · 식 색인 · 저장된 집계로 읽을 수 있나. — 가능: 1백만 건에서 한 건 보기 50ms · 집계 1초 이하이고 고치기 · 필수 · 관계도 지킴 · 불가: 집계가 5초(제품 상한)를 넘거나 고치기 · 관계를 지키지 못함.
> 3. (Q3) Parquet 에 원본, RDB 에 자주 보는 칸과 집계만 두면 언제부터 이득인가. — 가능: 어떤 규모부터 용량이 1/3 이하이면서 집계가 더 빠르고, 한 건 보기 · 고치기가 100ms 이하 · 불가: 1백만 건에서도 RDB 만으로 5초 상한 안.
> 4. (Q4) 고치기 · 개인정보 삭제 · 회사별 권한 · 한 건 보기를 파일에서 어떻게 하나. — 가능: 한 건 삭제가 1분 안에 파일에서 실제로 사라짐 · 불가: 파일 전체를 다시 써야만 함.
> 5. (Q5) 새 칸을 더할 때 지난 자료 다시 계산이 쉬워지나. — 1백만 건에서 새 칸 채우는 시간과 늘어난 용량을 견준다.
> 6. (Q6) 운영할 것이 얼마나 느나. 작은 설치판(수천~수만 건)에서도 감당되나. — 새로 늘어나는 상시 프로세스 · 정기 작업의 수로 센다.
> 
> ## 설계 발췌(design.md 에서 우려와 닿는 결정만)
> 
> 지금 구조(중립적으로 적음):
> 
> - 업무 시스템은 PostgreSQL 15 하나를 쓴다. 단계 하나가 끝나면 작업 기록 테이블에 결과가 JSON(jsonb)으로 한 번 남는다. 이것이 원본 기록이고 업무 화면과 실행 엔진이 계속 읽는다.
> - 뒤에서 주기적으로 끝난 단계를 읽어(프로세스 트랜잭션 밖 · 폴링 · 같은 key 로 한 번만) 회사마다의 실제 테이블(스키마 분리, 타입 · 필수 · 외래 키 · 제약 있음)에 넣는다. 이 느슨한 연결은 유지한다.
> - 회사 테이블은 사람이 화면에서 직접 고친다. 고친 값은 원본 단계 기록에는 없다. 모든 바뀜은 같은 트랜잭션의 트리거로 변경 기록(전 · 후 jsonb)에 덧붙는다.
> - 되돌리기용으로 하루 한 번 테이블 전체를 같은 DB 안에 사본으로 뜬다(최근 7벌, 회사마다 상한 2GB).
> - 통계는 정해진 조회 계획 → SQL(묶기 · 합계 · 기간), 시간 상한 5초. 권한은 서버가 회사 · 사람(자기 건만) · 민감 칸 단위로 건다.
> - 개인정보 삭제: 행의 값, 변경 기록의 값, 사본의 값까지 그 자리에서 비운다.
> - 규모: 대부분은 서버 한 대에 설치한 수천~수만 건, 큰 회사는 수백만 건 이상. 오브젝트 저장소(S3 호환)는 설치판에도 있다. 앱 서버는 Node.js, 데이터 전담 운영자는 없다.
> - 새 칸을 더하면 지난 단계 기록에서 다시 읽어 채운다. 뜻을 분류하는 칸은 정규식이 아니라 언어 모델이 판단한다.
> 
> 비교할 안: 가) 지금 그대로 · 나) 회사 테이블을 없애고 원본 JSON 을 뷰 · 식 색인 · 저장된 집계(materialized view)로 읽기 · 다) 원본을 Parquet 파일로 두고 RDB 에는 자주 보는 칸과 집계만(표 형식 없이) · 라) Iceberg · Delta Lake · DuckLake 같은 표 형식과 조회 엔진(DuckDB, pg_duckdb, pg_lake 등) · 더 좋은 안이 있으면 더함.
> 
> ## 바라는 답
> 
> - 질문마다 가능 · 조건부 가능 · 불가 · 모름과 근거. 수치에는 출처(링크 · 날짜 · 조건)를, 직접 잰 값과 남이 발표한 값을 나눠서.
> - 같은 문제를 푼 제품 · 오픈소스(라이선스 · 성숙도 · 공개 성능 수치).

## 보고서

### 데이터 레이크하우스 및 컬럼형 저장소 도입 검토 보고서

검토 결과, 현재 PostgreSQL 15 단일 구조에서 복제본을 완전히 없애면서 원본 JSON만 뷰·색인·집계로 읽는 방안(나안)은 '불가'이며, **표 형식 없는 Parquet이나 Iceberg·Delta Lake·DuckLake 같은 레이크하우스를 모든 설치판에 일괄 도입하는 방안(다안·라안) 역시 작은 설치판의 운영 부담과 1분 내 물리 삭제 불가 때문에 권장되지 않는다**. 용량 절감 효과가 가장 큰 지점은 파일 전환 자체가 아니라 DB 내부의 하루 1회 7벌 전체 사본 제거(100만 건 이하·원본 0.8–2.5 KB 가정 시 전체 용량의 약 51–67% 추정)이며, 수백만 건 이상 대형 고객사에 한해서만 선택적으로 Parquet + DuckDB 계열을 얹는 2단계 접근(마안)이 가장 합리적이다[1].

이 보고서의 수치는 **합성 모델링 추정치**(코드베이스·실데이터 미제공 상태에서 설계 발췌와 PostgreSQL 15 공식 오버헤드 규칙을 조합한 이론 계산)와 **남이 발표한 외부 벤치마크·공식 문서 수치**로 구분해 표기했다. 실제 회사 데이터 크기 분포, 수정 빈도, 100만 건 단일 DB 쿼리 지연은 대상 코드베이스와 운영 데이터가 없어 **직접 측정하지 못했음**을 밝힌다.

#### 질문별 판정 요약

| 질문 | 판정 | 핵심 근거 | 수치 구분 |
| --- | --- | --- | --- |
| Q1. 같은 값이 몇 곳에 저장되고 어느 것을 없앨 수 있나 | **조건부 가능** | 회사 테이블 + 일 1회 DB 사본 7벌이 전체 용량의 36.5–76.0%를 차지(100만 건 이하·0.8–2.5 KB 기준 사본 7벌만으로 **51.4–66.5%**). 단, 사람이 고친 값은 원본 JSON에 없어 회사 테이블 자체는 제거 불가. | 합성 모델링 추정치[1] |
| Q2. 사본 없이 원본 JSON을 뷰·식 색인·저장된 집계로 읽을 수 있나 | **불가** | 원본 기록은 append-only라 수정값·필수·외래 키 제약 유지 불가. 2 KB 초과 `jsonb`는 TOAST 오버헤드가 크며, 일반 MV는 실시간 반영 불가·`pg_ivm`은 SQL 기능 제약이 큼. | 외부 벤치마크·공식 문서[3] |
| Q3. Parquet(원본) + RDB(자주 보는 칸·집계)는 언제부터 이득인가 | **조건부 가능** | 100만 건 이하에서는 RDB 단독으로도 5초 상한 안에 들어올 가능성이 높음. **수백만 건 이상**부터 용량(3–12× 절감)과 복잡한 집계 속도(9–38×)에서 뚜렷한 이득 발생. | 합성 모델링[1] + 외부 벤치마크[6] |
| Q4. 고치기·개인정보 삭제·권한·한 건 보기를 파일에서 어떻게 하나 | **불가** | "1분 내 파일에서 물리적 삭제" 기준 미충족. Plain Parquet은 파일 재작성 필수, Iceberg·Delta·DuckLake도 삭제 마킹 후 컴팩션·스냅샷 만료·보존 기간(Delta 기본 7일 등) 경과가 필요함. | 외부 공식 문서·실험 블로그[2] |
| Q5. 새 칸을 더할 때 지난 자료 다시 계산이 쉬워지나 | **조건부 가능** | 단순 계산 컬럼은 Parquet 재작성이 유리하나, **언어 모델(LLM) 분류 칸**은 추론 지연이 전체 시간의 89.3–99.4%를 지배해 저장소 변경의 실익이 거의 없음. | 합성 모델링 추정치[1] + 공식 FAQ[11] |
| Q6. 운영 요소가 얼마나 느나, 작은 설치판에서 감당되나 | **조건부 가능** | Iceberg·Delta는 카탈로그·사이드카 프로세스(1–2개)와 정기 유지보수 작업(3–5개)이 추가됨. DuckLake는 PG를 카탈로그로 써 프로세스는 줄지만 여전히 5–6단계 유지보수 체인이 필요함. | 외부 공식 문서[9] |

#### Q1. 중복 저장 구조와 제거 가능 용량

**판정: 조건부 가능** (단, 제거 대상의 핵심은 원본 JSON이 아니라 **DB 내 일 1회 전체 사본 7벌**이다.)

현재 설계에서 같은 값은 최대 4곳에 저장된다. 첫째, 단계 종료 시 남는 원본 작업 기록 테이블(`jsonb`). 둘째, 폴링으로 적재되고 사람이 직접 수정하는 회사별 실제 테이블(타입·제약·외래 키 보유). 셋째, 모든 변경 시 트리거로 쌓이는 변경 기록(`전·후 jsonb`). 넷째, 되돌리기용으로 하루 한 번 뜨는 같은 DB 안의 전체 테이블 사본(최근 7벌, 회사당 상한 2GB)이다.

실제 코드베이스와 운영 DB 샘플이 없어, PostgreSQL 공식 저장 구조 규칙(페이지 헤더 24바이트, `HeapTupleHeaderData` 23바이트 + 정렬/라인포인터 등)[16]과 ClickHouse 엔지니어링 문서가 인용한 TOAST `pglz` 평균 압축률(1.5–3×)[17]을 반영한 **합성 모델링 추정치**로 규모별 용량을 계산했다[1]. 단일 회사, 원본 `jsonb` 2.5 KB(TOAST 압축비 0.45), 수정률 30%(행당 평균 1.5회 수정), Zstd Parquet/원본 JSON 비율 0.22를 가정한 결과는 다음과 같다[1].

| 행 수 (단일 회사) | 원본 단계 기록 | 회사 테이블 | 변경 기록 | DB 내 사본 7벌 (2GB 상한) | DB 총합 | 사본 7벌 비중 | 회사+사본 비중 | Parquet 환산 크기 | DB총합 / Parquet |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 5,000건 | 6.4 MB | 2.2 MB | 1.1 MB | 15.6 MB | 25.3 MB | **61.7%** | 70.5% | 2.6 MB | 9.65× |
| 50,000건 | 63.8 MB | 22.3 MB | 10.8 MB | 156.2 MB | 253.1 MB | **61.7%** | 70.5% | 26.2 MB | 9.65× |
| 1,000,000건 | 1,275.1 MB | 446.3 MB | 216.3 MB | 2,048.0 MB | 3,985.7 MB | **51.4%** | 62.6% | 524.5 MB | 7.60× |
| 5,000,000건 | 6,375.3 MB | 2,231.6 MB | 1,081.5 MB | 2,048.0 MB | 11,736.4 MB | **17.5%** | 36.5% | 2,622.6 MB | 4.48× |

민감도 분석(합성 모델링 추정치)에서는 원본 JSONB 크기에 따라 비중이 크게 달라진다. 원본 `jsonb`가 0.8 KB(2 KB 미만 인라인 저장[3])로 작을 때 DB 내 사본 7벌 비중은 5만 건 **66.5%**(회사+사본 76.0%), 100만 건 **56.6%**(회사+사본 68.9%)로 올라간다[1]. 반대로 원본 `jsonb`가 6.0 KB(대용량 TOAST)이면 사본 7벌 비중은 5만 건 **49.8%**(회사+사본 56.9%), 100만 건 **39.4%**(회사+사본 48.0%)로 내려가며 원본 단계 기록(100만 건 기준 2,491.0 MB)이 주된 저장 비중을 차지한다[1].

이 결과는 두 가지 한계를 드러낸다. 하나는 **없앨 수 있는 사본이 전체의 절반을 넘는 구간(수천~100만 건)은 회사당 2GB 상한에 도달하기 전인 "일 1회 전체 사본 7벌" 때문**이라는 점이며, 500만 건처럼 상한에 걸린 대형 회사에서는 비중이 17.5%로 낮아진다[1]. 다른 하나는 회사 테이블에 사람이 직접 고친 값이 들어가므로 **회사 테이블을 통째로 없애는 것은 불가능**하며, 실제로 없앨 수 있는 것은 DB 내부의 일 1회 전체 사본 7벌과 변경 기록의 중복(`전·후 jsonb` 전체 저장 → 변경된 컬럼 diff만 저장)이다.

#### Q2. 사본 없는 원본 JSON 직접 읽기(뷰·식 색인·저장된 집계)

**판정: 불가**

이 접근법(나안)은 판정 기준인 무결성(수정·필수·관계)과 **성능(TOAST·집계·갱신)** 양쪽에서 설계 요구와 충돌한다.

첫째, **고치기·필수·외래 키 제약 위반**이다. 원본 단계 기록 테이블은 프로세스 실행 결과가 `jsonb`로 한 번 남는 기록이며 업무 화면과 실행 엔진이 계속 참조한다. 사람이 화면에서 고친 값은 원본 단계 기록에 존재하지 않으므로, 회사 테이블을 없애고 원본 `jsonb` 위의 뷰(View)로 대체하면 사용자가 수정한 값을 저장할 곳이 사라지고, 타입 강제·NOT NULL·외래 키(FK) 같은 관계형 제약을 PostgreSQL 엔진 수준에서 유지할 수 없다.

둘째, **대용량 JSONB와 집계·색인 오버헤드**이다. PostgreSQL에서 `jsonb` 값이 약 2 KB를 넘으면 TOAST 테이블에 분리·압축 저장되어 스캔과 추출 시 비용이 커진다[3]. 남이 발표한 외부 벤치마크(Aleksei Aleinikov 개인 기술 블로그, 2,000만 건 기준)에서 PostgreSQL 19의 JSON 추출 집계(Q5)는 **3,851.4 ms**(cold 4.07 s)가 걸려 DuckDB 2.0.1 Native(**421.5 ms**) 및 Parquet(**426.0 ms**) 대비 약 9배 느렸다[6]. 또한 JSON 내부 검색을 위해 GIN 인덱스를 걸면 인덱스 크기가 폭증할 수 있다(Reddit 커뮤니티 사용자 보고, PG 17·28 KB 중첩 JSONB 기준 테이블 1.5 MB 대비 GIN 인덱스 **11 MB, 약 7배 팽창**)[19].

셋째, **저장된 집계(Materialized View)와 `pg_ivm`의 한계**이다. 일반 Materialized View는 갱신 전까지 최신 데이터를 반영하지 못한다[20]. 대안인 `pg_ivm`(PostgreSQL 13–19 지원)은 트리거 기반으로 즉시 갱신되지만, 공식 저장소와 기술 문서 기준으로 `WINDOW` 함수, `UNION`/`INTERSECT`/`EXCEPT`, `LIMIT`/`OFFSET`, 다수의 `HAVING` 절, 파티션 테이블·외부 테이블 기반 뷰를 지원하지 않으며 집계 함수도 `SUM`, `COUNT`, `MIN`, `MAX`, `AVG` 등 단순 형태에 한정된다[4]. 또한 트리거 유지 비용 때문에 대량 쓰기 지연이 커지는데, StackOverflow 사용자 실측 사례에서는 집계 트리거 추가 시 100만 건 insert가 **30초에서 3분으로 6배** 느려졌다[21].

#### Q3. Parquet(원본) + RDB(자주 보는 칸·집계)의 손익분기점

**판정: 조건부 가능** (단, **수백만 건 이상 대형 고객사**부터 이득이며 수천~수만 건 설치판에서는 이득이 없다.)

용량 측면에서 합성 모델링 추정치(2.5 KB `jsonb`, 단일 회사)를 보면, **원본 단계 기록 테이블만 Parquet으로 옮길 때**의 비율(`StepLog / Parquet`)은 2.43×로(Parquet이 약 41% 크기) 판정 기준인 1/3 이하(3× 이상 절감)에 약간 못 미친다[1]. 다만 원본이 0.8 KB로 작아 TOAST 압축을 받지 못하는 구간에서는 `StepLog / Parquet` 비율이 4.77×로 1/3 이하가 되며, 일 1회 DB 내 사본까지 합친 전체 DB 대비 비율(`Total / Parquet`)은 100만 건 **7.60×**, 500만 건 4.48×로 크게 벌어진다[1]. 외부 공개 벤치마크 수치(남이 발표한 값)도 데이터 구조에 따라 3배에서 12배 이상의 차이를 보인다.

| 출처 (성격 · 조건) | 데이터 규모 | RDB(PostgreSQL) 크기 | 컬럼형 / Parquet 크기 | 용량 배율 |
| --- | --- | --- | --- | --- |
| Aleksei Aleinikov (개인 기술 블로그, PG 19 vs DuckDB 2.0.1)[6] | 2,000만 건 + 5만 테넌트 | 3,051.77 MiB | ZSTD Parquet 239.55 MiB (8샤드) | **12.7×** |
| ThinkingLoop (개인 기술 블로그, 덤프 기준)[7] | 1,000만 건 | PG dump 2.1 GB | DuckDB 파일 640 MB | **3.3×** |
| ClickHouse 엔지니어링 문서 (일반 추정치)[17] | 분석 데이터 일반 | TOAST + `pglz` 기준 | — | 1.5–3× 압축 수준 |
| 합성 모델링 추정치 (2.5 KB `jsonb`, 단일 회사)[1] | 100만 건 | 원본 1,275.1 MB / 전체 3,985.7 MB | ZSTD Parquet 524.5 MB | 원본 **2.43×** / 전체 **7.60×** |

집계 속도 측면에서 Aleksei Aleinikov의 2,000만 건 벤치마크(남이 발표한 값)를 보면, PostgreSQL 19는 단순 롤업(Q1) 597.9 ms, 72시간 필터(Q2) 52.9 ms, 5만 테넌트 Top-20(Q3) 748.3 ms였으나 Star JOIN + 7일 윈도우(Q4) **3,558.4 ms**, 2,000만 건 JSON 추출(Q5) **3,851.4 ms**로 제품 상한(5초)에 근접했다[6]. 반면 DuckDB 2.0.1이 로드 시간 0초로 같은 ZSTD Parquet을 직접 읽었을 때는 Q1 **83.2 ms**, Q2 **8.9 ms**, Q3 **130.1 ms**, Q4 **183.3 ms**, Q5 **426.0 ms**를 기록했다[6].

반대로 한 건 보기와 수정(100 ms 이하 기준)은 자주 보는 칸과 수정 칸이 RDB(PostgreSQL)에 남아 있는 한 PK 인덱스로 수 ms 안에 처리되어 기준을 충족한다. 단, S3 위 Parquet 파일에 직접 큰 조회를 던지면 HTTP 요청 왕복과 파일 오픈 비용 때문에 수 초 이상 걸릴 수 있다(예: Reddit 사용자 보고 사례에서 Go + DuckDB 1.5.3이 S3 교차 계정 Parquet에서 약 500만 행을 읽는 쿼리에 10초 소요)[22].

종합하면, **100만 건 이하의 단일 회사 규모에서는 정해진 SQL 집계 대부분이 RDB(PostgreSQL 15) 단독으로도 5초 상한 안에 들어올 가능성이 높다**. 따라서 Parquet 분리 아키텍처의 실질적 손익분기점은 단일 회사 수백만 건 이상(또는 힙+인덱스가 메모리를 초과할 때)이며, 수천~수만 건 수준의 일반 설치판에서는 실익보다 구현·운영 비용이 크다.

#### Q4. 파일에서의 수정, 개인정보 삭제, 권한, 단건 조회

**판정: 불가** (판정 기준: "한 건 삭제가 1분 안에 파일에서 실제로 사라짐" vs "불가: 파일 전체를 다시 써야만 함")

파일(Parquet) 기반 구조에서는 **요청 후 1분 이내에 대상 개인정보가 디스크나 오브젝트 저장소에서 물리적으로 완전히 제거되는 조건**을 만족하기 어렵다. 각 포맷별 삭제·보존 동작은 다음과 같다.

| 저장 방식 | 행 단위 수정·삭제 동작 | 물리적 바이트 삭제 조건 및 기본 지연 |
| --- | --- | --- |
| **Plain Parquet (다안)** | 불변(immutable) 파일이라 행 단위 UPDATE/DELETE 불가[24]. | 대상 행이 포함된 Parquet 파일 전체를 읽고 제외해 다시 써야 함[24]. |
| **Apache Iceberg (라안)** | Copy-on-Write(CoW)는 파일 전체 재작성, Merge-on-Read(MoR)·v3 삭제 벡터는 삭제 마킹만 추가[8]. | 개발자 실험 블로그(4,000만 건)에서 1명 CoW 삭제 시 **26개 파일(640 MB) 재작성 및 원본 26개 잔존**[2]. MoR·삭제 벡터도 컴팩션(`rewrite_data_files`)과 스냅샷 만료가 끝나야 물리 삭제됨[2]. |
| **Delta Lake (라안)** | 삭제 벡터 활성 시 `DELETE`는 메타데이터에 소프트 삭제 마킹만 기록[10]. | `REORG TABLE ... APPLY (PURGE)` 재작성 후 **`delta.deletedFileRetentionDuration`(기본 7일)** 경과 뒤 `VACUUM` 실행 필수. 트랜잭션 로그는 기본 **30일**(`delta.logRetentionDuration`) 보존[10]. |
| **DuckLake (라안)** | 시간여행 기능 때문에 삭제·드롭 시에도 기본 동작으로는 파일 미삭제[28]. | `ducklake_rewrite_data_files` → `ducklake_expire_snapshots` → `ducklake_cleanup_old_files` 유지보수 체인 실행 필수[9]. |
| **S3 호환 저장소 버전 관리** | 위 삭제 작업을 마쳐도 버전 관리 활성 시 Delete Marker만 생성[2]. | 수명 주기 정책(`NoncurrentVersionExpiration`) 만료 전까지 이전 객체 복구 가능[2]. |

암호화 키를 삭제해 복호화를 막는 **Crypto-shredding**은 우회책이 될 수 있으나, 암호화된 컬럼은 SQL `WHERE`/`GROUP BY`가 불가능해지고 키 저장소 백업 보존(예: DynamoDB PITR 최대 35일) 문제까지 함께 관리해야 한다[2]. 따라서 개인정보 삭제 의무를 확실히 지키려면 **애초에 개인 식별자(PII)를 Parquet이나 레이크하우스에 넣지 않고 RDB 매핑 테이블에만 저장**하여 RDB에서 즉시 파기하는 설계가 가장 안전하다[2].

권한 제어(회사·사람·민감 칸) 역시 Parquet 파일 자체에는 내장되어 있지 않으므로 Node.js 앱 서버가 경로 프리픽스 분리와 쿼리 조건을 강제해야 한다. 반면 PostgreSQL 내부에서는 Row-Level Security(RLS)로 DB 엔진이 회사 격리를 강제할 수 있으며, 외부 벤치마크(Kanopy Labs 블로그, PG 16·500만 건·인덱스 구비 조건)에서 RLS 정책 평가 오버헤드는 **0.05–0.2 ms(전체 쿼리의 1% 미만)** 수준으로 보고되었다[30]. 단, `tenant_id` 선두 복합 인덱스가 없으면 순차 스캔으로 인해 2 ms vs 200 ms+ (약 100배)까지 느려질 수 있다[30].

#### Q5. 새 칸 추가 시 지난 자료 재계산

**판정: 조건부 가능** (단, **언어 모델(LLM) 분류 칸은 저장소 선택과 무관하게 추론이 병목**이다.)

새 칸을 추가할 때의 비용은 계산 방식에 따라 둘로 갈린다. 정규식·단순 식·매핑 테이블 조인 같은 **비-LLM 파생 컬럼**이라면 Parquet + DuckDB가 유리할 수 있다. 100만 건 규모의 524.5 MB Zstd Parquet 파일은 필요한 컬럼만 스캔·재작성하면 되며, PostgreSQL에서 100만 행 전체를 `UPDATE`할 때 발생하는 죽은 튜플(dead tuple), 인덱스 갱신, autovacuum 부하를 피할 수 있다[1].

그러나 설계 발췌대로 **뜻을 분류하는 칸을 언어 모델(LLM)이 판단**한다면 저장소 차이는 미미하다. 합성 모델링 추정치로 100만 건을 LLM에 질의해 채우는 시간과 PostgreSQL 쓰기 시간(보수적으로 120초 가정)을 비교하면 다음과 같다[1].

| LLM API 처리량 가정 | 100만 건 LLM 추론 시간 | PG 쓰기 가정 시간 | 전체 중 LLM 비중 |
| --- | --- | --- | --- |
| 50 req/s (일반 API 티어) | 20,000초 (**5.56시간**) | 120초 | **99.4%** |
| 200 req/s (중상위 API 티어) | 5,000초 (**1.39시간**) | 120초 | **97.7%** |
| 1,000 req/s (매우 낙관적 고티어) | 1,000초 (**0.28시간**) | 120초 | **89.3%** |

실제 OpenAI Batch API 공식 FAQ는 모델당 최대 100만 건의 **임베딩 요청** 큐잉을 안내하며[11], OpenAI·Anthropic·Google의 배치 처리는 **최대 24시간 내 완료**(대부분 1시간 내외~수 시간)를 목표로 안내한다[12]. 따라서 LLM 분류 칸을 다시 채우는 작업이 주된 경우, Parquet 전환으로 수 초~수 분을 아끼는 것은 전체 소요 시간의 1% 미만일 수 있다.

#### Q6. 운영 요소 증가와 소규모 설치판 감당 가능 여부

**판정: 조건부 가능** (전담 데이터 운영자가 없는 환경에서는 **가안·마안** 외에 복잡한 레이크하우스 운영을 감당하기 어렵다.)

각 안별로 새로 늘어나는 상시 프로세스와 정기 유지보수 작업 수는 다음과 같다.

| 비교 안 | 새로 늘어나는 상시 프로세스 | 새로 늘어나는 정기 작업 | PostgreSQL 15 호환성 및 운영 특이사항 |
| --- | --- | --- | --- |
| **가) 지금 그대로** | **0개** | **0개** (기존 폴링 + 일 1회 사본 유지) | 단일 DB로 가장 단순. 단, 사본 7벌로 인한 용량 낭비 존재[1]. |
| **나) 원본 JSON 뷰·MV** | **0개** | 1개 (`REFRESH MV`) | **불가 판정**(수정·FK 유지 불가)[4]. |
| **다) Plain Parquet + RDB** | **0개** (`@duckdb/node-api` 임베디드) | **2–3개** (Parquet 적재 배치, 소형 파일 병합, 삭제 반영 재작성) | Node.js 연결당 동시 1쿼리 락, 일부 동기 API 이벤트 루프 차단 주의[33]. 2025년 9월 npm 악성코드 침해 이력(CVE-2025-59037, v1.3.3) 존재 → 버전 고정 필수[34]. |
| **라-1) Iceberg / Delta** | **1–2개** (카탈로그 서버 또는 `pgduck_server` 사이드카 / `moonlink` 워커) | **3–5개** (컴팩션, 스냅샷 만료, 고아 파일 정리, 삭제 벡터 purge/reorg) | `pg_lake`는 공식 기준 **PG 16–19** 지원(PG 15 미지원)[36]. `pg_mooncake`는 `wal_level=logical` 필수[15]. |
| **라-2) DuckLake** | **0개** (PG를 카탈로그로 재사용) | **5–6단계 체인** (flush → expire → merge → rewrite → cleanup → orphans) | 카탈로그 별도 운영은 없지만 유지보수 파이프라인 누락 시 삭제 데이터 영구 잔존[9]. |
| **마) PG 15 최적화 + 대형사 한정 DuckDB(제안)** | **0개** (소형 설치판) / **0–1개** (대형 설치판) | **0–1개** (증분 백업/WAL 아카이빙; 대형사만 Parquet 내보내기) | 소규모 설치판(수천~수만 건) 부담 없음. `lz4` TOAST 전환으로 PG 15에서 즉시 효과. |

특히 현재 사용 중인 **PostgreSQL 15** 버전은 최신 분석 확장 생태계와의 호환성 제약이 크다. `pg_lake`는 PG 16–19만 지원하며, `TimescaleDB Hypercore`와 `Citus 14` 역시 최신 릴리스가 PG 16–18에 맞춰져 있다[36]. 따라서 라안을 도입하려면 PostgreSQL 메이저 업그레이드 부담까지 함께 감당해야 한다.

#### 주요 제품 및 오픈소스 비교

데이터 레이크하우스 및 PostgreSQL 분석 확장 영역에서 같은 문제를 다루는 주요 오픈소스의 라이선스, 성숙도(공개 시점 기준), 공개 성능 수치는 다음과 같다.

| 제품 / 오픈소스 | 라이선스 | 최신 릴리스 / 성숙도 | PG 15 지원 | 공개 성능 수치 및 핵심 특징 |
| --- | --- | --- | --- | --- |
| **DuckDB** (`@duckdb/node-api`) | MIT[39] | v1.5.6(Node API) / v2.0.x (높음, SO 2025 사용률 3.3%)[40] | 해당 없음 (임베디드) | 2,000만 건 ZSTD Parquet 집계 8.9–426.0 ms, PG 19 대비 9–38× 빠름(외부 블로그)[6]. TPC-H SF 100,000 완주(공식 발표)[40]. |
| **pg_duckdb** | MIT[36] | v1.1.1 (2025-12-18) / v1.2.x (DuckDB Labs·MotherDuck)[36] | **지원** (PG 14–19)[42] | PG 프로세스 내 DuckDB 내장, 기존 힙 테이블 및 외부 Parquet/Iceberg 조회 가속[36]. |
| **pg_lake** | Apache-2.0[14] | v3.5.10 (2026-10-27, Snowflake-Labs)[36] | 미지원 (PG 16–19)[36] | PG 트랜잭션 안에서 Iceberg 테이블 생성·수정. 별도 사이드카 `pgduck_server` 필요[14]. |
| **pg_mooncake** | MIT (`moonlink`은 BSL-1.1 + 예외)[38] | PGSTY 포크 v0.3.4 (2026-11-24)[38]; 원작사는 Databricks 인수(2025-10)[45] | **지원** (PGSTY 0.3.4, PG 15–19)[38] | 논리 복제 기반 Iceberg 컬럼스토어 미러. 외부 REST 카탈로그·`wal_level=logical` 필요[15]. |
| **DuckLake** | MIT[46] | Spec 1.1 / ext 2.0 (2026-10-21, 2025-05 공개)[48] | PG를 카탈로그 DB로 활용[49] | 메타데이터를 SQL DB(PG 등)에 저장하고 데이터는 Parquet에 두는 단순화 포맷[46]. 신생 생태계. |
| **Apache Iceberg** | Apache-2.0[50] | v1.12.0 (2026-09-29), v3 스펙(삭제 벡터 등)[51] | 엔진 의존 | 가장 넓은 멀티엔진 호환성과 벤더 중립 거버넌스. 메타데이터 계층 및 컴팩션 복잡도 높음[51]. |
| **Delta Lake** | Apache-2.0[50] | v4.4.0 (2026-08-20, Linux Foundation)[50] | 엔진 의존 | 삭제 벡터·Spark/Databricks 통합 강점. 물리 삭제는 `REORG PURGE` + `VACUUM` 7일 대기[10]. |
| **TimescaleDB** | 코어 Apache-2.0 / 압축·연속 집계 **TSL**[36] | v2.31.0 (2026-10-20, 매우 높음)[36] | 구버전 가능 (최신은 PG 16–18)[36] | 벤더 주장 무손실 압축률 **94–97%**[55]; 한국 블로그 실측 144,646행 일별 평균 조회 PG 48.2 ms → TS 6.3 ms(약 7×)[56]. SaaS 제공 시 TSL 라이선스 검토 필수[54]. |
| **Citus Columnar** | AGPL-3.0[36] | v14.3.0 (2026-10-23, 높음)[36] | 구버전 가능 (14는 PG 16–18)[36] | PG 내 컬럼형 변환·분산 쿼리 지원. AGPL-3.0 카피레프트 주의[36]. |
| **ParadeDB** | AGPL-3.0[57] | v0.24.1 (2026-06, Rust 기반)[57] | 확인 필요 | BM25 전문 검색·집계 특화(40개 단어 로테이션 벤치마크에서 PG FTS 대비 처리량 29×)[60]. AGPL-3.0[59]. |

#### 권고안: 마) PostgreSQL 15 경량화 + 대형사 한정 선택적 Parquet

현재 조건(Node.js, PostgreSQL 15, S3 호환 저장소, 전담 데이터 운영자 없음, 대부분 수천~수만 건)에서는 **전면적인 레이크하우스 도입(다안·라안)을 보류**하고, 운영 복잡도를 늘리지 않으면서 효과가 가장 큰 순서로 2단계 전략을 밟는 것이 합리적이다.

1. **1단계 — 모든 설치판 공통(운영 프로세스 증가 0개):** DB 내부에 매일 전체 테이블을 뜨는 7벌 사본(100만 건 이하·0.8–2.5 KB 기준 추정 비중 **51.4–66.5%**)을 없애고[1], 외부 S3 호환 저장소를 대상으로 하는 증분 백업/WAL 아카이빙(`pgBackRest`·`WAL-G` 등)과 Zstd 압축으로 대체한다(PostgreSQL 17.9, 98GB 데이터셋 실측 기술 블로그에서 전체 백업 대비 증분+Zstd 조합이 0.11 GB로 **99% 절감, 101배 축소** 기록)[61]. 동시에 PG 15 `jsonb` TOAST 압축 알고리즘을 기본 `pglz`에서 `lz4`로 바꾸어 읽기 속도를 개선하고(외부 블로그 `depesz`, 2025-11-29: `jsonb` select **112.459 ms → 57.420 ms**, 약 2배 단축)[64], 변경 기록 트리거는 행 전체의 `전·후 jsonb` 대신 **실제로 바뀐 컬럼 diff만 기록**하도록 줄인다. 또한 개인정보 삭제 요건이 있는 값은 비식별 처리하거나 RDB 매핑 테이블에만 분리해 둔다[2].
2. **2단계 — 수백만 건 이상 대형 고객사 한정(옵트인):** 1단계 적용 이후에도 단일 회사 데이터가 수백만 건·수십 GB를 넘어 통계 쿼리가 5초 상한에 가까워지는 대형 설치판에서만, **비식별화된 오래된(cold) append-only 단계 기록**을 Zstd Parquet으로 S3에 주기적으로 내보내고 `pg_duckdb`(PG 15 지원) 또는 Node.js `@duckdb/node-api`로 정해진 집계만 조회한다[6]. 수천~수만 건 규모의 일반 설치판에서는 이 계층을 꺼 두어 운영 단순성을 유지한다.

##### 착수 전 직접 측정 체크리스트

이 보고서의 용량·성능 수치는 합성 모델링과 외부 벤치마크에 기댄 것이므로, 실제 의사결정 전 다음 3가지를 현재 코드베이스와 합성 데이터(10만·100만 건)로 1회 실측해야 한다.

1. 현재 운영 DB 또는 합성 100만 건에서 `pg_total_relation_size`로 **원본 단계 기록·회사 테이블·변경 기록·일 1회 사본 7벌**의 실제 점유 비율과 TOAST 압축률 측정.
2. PostgreSQL 15 단일 인스턴스에 대표 집계 쿼리(묶기·합계·기간)와 단건 조회·수정 쿼리를 돌려 **100만 건 기준 5초 상한 도달 여부** 및 `lz4` 전환 전후 지연 비교.
3. 새 컬럼 재계산 시 LLM 분류 호출이 실제로 걸리는 처리량(req/s)과 비용을 측정해 저장소 최적화의 우선순위 재확인.

## 출처 — 보고서에서 사용된 소스 (본문 [n] = n번)

1. 링크 없는 소스(예: Gemini 가 샌드박스에서 돌린 코드) (링크 없음)
2. [Deleting One User From Your Data Lake: GDPR Erasure on Iceberg — dev.to](https://dev.to/aws-builders/deleting-one-user-from-your-data-lake-gdpr-erasure-on-iceberg-tables-in-s3-31n6)
3. [Postgres performance cliffs with large JSONB values and TOAST — pganalyze.com](https://pganalyze.com/blog/5mins-postgres-jsonb-toast)
4. [GitHub - sraoss/pg_ivm: IVM (Incremental View Maintenance — github.com](https://github.com/sraoss/pg_ivm)
5. [Overview of Incremental Materialized Views with pg_ivm in — cybrosys.com](https://www.cybrosys.com/research-and-development/postgres/overview-of-incremental-materialized-views-with-pgivm-in-postgresql)
6. [DuckDB 2.0 vs ClickHouse, AWS Athena & Postgres Benchmark — alekseialeinikov.com](https://www.alekseialeinikov.com/en/blog/topics/data/duckdb-2-vs-clickhouse-vs-aws-athena-vs-postgresql-benchmark)
7. [DuckDB vs Postgres: 8 Performance Tests That Changed My Mind — medium.com](https://medium.com/@ThinkingLoop/duckdb-vs-postgres-8-performance-tests-that-changed-my-mind-ef654ebefc28)
8. [Apache Iceberg Delete Files: Reducing Merge-on-Read Overhead — lakeops.dev](https://lakeops.dev/blog/iceberg-delete-files-merge-on-read)
9. [Managed DuckLake maintenance - Starlake.ai — docs.starlake.ai](https://docs.starlake.ai/qod/0.17.3/operating/maintenance)
10. [GDPR right-to-erasure in Delta Lake: delete, purge, vacuum and — certsafari.com](https://www.certsafari.com/databricks/data-engineer-professional-after-october-9/learn/gdpr-right-to-erasure-deletes-in-delta-lake-bronze-first-then-propagate)
11. [Batch API FAQ | OpenAI Help Center — help.openai.com](https://help.openai.com/en/articles/9197833-batch-api-faq)
12. [Batch processing: half-price AI tokens if you can wait - AIONAS — aionas.ai](https://www.aionas.ai/glossary/batch-processing/)
13. [Keep DuckLake Reads Fast With Scheduled Maintenance — motherduck.com](https://motherduck.com/docs/cookbook/flight-ducklake-maintenance/)
14. [pg_lake: Postgres with Iceberg and data lake access - GitHub — github.com](https://github.com/Snowflake-Labs/pg_lake)
15. [Mooncake-Labs/pg_mooncake: Real-time analytics on Postgres tables — github.com](https://github.com/Mooncake-Labs/pg_mooncake)
16. [Documentation: 19: 66.6. Database Page Layout - PostgreSQL — postgresql.org](https://www.postgresql.org/docs/current/storage-page-layout.html)
17. [Database compression: encodings, codecs and ratios - ClickHouse — clickhouse.com](https://clickhouse.com/resources/engineering/database-compression)
18. [Documentation: 19: 66.2. TOAST - PostgreSQL — postgresql.org](https://www.postgresql.org/docs/current/storage-toast.html)
19. [PostgreSQL JSONB insert performance: 75% of time spent on server — reddit.com](https://www.reddit.com/r/PostgreSQL/comments/1p7713y/postgresql_jsonb_insert_performance_75_of_time/)
20. [How to Get Faster Aggregated Data in PostgreSQL — tigerdata.com](https://www.tigerdata.com/blog/speeding-up-postgres-aggregations)
21. [Optimize aggregate query on massive table to refresh materialized — stackoverflow.com](https://stackoverflow.com/questions/74118023/optimize-aggregate-query-on-massive-table-to-refresh-materialized-view)
22. [Querying Parquet on S3 with DuckDB: secrets, speed and ... - Medium — medium.com](https://medium.com/@hikmahtech/querying-parquet-on-s3-with-duckdb-secrets-speed-and-the-settings-that-matter-3b467a8ee66d)
23. [Handling latency while reading a cross account s3 : r/DuckDB - Reddit — reddit.com](https://www.reddit.com/r/DuckDB/comments/1vftd87/handling_latency_while_reading_a_cross_account_s3/)
24. [GDPR deletion in an S3 data lake - SpinTheMic — spinthemic.si](https://spinthemic.si/topics/data-engineering/gdpr-deletion-in-an-s3-data-lake)
25. [Apache Iceberg 테이블 포맷 Deep Dive - 메타데이터 계층과 ACID — kkamji.net](https://kkamji.net/posts/apache-iceberg-table-format/)
26. [Delete records from Delta Lake tables | Databricks on AWS — docs.databricks.com](https://docs.databricks.com/aws/en/ldp/gdpr)
27. [Delete records from Delta Lake tables - Azure Databricks — learn.microsoft.com](https://learn.microsoft.com/en-us/azure/databricks/ldp/gdpr)
28. [Expire Snapshots - DuckLake — ducklake.select](https://ducklake.select/docs/stable/duckdb/maintenance/expire_snapshots)
29. [Recommended Maintenance - DuckLake — ducklake.select](https://ducklake.select/docs/stable/duckdb/maintenance/recommended_maintenance)
30. [Row-Level Security for Multi-Tenant SaaS: PostgreSQL Guide — kanopylabs.com](https://kanopylabs.com/blog/row-level-security-multi-tenant-saas-postgres)
31. [PostgreSQL Row-Level Security (RLS) vs. Schema-per-Tenant — stratevatechnologies.com](https://stratevatechnologies.com/blogs/multi-tenant-saas-postgresql-row-level-security-rls.html)
32. [PostgreSQL 성능 최적화: 데이터베이스 서버 튜닝 가이드 - EDB — enterprisedb.com](https://www.enterprisedb.com/kr/blog/postgresql-oltp-performance-tuning)
33. [duckdb/node-api - NPM — npmjs.com](https://www.npmjs.com/package/@duckdb/node-api)
34. [DuckDB NPM packages 1.3.3 and 1.29.2 briefly compromised with — github.com](https://github.com/advisories/GHSA-w62p-hx95-gf2c)
35. [CVE-2025-59037 Detail - NVD — nvd.nist.gov](https://nvd.nist.gov/vuln/detail/CVE-2025-59037)
36. [Best Postgres extensions for analytics in 2026 - ClickHouse — clickhouse.com](https://clickhouse.com/resources/engineering/best-postgres-extensions-for-analytics-2026)
37. [pglayers/pglayers: PostgreSQL Docker images with the extensions — github.com](https://github.com/pglayers/pglayers)
38. [GitHub - pgsty/pg_mooncake: Real-time analytics on Postgres tables — github.com](https://github.com/pgsty/pg_mooncake)
39. [pg_duckdb DuckDB Analytics for PostgreSQL 17 on Ubuntu 24.04 — marketplace.microsoft.com](https://marketplace.microsoft.com/en-sg/product/cloudimg1647283583153.pg-duckdb-ubuntu-24-04)
40. [Adoption Metrics and Benchmark Results for DuckDB 1.4 LTS — duckdb.org](https://duckdb.org/2025/10/09/benchmark-results-14-lts)
41. [Node.js Client (Neo) - DuckDB — duckdb.org](https://duckdb.org/docs/1.5/clients/node_neo/overview)
42. [GitHub - duckdb/pg_duckdb: DuckDB-powered Postgres for high — github.com](https://github.com/duckdb/pg_duckdb)
43. [pg_lake, pg_duckdb and the Postgres lakehouse | by Arshad Ansari — medium.com](https://medium.com/@hikmahtech/postgres-and-iceberg-pg-lake-pg-duckdb-and-the-postgres-lakehouse-fc6aefc5e3ec)
44. [Release Notes | Mooncake - PGSTY — mooncake.pgsty.com](https://mooncake.pgsty.com/release/)
45. [3 ways to use Iceberg from Postgres (pg_mooncake vs pg_lake vs — reddit.com](https://www.reddit.com/r/PostgreSQL/comments/1q6i9bs/3_ways_to_use_iceberg_from_postgres_pg_mooncake/)
46. [DuckLake: SQL as a Lakehouse Format — ducklake.select](https://ducklake.select/2025/05/27/ducklake-01/)
47. [Frequently Asked Questions - DuckLake — ducklake.select](https://ducklake.select/faq)
48. [Release Calendar - DuckLake — ducklake.select](https://ducklake.select/release_calendar)
49. [Postgres Meets the Lakehouse: pg_lake, pg_duckdb, and When — iceberglakehouse.com](https://iceberglakehouse.com/posts/postgres-meets-the-lakehouse/)
50. [Iceberg vs. Delta Lake: The Complete Guide | Orchestra — getorchestra.io](https://www.getorchestra.io/knowledge-hub/comparisons/iceberg-vs-delta-lake)
51. [Lakehouse Table Formats in 2026: Iceberg, Delta Lake, Hudi — iceberglakehouse.com](https://iceberglakehouse.com/posts/table-formats-2026-breakdown/)
52. [Releases - Apache Iceberg™ — iceberg.apache.org](https://iceberg.apache.org/releases/)
53. [Apache Iceberg vs Delta Lake: Table Formats Compared (2026) — fastero.com](https://fastero.com/blog/apache-iceberg-vs-delta-lake-table-formats-compared)
54. [5 TimescaleDB Alternatives in 2026: An Honest Comparison — basekick.net](https://basekick.net/blog/timescaledb-alternatives-2026)
55. [TimescaleDB System Properties - DB-Engines — db-engines.com](https://db-engines.com/en/system/TimescaleDB)
56. [TimescaleDB 사용을 고민하고 계신가요? - velog — velog.io](https://velog.io/@jin0410/TimescaleDB-%EC%82%AC%EC%9A%A9%EC%9D%84-%EA%B3%A0%EB%AF%BC%ED%95%98%EA%B3%A0-%EA%B3%84%EC%8B%A0%EA%B0%80%EC%9A%94)
57. [PostgreSQL Extensions for Analytical Workloads - benchANT — benchant.com](https://benchant.com/blog/postgresql-analytics-extensions)
58. [라이선스가 선택을 뒤집을 때 - rastalion.dev — rastalion.dev](https://rastalion.dev/docs/database/choosing-a-database/licensing/)
59. [Why We Picked AGPL - ParadeDB — paradedb.com](https://www.paradedb.com/blog/agpl)
60. [Same Query, Three Results: Benchmarking ParadeDB and Postgres — paradedb.com](https://www.paradedb.com/blog/benchmarker-iteration)
61. [“무작정 압축하지 마라” 4가지 실측 데이터로 보는 PostgreSQL 백업의 — s-core.co.kr](https://s-core.co.kr/insight/view/%EB%AC%B4%EC%9E%91%EC%A0%95-%EC%95%95%EC%B6%95%ED%95%98%EC%A7%80-%EB%A7%88%EB%9D%BC-4%EA%B0%80%EC%A7%80-%EC%8B%A4%EC%B8%A1-%EB%8D%B0%EC%9D%B4%ED%84%B0%EB%A1%9C-%EB%B3%B4%EB%8A%94-postgresql/)
62. [PostgreSQL backup strategy: pg_dump, pg_basebackup ... - Netdata — netdata.cloud](https://www.netdata.cloud/guides/postgres/postgres-backup-strategy/)
63. [Introduction to Postgres Backups | Crunchy Data Blog — crunchydata.com](https://www.crunchydata.com/blog/introduction-to-postgres-backups)
64. [json vs. jsonb, pglz vs. lz4, key optimization, parsing speed? - depesz — depesz.com](https://www.depesz.com/2025/11/29/using-json-json-vs-jsonb-pglz-vs-lz4-key-optimization-parsing-speed/)

## 찾았지만 보고서에 쓰지 않은 소스

- [Optimizing PostgreSQL Performance & Compression: pglz vs. LZ4 — tigerdata.com](https://www.tigerdata.com/blog/optimizing-postgresql-performance-compression-pglz-vs-lz4)
- [The Oversized-Attribute Storage Technique (TOAST) in PostgreSQL — medium.com](https://medium.com/@truongtud90/the-oversized-attribute-storage-technique-toast-in-postgresql-a-comprehensive-technical-analysis-bf64b6425317)
- [postgresql - Separate small column updated a lot from large jsonb — dba.stackexchange.com](https://dba.stackexchange.com/questions/331698/separate-small-column-updated-a-lot-from-large-jsonb-columns-to-optimize-perform)
- [GitHub - stormatics/Timescale-PostgreSQL-Toast-Compression — github.com](https://github.com/stormatics/Timescale-PostgreSQL-Toast-Compression)
- [PGLZ vs. LZ4 > 나만의 강좌및 팁 - PostgresDBA — postgresdba.com](https://www.postgresdba.com/bbs/board.php?bo_table=C05&wr_id=198&page=998)
- [PostgreSQL TOAST Compression: pglz vs lz4 - MonPG — monpg.app](https://monpg.app/blog/postgresql-toast-compression-lz4-vs-pglz)
- [Continious aggregates (keeping aggregated data in a fresh state) for — dba.stackexchange.com](https://dba.stackexchange.com/questions/333464/continious-aggregates-keeping-aggregated-data-in-a-fresh-state-for-postgresql)
- [pg_ivm 1.0 released! - PostgreSQL — postgresql.org](https://www.postgresql.org/about/news/pg_ivm-10-released-2443/)
- [pg_ivm 1.7 released - PostgreSQL — postgresql.org](https://www.postgresql.org/about/news/pg_ivm-17-released-2714/)
- [Incremental view maintenance (pg_ivm) - BytePlus — docs.byteplus.com](https://docs.byteplus.com/ko/docs/RDS_for_PG/pg_ivm)
- [Parquet Compression: Snappy vs Gzip vs Zstd, Which to Pick — parquetkit.com](https://parquetkit.com/docs/parquet-compression-snappy-vs-gzip-vs-zstd)
- [15 Data Compression Libraries That Shrink Storage Costs - Medium — medium.com](https://medium.com/@reliabledataengineering/15-data-compression-libraries-that-shrink-storage-costs-372c81f34a88)
- [Which Compression Saves the Most Storage $? (gzip, Snappy, LZ4 — dev.to](https://dev.to/konstantinas_mamonas/which-compression-saves-the-most-storage-gzip-snappy-lz4-zstd-1898)
- [pcodec/docs/benchmark_results.md at main - GitHub — github.com](https://github.com/pcodec/pcodec/blob/main/docs/benchmark_results.md)
- [Benchmarking compression programs - MaskRay — maskray.me](https://maskray.me/blog/2025-08-31-benchmarking-compression-programs)
- [Parquet Compression Explained: Snappy vs. ZSTD vs. Gzip vs. LZ4 — parqify.com](https://www.parqify.com/blog/parquet-compression-explained/)
- [델타 테이블의 삭제 벡터 - Microsoft Fabric — learn.microsoft.com](https://learn.microsoft.com/ko-kr/fabric/data-engineering/delta-lake-deletion-vectors)
- [DuckLake — Open Lakehouse Wiki — wiki.openlakehouse.io](https://wiki.openlakehouse.io/wiki/DuckLake)
- [Data Lakehouse Guide 2026: Architecture and Ecosystem — datalakehousehub.com](https://datalakehousehub.com/blog/2025-09-2026-guide-to-data-lakehouses/)
- [Development Roadmap - DuckLake — ducklake.select](https://ducklake.select/roadmap)
- [Pg_lake: Postgres with Iceberg and data lake access - Hacker News — news.ycombinator.com](https://news.ycombinator.com/item?id=45812606)
- [Releases · duckdb/pg_duckdb - GitHub — github.com](https://github.com/duckdb/pg_duckdb/releases)
- [PostgreSQL 18.6, 17.11, 16.15, 15.19, 14.24 and 19 Beta 3 Released! — postgresql.org](https://www.postgresql.org/about/news/postgresql-186-1711-1615-1519-1424-and-19-beta-3-released-3365/)
- [What's new with Postgres at Microsoft, 2026 edition — techcommunity.microsoft.com](https://techcommunity.microsoft.com/blog/adforpostgresql/whats-new-with-postgres-at-microsoft-2026-edition/4526963)
- [PostgreSQL Benchmarks - Interactive Performance Comparison — pgbench.com](https://pgbench.com/benchmarks/)
- [Apache Iceberg MERGE INTO Performance: Fixing Slow Upserts — lakeops.dev](https://lakeops.dev/blog/iceberg-merge-into-performance)
- [Delete Files vs Deletion Vectors in Apache Iceberg - DEV Community — dev.to](https://dev.to/alexmercedcoder/delete-files-vs-deletion-vectors-in-apache-iceberg-how-v3-rewrote-the-economics-of-changing-data-3i2b)
- [Merge-on-Read vs Copy-on-Write in Apache Iceberg | OLake — olake.io](https://olake.io/blog/mor-vs-cow/)
- [Copy-on-write vs merge-on-read in the lakehouse | Dremio — dremio.com](https://www.dremio.com/blog/row-level-changes-on-the-lakehouse-copy-on-write-vs-merge-on-read-in-apache-iceberg/)
- [Optimization Strategies for Iceberg Tables - Cloudera — cloudera.com](https://www.cloudera.com/blog/technical/optimization-strategies-for-iceberg-tables.html)
- [CDC to Apache Iceberg: Building a Real-Time Lakehouse - Streamkap — streamkap.com](https://streamkap.com/resources-and-guides/cdc-to-apache-iceberg)
- [DELETE FROM users WHERE user_id = 'forgot-me', Apache — cloudcentrix.co.za](https://cloudcentrix.co.za/blog/iceberg-row-level-operations)
- [Apache Iceberg 101 - Hard Deletions & GDPR Compliance - YouTube — youtube.com](https://www.youtube.com/watch?v=VLZMg8-Yix0)
- [Configuration - DuckLake — ducklake.select](https://ducklake.select/docs/stable/duckdb/usage/configuration)
- [ducklake_delete_orphaned_files() incorrectly flags active data files — github.com](https://github.com/duckdb/ducklake/issues/815)
- [DuckLake and QuestDB: the same Parquet, a different table format — questdb.com](https://questdb.com/blog/questdb-ducklake/)
- [DuckLake Documentation - DuckDB — blobs.duckdb.org](https://blobs.duckdb.org/docs/ducklake-docs.pdf)
- [Postgres for Iceberg and data lakes - GitHub Pages — snowflake-labs.github.io](https://snowflake-labs.github.io/pg_lake/)
- [pg_lake/LICENSE at main - Snowflake-Labs - GitHub — github.com](https://github.com/Snowflake-Labs/pg_lake/blob/main/LICENSE)
- [Support DuckDB 1.5 · Issue #357 · Snowflake-Labs/pg_lake - GitHub — github.com](https://github.com/Snowflake-Labs/pg_lake/issues/357)
- [Ducklake support · Issue #28 · Snowflake-Labs/pg_lake - GitHub — github.com](https://github.com/Snowflake-Labs/pg_lake/issues/28)
- [pg_lake용 S3 저장소 구성하기 — docs.snowflake.com](https://docs.snowflake.com/ko/user-guide/snowflake-postgres/postgres-pg_lake)
- [Postgres and Iceberg: pg_lake, pg_duckdb ... - Hikmah Technologies — hikmahtechnologies.com](https://hikmahtechnologies.com/blog/postgres-iceberg-pg-lake/)
- [pg_lake — PostgreSQL Extension | pgextensions.org — pgextensions.org](https://www.pgextensions.org/ext/pg-lake)
- [OLAP - Analytics - PIGSTY — pigsty.io](https://pigsty.io/ext/cate/olap/)
- [Introducing pg_lake: Integrate Your Data Lakehouse with Postgres — snowflake.com](https://www.snowflake.com/en/blog/engineering/pg-lake-postgres-lakehouse-integration/)
- [Delta Lake Deletion Vectors: Efficient Row-Level Deletes - Conduktor — conduktor.io](https://www.conduktor.io/glossary/delta-lake-deletion-vectors-efficient-row-level-deletes)
- [Delta Lake Purge: Verify DELETE, REORG and VACUUM — refontelearning.com](https://www.refontelearning.com/blog/delta-lake-delete-reorg-vacuum-purge-evidence)
- [How Delta Lake Time Travel Can Expose Deleted Data - Enqurious — enqurious.com](https://www.enqurious.com/blog/gdpr-compliance-failure-how-delta-lake-time-travel-can-expose-deleted-data)
- [Managing Delta Lake VACUUM & Time Travel for DPDP Erasure — sinki.ai](https://www.sinki.ai/blog/managing-delta-lake-vacuum-and-time-travel/)
- [Fulfilling a right-to-erasure request on Delta Lake · DBX-DEP study — ultratranscender.net](https://www.ultratranscender.net/dbx-dep/notes/right-to-erasure-delta-lake/)
- [데이터브릭스의 Delta Lake Deletion Vectors란? — Copy-on-Write를 — velog.io](https://velog.io/@hyungki26/%EB%8D%B0%EC%9D%B4%ED%84%B0%EB%B8%8C%EB%A6%AD%EC%8A%A4%EC%9D%98-Delta-Lake-Deletion-Vectors%EB%9E%80-Copy-on-Write%EB%A5%BC-%EB%84%98%EC%96%B4%EC%84%9C)
- [Delta Lake Deletion Vectors — delta.io](https://delta.io/blog/2023-07-05-deletion-vectors/)
- [Tools for benchmarking TimescaleDB vs PostgreSQL · GitHub — github.com](https://github.com/timescale/benchmark-postgres)
- [TimescaleDB vs. Postgres for time-series: 20x higher inserts, 2000x — medium.com](https://medium.com/timescale/timescaledb-vs-6a696248104e)
- [Data Loading Performance of Postgres and TimescaleDB — blog.coelho.net](https://blog.coelho.net/data-loading-performance-of-postgres-and-timescaledb/)
- [Part 1: Tracking PostgreSQL Performance Across Versions - EDB — enterprisedb.com](https://www.enterprisedb.com/kr/blog/performance-comparison-major-PostgreSQL-versions?lang=en)
- [Benchmark insert ratio on TimescaleDB vs PostgreSQL — stackoverflow.com](https://stackoverflow.com/questions/66517702/benchmark-insert-ratio-on-timescaledb-vs-postgresql)
- [Every Time-Series Database Benchmark Ever. 2025 - TimeStored.com — timestored.com](https://www.timestored.com/data/time-series-database-benchmarks)
- [Simplyblock's 200% Performance Improvement in ClickBench — simplyblock.io](https://simplyblock.io/blog/simplyblock-clickbench-benchmark/)
- [ClickBench — Analytical Database Benchmark — benchmark.clickhouse.com](https://benchmark.clickhouse.com/)
- [Apache DataFusion vs DuckDB Benchmarks: Parquet & Iceberg — wise-hustlers.com](https://wise-hustlers.com/blog/apache-datafusion-vs-duckdb-benchmarks-parquet-iceberg)
- [ClickBench: a Benchmark For Analytical Databases - GitHub — github.com](https://github.com/ClickHouse/ClickBench)
- [Fastest database for analytics in 2026 compared with benchmarks — tinybird.co](https://www.tinybird.co/blog/fastest-database-for-analytics)
- [Analytical benchmark: ClickBench results | Infino — infino.ai](https://infino.ai/benchmarks/clickbench/)
- [Disappointed in TimescaleDB : r/Database - Reddit — reddit.com](https://www.reddit.com/r/Database/comments/1r3nw0v/disappointed_in_timescaledb/)
- [Compare TimescaleDB editions | Tiger Data Docs — tigerdata.com](https://www.tigerdata.com/docs/get-started/choose-your-path/timescaledb-editions)
- [An update to the Timescale license - Hacker News — news.ycombinator.com](https://news.ycombinator.com/item?id=24579905)
- [S3 API Support - DuckDB — duckdb.org](https://duckdb.org/docs/2.0/core_extensions/httpfs/s3api)
- [S3 Parquet Import - DuckDB — duckdb.org](https://duckdb.org/docs/2.0/guides/network_cloud_storage/s3_import)
- [mooncakelabs/pg_mooncake - Docker Image — hub.docker.com](https://hub.docker.com/r/mooncakelabs/pg_mooncake)
- [README.md - Mooncake-Labs/pg_mooncake - GitHub — github.com](https://github.com/Mooncake-Labs/pg_mooncake/blob/main/README.md)
- [Activity · Mooncake-Labs/pg_mooncake - GitHub — github.com](https://github.com/Mooncake-Labs/pg_mooncake/activity?ref=main)
- [Mooncake Labs - GitHub — github.com](https://github.com/Mooncake-Labs)
- [v0.2.0 Roadmap · Mooncake-Labs pg_mooncake · Discussion #91 — github.com](https://github.com/Mooncake-Labs/pg_mooncake/discussions/91)
- [Releases · Mooncake-Labs/pg_mooncake - GitHub — github.com](https://github.com/Mooncake-Labs/pg_mooncake/releases)
- [Mooncake-Labs/moonlink: Fully Managed, Streaming ... - GitHub — github.com](https://github.com/Mooncake-Labs/moonlink)
- [duckdb - NPM — npmjs.com](https://www.npmjs.com/package/duckdb)
- [duckdb-async - NPM — npmjs.com](https://www.npmjs.com/package/duckdb-async?activeTab=readme)
- [duckdb npm packages compromised - Aikido Security — aikido.dev](https://www.aikido.dev/blog/duckdb-npm-packages-compromised)
- [68.6. Database Page Layout — postgresql.kr](https://postgresql.kr/docs/11/storage-page-layout.html)
- [1.3. Heap Table Structure - Hironobu SUZUKI @ InterDB — interdb.jp](https://www.interdb.jp/pg/pgsql01/03.html)
- [Documentation: 7.4: Page Files - PostgreSQL — postgresql.org](https://www.postgresql.org/docs/7.4/page.html)
- [Operations cheat sheet - PostgreSQL wiki — wiki.postgresql.org](https://wiki.postgresql.org/wiki/Operations_cheat_sheet)
- [TOAST — postgresql.kr](https://postgresql.kr/docs/9.6/storage-toast.html)
- [PostgreSQL 14 internals - Postgres Professional — edu.postgrespro.com](https://edu.postgrespro.com/postgresql_internals-14_parts1-3_en.pdf)
- [PostgreSQL 15.20 Documentation — postgresql.org](https://www.postgresql.org/files/documentation/pdf/15/postgresql-15-A4.pdf)
- [Documentation: 19: Chapter 8. Data Types - PostgreSQL — postgresql.org](https://www.postgresql.org/docs/current/datatype.html)
- [Use binary deletion vectors in Iceberg V3 tables | Lakehouse — docs.cloud.google.com](https://docs.cloud.google.com/lakehouse/docs/use-iceberg-v3-binary-deletion-vectors)
- [Does Postgres RLS actually ruin performance? Let's look at the data. — dev.to](https://dev.to/ashwin_sridhar_koto7/does-postgres-rls-actually-ruin-performance-lets-look-at-the-data-24jf)
- [PostgreSQL Row-Level Security: The Only | Opash Software — opashsoftware.com](https://www.opashsoftware.com/blogs/postgresql-row-level-security-multi-tenant-saas)
- [Row-Level Security (RLS) in PostgreSQL for Multi-Tenant SaaS Apps — medium.com](https://medium.com/@anand_thakkar/row-level-security-rls-in-postgresql-for-multi-tenant-saas-apps-ef8c324031d0)
- [I've been exploring PostgreSQL Row-Level Security for Django — reddit.com](https://www.reddit.com/r/django/comments/1rup8bv/ive_been_exploring_postgresql_rowlevel_security/)
- [RLS vs schema-per-tenant on Postgres: Benchmarks | Techpuvi — techpuvi.com](https://techpuvi.com/blog/multi-tenant-saas-postgres-rls-vs-schema)
- [PostgreSQL RLS Pitfalls: Optimizing Multi-Tenant Queries - Vexn — vexn.io](https://vexn.io/blog/architecture/postgresql-rls-performance-pitfalls/)
- [PostgreSQL 행 수준 보안(RLS)으로 강력한 다중 테넌트 데이터 격리 — leapcell.io](https://leapcell.io/blog/ko/postgresql-haeng-sugwn-boanrls-euro-gangryeokhan-dajung-tenanteu-deiteo-gyeokri-dal%20Seong)
- [Multi-tenant data isolation with PostgreSQL Row Level Security - AWS — aws.amazon.com](https://aws.amazon.com/blogs/database/multi-tenant-data-isolation-with-postgresql-row-level-security/)
- [19: 25.3. Continuous Archiving and Point-in-Time Recovery (PITR) — postgresql.org](https://www.postgresql.org/docs/current/continuous-archiving.html)
- [Understanding Write-Ahead Logs for backup and recovery - Medium — medium.com](https://medium.com/@ngza5tqf/postgresql-wal-archiving-explained-understanding-write-ahead-logs-for-backup-and-recovery-29f512781c50)
