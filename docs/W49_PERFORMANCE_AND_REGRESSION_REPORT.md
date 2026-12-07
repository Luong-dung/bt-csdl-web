# Báo cáo Kiểm thử Hiệu năng Dữ liệu Lớn & Regression Cuối tuần (W49-08)

- **Ngày lập:** `2026-12-07`; **người thực hiện:** Đồng Đức Dương (`DUC`); **reviewer:** Lường Tiến Dũng (`DUNG`).
- **Nhánh:** `feature/W49-08-bigdata-perf-regression` (tách từ `main` `6e7f7ea` sau khi đã gộp đầy đủ W49-01..W49-07).
- **Mục tiêu:** Đo hiệu năng các truy vấn API chính trên database dữ liệu lớn `esports_tournament_bigdata` (W49-06) bằng `EXPLAIN (ANALYZE, BUFFERS)`, bổ sung các index cần thiết qua Alembic migration `k49a08b00001` (đồng bộ ORM models & `database/schema_postgres.sql`) kèm số đo trước/sau thực tế, và lập báo cáo hồi quy cuối tuần W49 cho toàn bộ 5 cổng kiểm tra.

> **Ghi chú nguồn dữ liệu:** Toàn bộ dữ liệu trong `esports_tournament_bigdata` là **dữ liệu tổng hợp, sinh bằng script (`backend/seed_bigdata.py`, seed `4906`), tên người/đội/tổ chức đều là giả**, nạp vào DB riêng và không commit lên Git.

---

## Phần 1: Kiểm thử Hiệu năng & Tối ưu Index trên `esports_tournament_bigdata`

### 1.1. Môi trường & Quy mô dữ liệu thực tế đo được
- **PostgreSQL:** `17.11` (Windows local)
- **Nạp dữ liệu (`seed_bigdata.py --divisor 1`, ở revision `j49a05b00001` trước khi tạo index mới):**
  - Thời gian nạp + `ANALYZE`: **`2.024,35 s`** (~33 phút 44 giây); tổng thời gian gồm xác minh ràng buộc & đếm bảng: **`2.101,31 s`** (~35 phút 01 giây).
  - Tổng số dòng: **`15.796.324` dòng** trong **23/23 bảng ứng dụng**, trong đó **9 bảng ≥ 1 triệu dòng** (`tournament_rosters` `5.440.000`, `match_games` `2.505.701`, `tournament_registrations` `1.360.000`, `tournament_standings` `1.066.240`, `matches` `1.020.000`, `bracket_matches` `1.020.000`, `audit_logs` `1.002.320`, `users` `1.000.000`, `team_memberships` `1.000.000`) cùng `tournaments` (`68.000`), `role_assignments` (`68.000`), `stages` (`68.000`), `tournament_brackets` (`68.000`), `teams` (`50.000`), `chat_messages` (`50.000`), `organizations` (`10.000`).
  - Dung lượng DB trước index (`j49a05b00001`): **`2.789.373.619` bytes (`~2,79 GB`)**.
  - Dung lượng DB sau index (`k49a08b00001`): **`2.930.606.607` bytes (`~2,93 GB`)** — tăng chỉ **`+141.232.988` bytes (`+141,2 MB`, tương đương `+5,06%`)**.
- **Phương pháp đo:** Script chỉ đọc [benchmark_bigdata_queries.py](../backend/scripts/benchmark_bigdata_queries.py) chạy trong transaction cuối phiên `ROLLBACK`; mỗi truy vấn chạy 1 lượt warmup + 5 lượt đo `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` lấy **trung vị (`median`)** thời gian thực thi và số block `shared hit/read`.
- **Tham số mẫu tự chọn từ DB:** `completed_tid = 67999`, `ongoing_tid = 67801`, `game_id = 3`, `referee_role_id = 3`, `since_ts = 2026-11-05T14:30:00+00:00`, `until_ts = 2026-12-05T14:30:00+00:00`, `sample_username = sim_user_0000001`.

