# Esports Tournament Management Platform

Hướng dẫn dữ liệu và tài khoản demo theo vai trò: [DEMO_DATA.md](docs/DEMO_DATA.md) (`seed_demo.py`, W43-01). Script demo chạy riêng với database được chỉ định; seed dữ liệu nền không thay đổi.

Nền tảng quản lý giải đấu esports đa game, được xây dựng theo hướng modular monolith để nhóm có thể phát triển độc lập từng module và review chéo qua Pull Request.

[Liquipedia and synthetic data setup](docs/MIXED_DATA.md)

## Kiến trúc

- **Backend:** Python, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL.
- **Frontend:** React, TypeScript, Vite.
- **Identity:** JWT, mật khẩu băm Argon2, role assignment theo phạm vi và audit log.
- **Domain:** publisher/game, competition area, organization/team, membership, tournament/stage/match, roster và standings.

## Cài đặt cần có

Đã kiểm từ clone sạch trên Windows 11 ngày 28/11/2026 (W48-03, [W48_README_CHECK.md](docs/W48_README_CHECK.md)):

| Công cụ | Phiên bản | Ghi chú |
|---|---|---|
| Python | 3.12 (CI) hoặc 3.13 | `python --version` |
| Node.js / npm | Node 24 (CI), npm 10+ | `node --version` |
| PostgreSQL | 17 (CI); 15+ đều được | Cần biết user/mật khẩu; **không bắt buộc có `psql`** (xem bước 1) |
| Git | bất kỳ | |

## Chạy backend trên Windows

Làm **đúng thứ tự** 1 → 4 (tạo database phải trước `alembic upgrade head`, nếu không sẽ lỗi `database "esports_tournament" does not exist`).

**1. Cấu hình `.env`.** Sao chép rồi **sửa ít nhất `DB_PASSWORD`** (để trống thì kết nối PostgreSQL bị từ chối) và `JWT_SECRET` (chuỗi ngẫu nhiên dài). `DB_USER`/`DB_HOST`/`DB_PORT`/`DB_NAME` đổi nếu khác mặc định.

```powershell
cd backend
Copy-Item .env.example .env
notepad .env
```

**2. Tạo `.venv` và cài thư viện** (vẫn trong thư mục `backend`):

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

**3. Tạo database** tên `DB_NAME` trong `.env`. Dùng pgAdmin (Query Tool trên database `postgres`) hoặc `psql`:

```sql
CREATE DATABASE esports_tournament;
```

Máy không có `psql`/pgAdmin thì chạy lệnh Python sau (dùng chính `.env`, cần bước 1–2 xong):

```powershell
.\.venv\Scripts\python.exe -c "from sqlalchemy import create_engine, text; from sqlalchemy.engine import make_url; from config.settings import get_settings; s = get_settings(); e = create_engine(make_url(s.DATABASE_URL).set(database='postgres'), isolation_level='AUTOCOMMIT'); e.connect().execute(text('CREATE DATABASE ' + s.DB_NAME))"
```

**4. Migrate, seed, chạy API:**

```powershell
alembic upgrade head
python seed.py
uvicorn main:app --reload
```

API và Swagger: <http://127.0.0.1:8000/docs>. Health check: <http://127.0.0.1:8000/health> trả `{"status":"up"}`. Đo từ clone sạch: khoảng 1–1,5 phút (cài thư viện 30–40 giây khi có pip cache, ~2 phút 40 giây khi chưa có).

**5. Tài khoản đăng nhập.** `seed.py` chỉ tạo dữ liệu nền (role, game, khu vực…), **không tạo tài khoản**. Có thể đăng ký tài khoản mới trên giao diện, nhưng tài khoản đó không có quyền ADMIN/ORGANIZER. Để có đủ tài khoản theo vai trò và dữ liệu giải mẫu, tạo **database demo riêng** bằng `seed_demo.py` theo [DEMO_DATA.md](docs/DEMO_DATA.md).

