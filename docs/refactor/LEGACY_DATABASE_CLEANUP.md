# Xử lý thành phần database cũ

| Thành phần | Quyết định | Cách xử lý |
| --- | --- | --- |
| `BE/prisma/schema.prisma`, Prisma Client, DB service, repository hiện có | KEEP | Dùng cho runtime và giữ mapping để đối chiếu khi kết nối được MySQL |
| `BE/prisma/migrations` và ledger MySQL | KEEP | Lưu lịch sử, gỡ lệnh deploy migration khỏi root workflow |
| `BE/database/dmptify_mysql_3nf.sql` | KEEP | File lịch sử vốn chỉ chứa comment. Không có mount init |
| `scripts/database.mjs`, `BE/prisma/seed.ts`, `BE/tsconfig.seed.json` | ARCHIVE | Chuyển bản nguồn sang `docs/database/legacy` dưới dạng văn bản. Thay db:status bằng kiểm tra đọc metadata |
| `BE/.env`, `BE/.env.database.local`, `BE/.env.database.test.local`, mẫu env cũ | ARCHIVE | Các file cũ đã chuyển vào `.mysql-dev/config-archive`, nằm ngoài đường dẫn nạp cấu hình và được Git bỏ qua |
| `BE/docker-compose.mysql.yml` | REFACTOR | Profile tùy chọn dùng volume external và health check SQL có xác thực |
| Fixture catalog, WAV/LRC kiểm thử, mock và test database | KEEP | Giữ kiểm thử cô lập. MySQL E2E cần bật rõ ràng và dùng schema riêng có hậu tố `_test` |
| Collation, indexes và schema thủ công | NEEDS REVIEW | Đối chiếu sau khi có quyền đọc đúng database |

Các báo cáo trong `docs/audit` và `docs/database` ghi lại workflow lịch sử. Dùng README và thư mục `docs/refactor` cho lệnh hiện hành. Khi rollback cấu hình, dùng bản lưu cục bộ và đối chiếu Git diff trước khi chép lại từng file. Khôi phục command hoặc source legacy chỉ khi chủ động quay về workflow cũ. Dữ liệu và volume không cần rollback cho đợt chỉnh sửa này.
