#!/bin/bash
# 시험용 컨테이너 셋만 띄운다(다른 것은 건드리지 않음). 저마다 CPU 4 · 메모리 8GB 상한. 비밀번호는 시험용 고정값, 포트는 밖에 열지 않는다.
# 네트워크는 PG 컨테이너의 것을 함께 쓴다(셋이 서로 localhost).
set -e
cd "$(dirname "$0")/.."
L="--cpus 4 --memory 8g"
docker run -d --name dlr-bench-pg $L --shm-size 1g -e POSTGRES_PASSWORD=bench-only supabase/postgres:15.8.1.060 postgres -D /etc/postgresql >/dev/null
docker run -d --name dlr-bench-s3 $L --network container:dlr-bench-pg chrislusf/seaweedfs:latest server -s3 -dir=/data -volume.max=50 >/dev/null
docker run -d --name dlr-bench-py $L --network container:dlr-bench-pg -v "$PWD":/w:ro python:3.12-slim sleep 100000 >/dev/null
docker exec dlr-bench-py pip install -q --root-user-action=ignore duckdb==2.0.1 'psycopg[binary]' pyarrow numpy boto3
until docker exec dlr-bench-pg psql -U supabase_admin -h localhost -d postgres -Atc 'select 1' >/dev/null 2>&1; do sleep 1; done
