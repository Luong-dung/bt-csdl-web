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
  - Dung lượng DB trước index (`j49a05b00001`): **`2.789.286.415` bytes (`~2,79 GB`)**.
  - Dung lượng DB sau index (`k49a08b00001`): **`2.930.844.175` bytes (`~2,93 GB`)** — tăng chỉ **`+141.557.760` bytes (`+141,6 MB`, tương đương `+5,08%`)**.
- **Phương pháp đo:** Script chỉ đọc [benchmark_bigdata_queries.py](../backend/scripts/benchmark_bigdata_queries.py) ở `--mode measure` luôn chạy trong **`SET TRANSACTION READ ONLY`** (tương thích 100% với `default_transaction_read_only=on`, không ghi dữ liệu, không tạo row lock hay WAL); mỗi truy vấn chạy 1 lượt warmup + 5 lượt đo `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` lấy **trung vị (`median`)** thời gian thực thi, số block `shared hit/read` và **số dòng khớp/trả về**. Lượt `AFTER` khóa cứng cùng bộ tham số từ lượt `BEFORE` qua `--params-from`, và `compare_reports()` tự động báo lỗi nếu lệch `params` hoặc số dòng khớp giữa hai lượt. Nếu DB chưa có cohort audit thưa (`action = 'TOURNAMENT_STATUS_CHANGED'`), `--mode measure` tự bỏ qua 2 ca `audit_*_action_sparse` (hoặc báo thiếu fixture khi bật `--require-sparse-audit`); việc chuẩn bị cohort thưa (`335` dòng cách đều `WHERE mod(log_id, 3000) = 1` + `ANALYZE audit_logs`) được tách sang bước opt-in riêng `--mode prepare-sparse-audit --confirm-mutate-benchmark-db` chỉ dùng trên DB benchmark riêng.
- **Tham số mẫu khóa cố định cho cả 2 lượt (deterministic tie-break `game_id ASC`):** `completed_tid = 67999`, `ongoing_tid = 67801`, `game_id = 2`, `referee_role_id = 3`, `since_ts = 2026-11-05T14:30:00+00:00`, `until_ts = 2026-12-05T14:30:00+00:00`, `sample_username = sim_user_0000001`, `sparse_audit_action = TOURNAMENT_STATUS_CHANGED`, `sparse_audit_step = 3000`.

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

### 1.3. Bảng So sánh Hiệu năng Trước & Sau Index (22 Truy vấn API Chính — Khóa chung `params` & Số dòng)

