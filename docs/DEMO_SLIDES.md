# Slide Thuyết trình & Demo W48 — Hệ thống Quản lý Giải đấu Esports

> Định dạng tương thích Markdown / Marp (`---` phân tách từng slide). Kịch bản thao tác chi tiết và số liệu tập dượt xem tại [DEMO_SCRIPT.md](./DEMO_SCRIPT.md).

---

<!-- Slide 1 -->
# Hệ thống Quản lý Giải đấu Esports
### Thiết kế CSDL, API Modular Monolith & Giao diện Điều hành Trực tiếp

- **Nhóm thực hiện:** Lường Tiến Dũng (`DUNG`), Nguyễn Quốc Doanh (`DOANH`), Nguyễn Tùng Dương (`DUONG`), Đồng Đức Dương (`DUC`)
- **Mốc báo cáo:** Hoàn thiện W48 (Giai đoạn kiểm thử, CI/CD, vận hành & bàn giao trước W49)
- **Ngăn xếp:** PostgreSQL · FastAPI · SQLAlchemy · Alembic · React + TypeScript + Vite

> **Ghi chú trình bày (~30s):** Giới thiệu tên đề tài, 4 thành viên và mục tiêu buổi báo cáo hôm nay: tổng kết kiến trúc CSDL – bảo mật phân quyền – kiểm thử CI và chạy demo trực tiếp luồng giải đấu.

---

<!-- Slide 2 -->
## 1. Bài toán & Phạm vi Hệ thống

- **Vấn đề thực tế:** Tổ chức giải Esports thủ công qua trang tính rời rạc dễ sai đội hình, sửa kết quả không vết, không khóa đội hình trước giờ đấu và lẫn lộn quyền trọng tài/BTC.
- **Đối tượng sử dụng:** `ADMIN`, `ORGANIZER`, `TEAM_MANAGER`, `PLAYER`, `REFEREE`, `VIEWER`.
- **Phạm vi triển khai đến hết W48:**
  - Danh mục game / nhà phát hành / khu vực thi đấu.
  - Quản lý đội tuyển, thành viên theo thời gian & tổ chức Esports.
  - Quản lý giải đấu, duyệt đăng ký, **khóa roster snapshot**, chia stage & **bracket loại trực tiếp** (2–64 đội).
  - Phân quyền đa phạm vi, bảng điều khiển quản trị (`ADMIN`) và nhật ký kiểm toán (`audit_logs`).

> **Ghi chú trình bày (~30s):** Nhấn mạnh điểm cốt lõi của đồ án: không chỉ CRUD đơn lẻ mà giải quyết tính toàn vẹn trạng thái và phân quyền theo từng giải đấu.

---

<!-- Slide 3 -->
## 2. Kiến trúc Hệ thống (Modular Monolith)

```mermaid
flowchart LR
  UI["Frontend SPA<br/>React 18 + TS + Vite"] -->|"REST JSON + JWT"| API["FastAPI Backend<br/>Capability & Auth Guards"]
  API --> MOD["Core & Domain Modules<br/>identity, catalog, teams,<br/>tournaments, matches, audit"]
  MOD --> PG["PostgreSQL + Alembic<br/>21 bảng · CHECK · UNIQUE · Locks"]
```

- **Backend:** Phân tầng routes → core services → SQLAlchemy ORM ([ADR-001](./ADR/001-modular-monolith.md)), chuẩn Pydantic nghiêm ngặt (`extra='forbid'`).
- **Frontend:** Giao diện điều khiển theo `capabilities` từ backend, bảo vệ double-submit, anti-stale request và responsive từ desktop tới mobile `390px`.

> **Ghi chú trình bày (~30s):** Kiến trúc modular monolith giúp đồng bộ transaction liên module (ví dụ ghi kết quả trận + tiến nhánh + audit trong cùng 1 PostgreSQL transaction).

---

<!-- Slide 4 -->
## 3. Thiết kế Cơ sở dữ liệu (21 Bảng Nghiệp vụ)

