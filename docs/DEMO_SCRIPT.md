# Kịch bản Demo Hệ thống Giải đấu Esports (W48-06 / W10-03)

- **Mục tiêu:** Trình diễn xuyên suốt luồng nghiệp vụ chính trên dữ liệu W48-01 (`seed_demo.py --reset`): **đăng nhập → tạo đội → tạo giải → đăng ký & khóa roster → điều hành trận / nhập kết quả (theo trọng tài) → bracket & standings → Dashboard Quản trị & Nhật ký Audit**.
- **Thời lượng trình bày dự kiến:** **8–10 phút** (khoảng **2 phút** cho [slide giới thiệu](./DEMO_SLIDES.md) + **7–8 phút** thao tác trực tiếp trên giao diện web; phân bổ ~7m 45s theo 6 cảnh ở Mục 5; thao tác UI thuần không giải thích mất **`16.78s`** khi chạy bằng script Playwright tạm cục bộ).
- **Tài liệu liên quan:** [DEMO_DATA.md](./DEMO_DATA.md), [DEMO_SLIDES.md](./DEMO_SLIDES.md), [W48_ROLE_PERMISSIONS.md](./W48_ROLE_PERMISSIONS.md), [W48_TOURNAMENT_STANDINGS.md](./W48_TOURNAMENT_STANDINGS.md).

---

## 1. Chuẩn bị trước buổi demo

> **Lưu ý an toàn:** Luôn chạy demo trên database riêng hậu tố `_demo` (ví dụ `esports_tournament_demo`), **không dùng database cá nhân/ứng dụng** trong `.env`. Không lưu mật khẩu demo trong source, log hay tài liệu.

### Bước 1 — Tạo database demo (chỉ làm lần đầu)

Trong PostgreSQL (dùng cùng user/host/port với `backend/.env`):

```sql
CREATE DATABASE esports_tournament_demo;
```

### Bước 2 — Reset & nạp sạch dữ liệu W48-01 bằng một lệnh

Mở PowerShell tại thư mục gốc repository:

```powershell
cd backend
$demoCredential = Get-Credential -UserName 'demo' -Message 'Nhap mat khau chung cho tai khoan demo (8-128 ky tu)'
$env:DEMO_PASSWORD = $demoCredential.GetNetworkCredential().Password
try {
    .\.venv\Scripts\python.exe seed_demo.py --database esports_tournament_demo --reset
    if ($LASTEXITCODE -ne 0) { throw 'Demo seed failed' }
} finally {
    Remove-Item Env:DEMO_PASSWORD -ErrorAction SilentlyContinue
    Remove-Variable demoCredential
}
```

- Lệnh `--reset` xóa sạch schema `public` của `esports_tournament_demo`, chạy Alembic `upgrade head`, nạp dữ liệu nền + kịch bản 4 giải W48 (thời gian đo thực tế: **~6–9 giây**).

### Bước 3 — Khởi chạy Backend (port `8001`) & Frontend (port `5173`)

**Terminal 1 (Backend demo):**

```powershell
cd backend
$env:DB_NAME = 'esports_tournament_demo'
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8001
# Sau khi dừng server (Ctrl+C):
Remove-Item Env:DB_NAME -ErrorAction SilentlyContinue
```

**Terminal 2 (Frontend):**

```powershell
cd frontend
$env:VITE_API_URL = 'http://127.0.0.1:8001/api/v1'
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
# Sau khi dừng server (Ctrl+C):
Remove-Item Env:VITE_API_URL -ErrorAction SilentlyContinue
```

Mở trình duyệt tại <http://127.0.0.1:5173> (và có thể mở sẵn <http://127.0.0.1:8001/docs> nếu giảng viên muốn xem OpenAPI/Swagger).

---

## 2. Dữ liệu sẵn có sau `seed_demo.py --reset`

### Tài khoản dùng trong demo (mật khẩu là `<MẬT_KHẨU_DEMO>` vừa nhập ở Bước 2)