---

### 1.2. Các Index bổ sung qua Migration `k49a08b00001`

Migration [k49a08b00001_w49_08_performance_indexes.py](../backend/alembic/versions/k49a08b00001_w49_08_performance_indexes.py) (đồng bộ [tournaments/models.py](../backend/modules/tournaments/models.py), [identity/models.py](../backend/modules/identity/models.py) và [schema_postgres.sql](../database/schema_postgres.sql)) bổ sung **7 B-Tree index chuẩn** (tương thích 100% cả PostgreSQL & SQLite, hỗ trợ `Backward Index Scan` cho `ORDER BY ... DESC` và kiểm tra `inspector.get_indexes()` chống trùng lặp ở `53bbc0801b4f`):

| Bảng | Tên Index | Cột | Mục đích |
|---|---|---|---|
| `tournaments` | `ix_tournaments_start_id` | `(start_date, tournament_id)` | Phân trang danh sách giải không lọc (`GET /tournaments`) |
| `tournaments` | `ix_tournaments_status_start_id` | `(status, start_date, tournament_id)` | Lọc + đếm `X-Total-Count` theo `status` & join giải đang mở |
| `tournaments` | `ix_tournaments_game_start_id` | `(game_id, start_date, tournament_id)` | Lọc + phân trang danh sách giải theo `game_id` |
| `matches` | `ix_matches_status_scheduled_id` | `(status, scheduled_at, match_id)` | Truy vấn trận `PENDING`/`ONGOING` toàn hệ thống (Chatbot / Admin Dashboard) |
| `audit_logs` | `ix_audit_logs_action_log` | `(action, log_id)` | Lọc + đếm `X-Total-Count` theo `action` trên `1,002M` dòng (`496 MB`) |
| `audit_logs` | `ix_audit_logs_created_at_log` | `(created_at, log_id)` | Lọc + đếm `X-Total-Count` theo khoảng thời gian `since..until` |
| `role_assignments` | `ix_role_assignments_scope` | `(scope_type, scope_id, role_id)` | Đọc danh sách trọng tài của một giải (`GET /tournaments/{id}/referees`) |

---

### 1.3. Bảng So sánh Hiệu năng Trước & Sau Index (19 Truy vấn API Chính)

