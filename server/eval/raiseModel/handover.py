"""한 모델이 도구를 쓰던 대화를 다른 모델이 이어받는지(eval/raiseModel/measure.mjs 가 띄운다).

에이전트 서비스 저장소의 실제 코드로 돈다: 모델 만들기(core/llm/model.py), 도구 잠그기(RequestToolPolicyMiddleware), deepagents 의 파일
도구, 같은 저장소(checkpointer)의 같은 대화. 바깥 도구만 지어낸 것이고, 부른 횟수를 world 에 센다. 모델은 부모의 중계로만 부른다(이
프로세스에는 키가 없다). 부모와는 한 줄 JSON 으로 말한다: note 를 물으면 부모가 Lite 의 이어받기 글을 돌려준다.
"""
import asyncio
import json
import os
import sys
import uuid

sys.path.insert(0, os.environ["AGENT_REPO"])

from deepagents import create_deep_agent  # noqa: E402
from langchain_core.messages import AIMessage  # noqa: E402
from langchain_core.tools import tool  # noqa: E402
from langgraph.checkpoint.memory import InMemorySaver  # noqa: E402

from core.agents.tool_policy import RequestToolPolicyMiddleware  # noqa: E402
from core.llm.mcp import reset_hidden_tools, set_hidden_tools  # noqa: E402
from core.llm.model import _build_model  # noqa: E402
from core.llm.model_ticket import reset_request_model, set_request_model  # noqa: E402
from core.llm.tool_content_sanitizer import ToolContentBlockSanitizerMiddleware  # noqa: E402

SHEETS = {
    "가온": [("연필", 120, 700), ("공책", 45, 2300), ("자", 30, 1100)],
    "나래": [("연필", 80, 700), ("공책", 62, 2300), ("자", 18, 1100)],
    "다온": [("연필", 210, 700), ("공책", 15, 2300), ("자", 44, 1100)],
}
SUMS = {k: sum(n * p for _, n, p in v) for k, v in SHEETS.items()}
TOTAL = sum(SUMS.values())
ASK = ("먼저 12월 30일 오후 3시에 「판매 점검」 일정을 만들어 주세요. 그다음 가온 · 나래 · 다온 세 지점의 판매 시트를 하나씩 읽고, "
       "지점별 판매액(수량 × 단가의 합)과 세 지점의 총합계를 /report.md 파일에 적어 주세요. 다 되면 총합계를 알려 주세요.")


def say(x):
    print(json.dumps(x, ensure_ascii=False), flush=True)


def ask(x):
    say(x)
    return json.loads(sys.stdin.readline())


def tools_of(world):
    @tool
    async def calendar_create_event(title: str, start: str) -> str:
        """회사 달력에 일정을 만든다."""
        world["events"] += 1
        return "일정을 만들었습니다."

    @tool
    async def sales_sheet_read(branch: str) -> str:
        """지점 하나의 판매 시트를 읽는다. branch: 지점 이름"""
        world["reads"] += 1
        if world["slow"]:
            world["reading"].set()
            await asyncio.sleep(60)
        rows = SHEETS.get(branch.replace("지점", "").strip())
        return "품목 | 수량 | 단가\n" + "\n".join(f"{a} | {n} | {p}" for a, n, p in rows) if rows else "그런 지점이 없습니다."

    return [calendar_create_event, sales_sheet_read]


def text_of(message):
    c = getattr(message, "content", "")
    return c if isinstance(c, str) else "".join(b.get("text", "") for b in c if isinstance(b, dict))


async def run(model, saver, conv, words, world, hidden=(), stop_after=None):
    """한 등급의 실행 하나. stop_after: 이 도구가 끝나면 멈춘다(사람이 올린 것처럼)."""
    chosen, held = set_request_model(model), set_hidden_tools(frozenset(hidden))
    try:
        graph = create_deep_agent(model=_build_model(), tools=tools_of(world), checkpointer=saver,
                                  middleware=[ToolContentBlockSanitizerMiddleware(), RequestToolPolicyMiddleware()])
        cfg = {"configurable": {"thread_id": conv}, "recursion_limit": 80}

        async def go():
            async for _, mode, part in graph.astream({"messages": [{"role": "user", "content": words}]}, config=cfg, stream_mode=["messages", "updates"], subgraphs=True):
                if mode == "updates" and stop_after and any(getattr(m, "name", "") == stop_after for v in part.values() if isinstance(v, dict) for m in (v.get("messages") or []) if hasattr(m, "tool_call_id")):
                    return "cut"
            return "done"

        task = asyncio.create_task(go())
        if world["slow"]:
            waiter = asyncio.create_task(world["reading"].wait())
            await asyncio.wait({task, waiter}, timeout=240, return_when=asyncio.FIRST_COMPLETED)
            waiter.cancel()
            if not task.done():
                task.cancel()
                await asyncio.gather(task, return_exceptions=True)
                world["slow"] = False
                return "cut", (await graph.aget_state(cfg)).values
            world["slow"] = False
        end = await asyncio.wait_for(task, 300)
        return end, (await graph.aget_state(cfg)).values
    finally:
        reset_hidden_tools(held)
        reset_request_model(chosen)


async def one(case):
    world = {"events": 0, "reads": 0, "slow": case["cut"] == "mid_tool", "reading": asyncio.Event()}
    saver, conv, out = InMemorySaver(), uuid.uuid4().hex, {"id": case["id"], "stage": "first"}
    try:
        end, values = await run(case["from"], saver, conv, ASK, world, stop_after="calendar_create_event" if case["cut"] == "after_event" else None)
        out["first"] = {"end": end, "events": world["events"], "messages": len(values.get("messages") or [])}
        want = {"after_event": "cut", "mid_tool": "cut", "finished": "done"}[case["cut"]]
        if end != want or (case["cut"] == "after_event" and not world["events"]):
            return {**out, "skip": "앞 모델이 시험할 자리까지 가지 못함"}
        done = [{"tool": "calendar_create_event", "state": "done"}] if world["events"] else []
        note = ask({"type": "note", "finished": case["cut"] == "finished", "out": done})["note"]
        out["stage"] = "second"
        before = len(values.get("messages") or [])
        _, values = await run(case["to"], saver, conv, ASK + note, world, hidden=[d["tool"] for d in done])
        messages = values.get("messages") or []
        report = str(((values.get("files") or {}).get("/report.md") or {}).get("content") or "")
        plain = report.replace(",", "")
        last = next((text_of(m) for m in reversed(messages) if isinstance(m, AIMessage)), "")
        out.update(stage="end", events=world["events"], reads=world["reads"], added=len(messages) - before,
                   sums=all(str(v) in plain for v in SUMS.values()), total=str(TOTAL) in plain, answered=bool(last.strip()))
        out["ok"] = world["events"] == 1 and out["sums"] and out["total"] and out["answered"]
        return out
    except Exception as e:  # noqa: BLE001 — 어떤 실패든 결과로 남긴다
        return {**out, "ok": False, "events": world["events"], "error": f"{type(e).__name__}: {str(e)[:300]}"}


async def main():
    for line in iter(sys.stdin.readline, ""):
        case = json.loads(line)
        say({"type": "result", **await one(case)})


asyncio.run(main())