| Username | Vai trò / Phạm vi | Dùng ở cảnh nào |
|---|---|---|
| `demo_viewer` | `VIEWER` | Cảnh 1 & 2 (kiểm tra ẩn khu vực quản trị, tạo đội mới & thêm tuyển thủ) |
| `demo_free_player` | `PLAYER` (chưa thuộc đội) | Cảnh 2 (được mời vào đội mới `W48 Live Squad`) |
| `demo_organizer` | `ORGANIZER` | Cảnh 3, 4 & 5 (tạo giải, duyệt đơn, khóa roster, hoàn tất giải) |
| `demo_manager_b` | `TEAM_MANAGER` của `W48 Demo Bravo` (`DEMO48B`) | Cảnh 3 (nộp đội hình roster cho giải `W48 Demo League`) |
| `demo_referee` | `VIEWER` + Trọng tài scope `TOURNAMENT` (`W48 Demo Cup`, `W48 Demo Open`) | Cảnh 4 (bắt đầu trận & nhập kết quả Bán kết 2 + Chung kết) |
| `demo_admin` | `ADMIN` | Cảnh 6 (Admin Dashboard, Phân quyền hệ thống, Nhật ký Audit) |

### 4 giải mẫu W48-01 (`VALORANT`, người tạo `demo_organizer`)

| Giải đấu | Trạng thái | Trạng thái dữ liệu trước khi demo |
|---|---|---|
| `W48 Demo Cup` | `COMPLETED` | Bracket 4 đội đã đấu xong (Chung kết do `demo_referee` nhập), bảng hạng `FINAL` lưu trong `tournament_standings` |
| `W48 Demo Open` | `ONGOING` | Đã xong Bán kết 1; còn **Bán kết 2** (đủ 2 đội, `PENDING`) & **Chung kết** (chờ nhánh TBD) để demo trực tiếp |
| `W48 Demo League` | `UPCOMING` (+14 ngày) | Đã duyệt `DEMO43`; còn 2 đơn `PENDING` (`W48 Demo Bravo` & `W48 Demo Charlie`) để duyệt/từ chối & khóa roster |
| `W48 Demo Draft` | `UPCOMING` (+30 ngày) | Giải trống chưa phát sinh dữ liệu (dự phòng nếu muốn demo `Xóa giải đấu`) |

---

## 3. Kịch bản chi tiết từng cảnh (8–10 phút cả thuyết minh)

### Cảnh 1 — Đăng nhập & Kiểm soát hiển thị theo quyền (`~45 giây`)

1. Trên giao diện <http://127.0.0.1:5173>, bấm **Đăng nhập** (`sidebar-login`).
2. Đăng nhập bằng `demo_viewer` + `<MẬT_KHẨU_DEMO>`.
3. **Chỉ ra cho giảng viên:**
   - Giao diện chỉ hiển thị phần xem giải đấu/đội tuyển công khai; **ẩn hoàn toàn** `Bảng điều khiển Quản trị (ADMIN)`, `Quản trị Danh mục`, `Phân quyền Hệ thống` và `Nhật ký hoạt động`.
   - Giải thích: mọi nút bấm đều đi qua capability API đọc từ bảng `role_permissions` (W48-04), backend vẫn chặn `403` độc lập.

### Cảnh 2 — Tạo đội mới & Quản lý thành viên (`~1 phút`)

1. Vẫn bằng `demo_viewer`, cuộn tới mục **Đội tuyển**, điền form tạo đội:
   - Tên đội: `W48 Live Squad`
   - Tag: `LIVE48`
   - Tựa game: `VALORANT`
   - Bấm **Tạo đội**.
2. Mở chi tiết đội `W48 Live Squad` (bấm **Xem đội**), thêm thành viên:
   - Tên đăng nhập: `demo_free_player`, vai trò: `PLAYER` → bấm **Thêm thành viên**.
