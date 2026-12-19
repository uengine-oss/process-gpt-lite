# 온톨로지 표준 비교 조사 보고서
(가나정밀 교육팀 · 시험용으로 지어낸 문서)

## 1. 요약
RDF, OWL, SPARQL 세 표준을 비교했다. 개념 정리는 이 책을 따랐다.[^1] 그래프 DB 는 별도 보고서에서 다룬다.

## 2. 추천 교재
| 순서 | 자료 | 내용 | 주소 |
|---|---|---|---|
| 1 | RDF 1.1 Primer | 트리플·그래프 기초 | https://www.w3.org/TR/rdf11-primer/ |
| 2 | [OWL 2 Primer](https://www.w3.org/TR/owl2-primer/) | 클래스·속성·추론 | — |
| 3 | SPARQL 1.1 Query Language | 질의 | <https://www.w3.org/TR/sparql11-query/> |
| 4 | SHACL 명세 | 형상 검증 | https://www.w3.org/TR/shacl/ |

실습은 Apache Jena 튜토리얼(https://jena.apache.org/tutorials/rdf_api.html)을 따라 하면 좋다. 입문용 블로그 글 https://medium.com/@gana-edu/rdf-intro 도 읽을 만하다.
용어 뜻은 위키 https://ko.wikipedia.org/wiki/RDF에서 확인했다.

```sparql
# 실습용 질의 끝점: https://query.example.org/sparql
SELECT * WHERE { ?s ?p ?o } LIMIT 10
```

## 3. 참고
[^1]: Semantic Web for the Working Ontologist 요약, https://workingontologist.org/ .
- 표지 그림: ![표지](https://images.example.org/cover.png)
- 이 보고서의 라이선스: https://creativecommons.org/licenses/by/4.0/
- 작성 도구 내려받기: https://code.visualstudio.com/download