- **Nhận dạng, Quyền & Kiểm toán (6):** `roles`, `permissions`, `role_permissions`, `users`, `role_assignments`, `audit_logs`.
- **Danh mục & Địa lý (4):** `publishers`, `games`, `countries`, `competition_areas`.
- **Đội tuyển & Giải đấu (6):** `organizations`, `teams`, `team_memberships`, `tournaments`, `tournament_registrations`, `tournament_rosters`.
- **Thi đấu, Nhánh đấu & Xếp hạng (5):** `stages`, `matches`, `tournament_brackets`, `bracket_matches`, `tournament_standings`.
- **Đảm bảo dữ liệu thật ở W48-04:** 100% **21/21 bảng** khớp đúng `database/schema_postgres.sql` đều có dữ liệu sau `seed_demo.py --reset` (`countries` nạp 8 quốc gia qua `seed_reference_data`, `role_permissions` gán quyền từ DB, `tournament_standings` lưu hạng khi giải `COMPLETED`); `schema_postgres.sql` được kiểm tra đồng bộ tự động với Alembic `head`.

> **Ghi chú trình bày (~40s):** Nêu rõ 21 bảng thật theo từng nhóm thực thể và cách W48-04 kích hoạt `permissions`/`role_permissions` cùng `tournament_standings` để không còn bảng trống.

---

<!-- Slide 5 -->
## 4. Mô hình Phân quyền Đa phạm vi & Capability

- **Hai lớp quyền phối hợp:**
  1. **Vai trò gốc (`users.role_id`):** Quyền mặc định toàn hệ thống (`ADMIN`, `ORGANIZER`, `TEAM_MANAGER`, `PLAYER`, `VIEWER`).
  2. **Phân quyền theo phạm vi (`role_assignments`):** Cấp và thu hồi động trên từng `GLOBAL` / `TOURNAMENT` / `TEAM` / `ORGANIZATION` (ví dụ `VIEWER` được cấp `REFEREE` cho riêng `W48 Demo Open`).
- **Quyền lưu trong CSDL (`role_permissions`):** Endpoint `/capabilities` và `require_permission(...)` đọc trực tiếp từ bảng, không hard-code ma trận.
- **Nguyên tắc UI:** Frontend **chỉ bật/hiển thị** nút dựa trên `/capabilities`; backend luôn xác thực lại khi nhận request (`401`/`403`).

> **Ghi chú trình bày (~40s):** Giải thích cách một tài khoản `VIEWER` như `demo_referee` có thể nhập kết quả trận ở `W48 Demo Open` mà không đụng được vào bất kỳ giải nào khác.

---

<!-- Slide 6 -->
## 5. Luồng Nghiệp vụ Giải đấu Chính

```mermaid
flowchart LR
  A["Đăng nhập<br/>JWT"] --> B["Tạo đội<br/>& Thành viên"]
  B --> C["Tạo giải<br/>& Đăng ký"]
  C --> D["Duyệt đơn<br/>& Khóa Roster"]
  D --> E["Tạo Bracket<br/>& Gán Trọng tài"]
  E --> F["Bắt đầu &<br/>Nhập Kết quả"]
  F --> G["Chốt Giải &<br/>Standings FINAL"]
```

- **Khóa Roster Snapshot:** Giải chỉ chuyển `ONGOING` khi đã khóa đội hình và mọi đội `APPROVED` có ít nhất `1` `PLAYER`.
- **Tạo Bracket An toàn:** Dùng `POST /bracket/preview` cấp token tạm + re-validate khi `POST /bracket` để tránh tạo trùng hoặc sai thứ tự hạt giống.
- **Tiến nhánh tự động:** Kết quả trận thắng đẩy đội lên đúng slot vòng tiếp theo (`TBD` → tên đội thật) và cập nhật `PROVISIONAL` → `FINAL`.

> **Ghi chú trình bày (~40s):** Đây cũng chính là 6 bước xương sống cho phần demo trực tiếp ngay sau đây.

---