3. **Chỉ ra cho giảng viên:**
   - Người tạo đội tự động được gán vai trò `MANAGER` theo đội (scoped team membership).
   - Hệ thống kiểm tra ràng buộc nghiệp vụ (một tuyển thủ chỉ được ở một đội `ACTIVE` cùng tựa game; ví dụ `demo_player` đang ở `DEMO43` sẽ bị từ chối nếu thêm trùng).
4. Bấm **Đăng xuất**.

### Cảnh 3 — Tạo giải đấu, Duyệt đăng ký, Nộp Roster & Khóa đội hình (`~2 phút`)

1. Đăng nhập `demo_organizer`.
2. Mở mục **Tạo giải đấu mới**, tạo nhanh một giải để chứng minh luồng khởi tạo:
   - Tên giải: `W48 Live Invitational`, Game: `VALORANT`, Thể thức: `Single Elimination`, Ngày bắt đầu: `+7 ngày` → bấm **Tạo giải đấu**.
3. Tìm và bấm **Xem chi tiết** giải **`W48 Demo League`** (`UPCOMING`):
   - Tại mục **Đơn đăng ký tham dự**, bấm **Duyệt** cho đội `W48 Demo Bravo` (`DEMO48B` → `APPROVED`).
   - Bấm **Từ chối** cho đội `W48 Demo Charlie` (`DEMO48C`), nhập lý do `"Thiếu hồ sơ xác nhận"` → trạng thái chuyển `REJECTED` và lưu lý do.
4. Đăng xuất → đăng nhập `demo_manager_b` → mở lại `W48 Demo League`:
   - Ở danh sách đội đã duyệt, bấm nút **Đội hình ▼** trên thẻ `W48 Demo Bravo`, chọn `demo_player_b (PLAYER)` → bấm **Lưu đội hình**.
5. Đăng xuất → đăng nhập lại `demo_organizer` → mở `W48 Demo League`:
   - Bấm **🔒 Khóa đội hình giải đấu** và xác nhận → hộp điều kiện chuyển xanh: `"Đội hình giải đấu đã được khóa"`.
6. **Điểm nhấn kỹ thuật:** Khi đã khóa roster, snapshot đội hình được đóng băng cho giải đấu; các thay đổi thành viên đội về sau không làm sai lệch danh sách VĐV đã khóa. Đóng chi tiết giải và đăng xuất.

### Cảnh 4 — Trọng tài phân quyền theo giải: Bắt đầu trận, Nhập kết quả & Chốt Bracket (`~2 phút`)

1. (Tùy chọn kiểm tra) Với `demo_organizer` ở `W48 Demo Open` có thể chỉ nhanh mục **Quản lý Trọng tài** cho thấy `demo_referee` đang `ĐANG HIỆU LỰC` trong phạm vi đúng giải `W48 Demo Open` (không rò rỉ email).
2. Đăng xuất → đăng nhập **`demo_referee`** → mở chi tiết **`W48 Demo Open`** (`ONGOING`):
   - **Chỉ ra:** `demo_referee` có `role` tài khoản gốc là `VIEWER`, **không** thấy nút sửa thông tin giải, duyệt đơn hay xóa giải, nhưng tại sơ đồ Bracket có quyền **Bắt đầu** và **Nhập kết quả** cho các trận của giải này.
3. Tại vòng 1 (`bracket-round-1`), tìm **Bán kết 2** (đang `PENDING`):
   - Bấm **Bắt đầu** → trạng thái chuyển `ONGOING`.
   - Bấm **Nhập kết quả**, điền tỉ số **2–1** và bật **Nhập điểm từng ván**. Nhập ba ván BO3 theo thứ tự **13–9**, **10–13**, **13–11**, kiểm tra tên đội thắng rồi bấm **Xác nhận & Lưu kết quả**. Mở **Điểm từng ván (3)** trên trận trong bracket để đối chiếu. Khán giả cũng xem được bảng này ở danh sách trận.
   - **Chỉ ra:** Đội thắng tự động điền vào **Slot 2 trận Chung kết** (thay `TBD`); bảng xếp hạng `PROVISIONAL` cập nhật đội thua về **Đồng hạng #3**.