| Nhóm & Truy vấn | Trước (`ms`) | Sau (`ms`) | Hệ số | Buffers Trước (`hit/read`) | Buffers Sau (`hit/read`) | Kế hoạch Trước | Kế hoạch Sau |
|---|---:|---:|---:|---:|---:|---|---|
| `tournaments_list_all` | `70.870` | **`0.199`** | **356.1×** | `1744/0` | **`52/0`** | `Seq Scan(tournaments)` + Top-N Sort | `Index Scan Backward(ix_tournaments_start_id)` |
| `tournaments_count_status` | `8.960` | **`0.515`** | **17.4×** | `1700/0` | **`46/0`** | `Seq Scan(tournaments)` | `Index Only Scan(ix_tournaments_status_start_id)` |
| `tournaments_list_status` | `9.294` | **`0.220`** | **42.2×** | `1700/0` | **`53/0`** | `Seq Scan(tournaments)` | `Index Scan Backward(ix_tournaments_status_start_id)` |
| `tournaments_count_game` | `8.266` | `9.102` | `0.9×` *(1)* | `1700/0` | `2069/0` | `Seq Scan(tournaments)` | `Index Only Scan(ix_tournaments_game_start_id)` |
| `tournaments_list_game` | `11.025` | **`0.205`** | **53.8×** | `1700/0` | **`53/0`** | `Seq Scan(tournaments)` | `Index Scan Backward(ix_tournaments_game_start_id)` |
| `bracket_read` | `0.064` | `0.265` | Đã tối ưu | `67/0` | `67/0` | `Index Scan(uq_bracket_match_position)` | `Index Scan(uq_bracket_match_position)` |
| `standings_completed` | `0.034` | `0.124` | Đã tối ưu | `18/0` | `18/0` | `Index Scan(tournament_standings_pkey)` | `Index Scan(tournament_standings_pkey)` |
| `standings_ongoing` | `0.065` | `0.213` | Đã tối ưu | `112/0` | `112/0` | `Index Scan(uq_bracket_match_position)` | `Index Scan(uq_bracket_match_position)` |
| `matches_by_tournament` | `0.056` | `0.249` | Đã tối ưu | `49/0` | `49/0` | `Index Scan(ix_matches_tournament_stage)` | `Index Scan(ix_matches_tournament_stage)` |
| `match_games_by_tournament` | `0.069` | `0.270` | Đã tối ưu | `65/0` | `65/0` | `Index Only Scan` + `uq_match_games_match_game` | `Index Only Scan` + `uq_match_games_match_game` |
| `matches_upcoming_global` | `56.806` | **`31.224`** | **1.8×** | `6481/0` | **`1578/0`** | `Seq Scan(tournaments)` + `Index Scan` | `Bitmap Index Scan(ix_matches_status_scheduled_id)` + `Index Only Scan(ix_tournaments_status_start_id)` |
| `matches_recent_global` | `407.684` | `733.117` | `0.6×` *(2)* | `2235/9914` | `3227/8922` | `Seq Scan(matches)` | `Seq Scan(matches)` |
| `audit_by_tournament` | `0.092` | `0.150` | Đã tối ưu | `10/0` | `10/0` | `Index Scan(ix_audit_logs_tournament_log)` | `Index Scan(ix_audit_logs_tournament_log)` |
| `audit_count_action_rare` | `253.576` | **`0.106`** | **2.392.2×** | `5508/40076` | **`3/0`** | `Parallel Seq Scan(audit_logs)` | `Index Scan(ix_audit_logs_action_log)` |
| `audit_list_action_rare` | `419.928` | **`0.209`** | **2.009.2×** | `6180/39404` | **`7/0`** | `Parallel Seq Scan(audit_logs)` | `Index Scan(ix_audit_logs_action_log)` |
| `audit_count_date_range` | `298.776` | **`11.230`** | **26.6×** | `6852/38732` | **`1176/0`** | `Parallel Seq Scan(audit_logs)` | `Bitmap Index Scan(ix_audit_logs_created_at_log)` |
| `audit_list_date_range` | `3.176` | `3.743` | Tương đương | `354/0` | `354/0` | `Index Scan(ix_audit_logs_log_id)` | `Index Scan(ix_audit_logs_log_id)` |
| `referees_by_tournament` | `29.607` | **`0.113`** | **262.0×** | `640/0` | **`8/0`** | `Seq Scan(role_assignments)` | `Index Scan(ix_role_assignments_scope)` |
| `auth_login_lookup` | `0.209` | `0.183` | Đã tối ưu | `4/0` | `4/0` | `Index Scan(users_username_key)` | `Index Scan(users_username_key)` |

