# W49-01 — Chatbot tra cứu: contract backend

Theo [ADR-002](./ADR/002-chatbot-tra-cuu.md) (cập nhật 30/11/2026: dùng Groq Cloud gói Free). Tài liệu này là đầu vào cho W49-02 (tool), W49-03 (UI) và W49-04 (test an toàn).

## 1. Cấu hình

Biến môi trường của backend (xem `backend/.env.example`):

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `CHAT_PROVIDER` | `groq` | Nhà cung cấp trong `backend/modules/chatbot/providers.py`: `groq`, `openrouter`, `ollama`, `lmstudio`, `openai_compatible`. Tên lạ thì chatbot tắt. |
| `CHAT_API_KEY` | rỗng | Khóa của nhà cung cấp (Groq: tạo miễn phí tại console.groq.com; `GROQ_API_KEY` cũng được nhận khi dùng `groq`). Nhà cung cấp cần khóa mà thiếu khóa thì **chatbot tắt**: `POST /api/v1/chat` trả 503, phần còn lại chạy bình thường. Bot local (`ollama`, `lmstudio`) không cần khóa. Không commit khóa. |
| `CHAT_BASE_URL` | theo nhà cung cấp | Ghi đè URL (bắt buộc với `openai_compatible`). |
| `CHAT_MODEL` | theo nhà cung cấp (`groq`: `openai/gpt-oss-120b`) | Bắt buộc với nhà cung cấp không có model mặc định (bot local, OpenRouter). Model Groq chốt sau khi chạy bộ câu mẫu (W49-02). |
| `CHAT_MAX_TOKENS` | `800` | Giới hạn độ dài câu trả lời. |
| `CHAT_MAX_TOOL_ROUNDS` | `4` | Số lượt gọi tool tối đa mỗi câu hỏi; mỗi lượt chạy tối đa 5 tool. |
| `CHAT_MAX_TOOL_RESULT_CHARS` | `4000` | Kết quả tool dài hơn bị cắt (gói Free tính token theo phút). |
| `CHAT_RATE_LIMIT_PER_MINUTE` | `10` | Số câu hỏi mỗi phút cho một địa chỉ IP (trong một tiến trình backend). Tính theo IP kết nối trực tiếp: nếu deploy sau reverse proxy thì mọi người dùng chung IP của proxy, phải đọc IP thật từ header của proxy (chưa làm, hiện chạy local). |
| `CHAT_TIMEOUT_SECONDS` | `30` | Timeout mỗi request tới dịch vụ AI. |

### Thêm nhà cung cấp hoặc bot local khác

Thêm một dòng `Provider(base_url, model mặc định, needs_key)` vào `PROVIDERS` trong `backend/modules/chatbot/providers.py`, rồi đặt `CHAT_PROVIDER`. Dịch vụ tương thích OpenAI (`/chat/completions` có `tools`) dùng luôn `OpenAICompatibleClient`. Dịch vụ định dạng khác (ví dụ Messages API của Claude) cần thêm một lớp client có hàm `complete(messages, tools)` nhận tin nhắn/tool dạng OpenAI và trả tin nhắn trợ lý dạng OpenAI, truyền vào `factory`. Vòng lặp tool, route và bảng không phải sửa.

## 2. API

### `GET /api/v1/chat/status`

`200 {"enabled": true|false}`, không cần đăng nhập. UI ẩn khung chat khi `enabled` là `false`.

### `POST /api/v1/chat`

Không cần đăng nhập; mọi phản hồi có `Cache-Control: no-store`.

Request: `{"question": "...", "session_id": "..."}`
- `question`: 1–500 ký tự sau khi bỏ khoảng trắng đầu/cuối.
- `session_id` (tùy chọn): `^[A-Za-z0-9_-]{8,64}$`. Bỏ trống thì server tạo mới và trả về; UI giữ lại để gửi ở câu sau. Hiện mỗi câu hỏi độc lập, chưa đưa lịch sử hội thoại vào model.
- Trường lạ → 422.

| Mã | Khi nào | Body |
|---|---|---|
| 200 | Trả lời xong | `{"session_id", "answer", "tools_used": ["search_tournaments", ...]}` |
| 422 | Câu hỏi rỗng/quá dài, `session_id` sai, trường lạ | lỗi validate của FastAPI |
| 429 | Quá `CHAT_RATE_LIMIT_PER_MINUTE` | `detail` tiếng Việt, header `Retry-After` (giây) |
| 503 | Chưa có khóa; dịch vụ AI quá tải (header `Retry-After`), hết hạn mức ngày, lỗi mạng/5xx, phản hồi hỏng | `detail` tiếng Việt, hiển thị thẳng cho người dùng được |

