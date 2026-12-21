# Dữ liệu mẫu Liquipedia và dữ liệu giả lập

`seed_mixed.py` tải giải, kết quả trận và thứ hạng từ Liquipedia. Script chỉ tạo PostgreSQL database local với tên `esports_mixed_<suffix>`. Nếu tên đã tồn tại, PostgreSQL từ chối tạo và script dừng. Không chạy script trên database ứng dụng đang dùng.

Từ thư mục `backend` trên PowerShell, dùng cấu hình PostgreSQL và `LIQUIPEDIA_API_KEY` trong `.env`:

```powershell
python seed_mixed.py --cache "$env:TEMP\ptd-liquipedia.json" --suffix pilot
```

Script dùng lại snapshot nếu file cache đã tồn tại. Dùng `--cache-only` để chạy hoàn toàn từ file đã tải, hoặc chỉ định file mới cho giải khác. `--wiki` và `--page` chọn giải nguồn. Importer hiện hỗ trợ giải đã kết thúc, đấu loại trực tiếp bốn đội, dữ liệu đủ ba trận và thứ hạng. Mẫu mặc định là [VALORANT PNGA Holi Edition](https://liquipedia.net/valorant/VALORANT_PNGA_Holi_Edition).

| Quy mô | Tùy chọn | Giải giả lập | Đội giả lập |
| --- | --- | ---: | ---: |
| Pilot | `--divisor 100` | 680 | 500 |
| Đầy đủ | `--divisor 1` | 68.000 | 50.000 |

Các số trên là quy mô giả lập W49. Script nạp mẫu thật sau khi bộ sinh đã cấp lại sequence, nên mẫu mặc định thêm một giải và bốn đội ngoài số trên. Mỗi lần import ghi trong một transaction và chỉ dùng định danh nguồn Liquipedia để phát hiện bản trùng. Danh sách giải và đội ưu tiên Liquipedia, rồi mới sắp theo ngày giải hoặc tên đội trong từng nguồn. Bộ lọc game và trạng thái vẫn áp dụng như bình thường.

Để xem pilot, đặt `DB_NAME=esports_mixed_pilot` trong môi trường **của API local**, rồi chạy API và frontend theo README. Cache có thể chứa dữ liệu thu được từ API và cần giữ ngoài Git. Bản mẫu hiển thị kết quả từng ván theo thứ tự và thứ hạng từ nguồn, cùng liên kết ghi công [Liquipedia, CC BY-SA 3.0](https://liquipedia.net/api-terms-of-use). Dữ liệu hồ sơ công khai không được dùng để tạo tài khoản hay gán người chơi vào đội hình hiện tại.

Mỗi database giả lập chứa tài khoản kiểm thử của bộ sinh W49 và dành cho máy local. Với database ứng dụng, chạy migration thông thường để thêm cột nguồn cho dữ liệu cũ. Các hàng có sẵn giữ nguyên dữ liệu và nhận nguồn `local`. Migration PostgreSQL cần quyền cài extension `pg_trgm` để tạo index tìm tài khoản. Khi triển khai HTTPS, đặt `PRODUCTION=true`, cấu hình `JWT_SECRET` ngẫu nhiên từ 32 ký tự và khai báo `CORS_ORIGINS` cụ thể. Người dùng cần đăng nhập lại sau khi cập nhật vì token cũ chưa có mã phiên để thu hồi.