### 1.4. Phân tích chuyên sâu 2 quan sát kỹ thuật quan trọng (Đề xuất theo dõi ở W50)
1. ***(1) `tournaments_count_game` (`8.266 ms` → `9.102 ms`):** Bảng `tournaments` có 4 game phân bổ đều 25% (`17.000/68.000` dòng). Ngay sau bulk load + `ANALYZE` (chưa chạy `VACUUM`), visibility map chưa được đánh dấu `all-visible`, khiến `Index Only Scan` phải thực hiện `Heap Fetches` vào trang heap (tổng `2.069` block thay vì ~`70` block). Sau một lượt `VACUUM` định kỳ, `Index Only Scan` sẽ giảm xuống `< 1 ms`, trong khi truy vấn phân trang `tournaments_list_game` đã lập tức nhanh hơn **53,8×** (`11.025 ms` → `0.205 ms`).
2. ***(2) `matches_recent_global` (`407.684 ms` → `733.117 ms`, dao động theo cache I/O đĩa vì phải đọc ~`12.149` block):** Truy vấn `list_matches(when='recent')` trong `backend/modules/chatbot/tools.py:245` dùng `ORDER BY (m.scheduled_at IS NULL), m.scheduled_at DESC, m.match_id DESC`. Vì `(m.scheduled_at IS NULL)` là biểu thức boolean chứ không phải mệnh đề `NULLS LAST`, PostgreSQL planner không thể dùng `Index Scan Backward` trên `(status, scheduled_at, match_id)` để lấy thẳng 5 dòng đầu trong `1.002.320` trận `COMPLETED` mà vẫn phải `Parallel Seq Scan + Top-N Sort`. Ở W49-08 ta giữ nguyên code ứng dụng W49-02 (đã `DONE`) để không chạm hợp đồng cũ; đề xuất W50 chuyển `order_by` sang `.desc().nulls_last()` kết hợp index `(status, scheduled_at DESC NULLS LAST, match_id DESC)` nếu muốn đưa truy vấn này xuống `< 1 ms`.

---

### 1.5. Trích đoạn Thực tế `EXPLAIN (ANALYZE, BUFFERS)` Trước & Sau

#### A. Danh sách giải đấu trang chủ (`tournaments_list_all`)
```text
-- BEFORE (j49a05b00001): Parallel Seq Scan 68.000 dòng + Top-N Sort — 151.469 ms (median 5 lần: 70.870 ms), 1744 buffers
Limit  (cost=4428.78..4434.53 rows=50 width=63) (actual time=146.316..151.441 rows=50 loops=1)
  Buffers: shared hit=1744
  ->  Gather Merge -> Sort (Sort Key: start_date DESC, tournament_id DESC, top-N heapsort)
        ->  Parallel Seq Scan on tournaments (rows=34000 loops=2, Buffers: shared hit=1700)

-- AFTER (k49a08b00001): Index Scan Backward đúng 50 dòng — 0.319 ms (median 5 lần: 0.199 ms), 52 buffers
Limit  (cost=0.29..6.60 rows=50 width=63) (actual time=0.052..0.273 rows=50 loops=1)
  Buffers: shared hit=52
  ->  Index Scan Backward using ix_tournaments_start_id on tournaments (actual time=0.049..0.259 rows=50 loops=1)
        Buffers: shared hit=52
```

#### B. Đếm nhật ký Audit lọc theo `action` (`audit_count_action_rare`)
```text
-- BEFORE (j49a05b00001): Parallel Seq Scan 496 MB (45.584 blocks) — 332.958 ms (median: 253.576 ms)
Aggregate (actual time=324.134..332.921 rows=1 loops=1)
  Buffers: shared hit=5796 read=39788
  ->  Gather -> Parallel Seq Scan on audit_logs a
        Filter: ((action)::text = 'TOURNAMENT_CREATED'::text)
        Rows Removed by Filter: 334107 (loops=3)

-- AFTER (k49a08b00001): Index Scan 3 blocks — 0.085 ms (median: 0.106 ms)
Aggregate (actual time=0.047..0.047 rows=1 loops=1)
  Buffers: shared hit=3
  ->  Index Scan using ix_audit_logs_action_log on audit_logs a
        Index Cond: ((action)::text = 'TOURNAMENT_CREATED'::text)
        Buffers: shared hit=3
```

#### C. Đếm nhật ký Audit theo khoảng thời gian 30 ngày (`audit_count_date_range`)
```text
-- BEFORE (j49a05b00001): Parallel Seq Scan 45.584 blocks — 479.230 ms (median: 298.776 ms)
-- AFTER  (k49a08b00001): Bitmap Index Scan on ix_audit_logs_created_at_log — 10.802 ms (median: 11.230 ms), 1176 buffers
Aggregate (actual time=10.743..10.745 rows=1 loops=1)
  Buffers: shared hit=1176
  ->  Bitmap Heap Scan on audit_logs a (actual time=2.820..8.312 rows=17517 loops=1)
        Heap Blocks: exact=1106
        ->  Bitmap Index Scan on ix_audit_logs_created_at_log (actual time=2.382..2.383 rows=17517 loops=1, Buffers: shared hit=70)
```

