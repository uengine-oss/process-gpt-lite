# 독립 제품 · 오픈소스 조사 (2026-12-27)

`brief.md`만 읽고 공개 자료로 조사했다. 설치하거나 직접 잰 것은 없다. 별 수와 릴리스 날짜는 2026-12-27 `gh api`로 확인했다. 「추론」은 문서를 근거로 한 판단이고 시험하지 않았다.

## 결론

1. **조사한 레이크하우스 표 형식 가운데 회사 테이블의 필수 · 외래 키 · 유일 제약을 모두 대신 지켜 주는 것은 없다.** DuckLake · pg_lake(Iceberg)는 외래 키와 유일 제약이 없다고 문서에 적었다. 사람이 고치는 테이블은 PostgreSQL 일반 테이블에 남겨야 한다.
2. **「사본 없음」을 그대로 이루는 도구는 찾지 못했다.** pg_mooncake와 Supabase ETL은 원본을 둔 채 열 저장 사본을 더한다. 사본을 늘리지 않는 길은 둘이다. 오래된 파티션을 파일로 **옮기고 원본을 지우기**, 또는 원본 JSON을 뷰 · 식 색인 · 저장된 집계로 읽기.
3. **이득은 조회 엔진보다 열 저장에서 나온다.** ClickBench에서 pg_duckdb로 일반 테이블을 읽으면 PostgreSQL과 거의 같았고(11,525초 대 11,875초), Parquet을 읽으면 53초였다.
4. **PostgreSQL 15가 제약이다.** pg_lake는 16 이상만 지원한다. TimescaleDB는 2.29.0, Citus는 14.0.0에서 15 지원을 뺐다. PostgreSQL 15 지원은 [2027-11-11](https://www.postgresql.org/support/versioning/)에 끝난다.
5. **Supabase 이미지에는 pg_duckdb · pg_lake · pg_mooncake · pg_parquet · pg_ivm · Citus가 없다**([확장 목록](https://github.com/supabase/postgres/tree/develop/nix/ext)). 쓰려면 이미지를 직접 만들어 관리해야 한다. 앱 서버(Node) 안에서 DuckDB를 돌리면 이 문제를 피한다.

## 비교표

「상시」는 새로 띄울 상시 프로세스 수다. PostgreSQL과 S3 호환 저장소는 이미 있다고 보고 세지 않았다.

| 도구 | 라이선스 · 별 · 최근 릴리스 | PG 15 / Supabase 이미지 | 상시 | 한 행 고치기 · 지우기 | 제약 강제 | 로컬 |
|---|---|---|---|---|---|---|
| [DuckDB](https://github.com/duckdb/duckdb) + [Node 연결](https://github.com/duckdb/duckdb-node-neo) | MIT · 44,485 / 204 · 2.0.1(11-20) / 2.0.1-r.2(12-21) | 확장이 필요 없음 | 0 | 자체 파일은 됨. Parquet은 파일을 다시 씀(추론) | 자체 파일은 PK · FK · CHECK, Parquet은 없음 | 됨 |
| [DuckLake](https://ducklake.select/faq) | MIT · 3,472 · 규격 1.1(2026-10) | 카탈로그로 PG 12 이상, 확장 불필요 | 0 + 정기 정리 | 됨(지움 표시 뒤 정리) | PK · FK · UNIQUE · CHECK 없음 | 됨 |
| [pg_ducklake](https://github.com/relytcloud/pg_ducklake) (더한 후보) | MIT · 157 · 1.1.0(12-14) | 14~18 / 없음 | 0 + 정기 정리 | 됨 | DuckLake와 같음 | Docker |
| [pg_duckdb](https://github.com/duckdb/pg_duckdb) | MIT · 3,351 · 1.2.3(12-14) | 14~19 / 없음 | 0 | 일반 테이블은 PG 그대로 | 일반 테이블은 PG 그대로 | Docker |
| [pg_lake](https://github.com/Snowflake-Labs/pg_lake) | Apache-2.0 · 1,683 · 3.7.5(12-14) | **15 안 됨(16~19)** / 없음 | 1(`pgduck_server`) + 자동 정리 작업자 | 됨. 테이블마다 한 번에 하나 | NOT NULL · CHECK만 | Docker |
| [pg_mooncake](https://github.com/Mooncake-Labs/pg_mooncake) | MIT · 2,018 · 0.3(11-29). 직전은 2025-02 | 14~18 / 없음 | 확장 안 복제 작업 + 복제 슬롯 | 원본에서 고치면 약 0.5초 뒤 반영 | 원본에서만 | Docker |
| [pg_parquet](https://github.com/CrunchyData/pg_parquet) | PostgreSQL · 699 · 0.6.2(11-30) | 14~19 / 없음 | 0 | 없음(COPY 전용) | 없음 | 됨 |
| [Iceberg](https://github.com/apache/iceberg) + 카탈로그 | Apache-2.0 · 9,521 · 1.12.0(09-30) | PG와 별개 | 카탈로그 1 + 정기 정리 | 엔진에 따라 다름 | 식별 칸의 유일성은 [보장하지 않음](https://iceberg.apache.org/spec/) | 됨 |
| [delta-rs](https://github.com/delta-io/delta-rs) | Apache-2.0 · 3,403 · rust 1.1.5(11-27) | PG와 별개 | 0 + 정기 정리 | [DELETE · UPDATE · MERGE](https://github.com/delta-io/delta-rs/blob/main/docs/feature-table.md) | NOT NULL · CHECK | 됨 |
| [Supabase ETL](https://github.com/supabase/etl) | Apache-2.0 · 2,368 · **정식 릴리스 없음** | 15~19 / 별도 프로세스 | 1 이상 | 원본의 바뀜을 전달 | 도착지에 따라 다름 | 됨 |
| [Hydra columnar](https://github.com/hydradatabase/columnar) | 열 저장 부분 AGPL-3.0 · 3,039 · 1.1.2(**2024-04**) | 미확인 / 없음 | 0 | 됨(잦은 고치기엔 부적합) | btree · hash 색인과 그 제약 | Docker |
| [Citus columnar](https://github.com/citusdata/citus/blob/main/src/backend/columnar/README.md) | AGPL-3.0 · 12,900 · 15.0.0(12-16) | 14.0.0부터 15 뺌 / 없음 | 0 | **안 됨(덧붙이기만)** | FK 없음 | 됨 |
| [TimescaleDB](https://github.com/timescale/timescaledb) | Apache-2.0 + Timescale License · 24,011 · 2.32.3(12-10) | 2.28까지 / 15 이미지에 2.16.1, **Apache 판** | 0 + 정기 작업 | 압축된 자료는 미확인 | 미확인 | 됨 |
| [ClickHouse](https://github.com/ClickHouse/ClickHouse) | Apache-2.0 · 51,786 · 26.12(12-26) | PG와 별개 | 1 + 옮기는 프로세스 1 | 가벼운 DELETE, 실제 삭제는 나중 | PK도 유일하지 않음 | 됨 |
| PG 파티션 · 압축 · 저장된 집계 | PostgreSQL | 됨 / 됨 | 0 + 정기 작업 | 됨 | 모두. 파티션이면 유일 키에 파티션 키 포함 | 됨 |
| [pg_ivm](https://github.com/sraoss/pg_ivm) | PostgreSQL 계열(미확인) · 1,517 · 1.17(10-18) | 13~19 / 없음 | 0 | 원본을 고치면 집계도 바로 바뀜 | 원본에서 | 됨 |

## 도구별로 결정에 닿는 점

**DuckDB (Node).** 앱 프로세스 안에서 돈다. 자체 파일에는 [한 프로세스만 쓸 수 있고](https://duckdb.org/docs/2.0/connect/concurrency.html), 여러 프로세스가 쓰려면 Quack 서버나 「DuckLake + PostgreSQL 카탈로그」를 쓰라고 안내한다. Node 연결은 리눅스(musl 포함) · 맥 · 윈도용 바이너리가 있다. Parquet에는 회사 · 사람 · 칸 권한이 없어 서버가 조회마다 걸어야 한다.

**DuckLake.** 파일은 Parquet, 목록은 PostgreSQL에 둔다. 1.0(2026-04)부터 개발사가 운영용이라고 말한다. 기본 10행 이하의 작은 쓰기는 [카탈로그 DB에 먼저 담으므로](https://ducklake.select/docs/stable/duckdb/advanced_features/data_inlining), 건수가 적은 설치판에서는 자료 상당 부분이 여전히 RDB에 있게 된다(추론).

**pg_duckdb.** jsonb를 json으로 바꿔 읽고 jsonb 함수 · 연산자 다수가 DuckDB에 없다. 한 트랜잭션에서 PostgreSQL 테이블과 DuckDB 테이블을 함께 쓸 수 없다. 메모리 상한은 연결마다 걸리고, 0으로 두면 RAM의 80%다. 기본은 superuser만 쓸 수 있다.

**pg_lake.** 우리 문제와 가장 가까운 공개 예시인 [오래된 파티션을 Iceberg로 옮기기](https://github.com/Snowflake-Labs/pg_lake/blob/main/docs/use-case-archiving.md)가 있다. 최근 달은 일반 테이블, 지난 달은 Iceberg로 옮기고 파티션을 버린다. 사본이 아니라 이동이다. PostgreSQL 16 이상으로 올려야 쓸 수 있다.

**pg_mooncake.** 원본 테이블의 열 저장 거울이라 사본이 하나 는다. `wal_level=logical`이 필요하고, 거울을 읽는 데 사실상 superuser 권한이 필요하며, 거울 하나를 읽는 역할은 모든 거울을 읽을 수 있다. 회사별 권한과 맞지 않는다.

**Iceberg 카탈로그.** [Polaris](https://github.com/apache/polaris)(1.10.0, 12-25)와 [Lakekeeper](https://github.com/lakekeeper/lakekeeper)(0.15.3, 12-11, 단일 바이너리, PG 15 이상)가 있다. 어느 쪽이든 상시 프로세스가 하나 는다.

**Supabase.**
- [Analytics Buckets](https://supabase.com/docs/guides/storage/analytics/introduction)는 아직 알파다. 프로젝트마다 버킷 2개, 네임스페이스마다 테이블 10개가 기본 상한이다. Pipelines로 채우는 길은 지원을 끝냈다.
- [Pipelines](https://supabase.com/docs/guides/database/replication)는 공개 알파이고 도착지는 BigQuery · ClickHouse · DuckLake · Snowflake다.
- [Iceberg 외부 테이블](https://supabase.com/docs/guides/database/extensions/wrappers/iceberg)은 읽기와 덧붙이기만 되고 UPDATE · DELETE가 없다.
- [TimescaleDB](https://supabase.com/docs/guides/database/extensions/timescaledb)는 Apache 판이라 커뮤니티 판 기능을 못 쓰고, PG 17에서는 폐기됐다. 열 압축은 이 경로로 쓸 수 없다고 본다.
- 직접 설치용 compose의 기본 이미지는 이제 PostgreSQL 17이다. 15에 맞춰 확장을 고르면 곧 다시 골라야 한다.

**PostgreSQL 자체 기능.** [저장된 집계](https://www.postgresql.org/docs/15/sql-refreshmaterializedview.html)는 새로 고칠 때 전체를 다시 계산한다. pg_ivm은 바뀐 만큼만 고치지만 원본 쓰기가 느려지고, 파티션 테이블을 원본으로 쓸 수 없으며, 집계는 count · sum · avg · min · max만 된다. TOAST 압축은 값 단위라 열 저장만큼 줄지 않는다(추론).

## 공개 성능 수치 (직접 잰 값 아님)

**JSONBench** — ClickHouse사가 운영하는 **판매사 발표**. [원자료](https://github.com/ClickHouse/JSONBench), m6i.8xlarge, 세 번 가운데 가장 빠른 값. 날짜와 버전이 서로 다르다.

| 문서 수 | 엔진(잰 날) | 용량 | 집계 5개 시간(초) |
|---|---|---|---|
| 1백만 | PostgreSQL 16.6 jsonb(2025-01) | 731MB(색인 144MB 포함) | 0.13 / **2.12** / 0.36 / 0.22 / 0.25 |
| 1백만 | DuckDB 1.1.3 자체 저장(2025-03) | 485MB | 0.11 / 0.32 / 0.33 / 0.26 / 0.26 |
| 1백만 | ClickHouse 25.11(2025-11) | 99MB | 0.004~0.022 |
| 1천만(실제 적재 7백만) | PostgreSQL 16.6 | 5.8GB | 0.95 / **9.56** / 2.60 / 1.93 / 2.11 |
| 1천만(실제 적재 9.7백만) | DuckDB 1.1.3 | 4.8GB | 0.61 / 1.61 / 1.55 / 1.03 / 1.11 |

- 1백만 건 jsonb 집계는 다섯 개 모두 5초 안이다. 느린 하나는 고유 사용자 수(`COUNT(DISTINCT)`)다. 1초 기준은 넷만 넘는다.
- 7백만 건에서는 그 하나가 5초를 넘는다. 32 vCPU 장비라 작은 서버에서는 더 느릴 수 있다.

**ClickBench** — 역시 ClickHouse사가 운영한다. [원자료](https://github.com/ClickHouse/ClickBench), 약 1억 행 · 105칸, c6a.4xlarge(16 vCPU · 32GB), 질의 43개. 합계와 중앙값은 공개 원자료의 더운 실행 최솟값으로 이번에 계산했다.

| 엔진(결과 날짜) | 용량 | 43개 합 | 중앙값 |
|---|---|---|---|
| PostgreSQL 색인 없음(2026-09-21) | 106.5GB | 11,875초 | 258초 |
| PostgreSQL 색인 있음(2025-03-10) | 124.4GB | 4,086초 | 2.05초 |
| pg_duckdb, 일반 테이블(2025-09-04) | 106.5GB | 11,525초 | 258초 |
| pg_duckdb, Parquet(2026-12-12) | 14.8GB | 53초 | 0.63초 |
| pg_mooncake(2026-12-12) | 14.6GB | 61초 | 0.73초 |
| DuckDB, Parquet(2026-12-12) | 14.8GB | 33초 | 0.37초 |
| TimescaleDB(2026-05-10) | 19.3GB | 569초 | 1.80초 |
| Citus(2026-05-10) | 19.0GB | 1,745초 | 20.0초 |
| Hydra(2023-09-19) | 19.0GB | 479초 | 3.59초 |
| ClickHouse(2026-12-27) | 9.0GB | 8.9초 | 0.06초 |

Parquet은 행 저장의 약 1/7이다. 다만 칸이 많은 웹 로그이고 1억 행이라 수만 건 업무 자료에 그대로 옮길 수 없다.

**그 밖**
- [DuckLake](https://ducklake.select/2026/04/02/data-inlining-in-ducklake/)(2026-04-02, **개발사 발표**): Iceberg보다 조회 926배 · 적재 105배. 작은 묶음을 계속 넣는 조건이라 일반 비교로 쓰면 안 된다.
- [pg_ivm](https://github.com/sraoss/pg_ivm)(**개발사 발표**, 날짜 · 장비 없음): 1천만 행 조인 뷰에서 한 행 고치기 9ms → 15ms. 저장된 집계 전체 새로 고침은 20.6초.

## 한 건 삭제가 파일에서 실제로 사라지는가 (Q4)

DuckLake · pg_lake · Delta는 `DELETE`만으로 값이 파일에서 바로 사라지지 않는다. 지운 표시를 남기거나 새 파일을 쓰고, 옛 파일은 이력 때문에 남는다.

| 도구 | 값이 사라지기까지 |
|---|---|
| DuckLake | [파일 다시 쓰기](https://ducklake.select/docs/stable/duckdb/maintenance/rewrite_data_files)(기본은 95% 넘게 지워진 파일만) → 스냅숏 만료 → [파일 정리](https://ducklake.select/docs/stable/duckdb/maintenance/cleanup_of_files) |
| pg_lake | 정리 작업이 합침 → 스냅숏 만료 → 참조 없는 파일은 기본 [10일](https://github.com/Snowflake-Labs/pg_lake/blob/main/docs/iceberg-maintenance.md) 뒤 삭제 |
| Delta | [VACUUM](https://docs.delta.io/delta-utility/)을 직접 돌려야 하고 기본 보관은 7일 |
| ClickHouse | [가림 표시](https://clickhouse.com/docs/guides/developer/lightweight-delete) 뒤 배경 병합 때 삭제. 강제하려면 무거운 작업 |

판단은 **조건부 가능**이다. 전체가 아니라 그 행이 든 파일만 다시 쓰면 되므로, 파일을 회사 · 달로 나누고 보관 설정을 줄여 곧바로 정리하면 1분 안이 될 수 있다(추론, 재야 함). 대신 과거 시점 보기와, 읽는 중인 질의를 보호하는 여유를 잃는다. 저장소의 버전 관리와 백업도 따로 비워야 한다.

## 업무 플랫폼은 어떻게 나누나

- **Camunda 8 Optimize:** 사본을 늘리는 방식이다. 엔진 사건을 Elasticsearch/OpenSearch에 쓰고, Optimize가 읽어 자기 분석 색인으로 바꿔 다시 쓴다. 문서가 [두 번 쓴다](https://docs.camunda.io/docs/components/best-practices/architecture/data-flow/)고 밝힌다. [이력 정리](https://docs.camunda.io/docs/self-managed/components/optimize/configuration/history-cleanup/)는 기본이 꺼짐이고, 설정 기본값은 매일 1시 · 2년 보관이다.
- **Temporal:** 끝난 실행의 이력을 blob 저장소로 [복사](https://docs.temporal.io/temporal-service/archival)하고, 보관 기간이 지나면 주 저장소에서 지운다. 한동안 두 곳에 있다. 이 기능은 아직 실험 단계이고 Docker 실행에서는 지원하지 않는다.
- **ServiceNow(검색 요약만 봄, 원문 미확인):** 같은 DB의 보관 테이블(`ar_*`)로 옮긴다. 상위 라이선스에는 오브젝트 저장소를 쓰는 Live Archive가 있고, 고치려면 주 테이블로 되돌려야 한다고 한다.

Camunda와 Temporal은 실행 중 자료를 운영 저장소에 두고, 분석 · 보관 쪽에는 끝난 일이나 사건 기록을 따로 둔다. 사람이 고치는 테이블을 파일로 대신한 예는 이 조사에서 찾지 못했다.

## 규모별 추천

**서버 한 대 · 수천~수만 건: PostgreSQL만 쓴다.**
- 확장도 상시 프로세스도 늘지 않고 고치기 · 제약 · 권한 · 즉시 삭제가 그대로다. 1백만 건 공개 수치도 5초 안이라 파일로 옮길 성능 이유가 없다.
- 먼저 줄일 것은 매일 뜨는 전체 사본 7벌이다. 이것을 Parquet으로 오브젝트 저장소에 내보내면 RDB 용량이 준다. 앱 서버의 DuckDB로 하면 PostgreSQL 이미지를 바꾸지 않아도 된다. 개인정보를 지울 때 이 파일도 다시 써야 한다.

**수백만 건 이상 큰 회사: 고치는 테이블은 PostgreSQL, 끝난 옛 기록만 파일로 옮긴다.**
1. 단계 기록과 변경 기록을 달 단위로 파티션하고 자주 보는 집계를 저장한다.
2. 집계가 5초를 넘거나 용량이 부담되면 오래된 파티션을 Parquet으로 옮기고 원본 파티션을 지운다. 형식은 **DuckLake(카탈로그는 기존 PostgreSQL) + Node DuckDB**가 가장 가볍다. 상시 프로세스가 늘지 않고 정기 작업만 는다.
3. PostgreSQL을 16 이상으로 올리고 확장 이미지를 직접 관리할 수 있으면 pg_lake도 후보다. 다른 분석 도구와 나눠 쓸 때 유리하다.
4. 수억 건을 여러 사람이 동시에 분석할 때만 ClickHouse를 검토한다. 상시 프로세스 둘과 사본 하나가 는다.

**권하지 않음:** Hydra(2024-04 뒤 릴리스 없음), Citus columnar(고치기 불가), TimescaleDB 압축(Supabase 이미지에서 막힘), pg_mooncake(권한 · 사본), Analytics Buckets(알파).

## 확인하지 못한 것

- 우리 자료 모양과 작은 서버에서의 속도 · 용량. 파일이 이득인 정확한 건수는 공개 수치로 정할 수 없다.
- Parquet이나 DuckLake에서 한 건 보기 · 고치기의 지연, 삭제부터 파일 정리까지 걸리는 시간.
- Node DuckDB를 앱 서버 안에서 돌릴 때의 메모리 사용과 다른 요청에 주는 영향.
- pg_duckdb · pg_lake · pg_ducklake에서 행 단위 권한(RLS)이 지켜지는지.
- 직접 설치한 Supabase에서 Analytics Buckets를 켤 수 있는지. 기본 compose에서는 관련 설정을 찾지 못했다.
- TimescaleDB 압축 자료 고치기와 판별 기능표의 원문, Hydra의 PG 15 지원, ServiceNow 원문(접근 거부).
- Citus 13.x의 PG 15 지원은 「14.0.0에서 뺐다」는 기록에서 미루어 본 것이다.
