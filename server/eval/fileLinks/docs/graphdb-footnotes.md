# 그래프 DB 비교 — Neo4j 와 Apache AGE
가나정밀 데이터팀 · 2026-12 (시험용으로 지어낸 문서)

Neo4j 는 Cypher 를 쓰는 속성 그래프 DB 다.[^neo] AGE 는 PostgreSQL 확장으로 openCypher 를 받는다.[^age]
두 제품의 질의 언어는 ISO GQL 표준으로 모이고 있다.[^gql] 성능 비교는 LDBC 벤치마크를 기준으로 했다.[^ldbc]

| 항목 | Neo4j | AGE |
|---|---|---|
| 질의 언어 | Cypher | openCypher |
| 저장 | 자체 저장소 | PostgreSQL |

우리 팀 시험 환경 대시보드: https://grafana.example.org/d/graph-bench (사내 계정 필요)

## 출처
[^neo]: Neo4j 공식 문서, [The Neo4j Operations Manual](https://neo4j.com/docs/operations-manual/current/)
[^age]: Apache AGE 문서 https://age.apache.org/age-manual/master/intro/overview.html
[^gql]: ISO/IEC 39075:2024 GQL 소개, https://www.gqlstandards.org/
[^ldbc]: LDBC Social Network Benchmark, https://ldbcouncil.org/benchmarks/snb/

---
문의: 데이터팀 위키 https://wiki.example.org/data-team · 이 문서 원본 https://docs.example.org/edit/graphdb-compare
