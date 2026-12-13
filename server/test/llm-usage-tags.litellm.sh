#!/usr/bin/env bash
# LUT-E-01 (change llm-usage-tags): a LiteLLM v1.82.3 of its own (Docker: its Postgres + the proxy, a made-up master key — nothing
# shared with a live server), with one model behind a stand-in upstream (test/llm-usage-tags.litellm.e2e.mjs answers as it, with
# token counts and a price per token so LiteLLM has spend to keep). Lite's own code makes calls as a request, a project turn, mail
# checking, a scheduled run and the company's own work, through a virtual key; then what LiteLLM kept is read back — per tag
# (/tag/daily/activity · LiteLLM_DailyTagSpend), per person (user: tags) and per call (LiteLLM_SpendLogs.request_tags; end_user stays empty).
#   cd server && bash test/llm-usage-tags.litellm.sh            # KEEP=1 leaves the containers up
#   DEEPAGENTS=<deepagents worktree> — its own model (core/llm/model.py) is called too, with the labels Lite hands it
set -euo pipefail
cd "$(dirname "$0")/.."
IMAGE=${LUT_LITELLM_IMAGE:-ghcr.io/berriai/litellm:v1.82.3}
PORT=${LUT_LITELLM_PORT:-4199}
UP=${LUT_UPSTREAM_PORT:-4198}
MASTER=sk-lut-local-master          # this test's own proxy only (made up here, never a real key)
DBPORT=${LUT_DB_PORT:-55498}
DIR=$(mktemp -d /tmp/lut-litellm.XXXXXX)
cleanup() {
  [ -n "${KEEP:-}" ] && { echo "containers kept: lut-litellm lut-litellm-db (docker rm -f lut-litellm lut-litellm-db)"; return; }
  docker rm -f lut-litellm lut-litellm-db >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker rm -f lut-litellm lut-litellm-db >/dev/null 2>&1 || true
cat > "$DIR/config.yaml" <<YAML
model_list:
  - model_name: demo-sonnet
    litellm_params:
      model: openai/demo-sonnet
      api_base: http://host.docker.internal:${UP}/v1
      api_key: stand-in-upstream
    model_info:
      input_cost_per_token: 0.000003
      output_cost_per_token: 0.000015
litellm_settings:
  drop_params: true
general_settings:
  master_key: ${MASTER}
  database_url: postgresql://litellm:litellm@host.docker.internal:${DBPORT}/litellm
  proxy_batch_write_at: 2
YAML
# (the default bridge: the proxy reaches its database through the host — a Docker with no address pool left cannot make a network)
docker run -d --name lut-litellm-db -p "127.0.0.1:${DBPORT}:5432" -e POSTGRES_USER=litellm -e POSTGRES_PASSWORD=litellm -e POSTGRES_DB=litellm postgres:16-alpine >/dev/null
for _ in $(seq 1 60); do docker exec lut-litellm-db pg_isready -U litellm >/dev/null 2>&1 && break; sleep 1; done
docker run -d --name lut-litellm -p "127.0.0.1:${PORT}:4000" --add-host host.docker.internal:host-gateway \
  -e DATABASE_URL="postgresql://litellm:litellm@host.docker.internal:${DBPORT}/litellm" -e LITELLM_MASTER_KEY="$MASTER" -e LITELLM_LOCAL_MODEL_COST_MAP=True \
  -v "$DIR/config.yaml:/app/config.yaml:ro" "$IMAGE" --config /app/config.yaml --port 4000 --num_workers 1 >/dev/null
echo "waiting for LiteLLM on :$PORT …"
for _ in $(seq 1 180); do curl -sf "http://127.0.0.1:${PORT}/health/readiness" >/dev/null 2>&1 && break; sleep 1; done
curl -sf "http://127.0.0.1:${PORT}/health/readiness" >/dev/null || { docker logs --tail 60 lut-litellm; exit 1; }
LUT_LITELLM_URL="http://127.0.0.1:${PORT}" LUT_MASTER="$MASTER" LUT_UPSTREAM_PORT="$UP" LUT_DB=lut-litellm-db \
  PRO_LLM_BASE_URL="http://127.0.0.1:${PORT}/v1" PRO_LLM_MODEL=demo-sonnet PRO_LLM_FAST_MODEL=demo-sonnet PRO_LLM_KEYS=off \
  node test/llm-usage-tags.litellm.e2e.mjs
