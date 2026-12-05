"""W49-01: the chatbot's tool loop (ADR-002): ask the model, run the tools it calls, repeat."""
import re
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy.orm import Session

from modules.chatbot.client import ChatClient
from modules.chatbot.tools import TOO_LONG, run_tool, tool_schemas

SYSTEM_PROMPT = (
    "Bạn là trợ lý tra cứu của hệ thống quản lý giải đấu esports. Chỉ trả lời về giải đấu, nhánh đấu, "
    "bảng xếp hạng, lịch trận và đội có trong hệ thống, dựa trên kết quả các tool được cung cấp. "
    "Không bịa số liệu: nếu tool không trả về dữ liệu thì nói là không tìm thấy. "
    "Câu hỏi ngoài phạm vi này thì từ chối lịch sự trong một câu. "
    "Bạn không thể tạo, sửa hay xóa dữ liệu. "
    "Giờ thi đấu trong kết quả tool là giờ Việt Nam (UTC+7). "
    "Trả lời ngắn gọn bằng tiếng Việt; khi nhắc tới giải thì ghi kèm mã giải dạng #<tournament_id>."
)
FALLBACK_ANSWER = "Xin lỗi, mình chưa trả lời được câu này. Bạn thử hỏi cụ thể hơn nhé."
TOO_MANY_ROUNDS = ("Câu hỏi này cần tra cứu nhiều bước hơn mức cho phép. "
                   "Bạn thử tách thành câu hỏi nhỏ hơn nhé.")
MAX_CALLS_PER_ROUND = 5
THINK_TAGS = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)


@dataclass
class ChatResult:
    answer: str
    tools_used: list[str] = field(default_factory=list)


def clean_answer(content: Any) -> str:
    text = THINK_TAGS.sub("", content if isinstance(content, str) else "").strip()
    return text or FALLBACK_ANSWER


def run_chat(db: Session, client: ChatClient, question: str, max_tool_rounds: int,
             max_tool_result_chars: int) -> ChatResult:
    messages: list[dict[str, Any]] = [{"role": "system", "content": SYSTEM_PROMPT},
                                      {"role": "user", "content": question}]
    tools = tool_schemas()
    used: list[str] = []
    for _ in range(max_tool_rounds + 1):
        message = client.complete(messages, tools)
        calls = message.get("tool_calls") or []
        if not calls:
            return ChatResult(clean_answer(message.get("content")), used)
        messages.append({"role": "assistant", "content": message.get("content") or "", "tool_calls": calls})
        for index, call in enumerate(calls):
            function = call.get("function") or {}
            name = str(function.get("name") or "")
            # Every tool_call id needs a reply; calls past the per-round cap get an error instead of running.
            result = (run_tool(db, name, function.get("arguments"), max_tool_result_chars)
                      if index < MAX_CALLS_PER_ROUND else '{"error": "Quá nhiều lần gọi tool trong một lượt."}')
            if len(result) > max_tool_result_chars:
                # Never cut JSON mid-record: the model would read a broken, silently incomplete result.
                result = TOO_LONG
            if index < MAX_CALLS_PER_ROUND:
                used.append(name)
            messages.append({"role": "tool", "tool_call_id": call.get("id", ""), "content": result})
    return ChatResult(TOO_MANY_ROUNDS, used)
