# 웹 조사: 업무 데이터의 사본 줄이기와 컬럼 파일(2026-12-27)

## 표기
- **모든 수치는 공개 수치이며 직접 잰 값이 아니다.** 판매사나 만든 쪽이 발표한 것은 [판매사]로 적었다.
- 날짜를 적지 않은 문서는 2026-12-27에 연 최신판이다. PostgreSQL은 15판 문서 기준이다.
- 「추론」은 문서 사실에서 끌어낸 판단, 「미확인」은 원문을 열어 확인하지 못한 것이다.

## 결론
- **수천~수백만 건에는 PostgreSQL 하나를 유지하는 안을 권한다.** 공개 측정에서 1백만 행 집계는 일반 테이블로도 0.6초 안쪽이라 5초 상한에 여유가 있다.
- **「RDB 는 뷰만, 원본은 JSON」(안 나)은 통째로는 안 된다.** 사람이 고친 값, 관계, 필수를 뷰와 materialized view 가 지키지 못한다. 읽기 전용 화면이나 보고서에만 쓸 수 있다.
- **Parquet 과 표 형식(안 다 · 라)은 원본 저장소로 맞지 않는다.** 외래 키와 유일 제약이 없고, 개인정보 삭제가 여러 단계가 된다.
- 더 나은 안(추론): 회사 테이블은 그대로 두고, **되돌리기용 7벌 사본과 오래된 변경 기록만** Parquet 으로 옮긴다. 단, 개인정보를 지울 때 그 파일도 다시 써야 한다.

| 질문 | 판정 | 한 줄 근거 |
|---|---|---|
| Q1 사본 없애기 | 모름(용량 실측 필요) | 웹으로는 절반 · 10% 기준을 판정할 수 없다 |
| Q2 JSON 을 바로 읽기 | 읽기는 조건부, 전체 대체는 불가 | 2백만 건 집계 2.1~3.0초. 고치기 · 관계는 못 지킴 |
| Q3 Parquet 원본의 이득 시점 | 1백만 건에서는 불가, 수천만 건부터 조건부 | 1M 행은 RDB 0.05~0.59초. 50M 행부터 6~20배 차이 |
| Q4 고치기 · 삭제 · 권한 | 조건부 | 1분 안 삭제는 기본 설정으로 안 됨. 행 권한은 파일이 아니라 서버가 건다 |
| Q5 새 칸 채우기 | 조건부 | 칸 추가는 쉽지만 지난 값 계산과 모델 분류 비용은 그대로 |
| Q6 운영 부담 | 작은 설치판에는 권하지 않음 | 합치기 · 만료 · 파일 정리가 새로 생김 |