Nếu cần cài đặt nhanh không dùng Alembic, chạy [schema_postgres.sql](database/schema_postgres.sql), sau đó chạy seed tương ứng. Backup/restore, staging và downgrade: [OPERATIONS.md](docs/OPERATIONS.md).

> Project đã được reset theo schema mới. Nếu database đang dùng schema cũ, hãy tạo database mới hoặc xóa database cũ rồi chạy lại migration; không chạy API trên schema cũ vì tên/cấu trúc bảng đã thay đổi.

```sql
DROP DATABASE IF EXISTS esports_tournament;
CREATE DATABASE esports_tournament;
```

Sau đó chạy lại `alembic upgrade head` và `python seed.py` trong thư mục `backend`.

## Seed dữ liệu nền — W42-01

Lệnh `python seed.py` dùng cấu hình PostgreSQL trong `backend/.env`. Chạy migration hoặc tạo schema trước khi seed; script không tự tạo bảng.

- Role: `ADMIN`, `ORGANIZER`, `REFEREE`, `TEAM_MANAGER`, `PLAYER`, `VIEWER`.
- Nhà phát hành: Riot Games và Garena.
- Game: Teamfight Tactics, League of Legends, VALORANT, Liên Quân Mobile và Free Fire.
- Khu vực: `GLOBAL` → `APAC` → `VN` → `VN-HCM`.

Script chạy trong một transaction, chỉ thêm bản ghi còn thiếu và giữ nguyên dữ liệu đã có. Có thể chạy lại mà không tạo bản ghi trùng. ID được database cấp tự động; seed không tạo tài khoản hay gán quyền cho người dùng. Tên role là dữ liệu nền cho phần phân quyền W42-02.

Kiểm tra seed từ thư mục `backend`:

```powershell
python -m pytest tests/test_seed.py -q
```

## API catalog — W42-03

Prefix `/api/v1/catalog`. `GET` mở công khai; `POST`/`PATCH`/`DELETE` cần JWT và quyền `ADMIN` toàn hệ thống.

| Tài nguyên | Endpoint | Lọc danh sách |
|---|---|---|
| Nhà phát hành | `/publishers`, `/publishers/{id}` | — |
| Game | `/games`, `/games/{id}` | `?publisher_id=` |
| Khu vực | `/areas`, `/areas/{id}` | `?parent_id=` |

- `slug` game dạng `league-of-legends`; `code` khu vực dạng `VN-HCM`. Trường lạ trong body bị từ chối.
- Trùng tên/slug/mã trả `409`; nhà phát hành hoặc khu vực cha không tồn tại trả `422`.
- Khu vực không được nhận chính nó hoặc khu vực con làm cha (`422`). `PATCH` với `parent_id: null` để tách khỏi khu vực cha.
- Không xóa được nhà phát hành còn game, game đang được đội/giải đấu dùng, khu vực còn khu vực con hoặc đang được giải đấu dùng (`409`).

Kiểm tra từ thư mục `backend`:

```powershell
python -m pytest tests/test_catalog_api.py -q
```

## API đội tuyển và thành viên — W42-04

Prefix `/api/v1/teams`. Xem đội và thành viên mở công khai; thao tác ghi cần JWT.

| Thao tác | Endpoint | Ai được làm |
|---|---|---|
| Danh sách / chi tiết đội | `GET /teams?game_id=`, `GET /teams/{id}` | Công khai |
| Tạo đội | `POST /teams` | Người đăng nhập chưa thuộc đội nào; trở thành `MANAGER` |
| Danh sách thành viên | `GET /teams/{id}/members?include_history=true` | Công khai |
| Thêm thành viên | `POST /teams/{id}/members` | `MANAGER` của đội hoặc `ADMIN` |
| Đổi vị trí | `PATCH /teams/{id}/members/{membership_id}` | `MANAGER` của đội hoặc `ADMIN` |
| Kết thúc membership | `POST /teams/{id}/members/{membership_id}/end` | `MANAGER`/`ADMIN`, hoặc chính thành viên tự rời đội |