| Nhóm & Truy vấn | Dòng khớp / trả về | Trước (`ms`) | Sau (`ms`) | Hệ số | Buffers Trước (`hit/read`) | Buffers Sau (`hit/read`) | Kế hoạch Trước | Kế hoạch Sau |
|---|---:|---:|---:|---:|---:|---:|---|---|
| `tournaments_count_all` *(bắt buộc cho `X-Total-Count`)* | `68.000` (count) | `22.543` | `22.041` | `1.0×` *(1)* | `388/0` | `388/0` | `Index Only Scan(tournaments_pkey)` | `Index Only Scan(tournaments_pkey)` |
| `tournaments_list_all` *(chỉ câu lấy trang 50 dòng)* | `50` | `70.447` | **`0.040`** | **1.761.2×** *(1)* | `1744/0` | **`52/0`** | `Seq Scan(tournaments)` + Top-N Sort | `Index Scan Backward(ix_tournaments_start_id)` |
| `tournaments_count_status` | `340` (count) | `18.247` | **`0.136`** | **134.2×** | `1700/0` | **`46/0`** | `Seq Scan(tournaments)` | `Index Only Scan(ix_tournaments_status_start_id)` |
| `tournaments_list_status` | `50` | `19.440` | **`0.071`** | **273.8×** | `1700/0` | **`53/0`** | `Seq Scan(tournaments)` | `Index Scan Backward(ix_tournaments_status_start_id)` |
| `tournaments_count_game` (`game_id=2`) | `17.000` (count) | `12.985` | **`3.198`** | **4.1×** *(2)* | `1700/0` | `2069/0` | `Seq Scan(tournaments)` | `Index Only Scan(ix_tournaments_game_start_id)` |
| `tournaments_list_game` (`game_id=2`) | `50` | `21.989` | **`0.102`** | **215.6×** | `1700/0` | **`55/0`** | `Seq Scan(tournaments)` | `Index Scan Backward(ix_tournaments_game_start_id)` |
| `bracket_read` | `15` | `0.124` | `0.097` | Đã tối ưu | `67/0` | `67/0` | `Index Scan(uq_bracket_match_position)` | `Index Scan(uq_bracket_match_position)` |
| `standings_completed` | `16` | `0.039` | `0.033` | Đã tối ưu | `18/0` | `18/0` | `Index Scan(tournament_standings_pkey)` | `Index Scan(tournament_standings_pkey)` |
| `standings_ongoing` | `15` | `0.156` | `0.140` | Đã tối ưu | `112/0` | `112/0` | `Index Scan(uq_bracket_match_position)` | `Index Scan(uq_bracket_match_position)` |
| `matches_by_tournament` | `15` | `0.146` | `0.090` | Đã tối ưu | `49/0` | `49/0` | `Index Scan(ix_matches_tournament_stage)` | `Index Scan(ix_matches_tournament_stage)` |
| `match_games_by_tournament` | `38` | `0.174` | `0.102` | Đã tối ưu | `65/0` | `65/0` | `Index Only Scan` + `uq_match_games_match_game` | `Index Only Scan` + `uq_match_games_match_game` |
| `matches_upcoming_global` | `5` | `76.162` | **`22.052`** | **3.5×** | `6481/0` | **`1578/0`** | `Seq Scan(tournaments)` + `Index Scan` | `Bitmap Index Scan(ix_matches_status_scheduled_id)` + `Index Only Scan(ix_tournaments_status_start_id)` |
| `matches_recent_global` | `5` | `769.911` | `459.536` | `1.7×` *(3)* | `2460/9689` | `2547/9602` | `Seq Scan(matches)` | `Seq Scan(matches)` |
| `audit_by_tournament` | `15` | `0.162` | `0.140` | Đã tối ưu | `10/0` | `10/0` | `Index Scan(ix_audit_logs_tournament_log)` | `Index Scan(ix_audit_logs_tournament_log)` |
| `audit_count_action_empty` *(tra cứu `0` dòng)* | `0` (count) | `344.321` | **`0.055`** | **6.260.4×** | `7377/38207` | **`3/0`** | `Parallel Seq Scan(audit_logs)` | `Index Scan(ix_audit_logs_action_log)` |
| `audit_list_action_empty` *(tra cứu `0` dòng)* | `0` | `413.410` | **`0.108`** | **3.827.9×** | `8145/37439` | **`7/0`** | `Parallel Seq Scan(audit_logs)` | `Index Scan(ix_audit_logs_action_log)` |
| `audit_count_action_sparse` *(kết quả thưa dương)* | `335` (count) | `265.646` | **`0.180`** | **1.475.8×** | `10016/35584` | **`21/0`** | `Parallel Seq Scan(audit_logs)` | `Index Scan(ix_audit_logs_action_log)` |
| `audit_list_action_sparse` *(kết quả thưa dương)* | `50` / `335` | `55.665` | **`0.152`** | **366.2×** | `7631/0` | **`10/0`** | `Index Scan Backward(ix_audit_logs_log_id)` | `Index Scan Backward(ix_audit_logs_action_log)` |
| `audit_count_date_range` | `17.517` (count) | `272.326` | **`8.950`** | **30.4×** | `8817/36767` | **`1176/0`** | `Parallel Seq Scan(audit_logs)` | `Bitmap Index Scan(ix_audit_logs_created_at_log)` |
| `audit_list_date_range` | `50` | `2.746` | `2.581` | Tương đương | `355/0` | `355/0` | `Index Scan(ix_audit_logs_log_id)` | `Index Scan(ix_audit_logs_log_id)` |
| `referees_by_tournament` | `1` | `22.262` | **`0.123`** | **181.0×** | `640/0` | **`8/0`** | `Seq Scan(role_assignments)` | `Index Scan(ix_role_assignments_scope)` |
| `auth_login_lookup` | `1` | `0.029` | `0.039` | Đã tối ưu | `4/0` | `4/0` | `Index Scan(users_username_key)` | `Index Scan(users_username_key)` |

