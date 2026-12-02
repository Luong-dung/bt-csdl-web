# W49-05 — Điểm từng ván (`match_games`): contract backend

Tài liệu này là đầu vào cho W49-07 (UI nhập kết quả BO và hiển thị điểm ván). Điểm ván là **tùy chọn**: client cũ gửi kết quả như W45 vẫn chạy y nguyên.

## 1. Bảng `match_games`

Migration `j49a05b00001` (sau `i49a01b00001`), đồng bộ trong `database/schema_postgres.sql`. Đây là bảng nghiệp vụ thứ 23.

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `game_id` | `SERIAL` PK | |
| `match_id` | `INTEGER NOT NULL` | FK `matches`, `ON DELETE CASCADE` (`fk_match_games_match`) |
| `game_no` | `INTEGER NOT NULL` | Thứ tự ván, 1–7 (`ck_match_games_game_no`) |
| `score_team1`, `score_team2` | `INTEGER NOT NULL` | Điểm trong ván của đội 1/đội 2, ≥ 0 (`ck_match_games_scores`), không hòa (`ck_match_games_no_draw`) |
| `winner_id` | `INTEGER NOT NULL` | FK `teams`, `ON DELETE RESTRICT`; server tự suy từ điểm ván |
| `created_at` | `TIMESTAMPTZ` | `now()` |

`UNIQUE (match_id, game_no)` (`uq_match_games_match_game`) vừa chống trùng ván vừa làm index đọc theo trận. Tỉ số loạt (series) vẫn nằm ở `matches.score_team1/score_team2`; các quy tắc liên dòng ở mục 2 được kiểm ở API vì `CHECK` không đọc được dòng khác.

## 2. Nhập kết quả: `PUT /api/v1/tournaments/{tid}/matches/{mid}/result`

Quyền, vòng đời, khóa và đi tiếp trong bracket giữ nguyên như W45/W46. Thêm trường tùy chọn `games`:

```json
{
  "score_team1": 2,
  "score_team2": 1,
  "games": [
    {"score_team1": 13, "score_team2": 9},
    {"score_team1": 10, "score_team2": 13},
    {"score_team1": 13, "score_team2": 11}
  ]
}
```

- Thứ tự phần tử là thứ tự ván (`game_no` = vị trí, bắt đầu từ 1). Mỗi ván chỉ có `score_team1`, `score_team2` (số nguyên ≥ 0, không hòa); trường lạ → 422.
- **BO suy từ tỉ số trận:** đội thắng thắng `w` ván thì loạt là BO(2w−1). Hỗ trợ tối đa **BO7** (`w` ≤ 4). Ví dụ 1–0 là BO1, 2–1 hay 0–2 là BO3, 4–3 là BO7.
- Kiểm tra (sai thì 422, không ghi gì):
  - số ván = `score_team1 + score_team2`;
  - số ván thắng của mỗi đội = tỉ số trận của đội đó;
  - ván cuối do đội thắng trận thắng (loạt kết thúc ngay khi đủ số ván thắng);
  - `games: []` bị từ chối: không có điểm ván thì bỏ hẳn trường `games`.
- Ghi trong **cùng transaction** với kết quả trận, đi tiếp bracket và audit `MATCH_RESULT_SUBMITTED`. Audit có thêm `details.games` (`game_no`, `score_team1`, `score_team2`, `winner_id`) khi có điểm ván. Lỗi ở bất kỳ bước nào thì rollback toàn bộ.
- Phản hồi vẫn là `MatchRead` của W45 (không thêm trường); đọc điểm ván qua mục 3.

### Sau khi trận đã COMPLETED

| Request | Kết quả |
|---|---|
| Cùng tỉ số, không gửi `games` | 200, phát lại idempotent, không thêm audit |
| Cùng tỉ số, `games` giống hệt đã lưu | 200, phát lại idempotent |
| Cùng tỉ số, `games` khác (kể cả trận đã chốt không có điểm ván) | **409**, không sửa gì |
| Tỉ số khác | 409 (như W45) |

## 3. Đọc công khai (không cần đăng nhập)

Phần tử trả về: `{"match_id", "game_no", "score_team1", "score_team2", "winner_id"}`, sắp theo `match_id`, `game_no`.

- `GET /api/v1/tournaments/{tid}/matches/{mid}/games`: điểm ván của một trận. Trả `[]` khi chưa có kết quả hoặc kết quả nhập không kèm điểm ván. 404 nếu giải không tồn tại hoặc trận không thuộc giải.
- `GET /api/v1/tournaments/{tid}/match-games?stage_id=`: điểm ván của cả giải (lọc theo vòng nếu có), mỗi trận tối đa 7 dòng nên một lần gọi đủ cho cả bracket. 404 nếu giải không tồn tại.

## 4. Seed demo

`seed_demo.py` (kịch bản W48-01) nhập mọi trận đã đá dưới dạng BO3 có điểm ván: 2–1 qua ba ván hoặc 0–2. DB demo sau `--reset` có 11 dòng `match_games` (Cup 3 trận, Open 1 trận).

## 5. Kiểm thử

`backend/tests/test_match_games.py` (SQLite mặc định; PostgreSQL với `--postgres -m postgres`): ghi kèm audit, đọc công khai, contract cũ không đổi, BO1/BO3/BO7, các payload sai bị 422 mà không ghi, phát lại/409 sau khi chốt, quyền và vòng đời, rollback khi audit lỗi, ràng buộc DB và cascade khi xóa trận. `test_schema_sql_sync.py` kiểm 23 bảng; `test_seed_demo_scenario.py` kiểm 11 dòng điểm ván.