Gọi dịch vụ AI: lỗi mạng/5xx thử lại 1 lần; 429 có `retry-after` ≤ 3 giây thì chờ rồi thử lại 1 lần, lâu hơn thì trả 503 ngay (request web không treo); thông báo hết hạn mức ngày (TPD/RPD) trả 503 riêng.

## 3. Bảng `chat_messages`

Mỗi câu hỏi một dòng, kể cả khi lỗi dịch vụ AI (`FAILED`). Không lưu user id, IP hay token. Câu hỏi lỗi validate (422), bị chặn (429) hoặc khi chatbot tắt (503 chưa có khóa) không được lưu.

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `message_id` | SERIAL PK | |
| `session_id` | VARCHAR(64) NOT NULL | index `(session_id, message_id)` |
| `question` | TEXT NOT NULL | |
| `answer` | TEXT | bắt buộc khi `status = 'ANSWERED'` |
| `status` | VARCHAR(20) NOT NULL | `ANSWERED` / `FAILED` |
| `tools_used` | JSON NOT NULL | danh sách tên tool đã chạy |
| `model` | VARCHAR(100) NOT NULL | |
| `latency_ms` | INTEGER NOT NULL ≥ 0 | |
| `created_at` | TIMESTAMPTZ NOT NULL DEFAULT now() | index |

Migration `i49a01b00001`, đồng bộ `database/schema_postgres.sql` (`test_schema_sql_sync.py`: 22 bảng nghiệp vụ).

## 4. Thêm tool (W49-02)

Tool nằm trong `backend/modules/chatbot/tools.py`, đăng ký trong `TOOLS`:

```python
class GetStandingsArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")       # bắt buộc: tham số lạ → lỗi trả về cho model
    tournament_id: int = Field(gt=0, description="Mã giải")

def get_standings(db: Session, args: GetStandingsArgs) -> list[dict]:
    ...  # chỉ đọc, chỉ dữ liệu công khai, trả về gọn

ChatTool("get_standings", "Mô tả tiếng Việt cho model", GetStandingsArgs, get_standings)
```

Quy tắc:
- **Chỉ đọc**: `kind` luôn là `"read"`; không `db.add`/`commit`/`delete`, không SQL thô từ tham số.
- **Chỉ dữ liệu công khai**: giống người dùng ẩn danh xem qua API; không email, roster nháp, assignment, audit, dữ liệu admin.
- **Gọn**: chỉ các trường cần trả lời, giới hạn số dòng (`limit` tối đa nhỏ).
- Tham số sai, tool không tồn tại, JSON hỏng, lỗi đọc DB (`SQLAlchemyError`, session được rollback): `run_tool` trả `{"error": ...}` cho model, không ném lỗi ra API.
- Tìm theo tên dùng `contains(..., autoescape=True)` để `%`/`_` trong tham số không thành ký tự đại diện.

Tool mẫu hiện có: `search_tournaments(name?, status?, limit≤10)`.

## 5. Kiểm thử

- `tests/test_chatbot.py`: endpoint (503 khi tắt, trả lời trực tiếp, vòng tool, tool lỗi/tham số độc, giới hạn lượt/số tool, cắt kết quả, 503 khi dịch vụ lỗi có `Retry-After`, 422, 429, lưu `chat_messages`), mọi tool là `read`, schema tool có `additionalProperties: false`. Chạy SQLite và PostgreSQL.
- `tests/test_chatbot_providers.py`: chọn nhà cung cấp (Groq tắt khi thiếu khóa, khóa Groq không gửi sang nhà cung cấp khác, bot local không gửi header khóa, thiếu model/URL thì tắt, tên lạ thì tắt, nhà cung cấp mới tự mang client).
- `tests/test_chatbot_client.py`: client với `httpx.MockTransport` (body gửi đi, 429 ngắn/dài, hết hạn mức ngày, 5xx, lỗi mạng, phản hồi hỏng không lộ khóa).
- CI không gọi Groq thật: test thay client bằng `FakeClient` qua `app.dependency_overrides[get_chat_client]`.
