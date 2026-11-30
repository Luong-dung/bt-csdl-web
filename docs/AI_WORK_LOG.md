# Nhật ký sử dụng AI

Tài liệu này lưu lại những yêu cầu mỗi thành viên đã gửi cho AI trong quá trình phát triển dự án. Mục đích là minh bạch cách sử dụng AI, truy vết thay đổi và chứng minh người thực hiện đã kiểm tra, hiểu và chịu trách nhiệm với phần code được tạo hoặc chỉnh sửa.

## 1. Quy tắc ghi nhật ký

- Chỉ ghi nội dung AI hỗ trợ viết/sửa code, migration, test, cấu hình build/CI và review kỹ thuật liên quan. Không ghi trao đổi riêng, chấm/điều chỉnh điểm, phân công hay lập kế hoạch nhóm vào nhật ký này.
- Yêu cầu mới dùng mã `AI-YYYY-Www-NGUOI-NNN`, ví dụ `AI-2026-W42-DUONG-001`. `NGUOI` là mã thành viên ở các mục bên dưới (`DUNG`, `DOANH`, `DUONG`, `DUC`); `NNN` tăng riêng cho từng người trong từng tuần. Kiểm tra mã chưa tồn tại trước khi thêm. Giữ nguyên mã lịch sử để không làm hỏng tham chiếu cũ.
- Người gửi yêu cầu phải tự ghi hoặc cập nhật bản ghi sau khi hoàn thành.
- Ghi tóm tắt đúng ý định ban đầu; không cần sao chép dữ liệu bí mật, token hoặc mật khẩu vào tài liệu.
- Nếu AI đề xuất code, người phụ trách phải đọc, chỉnh sửa nếu cần và chạy kiểm tra phù hợp.
- Không đánh dấu hoàn thành chỉ vì AI đã trả lời; phải có bằng chứng như test, build, migration check hoặc review.
- Một yêu cầu có thể liên kết với nhiều task/PR, nhưng phải ghi rõ file và kết quả thực tế.

## 2. Trạng thái

| Trạng thái | Ý nghĩa |
|---|---|
| `REQUESTED` | Đã gửi yêu cầu cho AI |
| `APPLIED` | Đã áp dụng một phần hoặc toàn bộ đề xuất |
| `VERIFIED` | Đã tự kiểm tra bằng test/build/review |
| `REJECTED` | Không áp dụng đề xuất |
| `FOLLOW-UP` | Cần yêu cầu tiếp theo để hoàn thiện |

## 3. Nhật ký theo thành viên

### Lường Tiến Dũng — `DUNG`

#### AI-2026-W48-DUNG-004 — Review W48-07 và xác nhận E2E chạy lặp