4. Tại vòng 2 (`bracket-round-2`), bấm **Bắt đầu** trận **Chung kết** → **Nhập kết quả** **`2` - `0`** → xác nhận lưu.
   - **Chỉ ra:** Bảng xếp hạng chuyển sang badge **Chính thức (Đã chốt chung kết)** với `#1 (Vô địch)` và `#2 (Á quân)`.
5. Đăng xuất → đăng nhập `demo_organizer` → mở `W48 Demo Open` → bấm **Chuyển sang COMPLETED** để ghi nhận kết quả chính thức vào bảng `tournament_standings`.

### Cảnh 5 — Đối chiếu Standings chính thức của giải `COMPLETED` (`~30 giây`)

1. Mở **`W48 Demo Cup`** (`COMPLETED`), cuộn xuống phần **Bracket & Bảng xếp hạng**:
   - Xác nhận dữ liệu đọc trực tiếp từ `tournament_standings` (W48-04), giữ nguyên hạng `#1 / #2 / Đồng hạng #3`, không còn thao tác sửa trận hoặc đổi kết quả.
2. Đăng xuất.

### Cảnh 6 — Dashboard Quản trị ADMIN, Phân quyền & Nhật ký Audit (`~1,5 phút`)

1. Đăng nhập **`demo_admin`**.
2. Tại **Bảng điều khiển Quản trị (`#admin-dashboard`)**:
   - Chỉ ra 4 thẻ KPI thời gian thực: **Người dùng hệ thống** theo vai trò, **Đội tuyển & Tổ chức**, **Giải đấu theo trạng thái** (`UPCOMING`, `ONGOING`, `COMPLETED`, `CANCELLED` — bấm từng pill để lọc nhanh `#tournaments`), và **Trận chờ kết quả**.
   - **Điểm cần giải thích cho giảng viên:** Vì `W48 Demo League` đã duyệt/từ chối hết đơn ở Cảnh 3 và `W48 Demo Open` đã chốt `COMPLETED` ở Cảnh 4 (còn `W48 Live Invitational` / `W48 Demo League` / `W48 Demo Draft` chưa tạo trận), nên sau Cảnh 4 thẻ KPI hiển thị `Đơn chờ duyệt: 0` và `Trận chờ kết quả: 0` (hiển thị trạng thái rỗng `"Hiện không có trận đấu nào đang chờ kết quả."`), chứng minh dashboard phản ánh đúng trạng thái DB ngay lập tức.
   - *Mẹo trình diễn thêm:* Nếu muốn minh họa ô **Trận chờ kết quả** có trận thực tế và nút **`Mở giải →`** (cùng `Đơn chờ duyệt: 2`), có thể đăng nhập `demo_admin` xem nhanh `#admin-dashboard` **trước Cảnh 3–4** (khi `W48 Demo League` còn 2 đơn `PENDING` và `W48 Demo Open` đang `ONGOING`).
   - Chỉ ra thanh **Lối tắt quản trị nhanh** (`Catalog`, `Phân quyền hệ thống`, `Nhật ký kiểm toán`) được bật/tắt tự động theo `role_permissions`.
3. Bấm lối tắt **Phân quyền hệ thống (`#admin-roles`)** (hoặc dùng dropdown góc phải):
   - Minh họa ô tìm tài khoản không lộ email và bảng phân quyền phạm vi `GLOBAL / TOURNAMENT / TEAM / ORGANIZATION`.
4. Bấm lối tắt **Nhật ký kiểm toán (`#audit-logs`)**, lọc `action = MATCH_RESULT_SUBMITTED` → bấm **Áp dụng**:
   - Mở bảng so sánh **Trước (Before) / Sau (After)** của thao tác trọng tài vừa thực hiện ở Cảnh 4, chỉ rõ actor là `demo_referee`, thời gian thực và hoàn toàn không lộ email/token/mật khẩu.

---

## 4. Phương án dự phòng sự cố khi demo