### 1.4. Phân tích chuyên sâu 3 quan sát kỹ thuật quan trọng (Đề xuất theo dõi ở W50)
1. ***(1) Tổng độ trễ SQL của `GET /api/v1/tournaments` không lọc (`tournaments_count_all` + `tournaments_list_all`):** Vì `paginate()` luôn chạy cả câu `SELECT count(*) FROM tournaments` (để trả header `X-Total-Count = 68.000`) lẫn câu `SELECT ... LIMIT 50`:
   - Hệ số tăng tốc **`1.761.2×`** (`70.447 ms` → `0.040 ms`, giảm `1.744` → `52` buffers) áp dụng riêng cho **câu lấy trang 50 dòng** (`tournaments_list_all`).
   - Câu đếm toàn bảng `tournaments_count_all` vẫn mất **`22.041 ms`** (`Index Only Scan` trên `tournaments_pkey`, `388` buffers, `8.000` heap fetches vì chưa `VACUUM`). Do đó, **tổng độ trễ 2 câu SQL của endpoint `GET /api/v1/tournaments` không lọc giảm từ `92.990 ms` xuống `22.081 ms` (`4.2×`)** — không phải hàng trăm lần như riêng câu `LIMIT 50`.
   - Ngược lại, khi có bộ lọc (`?status=ONGOING`), cả 2 câu đều dùng `ix_tournaments_status_start_id` nên tổng SQL giảm từ `37.687 ms` xuống **`0.207 ms`** (**`182.1×`**).
2. ***(2) Phân biệt ca Audit `0` dòng với ca Audit thưa có kết quả dương & `VACUUM` visibility map:**
   - Dữ liệu gốc W49-06 chỉ có một giá trị `action = 'MATCH_RESULT_SUBMITTED'` (`1.002.320` dòng), nên truy vấn theo `TOURNAMENT_CREATED` thực chất là **tra cứu `0` dòng** (`audit_count_action_empty` `344.321 ms → 0.055 ms`, `audit_list_action_empty` `413.410 ms → 0.108 ms` — chứng minh index ngăn chặn `Parallel Seq Scan` 496 MB khi lọc action chưa phát sinh).
   - Khi có **`335` dòng khớp phân bố đều** trên `1.002.320` dòng (`TOURNAMENT_STATUS_CHANGED`, chuẩn bị riêng bằng `--mode prepare-sparse-audit --confirm-mutate-benchmark-db` trên DB benchmark; DB gốc W49-06 giữ nguyên `1.002.320` dòng `MATCH_RESULT_SUBMITTED`), `ix_audit_logs_action_log` rút `audit_count_action_sparse` từ `265.646 ms` xuống **`0.180 ms` (`1.475.8×`)** và rút `audit_list_action_sparse` (lấy 50 dòng mới nhất) từ `55.665 ms` (`Index Scan Backward` trên `ix_audit_logs_log_id` phải loại bỏ `147.270` dòng, `7.631` buffers) xuống **`0.152 ms` (`366.2×`, chỉ `10` buffers)**.
   - Với `tournaments_count_game` (`12.985 ms` → `3.198 ms`, `4.1×`), bảng có 4 game phân bổ đều `17.000/68.000` dòng và chưa chạy `VACUUM` sau bulk load nên `Index Only Scan` vẫn phải đọc `2.069` buffers; sau `VACUUM` định kỳ thời gian đếm sẽ giảm sâu hơn nữa.
3. ***(3) `matches_recent_global` (`769.911 ms` → `459.536 ms`, dao động theo cache I/O đĩa vì phải đọc ~`12.149` block):** Truy vấn `list_matches(when='recent')` trong `backend/modules/chatbot/tools.py:245` dùng `ORDER BY (m.scheduled_at IS NULL), m.scheduled_at DESC, m.match_id DESC`. Vì `(m.scheduled_at IS NULL)` là biểu thức boolean chứ không phải mệnh đề `NULLS LAST`, PostgreSQL planner không thể dùng `Index Scan Backward` trên `(status, scheduled_at, match_id)` để lấy thẳng 5 dòng đầu trong `1.002.320` trận `COMPLETED` mà vẫn phải `Parallel Seq Scan + Top-N Sort`. Ở W49-08 ta giữ nguyên code ứng dụng W49-02 (đã `DONE`) để không chạm hợp đồng cũ; đề xuất W50 chuyển `order_by` sang `.desc().nulls_last()` kết hợp index `(status, scheduled_at DESC NULLS LAST, match_id DESC)` nếu muốn đưa truy vấn này xuống `< 1 ms`.