<!-- Slide 7 -->
## 6. Điểm nhấn Kỹ thuật & Toàn vẹn Dữ liệu

- **Xử lý tranh chấp đồng thời (PostgreSQL Concurrency):** Dùng `SELECT ... FOR UPDATE` / transaction serialize trên lock roster, tạo bracket, nhập kết quả song song 2 bán kết và cấp/thu hồi trọng tài khi đang giữ lock.
- **Audit Log an toàn PII:** Ghi `before`/`after` cùng transaction nghiệp vụ; lọc bỏ email, mật khẩu, token; tìm kiếm thoát ký tự wildcard `\`, `%`, `_`.
- **Frontend chống lỗi trạng thái:**
  - Chặn `double-submit` đồng bộ qua `useRef`.
  - Anti-stale version guard bỏ qua response cũ khi đổi giải hoặc đăng xuất giữa chừng.
  - Xóa dữ liệu cũ khi gặp lỗi `403`/`422`/`500` và cho phép `Thử lại`.

> **Ghi chú trình bày (~35s):** Nhấn mạnh đây là những ca khó đã có cả integration concurrency test PostgreSQL lẫn Browser E2E giả lập response giữ chậm để kiểm chứng.

---

<!-- Slide 8 -->
## 7. Quản trị Hệ thống (W48-05) & Trọng tài (W47)

- **Admin Dashboard (`#admin-dashboard`):**
  - 4 thẻ KPI tổng quan: người dùng theo role, đội/tổ chức/đơn chờ duyệt, giải theo 4 trạng thái (click để lọc nhanh), trận chờ kết quả kèm nút `Mở giải →`.
  - Đọc dữ liệu **chỉ đọc (0 audit log)**, bật/tắt lối tắt `#catalog`, `#admin-roles`, `#audit-logs` theo từng quyền thực tế.
- **Phân quyền Hệ thống (`#admin-roles`):** Tìm tài khoản không lộ email, cấp/thu hồi role theo `GLOBAL / TOURNAMENT / TEAM / ORGANIZATION`, lọc phạm vi và xem lịch sử đã thu hồi.
- **Quản lý Trọng tài theo giải & Audit Viewer:** Phân công trọng tài đúng giải (chặn xung đột lợi ích thành viên đội), xem diff trước/sau theo giải hoặc toàn hệ thống.

> **Ghi chú trình bày (~30s):** Giới thiệu nhanh các màn hình mới hoàn thiện ở cuối W47 và W48-05 để người xem dễ quan sát ở Cảnh 6.

---

<!-- Slide 9 -->
## 8. Lộ trình Demo Trực tiếp (Dữ liệu W48-01)

| Cảnh | Tài khoản | Thao tác chính trên UI | Thời lượng tập dượt (script tạm / thuyết minh) |
|---|---|---|---|
| **1** | `demo_viewer` | Kiểm tra ẩn UI quản trị theo quyền | `1.24s` / `~45s` |
| **2** | `demo_viewer` + `demo_free_player` | Tạo đội `W48 Live Squad`, thêm tuyển thủ | `0.85s` / `~1m` |
| **3** | `demo_organizer` + `demo_manager_b` | Tạo giải, duyệt/từ chối đơn & khóa roster `W48 Demo League` | `5.63s` / `~2m` |
| **4** | `demo_referee` + `demo_organizer` | Nhập kết quả Bán kết 2 & Chung kết `W48 Demo Open` → `COMPLETED` | `7.13s` / `~2m` |
| **5** | `demo_organizer` | Đối chiếu bảng hạng `FINAL` ở `W48 Demo Cup` | `0.95s` / `~30s` |
| **6** | `demo_admin` | Kiểm tra KPI Dashboard (`Đơn chờ duyệt: 0`, `Trận chờ kết quả: 0`), Phân quyền & diff Audit Log (hoặc mở `#admin-dashboard` trước Cảnh 3–4 để thấy nút `Mở giải →`) | `1.00s` / `~1m 30s` |

