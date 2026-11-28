# Báo cáo Regression & Hoàn thiện CI (W48-08)

- **Ngày lập:** `2026-11-28`; **người thực hiện:** Đồng Đức Dương (`DUC`); **reviewer:** Nguyễn Tùng Dương (`DUONG`).
- **Nhánh:** `feature/W48-08-ci-ruff-regression` ([PR #127](https://github.com/Luong-dung/bt-csdl-web/pull/127), đã đồng bộ `main` `d2251e5` — bao gồm PR #125 W48-06 `e4c16f3` và PR #126 W48-07 `d2251e5`).
- **Mục tiêu (W09-02, W10-01):** Mở rộng kiểm tra Ruff backend + E2E Python, tách/bổ sung `ruff` vào `requirements-dev.txt`, rà soát các trường hợp nhạy cảm khi bật lint, tổng hợp kết quả hồi quy đa môi trường (SQLite, PostgreSQL, Frontend Build, Browser E2E desktop/390px) và đề xuất khóa nhánh `main` bằng Required Status Checks.

---

## 1. Hoàn thiện CI & Ruff Lint (`backend/ruff.toml`, `backend/requirements-dev.txt`, `.github/workflows/ci.yml`)

### 1.1. Mở rộng luật Ruff & giải thích từng nhóm kiểm tra
Trước W48-08, `backend/ruff.toml` chỉ bật `["E9", "F821", "F822"]` (lỗi cú pháp và biến chưa định nghĩa). Nay mở rộng lên:
- `select = ["E", "F", "W"]` với `ignore = ["E501"]` (giữ linh hoạt độ dài chuỗi SQL và thông báo tiếng Việt).
- Cập nhật `backend/requirements-dev.txt` (`-r requirements.txt`, `pytest==8.3.4`, `ruff==0.8.4`) và chuyển CI job `Backend tests` sang cài `requirements-dev.txt` (giữ `pytest` trong `requirements.txt` để không gãy hướng dẫn `README.md` đã nghiệm thu ở W48-03).
- Cập nhật `.github/workflows/ci.yml` để bước `Lint backend and E2E Python` kiểm tra cả `backend/` và `frontend/e2e/`.

### 1.2. Các trường hợp nhạy cảm đã xử lý khi bật Ruff (`E`, `F`, `W`)
Khi quét `E`, `F` trên toàn repo, tổng cộng có **1.087 cảnh báo** ban đầu ở backend (phần lớn là false-positive đặc thù của Pytest & Alembic) và **5 lỗi** ở E2E. Nếu chạy `ruff --fix` máy móc sẽ **làm hỏng test suite và migration**:

| Trường hợp nhạy cảm | Rủi ro nếu xóa/sửa máy móc | Cách xử lý an toàn & công dụng |
|---|---|---|
| **Re-export khóa concurrency** (`core/registrations.py:9` `lock_registration_tournament`) | Xóa theo `F401` sẽ gây `ImportError` ở `test_registration_concurrency.py` & `test_team_registration_concurrency.py` | Giữ lại kèm `# noqa: F401` và chú thích rõ nơi tiêu thụ; đồng thời xóa `matches_writable` thừa thật ở `routes/matches.py:24` |
| **Side-effect đăng ký ORM** (`tests/test_cleanup_valve_migration.py:10` `import main`) | Xóa theo `F401` làm `Base.metadata.create_all()` thiếu model khi test migration độc lập | Giữ nguyên (được ngoại lệ cùng `tests/*.py` và có comment giải thích rõ) |
| **Pytest fixture injection** (~130 `F401` + **914** `F811` trong `tests/*.py`) | Import fixture từ file test anh em rồi dùng làm tham số hàm test bị Ruff báo nhầm `F401`/`F811` | Cấu hình `[lint.per-file-ignores]` `"tests/*.py" = ["F401", "F811"]` để giữ nguyên cấu trúc fixture, nhưng **vẫn kiểm soát `F821`, `F841`, `E731`, `E741`** trong test và giữ `F401`/`F811` nghiêm ngặt trên code ứng dụng |
| **Alembic model discovery** (`alembic/env.py`) | Đẩy `import` lên trên `sys.path.insert` sẽ hỏng đường dẫn khi chạy Alembic; bỏ `import *` sẽ mất model khỏi `Base.metadata` | Cấu hình `"alembic/env.py" = ["E402", "F403"]` đúng mục đích thiết kế |
| **Biến mơ hồ & lambda gán tên** (`E741` dùng biến `l`, `E731` gán `lambda`) | Dễ nhầm `l` với số `1` trong hàm kiểm tra audit log/concurrency | Sửa sạch **24 lỗi** `E741`/`E731` trong 9 file test backend, **7 lỗi `W293`** ở `modules/identity/models.py`, và **5 lỗi** (`F841`, `E731`, `F401`) trong 3 file `frontend/e2e/` |

---

## 2. Kết quả Regression đa môi trường (trên head `feature/W48-08-ci-ruff-regression`)

| Hạng mục kiểm tra | Nguồn đo | Kết quả quan sát được | Công dụng chính của nhóm kiểm tra |
|---|---|---|---|
| **Backend Lint (Ruff `E, F, W` trừ `E501`)** | Chạy trực tiếp local (`28/11`) | `backend/`: **All checks passed (0 lỗi)**<br>`frontend/e2e/`: **All checks passed (0 lỗi)** | Bắt sớm biến chưa khai báo (`F821`), biến thừa (`F841`), import thừa ở code chính (`F401`), lỗi cú pháp & khoảng trắng |
| **Backend SQLite Full Suite** | Chạy trực tiếp local (`.\.venv\Scripts\python.exe -m pytest -q`) | **981 passed, 104 skipped** (`269.16s` trước merge `d2251e5`) + `test_w48_tournament_flow_integration.py` **1 passed** sau merge | Kiểm chứng toàn bộ logic API, RBAC theo bảng `role_permissions`, validate dữ liệu đầu vào, khóa/mở roster, bracket, standings, audit log, seed demo & concurrency trên `StaticPool` |
| **Frontend Build & Typecheck** | Chạy trực tiếp local (`npm --prefix frontend run build`) | **`tsc -b && vite build` PASS** (`2.23s`, 30 modules, 0 lỗi TS/CSS) | Đảm bảo type-safety toàn bộ React/TS (`App.tsx`, `AuditLogSection.tsx`, `AdminDashboardSection.tsx`) và bundle CSS/JS không lỗi biên dịch |
| **Backend PostgreSQL (`--postgres -m postgres`)** | CI PR #127 run [46166768460](https://github.com/Luong-dung/bt-csdl-web/actions/runs/46166768460) trên `d4a61d5` (`Backend tests`) | **PASS** (job `Backend tests` đạt trên PostgreSQL 17: Ruff `backend/` + `frontend/e2e/`, `alembic upgrade head`, `seed.py` x2, SQLite + PostgreSQL `--postgres -m postgres` gồm `test_schema_sql_sync.py` và `test_w48_tournament_flow_integration.py`) | Kiểm chứng hành vi thật trên PostgreSQL 17: transaction/savepoint isolation, row locking đồng thời, đồng bộ `schema_postgres.sql`, không bị ẩn do khác biệt SQLite |
| **Browser E2E (Playwright, Desktop & `390px` Mobile)** | CI PR #127 run [46166768460](https://github.com/Luong-dung/bt-csdl-web/actions/runs/46166768460) trên `d4a61d5` (`Browser E2E (Playwright)`) + chạy lặp 10x W48-07 (`fd440d0`) | **PASS** trên CI PR #127 (gồm `scrollWidth <= window.innerWidth` ở `390x844`, `401`/`403`/`409`/`500`+retry, anti-stale); ca E2E trọng tài W48-07 đã chạy lặp **10/10 passed (`173.15s`)** local | Đảm bảo toàn bộ luồng giao diện người dùng (Đăng nhập → Đội/Roster → Giải đấu → Trận đấu → Bracket/Standings → Trọng tài → Audit Log → Admin Dashboard) chạy ổn trên trình duyệt thật ở cả màn hình desktop và `390px` |

---

## 3. Phân nhóm Test Cases & Công dụng cốt lõi (Hiểu rõ từng lớp bảo vệ)

1. **Lớp Auth, Capabilities & Privacy (`test_permissions.py`, `test_role_permissions.py`, `test_admin_dashboard.py`):**
   - **Công dụng:** Đảm bảo quyền đọc từ bảng `role_permissions` (thay thế hoàn toàn hardcode), thử các ca nhạy cảm như thu hồi quyền giữa phiên (`403`), hết hạn JWT (`401`), tìm user không làm lộ `email`/`password_hash`, thoát wildcard LIKE (`%`, `_`, `\`) và gắn `Cache-Control: private, no-store`.
2. **Lớp Concurrency & Locking (`test_*_concurrency.py`):**
   - **Công dụng:** Mô phỏng 2 luồng song song (sử dụng `ThreadPoolExecutor` và SQL lock `FOR UPDATE` trên PostgreSQL) để chứng minh không xảy ra double-advance trong bracket, không ghi đè slot, không sửa đội/game khi có đăng ký hoặc roster đã khóa, và xóa giải đấu song song với đăng ký không làm mất/rác dữ liệu.
3. **Lớp Audit & Transaction Rollback (`test_audit_logs.py`, `test_w46_bracket_integration.py`):**
   - **Công dụng:** Kiểm chứng mọi thao tác ghi đều nằm chung transaction với `record_audit` (nếu ghi audit lỗi thì toàn bộ ghi nghiệp vụ rollback sạch), đồng thời không ghi audit khi request đọc (`GET`) hoặc bị từ chối (`403`/`409`).
4. **Lớp Schema & Migration Sync (`test_schema_sql_sync.py`, `test_*_migration.py`):**
   - **Công dụng:** Bảo đảm `database/schema_postgres.sql` luôn khớp 100% với kết quả `alembic upgrade head` (từng cột, kiểu, `CHECK`, `FK`, `INDEX`), và migration lên/xuống `W46 ↔ W47 ↔ base` không mất cấu trúc.
5. **Lớp Full Lifecycle & Browser E2E (`test_w48_tournament_flow_integration.py`, `frontend/e2e/test_*.py`):**
   - **Công dụng:** Nối liền toàn bộ vòng đời giải đấu qua API thật đến tận bảng `tournament_standings` `FINAL`, và xác nhận trên Chromium thật các trạng thái UI nhạy cảm (chặn double-click, hủy response cũ khi đổi giải/đăng xuất giữa chừng, giữ nguyên input khi `409`, responsive `390px` không vỡ ngang).

---

## 4. Đề xuất bật Required Status Checks cho nhánh `main`

Vì cấu hình Branch Protection nằm trên **GitHub Repository Settings** (`Settings → Rules / Branches → Branch protection rules → Add rule` cho `main`), trưởng nhóm (`DUNG` / repo owner) cần bật các thiết lập sau sau khi merge PR W48-08:

1. **Bật `Require a pull request before merging`:**
   - `Required approvals`: tối thiểu **1** (giữ đúng quy tắc review chéo của nhóm).
2. **Bật `Require status checks to pass before merging`:**
   - Khuyến nghị bật **`Require branches to be up to date before merging`** (đảm bảo PR tích hợp code mới nhất của `main` trước khi merge).
   - Chọn chính xác **3 Required Checks** theo đúng thuộc tính `jobs.<id>.name` trong [`.github/workflows/ci.yml`](../.github/workflows/ci.yml):
     - `Backend tests` *(Ruff `E,F,W`, Alembic migration, Seed idempotency, SQLite suite, PostgreSQL suite & schema sync)*
     - `Frontend build` *(TypeScript `tsc -b` + Vite production build)*
     - `Browser E2E (Playwright)` *(Full-stack Uvicorn + Vite + PostgreSQL + Chromium E2E trên desktop & `390px`)*
3. **Bật `Do not allow bypassing the above settings`** (nếu áp dụng cho cả admin trong giai đoạn chốt tuần/demo W49).