- **Ngày:** `2026-11-28`; **task:** review W48-07 / [#126](https://github.com/Luong-dung/bt-csdl-web/pull/126); **yêu cầu:** review integration flow giải đấu và bản sửa E2E trọng tài chập chờn.
- **Đã làm:** lượt 1 (head `ce3b457`) request changes: thiếu bằng chứng chạy lặp ≥10 lần, thiếu assert audit/`tournament_standings`, tham số/import thừa. Re-review `fd440d0` → Approve.
- **Kiểm tra:** integration SQLite 1 passed (lặp 4 lần), PostgreSQL 1 passed, Ruff đạt; tự chạy lặp riêng ca `test_referees_errors_401_403_404_409_422_retry_and_closed_tournament` trên PostgreSQL tạm + Uvicorn + Vite: **10/10 passed** (906,95 s).
- **Trạng thái:** `VERIFIED`; #126 merge `d2251e5`.

#### AI-2026-W48-DUNG-003 — Review W48-04 (role_permissions, tournament_standings, rà lỗi)

- **Ngày:** `2026-11-27`–`2026-11-28`; **task:** review W48-04 / [#120](https://github.com/Luong-dung/bt-csdl-web/pull/120), [#121](https://github.com/Luong-dung/bt-csdl-web/pull/121), [#123](https://github.com/Luong-dung/bt-csdl-web/pull/123); **yêu cầu:** review từng PR của DOANH trên bản ghép với main.
- **Đã làm:** #120 lượt 1 (head `0cfe25b`) request changes vì 1 ca PostgreSQL fail (đếm bảng chưa tính `role_permissions`), re-review `c673d2f` → Approve; #121 Approve (chốt standings cùng transaction + audit, backfill không đoán, API giữ shape); #123 Approve (xung đột lợi ích trọng tài theo trận, PATCH không đổi không ghi audit).
- **Kiểm tra:** #120 SQLite 956 passed/104 skipped, PostgreSQL liên quan 92 passed/1 failed → sau sửa 8 passed, CI 46038927158 xanh; #121 SQLite 962 passed/104 skipped, PostgreSQL 87 passed/1 skipped, DB demo `--reset` 21/21 bảng có dữ liệu; #123 CI 3/3 xanh.
- **Trạng thái:** `VERIFIED`; merge `8f3c245`, `f41f5ed`, `b61fd86`.

#### AI-2026-W48-DUNG-002 — Migration, backup/restore và staging

- **Ngày:** `2026-11-26`; **task:** W48-02 / [#119](https://github.com/Luong-dung/bt-csdl-web/pull/119), `feature/W48-02-migration-backup-staging`; **yêu cầu:** làm W48-02 theo kế hoạch W48.
- **Đã làm:** phát hiện `schema_postgres.sql` trôi khỏi migration (thiếu `tournament_registrations`, CHECK `team_memberships.status` thiếu `ENDED`, lệch kiểu/default/ON DELETE) và sửa cho khớp; test `test_schema_sql_sync.py` (3 ca PostgreSQL); [OPERATIONS.md](./OPERATIONS.md): migration, backup/restore, staging, release checklist 11 bước.
- **Kiểm tra:** cài lệch cố ý → test bắt được; downgrade W46 → head có dữ liệu demo giữ số dòng 20 bảng; `pg_dump -Fc`/`pg_restore` 20/20 bảng, 17/17 sequence khớp; staging chạy thử API 200, CORS chặn origin dev; PostgreSQL migration-related 31 passed; Ruff đạt.
- **PR/review:** DUC approve `b4b4716`, merge `30f5f1b`; **trạng thái:** `VERIFIED`.

#### AI-2026-W48-DUNG-001 — Seed demo đủ trạng thái và reset một lệnh

- **Ngày:** `2026-11-23`–`2026-11-26`; **task:** W48-01 / [#115](https://github.com/Luong-dung/bt-csdl-web/pull/115), `feature/W48-01-demo-seed`; **yêu cầu:** làm W48-01 theo kế hoạch W48.
- **Đã làm:** `seed_demo_scenario.py` (4 giải COMPLETED/ONGOING/UPCOMING, 3 đội, 7 tài khoản, trọng tài cấp qua API, mọi thao tác qua API thật có audit); `seed_demo.py --reset`; [DEMO_DATA.md](./DEMO_DATA.md). Sửa review DOANH: lịch trận qua `PATCH` (audit `MATCH_UPDATED`), lỗi CLI một dòng, `GRANT USAGE` sau reset, tách `run_seed()`; nit: lịch trận theo `today`/`now` cố định.
- **Kiểm tra:** `--reset` ~8–9 s, chạy lại không `--reset` thêm 0 bản ghi; 2 file seed demo SQLite 24 passed, PostgreSQL 23 passed/1 skipped; SQLite toàn bộ 952 passed/100 skipped; Ruff đạt.
- **PR/review:** DOANH approve `131a23a`, merge `e6552fd`; **trạng thái:** `VERIFIED`.

#### AI-2026-W47-DUNG-003 — Sửa E2E preview hết hạn chập chờn

- **Ngày:** `2026-11-18`; **yêu cầu:** E2E lại lỗi trên main sau PR #104.
- **Nguyên nhân:** `test_bracket_preview_expiry_and_double_submit_protection` đổi ký tự **cuối** chữ ký JWT; ký tự cuối base64url có 2 bit đệm, nên khoảng 6% token (ví dụ `w`→`x`) vẫn giải mã ra đúng HMAC, backend trả 201 thay vì 409. Đây cũng là lỗi gốc của lần fail trên #102 (không có banner vì bracket đã tạo thành công).
- **Đã sửa:** đổi một ký tự ở giữa chữ ký. **Kiểm tra:** với `verify_preview_token` thật, cách cũ chấp nhận 19/400 token, cách mới 0/2000; CI run 44227255194 (main) và 44227479298 (#103) đều fail `assert 201 == 409`.
- **PR:** [#105](https://github.com/Luong-dung/bt-csdl-web/pull/105) (merge `b9908bb`); **review:** DUC approve; **trạng thái:** `VERIFIED`.

#### AI-2026-W47-DUNG-002 — Chuẩn audit và API đọc nhật ký

- **Ngày:** `2026-11-17`; **task:** W47-02; **yêu cầu:** làm W47-02 theo kế hoạch W47.
- **Đã làm:** `record_audit` tự điền `tournament_id`/`resource_id` từ `details` (không đổi action cũ); audit team đi qua `record_audit`; audit catalog tạo/sửa/xóa; migration `e47a02b00001` (cột, 3 index, backfill từ `details`); `GET /tournaments/{id}/audit-logs`, `GET /admin/audit-logs` có lọc/phân trang, lọc khóa nhạy cảm, no-store; capability `can_view_audit`; đồng bộ `schema_postgres.sql`; contract [W47_AUDIT_LOG.md](./W47_AUDIT_LOG.md).
- **Kiểm tra:** SQLite toàn bộ 870 passed/92 skipped (23 ca mới); PostgreSQL 158 passed; nạp `schema_postgres.sql` vào schema tạm rồi rollback.
- **PR:** [#103](https://github.com/Luong-dung/bt-csdl-web/pull/103) (merge `2f8feab`); **review:** DUC approve; **trạng thái:** `VERIFIED`.

#### AI-2026-W47-DUNG-001 — API cấp/thu hồi quyền theo scope

- **Ngày:** `2026-11-16`; **task:** W47-01; **yêu cầu:** triển khai W47-01 theo kế hoạch W47.
- **Đã làm:** migration `d47a01b00001` thêm `granted_*`/`revoked_*` và unique index một assignment hiệu lực; `User.assignments` chỉ lấy assignment chưa thu hồi; `core/role_assignments.py`; API trọng tài theo giải và API ADMIN; capability `can_manage_referees`; contract [W47_ROLE_ASSIGNMENTS.md](./W47_ROLE_ASSIGNMENTS.md).
- **Kiểm tra:** SQLite toàn bộ 832 passed/90 skipped (807 kế thừa + 25 mới); PostgreSQL: file mới + migration 28 passed, migration W47 3 passed, hồi quy quyền/capability/race W45-W46/migration 130 passed. Race cấp trùng và thu hồi khi nhập kết quả để W47-07.
- **Sửa review DOANH (17/11):** đồng bộ `schema_postgres.sql` + migration bỏ UNIQUE cũ; luật trọng tài dùng chung cho API ADMIN; ma trận role–scope; no-store; chặn TEAM_MANAGER scope TEAM/ORGANIZATION; ghi giới hạn vào contract. SQLite 847 passed/91 skipped; PostgreSQL 105 passed.
- **PR:** [#101](https://github.com/Luong-dung/bt-csdl-web/pull/101) (merge `1f2daac`); **review:** DOANH approve; **trạng thái:** `VERIFIED`.

#### AI-2026-W46-DUNG-003 — Sửa review PR #89 trước merge

- **Ngày:** `2026-11-10`; **yêu cầu:** sửa nốt #89 rồi merge vào main.
- **Góp ý DOANH:** thêm audience để tách preview/access token; capability chỉ là hint nên UI cần giải thích input bị chặn; guard lifecycle thuộc W46-02; constraint kích thước có thể giữ để dễ đọc.
- **Đã sửa:** preview JWT bắt buộc `aud=bracket-preview` ở cả phát hành/verify. Bổ sung kiểm tra token thiếu/sai audience, dùng preview vào auth và dùng access token vào preview; cập nhật các test purpose/tournament/fingerprint để vẫn có audience đúng và kiểm tra đúng từng lỗi.
- **Bàn giao:** lý do chặn tạo bracket ghi rõ ở contract cho W46-03/-04/-05; guard sửa/xóa/hủy đã được triển khai ở PR #90, giữ dependency trước API tạo. Giữ constraint tập kích thước tường minh theo góp ý không chặn; không sửa migration đã được review.
- **Kiểm tra:** Local SQLite foundation/capability 115 passed; PostgreSQL foundation/migration/khóa 58 passed trên DB test riêng. CI [42822726943](https://github.com/Luong-dung/bt-csdl-web/actions/runs/42822726943) trên head sửa 2bdb29e đạt cả 3 job; PR #89 đã merge vào main tại 481cd69 ngày 10/11/2026 bằng merge commit. Không tự tạo approve thay reviewer; user đã yêu cầu sửa và merge PR này.
- **PR:** [#89](https://github.com/Luong-dung/bt-csdl-web/pull/89) (merge `481cd69`); **review:** DOANH approve; **trạng thái:** `VERIFIED`.

#### AI-2026-W46-DUNG-002 — Kết quả và chuyển winner nguyên tử

- **Người thực hiện/ngày:** DUNG, `2026-11-10`; **task:** [W46-02 / PR #90](https://github.com/Luong-dung/bt-csdl-web/pull/90); branch `feature/W46-02-bracket-results`, kế thừa `a8297a2` của PR #89 đã được DOANH approve nhưng chưa merge. PR W46-02 phụ thuộc #89, không merge vào nhánh nền rồi bỏ sót tích hợp main.
- **Yêu cầu:** tiếp tục công việc tuần; triển khai result/slot/audit và guard lifecycle theo contract W46.
- **Đã áp dụng:** dùng helper khóa giải→source/đích theo ID và recheck quyền; chốt kết quả, điền đúng slot và audit chung transaction; replay chỉ đọc/kiểm tra nhất quán, không tự sửa slot; bảo vệ PATCH/DELETE/CANCEL managed matches; chặn match thủ công vào stage bracket; guard COMPLETED giải và capability tương ứng; cấm đổi format sau tạo bracket. Không tự hoàn tất giải hoặc áp dụng legacy next_match_id như managed edge.
- **Kiểm chứng:** SQLite toàn bộ `python -m pytest -q -p no:cacheprovider`: **760 passed, 77 skipped**. PostgreSQL chạy `--postgres -m postgres` trên DB `_test` riêng với basetemp riêng trong workspace: **48 passed**, gồm **32 ca API + 6 race W46-02 mới**, 10 race W45 kế thừa. Không chạy lại toàn bộ PostgreSQL local; CI sẽ chạy đầy đủ.
- **Race mới:** hai bán kết cùng điền chung kết, hai kết quả cùng/khác nhau, result chung kết với hoàn tất giải, result với hủy giải, và thu hồi quyền trọng tài khi chờ lock. Dùng HTTP/connection độc lập, kiểm dữ liệu cuối và audit.
- **Frontend:** build đạt; toàn bộ Browser E2E kế thừa **28 passed trong 248,83 giây**, API/UI thật trên DB test riêng. JUnit local `frontend/e2e-artifacts/w46-02-retest.xml` (gitignore). Không tính 28 ca kế thừa là test W46-02 mới. Warning anyio deprecation/cache pytest hiện có không gây test fail; server test đã dừng.
- **Bàn giao:** DUC review W46-02. Chưa có API tạo/đọc bracket hoặc standings (W46-03/-04). Không tự merge PR; trạng thái `APPLIED`/task `REVIEW`. CI [42820359290](https://github.com/Luong-dung/bt-csdl-web/actions/runs/42820359290) trên d7de278 đã xanh cả 3 job; nhánh đã đồng bộ main sau #89, CI head mới sẽ tự chạy khi push.
- **Cập nhật:** [#90](https://github.com/Luong-dung/bt-csdl-web/pull/90) DUC approve, merge `1ec9cc1`; **trạng thái:** `VERIFIED`.

#### AI-2026-W46-DUNG-001 — Nền tảng bracket

- **Người thực hiện/ngày:** DUNG, `2026-11-09`; **task:** W46-01; branch `feature/W46-01-bracket-foundation`, [PR #89](https://github.com/Luong-dung/bt-csdl-web/pull/89), nền `8b0796f` sau PR #88.
- **Yêu cầu:** bắt đầu công việc tuần này theo kế hoạch đã merge; triển khai nền tảng trước các mutation phụ thuộc.
- **Đã áp dụng:** hai bảng metadata phân biệt managed bracket với legacy next_match_id; round/position/đích-slot có FK/CHECK; migration `c46a01b00001`; input strict 2–64 đội; cây loại trực tiếp; validate đội/roster/stage; preview token có fingerprint/hạn 15 phút; helper khóa giải→source/đích theo ID và đọc lại quyền; capability `can_create_bracket`; contract bàn giao.
- **Phạm vi chưa triển khai:** endpoint tạo/đọc bracket, standings và mutation chuyển winner/bảo vệ lifecycle thuộc W46-02/-03/-04. Không sửa dữ liệu nhánh đấu/standings lịch sử.
- **Kiểm tra có mục tiêu:** PostgreSQL foundation/migration/khóa: 55 passed, gồm hai ca thu hồi quyền khi đang chờ khóa bằng connection độc lập. Nhóm migration hồi quy W45/roster/stage ở lượt trước: 66 passed. Schema SQL tham chiếu thực thi thành công trong schema tạm, rollback sau kiểm tra. Mọi kiểm tra PostgreSQL dùng DB `_test` riêng, không dùng DB ứng dụng.
- **Kiểm tra toàn bộ:** SQLite toàn bộ: 728 passed/71 skipped (PostgreSQL-only); frontend build đạt; Browser E2E 28 passed trong 306,95 giây trên DB test riêng. Có warning deprecation anyio và hai warning quyền ghi cache pytest, không có test fail. PostgreSQL toàn bộ: 793 passed, 1 failed do tmp_path không truy cập được thư mục tạm Windows, 5 deselected; ca test_postgres_fixture_runs_new_head chạy lại với --basetemp mới trong workspace đã đạt (1 passed). Không sửa code vì lỗi môi trường; không ghi lượt local đầu là toàn bộ xanh. Nhóm W46-01 có mục tiêu đã đạt 55 ca. CI [42591351984](https://github.com/Luong-dung/bt-csdl-web/actions/runs/42591351984) trên code head bb3f4c9 đạt cả Backend tests, Frontend build và Browser E2E; commit bổ sung sau đó chỉ cập nhật tài liệu/bằng chứng. Báo cáo E2E local: frontend/e2e-artifacts/w46-retest.xml (gitignore).
- **Reviewer:** DOANH approve nền a8297a2; bản sửa audience theo góp ý được user yêu cầu merge sau CI. PR #89 đã merge main tại 481cd69; **trạng thái:** `VERIFIED`, task W46-01 `DONE`.

#### AI-2026-W45-DUNG-004 — Chạy lại giao diện W45 (2026-11-09)

- Theo yêu cầu chạy lại giao diện sau pull main `48ee19e`.
- **Phạm vi:** không đổi code ứng dụng; build frontend và toàn bộ Browser E2E với API/UI thật trên PostgreSQL riêng `esports_w45_20261109_150659_test` (migrate + seed), Chrome headless, API 8008/Vite 5178.
- **Kết quả:** `npm run build` đạt; `python -m pytest e2e -q --junitxml=e2e-artifacts/w45-retest.xml` từ frontend bằng Python venv backend: **28 passed, 2 cảnh báo cache trong 269,34 giây**. Cảnh báo quyền ghi cache không làm test thất bại. Không chạy thêm toàn bộ backend suite trong lượt này.
- **Hiển thị:** lưu ảnh desktop 1440px/mobile 390px; mobile không tràn ngang. Luồng match, kết quả sau reload, scope trọng tài, phân trang và stale response được bộ E2E xác nhận.
- **Bằng chứng:** `frontend/e2e-artifacts/w45-retest.xml`, `w45-desktop.png`, `w45-mobile.png` và log server (local, không đưa vào Git). Server test đã dừng; giữ database test riêng để tra cứu.
- **Trạng thái:** `VERIFIED` bằng build và Browser E2E local; không ghi là review PR mới hoặc demo thủ công.

#### AI-2026-W45-DUNG-003 — Bổ sung sửa review W45 (2026-11-05)

- **PR:** [#80](https://github.com/Luong-dung/bt-csdl-web/pull/80) (merge `9deab2f`), đồng bộ sang [#81](https://github.com/Luong-dung/bt-csdl-web/pull/81) (merge `97ea973`).
- Tiếp tục phần sửa đang dở: constraint winner không để NULL vượt CHECK; chuẩn hóa aware datetime về UTC và trả 422 khi tràn phạm vi; test xác nhận đúng constraint, không sửa dict tham số dùng chung; bỏ hằng không dùng, sửa docstring và contract thứ tự lỗi/đội nullable/kiểm tra đội trước bắt đầu/giới hạn đóng giải.
- Áp dụng đề xuất review: trọng tài thuộc roster hoặc membership ACTIVE của hai đội không được bắt đầu/ghi kết quả; quyền quản lý giải giữ policy hiện có. Contract đề xuất bắt đầu lại ONGOING trả 200 không audit, W45-03 cần triển khai/test.
- Kiểm tra #80: `python -m pytest -q` → 557 passed, 57 skipped; PostgreSQL `tests/test_match_foundation.py tests/test_match_migration.py --postgres -m postgres -q` → 39 passed trên database test tạm riêng, đã xóa sau chạy. Trạng thái `APPLIED`; chờ reviewer xác nhận và CI head mới.
- Đồng bộ #81 bằng merge nhánh nền tảng; thêm hai ca API xác nhận PLAYER/MANAGER có assignment REFEREE vẫn nhận 403, trận không đổi và không audit. SQLite foundation/migration/result/concurrency: 54 passed, 14 skipped; cùng bộ trên PostgreSQL: 68 passed, gồm 5 ca connection độc lập. Database test tạm đã xóa; chưa push do auto-review yêu cầu xác nhận đích GitHub.
- **Cập nhật:** #80 DOANH approve, #81 DUC approve, cả hai đã merge; **trạng thái:** `VERIFIED`.

#### AI-2026-W45-DUNG-002

- **Ngày:** `2026-11-05`
- **Task/PR:** W45-02 / `feature/W45-02-match-result` (dựa trên PR #80)
- **Nội dung đã nhờ AI:** Triển khai API ghi kết quả trận nguyên tử và audit
- **Kết quả áp dụng:** `PUT …/matches/{id}/result`: tỉ số strict ≥ 0, không hòa, server tính winner; khóa giải → trận, recheck quyền/giải/trận sau lock; gửi lặp cùng kết quả 200 không audit, khác kết quả 409; trận + audit một transaction, rollback khi lỗi. DTO `MatchRead` dùng chung cho W45-03
- **File/module ảnh hưởng:** `backend/routes/match_results.py`, `backend/modules/tournaments/match_schemas.py`, `backend/main.py`, `tests/test_match_result_api.py`, `tests/test_match_result_concurrency.py`, contract mục 5b
- **Kiểm tra của người thực hiện:** Bằng chứng local/run ban đầu xem bảng tuần và lịch sử PR. Đối chiếu 09/11: CI cuối [run 42157137643](https://github.com/Luong-dung/bt-csdl-web/actions/runs/42157137643) trên head `70c319d` đạt Backend tests, Frontend build, Browser E2E; DUC approve; [PR #81](https://github.com/Luong-dung/bt-csdl-web/pull/81) đã merge main. Không chạy lại local trong lần chốt.
- **Trạng thái:** `VERIFIED`

#### AI-2026-W45-DUNG-001

- **Ngày:** `2026-11-05`
- **Task/PR:** W45-01 + checker nền W45-04 / [PR #80](https://github.com/Luong-dung/bt-csdl-web/pull/80), `feature/W45-01-match-foundation`
- **Nội dung đã nhờ AI:** Pull main, kiểm tra tiến độ W45 rồi tự triển khai nền tảng match, không chờ họp chốt contract
- **Kết quả áp dụng:** Migration `b45a01c0ffee`: `scheduled_at`, CHECK status/round/tỉ số/đội khác nhau/winner thuộc trận/winner ⇔ COMPLETED, FK ghép stage–giải, index; dừng trước DDL nếu dữ liệu cũ sai. `core/matches.py`: khóa giải → trận, recheck quyền sau lock, checker trọng tài theo assignment TOURNAMENT, luật vòng đời, kiểm tra stage/đội, `to_utc`/`as_utc`, snapshot audit; contract đề xuất cho -02/-03/-05/-06
- **File/module ảnh hưởng:** Model/migration, `backend/core/matches.py`, `tests/test_match_foundation.py`, `tests/test_match_migration.py`, `database/schema_postgres.sql`, [contract](./W45_MATCH_FOUNDATION.md), kế hoạch W45
- **Kiểm tra của người thực hiện:** Bằng chứng local/run ban đầu xem bảng tuần và lịch sử PR. Đối chiếu 09/11: CI cuối [run 41896596239](https://github.com/Luong-dung/bt-csdl-web/actions/runs/41896596239) trên head `a49d98a` đạt Backend tests, Frontend build, Browser E2E; DOANH approve; [PR #80](https://github.com/Luong-dung/bt-csdl-web/pull/80) đã merge main. Không chạy lại local trong lần chốt.
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DUNG-009

- **Ngày:** `2026-11-01`
- **Task/PR:** Nghiệm thu kỹ thuật W44(2), [PR #74](https://github.com/Luong-dung/bt-csdl-web/pull/74), [#75](https://github.com/Luong-dung/bt-csdl-web/pull/75)
- **Nội dung đã nhờ AI:** Kéo code mới và kiểm tra lại toàn bộ backend/frontend, mở Chrome để thử giao diện thật
- **Kết quả áp dụng:** AI chạy suite hiện có trên code nền `92d979d`, tạo database test riêng, khởi động API/Vite, chạy Chrome headless và có cửa sổ, xem ảnh desktop/mobile; không sửa code ứng dụng hoặc thêm coverage nghiệp vụ
- **File/module ảnh hưởng:** `docs/weeks/2026-W44-2.md`; báo cáo/log/ảnh local trong `frontend/e2e-artifacts/` (gitignored)
- **Kiểm tra của người thực hiện:** AI thực thi: SQLite 525 passed/48 skipped (270,35 giây); PostgreSQL 570 passed/3 deselected (678,26 giây); frontend build đạt; Browser E2E headless 18 passed (183,76 giây), Chrome có cửa sổ 18 passed (164,81 giây). Kiểm tra đăng nhập organizer và ảnh desktop/mobile 390px không tràn ngang, không ghi nhận JavaScript exception. Hai DB/server của lượt full suite được dọn; lượt Chrome bổ sung dùng DB test khác. JUnit: `full-postgres.xml`, `full-browser.xml`, `visible-browser.xml`. Nhóm trưởng xem kết quả và xác nhận nghiệm thu; không nhận các lệnh AI chạy là test do thành viên tự chạy lại. Lượt bổ sung log chỉ kiểm tra tài liệu, không chạy lại suite
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DUNG-008

- **Ngày:** `2026-10-27`
- **Task/PR:** W44-2-02 / [PR #62](https://github.com/Luong-dung/bt-csdl-web/pull/62); `feature/W44-2-02-stages`
- **Nội dung đã nhờ AI:** Tiếp tục task tiếp theo của DUNG sau khi W44-2-01 đã nghiệm thu
- **Kết quả áp dụng:** Tái sử dụng stages, CRUD/list/detail/order theo scope và UPCOMING, can_manage_stages; migration unique/CHECK và FK RESTRICT cho match; sắp thứ tự nguyên tử qua vị trí dương trống, audit/rollback, no-op không log lặp; contract bàn giao UI
- **File/module ảnh hưởng:** Core policy, routes stage/capability, model/migration, SQL schema, test stage, đặc tả và [contract](./W44_2_STAGES.md)
- **Kiểm tra của người thực hiện:** SQLite 458 passed, 35 skipped; PostgreSQL full suite 490 passed, 3 deselected trên DB test riêng; thêm 70 test (62 API, 4 migration, 4 race connection độc lập); alembic upgrade head và frontend build đạt; kiểm tra diff/UTF-8/liên kết/bảng đạt. Chờ DOANH review/CI, chưa DONE
- **Trạng thái:** `APPLIED`

#### AI-2026-W44-DUNG-007

- **Ngày:** `2026-10-26`
- **Task/PR:** W44-2-01 / [PR #57](https://github.com/Luong-dung/bt-csdl-web/pull/57), xử lý review DOANH
- **Nội dung đã nhờ AI:** Sửa trường hợp đơn PENDING không thể hủy/từ chối sau khóa roster
- **Kết quả áp dụng:** Tách policy: tạo/APPROVED cần UPCOMING và chưa khóa; hủy/REJECTED chỉ cần UPCOMING, quyền và audit giữ nguyên, tập APPROVED không đổi; thêm can_approve_registrations, UI ẩn Duyệt/form tạo nhưng giữ Từ chối/Hủy; cập nhật contract và test
- **File/module ảnh hưởng:** Core/routes đăng ký và capability, test foundation, `frontend/src/App.tsx`, `frontend/e2e/test_tournaments.py`, đặc tả/contract
- **Kiểm tra của người thực hiện:** Test liên quan SQLite 191 passed; full SQLite 396 passed, 27 skipped; frontend build đạt; browser 9 passed (7 E2E thật và 2 ca UI giả lập capability khóa, backend khóa thật kiểm tra riêng). Hai ca quyền/audit sau khóa chạy lại SQLite và PostgreSQL đều 2 passed; kết quả PostgreSQL toàn suite ghi tại kế hoạch. Nghiệm thu 26/10: DOANH approve head dfb9345; CI [40347479342](https://github.com/Luong-dung/bt-csdl-web/actions/runs/40347479342) đạt cả 3 job; PR #57 merge f538524
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DUNG-006

- **Ngày:** `2026-10-26`
- **Task/PR:** W44-2-01; `feature/W44-2-01-roster-foundation`
- **Nội dung đã nhờ AI:** Kéo main mới nhất và triển khai nền tảng roster/contract khóa snapshot trước
- **Kết quả áp dụng:** Tái sử dụng roster, migration mới cho lock/unique/CHECK/index/FK RESTRICT, schema dùng chung, GET lock-state/capability, helper khóa không commit; nối khóa đội và recheck quyền vào membership writes; chặn thay đổi đăng ký khi roster khóa; bàn giao W44-2-03/04, chưa triển khai API chọn/khóa
- **File/module ảnh hưởng:** Model/migration/core/routes, test roster, SQL schema, đặc tả, [contract](./W44_2_ROSTER_FOUNDATION.md), kế hoạch W44(2)
- **Kiểm tra của người thực hiện:** SQLite 392 passed, 27 skipped; PostgreSQL 416 passed, 3 deselected; thêm 34 test (29 foundation, 3 migration, 2 cạnh tranh độc lập); migration nâng/hạ giữ dữ liệu, build đạt; E2E lần đầu 6 passed/1 setup timeout cũ, chạy lại 7 passed. Nghiệm thu 26/10: DOANH approve head dfb9345; CI [40347479342](https://github.com/Luong-dung/bt-csdl-web/actions/runs/40347479342) đạt cả 3 job; PR #57 merge f538524
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DUNG-005

- **Ngày:** `2026-10-23`
- **Task/PR:** W44-02 / [PR #41](https://github.com/Luong-dung/bt-csdl-web/pull/41), phối hợp [#40](https://github.com/Luong-dung/bt-csdl-web/pull/40)
- **Nội dung đã nhờ AI:** Dùng chung policy mở đăng ký giữa hint và mutation theo review W44-01
- **Kết quả áp dụng:** Tách registrations_open vào core/tournament_policy.py; cùng module trên hai nhánh độc lập để không lặp điều kiện UPCOMING
- **File/module ảnh hưởng:** Core policy/registrations và contract W44-02
- **Kiểm tra của người thực hiện:** AI chạy lại 55 registration decision tests đạt; logic nghiệp vụ tương đương trước khi tách; chờ CI/review trên commit mới
- **Trạng thái:** `APPLIED`

#### AI-2026-W44-DUNG-004

- **Ngày:** `2026-10-23`
- **Task/PR:** W44-01 / [PR #40](https://github.com/Luong-dung/bt-csdl-web/pull/40)
- **Nội dung đã nhờ AI:** Tiếp tục kiểm tra và xử lý review W44-01
- **Kết quả áp dụng:** Đưa managed vào router đội trước path động; middleware no-store cho thành công/lỗi/redirect; kiểu ID chung cho đội/giải/capability; giữ ADMIN shortcut, gộp query tồn tại/quyền, duyệt assignment một lần; policy mở đăng ký dùng chung với PR #41
- **File/module ảnh hưởng:** Main, middleware, validation/policy, routes đội/giải/capability, tests, contract
- **Kiểm tra của người thực hiện:** AI chạy 61 capability tests đạt trên SQLite/PostgreSQL; backend 234 passed, 1 skipped; test thứ tự router, cache lỗi, ID biên, query count và đối chiếu quyền ghi; chờ DOANH review lại
- **Trạng thái:** `APPLIED`

#### AI-2026-W44-DUNG-003

- **Ngày:** `2026-10-23`
- **Task/PR:** W44-02 / [PR #41](https://github.com/Luong-dung/bt-csdl-web/pull/41)
- **Nội dung đã nhờ AI:** Kiểm tra review mới của DOANH và xử lý yêu cầu sửa
- **Kết quả áp dụng:** Chặn đổi game khi có đơn; giữ lịch sử duyệt trong schema CANCELLED; dùng đồng hồ DB; helper chung kiểm tra quyền trước/sau lock; reconcile CHECK/unique/index; audit snapshot dữ liệu thật. Chưa mở luồng rút đơn đã duyệt
- **File/module ảnh hưởng:** Core/routes giải và đăng ký, model/migration, tests, contract W44-02
- **Kiểm tra của người thực hiện:** AI chạy lại backend 228 passed, 13 skipped; PostgreSQL marked suite 238 passed, 3 deselected; gồm test độc lập cho sai quyền không chờ khóa, thu hồi quyền/xóa tài khoản khi chờ, PATCH game cạnh tranh với duyệt và migration bảng cũ; chờ DOANH review lại
- **Trạng thái:** `APPLIED`

#### AI-2026-W44-DUNG-002

- **Ngày:** `2026-10-23`
- **Task/PR:** W44-02 / [#41](https://github.com/Luong-dung/bt-csdl-web/pull/41)
- **Nội dung đã nhờ AI:** Triển khai W44-01 và W44-02 trên hai nhánh, hai PR
- **Kết quả áp dụng:** Model/migration đăng ký tối thiểu, API xem đơn cho người quản lý giải và duyệt/từ chối, khóa giải trước đơn, audit cùng transaction; W44-03 tái sử dụng nền tảng cho gửi/hủy và đọc đơn của đội
- **File/module ảnh hưởng:** Model giải đấu, migration `1d9de90694b3`, `core/registrations.py`, `routes/registrations.py`, tests, [contract](W44_REGISTRATION_DECISIONS.md)
- **Kiểm tra của người thực hiện:** AI chạy backend 220 passed, 6 skipped; PostgreSQL 53 test mới/migration đạt, gồm connection độc lập kiểm tra cạnh tranh; chờ DOANH review
- **Trạng thái:** `APPLIED`

#### AI-2026-W44-DUNG-001

- **Ngày:** `2026-10-23`
- **Task/PR:** W44-01 / [#40](https://github.com/Luong-dung/bt-csdl-web/pull/40)
- **Nội dung đã nhờ AI:** Triển khai W44-01 và W44-02 trên hai nhánh, hai PR
- **Kết quả áp dụng:** API capability toàn cục/đội/giải, bộ chọn đội quản lý phân trang; dùng chung checker backend, chống cache quyền
- **File/module ảnh hưởng:** `middleware/auth.py`, `routes/capabilities.py`, `main.py`, `tests/test_capabilities.py`, [contract](W44_CAPABILITIES.md)
- **Kiểm tra của người thực hiện:** AI chạy backend 214 passed, 1 skipped; 41 test capability trên PostgreSQL đạt. Có test đối chiếu API ghi, scope, vòng đời, thu hồi quyền và đổi tài khoản; chờ DOANH review
- **Trạng thái:** `APPLIED`

#### AI-2026-W43-DUNG-002

- **Ngày:** `2026-10-21` (bổ sung nhật ký `2026-10-26`)
- **Task/PR:** W43-04 / [PR #33](https://github.com/Luong-dung/bt-csdl-web/pull/33), `feature/W43-04-tournament-audit`
- **Nội dung đã nhờ AI:** Hỗ trợ triển khai audit cho tạo/cập nhật/chuyển trạng thái giải và xử lý góp ý review
- **Kết quả áp dụng:** Thêm helper `record_audit`, tích hợp qua `commit_tournament`; ghi actor/action/resource, tournament_id, before/after cùng transaction; rollback cả dữ liệu và audit khi lỗi, request bị từ chối không tạo log thành công; bổ sung test và đặc tả audit
- **File/module ảnh hưởng:** `backend/core/audit.py`, `backend/routes/tournaments.py`, `backend/tests/test_tournament_audit.py`, `docs/PROJECT_SPECIFICATION.md`, `docs/weeks/2026-W43.md`
- **Kiểm tra của người thực hiện:** Theo bằng chứng PR #33 và W43: backend 173 passed, 1 skipped; audit PostgreSQL 5 passed; PostgreSQL migration/permissions/catalog/tournament/audit 141 passed. DOANH review, PR đã merge commit `842a34f`; W43-04 đã nghiệm thu. Lượt bổ sung nhật ký không chạy lại các test lịch sử
- **Trạng thái:** `VERIFIED`

#### AI-2026-W43-DUNG-001

- **Ngày:** `2026-10-18`
- **Task/PR:** W43-01 / `feature/W43-01-demo-seed`
- **Nội dung đã nhờ AI:** Triển khai script dữ liệu và tài khoản demo theo vai trò trên nhánh riêng
- **Kết quả áp dụng:** Thêm `seed_demo.py`: 6 user, tổ chức, đội VALORANT và 2 membership; mật khẩu lấy từ môi trường; chỉ nhận database demo/test riêng; tùy chọn migrate đúng đích; chạy lại không trùng, giữ mật khẩu/dữ liệu cũ, báo lỗi khi xung đột; hướng dẫn demo
- **File/module ảnh hưởng:** `backend/seed_demo.py`, `backend/tests/test_seed_demo.py`, `docs/DEMO_DATA.md`, README
- **Kiểm tra của người thực hiện:** AI chạy 16 test PostgreSQL trong schema tạm đạt; CLI migrate + seed hai lần trên database tạm đạt, lần hai thêm 0; xác nhận commit và dọn database tạm; test có đăng nhập JWT/quyền thật. Chưa có review DUC
- **Trạng thái:** `APPLIED`

#### AI-2026-W42-004

- **Ngày:** `2026-10-13`
- **Task/PR:** W42-02 / chưa mở PR
- **Nội dung đã nhờ AI:** Hoàn thiện kiểm tra role/scope, không commit; kiểm tra thêm PostgreSQL
- **Kết quả áp dụng:** Helper và kiểm tra quyền ghi catalog, tạo giải, quản lý đúng đội; xử lý subject JWT sai; fixture PostgreSQL tùy chọn `--postgres`
- **File/module ảnh hưởng:** Middleware auth, routes, tests, README, tài liệu W42
- **Kiểm tra của người thực hiện:** AI chạy SQLite: 58 test đạt; PostgreSQL: 55 test quyền/catalog đạt, 42 test quyền dùng JWT thật qua TestClient; hai migration + seed mỗi schema tạm, rollback và xác nhận schema biến mất. Chờ DOANH review
- **Trạng thái:** `APPLIED`

#### AI-2026-W42-002

- **Ngày:** `2026-10-11`
- **Task/PR:** W42-01 / PR #10
- **Nội dung đã nhờ AI:** Bổ sung seed tối thiểu cho role, publisher, game và khu vực
- **Kết quả áp dụng:** Script seed trong một transaction, chạy lại không trùng và giữ dữ liệu hiện có
- **File/module ảnh hưởng:** `backend/seed.py`, `backend/tests/test_seed.py`, README, tài liệu W42
- **Kiểm tra của người thực hiện:** 3 pytest đạt; cả hai migration + seed trên schema PostgreSQL tạm rỗng đạt; seed lần 2 thêm 0 bản ghi; rollback schema tạm
- **Trạng thái:** `VERIFIED`

#### AI-2026-W42-001

- **Ngày:** `2026-10-11`
- **Task/PR:** Reset platform
- **Nội dung đã nhờ AI:** Tái cấu trúc project theo đặc tả nền tảng quản lý giải đấu Esports
- **Kết quả áp dụng:** Đã áp dụng và đưa lên PR
- **File/module ảnh hưởng:** Backend, database, frontend, docs
- **Kiểm tra của người thực hiện:** Backend smoke test, Alembic check, frontend build
- **Trạng thái:** `VERIFIED`

### Nguyễn Quốc Doanh — `DOANH`

#### AI-2026-W48-DOANH-006

- **Ngày:** `2026-11-28`
- **Task/PR:** Review W48-06 / [PR #125](https://github.com/Luong-dung/bt-csdl-web/pull/125), `docs/W48-06-demo-script-slide`
- **Nội dung đã nhờ AI:** Review kịch bản demo và slide của DUONG, đối chiếu với seed và code
- **Kết quả áp dụng:** Request changes: Slide 4 liệt kê sai tên bảng so với `schema_postgres.sql`; thiếu `Remove-Item Env:DB_NAME` trước `--reset`; lời Cảnh 6 không khớp trạng thái sau Cảnh 3–4; nhãn UI/thời lượng chưa nhất quán. Re-review `3416e4c` → Approve; tự đính chính một góp ý sai (bảng `countries` có dữ liệu vì `seed_demo.py` gọi `seed_reference_data`)
- **File/module ảnh hưởng:** Không sửa code (chỉ review)
- **Kiểm tra của người thực hiện:** AI đối chiếu tài khoản/giải với `seed_demo_scenario.py`, 21 bảng với `schema_postgres.sql`, nhãn với `AdminDashboardSection.tsx`; CI 3/3 trên head cuối; DOANH approve, merge `e4c16f3`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W48-DOANH-005

- **Ngày:** `2026-11-28`
- **Task/PR:** W48-03 / [PR #122](https://github.com/Luong-dung/bt-csdl-web/pull/122), `feature/W48-03-readme-check`
- **Nội dung đã nhờ AI:** Dựng môi trường từ clone sạch `30f5f1b` chỉ theo README/docs, ghi lỗi và sửa tài liệu; sửa theo nghiệm thu DUONG
- **Kết quả áp dụng:** README: bảng phiên bản, tạo database trước `alembic upgrade head`, bắt buộc đổi `DB_PASSWORD`/`JWT_SECRET`, trỏ `seed_demo.py`, `npm ci`, trỏ E2E sang BROWSER_TESTING; BROWSER_TESTING: URL-encode mật khẩu trong `E2E_DATABASE_URL`, lệnh Python tạo DB E2E khi không có `psql`; sau nghiệm thu: tách thứ tự 4 bước backend, CORS, ghi 12 phát hiện vào báo cáo
- **File/module ảnh hưởng:** `README.md`, `docs/BROWSER_TESTING.md`, `backend/.env.example`, [báo cáo](./W48_README_CHECK.md)
- **Kiểm tra của người thực hiện:** Lần dựng: backend `/health` ~1,5 phút, build đạt, Browser E2E 46/46 (~8 phút), không có lỗi code. DUONG nghiệm thu từ clone sạch: E2E 46/46, toàn trình 7 phút 38 giây; CI [46105548153](https://github.com/Luong-dung/bt-csdl-web/actions/runs/46105548153) 3/3; approve `529403d`, merge `cae484d`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W48-DOANH-004

- **Ngày:** `2026-11-28`
- **Task/PR:** W48-04 (rà lỗi) / [PR #123](https://github.com/Luong-dung/bt-csdl-web/pull/123), `fix/W48-04-review-backlog`
- **Nội dung đã nhờ AI:** Rà góp ý review còn mở của PR backend #6–#111 và "giới hạn đã biết" W42–W47, sửa lỗi có test tái hiện trước
- **Kết quả áp dụng:** Sửa 3 lỗi: trọng tài sau đó có assignment TEAM_MANAGER của đội đang đấu vẫn bắt đầu/nhập kết quả trận của đội mình (`plays_in_match` theo quy tắc `plays_in_tournament`); PATCH giải với giá trị không đổi không ghi audit before = after, giải ONGOING gửi lại nguyên form không 409; 409 sau khóa đội hình nói đúng lý do. Để lại 3 mục có lý do
- **File/module ảnh hưởng:** `backend/core/matches.py`, `backend/core/registrations.py`, `backend/routes/tournaments.py`, `backend/tests/test_match_result_api.py`, `test_registration_decisions.py`, `test_tournament_api.py`, `docs/W47_ROLE_ASSIGNMENTS.md`, [danh sách](./W48_REVIEW_BACKLOG.md)
- **Kiểm tra của người thực hiện:** Mỗi lỗi có test fail trước khi sửa; AI chạy SQLite 956 passed/103 skipped, PostgreSQL các file sửa 289 passed, Ruff đạt; ghép thử với #121 không conflict. DUNG approve, merge `b61fd86`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W48-DOANH-003

- **Ngày:** `2026-11-28`
- **Task/PR:** W48-04 (b) / [PR #121](https://github.com/Luong-dung/bt-csdl-web/pull/121), `feature/W48-04b-tournament-standings`
- **Nội dung đã nhờ AI:** Làm phần (b) W48-04: bảng `tournament_standings` đang 0 dòng
- **Kết quả áp dụng:** Giải chuyển COMPLETED ghi bảng chốt cùng transaction + audit `TOURNAMENT_STANDINGS_FINALIZED`; `GET /bracket/standings` của giải COMPLETED đọc bảng (API/DTO không đổi, bảng rỗng/lệch thì tính lại); migration `h48a04b00002` backfill giải đã COMPLETED; tách `core/standings.py` dùng chung
- **File/module ảnh hưởng:** `backend/core/standings.py`, `backend/routes/brackets.py`, `backend/routes/tournaments.py`, `backend/modules/tournaments/bracket_schemas.py`, migration `h48a04b00002`, `backend/tests/test_tournament_standings.py`, [contract](./W48_TOURNAMENT_STANDINGS.md)
- **Kiểm tra của người thực hiện:** AI chạy SQLite 962 passed/104 skipped; PostgreSQL file liên quan 16 + 32 passed/1 skipped; Ruff đạt; DB demo `--reset` 21/21 bảng có dữ liệu, `W48 Demo Cup` 4 dòng hạng 1/2/3/3; xóa bảng → downgrade/upgrade → backfill đúng 4 dòng; lỗi audit rollback cả trạng thái và bảng. DUNG approve, merge `f41f5ed`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W48-DOANH-002

- **Ngày:** `2026-11-26`
- **Task/PR:** W48-04 (a) / [PR #120](https://github.com/Luong-dung/bt-csdl-web/pull/120), `feature/W48-04-role-permissions`
- **Nội dung đã nhờ AI:** Làm phần (a) W48-04: bảng `permissions` đang 0 dòng, quyền toàn cục viết cứng theo role
- **Kết quả áp dụng:** Bảng nối `role_permissions` (migration `g48a04b00001` + `schema_postgres.sql`); 5 quyền `CATALOG_MANAGE`, `ORGANIZATION_CREATE`, `TOURNAMENT_CREATE`, `AUDIT_LOG_VIEW_ALL`, `ROLE_ASSIGNMENT_MANAGE`; `has_permission`/`require_permission` thay `require_role` ở catalog, tạo tổ chức/giải, audit toàn cục, `/admin/role-assignments`, capability; seed chỉ ghi grant khi tạo quyền mới. Sửa review DUNG: test đếm bảng `== 21`, ghi SQL khôi phục grant ADMIN vào contract + OPERATIONS
- **File/module ảnh hưởng:** `backend/core/permissions.py`, `backend/middleware/auth.py`, `backend/modules/identity/models.py`, `backend/routes/{catalog,organizations,tournaments,audit_logs,admin_roles,capabilities}.py`, `backend/seed.py`, migration `g48a04b00001`, `database/schema_postgres.sql`, `backend/tests/test_role_permissions.py`, [contract](./W48_ROLE_PERMISSIONS.md), `docs/OPERATIONS.md`
- **Kiểm tra của người thực hiện:** AI chạy SQLite 944 passed/100 skipped + file mới 4 passed/1 skipped; PostgreSQL `--postgres -m postgres` 1043 passed, 6 deselected; nạp thử `schema_postgres.sql` (rollback) đạt; ma trận 6 role × 5 quyền khớp kiểm tra cũ. Sau sửa: PostgreSQL 8 passed, CI [46038927158](https://github.com/Luong-dung/bt-csdl-web/actions/runs/46038927158) 3/3; DUNG approve, merge `8f3c245`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W48-DOANH-001

- **Ngày:** `2026-11-26`
- **Task/PR:** Review W48-01 / [PR #115](https://github.com/Luong-dung/bt-csdl-web/pull/115), `feature/W48-01-demo-seed`
- **Nội dung đã nhờ AI:** Review seed demo đủ trạng thái giải của DUNG, chạy lại trên worktree sạch và re-review sau khi sửa
- **Kết quả áp dụng:** Lượt 1 (head `4b14b30`): góp ý đặt lịch trận qua `PATCH` để có audit `MATCH_UPDATED`, lỗi CLI một dòng, `GRANT USAGE` sau `--reset`, tách `run_seed()` để test CLI; re-review head `131a23a` → Approve; nit sau đó (lịch trận đã đấu không trước 00:00 ngày seed, test cố định `today`/`now`)
- **File/module ảnh hưởng:** Không sửa code (chỉ review)
- **Kiểm tra của người thực hiện:** AI chạy `test_seed_demo.py` + `test_seed_demo_scenario.py`: lượt 1 SQLite 20 passed, PostgreSQL 20 passed; lượt 2 SQLite 22 passed, PostgreSQL 21 passed/1 skipped; `seed_demo.py --reset` trên DB tạm chạy 2 lần liên tiếp đạt; Ruff đạt; CI 3/3. Merge `e6552fd`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W47-DOANH-005

- **Ngày:** `2026-11-21`
- **Task/PR:** Review W47-05 / [PR #108](https://github.com/Luong-dung/bt-csdl-web/pull/108), `feature/W47-05-UI-referees-management`
- **Nội dung đã nhờ AI:** Review PR UI quản lý trọng tài và API tìm ứng viên của DUONG, đối chiếu contract `W47_ROLE_ASSIGNMENTS.md`
- **Kết quả áp dụng:** [Request changes](https://github.com/Luong-dung/bt-csdl-web/pull/108#pullrequestreview-6003617509) trên head `2530c37`: lỗi chặn — cấp và thu hồi dùng chung `refereeMutationVersion`, bấm thu hồi khi đang cấp (hoặc ngược lại) làm request trước bỏ qua kết quả và không reset cờ in-flight/loading, nút cấp hoặc các nút thu hồi bị kẹt disabled đến khi đổi giải/đăng nhập lại; 5 góp ý không chặn: docs tuần chưa gắn link PR, số đếm tiêu đề gồm cả dòng đã thu hồi, ứng viên gồm user không cấp được, test `q=%%` dựa vào giải mã URL lỏng, guard `token !== startingToken` vô tác dụng
- **File/module ảnh hưởng:** Không sửa code (chỉ review)
- **Kiểm tra của người thực hiện:** AI chạy `tests/test_referee_assignments.py` trên head PR trong worktree tạm: SQLite 45 passed, PostgreSQL 45 passed; CI Frontend build + Browser E2E đạt (Backend tests đang chạy lúc review). Lỗi chặn xác định bằng đọc luồng code, chưa tái hiện bằng Playwright local (máy chưa cài Playwright). Review lại head `49625e2` sau khi DUONG sửa: tách `refereeGrantVersion`/`refereeRevokeVersion`, thêm E2E `test_referees_concurrent_grant_and_revoke_do_not_deadlock`, xử lý đủ 5 góp ý; CI [44880052673](https://github.com/Luong-dung/bt-csdl-web/actions/runs/44880052673) đạt 3 job (Browser E2E 42 passed, SQLite 936 passed/99 skipped, PostgreSQL 1029 passed) → [Approve](https://github.com/Luong-dung/bt-csdl-web/pull/108#pullrequestreview-6003868198) (ghi chú không chặn: nhãn `Đã là trọng tài` chỉ xét trang đang hiển thị)
- **Trạng thái:** `VERIFIED`

#### AI-2026-W47-DOANH-004

- **Ngày:** `2026-11-21`
- **Task/PR:** W47-03 / [PR #106](https://github.com/Luong-dung/bt-csdl-web/pull/106), W47-04 / [PR #107](https://github.com/Luong-dung/bt-csdl-web/pull/107)
- **Nội dung đã nhờ AI:** Làm tiếp sau khi DUNG approve cả hai PR: xử lý nit review, merge và đồng bộ
- **Kết quả áp dụng:** Sửa nit #107: `schema_postgres.sql` đổi `countries.country_code` và `competition_areas.country_code` từ `CHAR(2)` sang `VARCHAR(2)` cho khớp model `String(2)` và DB tạo qua Alembic (không đổi model/migration để tránh FK lệch kiểu trên DB đã nâng cấp); merge #106; đồng bộ main vào #107, gộp conflict `AI_WORK_LOG.md`, `W47_AUDIT_LOG.md` (bảng khóa ID gồm cả `team`/`organization` và `country`), kế hoạch tuần
- **File/module ảnh hưởng:** `database/schema_postgres.sql`, `docs/AI_WORK_LOG.md`, `docs/W47_AUDIT_LOG.md`, `docs/weeks/2026-W47.md`
- **Kiểm tra của người thực hiện:** AI nạp `schema_postgres.sql` vào schema PostgreSQL tạm (rollback): 2 cột `character varying(2)`, insert qua FK đạt. Trên bản gộp: `alembic heads` một head `f47a04b00001`; SQLite 931 passed/99 skipped; PostgreSQL `-m postgres` 1024 passed, 6 deselected. DOANH quyết định merge sau CI
- **Trạng thái:** `APPLIED`

#### AI-2026-W47-DOANH-003

- **Ngày:** `2026-11-21`
- **Task/PR:** W47-04 / [PR #107](https://github.com/Luong-dung/bt-csdl-web/pull/107), `feature/W47-04-country-delete-tournament`
- **Nội dung đã nhờ AI:** Làm tiếp task DOANH sau W47-03: country + liên kết khu vực (W03-02) và xóa giải (W05-01)
- **Kết quả áp dụng:** API `/catalog/countries` (công khai đọc, ADMIN tạo/đổi tên, mã ISO alpha-2 chuẩn hóa chữ hoa, audit `CATALOG_COUNTRY_*`); `competition_areas.country_code` FK RESTRICT qua migration `f47a04b00001`, lọc khu vực theo quốc gia; seed 8 quốc gia và liên kết khu vực chỉ khi đang NULL; `DELETE /tournaments/{id}` chỉ cho giải UPCOMING chưa khóa roster, không có đơn (kể cả đã hủy)/roster/stage/trận/bracket/BXH/lịch sử phân quyền, còn lại 409, kiểm tra sau khóa giải, audit `TOURNAMENT_DELETED`; capability `can_delete`
- **File/module ảnh hưởng:** `backend/routes/catalog.py`, `backend/routes/tournaments.py`, `backend/core/tournaments.py`, `backend/routes/capabilities.py`, `backend/modules/catalog/models.py`, `backend/seed.py`, migration `f47a04b00001`, `database/schema_postgres.sql`, `backend/tests/test_countries.py`, `test_tournament_delete*.py`, `test_area_country_migration.py`, `test_seed.py`, [contract](./W47_COUNTRY_TOURNAMENT_DELETE.md)
- **Kiểm tra của người thực hiện:** AI chạy SQLite 895 passed, 96 skipped; PostgreSQL `--postgres -m postgres` 985 passed, 6 deselected (các file mới 32 passed); 28 ca mới + 1 ca seed. Bỏ khóa giải trong xóa thì 2 ca cạnh tranh fail. DUNG approve 21/11; sửa nit và đồng bộ main ở `AI-2026-W47-DOANH-004`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W47-DOANH-002

- **Ngày:** `2026-11-21`
- **Task/PR:** W47-03 / [PR #106](https://github.com/Luong-dung/bt-csdl-web/pull/106), `feature/W47-03-team-update`
- **Nội dung đã nhờ AI:** Làm task tiếp theo của DOANH: hoàn thiện cập nhật đội/tổ chức (W04-01) theo kế hoạch W47
- **Kết quả áp dụng:** `PATCH /teams/{id}` sửa tên/tag/logo/game/tổ chức theo quyền quản lý đội, kiểm tra lại quyền sau khóa đội; chặn đổi game/tổ chức 409 khi còn đơn PENDING/APPROVED ở giải UPCOMING/ONGOING, chặn đổi game khi từng thi đấu với roster khóa; chuyển tổ chức cần quyền cả hai phía; API tổ chức (list/chi tiết công khai, ADMIN tạo, ADMIN/quản lý scope ORGANIZATION đổi tên); audit `TEAM_UPDATED`/`ORGANIZATION_*` theo chuẩn W47-02; capability `can_update`/`editable_fields`, `can_create_organization`; tạo đăng ký nay khóa giải → đội để tuần tự hóa với đổi game
- **File/module ảnh hưởng:** `backend/routes/team.py`, `backend/routes/organizations.py` (mới), `backend/routes/registrations.py`, `backend/routes/capabilities.py`, `backend/middleware/auth.py`, `backend/core/audit.py`, `backend/main.py`, `backend/tests/test_team_update*.py`, `backend/tests/test_capabilities.py`, [contract](./W47_TEAM_UPDATE.md), contract W47-02, kế hoạch W47
- **Kiểm tra của người thực hiện:** AI chạy SQLite 906 passed, 95 skipped; PostgreSQL `--postgres -m postgres` 996 passed, 5 deselected; thêm 39 ca (36 API, 3 cạnh tranh connection độc lập). Bỏ khóa đội trong tạo đăng ký thì test cạnh tranh fail. Chờ DUNG review  DUNG approve 21/11, merge main `0eaca91`, CI main đạt
- **Trạng thái:** `VERIFIED`

#### AI-2026-W47-DOANH-001

- **Ngày:** `2026-11-17`
- **Task/PR:** Review W47-01 / [PR #101](https://github.com/Luong-dung/bt-csdl-web/pull/101), `feature/W47-01-referee-assignments`
- **Nội dung đã nhờ AI:** Review PR API cấp/thu hồi quyền theo scope của DUNG, đối chiếu checker `middleware/auth.py`, `core/matches.py`, `core/tournaments.py` và contract `W47_ROLE_ASSIGNMENTS.md`
- **Kết quả áp dụng:** [Request changes](https://github.com/Luong-dung/bt-csdl-web/pull/101#pullrequestreview-5941101774) trên head `953f2a2`: (1) `database/schema_postgres.sql` chưa có 4 cột `granted_*`/`revoked_*` và còn UNIQUE cũ, nên DB cài bằng file này lỗi khi load `User.assignments`, cấp lại sau thu hồi trả 409; (2) API ADMIN cấp REFEREE scope TOURNAMENT bỏ qua kiểm tra giải đóng và người đang thi đấu. Thêm 6 góp ý không chặn: ma trận role–scope, `no-store` cho 2 danh sách quyền, xung đột lợi ích chiều ngược, chủ đội không phải thành viên, thu hồi ADMIN chéo không khóa, commit không dấu
- **File/module ảnh hưởng:** Không sửa code (chỉ review)
- **Kiểm tra của người thực hiện:** AI chạy trên head PR: SQLite toàn bộ 832 passed, 90 skipped; PostgreSQL `test_referee_assignments`/`test_role_assignment_migration`/`test_permissions`/`test_capabilities` 144 passed; CI đạt 3 job. Review lại head `e22285b` sau khi DUNG sửa 2 lỗi chặn + góp ý 3–6: SQLite toàn bộ 847 passed, 91 skipped; PostgreSQL 4 file trên 160 passed; CI đạt 3 job → [Approve](https://github.com/Luong-dung/bt-csdl-web/pull/101#pullrequestreview-5941936874) (ghi chú không chặn: ma trận role–scope chỉ áp khi cấp mới)
- **Trạng thái:** `VERIFIED`

#### AI-2026-W46-DOANH-007

- **Ngày:** `2026-11-14`
- **Task/PR:** Review W46-05 / [PR #94](https://github.com/Luong-dung/bt-csdl-web/pull/94), `feature/W46-05-bracket-create-ui`
- **Nội dung đã nhờ AI:** Review PR UI tạo bracket của DUONG hai lượt, đối chiếu contract W46-03 (`routes/brackets.py`, foundation mục 5/8)
- **Kết quả áp dụng:** Lượt 1 (head `9c3e1a7`) request changes: 403/409 chưa tải lại capability nên builder vẫn hiện sau khi đã có bracket hoặc mất quyền; lúc tải trang đầu `/teams` UI báo nhầm "Chưa có đội nào"; bảng tuần/worklog/tên PR chưa cập nhật; thêm 6 góp ý không chặn (stage đã có trận, updater không thuần, `teamNameMap` trong vòng lặp, retry không xóa lỗi, giờ hết hạn preview, test 403/hết hạn/double submit). Lượt 2 (head `bfec502`) approve: kiểm tra lại luồng tải lại có guard version/session, luồng login/logout không làm kẹt spinner, ca E2E 409 mới; còn góp ý không chặn: đổi tên PR/commit cho đúng convention, bổ sung bằng chứng CI head mới, stage trống mặc định chọn trước khi có số trận, builder nháy spinner khi mutation khác tải lại đội
- **File/module ảnh hưởng:** Không sửa code (chỉ review)
- **Kiểm tra của người thực hiện:** Đọc diff và code trên head; CI [43604407624](https://github.com/Luong-dung/bt-csdl-web/actions/runs/43604407624) trên `bfec502` đạt 3 job (Backend tests, Frontend build, Browser E2E)
- **Trạng thái:** `VERIFIED`

#### AI-2026-W46-DOANH-006

- **Ngày:** `2026-11-13`
- **Task/PR:** Sửa review W46-04 / [PR #93](https://github.com/Luong-dung/bt-csdl-web/pull/93), `feature/W46-04-bracket-read`
- **Nội dung đã nhờ AI:** Xử lý 2 mục chặn và 2 góp ý không chặn của DUNG trên PR #93 sau khi #92 merge
- **Kết quả áp dụng:** (1) CI [43260755983](https://github.com/Luong-dung/bt-csdl-web/actions/runs/43260755983) trên `c4bfa3a` (base đã sang `main`) đạt 3 job; (2) bảng kết quả đưa đội chưa bị loại lên đầu theo số trận thắng giảm dần, sau đó đội đã bị loại theo rank, đồng hạng theo `team_order` (`standing_order`); (3) `derive_standings` bỏ qua và ghi log dòng có winner không thuộc hai đội/đội ngoài `team_order`, không đoán đội thua; (4) test giải COMPLETED vẫn `FINAL` và bảng không đổi, giải hủy giữa chừng giữ hạng đội đã bị loại, thứ tự sau tứ kết/bán kết, unit test dòng hỏng. Ghi contract mục 9
- **File/module ảnh hưởng:** `backend/routes/brackets.py`, `backend/tests/test_bracket_read.py`, `docs/W46_BRACKET_FOUNDATION.md`
- **Kiểm tra của người thực hiện:** AI chạy SQLite toàn bộ 802 passed, 79 skipped; PostgreSQL foundation/create/concurrency/read/results 127 passed trên DB `_test` tạm (đã xóa). CI [43265528937](https://github.com/Luong-dung/bt-csdl-web/actions/runs/43265528937) trên `626b76f` đạt 3 job; DUNG approve, PR #93 đã merge main
- **Trạng thái:** `VERIFIED`

#### AI-2026-W46-DOANH-005

- **Ngày:** `2026-11-12`
- **Task/PR:** Góp ý không chặn từ re-review [PR #92](https://github.com/Luong-dung/bt-csdl-web/pull/92), sửa trên `feature/W46-04-bracket-read` / [PR #93](https://github.com/Luong-dung/bt-csdl-web/pull/93)
- **Nội dung đã nhờ AI:** DUNG approve lại #92 và nêu 2 góp ý nhỏ; sửa ở nhánh W46-04 để không làm mất approve/CI của #92
- **Kết quả áp dụng:** `issue_preview_token`/`verify_preview_token` bắt buộc `user_id`, JWT bắt buộc claim `sub` (không route nào quên truyền mà vẫn chạy); test W46-01 truyền user id; ma trận token thêm `missing_sub`/`wrong_sub` và kiểm payload gốc hợp lệ trước khi đổi; sửa comment sai trong test replay ONGOING
- **File/module ảnh hưởng:** `backend/core/brackets.py`, `backend/tests/test_bracket_foundation.py`, `backend/tests/test_bracket_create.py`, `docs/W46_BRACKET_FOUNDATION.md`
- **Kiểm tra của người thực hiện:** AI chạy SQLite foundation/create/read 90 passed; PostgreSQL foundation/create/concurrency/read 92 passed trên DB `_test` tạm (đã xóa). Chờ #92 merge để CI chạy trên #93 và DUNG review
- **Trạng thái:** `APPLIED`

#### AI-2026-W46-DOANH-004

- **Ngày:** `2026-11-12`
- **Task/PR:** Sửa review W46-03 / [PR #92](https://github.com/Luong-dung/bt-csdl-web/pull/92)
- **Nội dung đã nhờ AI:** Xử lý 4 góp ý của DUNG trên PR #92 trước khi merge
- **Kết quả áp dụng:** (1) preview token thêm `sub`, create bắt buộc cùng người preview (409 nếu khác, kể cả ADMIN); (2) test replay sau khi giải ONGOING và đã có kết quả trả 200 với trạng thái hiện tại, không ghi/audit; (3) `round_count` tính từ số đội; (4) flush metadata theo vòng thay vì từng node. Ghi bổ sung contract mục 8
- **File/module ảnh hưởng:** `backend/core/brackets.py`, `backend/routes/brackets.py`, `backend/tests/test_bracket_create.py`, `docs/W46_BRACKET_FOUNDATION.md`
- **Kiểm tra của người thực hiện:** AI chạy SQLite `test_bracket_create` + `test_bracket_foundation` 79 passed; PostgreSQL toàn bộ test bracket 125 passed trên DB `_test` tạm. DUNG re-review approve (chạy lại SQLite toàn bộ 790 passed, 79 skipped); CI [43246039404](https://github.com/Luong-dung/bt-csdl-web/actions/runs/43246039404) trên head `49a1d5d` đạt cả 3 job
- **Trạng thái:** `VERIFIED`

#### AI-2026-W46-DOANH-003

- **Ngày:** `2026-11-12`
- **Task/PR:** W46-04 / [PR #93](https://github.com/Luong-dung/bt-csdl-web/pull/93), `feature/W46-04-bracket-read` (xếp chồng trên PR #92 W46-03)
- **Nội dung đã nhờ AI:** Làm tiếp task W46-04 ngay sau W46-03: GET bracket công khai và bảng kết quả dẫn xuất
- **Kết quả áp dụng:** `GET /bracket` công khai trả `BracketRead` đủ tối đa 63 node, trạng thái trận từ một SELECT; `GET /bracket/standings` đọc trạng thái giải + kết quả trong một SELECT, chỉ tính trận managed COMPLETED, hạng `2^(R−r)+1`, vô địch 1, chưa loại `null`, sắp NULL cuối/đồng hạng theo team_order, status PROVISIONAL/FINAL/CANCELLED, phân trang 1–100 + `X-Total-Count`; không dùng `tournament_standings`
- **File/module ảnh hưởng:** `backend/routes/brackets.py`, `backend/modules/tournaments/bracket_schemas.py`, `backend/tests/test_bracket_read.py`, [contract mục 9](W46_BRACKET_FOUNDATION.md)
- **Kiểm tra của người thực hiện:** AI chạy test W46-03/-04 SQLite 32 passed; SQLite toàn bộ 797 passed, 79 skipped; PostgreSQL toàn bộ 870 passed, 1 error do timeout kết nối PostgreSQL local (máy ngủ giữa lượt chạy), chạy lại `test_permissions`/`test_bracket_read`/`test_bracket_create` 87 passed; DB `_test` tạm đã xóa. Chờ CI và DUNG review
- **Trạng thái:** `APPLIED`

#### AI-2026-W46-DOANH-002

- **Ngày:** `2026-11-12`
- **Task/PR:** W46-03 / [PR #92](https://github.com/Luong-dung/bt-csdl-web/pull/92), `feature/W46-03-bracket-create`
- **Nội dung đã nhờ AI:** Làm task tiếp theo của DOANH: preview và tạo bracket theo contract W46-01, dựa trên guard W46-02 đã merge
- **Kết quả áp dụng:** `POST /bracket/preview` chỉ đọc, kiểm 404→403→409 đã có bracket→validate live, trả plan + `teams` + token 15 phút; `POST /bracket` khóa giải, kiểm lại quyền sau chờ, replay cùng input trả 200 không ghi (bỏ qua token), khác input 409; validate live + verify token theo fingerprint rồi ghi header + N−1 trận + metadata + audit `BRACKET_CREATED` trong một transaction, lỗi rollback toàn bộ; `next_match_id` giữ NULL; `Cache-Control: private, no-store` cho POST preview/tạo kể cả lỗi; DTO `BracketRead` dùng lại cho W46-04
- **File/module ảnh hưởng:** `backend/routes/brackets.py`, `backend/modules/tournaments/bracket_schemas.py`, `backend/middleware/capabilities.py`, `backend/main.py`, `backend/tests/test_bracket_create.py`, `backend/tests/test_bracket_create_concurrency.py`, [contract mục 8](W46_BRACKET_FOUNDATION.md)
- **Kiểm tra của người thực hiện:** AI chạy SQLite toàn bộ 788 passed, 79 skipped; PostgreSQL nhóm bracket/capability 184 passed (gồm 2 race tạo/tạo connection độc lập) trên DB `_test` tạm; PostgreSQL toàn bộ `--postgres -m postgres` 862 passed, 5 deselected (lần đầu chạy song song với SQLite có 5 lỗi setup thoáng qua, chạy lại riêng đạt sạch; DB tạm đã xóa). CI [43157906469](https://github.com/Luong-dung/bt-csdl-web/actions/runs/43157906469) trên head `00c2d49` đạt cả 3 job. DUNG approve, sau khi sửa góp ý thì approve lại trên `49a1d5d`; CI [43246039404](https://github.com/Luong-dung/bt-csdl-web/actions/runs/43246039404) trên head `49a1d5d` đạt cả 3 job
- **Trạng thái:** `VERIFIED`

#### AI-2026-W46-DOANH-001

- **Ngày:** `2026-11-11`
- **Task/PR:** Review W46-02 / [PR #90](https://github.com/Luong-dung/bt-csdl-web/pull/90); sửa tiếp ở [PR #91](https://github.com/Luong-dung/bt-csdl-web/pull/91), `fix/W46-02-review-followups`
- **Nội dung đã nhờ AI:** Review PR #90 (đã merge, DUC approve) trên `origin/main`, sau đó sửa các góp ý không chặn
- **Kết quả áp dụng:** AI đối chiếu thứ tự khóa, chuyển winner, replay, guard PATCH/DELETE/CANCEL, điều kiện hoàn tất giải và capability: không thấy lỗi dữ liệu hoặc quyền. Sửa: route đọc metadata bracket một lần rồi truyền vào `advance_bracket_winner`; `update_tournament` báo lỗi vòng đời giải trước lỗi đổi format; thêm test COMPLETED/CANCELLED. Ghi chú cho W46-03: trận bracket phải giữ `next_match_id = NULL`, nếu không `has_bracket_link` sẽ chặn sửa lịch
- **File/module ảnh hưởng:** `backend/core/brackets.py`, `backend/routes/match_results.py`, `backend/routes/tournaments.py`, `backend/tests/test_bracket_results.py`
- **Kiểm tra của người thực hiện:** AI chạy SQLite 765 passed, 77 skipped; PostgreSQL `--postgres -m postgres` 837 passed; `git diff --check` đạt. Chờ CI và DUC review #91
- **Trạng thái:** `APPLIED`

#### AI-2026-W45-DOANH-001

- **Ngày:** `2026-11-05`
- **Task/PR:** W45-03, W45-04 / [PR #82](https://github.com/Luong-dung/bt-csdl-web/pull/82), `feature/W45-03-match-lifecycle` (dựa trên W45-02); review lại [PR #80](https://github.com/Luong-dung/bt-csdl-web/pull/80)
- **Nội dung đã nhờ AI:** Xác định việc tiếp theo, đối chiếu bản sửa PR #80, rồi triển khai W45-03 và phần còn lại của W45-04
- **Kết quả áp dụng:** API danh sách/chi tiết công khai, tạo/sửa/xóa trận PENDING, bắt đầu/hủy idempotent, capability trận và `can_manage_matches`; DTO đọc theo lô cho trang danh sách; 409 vòng đời đứng trước 422 liên kết (lệch mục 5, ghi ở mục 5c)
- **File/module ảnh hưởng:** `backend/routes/matches.py`, `backend/tests/test_match_api.py`, `backend/core/matches.py`, `backend/modules/tournaments/match_schemas.py`, `backend/routes/capabilities.py`, `backend/middleware/capabilities.py`, `backend/main.py`, [contract mục 5c](./W45_MATCH_FOUNDATION.md), đặc tả
- **Kiểm tra của người thực hiện:** Bằng chứng local/run ban đầu xem bảng tuần và lịch sử PR. Đối chiếu 09/11: CI cuối [run 42221987889](https://github.com/Luong-dung/bt-csdl-web/actions/runs/42221987889) trên head `d3684d8` đạt Backend tests, Frontend build, Browser E2E; DUNG approve; [PR #83](https://github.com/Luong-dung/bt-csdl-web/pull/83) đã merge main. Không chạy lại local trong lần chốt.
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DOANH-008

- **Ngày:** `2026-10-30`
- **Task/PR:** W44-2-05 / [PR #66](https://github.com/Luong-dung/bt-csdl-web/pull/66)
- **Nội dung đã nhờ AI:** Review lần 4 PR #66 của DUONG trên `56768ec`
- **Kết quả áp dụng:** AI đối chiếu diff `d8564e0..56768ec` và diff với `main`: góp ý lần 3 đã xử lý; phát hiện commit `26396a1` xóa 3 file `bài gk/` từ #65 (chặn); nêu góp ý không chặn (nút Thử lại mất trạng thái roster, E2E 5b chưa đúng ca, bằng chứng docs). Soạn nội dung request changes, DOANH tự đăng. Sau đó DOANH quyết định không khôi phục file và approve `56768ec`
- **File/module ảnh hưởng:** `docs/weeks/2026-W44-2.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** DOANH kiểm tra bằng `git diff`, `gh pr checks 66`; không chạy build/E2E local
- **Trạng thái:** `APPLIED`

#### AI-2026-W44-DOANH-007

- **Ngày:** `2026-10-29`
- **Task/PR:** W44-2-05 / [PR #66](https://github.com/Luong-dung/bt-csdl-web/pull/66), W44-2-04 / [PR #64](https://github.com/Luong-dung/bt-csdl-web/pull/64)
- **Nội dung đã nhờ AI:** Review lần 3 PR #66 của DUONG và cập nhật trạng thái sau khi PR #64 merge
- **Kết quả áp dụng:** AI đối chiếu diff `3938be8..d8564e0`: hai lỗi chặn đã sửa; nêu góp ý không chặn (capability cũ trong `loadApprovedTeams`, `finally` khóa bỏ guard version, thiếu E2E) và điều kiện quy trình; theo yêu cầu DOANH đăng review dạng comment. Cập nhật kế hoạch W44(2): #64 DUC approve, merge `4787f93`; W44-2-05 chuyển `REVIEW`
- **File/module ảnh hưởng:** `docs/weeks/2026-W44-2.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** DOANH chọn loại review trước khi đăng; kiểm tra bằng `gh pr view`/`gh run list` và đọc diff; không chạy build/E2E local
- **Trạng thái:** `APPLIED`

#### AI-2026-W44-DOANH-006

- **Ngày:** `2026-10-29`
- **Task/PR:** W44-2-03 / [PR #63](https://github.com/Luong-dung/bt-csdl-web/pull/63), W44-2-04 / [PR #64](https://github.com/Luong-dung/bt-csdl-web/pull/64)
- **Nội dung đã nhờ AI:** Xác định công việc tiếp theo của DOANH sau khi PR #63 merge, cập nhật bằng chứng
- **Kết quả áp dụng:** AI đối chiếu PR/CI: #63 đã merge `9430a2a`, CI PR và main đạt; #64 còn base nhánh W44-2-03 nên CI PR không tự chạy, chỉ còn 2 commit riêng so với main. Cập nhật trạng thái/bằng chứng kế hoạch W44(2) và nhật ký; theo yêu cầu DOANH, AI đổi base #64 sang `main`, push và comment nhờ DUC review/DUNG chốt W44-2-03; sửa bằng chứng W44-2-02 (DOANH đã approve `39db95a`, merge `14532d9`)
- **File/module ảnh hưởng:** `docs/weeks/2026-W44-2.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** Kiểm tra bằng `gh pr view`/`gh run list` và `git log origin/main..HEAD`; chỉ thay tài liệu, không chạy lại test
- **Trạng thái:** `APPLIED`

#### AI-2026-W44-DOANH-005

- **Ngày:** `2026-10-27`
- **Task/PR:** W44-2-04 / [PR #64](https://github.com/Luong-dung/bt-csdl-web/pull/64), `feature/W44-2-04-roster-lock`
- **Nội dung đã nhờ AI:** Xử lý góp ý review PR #63 rồi triển khai tiếp W44-2-04 theo contract W44-2-01
- **Kết quả áp dụng:** POST khóa roster idempotent theo thứ tự khóa chung; kiểm tra đội APPROVED/game/membership ACTIVE/vai trò/PLAYER, chụp display_name, đồng hồ DB sau khóa, audit cùng commit; UPCOMING → ONGOING yêu cầu khóa và kiểm tra lại PLAYER; capability ẩn ONGOING khi chưa khóa; sửa test cũ chuyển trạng thái theo hành vi mới
- **File/module ảnh hưởng:** `backend/routes/rosters.py`, `backend/routes/tournaments.py`, `backend/routes/capabilities.py`, `backend/core/rosters.py`, `backend/tests/test_roster_lock*.py` và 5 file test cũ, [contract](./W44_2_ROSTER_FOUNDATION.md), đặc tả, kế hoạch W44(2)
- **Kiểm tra của người thực hiện:** AI chạy SQLite 524 passed, 48 skipped; PostgreSQL 569 passed, 3 deselected trên database test riêng; thêm 33 test (25 API/lifecycle, 8 connection độc lập). [CI thủ công 40489476755](https://github.com/Luong-dung/bt-csdl-web/actions/runs/40489476755) đạt 3 job trên `db786f9`; sau khi đổi base sang `main`, [CI 40813726365](https://github.com/Luong-dung/bt-csdl-web/actions/runs/40813726365) đạt 3 job trên `9e0488e`. DUC approve, PR #64 merge vào `main` (`4787f93`), [CI main 40826619403](https://github.com/Luong-dung/bt-csdl-web/actions/runs/40826619403) đạt
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DOANH-004

- **Ngày:** `2026-10-27`
- **Task/PR:** W44-2-03 / [PR #63](https://github.com/Luong-dung/bt-csdl-web/pull/63), `feature/W44-2-03-roster-api`
- **Nội dung đã nhờ AI:** Review PR #61/#59/#62 của DUNG, sau đó triển khai task W44-2-03 theo contract W44-2-01
- **Kết quả áp dụng:** PUT thay roster nháp nguyên tử theo thứ tự khóa giải → đội → membership → roster; chỉ membership ACTIVE PLAYER/SUBSTITUTE đúng vai trò; cập nhật tại chỗ, no-op không audit, audit cùng commit; GET xác thực tùy chọn: nháp theo quyền, sau khóa công khai trường tối thiểu; no-store
- **File/module ảnh hưởng:** `backend/routes/rosters.py`, `backend/middleware/auth.py`, `backend/middleware/capabilities.py`, `backend/tests/test_roster_api*.py`, [contract](./W44_2_ROSTER_FOUNDATION.md), đặc tả, kế hoạch W44(2)
- **Kiểm tra của người thực hiện:** AI chạy SQLite 499 passed, 38 skipped; PostgreSQL 534 passed, 3 deselected trên database test riêng; thêm 46 test (41 API, 5 connection độc lập; 2 ca cạnh tranh chuyển đội bổ sung theo review DUNG, PostgreSQL 5 passed). DUNG approve head f2845f7 và 4d2f773; [CI 40486007322](https://github.com/Luong-dung/bt-csdl-web/actions/runs/40486007322) đạt 3 job trên 4d2f773; PR #63 merge vào `main` (`9430a2a`), [CI main 40541601900](https://github.com/Luong-dung/bt-csdl-web/actions/runs/40541601900) đạt
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DOANH-003

- **Ngày:** `2026-10-23`
- **Task/PR:** W44-04 / [PR #43](https://github.com/Luong-dung/bt-csdl-web/pull/43)
- **Nội dung đã nhờ AI:** Triển khai phần còn lại của W44-04: lọc/phân trang danh sách giải và danh sách đội được nhận
- **Kết quả áp dụng:** Lọc `status`, `offset`/`limit` (mặc định 50, tối đa 100), header `X-Total-Count` và CORS expose; `GET /tournaments/{id}/teams` công khai chỉ APPROVED, chỉ trường công khai của đội
- **File/module ảnh hưởng:** `routes/tournaments.py`, `main.py`, `tests/test_tournament_listing.py`, [contract](W44_TOURNAMENT_LISTING.md)
- **Kiểm tra của người thực hiện:** AI chạy backend 321 passed, 14 skipped; PostgreSQL marked suite 332 passed, 3 deselected
- **Trạng thái:** `APPLIED`

#### AI-2026-W44-DOANH-002

- **Ngày:** `2026-10-23`
- **Task/PR:** W44-03 / [PR #42](https://github.com/Luong-dung/bt-csdl-web/pull/42)
- **Nội dung đã nhờ AI:** Triển khai API gửi/hủy đơn và đọc đơn của đội trên nền W44-02
- **Kết quả áp dụng:** `POST` tạo đơn, `POST .../cancel`, GET lọc theo đội đang quản lý; tách `lock_tournament_as` dùng chung với `get_managed_tournament`; audit cùng transaction
- **File/module ảnh hưởng:** `core/tournaments.py`, `routes/registrations.py`, `tests/test_team_registrations.py`, `tests/test_team_registration_concurrency.py`, [contract](W44_TEAM_REGISTRATIONS.md)
- **Kiểm tra của người thực hiện:** AI chạy backend 330 passed, 22 skipped; PostgreSQL marked suite 349 passed, 3 deselected; cố ý bỏ kiểm tra quyền lần hai thì test thu hồi quyền khi chờ fail
- **Trạng thái:** `APPLIED`

#### AI-2026-W44-DOANH-001

- **Ngày:** `2026-10-23`
- **Task/PR:** Review W44-01 / [PR #40](https://github.com/Luong-dung/bt-csdl-web/pull/40), W44-02 / [PR #41](https://github.com/Luong-dung/bt-csdl-web/pull/41)
- **Nội dung đã nhờ AI:** Review hai PR W44 của DUNG, kiểm tra lại sau khi sửa
- **Kết quả áp dụng:** Request changes #40 (thứ tự route `/teams/managed`, no-store cho response lỗi, kiểu ID chung, ADMIN shortcut, query thừa); kiểm tra 7/7 điểm #40 và 8/8 điểm #41 đã sửa rồi approve cả hai
- **File/module ảnh hưởng:** Không sửa code; review trên GitHub
- **Kiểm tra của người thực hiện:** AI chạy backend tại head mỗi PR (234 passed / 228 passed) và trên bản gộp hai PR (289 passed); DOANH đọc diff và quyết định approve
- **Trạng thái:** `APPLIED`

#### AI-2026-W43-DOANH-004

- **Ngày:** `2026-10-22`
- **Task/PR:** Review W43-08 / [PR #38](https://github.com/Luong-dung/bt-csdl-web/pull/38)
- **Nội dung đã nhờ AI:** Review PR của DUC hai lượt và đăng comment inline
- **Kết quả áp dụng:** Chỉ ra `--postgres` mới chạy PostgreSQL cho một phần test (auth/team vẫn SQLite) nhưng README và bằng chứng W43 ghi là toàn bộ suite; `DEMO_DATA.md` mô tả sai quyền `demo_viewer`; không tự push vào nhánh của DUC để giữ phân công. DOANH approve sau commit `faacc0a`
- **File/module ảnh hưởng:** Không sửa code; review [5616199618](https://github.com/Luong-dung/bt-csdl-web/pull/38#pullrequestreview-5616199618), [5616908513](https://github.com/Luong-dung/bt-csdl-web/pull/38#pullrequestreview-5616908513)
- **Kiểm tra của người thực hiện:** AI chạy `tests/test_tournament_audit.py` trên SQLite và `--postgres` đạt; đối chiếu fixture từng file test để xác định file nào thật sự đọc cờ `--postgres`; approve dựa trên [CI run #39903912288](https://github.com/Luong-dung/bt-csdl-web/actions/runs/39903912288)
- **Trạng thái:** `APPLIED`

#### AI-2026-W43-DOANH-003

- **Ngày:** `2026-10-21`
- **Task/PR:** Review W43-04 / [PR #33](https://github.com/Luong-dung/bt-csdl-web/pull/33), W43-05 / [PR #34](https://github.com/Luong-dung/bt-csdl-web/pull/34)
- **Nội dung đã nhờ AI:** Review PR của DUNG và DUONG, kiểm tra lại sau mỗi lần sửa
- **Kết quả áp dụng:** #33: Request changes vì mục Audit chèn sai vị trí trong đặc tả, approve sau commit `2a3e1ef`; #34: hai lần Request changes (reset form sau `await` làm thêm thành viên báo lỗi, nút quản lý hiện cho mọi user, mất hiển thị vị trí, `tsconfig.tsbuildinfo` bị commit, sai nhánh/link trong tài liệu W43), approve sau commit `cb56ad2`
- **File/module ảnh hưởng:** Không sửa code; review trên GitHub
- **Kiểm tra của người thực hiện:** AI chạy backend tại head #33 (173 passed, 1 skipped; PostgreSQL 141 passed) và đối chiếu API `team.py` với UI #34; CI đạt trên commit cuối mỗi PR; DOANH quyết định trạng thái review
- **Trạng thái:** `APPLIED`

#### AI-2026-W43-DOANH-002

- **Ngày:** `2026-10-21`
- **Task/PR:** W43-03 / [PR #32](https://github.com/Luong-dung/bt-csdl-web/pull/32), docs [PR #31](https://github.com/Luong-dung/bt-csdl-web/pull/31)
- **Nội dung đã nhờ AI:** Đề xuất bảng trạng thái và quyền sửa giải; DOANH chấp nhận đề xuất, nhờ triển khai W43-03 và sửa lỗi quyền DUNG phát hiện
- **Kết quả áp dụng:** `PATCH /tournaments/{id}` (ONGOING chỉ sửa tên/mô tả/ngày kết thúc; COMPLETED/CANCELLED trả 409), `POST /tournaments/{id}/status` theo bảng chuyển trạng thái; cột `created_by`, CHECK trạng thái/ngày qua migration `20261021_1200`; sửa lỗi giải không có người tạo vẫn cho ORGANIZER được gán sửa: từ chối ngay sau kiểm tra ADMIN
- **File/module ảnh hưởng:** `backend/routes/tournaments.py`, `backend/middleware/auth.py`, model/migration giải đấu, `backend/tests/test_tournament_api.py`, `backend/tests/test_permissions.py`, `docs/PROJECT_SPECIFICATION.md`
- **Kiểm tra của người thực hiện:** AI chạy `pytest -q` 168 passed, 1 skipped; PostgreSQL migration/permissions/catalog/tournament 136 passed; hạ migration về `20261011_2000` rồi nâng lại trên schema tạm đạt; test tái hiện đúng tình huống lỗi quyền; DUNG approve bản sửa, merge `aa7d4ac`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W43-DOANH-001

- **Ngày:** `2026-10-20`
- **Task/PR:** W43-02 / [PR #30](https://github.com/Luong-dung/bt-csdl-web/pull/30)
- **Nội dung đã nhờ AI:** Xác định task tiếp theo của DOANH, mở PR docs W43-01 (#29), triển khai W43-02 rồi xử lý review của DUNG
- **Kết quả áp dụng:** Validation tạo giải trả 422: chặn trường lạ (kể cả `status`/`tournament_id`), tên rỗng, thể thức ngoài `SINGLE_ELIM`/`DOUBLE_ELIM`/`ROUND_ROBIN`, ngày sai định dạng hoặc kết thúc trước bắt đầu, mô tả quá 2000 ký tự; game/khu vực không tồn tại trả 4xx thay vì 500; theo review thêm test giải đấu vào bước PostgreSQL của CI; gỡ conflict docs với #29
- **File/module ảnh hưởng:** `backend/routes/tournaments.py`, `backend/tests/test_tournament_api.py`, `.github/workflows/ci.yml`, `docs/weeks/2026-W43.md`, `docs/TEAM_WORK_PLAN.md`
- **Kiểm tra của người thực hiện:** AI chạy `pytest -q` 119 passed, 1 skipped; PostgreSQL tournament/permissions/catalog 86 passed, sau sửa CI 87 passed; CI backend/frontend đạt; DUNG approve, merge `4a748ac`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W42-006

- **Ngày:** `2026-10-17`
- **Task/PR:** Review PR #18 (W42-06); cập nhật trạng thái W42-02/04/05/06
- **Nội dung đã nhờ AI:** Kiểm tra PR #18 đã ổn chưa và vì sao không merge được; cập nhật trạng thái các task đã merge sang `DONE`
- **Kết quả áp dụng:** AI đối chiếu diff PR #18 với API `teams`/`catalog` trên `main`: đã sửa đủ 3 điểm review, kiểu dữ liệu khớp backend; chỉ ra merge bị chặn do review Request changes còn hiệu lực và ruleset `main` cần 1 approve. DOANH approve và merge PR #18 trên giao diện GitHub. AI cập nhật bảng phân công và bằng chứng W42 từ thông tin PR #13–#18
- **File/module ảnh hưởng:** `docs/weeks/2026-W42.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** DOANH tự xem diff và approve PR #18; AI không chạy lại build/test của PR #18 (dùng bằng chứng trong mô tả PR)
- **Trạng thái:** `APPLIED`

#### AI-2026-W42-005

- **Ngày:** `2026-10-15`
- **Task/PR:** Review PR #14; W42-04 lên `main`
- **Nội dung đã nhờ AI:** Review PR #14 (chạy test, đối chiếu với W42-04); đưa code W42-04 (PR #13 merge nhầm vào `feature/W42-catalog-api`) lên `main` và gỡ conflict với PR #14
- **Kết quả áp dụng:** Review Request changes trên PR #14; gộp kiểm tra quyền quản lý đội vào `ensure_team_manager` trong `middleware/auth.py`, dùng chung cho thêm/đổi vị trí/kết thúc thành viên; thêm test quyền theo TEAM/ORGANIZATION cho đổi vị trí và kết thúc
- **File/module ảnh hưởng:** `backend/middleware/auth.py`, `backend/routes/team.py`, `backend/tests/test_permissions.py`, `backend/tests/test_team_api.py`, tài liệu W42
- **Kiểm tra của người thực hiện:** `pytest -q`: 71 passed (SQLite)
- **Trạng thái:** `APPLIED`

#### AI-2026-W42-004

- **Ngày:** `2026-10-13`
- **Task/PR:** W42-04 / PR #13
- **Nội dung đã nhờ AI:** Hoàn thiện nghiệp vụ tạo đội và quản lý membership, kèm kiểm tra quyền quản lý đội
- **Kết quả áp dụng:** Thêm/đổi vị trí/kết thúc thành viên; chỉ `MANAGER` của đội hoặc `ADMIN`; một membership `ACTIVE` mỗi người; giữ ít nhất một quản lý; audit log; sửa partial index cho SQLite
- **File/module ảnh hưởng:** `backend/routes/team.py`, `backend/modules/teams/models.py`, `backend/tests/test_team_api.py`, README, tài liệu W42
- **Kiểm tra của người thực hiện:** `pytest -q`: 26 passed; test phát hiện lỗi 500 khi thêm lại thành viên cùng ngày và đã sửa; cố ý gỡ từng kiểm tra thì test fail
- **Trạng thái:** `VERIFIED`

#### AI-2026-W42-003

- **Ngày:** `2026-10-13`
- **Task/PR:** W42-03 / PR #12
- **Nội dung đã nhờ AI:** Hoàn thiện API catalog: CRUD/list + validation cho publisher, game, competition area
- **Kết quả áp dụng:** Schema Pydantic, kiểm tra trùng/khóa ngoại/vòng lặp khu vực cha, chặn xóa bản ghi đang được dùng; ghi cần JWT
- **File/module ảnh hưởng:** `backend/routes/catalog.py`, `backend/tests/test_catalog_api.py`, README, tài liệu W42
- **Kiểm tra của người thực hiện:** `pytest -q`: 16 passed; cố ý gỡ kiểm tra vòng lặp và kiểm tra giải đấu thì test tương ứng fail
- **Trạng thái:** `VERIFIED`

### Nguyễn Tùng Dương — `DUONG`

#### AI-2026-W48-DUONG-002

- **Ngày:** `2026-11-28`
- **Task/PR:** [W48-06 / PR #125](https://github.com/Luong-dung/bt-csdl-web/pull/125), `docs/W48-06-demo-script-slide`
- **Nội dung đã nhờ AI:** Chuyển W48-05 sang `DONE`, hoàn thiện kịch bản demo & slide W48-06 (`W10-03`) kèm tập dượt thực tế trên dữ liệu W48-01; sửa toàn bộ góp ý review của DOANH trên PR #125
- **Kết quả áp dụng:** Tạo `docs/DEMO_SCRIPT.md` hướng dẫn chuẩn bị DB riêng + reset 1 lệnh `seed_demo.py --reset` (không ghi mật khẩu trong tài liệu), dọn `$env:DB_NAME` / `$env:VITE_API_URL`, chi tiết 6 cảnh demo đầy đủ luồng nghiệp vụ, phương án dự phòng và bảng đo tập dượt thực tế. Tạo `docs/DEMO_SLIDES.md` gồm 12 slide Marp/Markdown có sơ đồ kiến trúc & luồng nghiệp vụ Mermaid cùng ghi chú thuyết trình. Cập nhật `docs/weeks/2026-W48.md` (`W48-05` → `DONE`, `W48-06` → `REVIEW`) và `docs/AI_WORK_LOG.md`. Sau review của DOANH trên PR #125 (`37c1d86`): sửa Slide 4 khớp đúng 21/21 bảng trong `database/schema_postgres.sql` (`competition_areas`, `stages`, `tournament_brackets`, bỏ `roster_locks`/`tournament_roster_members`, bổ sung `countries` do `seed_reference_data` nạp 8 dòng qua `seed_demo.py`); bổ sung `Remove-Item Env:DB_NAME` vào Bước 3 và Mục 4 dự phòng để `--reset` không bị chặn; chỉnh lời thuyết minh Cảnh 6 khớp trạng thái `Đơn chờ duyệt: 0` / `Trận chờ kết quả: 0` sau Cảnh 3–4 (kèm mẹo mở `#admin-dashboard` trước Cảnh 3–4 nếu muốn minh họa `Mở giải →`); chuẩn hóa nhãn nút UI (`Đội hình ▼`, `🔒 Khóa đội hình giải đấu`, `Bắt đầu`), đồng bộ thời lượng (~2m slide + ~7m 45s UI ≈ 10 phút) và ghi rõ `16.78s`/`27.18s` là số đo từ script Playwright tạm không commit
- **File/module ảnh hưởng:** `docs/DEMO_SCRIPT.md`, `docs/DEMO_SLIDES.md`, `docs/weeks/2026-W48.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** Tập dượt thực tế trên PostgreSQL tạm `esports_w4806_demo` bằng script Playwright tạm (`seed_demo.py --reset` `6.39s`, 6 cảnh UI `16.78s`, tổng toàn trình `27.18s`, 0 lỗi; DB tạm đã xóa); kiểm tra `schema_postgres.sql` khớp 21/21 bảng và `seed.py` nạp `countries`; `git diff --check` và `ruff check backend` đạt sạch
- **Trạng thái:** `APPLIED`

#### AI-2026-W48-DUONG-001

- **Ngày:** `2026-11-28`
- **Task/PR:** [W48-05 / PR #124](https://github.com/Luong-dung/bt-csdl-web/pull/124), `feature/W48-05-admin-dashboard`
- **Nội dung đã nhờ AI:** Đọc yêu cầu W48-05 trong `2026-W48.md` và `README.md`, triển khai trang Dashboard Quản trị ADMIN theo capability kèm mục quản lý Phân quyền hệ thống (`#admin-roles`), API tổng hợp chỉ đọc và bộ kiểm thử backend + Browser E2E; xử lý góp ý review P1 của DUC
- **Kết quả áp dụng:** Bổ sung `backend/routes/admin_dashboard.py` gồm `GET /api/v1/admin/capabilities` (đọc 4 quyền quản trị từ `role_permissions`, giữ nguyên không đổi `/api/v1/auth/capabilities`), `GET /api/v1/admin/dashboard` (chỉ đọc, 0 dòng audit, không lộ email/mật khẩu/token, `Cache-Control: private, no-store`, tổng hợp user theo vai trò, đội, tổ chức, phân quyền hiệu lực, đơn đăng ký `PENDING`, giải đấu theo 4 trạng thái và danh sách trận chờ kết quả ưu tiên `ONGOING` → `PENDING` đủ đội ở các giải chưa đóng) và `GET /api/v1/admin/users/search` (yêu cầu `ROLE_ASSIGNMENT_MANAGE`, tìm `username`/`real_name` tối thiểu 2 ký tự, thoát `\`, `%`, `_`, không tìm/trả `email`) cùng 5 ca kiểm thử trong `backend/tests/test_admin_dashboard.py`. Tạo `frontend/src/AdminDashboardSection.tsx` tích hợp vào `App.tsx` và `styles.css`: hiển thị 4 thẻ KPI, bộ lọc nhanh giải đấu theo trạng thái, danh sách trận chờ kết quả có nút `Mở giải →`, thanh lối tắt và menu tài khoản tới `#catalog`/`#admin-roles`/`#audit-logs` bật/tắt theo từng capability, cùng khu vực `#admin-roles` (`GET/POST/DELETE /api/v1/admin/role-assignments`) tìm user, cấp/thu hồi quyền theo scope, lọc phạm vi, xem lịch sử thu hồi; xử lý đầy đủ loading/rỗng/`500`+`Thử lại` xóa dữ liệu cũ/`401` đăng xuất/`403` thu hồi quyền giữa phiên/chống double-submit/anti-stale khi đăng xuất và responsive `390px` không tràn ngang; viết 2 ca Browser E2E trong `frontend/e2e/test_admin_dashboard_ui.py`. Sau review P1 của DUC trên PR #124: đồng bộ schema `AdminDashboardPendingMatch` và phần render trong `AdminDashboardSection.tsx` dùng `team1_name` / `team2_name` / `tournament_status` khớp `PendingMatchItemRead` của backend (loại bỏ `AdminDashboardMatchTeam` và `stage_id` dư), đồng thời bổ sung assertion kiểm tra tên đội thật và không hiển thị `TBD vs TBD` trong `frontend/e2e/test_admin_dashboard_ui.py`
- **File/module ảnh hưởng:** `backend/routes/admin_dashboard.py`, `backend/main.py`, `backend/tests/test_admin_dashboard.py`, `frontend/src/AdminDashboardSection.tsx`, `frontend/src/App.tsx`, `frontend/src/styles.css`, `frontend/e2e/test_admin_dashboard_ui.py`, `docs/weeks/2026-W48.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** Trước review fix: SQLite `981 passed, 104 skipped`; PostgreSQL `13 passed`; E2E `19/19 passed`. Sau review fix P1 (`6d87982`): `npm --prefix frontend run build` (`tsc -b && vite build`), `ruff check --select E,F,W`, `git diff --check`, `frontend/e2e/test_admin_dashboard_ui.py` (`2/2 passed`); CI [46148221213](https://github.com/Luong-dung/bt-csdl-web/actions/runs/46148221213) đạt 3/3 jobs (`Backend tests`, `Frontend build`, `Browser E2E`); DUC approve và merge vào `main` tại `2f5a336`, W48-05 `DONE`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W47-DUONG-002

- **Ngày:** `2026-11-21`
- **Task/PR:** [W47-06 / PR #110](https://github.com/Luong-dung/bt-csdl-web/pull/110), `feature/W47-06-Audit-Log-UI-and-Team-Editing`
- **Nội dung đã nhờ AI:** Cập nhật W47-05 sang `DONE`, triển khai W47-06 (UI nhật ký audit ADMIN & theo giải, UI sửa đội/tổ chức theo capability, nút xóa giải và bộ Browser E2E) và xử lý 3 điểm review P2 của DUC
- **Kết quả áp dụng:** Tạo component `frontend/src/AuditLogSection.tsx` hỗ trợ 2 chế độ: nhật ký toàn hệ thống (`GET /api/v1/admin/audit-logs` theo `globalCapabilities.can_view_audit`) và nhật ký theo giải (`GET /api/v1/tournaments/{id}/audit-logs` theo `tournamentCapabilities.can_view_audit`), gồm bộ lọc (`resource`, `action`, `actor_id`, `resource_id`, `tournament_id`, `since`/`until` có múi giờ offset), phân trang ổn định theo `X-Total-Count` (10 bản ghi/trang), bảng so sánh `before`/`after` dễ đọc nổi bật trường đổi, xử lý log cũ không có details, loading/empty/error/retry, `401`/`403`/`422` giữ bộ lọc và anti-stale guard (`requestVersion`, `scopeKeyRef`). Bổ sung form sửa hồ sơ đội (`PATCH /api/v1/teams/{id}`) gửi partial diff theo `can_update`/`editable_fields`, hiển thị gợi ý khóa `game_id`/`organization_id` khi có đăng ký đang mở, giữ nguyên input và tải lại capability khi gặp `403`/`409`; bổ sung khu vực quản lý Tổ chức Esports (`GET/POST/PATCH /api/v1/organizations`, `/capabilities`) tạo/xem/đổi tên theo quyền; bổ sung nút `Xóa giải đấu` (`DELETE /api/v1/tournaments/{id}`) theo `tournamentCapabilities.can_delete` kèm xử lý `409` tải lại capability và hiển thị lý do; tách các version/in-flight refs riêng chống double-submit và response cũ khi đổi đội/tổ chức/giải/phiên; CSS responsive `390px` không tràn ngang; viết 3 ca Browser E2E mới trong `frontend/e2e/test_audit_and_team_edit_ui.py`. Sau review DUC trên `0cb9db8`: chỉ cập nhật `appliedFilters`/`page` sau khi tải thành công và xóa danh sách log cũ + tổng số khi request/validation lỗi (giữ nguyên `draftFilters` và thêm `lastRequestedRef` cho nút Thử lại); trong `handleUpdateTeam` nhánh `403`/`409` tải lại đồng thời capability + `GET /teams/{tid}` để đưa các trường vừa bị khóa về giá trị đã lưu trong khi giữ nguyên các trường còn chỉnh được; bổ sung E2E xác nhận 422 không hiện log cũ và 409 khóa `game_id`/`organization_id` hoàn nguyên đúng
- **File/module ảnh hưởng:** `frontend/src/AuditLogSection.tsx`, `frontend/src/App.tsx`, `frontend/src/styles.css`, `frontend/e2e/test_audit_and_team_edit_ui.py`, `docs/weeks/2026-W47.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** Trên head `0cb9db8`: CI [44884807425](https://github.com/Luong-dung/bt-csdl-web/actions/runs/44884807425) đạt 3/3 job (Backend tests, Frontend build, Browser E2E 45/45 passed), hồi quy cục bộ 29/29 passed. Sau sửa review DUC: `npm --prefix frontend run build` (`tsc -b && vite build`) đạt (771ms); `py_compile` + `pytest frontend/e2e --collect-only -q` đạt (45 collected); Browser E2E cục bộ (`test_audit_and_team_edit_ui.py`, `test_teams.py`, `test_referees_ui.py`): 9/9 passed (41.32s); `git diff --check` đạt; PR #110 đã merge vào main tại `956bf11`; chưa tìm thấy CI trên head cuối `93e0d85`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W47-DUONG-001

- **Ngày:** `2026-11-21`
- **Task/PR:** [W47-05 / PR #108](https://github.com/Luong-dung/bt-csdl-web/pull/108), `feature/W47-05-UI-referees-management`
- **Nội dung đã nhờ AI:** Đọc `2026-W47.md` và `W47_ROLE_ASSIGNMENTS.md`, triển khai UI quản lý trọng tài của giải (W47-05), endpoint tìm ứng viên không lộ email, bộ kiểm thử Browser E2E + backend và xử lý góp ý review của DOANH
- **Kết quả áp dụng:** Bổ sung `GET /api/v1/tournaments/{id}/referees/candidates` (chỉ quản lý giải/ADMIN, tìm theo `username`/`real_name`, không tìm/không trả `email`, thoát `%`/`_`, tối thiểu 2 ký tự, `Cache-Control: private, no-store`) cùng 5 test trong `backend/tests/test_referee_assignments.py` và cập nhật `docs/W47_ROLE_ASSIGNMENTS.md`; bổ sung mục `Quản lý Trọng tài` trên trang chi tiết giải trong `frontend/src/App.tsx` & `frontend/src/styles.css` theo `can_manage`/`can_manage_referees` (ẩn với user không có quyền, khi giải `COMPLETED`/`CANCELLED` ẩn form cấp nhưng vẫn giữ danh sách và nút thu hồi); hỗ trợ bật/tắt lịch sử đã thu hồi (`include_revoked`), phân trang `X-Total-Count`, tìm người dùng không lộ email, chọn ứng viên hoặc nhập `user_id`, loading (`refereesLoaded` tránh nháy rỗng)/empty/error/retry, xử lý `401` (`handleAuthExpired`), `403`/`404`/`409`/`422` giữ nguyên input và tải lại capability/danh sách, `409` khi thu hồi coi là đã xong và làm mới danh sách, khóa double-submit đồng bộ qua `useRef` + `disabled`, guard chống response cũ khi đổi giải/đăng xuất và CSS responsive `390px` không tràn ngang. Sau review DOANH trên `2530c37`: tách `refereeGrantVersion`/`refereeRevokeVersion` chống kẹt nút khi cấp và thu hồi song song, bổ sung E2E `test_referees_concurrent_grant_and_revoke_do_not_deadlock`, làm rõ tiêu đề số phân quyền khi bật lịch sử thu hồi, gắn nhãn `Bạn`/`Đã là trọng tài` ở danh sách ứng viên, dùng `params={'q': '%%'}`/`params={'q': '__'}` trong test wildcard và bỏ điều kiện closure thừa `token !== startingToken`
- **File/module ảnh hưởng:** `backend/routes/referees.py`, `backend/tests/test_referee_assignments.py`, `frontend/src/App.tsx`, `frontend/src/styles.css`, `frontend/e2e/test_referees_ui.py`, `docs/W47_ROLE_ASSIGNMENTS.md`, `docs/weeks/2026-W47.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** `npm --prefix frontend run build` (`tsc -b && vite build`) đạt (695ms); `py_compile` + `pytest frontend/e2e --collect-only -q` đạt (42 collected); backend SQLite `test_referee_assignments.py`: 45 passed (toàn bộ suite trên `2530c37`: 936 passed, 99 skipped); Browser E2E local `test_referees_ui.py`: 4/4 passed; CI [44880052673](https://github.com/Luong-dung/bt-csdl-web/actions/runs/44880052673) trên head `49625e2` đạt cả 3 job (Backend tests, Frontend build, Browser E2E); DOANH approve và PR #108 đã merge vào `main` tại `ceff919` ngày 21/11
- **Trạng thái:** `VERIFIED`

#### AI-2026-W46-DUONG-003

- **Ngày:** `2026-11-14`
- **Task/PR:** W46-06 / `feature/W46-06-bracket-ui`
- **Nội dung đã nhờ AI:** Cập nhật W46-05 thành `DONE` và triển khai W46-06 (UI bracket và bảng kết quả loại trực tiếp) kèm Browser E2E tests
- **Kết quả áp dụng:** Tích hợp sơ đồ nhánh đấu `GET /tournaments/{id}/bracket` hiển thị đầy đủ các vòng (`round_index`), vị trí (`position`), trạng thái trận, giờ địa phương, tỉ số/đội thắng, nhãn `TBD (Chưa xác định)` cho slot trống và thông tin trận đích (`next_round`, `next_position`, `next_slot`, `next_match_id`); gộp `matchCapabilitiesMap` và gắn thao tác `Bắt đầu` (chặn trận `TBD`), `Nhập kết quả`, `Đổi lịch` trực tiếp trên từng node bracket theo capability, tách `editingSource`/`scoringSource` để không mở trùng form giữa bracket và match list; tự động tải lại bracket + bảng hạng + danh sách trận + capabilities sau khi tạo bracket/bắt đầu/nhập kết quả/đổi lịch/chuyển trạng thái giải và khi gặp `403`/`409`; tích hợp bảng xếp hạng `GET /tournaments/{id}/bracket/standings` phân biệt rõ `PROVISIONAL` (`Tạm thời`), `FINAL` (`Chính thức`) và `CANCELLED` (`Đã hủy`), hiển thị `rank=null` là `Đang thi đấu` (không hiển thị 0), `#1 (Vô địch)`, `#2 (Á quân)` và `Đồng hạng #3/#5`; chống stale response (`bracketViewVersion`, `bracketStandingsVersion`, `tournamentViewVersion`, `sessionVersion`); CSS cuộn ngang có giới hạn `.bracket-tree-scroll` không tràn trang ở `390px`; bổ sung `frontend/e2e/test_bracket_view_ui.py`
- **File/module ảnh hưởng:** `frontend/src/App.tsx`, `frontend/src/styles.css`, `frontend/e2e/test_bracket_create_ui.py`, `frontend/e2e/test_bracket_view_ui.py`, `docs/weeks/2026-W46.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** `py_compile` + `pytest frontend/e2e --collect-only -q` đạt (34 tests collected); `npm --prefix frontend run build` (`tsc -b && vite build`) đạt; `git diff --check` đạt
- **Trạng thái:** `APPLIED`

#### AI-2026-W46-DUONG-002

- **Ngày:** `2026-11-14`
- **Task/PR:** [W46-05 / PR #94](https://github.com/Luong-dung/bt-csdl-web/pull/94), `feature/W46-05-bracket-create-ui`
- **Nội dung đã nhờ AI:** Xử lý góp ý review của DOANH cho W46-05 trên PR #94
- **Kết quả áp dụng:** (1) Khi `handlePreviewBracket` hoặc `handleCreateBracket` gặp `403`/`409` thì tải lại `loadTournamentCapabilities` (riêng `409` tải lại thêm `loadTournamentMatches`/`loadTournamentStages`), giữ nguyên banner lỗi và input, ẩn builder và hiển thị lý do không thể tạo; bổ sung ca E2E tạo bracket bằng API khi UI đã mở rồi bấm preview kiểm tra banner 409 + chuyển sang lý do đã có bracket; (2) bật `setAllApprovedTeamsLoading(true)` ngay từ đầu `loadApprovedTeams` khi `refreshAll` và trong `viewTournament` để tách bạch trạng thái loading với rỗng khi trang đầu `/teams` đang tải; (3) kiểm tra số trận theo từng stage (`limit=1` qua `X-Total-Count`), gắn nhãn `(đã có trận)`, tự chọn stage trống đầu tiên làm mặc định và cảnh báo khi mọi stage đều đã có trận; (4) bỏ side-effect trong callback `setState`, tạo `previewTeamNameMap` ngoài `.map()`, xóa `registrationError` khi retry tải đội, hiển thị thời điểm hết hạn preview; (5) cập nhật trạng thái `DONE`, bằng chứng CI và chuẩn hóa tên commit/PR
- **File/module ảnh hưởng:** `frontend/src/App.tsx`, `frontend/e2e/test_bracket_create_ui.py`, `docs/weeks/2026-W46.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** `py_compile` + `pytest frontend/e2e --collect-only -q` đạt (32 tests collected); `npm --prefix frontend run build` đạt; CI [run 43604407624](https://github.com/Luong-dung/bt-csdl-web/actions/runs/43604407624) trên head `bfec502` đạt cả 3 job; DOANH approve và PR #94 đã merge vào `main` tại `45f54ed`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W46-DUONG-001

- **Ngày:** `2026-11-14`
- **Task/PR:** [W46-05 / PR #94](https://github.com/Luong-dung/bt-csdl-web/pull/94), `feature/W46-05-bracket-create-ui`
- **Nội dung đã nhờ AI:** Đọc `README.md`, `2026-W46.md` và `W46_BRACKET_FOUNDATION.md`, triển khai UI sắp thứ tự, preview và tạo bracket (W46-05) kèm Browser E2E test
- **Kết quả áp dụng:** Bổ sung section `Khởi tạo Bracket loại trực tiếp` theo capability `can_manage`/`can_create_bracket`, giải thích lý do khi chưa thể tạo (`SINGLE_ELIM`, `UPCOMING`, khóa roster, chưa có stage, số đội không là lũy thừa 2); tải toàn bộ đội đã duyệt qua `fetchAllApprovedTeams` kèm trạng thái loading/error/retry (hỗ trợ >10 đội, tới 64 đội); chọn stage trống, sắp thứ tự đội bằng nút `Lên`/`Xuống`/`Đặt lại thứ tự`, vô hiệu preview cũ ngay khi đổi stage/thứ tự/hết hạn token/đổi giải/đổi phiên (`tournamentViewVersion`, `sessionVersion`, `bracketRequestVersion`); gọi `POST /bracket/preview` hiển thị các cặp đấu vòng 1 và `POST /bracket` chống double submit, giữ nguyên input khi 403/409/422; CSS responsive 390px không tràn ngang; viết 4 ca Browser E2E mới trong `frontend/e2e/test_bracket_create_ui.py`
- **File/module ảnh hưởng:** `frontend/src/App.tsx`, `frontend/src/styles.css`, `frontend/e2e/test_bracket_create_ui.py`, `docs/weeks/2026-W46.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** `py_compile` đạt; `npm --prefix frontend run build` (`tsc -b && vite build`) đạt; CI [run 43473250628](https://github.com/Luong-dung/bt-csdl-web/actions/runs/43473250628) trên head `b5de681` đạt cả 3 job (Backend tests, Frontend build, Browser E2E 32 passed gồm 4 test mới)
- **Trạng thái:** `VERIFIED`

#### AI-2026-W45-DUONG-003

- **Ngày:** `2026-11-07`
- **Task/PR:** W45-06 / `w45-06-UI-match-coordination`
- **Nội dung đã nhờ AI:** Cập nhật W45-05 thành DONE và triển khai W45-06 (UI điều hành trận, nhập kết quả, trọng tài theo giải và sửa retry badge PLAYER từ W44(2))
- **Kết quả áp dụng:** Bổ sung thao tác `Bắt đầu` (`POST .../matches/{id}/status` `ONGOING`) và `Hủy trận` (`CANCELLED` có xác nhận) theo `can_start`/`can_cancel`; form inline `Nhập kết quả` (`PUT .../matches/{id}/result`) theo `can_submit_result`, kiểm tra số nguyên không âm và không hòa, hiển thị preview xác nhận đội thắng trước khi lưu, xử lý `403`/`409` giữ nguyên form + tỉ số đã nhập đồng thời tải lại dữ liệu trận khi kết quả đã được người khác lưu; hỗ trợ đầy đủ UI trọng tài có assignment `TOURNAMENT` đúng giải; guard `tournamentViewVersion`/`sessionVersion` sau mọi `await`; sửa lỗi nút `Thử lại` không tải badge `Đã có PLAYER` ở cả `reloadTournamentDetailsData` và `retryTournamentCapabilities`; bổ sung 3 Browser E2E test mới trong `frontend/e2e/test_matches_ui.py`
- **File/module ảnh hưởng:** `frontend/src/App.tsx`, `frontend/src/styles.css`, `frontend/e2e/database_support.py`, `frontend/e2e/test_matches_ui.py`, `docs/weeks/2026-W45.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** Bằng chứng local/run ban đầu xem bảng tuần và lịch sử PR. Đối chiếu 09/11: CI cuối [run 42361961451](https://github.com/Luong-dung/bt-csdl-web/actions/runs/42361961451) trên head `06a9f7a` đạt Backend tests, Frontend build, Browser E2E; DUC approve; [PR #85](https://github.com/Luong-dung/bt-csdl-web/pull/85) đã merge main. Không chạy lại local trong lần chốt.
- **Trạng thái:** `VERIFIED`

#### AI-2026-W45-DUONG-002

- **Ngày:** `2026-11-07`
- **Task/PR:** [W45-05 / PR #84](https://github.com/Luong-dung/bt-csdl-web/pull/84), `w45-05-UI-match-management`
- **Nội dung đã nhờ AI:** Xử lý góp ý review của DOANH cho W45-05
- **Kết quả áp dụng:** Giữ và tải lại danh sách trận công khai ở chế độ ẩn danh sau khi đăng xuất tại màn hình giải (tách `resetMatchesAuthState`); ẩn/disable Sửa/Xóa nghiêm ngặt theo capability của từng trận, không tự suy quyền khi thiếu `/capabilities`; `PATCH` chỉ gửi các trường thực sự thay đổi so với `match` hiện tại (không ghi đè giây của `scheduled_at` hoặc gửi lại `team1_id`/`team2_id` không đổi); gộp `403` vào nhánh refresh của `409` đồng thời giữ nguyên form và dữ liệu đã nhập; giữ form tạo trận khi đang gửi kể cả mất quyền; giữ danh sách trận khi tải lại kèm chỉ báo tải nhỏ; sửa guard version/closure trong `changeTournamentStatus` và `handleLockRoster`; tối ưu `loadApprovedTeams` khi đổi trang; tính nhãn múi giờ theo ngày được chọn; bổ sung Browser E2E `frontend/e2e/test_matches_ui.py` và cập nhật tài liệu
- **File/module ảnh hưởng:** `frontend/src/App.tsx`, `frontend/src/styles.css`, `frontend/e2e/test_matches_ui.py`, `docs/weeks/2026-W45.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** `npm --prefix frontend run build` đạt (`tsc -b && vite build`); CI [run 42357454457](https://github.com/Luong-dung/bt-csdl-web/actions/runs/42357454457) đạt: Backend tests, Frontend build, Browser E2E 21 passed (3 test mới); bổ sung ảnh desktop/mobile; DOANH approve, W45-05 `DONE`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W45-DUONG-001

- **Ngày:** `2026-11-06`
- **Task/PR:** [W45-05 / PR #84](https://github.com/Luong-dung/bt-csdl-web/pull/84), `w45-05-UI-match-management`
- **Nội dung đã nhờ AI:** Triển khai UI danh sách, lịch và quản lý trận đấu theo đặc tả W45-05
- **Kết quả áp dụng:** Tích hợp danh sách trận công khai trong chi tiết giải có lọc theo stage/đội/trạng thái và phân trang kèm `X-Total-Count`; form tạo/sửa/xóa trận `PENDING` theo `can_manage_matches` và `/matches/{match_id}/capabilities` (`editable_fields`); chuyển đổi giờ địa phương sang ISO-8601 kèm offset và hiển thị múi giờ địa phương; chỉ hiển thị tỉ số/winner khi `COMPLETED` và `result !== null`; xử lý loading/empty/error/retry, 401/403/409/422 giữ form và guard đổi giải/phiên sau mọi `await`
- **File/module ảnh hưởng:** `frontend/src/App.tsx`, `frontend/src/styles.css`
- **Kiểm tra của người thực hiện:** `npm --prefix frontend run build` đạt; CI PR #84 đạt; DOANH approve
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DUONG-012

- **Ngày:** `2026-10-30`
- **Task/PR:** [W44-2-06] `feature/W44-2-06-front`
- **Nội dung đã nhờ AI:** Xử lý review của DUC: chống response cũ ghi đè khi đổi phiên cho stage handlers và stage loaders
- **Kết quả áp dụng:** Snapshot sessionVersion và token lúc bắt đầu thao tác stage (handleCreateStage, handleUpdateStage, handleDeleteStage, handleMoveStage); kiểm tra lại sau mỗi await; bổ sung expectedSessionVersion cho loadTournamentStages và truyền session version đã chụp ở các luồng tải/thử lại (reloadTournamentDetailsData, useEffect[token], openTournamentDetail, nút Thử lại); bổ sung Playwright E2E tests: test_stage_mutation_session_switch_guard và test_stage_load_session_switch_anti_stale_guard tái hiện việc đổi phiên khi request mutation và GET stage load còn đang chờ
- **File/module ảnh hưởng:** `frontend/src/App.tsx`, `frontend/e2e/test_stages_ui.py`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** Frontend build đạt (`tsc -b && vite build` 478ms); toàn bộ 6 test E2E cho stage và anti-stale response đạt. DUC approve, W44-2-06 hoàn thành
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DUONG-011

- **Ngày:** `2026-10-30`
- **Task/PR:** [W44-2-06] `feature/W44-2-06-front`
- **Nội dung đã nhờ AI:** Triển khai UI quản lý stage và phân trang danh sách lớn theo đặc tả W44-2-06
- **Kết quả áp dụng:** Bổ sung giao diện quản lý stage (xem danh sách theo thứ tự, form thêm vòng mới, sửa inline, xóa có xác nhận và lỗi 409 khi có trận, sắp thứ tự nguyên tử PUT /order lấy đủ mọi trang); phân trang danh sách đội đã duyệt và đơn đăng ký giải (limit 10, hiển thị tổng từ X-Total-Count, nút Trước/Sau, chuyển trang reset); truy vấn theo team_id để bảo vệ danh sách chọn đội trong dropdown không sót đơn ở trang sau hoặc khi lọc; guard tournamentViewVersion chống race condition phản hồi cũ khi đổi giải/phiên; thêm Playwright E2E test cho stage CRUD, reorder và dropdown
- **File/module ảnh hưởng:** `frontend/src/App.tsx`, `frontend/src/styles.css`, `backend/routes/registrations.py`, `frontend/e2e/test_stages_ui.py`, `docs/weeks/2026-W44-2.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** `npm run build` đạt (`tsc -b && vite build` 441ms); backend tests: 524 passed, 48 skipped; Playwright E2E tests kiểm tra stage CRUD, reorder và dropdown bảo vệ đơn. DUC review và đã nghiệm thu
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DUONG-010

- **Ngày:** `2026-10-29`
- **Task/PR:** [W44-2-05 / PR #66](https://github.com/Luong-dung/bt-csdl-web/pull/66), `feature/W44-2-05-front`
- **Nội dung đã nhờ AI:** Xử lý các đợt review của DOANH cho UI chọn, xem và khóa đội hình (W44-2-05)
- **Kết quả áp dụng:** Review 1: Bắt và hiển thị lỗi tải capability/members (không nuốt lỗi, 401 handleAuthExpired, nút Thử lại); guard race condition bằng tournamentViewVersion, rosterTeamVersion và activeRosterTeamIdRef; tải lại khi 409 xung đột; tối ưu resetRosterState và bỏ defaultValue trên select; hiển thị chi tiết đội APPROVED chưa có PLAYER; mở rộng Browser E2E (khóa 409, xem nháp 401/403, chuyển ONGOING thật). Review 2: Reset lockLoading chống kẹt nút khóa khi đổi giải; giữ thông báo 409 khi lưu roster; chỉ gọi tải trạng thái đội hình cho quản lý giải và thêm warning nếu tải lỗi; tải lại badge khi đăng nhập. Review 3: Bỏ tự gọi tải trạng thái ngầm trong loadApprovedTeams để tránh gọi lặp/stale closure; viewTournament reset tournamentCapabilities; giữ guard tournamentViewVersion trong finally của handleLockRoster; bổ sung E2E test cho 409 khi lưu nháp sau khóa và đổi giải không kẹt lockLoading spinner
- **File/module ảnh hưởng:** `frontend/src/App.tsx`, `frontend/src/styles.css`, `frontend/e2e/test_roster_ui.py`, `docs/weeks/2026-W44-2.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** Frontend build đạt (`tsc -b && vite build` 598ms); [CI 40833282419](https://github.com/Luong-dung/bt-csdl-web/actions/runs/40833282419) đạt 3 job trên `3938be8`; [CI 40835220470](https://github.com/Luong-dung/bt-csdl-web/actions/runs/40835220470) đạt 3 job trên `d8564e0`; DOANH approve, PR #66 merge `fa18c27` ngày 30/10
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DUONG-009

- **Ngày:** `2026-10-25`
- **Task/PR:** [W44-05 / PR #46](https://github.com/Luong-dung/bt-csdl-web/pull/46)
- **Nội dung đã nhờ AI:** Hoàn thiện UI danh sách, chi tiết và quản lý giải đấu theo đặc tả W44-05; tích hợp capability và xử lý đầy đủ trạng thái tải dữ liệu
- **Kết quả áp dụng:** Bổ sung danh sách giải có lọc/phân trang, màn hình chi tiết, form tạo/sửa giải và chuyển trạng thái theo API W43; dùng capability từ W44-01 để ẩn/hiện thao tác theo quyền; thêm trạng thái loading, empty, error và nút thử lại cho các luồng dữ liệu
- **File/module ảnh hưởng:** `frontend/src/App.tsx`, `frontend/src/styles.css`, `docs/weeks/2026-W44.md`
- **Kiểm tra của người thực hiện:** CI đạt cho backend tests, frontend build và Browser E2E; `npm run build` và kiểm tra TypeScript thành công; PR #46 đã merge và W44-05 đã nghiệm thu
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DUONG-005

- **Ngày:** `2026-10-24`
- **Task/PR:** [W44-06 / PR #47](https://github.com/Luong-dung/bt-csdl-web/pull/47)
- **Nội dung đã nhờ AI:** Hoàn thiện luồng UI đăng ký đội và xử lý đơn trên màn hình chi tiết giải; rà soát lỗi tải lại và trạng thái thao tác; xử lý góp ý review (loại mọi trạng thái đơn trong dropdown, tách danh sách không lọc, xử lý 401 đăng xuất, reactive login/logout khi mở giải, hủy đơn cho quản lý giải kiêm đội, thử lại dữ liệu toàn diện, guard race condition khi đổi giải)
- **Kết quả áp dụng:** Hiển thị đội được quản lý theo game, gửi/hủy đơn, lọc trạng thái, duyệt/từ chối kèm lý do, tải lại dữ liệu sau thao tác; loại trừ mọi đội đã có đơn khỏi dropdown để tránh 409; tách danh sách không lọc cho dropdown; bắt 401 tự động xóa phiên đăng nhập; đồng bộ trạng thái khi đăng nhập/đăng xuất lúc đang mở giải; cho phép quản lý giải kiêm quản lý đội hủy đơn; nút Thử lại tải lại toàn bộ capabilities, approved teams, managed teams và registrations; thêm tournamentViewVersion chống race condition; thêm newline cuối styles.css
- **File/module ảnh hưởng:** `frontend/src/App.tsx`, `frontend/src/styles.css`, `docs/weeks/2026-W44.md`
- **Kiểm tra của người thực hiện:** `npm run build` đạt; xử lý 401/403/409/422 đầy đủ theo spec W44-06; CI đạt Backend tests, Frontend build và Browser E2E; PR #47 đã được DOANH review, approve và merge commit `9b538fd` (còn 2 điểm nhỏ để làm sau: chống race ở các loader chi tiết giải, giải hơn 50 đơn)
- **Trạng thái:** `VERIFIED`

#### AI-2026-W43-DUONG-004

- **Ngày:** `2026-10-21`
- **Task/PR:** [W43-06 / PR #35](https://github.com/Luong-dung/bt-csdl-web/pull/35)
- **Nội dung đã nhờ AI:** Xây dựng giao diện quản trị catalog và xử lý góp ý về danh sách, form và lỗi tải lại
- **Kết quả áp dụng:** Hiển thị danh sách publisher/game/khu vực cho mọi user; chỉ ADMIN thấy form và nút ghi; CRUD qua API thật, chọn publisher/khu vực cha; giữ form khi ghi lỗi; xử lý detail validation dạng mảng; phân biệt ghi thành công nhưng GET refresh lỗi và thêm nút tải lại
- **File/module ảnh hưởng:** `frontend/src/App.tsx`, `frontend/src/styles.css`, `docs/weeks/2026-W43.md`
- **Kiểm tra của người thực hiện:** `npm run build` đạt; `python -m pytest tests/test_catalog_api.py tests/test_team_api.py -q`: 23 passed, 1 warning; kiểm thử trình duyệt với API giả lập xác nhận user thường xem danh sách, 409 giữ form, 422 hiển thị rõ và GET refresh lỗi không gửi lại thao tác
- **Trạng thái:** `VERIFIED`

#### AI-2026-W43-DUONG-003

- **Ngày:** `2026-10-21`
- **Task/PR:** [W43-05 / PR #34](https://github.com/Luong-dung/bt-csdl-web/pull/34)
- **Nội dung đã nhờ AI:** Hoàn thiện giao diện quản lý thành viên đội và xử lý góp ý review
- **Kết quả áp dụng:** Thêm thành viên bằng username, đổi vị trí, kết thúc membership/tự rời đội, xem lịch sử; chỉ ADMIN hoặc MANAGER ACTIVE thấy thao tác quản lý; giữ form khi API 403/409; xác nhận trước thao tác không hoàn tác; sửa lỗi refresh sau ghi
- **File/module ảnh hưởng:** `frontend/src/App.tsx`, `frontend/src/styles.css`, `docs/weeks/2026-W43.md`
- **Kiểm tra của người thực hiện:** `npm run build` đạt; kiểm thử trình duyệt với API giả lập xác nhận phân quyền, giữ form khi 409 và hiển thị lỗi 422; PR #34 đã approve và merge commit `00d3eba`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W42-DUONG-002

- **Ngày:** `2026-10-17`
- **Task/PR:** [W42-06 / PR #18](https://github.com/Luong-dung/bt-csdl-web/pull/18)
- **Nội dung đã nhờ AI:** Tạo giao diện danh sách và tạo đội, sau đó xử lý góp ý review
- **Kết quả áp dụng:** Tải game và đội qua API; tạo đội có xác thực JWT; lưu form trước `await` để reset đúng; nút “Xem đội” gọi `/teams/{id}` và hiển thị chi tiết thành viên
- **File/module ảnh hưởng:** `frontend/src/App.tsx`, `frontend/src/styles.css`
- **Kiểm tra của người thực hiện:** `npm run build` thành công; `backend/.venv/Scripts/python.exe -m pytest -q`: 71 passed, 1 warning; đã push commit `fb1924b` và cập nhật mô tả PR kèm bằng chứng
- **Trạng thái:** `VERIFIED`

#### AI-2026-W42-DUONG-001

- **Ngày:** `2026-10-16`
- **Task/PR:** [W42-05 / PR #17](https://github.com/Luong-dung/bt-csdl-web/pull/17)
- **Nội dung đã nhờ AI:** Tạo giao diện đăng ký/đăng nhập và lưu JWT bằng API thật
- **Kết quả áp dụng:** Thêm form đăng ký, đăng nhập, lưu access token trong `localStorage`, gọi `/auth/me`, hiển thị tài khoản và đăng xuất; chỉ xóa token khi `/auth/me` trả `401/403`, giữ token khi lỗi mạng/server và hủy phản hồi cũ sau đăng xuất
- **File/module ảnh hưởng:** `frontend/src/App.tsx`, `frontend/src/styles.css`
- **Kiểm tra của người thực hiện:** TypeScript không có lỗi; `npm run build` thành công
- **Trạng thái:** `VERIFIED`

### Đồng Đức Dương — `DUC`

#### AI-2026-W48-DUC-002

- **Ngày:** `2026-11-28`
- **Task/PR:** [W48-08 / PR #127](https://github.com/Luong-dung/bt-csdl-web/pull/127), `feature/W48-08-ci-ruff-regression`
- **Nội dung đã nhờ AI:** Mở rộng luật Ruff (`E`, `F`, `W`), thêm `requirements-dev.txt`, rà soát case nhạy cảm, cập nhật CI và lập báo cáo hồi quy đa môi trường (W09-02, W10-01)
- **Kết quả áp dụng:** Mở rộng `backend/ruff.toml` lên `select = ["E", "F", "W"]` (`ignore = ["E501"]`) kèm `per-file-ignores` cho `alembic/env.py` (`E402`, `F403`) và `tests/*.py` (`F401`, `F811` bảo vệ pytest fixture imports); tạo `backend/requirements-dev.txt` (`-r requirements.txt`, `pytest==8.3.4`, `ruff==0.8.4`) giữ tương thích `README.md`; cập nhật `.github/workflows/ci.yml` lint cả `backend/` và `frontend/e2e/`; giữ re-export `lock_registration_tournament` (`# noqa: F401`), xóa `matches_writable` thừa, sửa 7 `W293` ở `modules/identity/models.py`, 24 `E741`/`E731` trong 9 file test backend và 5 lỗi (`F841`, `E731`, `F401`) ở `frontend/e2e/`; viết `docs/W48_REGRESSION_REPORT.md` kèm đề xuất bật 3 Required Status Checks (`Backend tests`, `Frontend build`, `Browser E2E (Playwright)`) cho `main` và cập nhật `docs/weeks/2026-W48.md`
- **File/module ảnh hưởng:** `backend/ruff.toml`, `backend/requirements-dev.txt`, `.github/workflows/ci.yml`, `backend/core/registrations.py`, `backend/routes/matches.py`, `backend/modules/identity/models.py`, 9 file `backend/tests/*.py`, 3 file `frontend/e2e/*.py`, `docs/W48_REGRESSION_REPORT.md`, `docs/weeks/2026-W48.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** Ruff (`E,F,W` trừ `E501`) trên `backend/` và `frontend/e2e/` (kể cả check chéo 2 file W48-07 `fd440d0`) đạt **0 lỗi**; SQLite full suite: **981 passed, 104 skipped** (`269.16s`); `npm --prefix frontend run build` (`tsc -b && vite build`) đạt (`2.23s`); `git diff --check` đạt. Chờ DUONG review và CI PR xác nhận
- **Trạng thái:** `APPLIED`

#### AI-2026-W48-DUC-001

- **Ngày:** `2026-11-28`
- **Task/PR:** [W48-07 / PR #126](https://github.com/Luong-dung/bt-csdl-web/pull/126), `feature/W48-07-integration-flow-e2e-fix`
- **Nội dung đã nhờ AI:** Bổ sung integration test end-to-end API luồng giải đấu trên SQLite/PostgreSQL, tìm nguyên nhân ca E2E trọng tài timeout 10s, chạy lặp ≥10 lần và xử lý review của DUNG
- **Kết quả áp dụng:** Tạo `backend/tests/test_w48_tournament_flow_integration.py` phủ trọn luồng (tạo đội/tuyển thủ → tạo giải → đăng ký/duyệt → chỉnh/khóa roster → stage → preview/tạo bracket → `ONGOING` + trọng tài → bán kết/chung kết → `COMPLETED` → standings `FINAL` + so khớp `{team_id: final_rank}` trong `tournament_standings` + audit log gồm `TOURNAMENT_STATUS_CHANGED` và `STANDINGS_FINALIZED`). Khắc phục race trong `test_referees_errors_401_403_404_409_422_retry_and_closed_tournament`: đợi `referees-empty` và `referees-reload-btn` enabled trước khi gắn `page.route` (tránh chặn nhầm `GET /referees` đầu tiên), đợi `referees-refreshing-indicator` biến mất trước khi click revoke
- **File/module ảnh hưởng:** `backend/tests/test_w48_tournament_flow_integration.py`, `frontend/e2e/test_referees_ui.py`, `docs/weeks/2026-W48.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** Local SQLite `test_w48_tournament_flow_integration.py`: **1 passed** (`1.81s`); DUNG kiểm tra local SQLite 4/4, PostgreSQL 1/1 và CI `3/3` jobs đạt trên `ce3b457`. Chạy lặp riêng ca E2E trọng tài trên PostgreSQL + Uvicorn + Vite local: **10/10 passed** trong `173.15s` (`12.93s`–`34.42s`/lần). Đã push bản sửa review `fd440d0`, chờ DUNG re-review
- **Trạng thái:** `APPLIED`

#### AI-2026-W47-DUC-003

- **Ngày:** `2026-11-22`
- **Task/PR:** [W47-08 / PR #112](https://github.com/Luong-dung/bt-csdl-web/pull/112), `feature/W47-08-browser-e2e`
- **Nội dung đã nhờ AI:** Bổ sung Browser E2E nghiệm thu liên luồng cấp/thu hồi trọng tài, nhập kết quả, audit và responsive; chuyển fixture REFEREE từ SQL sang API
- **Kết quả áp dụng:** Thêm ca E2E UI/API thật: cấp REFEREE, bắt đầu/ghi kết quả, thu hồi, reload xác nhận UI ẩn thao tác và API trả 403; assert actor/action audit, dữ liệu trận còn PENDING và lưu ảnh desktop/390px khi chạy thành công. Đổi `assign_tournament_referee` sang tìm ứng viên và cấp qua API; cập nhật bracket/match E2E call sites. Tái sử dụng ca W47-06 cho sửa đội/xóa giải 409
- **File/module ảnh hưởng:** `frontend/e2e/database_support.py`, `frontend/e2e/test_referees_ui.py`, `frontend/e2e/test_matches_ui.py`, `frontend/e2e/test_bracket_acceptance_ui.py`, `docs/BROWSER_TESTING.md`, `docs/weeks/2026-W47.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** `py_compile` 3 file đạt; `pytest frontend/e2e --collect-only -q`: 46 collected; Browser E2E CI [44993521136](https://github.com/Luong-dung/bt-csdl-web/actions/runs/44993521136) trên head `2faf9c1` đạt 3/3 job; artifact [browser-e2e-results](https://github.com/Luong-dung/bt-csdl-web/actions/runs/44993521136/artifacts/14742971535) (10.38 MB). DUONG approve PR #112; chờ merge
- **Trạng thái:** `VERIFIED`

#### AI-2026-W47-DUC-002

- **Ngày:** `2026-11-22`
- **Task/PR:** [W47-07 / PR #111](https://github.com/Luong-dung/bt-csdl-web/pull/111), `feature/W47-07-integration-permission-races`
- **Nội dung đã nhờ AI:** Bổ sung ma trận quyền và kiểm thử race cho API W47; chuyển setup REFEREE khỏi SQL; đưa lint vào CI
- **Kết quả áp dụng:** Thêm ma trận đọc trọng tài/audit theo ADMIN, organizer đúng giải, REFEREE, VIEWER và anonymous; bổ sung kiểm tra organizer khác giải trên audit, referee và xóa giải. Chuyển các fixture cấp REFEREE sang endpoint, đổi migration fixture sang ORGANIZER. Thêm race PostgreSQL cấp trùng và thu hồi qua API khi nhập kết quả đang chờ lock; mở rộng race xóa/đăng ký để assert audit và dữ liệu cuối. Thêm Ruff gate `E9/F821/F822`; giữ scope này để tránh 1,073 phát hiện trong quét Ruff mặc định; không mở rộng lint ngoài phạm vi
- **File/module ảnh hưởng:** `backend/tests/referee_helpers.py`, `backend/tests/test_*match*.py`, `backend/tests/test_bracket_*.py`, `backend/tests/test_w45_match_*.py`, `backend/tests/test_w46_bracket_*.py`, `backend/tests/test_referee_assignments.py`, `backend/tests/test_audit_logs.py`, `backend/tests/test_team_update.py`, `backend/tests/test_tournament_delete*.py`, `backend/tests/test_role_assignment_migration.py`, `backend/ruff.toml`, `backend/requirements.txt`, `.github/workflows/ci.yml`, tài liệu W47/W09
- **Kiểm tra của người thực hiện:** Regression chọn lọc: 333 passed/34 skipped; `test_referee_assignments.py`: 51 passed (không cộng dồn); Ruff và `git diff --check` đạt. CI [44990029745](https://github.com/Luong-dung/bt-csdl-web/actions/runs/44990029745), attempt 3 trên head `94f1a3a`, đạt 3/3 job; PR #111 đã merge vào main tại `ec755c3`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W47-DUC-001

- **Ngày:** `2026-11-18`
- **Task/PR:** Fix flaky Browser E2E bracket / PR `fix/e2e-bracket-preview-flakiness`
- **Nội dung đã nhờ AI:** Xử lý triệt để nguyên nhân test chập chờn (flakiness) trong bộ Browser E2E nghiệm thu bracket W46-08 theo báo cáo review PR #101/#102; đưa helper wait_for_held_request vào helpers.py và dùng chung 10s deadline; so khớp URL path chặt chẽ bằng urlparse
- **Kết quả áp dụng:** Chuyển wait_for_held_request sang helpers.py hỗ trợ expected_count và timeout_s=10.0; áp dụng cho 8 vị trí interceptor route thay cho vòng lặp thủ công; dùng urlparse so khớp chính xác /tournaments/{tid}/bracket; nâng assertion timeout expect lên 10s trong conftest.py
- **File/module ảnh hưởng:** `frontend/e2e/helpers.py`, `frontend/e2e/conftest.py`, `frontend/e2e/test_bracket_acceptance_ui.py`, `frontend/e2e/test_bracket_create_ui.py`, `frontend/e2e/test_bracket_view_ui.py`, `frontend/e2e/test_matches_ui.py`, `frontend/e2e/test_roster_ui.py`, `frontend/e2e/test_stages_ui.py`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** `py_compile` 7 file đạt; frontend build đạt; kiểm thử cục bộ và chạy CI trên GitHub Actions
- **Trạng thái:** `APPLIED`

#### AI-2026-W46-DUC-002

- **Ngày:** `2026-11-15`
- **Task/PR:** W46-08 / [PR #98](https://github.com/Luong-dung/bt-csdl-web/pull/98), `feature/W46-08-browser-e2e`
- **Nội dung đã nhờ AI:** Triển khai bộ kiểm thử chấp nhận trình duyệt Playwright E2E nghiệm thu nhánh đấu knockout (W46-08) theo contract W46 và kịch bản demo; xử lý toàn bộ góp ý review của DUONG
- **Kết quả áp dụng:** Bổ sung `frontend/e2e/test_bracket_acceptance_ui.py` với 4 kịch bản E2E toàn diện: (1) toàn luồng 4 đội từ tạo bracket, ma trận trọng tài scoped (bắt đầu, kết quả, slot đích) vs foreign referee (kiểm tra ngay khi trận ONGOING/PENDING bị cô lập không nút điều hành/đổi lịch/tạo bracket) đến public viewer giữ trạng thái sau F5 reload và bảng hạng `FINAL`; (2) xử lý token preview hết hạn 409 từ backend thật (can thiệp token qua preview response, backend thật verify ném 409) hiển thị banner lỗi và giữ nguyên input form, re-preview để tạo thật + double submit guard kiểm tra đúng 1 request được gửi; (3) chống ô nhiễm state khi chuyển giải và đổi phiên in-flight (logout khi request đang bay) & hiển thị bảng xếp hạng giải `CANCELLED` sau Bán kết 1 giữ thứ hạng lịch sử #3 cho đội thua và Chưa xếp hạng cho đội chưa bị loại; (4) kiểm thử hiển thị cây bracket 64 đội (6 vòng `.bracket-round-column`, 63 trận `.bracket-node-card`), phân trang bảng xếp hạng 64 đội, container cuộn ngang và responsive di động 390px không tràn ngang tài liệu. Bổ sung helper `seed_bracket_fast_teams` trong `database_support.py` để seed nhanh 64 đội đã duyệt kèm roster lock vào DB `_test` mà không làm chậm CI
- **File/module ảnh hưởng:** `frontend/e2e/test_bracket_acceptance_ui.py`, `frontend/e2e/database_support.py`, `docs/weeks/2026-W46.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** `py_compile` đạt; `npm --prefix frontend run build` (`tsc -b && vite build`) hoàn thành sạch trong 4.98s; toàn bộ test backend giữ nguyên vẹn 100%; CI [run 43700410439](https://github.com/Luong-dung/bt-csdl-web/actions/runs/43700410439) trên head `344bfb7` đạt cả 3 job (Backend tests 889 passed trên PostgreSQL, Frontend build, Browser E2E 38 passed sạch gồm 4 ca acceptance mới + 34 ca kế thừa). Đã sửa toàn bộ góp ý review của DUONG trên head mới
- **Trạng thái:** `APPLIED`

#### AI-2026-W46-DUC-001

- **Ngày:** `2026-11-15`
- **Task/PR:** W46-07 / [PR #97](https://github.com/Luong-dung/bt-csdl-web/pull/97), `feature/W46-07-integration-tests`
- **Nội dung đã nhờ AI:** Triển khai bộ kiểm thử tích hợp (integration) và cạnh tranh race condition cho bracket knock-out theo contract W46-01..04; xử lý review của DUONG bổ sung assert trạng thái/slot đích/standings/audit cho các ca race, hoàn thiện ma trận quyền đầy đủ và kiểm tra liên kết next_match_id lịch sử
- **Kết quả áp dụng:** Tách thành 2 file test: `test_w46_bracket_integration.py` (5 ca integration mới) và `test_w46_bracket_concurrency.py` (8 biến thể race condition mới trên 6 kịch bản PostgreSQL). Phân định rõ coverage mới với bộ test kế thừa từ W46-01..04 (`test_bracket_migration.py`, `test_bracket_results.py`, `test_bracket_result_concurrency.py`, `test_bracket_create.py`, `test_bracket_create_concurrency.py`, `test_bracket_read.py` cùng bộ hồi quy W45). Integration kiểm tra: full lifecycle 4 đội UPCOMING->preview->create->ONGOING->2 bán kết->chung kết->standings FINAL #1/#2/đồng #3->COMPLETED; bracket 64 đội (63 trận, 6 vòng, phân trang 50/trang, X-Total-Count: 64, DTO công khai); fault injection rollback kèm assert 0 audit; ma trận quyền ADMIN, ORGANIZER đúng/khác giải, REFEREE scoped/foreign/global/role-only/conflict of interest, VIEWER (403), Anonymous (401), PATCH scheduled_at (200) vs round_no (409); tính độc lập của stage truyền thống và không tự truyền winner qua next_match_id lịch sử khi không có BracketMatch. Concurrency kiểm tra: race tạo bracket đồng thời (200 idempotent vs 409); 2 bán kết đồng thời điền 2 slot chung kết và standings PROVISIONAL đồng hạng 3; replay (200, 200) không nhân đôi số trận/wins/losses vs conflict (200, 409); race chung kết vs COMPLETED assert 3 result audit và tournament status audit; race bán kết vs CANCELLED assert slot/standings lịch sử/audit; thu hồi quyền khi chờ lock (403). Dọn dẹp import chưa dùng
- **File/module ảnh hưởng:** `backend/tests/test_w46_bracket_integration.py`, `backend/tests/test_w46_bracket_concurrency.py`, `docs/weeks/2026-W46.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** `py_compile` đạt; bộ integration trên SQLite: 5 passed (1.79s); full suite CI [run 43666595166](https://github.com/Luong-dung/bt-csdl-web/actions/runs/43666595166) trên head `34d7814` đạt cả 3 job (Backend tests 889 passed trên PostgreSQL, Frontend build, Browser E2E). Đã cập nhật commit sửa theo toàn bộ góp ý review của DUONG; DUONG approve và PR #97 đã merge vào `main` tại commit `6a2147c`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W45-DUC-002

- **Ngày:** `2026-11-08`
- **Task/PR:** [W45-08 / PR #87](https://github.com/Luong-dung/bt-csdl-web/pull/87), `feature/W45-08-browser-e2e`
- **Nội dung đã nhờ AI:** Hoàn thiện Browser E2E nghiệm thu W45: luồng giải đấu→trận→kết quả, quyền referee, phân trang, stale response khi đổi giải/phiên, khóa roster in-flight, responsive mobile và hồi quy W44(2)
- **Kết quả áp dụng:** Thêm test E2E create/start/result tại viewport 390px, phân trang 55 trận và stale response khi đổi phiên; mở rộng test roster giữ response POST khóa trong khi chuyển giải. Sau review, giữ nguyên organizer session trong ca đổi giải roster; thêm ca stale match response khi đổi giải và reload danh sách sau khi tạo giải B bằng API. Helper seed giới hạn DB E2E hậu tố `_test`; các ca referee đúng/sai giải và retry badge được kế thừa
- **File/module ảnh hưởng:** `frontend/e2e/test_matches_ui.py`, `frontend/e2e/test_roster_ui.py`, `frontend/e2e/database_support.py`, `docs/weeks/2026-W45.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** Bằng chứng local/run ban đầu xem bảng tuần và lịch sử PR. Đối chiếu 09/11: CI cuối [run 42441570863](https://github.com/Luong-dung/bt-csdl-web/actions/runs/42441570863) trên head `39d2e43` đạt Backend tests, Frontend build, Browser E2E; DUONG approve; [PR #87](https://github.com/Luong-dung/bt-csdl-web/pull/87) đã merge main. Không chạy lại local trong lần chốt.
- **Trạng thái:** `VERIFIED`

#### AI-2026-W45-DUC-001

- **Ngày:** `2026-11-07`
- **Task/PR:** [W45-07 / PR #86](https://github.com/Luong-dung/bt-csdl-web/pull/86), `feature/W45-07-integration-tests`
- **Nội dung đã nhờ AI:** Đọc yêu cầu W45-07, bổ sung kiểm thử tích hợp, phân trang dữ liệu lớn, audit/rollback và cạnh tranh PostgreSQL; xử lý review của DUONG và lỗi CI
- **Kết quả áp dụng:** Tách test thành `test_w45_match_integration.py` và `test_w45_match_concurrency.py`; thêm ma trận REFEREE không assignment/GLOBAL và ORGANIZER assignment theo đúng/khác giải; fault injection rollback bao gồm PUT result và xác nhận không có match audit; thêm race HTTP hủy/kết quả, xác nhận audit ở tất cả race; bổ sung PATCH liên kết sai, timestamp tương đương giữa offset và assert replay start không ghi audit lặp. Tái sử dụng `test_match_migration.py`, `test_match_result_concurrency.py`, `test_match_api.py`, `test_match_result_api.py`, không tính chúng là coverage mới. CI run [42434982732](https://github.com/Luong-dung/bt-csdl-web/actions/runs/42434982732) trên head `2eccb66`: Backend tests, Frontend build và Browser E2E đều đạt; DUONG approve; PR #86 merge vào `main` tại `e1d0ce9` ngày 08/11
- **File/module ảnh hưởng:** `backend/tests/test_w45_match_integration.py`, `backend/tests/test_w45_match_concurrency.py`, `docs/weeks/2026-W45.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** `py_compile` đạt; bộ hồi quy API + W45-07 trên SQLite: 120 passed, 5 skipped do PostgreSQL. Năm test race cũng đạt trong CI PostgreSQL run `42434982732`; W45-07 được approve và merge
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DUC-004

- **Ngày:** `2026-10-31`
- **Task/PR:** [W44-2-08 / PR #72](https://github.com/Luong-dung/bt-csdl-web/pull/72); `feature/W44-2-08-browser-e2e-acceptance`
- **Nội dung đã nhờ AI:** Đọc yêu cầu W44-2-08 và bổ sung Browser E2E nghiệm thu xuyên suốt roster, stage, phân trang và quyền assignment; xử lý review
- **Kết quả áp dụng:** Mở rộng E2E để kết thúc membership thật sau khóa rồi xác nhận snapshot vẫn giữ; kiểm tra UI ORGANIZER assignment chỉ quản lý đúng giải; seed nhanh 51 đơn và 51 đội qua helper chỉ cho database `_test`; kiểm tra đội đã đăng ký ở trang 3 không xuất hiện trong dropdown; helper mở giải tự chuyển trang đến card mục tiêu. Sau review, loại bỏ setup nhiều bcrypt/API tuần tự và làm ổn định selector phân trang
- **File/module ảnh hưởng:** `.github/workflows/ci.yml`, `docs/BROWSER_TESTING.md`, `frontend/e2e/conftest.py`, `frontend/e2e/database_support.py`, `frontend/e2e/test_roster_ui.py`, `frontend/e2e/test_tournaments.py`, `frontend/e2e/test_w44_2_acceptance.py`, `docs/weeks/2026-W44-2.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** `main` cập nhật lên `d3d60fa` sau PR #71. Sau khi xử lý review, CI PR #72 tại head `ed02494`: [run 41162145735](https://github.com/Luong-dung/bt-csdl-web/actions/runs/41162145735), Backend tests, Frontend build và Browser E2E đều thành công. DUONG approve; PR #72 merge vào `main` ngày 31/10, merge commit `c621a28`; W44-2-08 `DONE`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DUC-003

- **Ngày:** `2026-10-30`
- **Task/PR:** [W44-2-07 / PR #71](https://github.com/Luong-dung/bt-csdl-web/pull/71); `feature/W44-2-07-integration-tests`
- **Nội dung đã nhờ AI:** Đọc lại yêu cầu W44(2), cập nhật main mới nhất và bổ sung kiểm thử tích hợp/hồi quy quyền, phân trang dữ liệu lớn
- **Kết quả áp dụng:** Kế thừa coverage W44-2-01…04 cho scope/assignment, lifecycle, audit/rollback, migration, unique và race PostgreSQL connection độc lập; thêm test 55 đội APPROVED + 3 đơn PENDING, xác nhận phân trang/tổng chính xác và organizer assignment chỉ có hiệu lực trong đúng giải. CI đã có đủ bước SQLite và PostgreSQL, không tạo workflow trùng
- **File/module ảnh hưởng:** `backend/tests/test_w44_2_integration_regression.py`, `docs/weeks/2026-W44-2.md`, `docs/TEAM_WORK_PLAN.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** Main cập nhật lên `0b533ad`; PR #71 merge vào `main` tại `d3d60fa` ngày 31/10. SQLite full suite: 525 passed, 48 skipped. PostgreSQL full suite: 570 passed, 3 deselected, 1 cảnh báo deprecation hiện có; database test riêng đã dọn. DUNG đã nghiệm thu ngày 31/10; W44-2-07 `DONE`
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DUC-002

- **Ngày:** `2026-10-26`
- **Task/PR:** [W44-08 / PR #54](https://github.com/Luong-dung/bt-csdl-web/pull/54)
- **Nội dung đã nhờ AI:** Hoàn thiện Browser E2E cho luồng giải đấu và xử lý góp ý review
- **Kết quả áp dụng:** Thêm kiểm thử trình duyệt cho tạo giải, đăng ký, duyệt/từ chối/hủy, tải lại trạng thái, danh sách đội được nhận và hồi quy team; cải thiện helper/fixture, đóng page an toàn, cấu hình PostgreSQL test riêng và hướng dẫn chạy/demo
- **File/module ảnh hưởng:** `.github/workflows/ci.yml`, `docs/BROWSER_TESTING.md`, `frontend/e2e/conftest.py`, `frontend/e2e/helpers.py`, `frontend/e2e/test_teams.py`, `frontend/e2e/test_tournaments.py`, `frontend/src/App.tsx`, `docs/weeks/2026-W44.md`
- **Kiểm tra của người thực hiện:** Local Browser E2E: 7 passed; CI run [40291896401](https://github.com/Luong-dung/bt-csdl-web/actions/runs/40291896401): Backend tests, Frontend build và Browser E2E đều passed tại head `0341bad`; DUONG approve, PR #54 đã merge vào `main` (`823c013`)
- **Trạng thái:** `VERIFIED`

#### AI-2026-W44-DUC-001

- **Ngày:** `2026-10-26`
- **Task/PR:** [W44-07 / PR #53](https://github.com/Luong-dung/bt-csdl-web/pull/53)
- **Nội dung đã nhờ AI:** Bổ sung hồi quy cho quyền đăng ký theo scope và làm ổn định test seed demo
- **Kết quả áp dụng:** Thêm test xác nhận `TEAM_MANAGER` scope `GLOBAL` không thể gửi/xem/hủy đơn thay mặt mọi đội, đơn vẫn `PENDING` và thao tác bị từ chối không tạo audit; đổi ngày bắt đầu seed demo sang ngày chạy + 7 để tránh ngày cố định hết hạn
- **File/module ảnh hưởng:** `backend/tests/test_team_registrations.py`, `backend/tests/test_seed_demo.py`, `docs/weeks/2026-W44.md`
- **Kiểm tra của người thực hiện:** Local backend: SQLite `363 passed, 22 skipped`; PostgreSQL `382 passed, 3 deselected`. CI run [40268977471](https://github.com/Luong-dung/bt-csdl-web/actions/runs/40268977471): Backend tests, Frontend build và Browser E2E đều passed; DUNG approve, PR #53 đã merge vào `main` (`c086c4f`)
- **Trạng thái:** `VERIFIED`

#### AI-2026-W43-DUC-002

- **Ngày:** `2026-10-22`
- **Task/PR:** [W43-08 / PR #38](https://github.com/Luong-dung/bt-csdl-web/pull/38), `feature/W43-08-tournament-integration`
- **Nội dung đã nhờ AI:** Hoàn thiện PostgreSQL integration/regression cho tournament permissions, validation, lifecycle, audit/rollback; ghi nhận demo API và tương thích W42-07
- **Kết quả áp dụng:** CI và README dùng lệnh `python -m pytest --postgres -m postgres -q` cho các test đánh dấu hỗ trợ PostgreSQL; tài liệu hóa `TEST_DATABASE_URL`, hành vi `demo_viewer`, demo API giải đấu/audit và giới hạn lifecycle
- **File/module ảnh hưởng:** `.github/workflows/ci.yml`, backend test fixtures/tests, `README.md`, `docs/DEMO_DATA.md`, `docs/weeks/2026-W43.md`
- **Kiểm tra của người thực hiện:** Backend thường: `python -m pytest -q` — 173 passed, 1 skipped, 1 deprecation warning. PostgreSQL: `python -m pytest --postgres -m postgres -q` — 171 passed, 3 deselected, 1 deprecation warning trên database disposable `_test`; auth, teams, catalog, permissions, demo seed, migrations và tournament tests được đánh dấu/chạy PostgreSQL; test seed dữ liệu nền vẫn SQLite-only. Demo organizer tạo/sửa/chuyển trạng thái đạt và ba audit action được xác nhận trên database demo tạm đã dọn. Frontend build/CI và review PR #38 cần đạt trước khi chuyển VERIFIED
- **Trạng thái:** `APPLIED`

#### AI-2026-W43-DUC-001

- **Ngày:** `2026-10-21`
- **Task/PR:** [W43-07 / PR #37](https://github.com/Luong-dung/bt-csdl-web/pull/37), `feature/W43-07-playwright-e2e`
- **Nội dung đã nhờ AI:** Thêm kiểm thử trình duyệt chạy lại được cho auth, tạo đội, membership và quản trị catalog, tích hợp CI
- **Kết quả áp dụng:** Thêm Playwright fixtures/tests, lệnh `npm run test:e2e`, hướng dẫn database demo riêng, artifacts screenshot/trace khi fail và job CI riêng dùng PostgreSQL `_test`; bổ sung bằng chứng PR/CI và hướng dẫn virtualenv
- **File/module ảnh hưởng:** `.github/workflows/ci.yml`, `.gitignore`, `README.md`, `docs/BROWSER_TESTING.md`, `docs/weeks/2026-W43.md`, `frontend/e2e/`, `frontend/package.json`
- **Kiểm tra của người thực hiện:** Local Chrome: `npm run test:e2e` — 4 passed; `npm run build` đạt. [CI run #39698384383](https://github.com/Luong-dung/bt-csdl-web/actions/runs/39698384383): Backend tests, Frontend build, Browser E2E đều passed. DUONG (`nomkjmchi`) approve; PR #37 đã merge vào `main` (commit `60fe5a5`)
- **Trạng thái:** `VERIFIED`

#### AI-2026-W42-DUC-002

- **Ngày:** `2026-10-17`
- **Task/PR:** W42-08 / PR #22
- **Nội dung đã nhờ AI:** Chuẩn bị CI cho backend tests và frontend build trên nhánh riêng, tránh tạo lại workflow đã có
- **Kết quả áp dụng:** Xác nhận workflow CI đã được merge vào `main` qua PR #22; chỉ cập nhật bằng chứng và trạng thái nghiệm thu trong tài liệu, không tạo workflow trùng lặp
- **File/module ảnh hưởng:** `docs/weeks/2026-W42.md`, `docs/AI_WORK_LOG.md`
- **Kiểm tra của người thực hiện:** GitHub Actions run #1 trên PR #22 và run #2 sau khi push vào `main` đều thành công; PR #22 đã merge. Chờ DUONG xác nhận review theo phân công
- **Trạng thái:** `APPLIED`

#### AI-2026-W42-DUC-001

- **Ngày:** `2026-10-17`
- **Task/PR:** W42-07 / PR #23
- **Nội dung đã nhờ AI:** Bổ sung smoke tests cho auth, catalog và teams mà không ảnh hưởng code của thành viên khác
- **Kết quả áp dụng:** Thêm TestClient smoke tests cho auth và luồng đội; tích hợp cùng test nghiệp vụ teams, quyền, catalog và seed từ `main`; cập nhật README và bằng chứng tuần
- **File/module ảnh hưởng:** `backend/tests/test_auth_api.py`, `backend/tests/test_team_smoke_api.py`, `README.md`, `docs/weeks/2026-W42.md`
- **Kiểm tra của người thực hiện:** Sau khi fast-forward tới `main` (`4c6fcb8`), chạy từ `backend`: `python -m pytest -q` — 75 passed, 1 skipped (PostgreSQL-only), 1 deprecation warning; SQLite in-memory, không cần PostgreSQL hoặc `.env`
- **Trạng thái:** `VERIFIED`

## 4. Mẫu bản ghi chi tiết

Sử dụng mẫu này khi yêu cầu có ảnh hưởng lớn đến kiến trúc, database, API hoặc nhiều file:

```markdown
### AI-YYYY-Www-NGUOI-NNN — Tên ngắn của yêu cầu

- **Người thực hiện:** Tên thành viên (`MA`)
- **Ngày gửi:** `YYYY-MM-DD`
- **Task tuần:** `Wxx-yy`
- **Pull Request/commit:** link
- **Mục tiêu:** Vì sao cần nhờ AI
- **Tóm tắt yêu cầu gửi AI:** Nội dung ngắn gọn, không chứa secret
- **Đề xuất chính của AI:** Các hướng hoặc thay đổi được đề xuất
- **Phần đã áp dụng:** Những thay đổi thực tế đã đưa vào code
- **Phần không áp dụng:** Đề xuất bị loại bỏ và lý do
- **File/module ảnh hưởng:** Danh sách file hoặc module
- **Kiểm tra đã chạy:** test, build, migration, review hoặc demo
- **Kết quả kiểm tra:** đạt/thất bại và thông tin liên quan
- **Người review:** Tên reviewer
- **Trạng thái:** `REQUESTED` / `APPLIED` / `VERIFIED` / `REJECTED` / `FOLLOW-UP`
- **Ghi chú:** Rủi ro, việc cần làm tiếp theo
```

## 5. Mẫu ghi nhanh

Ghi dưới mục của mình, bản mới nhất lên đầu:

```markdown
#### AI-YYYY-Www-NGUOI-NNN

- **Ngày:** `YYYY-MM-DD`
- **Task/PR:** `Wxx-yy` / link PR
- **Nội dung đã nhờ AI:** tóm tắt yêu cầu
- **Kết quả áp dụng:** tóm tắt kết quả
- **File/module ảnh hưởng:** danh sách file
- **Kiểm tra của người thực hiện:** test/build/review
- **Trạng thái:** `REQUESTED`
```

## 6. Rà soát cuối tuần

Nhóm trưởng kiểm tra nhật ký cùng với [TEAM_WORK_PLAN.md](./TEAM_WORK_PLAN.md):

- Mỗi task đã dùng AI có bản ghi tương ứng.
- Bản ghi có người thực hiện và link PR/commit.
- Có bằng chứng kiểm tra trước khi đánh dấu `VERIFIED`.
- Không có secret, token, mật khẩu hoặc dữ liệu cá nhân nhạy cảm.
- Thành viên hiểu và trình bày được phần code mình đã áp dụng.