- Vị trí trong đội: `MANAGER`, `COACH`, `PLAYER`, `SUBSTITUTE`. Tag đội chỉ gồm chữ/số, được lưu dạng in hoa.
- Một tài khoản chỉ có một membership `ACTIVE` tại một thời điểm (`409`, kèm tên đội hiện tại).
- Kết thúc membership chuyển trạng thái sang `ENDED` và ghi `left_date`, không xóa để giữ lịch sử chuyển nhượng. Người đã rời đội chỉ được thêm lại vào cùng đội từ ngày hôm sau.
- Đội luôn phải còn ít nhất một `MANAGER` đang hoạt động (`409`).
- Thêm, đổi vị trí, kết thúc thành viên đều được ghi vào `audit_logs`.

Kiểm tra từ thư mục `backend`:

```powershell
python -m pytest tests/test_team_api.py -q
```

## Smoke tests — W42-07

Auth, catalog và teams API được kiểm tra bằng pytest/FastAPI TestClient trên SQLite in-memory; không cần PostgreSQL hoặc thông tin trong `.env`.

Chạy toàn bộ backend test suite từ thư mục `backend`:

```powershell
python -m pytest -q
```

## Tournament integration and regression tests — W43-08

Backend suite ở trên chạy trên SQLite in-memory. Để chạy các test được đánh dấu hỗ trợ PostgreSQL (auth, catalog, teams, demo seed, migrations và tournament), đặt `TEST_DATABASE_URL` tới PostgreSQL database dùng riêng cho test; biến này không đổi database của app đang cấu hình trong `backend/.env`:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
$env:TEST_DATABASE_URL = 'postgresql+psycopg2://postgres:<password>@127.0.0.1:5432/esports_tournament_test'
python -m pytest --postgres -m postgres -q
Remove-Item Env:TEST_DATABASE_URL
deactivate
```

Nếu không đặt `TEST_DATABASE_URL`, fixture fallback về `DATABASE_URL` được tạo từ cấu hình trong `backend/.env`. Chỉ dùng PostgreSQL database dùng riêng cho development/test, không dùng production hoặc database dùng chung. Lệnh `--postgres -m postgres` chỉ chạy các test được đánh dấu hỗ trợ PostgreSQL nên không lặp lại toàn bộ test SQLite; test seed dữ liệu nền (`test_seed.py`) hiện vẫn SQLite-only. Mỗi PostgreSQL test chạy migration/seed trong schema riêng, mở savepoint cho các session API bên trong outer transaction và rollback toàn bộ schema khi kết thúc; điều này cho phép endpoint gọi `commit()` mà không lưu dữ liệu ngoài test. Catalog CRUD smoke tests dùng dependency ADMIN giả lập; test quyền riêng dùng JWT thật. GitHub Actions chạy chính lệnh trên cùng backend SQLite suite, frontend build và Browser E2E.

## Chạy frontend

```powershell
cd frontend
npm ci
npm run dev
```

`npm ci` cài đúng phiên bản trong `package-lock.json` (giống CI). Backend chỉ cho phép CORS từ `http://localhost:5173` và `http://127.0.0.1:5173`; chạy Vite ở cổng khác thì thêm origin đó vào `CORS_ORIGINS` trong `backend/.env` (dạng JSON, ví dụ `CORS_ORIGINS=["http://127.0.0.1:5174"]`) rồi khởi động lại API, nếu không mọi request API bị trình duyệt chặn. npm 11 có thể in cảnh báo `allow-scripts` cho `esbuild`; build và dev server vẫn chạy bình thường (đã kiểm W48-03), không cần `npm approve-scripts`. Mở <http://127.0.0.1:5173>.

Frontend mặc định gọi `http://127.0.0.1:8000/api/v1`. Có thể đổi bằng biến `VITE_API_URL`.

## Browser E2E tests — W43-07