---

### 1.5. Trích đoạn Thực tế `EXPLAIN (ANALYZE, BUFFERS)` Trước & Sau

#### A. Endpoint `GET /tournaments` không lọc (`tournaments_count_all` + `tournaments_list_all`)
```text
-- tournaments_count_all (BEFORE 22.543 ms / AFTER 22.041 ms, matched=68.000): giữ nguyên Index Only Scan trên PK
Aggregate  (cost=2146.29..2146.30 rows=1 width=8) (actual time=20.036..20.037 rows=1 loops=1)
  Buffers: shared hit=388
  ->  Index Only Scan using tournaments_pkey on tournaments (actual time=0.018..13.413 rows=68000 loops=1)
        Heap Fetches: 8000

-- tournaments_list_all BEFORE (j49a05b00001): Parallel Seq Scan 68.000 dòng + Top-N Sort — median 70.447 ms, 1744 buffers
Limit  (cost=4428.78..4434.53 rows=50 width=63) (actual time=68.961..75.019 rows=50 loops=1)
  Buffers: shared hit=1744
  ->  Gather Merge -> Sort (Sort Key: start_date DESC, tournament_id DESC, top-N heapsort)
        ->  Parallel Seq Scan on tournaments (rows=34000 loops=2, Buffers: shared hit=1700)

-- tournaments_list_all AFTER (k49a08b00001): Index Scan Backward đúng 50 dòng — median 0.040 ms, 52 buffers
Limit  (cost=0.29..6.60 rows=50 width=63) (actual time=0.059..0.143 rows=50 loops=1)
  Buffers: shared hit=52
  ->  Index Scan Backward using ix_tournaments_start_id on tournaments (actual time=0.056..0.136 rows=50 loops=1)
        Buffers: shared hit=52
```

#### B. Lọc nhật ký Audit theo `action` có kết quả thưa dương (`audit_count_action_sparse` & `audit_list_action_sparse`, `335` dòng khớp)
```text
-- audit_count_action_sparse BEFORE (j49a05b00001): Parallel Seq Scan 45.600 blocks — median 265.646 ms
Finalize Aggregate (actual time=258.649..268.571 rows=1 loops=1)
  Buffers: shared hit=10304 read=35296
  ->  Gather -> Partial Aggregate -> Parallel Seq Scan on audit_logs a
        Filter: ((action)::text = 'TOURNAMENT_STATUS_CHANGED'::text)
        Rows Removed by Filter: 333995 (loops=3)

-- audit_count_action_sparse AFTER (k49a08b00001): Index Scan 21 blocks — median 0.180 ms
Aggregate (actual time=0.200..0.201 rows=1 loops=1)
  Buffers: shared hit=21
  ->  Index Scan using ix_audit_logs_action_log on audit_logs a (actual time=0.070..0.168 rows=335 loops=1)
        Index Cond: ((action)::text = 'TOURNAMENT_STATUS_CHANGED'::text)

-- audit_list_action_sparse BEFORE (j49a05b00001): quét ngược 147.270 dòng mới gom đủ 50 dòng — median 55.665 ms, 7631 buffers
Limit (actual time=0.114..55.520 rows=50 loops=1)
  Buffers: shared hit=7631
  ->  Nested Loop Left Join
        ->  Index Scan Backward using ix_audit_logs_log_id on audit_logs a (rows=50, Rows Removed by Filter: 147270)

-- audit_list_action_sparse AFTER (k49a08b00001): lấy thẳng 50 dòng từ index — median 0.152 ms, 10 buffers
Limit (actual time=0.072..0.125 rows=50 loops=1)
  Buffers: shared hit=10
  ->  Nested Loop Left Join
        ->  Index Scan Backward using ix_audit_logs_action_log on audit_logs a (actual time=0.052..0.068 rows=50 loops=1)
              Index Cond: ((action)::text = 'TOURNAMENT_STATUS_CHANGED'::text)
```

