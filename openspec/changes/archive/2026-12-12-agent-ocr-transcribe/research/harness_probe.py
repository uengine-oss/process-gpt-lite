"""deepagents 하네스가 PDF · 그림을 읽을 때 모델 API 로 실제로 무엇이 가는지 — 가짜 모델로 본다(실제 모델 호출 없음).

    cd <process-gpt-deepagents 작업 트리> && <venv>/bin/python harness_probe.py <자료 폴더> [read_file|view_pages]

가짜 모델은 첫 요청에서 도구 하나를 부르고(read_file 또는 view_pages), 두 번째 요청에 실린 메시지를
langchain-openai 가 LiteLLM(chat/completions)으로 보낼 모양으로 바꿔 요약한다. 운영과 같은 미들웨어
(ToolContentBlockSanitizerMiddleware, 있으면 PageViewMiddleware)를 붙인다.
"""
import asyncio
import json
import shutil
import sys
import tempfile
from pathlib import Path

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_openai.chat_models.base import _convert_message_to_dict
from langgraph.checkpoint.memory import InMemorySaver


class Probe(BaseChatModel):
    tool: str = "read_file"
    path: str = ""
    requests: list = []

    @property
    def _llm_type(self) -> str:
        return "probe"

    def bind_tools(self, tools, **kwargs):
        return self

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        self.requests.append(list(messages))
        if len(self.requests) == 1:
            msg = AIMessage(content="", tool_calls=[{"name": self.tool, "args": {"file_path": self.path}, "id": "c1"}])
        else:
            msg = AIMessage(content="끝")
        return ChatResult(generations=[ChatGeneration(message=msg)])


def summarize(d: dict) -> dict:
    c = d.get("content")
    if isinstance(c, list):
        parts = []
        for b in c:
            t = b.get("type")
            if t == "text":
                parts.append({"text": b["text"][:160]})
            elif t == "image_url":
                parts.append({"image_url": b["image_url"]["url"][:30] + f"…({len(b['image_url']['url'])} 자)"})
            else:
                parts.append({t: "…"})
        c = parts
    elif isinstance(c, str):
        c = c[:200]
    return {"role": d["role"], "content": c}


async def main(src: Path, tool: str, name: str) -> None:
    from deepagents import create_deep_agent
    from deepagents.backends.filesystem import FilesystemBackend
    from core.llm.tool_content_sanitizer import ToolContentBlockSanitizerMiddleware

    middleware = [ToolContentBlockSanitizerMiddleware()]
    tools = []
    try:
        from core.chat.page_view import PageViewMiddleware, view_pages, use_backend
        middleware.insert(0, PageViewMiddleware())
        tools.append(view_pages)
    except ImportError:
        use_backend = None
    root = Path(tempfile.mkdtemp())
    (root / "workspace").mkdir()
    shutil.copy(src / name, root / "workspace" / name)
    backend = FilesystemBackend(root_dir=root, virtual_mode=True)
    if use_backend:
        use_backend(backend)
    model = Probe(tool=tool, path=f"/workspace/{name}", requests=[])
    graph = create_deep_agent(model=model, tools=tools, backend=backend, checkpointer=InMemorySaver(), system_prompt="sys", middleware=middleware)
    await graph.ainvoke({"messages": [{"role": "user", "content": "슬라이드를 읽어 줘"}]}, config={"configurable": {"thread_id": "t"}})
    second = model.requests[1]
    sent = [summarize(_convert_message_to_dict(m)) for m in second if m.type in ("tool", "human")]
    print(json.dumps({"tool": tool, "file": name, "second_request": sent[1:]}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    src = Path(sys.argv[1])
    tool = sys.argv[2] if len(sys.argv) > 2 else "read_file"
    for name in (sys.argv[3:] or ["slides-ko.pdf", "slides-ko-13p.pdf"]):
        asyncio.run(main(src, tool, name))