| Tình huống | Cách xử lý nhanh |
|---|---|
| Dữ liệu demo bị sửa dở từ lần thử trước | Dừng server (`Ctrl+C`), chạy `Remove-Item Env:DB_NAME -ErrorAction SilentlyContinue` (hoặc mở terminal PowerShell mới chưa đặt `$env:DB_NAME`) rồi chạy lại `seed_demo.py --database esports_tournament_demo --reset` ở mục 1 (~6–9 giây khôi phục toàn bộ). Tránh chạy `--reset` trong shell vẫn còn `$env:DB_NAME = 'esports_tournament_demo'` vì `seed_demo.py` sẽ chặn để không trùng `DB_NAME` ứng dụng. |
| Giao diện vẫn giữ phiên cũ hoặc báo lỗi 401 | Bấm **Đăng xuất** ở menu góc phải (hoặc xóa `localStorage` `esports_access_token`) rồi đăng nhập lại. |
| Port `8001` hoặc `5173` bị chiếm | Tắt tiến trình cũ chiếm port hoặc đổi backend sang `8002` và cập nhật `$env:VITE_API_URL` tương ứng trước khi chạy Vite. |
| Muốn đối chiếu nhanh API thô | Mở Swagger <http://127.0.0.1:8001/docs> song song để xem schema DTO và mã lỗi 403/409/422. |

---

## 5. Nhật ký tập dượt thực tế (28/11/2026)

Đã tập dượt chạy trọn vẹn 6 cảnh trên trên PostgreSQL tạm `esports_w4806_demo` khởi tạo bằng `seed_demo.py --reset` bằng **script Playwright tạm chạy cục bộ (không commit vào repo để giữ PR này thuần tài liệu)** kết hợp Backend FastAPI `127.0.0.1:8001`, Frontend Vite `127.0.0.1:5173` và trình duyệt Chrome thật; DB tạm đã xóa sạch sau khi đo:

| Giai đoạn | Thời lượng đo thực tế (script tạm) | Thời lượng dự toán khi thuyết minh | Kết quả |
|---|---:|---:|---|
| `seed_demo.py --database esports_w4806_demo --reset` | `6.39s` | (Chuẩn bị trước buổi demo) | Đạt (`0` lỗi) |
| Cảnh 1: Đăng nhập `demo_viewer` & kiểm tra ẩn UI quản trị | `1.24s` | `~45s` | Đạt |
| Cảnh 2: Tạo đội `W48 Live Squad` & thêm `demo_free_player` | `0.85s` | `~1m 00s` | Đạt |
| Cảnh 3: Tạo giải, duyệt/từ chối đơn, nộp & khóa roster `W48 Demo League` | `5.63s` | `~2m 00s` | Đạt |
| Cảnh 4: `demo_referee` chấm Bán kết 2 & Chung kết `W48 Demo Open` → `COMPLETED` | `7.13s` | `~2m 00s` | Đạt |
| Cảnh 5: Kiểm tra bracket & standings `FINAL` của `W48 Demo Cup` | `0.95s` | `~30s` | Đạt |
| Cảnh 6: Admin Dashboard `#admin-dashboard` & lọc Audit `MATCH_RESULT_SUBMITTED` | `1.00s` | `~1m 30s` | Đạt |
| **Tổng cộng 6 cảnh UI** | **`16.78s`** | **`~7m 45s`** (+ `~2m` slide = **`~10m`**) | **Đạt (0 lỗi)** |

> Ghi chú khi tập dượt: thời gian toàn trình kịch bản tập dượt tự động kể cả bước tạo/reset DB tạm, khởi động Uvicorn/Vite và xóa DB sau cùng là **`27.18s`** (chạy lại thủ công toàn bộ 6 cảnh trên UI kèm lời giải thích mất khoảng 8–10 phút như bảng dự toán). Lưu ý tránh dùng `demo_player` để thêm vào đội mới `VALORANT` vì `demo_player` đã `ACTIVE` trong `DEMO43`; dùng `demo_free_player` đúng theo thiết kế W48-01.