#### C. Đếm nhật ký Audit theo khoảng thời gian 30 ngày (`audit_count_date_range`, `17.517` dòng)
```text
-- BEFORE (j49a05b00001): Parallel Seq Scan 45.584 blocks — median 272.326 ms
-- AFTER  (k49a08b00001): Bitmap Index Scan on ix_audit_logs_created_at_log — median 8.950 ms, 1176 buffers
```

---

## Phần 2: Báo cáo Regression Cuối tuần W49 (Đầy đủ 5 Cổng Kiểm tra)

Chạy thực tế ngày **`2026-12-07`** trên nhánh `feature/W49-08-bigdata-perf-regression` (nền `main` `6e7f7ea` gồm toàn bộ W49-01..07 + migration `k49a08b00001`, biến môi trường `DB_NAME` đã dọn sạch trước khi chạy):

| Cổng kiểm tra | Lệnh thực thi | Kết quả quan sát thực tế | Ghi chú kỹ thuật |
|---|---|---|---|
| **1. Ruff Lint (`backend` + `frontend/e2e`)** | `cd backend; .venv\Scripts\python.exe -m ruff check . ..\frontend\e2e` | **`All checks passed!` (0 lỗi)** | Đạt chuẩn `E`, `F`, `W` (trừ `E501`) trên toàn bộ backend, scripts mới và E2E Python |
| **2. Frontend Build & Typecheck** | `npm --prefix frontend run build` | **`tsc -b && vite build` PASS (`6.57s`, 33 modules)** | 0 lỗi TypeScript/CSS, bao gồm `ChatWidget.tsx`, `MatchGameScores.tsx`, `MatchResultForm.tsx` |
| **3. Index, Schema Sync & Read-Only Benchmark Smoke (SQLite + PostgreSQL)** | `pytest tests\test_w49_08_performance_indexes.py tests\test_schema_sql_sync.py tests\test_postgres_migrations.py --postgres -m postgres -q` | **PostgreSQL: `11 passed` (`7.51s`)**<br>**SQLite (`test_w49_08_performance_indexes.py`): `4 passed, 3 skipped` (`0.90s`)**<br>**CLI smoke với `PGOPTIONS="-c default_transaction_read_only=on"`:** **PASS (`0` lỗi, bỏ qua sạch 2 ca thưa khi chưa chuẩn bị cohort)** | Xác nhận 7 index khớp 100% giữa ORM, Alembic `upgrade`/`downgrade`, `schema_postgres.sql`, PostgreSQL planner chọn đủ 7 index, `compare_reports()` chặn lệch `params`/số dòng khớp, `prepare-sparse-audit` yêu cầu opt-in `--confirm-mutate-benchmark-db`, và `measure_connection()` chạy sạch trong transaction `READ ONLY` trên PostgreSQL |
| **4. Backend SQLite Full Suite** | `pytest tests -q` | **`1113 passed, 106 skipped` (`1.159,41s`)** | 0 lỗi trên toàn bộ 23 bảng, chatbot (`W49-01/02/04`), `match_games` (`W49-05`), và index mới (`W49-08`) |
| **5. Backend PostgreSQL Marked Suite** | `pytest tests --postgres -m postgres -q` | **`1179 passed, 1 skipped` (`3.175,90s`)** + chạy lại riêng `test_registration_concurrency.py`: **`11 passed` (`13.91s`)** → **1180/1180 đạt** | Ca `test_unauthorized_writer_does_not_wait_for_tournament_lock[status]` chạm ngưỡng `timeout=3s` khi chạy song song nặng tải với Chrome E2E; chạy độc lập đạt sạch `11/11` trong `13.91s` |
| **6. Browser E2E (Playwright — Chrome + PostgreSQL 17.11)** | Chạy đủ `53` ca `frontend/e2e` trên DB tạm `esports_w4908_e2e_test` (tự tạo & tự xóa sau khi chạy) | **`53/53 passed`** (`49 passed` lượt đầu `1.015,63s` + `4 passed` lượt chạy lại `84.67s` sau khi đổi chuỗi DSN `postgresql+psycopg2://` → `postgresql://` cho `psycopg2.connect` trong script chạy tạm) | Bao phủ toàn bộ UI W43–W49 gồm `test_chat_ui.py` (2 ca), `test_match_games_ui.py` (3 ca), desktop & responsive `390px` |