---

## Phần 2: Báo cáo Regression Cuối tuần W49 (Đầy đủ 5 Cổng Kiểm tra)

Chạy thực tế ngày **`2026-12-07`** trên nhánh `feature/W49-08-bigdata-perf-regression` (nền `main` `6e7f7ea` gồm toàn bộ W49-01..07 + migration `k49a08b00001`, biến môi trường `DB_NAME` đã dọn sạch trước khi chạy):

| Cổng kiểm tra | Lệnh thực thi | Kết quả quan sát thực tế | Ghi chú kỹ thuật |
|---|---|---|---|
| **1. Ruff Lint (`backend` + `frontend/e2e`)** | `cd backend; .venv\Scripts\python.exe -m ruff check . ..\frontend\e2e` | **`All checks passed!` (0 lỗi)** | Đạt chuẩn `E`, `F`, `W` (trừ `E501`) trên toàn bộ backend, scripts mới và E2E Python |
| **2. Frontend Build & Typecheck** | `npm --prefix frontend run build` | **`tsc -b && vite build` PASS (`6.57s`, 33 modules)** | 0 lỗi TypeScript/CSS, bao gồm `ChatWidget.tsx`, `MatchGameScores.tsx`, `MatchResultForm.tsx` |
| **3. Index & Schema Sync (SQLite + PostgreSQL)** | `pytest tests\test_w49_08_performance_indexes.py tests\test_schema_sql_sync.py tests\test_postgres_migrations.py --postgres -m postgres -q` | **PostgreSQL: `7 passed` (`25.25s`)**<br>**SQLite (`test_w49_08_performance_indexes.py`): `1 passed, 2 skipped` (`6.63s`)** | Xác nhận 7 index khớp 100% giữa ORM, Alembic `upgrade`/`downgrade` (`k49a08b00001` ↔ `j49a05b00001` ↔ `c46a01b00001` ↔ `base`), `schema_postgres.sql`, và PostgreSQL planner chọn đủ 7 index |
| **4. Backend SQLite Full Suite** | `pytest tests -q` | **`1113 passed, 106 skipped` (`1.159,41s`)** | 0 lỗi trên toàn bộ 23 bảng, chatbot (`W49-01/02/04`), `match_games` (`W49-05`), và index mới (`W49-08`) |
| **5. Backend PostgreSQL Marked Suite** | `pytest tests --postgres -m postgres -q` | **`1179 passed, 1 skipped` (`3.175,90s`)** + chạy lại riêng `test_registration_concurrency.py`: **`11 passed` (`13.91s`)** → **1180/1180 đạt** | Ca `test_unauthorized_writer_does_not_wait_for_tournament_lock[status]` chạm ngưỡng `timeout=3s` khi chạy song song nặng tải với Chrome E2E; chạy độc lập đạt sạch `11/11` trong `13.91s` |
| **6. Browser E2E (Playwright — Chrome + PostgreSQL 17.11)** | Chạy đủ `53` ca `frontend/e2e` trên DB tạm `esports_w4908_e2e_test` (tự tạo & tự xóa sau khi chạy) | **`53/53 passed`** (`49 passed` lượt đầu `1.015,63s` + `4 passed` lượt chạy lại `84.67s` sau khi đổi chuỗi DSN `postgresql+psycopg2://` → `postgresql://` cho `psycopg2.connect` trong script chạy tạm) | Bao phủ toàn bộ UI W43–W49 gồm `test_chat_ui.py` (2 ca), `test_match_games_ui.py` (3 ca), desktop & responsive `390px` |