Playwright tests chạy qua giao diện thật cho auth, tạo đội, quản lý membership và catalog. Chỉ chạy trên PostgreSQL test riêng; hướng dẫn cài đặt, chạy và xem screenshot/trace khi lỗi ở [docs/BROWSER_TESTING.md](docs/BROWSER_TESTING.md).

Đầy đủ các bước (cài Playwright/Chromium, tạo database `_test` riêng, seed, chạy backend + Vite, biến môi trường `E2E_*`) nằm trong [docs/BROWSER_TESTING.md](docs/BROWSER_TESTING.md); **làm theo tài liệu đó**, không chỉ chạy `npm run test:e2e`. Thiếu `E2E_DB_NAME`/`E2E_DATABASE_URL` thì các ca ghi dữ liệu trực tiếp vào DB test sẽ lỗi. Đo W48-03 từ clone sạch: cài thêm ~40 giây, cả bộ 46 ca ~8 phút.

## Quy ước phát triển

Mỗi thành viên làm trên nhánh `feature/<ten-tinh-nang>`, mở Pull Request vào `main` và review chéo. Migration phải được tạo bằng Alembic; không sửa migration đã chạy trên môi trường dùng chung.

Phân công công việc, trạng thái, tiêu chí nghiệm thu và đánh giá theo tuần được quản lý tại [docs/TEAM_WORK_PLAN.md](docs/TEAM_WORK_PLAN.md).

Nhật ký các yêu cầu đã gửi AI và phần code đã áp dụng được lưu tại [docs/AI_WORK_LOG.md](docs/AI_WORK_LOG.md).

## Lộ trình 10 tuần

1. Tuần 1–2: chuẩn hóa kiến trúc, identity, role và audit log.
2. Tuần 3–4: catalog game/khu vực và quản lý tổ chức–đội.
3. Tuần 5–7: đăng ký giải, roster, stage, match và standings.
4. Tuần 8–10: frontend quản trị, kiểm thử, CI và staging.

## Phân quyền API — W42-02

- Ghi catalog: `ADMIN` toàn hệ thống; tạo giải: `ADMIN` hoặc `ORGANIZER` toàn hệ thống.
- Role của user và assignment `GLOBAL` với `scope_id=NULL` cấp quyền toàn hệ thống. Assignment theo tài nguyên chỉ áp dụng khi khớp chính xác loại và ID phạm vi.
- Tạo đội: mọi user đã đăng nhập; người tạo trở thành `MANAGER` của đội mới.
- Thêm thành viên: `ADMIN` toàn hệ thống, membership `MANAGER` đang `ACTIVE` chưa có ngày rời đội, hoặc assignment `TEAM_MANAGER` đúng `TEAM`/`ORGANIZATION` chứa đội. Role `TEAM_MANAGER` của user không tự cấp quyền trên mọi đội.
- Thiếu JWT, JWT sai/hết hạn hoặc subject không hợp lệ: `401`; đăng nhập nhưng thiếu quyền: `403`. Các API đọc catalog, đội và giải vẫn công khai.
- Helper `middleware.auth.has_role` kiểm tra assignment theo phạm vi. Từ W47, ADMIN cấp/thu hồi assignment qua `/api/v1/admin/role-assignments` ([W47_ROLE_ASSIGNMENTS.md](docs/W47_ROLE_ASSIGNMENTS.md)); organizer cấp trọng tài cho giải của mình.

Chạy từ thư mục `backend`: `.\.venv\Scripts\python.exe -m pytest -q`. Test quyền dùng JWT thật và SQLite riêng, không thay đổi database local. Fixture PostgreSQL dùng outer transaction và `join_transaction_mode="create_savepoint"` để giữ các lệnh commit của API bên trong transaction test; khi test kết thúc, transaction rollback và schema riêng được xác nhận đã dọn. Catalog CRUD smoke tests dùng ADMIN dependency giả lập, còn quyền API được kiểm tra riêng bằng JWT thật. Lệnh PostgreSQL thống nhất được ghi tại mục [Tournament integration and regression tests — W43-08](#tournament-integration-and-regression-tests--w43-08).