## Q1. 같은 값의 사본 — 모름
- 용량 비율은 실제 스키마로 재야 한다. 참고할 공개 수치만 적는다.
- 같은 2백만 건을 칸으로 두면 158MB, jsonb 로 두면 422MB(2.7배)다. 문서 평균 179바이트, PostgreSQL 18.6. [개인 측정, 11-10](https://dev.to/importstatic/jsonb-vs-columns-in-postgresql-measured-on-2-million-rows-39ee)
- 이 비율대로라면 회사 테이블을 없애도 **더 작은 쪽을 없애는 셈**이다(추론). 하루 한 번 뜨는 7벌이 먼저 볼 대상이다.

## Q2. 원본 JSON 을 뷰 · 식 색인 · 저장된 집계로 읽기
**되는 것과 안 되는 것**

| 방법 | 되는 것 | 안 되는 것 |
|---|---|---|
| 뷰 | 사본 없음, 항상 최신 | 계산한 칸은 읽기 전용이라 JSON 에서 뽑은 칸은 못 고침 ([CREATE VIEW](https://www.postgresql.org/docs/15/sql-createview.html)) |
| 식 색인 | 한 건 찾기가 일반 색인만큼 빠름 | 넣을 때와 HOT 이 아닌 갱신 때마다 다시 계산 ([문서](https://www.postgresql.org/docs/15/indexes-expressional.html)). 전체 집계는 빨라지지 않음(추론) |
| generated column | NOT NULL · CHECK · 색인 · 외래 키를 걸 수 있음 | 직접 쓰기 불가, 15판은 저장형만 있어 사본이 됨, 같은 행만 참조, immutable 함수만 ([문서](https://www.postgresql.org/docs/15/ddl-generated-columns.html)) |
| materialized view | 빠른 읽기, 색인 가능 | 직접 고칠 수 없고 항상 최신은 아님 ([문서](https://www.postgresql.org/docs/15/rules-materializedviews.html)) |

- **외래 키**
  - 가리키는 대상에는 기본 키, 유일 제약, 또는 조건 없는 유일 색인이 있어야 한다. [문서](https://www.postgresql.org/docs/15/ddl-constraints.html)
  - generated column 에도 걸 수 있지만 ON DELETE SET NULL/DEFAULT 등 일부 동작은 오류다. [15판 소스](https://github.com/postgres/postgres/blob/REL_15_STABLE/src/backend/commands/tablecmds.c)
  - JSON 배열 하나가 여러 행이 되는 명세 테이블은 generated column 으로 만들 수 없다(추론: 한 행 안에서만 계산).
- **전체 다시 계산**
  - REFRESH 는 내용을 통째로 바꾼다. 그동안 읽기가 막힐 수 있다.
  - CONCURRENTLY 는 읽기를 막지 않지만 유일 색인이 필요하고, 한 번에 하나만 돈다. [문서](https://www.postgresql.org/docs/15/sql-refreshmaterializedview.html)
- **바뀐 만큼만 갱신**: 확장 [pg_ivm](https://github.com/sraoss/pg_ivm)(v1.17, 2026-10-18, PostgreSQL 13~19)
  - 원본 쓰기가 느려지고, 자주 바뀌는 테이블에는 효과가 없다고 스스로 밝힌다.
  - 갱신 때 잠금을 잡고, 파티션 테이블은 쓸 수 없다.
- **성능**(위 2백만 건 측정)
  - 묶기 합계: 칸 264~310ms, jsonb 2,113~2,963ms(8~10배). 5초 안이지만 1초 목표는 넘는다.
  - 문서 평균이 179바이트였다. 행이 약 2kB 를 넘으면 값이 압축되거나 행 밖으로 나가([TOAST](https://www.postgresql.org/docs/15/storage-toast.html)) 더 느려질 수 있다(추론). **실제 단계 결과 크기로 다시 재야 한다.**
  - 한 값으로 찾기: 식 색인과 generated column 모두 약 0.1ms. 5만 행, 18.2판, 캐시가 데워진 상태. [개인 측정, 2026-05-11](https://richyen.com/postgres/2026/05/11/generated_columns_jsonb.html)
  - JSON 식은 행 수 추정이 크게 틀린다(500,624건을 10,000건으로 추정). [CREATE STATISTICS](https://www.postgresql.org/docs/15/sql-createstatistics.html)로 식 통계를 만들면 줄어든다.
- **판정**: 한 건 보기는 가능, 집계는 조건부다. 고친 값은 원본에 없으므로 「고친 값 테이블」을 덧대야 하고, 그러면 사본 없는 구조가 아니게 된다.

## Q3. Parquet 원본 + RDB 집계는 언제 이득인가
**공개 측정**: [pg-duckdb-when-to-use](https://github.com/simkimsia/pg-duckdb-when-to-use), 2026-10-30, M1 Max 64GB, PostgreSQL 18.1, 캐시가 데워진 상태, 3회 중앙값

| 조회 | 1M 행(57MB) | 10M 행(575MB) | 50M 행(2.9GB) | 50M 행 Parquet(808MB) |
|---|---|---|---|---|
| 날짜별 합계 | 0.05초 | 0.36초 | 1.59초 | 0.08초 |
| 고객별(1M 묶음) | 0.59초 | 5.03초 | 13.89초 | 2.24초 |

- 용량은 약 3.6배 줄어 「1/3 이하」에 든다. 속도 이득은 1M 행에서 의미가 작고, 5초를 넘는 것은 10M 행의 무거운 묶기부터다.
- 측정자도 약 1M 행 아래와 일반 업무 조회에는 pg_duckdb 를 쓰지 말라고 적었다.
- **한 건 보기**: S3 의 작은 객체 첫 응답이 약 100~200ms다([AWS](https://docs.aws.amazon.com/AmazonS3/latest/userguide/optimizing-performance.html)). 원격 S3 라면 100ms 목표가 이미 어렵다. 같은 서버의 S3 호환 저장소는 재야 한다.
- **판정**: 1M 행에서도 RDB 만으로 5초 안이므로 요청서 기준 「불가」다. 수천만 행 집계가 잦아지면 다시 본다.

## Q4. 고치기 · 개인정보 삭제 · 권한
**한 행 고치기와 지우기**
- Iceberg: 데이터 파일은 한 번 쓰면 바꾸지 않는다. v2 는 delete file, v3 는 deletion vector 로 지운 자리만 표시한다. [규격](https://iceberg.apache.org/spec/)
- Iceberg 의 delete · update 기본값은 copy-on-write, 곧 해당 파일 다시 쓰기다. [설정](https://iceberg.apache.org/docs/latest/configuration/)
- Delta: deletion vector 는 논리 삭제이고 값은 파일에 남는다. [문서](https://docs.delta.io/delta-deletion-vectors/)
- 따라서 테이블 전체가 아니라 **그 행이 든 파일만** 다시 쓰면 된다. 표 형식 없는 Parquet(안 다)은 이 교체와 동시 읽기 처리를 직접 만들어야 한다(추론).

**실제로 사라지게 하는 절차**

| 형식 | 절차 | 기본 보관 |
|---|---|---|
| Iceberg | DELETE → (표시 방식이면) 파일 다시 쓰기 → expire snapshots → orphan 정리 | 스냅숏 5일, orphan 3일 ([관리](https://iceberg.apache.org/docs/latest/maintenance/)) |
| Delta | DELETE → `REORG TABLE … APPLY (PURGE)` → VACUUM | 7일. 더 짧게 하려면 안전장치를 꺼야 함 ([문서](https://docs.delta.io/delta-utility/)) |
| DuckLake | DELETE → 파일 다시 쓰기 → expire snapshots → cleanup | 스스로 지우지 않음. 만료는 카탈로그 전체 단위 ([만료](https://ducklake.select/docs/stable/duckdb/maintenance/expire_snapshots), [정리](https://ducklake.select/docs/stable/duckdb/maintenance/cleanup_of_files)) |
| pg_lake | DELETE → VACUUM(자동은 10분마다) | 스냅숏 30분, 안 쓰는 파일 10일 ([문서](https://github.com/Snowflake-Labs/pg_lake/blob/main/docs/iceberg-maintenance.md)) |

- 스냅숏이 가리키는 동안 옛 파일은 지워지지 않는다(Iceberg 관리 문서).
- 버킷에 버전 관리가 켜져 있으면 일반 DELETE 는 표시만 남긴다. 버전 ID 를 지정해 지워야 한다. [AWS](https://docs.aws.amazon.com/AmazonS3/latest/userguide/DeletingObjectVersions.html)
- 복제본과 백업, 스냅숏 요약에 적힌 값도 따로 지워야 한다. [Merced, 2026-09-02, 판매사 소속](https://tuts.alexmercedcoder.dev/2026/2026-09-02-gdpr-hard-deletes-on-iceberg/)
- Databricks 는 원본 층에서 먼저 지우고 뒤로 퍼뜨리라고 권한다. [판매사, 2026-12-23](https://docs.databricks.com/aws/en/ldp/gdpr)
- **판정**: 1분 안 삭제는 조건부다. 보관을 0에 가깝게 줄이고 즉시 정리하면 작은 파일에서는 될 수 있으나(추론), 읽는 중인 조회를 깨뜨릴 위험과 되돌리기 상실이 따른다.
- 사람별 암호화 키를 지우는 방법도 있다. 다만 감독 기관이 삭제로 인정하는지는 **미확인**이다(검색 결과끼리 엇갈림). DuckLake 암호화 키는 사람별이 아니라 [쓰기 · 파일 단위](https://ducklake.select/docs/stable/duckdb/advanced_features/encryption)다.

**제약을 강제하는가**

| | 필수(NOT NULL) | CHECK | 유일 · 기본 키 | 외래 키 |
|---|---|---|---|---|
| PostgreSQL | 강제 | 강제 | 강제 | 강제 |
| Iceberg | required 필드 있음 | 미확인 | 강제 안 함. 유일성은 엔진 · 제공자 책임 ([규격](https://iceberg.apache.org/spec/)) | 미확인 |
| Delta | 강제 | 강제 ([문서](https://docs.delta.io/delta-constraints/)) | 강제 안 함. Databricks 에서 정보용 ([2026-12-15](https://docs.databricks.com/aws/en/tables/constraints)) | 같음(정보용) |
| DuckLake | 강제 | 없음(예정) | 없음. 비용 때문에 앞으로도 어려움 ([문서](https://ducklake.select/docs/stable/duckdb/unsupported_features)) | 없음(같은 이유) |
| pg_lake 의 Iceberg 테이블 | 지원 | 지원 | 없음 | 없음 ([문서](https://github.com/Snowflake-Labs/pg_lake/blob/main/docs/iceberg-tables.md)) |

**회사별 · 행별 권한**
- **회사별은 가능**: 경로로 나누고 저장소 정책을 건다. DuckLake 안내서는 스키마 · 테이블 · 파티션 경로 단위를 설명한다. 단, 읽는 사람은 모든 테이블의 메타데이터와 인라인 데이터를 볼 수 있다. [문서](https://ducklake.select/docs/stable/duckdb/guides/access_control)
- **행별 · 민감 칸은 파일만으로 불가**: 파일을 읽을 수 있으면 모든 행이 보인다. Iceberg 카탈로그 규격에 행 필터가 최근 들어갔지만 **믿을 수 있는 엔진이 대신 걸러 주는 것**이 전제다. [Google, 2026-10-01](https://opensource.googleblog.com/2026/10/standardizing-fine-grained-access-control-in-apache-icebergs-rest-catalog.html)
- 지금처럼 서버가 조회를 대신하면 권한 방식은 유지된다. 사용자에게 파일 주소나 저장소 키를 주면 안 된다.

## Q5. 새 칸을 더할 때
- PostgreSQL: 기본값이 없거나 고정값인 칸 추가는 테이블을 다시 쓰지 않는다([문서](https://www.postgresql.org/docs/15/sql-altertable.html)). 저장형 generated column 추가는 전체를 다시 쓴다(위 15판 소스).
- 18판의 가상 generated column 은 저장하지 않고 읽을 때 계산한다([문서](https://www.postgresql.org/docs/18/ddl-generated-columns.html)). 15판에는 없다.
- Iceberg 도 기본값 있는 칸 추가는 파일을 다시 쓰지 않는다(규격). 그러나 행마다 다른 지난 값을 채우려면 갱신이라 파일을 다시 쓴다(추론).
- 언어 모델이 분류하는 칸은 식으로 계산할 수 없어 결과를 저장해야 한다. 드는 시간은 대부분 모델 호출이며 저장 형식과 무관하다(추론).

## Q6. 운영 부담과 작은 파일
- 작은 파일은 메타데이터와 여는 비용을 늘려 조회를 느리게 한다(Iceberg 관리 문서).
- **권장 크기**
  - Iceberg 목표 512MB(기본값), Delta 자동 합치기 [128MB](https://docs.delta.io/optimizations-oss/)
  - DuckDB 파일당 [100MB~10GB](https://duckdb.org/docs/2.0/guides/performance/file_formats.html), 행 묶음 10만~100만 행. 2,048행 묶음은 약 3.7배 느렸다.
  - 위 측정에서 1M 행 테이블 전체가 57MB였다. 수만 건 회사는 파일 하나도 권장 크기를 채우지 못한다(추론).
- **DuckLake 인라인**: 10행 미만의 변경은 파일 대신 카탈로그 DB 에 둔다. 30만 행을 3만 번에 나눠 넣은 뒤 집계가 1,574초에서 1.7초가 됐다. [만든 쪽 발표, 2026-04-02](https://ducklake.select/2026/04/02/data-inlining-in-ducklake/) 작은 자료가 결국 RDB 에 남는다는 뜻이기도 하다.
- **새로 생기는 일**(문서의 작업을 센 것)
  - 표 형식 공통 정기 작업 3~4가지: 합치기, 지운 행 반영, 스냅숏 만료, 안 쓰는 파일 정리
  - DuckLake: `CHECKPOINT` 하나로 묶을 수 있으나 [직접 예약](https://ducklake.select/docs/stable/duckdb/maintenance/recommended_maintenance)해야 한다.
  - pg_lake: 정리는 자동이지만 별도 서버 프로세스(pgduck_server)가 늘고, 그 메모리 상한 기본값이 시스템의 80%다.
  - 백업도 DB 와 파일을 같은 시점으로 맞춰야 한다(추론).

**이 규모에 권하거나 말리는 근거**
- 말림: 수백 GB~수 TB 이고 쓰는 쪽이 PostgreSQL 이면 PostgreSQL 로 충분하다. [Merced, 2026-09-02, 레이크하우스 판매사 소속](https://iceberglakehouse.com/posts/postgres-meets-the-lakehouse/)
- 말림: 약 1M 행 아래에서는 분석 엔진의 이득이 거의 없다(Q3 측정).
- 권함: 여러 엔진이 같은 자료를 읽거나, 수천만 행 이상 집계가 잦거나, 거의 안 바뀌는 이력을 싸게 오래 둘 때(추론).

## 같은 문제를 푼 오픈소스
| 이름 | 라이선스 · 최신판 | 맞는 점 | 걸리는 점 |
|---|---|---|---|
| [pg_duckdb](https://github.com/duckdb/pg_duckdb) | MIT, v1.2.3(2026-12-14) | PostgreSQL 14~19, SQL 그대로 | 기본은 슈퍼유저만. PG 와 DuckDB 테이블을 한 트랜잭션에서 함께 못 씀. 단순 집계는 더 느릴 수 있음 |
| [pg_lake](https://github.com/Snowflake-Labs/pg_lake) | Apache-2.0, v3.7.5(2026-12-14) | Iceberg 와 일반 테이블을 한 트랜잭션에서 씀, 자동 정리 | 색인 · 유일 · 외래 키 없음. UPDATE/DELETE 는 테이블당 하나씩 |
| [DuckLake](https://ducklake.select/2026/04/13/ducklake-10/) | MIT, 1.0(2026-04-13) | 카탈로그로 PostgreSQL 을 씀, 작은 쓰기에 강함 | 필수 제약만. 다른 엔진용 클라이언트는 초기 단계 |
| [Iceberg](https://github.com/apache/iceberg) | Apache-2.0, 1.12.0(2026-09-30) | 여러 엔진이 읽음 | 관리 작업이 많음 |
| [Delta Lake](https://github.com/delta-io/delta) | Apache-2.0, 4.5.0(2026-12-12) | 필수 · CHECK 강제 | 문서의 관리 절차가 Spark 중심 |
| [pg_ivm](https://github.com/sraoss/pg_ivm) | PostgreSQL License(미확인), v1.17 | 집계를 바로 갱신 | 쓰기가 느려짐 |

## 직접 재야 하는 것
1. 회사 테이블 · 원본 JSON · 변경 기록 · 7벌 사본의 실제 용량 비율(Q1 판정의 핵심)
2. 실제 크기의 단계 결과로 1백만 건 JSON 집계 시간. 공개 측정은 179바이트 문서였다.
3. 7벌 사본을 Parquet 으로 바꿨을 때의 용량, 되돌리기 시간, 한 사람 값 삭제 시간
4. 설치판 S3 호환 저장소에서 한 건 보기 시간

## 확인하지 못한 것
- PostgreSQL 15 에서 위 성능 수치가 같은지. 측정은 모두 18판이다.
- 1TB 아래에서 PostgreSQL 과 Iceberg 를 같은 조건으로 견준 독립 측정. 찾지 못했다.
- 암호화 키 삭제에 대한 감독 기관 원문(EDPB)과 국내 개인정보보호법의 해석. 국내법은 찾아보지 않았다.
- pg_duckdb 가 PostgreSQL 행 권한(RLS)을 그대로 지키는지. 문서에서 찾지 못했다.
- pg_lake 가 PostgreSQL 15 를 지원하는지. 확인하지 않았다.
- Iceberg 의 CHECK · 외래 키 규격. 개발판 규격(v4)에 강제하지 않는 기본 키 제약이 들어간 것만 봤다.
- PostgreSQL 에서 지운 값이 WAL · 백업에 남는 기간. 이번에 다루지 않았지만 파일 방식과 견줄 때 함께 봐야 한다.
