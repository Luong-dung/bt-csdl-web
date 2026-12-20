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
| `CHAT_MAX_TOOL_RESULT_CHARS` | `4000` | Ngân sách ký tự cho mỗi kết quả tool (gói Free tính token theo phút). Danh sách dài được chia phần trọn từng phần tử; kết quả vẫn quá dài thì model nhận `{"error": "Kết quả quá dài..."}`, không bao giờ nhận JSON bị cắt giữa chừng. |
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
- **Danh sách có thể dài** (theo số đội, không theo `limit`): khai báo `page_keys` trong `ChatTool` (mỗi kết quả chỉ chứa một danh sách dài; hai danh sách dài thì cho lấy riêng bằng tham số như `part` của `get_bracket`, trường text không giới hạn thì rút gọn) và tham số `offset`. `run_tool` giữ trọn từng phần tử từ `offset` trong ngân sách `CHAT_MAX_TOOL_RESULT_CHARS`, thêm `total`, `offset`, `next_offset` (null là hết); model gọi lại với `offset = next_offset` để lấy tiếp. Không phần tử nào vừa thì trả lỗi "quá dài".

### Bộ tool hiện có (W49-02)

Mọi tool chỉ đọc, trả đúng dữ liệu người dùng ẩn danh xem được qua API công khai (bảng xếp hạng dùng chung `core.standings.bracket_standings` với `GET .../bracket/standings`, trận dùng `match_reads`, đội chỉ tính đơn `APPROVED`). Giờ thi đấu trả theo giờ Việt Nam (`YYYY-MM-DD HH:MM`, UTC+7). Giải không tồn tại hoặc chưa có nhánh đấu thì tool trả `{"error": ...}` để model tự báo không tìm thấy.

| Tool | Tham số | Trả về | Câu hỏi mẫu |
|---|---|---|---|
| `search_tournaments` | `name?`, `status?`, `limit≤10` | mã giải, tên, trạng thái, thể thức, game, ngày | "Giải nào đang diễn ra?" |
| `get_tournament` | `tournament_id`, `part` (`teams` mặc định / `stages`), `offset?` | chi tiết, khu vực, mô tả (tối đa 500 ký tự), `stage_count`, `approved_team_count`, `has_bracket`, `standings_status`, `champion` (chỉ khi chung kết xong) ở mọi lần gọi; `part=teams`: đội đã duyệt; `part=stages`: tên các vòng. Hai danh sách lấy riêng, mỗi danh sách chia phần được, nên 50 vòng tên 80 ký tự không làm mất thông tin giải | "Đội nào vô địch giải X?" |
| `get_standings` | `tournament_id`, `team_name?`, `offset?` (chia phần `items`) | `status` (`PROVISIONAL`/`FINAL`/`CANCELLED`), từng đội: `rank` (null = chưa xếp hạng), `still_in_bracket` (false hết khi giải hủy), thắng/thua/số trận | "Đội X đứng hạng mấy ở giải Y?" |
| `get_bracket` | `tournament_id`, `part` (`matches` mặc định / `remaining_teams`), `round?` (1–6, với `matches`), `offset?` | `status` như `get_standings`, `remaining_team_count` (0 khi giải hủy); `part=matches`: các trận theo vòng (`bracket_round`, `position`), hai đội, tỉ số, đội thắng, giờ; `part=remaining_teams`: tên các đội còn tranh giải (rỗng khi giải hủy). Hai danh sách lấy riêng, mỗi danh sách chia phần được, nên nhánh 64 đội tên dài 80 ký tự vẫn vừa 4000 ký tự mỗi lần gọi | "Giải X còn những đội nào?" |
| `list_matches` | `tournament_id?`, `team_name?`, `when` (`upcoming`/`recent`), `limit≤10` | trận sắp tới (sớm nhất trước, bỏ trận của giải đã kết thúc/hủy) hoặc kết quả mới nhất | "Trận tiếp theo của đội X là khi nào?" |
| `search_teams` | `name` (tên hoặc tag), `limit≤10` | mã đội, tên, tag, game, tối đa 5 giải đội đã được duyệt | "Đội X đang đá giải nào?" |
| `list_games` | `offset?` | tổng số game, tên tối đa 20 game và `next_offset` nếu còn | "Có tất cả bao nhiêu game?" |
| `get_team_members` | `team` (tên, tag hoặc ID đội) | xác định đội; khi khớp duy nhất, backend trả tối đa 20 thành viên đang hoạt động lấy từ thông tin công khai | "Đội X gồm những ai?" |

Kết quả gửi model không chứa email, username, roster thi đấu, đơn đăng ký chưa duyệt, phân quyền hay audit (`test_chatbot_tools.py::test_no_tool_result_exposes_private_fields`). Backend tự định dạng câu trả lời thành viên từ username và vai trò công khai khi tìm thấy đúng đội.

**Chưa làm:** chưa thử với Groq thật (máy chạy test chưa có khóa), nên chưa chốt model mặc định. Khi có khóa, chạy bộ câu mẫu ở mục 5 bằng tay rồi ghi kết quả vào bảng tuần.

## 5. Kiểm thử

- `tests/test_chatbot.py`: endpoint (503 khi tắt, trả lời trực tiếp, vòng tool, tool lỗi/tham số độc, giới hạn lượt/số tool, kết quả quá dài thành lỗi JSON hợp lệ, 503 khi dịch vụ lỗi có `Retry-After`, 422, 429, lưu `chat_messages`), mọi tool là `read`, schema tool có `additionalProperties: false`. Chạy SQLite và PostgreSQL.
- `tests/test_chatbot_providers.py`: chọn nhà cung cấp (Groq tắt khi thiếu khóa, khóa Groq không gửi sang nhà cung cấp khác, bot local không gửi header khóa, thiếu model/URL thì tắt, tên lạ thì tắt, nhà cung cấp mới tự mang client).
- `tests/test_chatbot_client.py`: client với `httpx.MockTransport` (body gửi đi, 429 ngắn/dài, hết hạn mức ngày, 5xx, lỗi mạng, phản hồi hỏng không lộ khóa).
- `tests/test_chatbot_tools.py` (W49-02): chạy trên dữ liệu kịch bản demo W48-01; so kết quả từng tool với API công khai (bảng xếp hạng, bracket, đội đã duyệt), đội vô địch, đội còn lại, trận sắp tới/gần đây, chỉ hiện giải đã duyệt, lỗi trả cho model, không lộ trường riêng tư; bộ câu mẫu ADR-002 (hạng của đội, trận tiếp theo, đội vô địch, đội còn lại, câu ngoài phạm vi) chạy qua vòng tool với model giả; giải hủy giữa nhánh không còn đội tranh giải; bracket 64 đội tên dài 80 ký tự qua `run_chat` (cả nhánh, lọc vòng 1, `remaining_teams`) là JSON hợp lệ trong 4000 ký tự, đi theo `next_offset` lấy đủ 63 trận đúng thứ tự và đủ 64 đội; bảng xếp hạng/đội đã duyệt 64 đội chia phần, mô tả dài bị rút gọn; 50 vòng tên 80 ký tự tạo qua API vẫn giữ tên, trạng thái giải ở mọi trang và lấy đủ theo `next_offset`. SQLite và PostgreSQL.
- CI không gọi Groq thật: test thay client bằng `FakeClient` qua `app.dependency_overrides[get_chat_client]`.
