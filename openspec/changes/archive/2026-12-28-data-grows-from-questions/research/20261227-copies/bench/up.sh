#!/bin/bash
# 이 시험의 컨테이너 둘만 띄운다. CPU 4 · 메모리 8GB, 포트는 밖에 열지 않는다. 비밀번호는 시험용 고정값
set -e
cd "$(dirname "$0")/.."
L="--cpus 4 --memory 8g"
docker run -d --name dgq-bench-pg $L --shm-size 1g -e POSTGRES_PASSWORD=bench-only supabase/postgres:15.8.1.060 postgres -D /etc/postgresql >/dev/null
docker run -d --name dgq-bench-py $L --network container:dgq-bench-pg -v "$PWD":/w:ro python:3.12-slim sleep 100000 >/dev/null
docker exec dgq-bench-py pip install -q --root-user-action=ignore duckdb==2.0.1 'psycopg[binary]' pyarrow numpy
until docker exec dgq-bench-pg psql -U supabase_admin -h localhost -d postgres -Atc 'select 1' >/dev/null 2>&1; do sleep 1; done