- **Chuẩn bị 1 lệnh:** `seed_demo.py --database esports_tournament_demo --reset` (`6.39s` đo thực tế); tổng **~2m slide + ~7m 45s UI ≈ 10 phút**.

> **Ghi chú trình bày (~20s):** Chuyển sang trình duyệt thực hiện demo theo bảng lộ trình này ([DEMO_SCRIPT.md](./DEMO_SCRIPT.md)).

---

<!-- Slide 10 -->
## 9. Đảm bảo Chất lượng & Kiểm thử Tự động (CI/CD)

- **Pipeline CI GitHub Actions (3 jobs song song/tuần tự trên mọi PR):**
  1. **Backend tests:** Ruff lint + Alembic `upgrade head` + SQLite (`981 passed` trên PR #124 local; **CI run `46148221213` xanh 3/3 jobs** trên `main` tại `2f5a336`) + PostgreSQL (`--postgres -m postgres`).
  2. **Frontend build:** `tsc -b && vite build` kiểm tra type strict và bundle.
  3. **Browser E2E (Playwright + Chromium):** **48 kịch bản E2E** kiểm tra từ đầu tới cuối luồng thật, lỗi `401/403/409/422/500`, anti-stale và viewport di động `390px` không tràn ngang.
- **Đối chiếu schema SQL:** `test_schema_sql_sync.py` xác minh `schema_postgres.sql` khớp migration PostgreSQL.

> **Ghi chú trình bày (~30s):** Nhấn mạnh mọi tính năng W44–W48 đều đi kèm bằng chứng test tự động SQLite, PostgreSQL concurrency và trình duyệt thật trước khi merge.

---

<!-- Slide 11 -->
## 10. Vận hành, Migration & Bàn giao (W48)

- **Triển khai sạch từ đầu:** Đã được kiểm chứng dựng môi trường từ clone trắng chỉ theo [README.md](../README.md) (backend, PostgreSQL, frontend build, 46/46 E2E trước W48-05).
- **Quản lý Schema & Sao lưu ([OPERATIONS.md](./OPERATIONS.md)):**
  - `alembic upgrade head` & `downgrade -1` an toàn trên dữ liệu thật.
  - Quy trình backup/restore `pg_dump -Fc` / `pg_restore` giữ đúng dữ liệu và sequence.
  - Staging checklist với CORS chặt chẽ và `JWT_SECRET` qua biến môi trường.
- **Dữ liệu Demo W48-01 ([DEMO_DATA.md](./DEMO_DATA.md)):** Nạp lặp idempotent qua API thật và reset một lệnh với `--reset`.

> **Ghi chú trình bày (~25s):** Khẳng định nhóm đã kiểm tra đầy đủ tính sẵn sàng vận hành chứ không chỉ chạy trên máy tác giả.

---

<!-- Slide 12 -->
## 11. Định hướng W49+ & Hỏi đáp (Q&A)

- **Bước tiếp theo sau khi chốt W48 (`8/8 DONE`):**
  1. **Chatbot tra cứu dữ liệu giải đấu ([ADR-002](./ADR/002-chatbot-tra-cuu.md)):** Cho phép người dùng hỏi lịch thi đấu, kết quả, bảng xếp hạng bằng ngôn ngữ tự nhiên có đối chiếu quyền.
  2. **Mở rộng nghiệp vụ thi đấu (`match_games`):** Theo dõi tỉ số chi tiết từng ván/map trong loạt BO3/BO5.
  3. **Thử nghiệm dữ liệu quy mô lớn ([DATA_VOLUME_PLAN.md](./DATA_VOLUME_PLAN.md)):** Tối ưu chỉ mục & truy vấn trên tập bản ghi lớn.

### Cảm ơn Quý Thầy/Cô và Các bạn đã theo dõi — Sẵn sàng phần Demo trực tiếp & Hỏi đáp!

> **Ghi chú trình bày (~20s):** Kết thúc phần slide và bắt đầu chạy Cảnh 1 trên trình duyệt (hoặc trả lời câu hỏi nếu trình bày cuối demo).
