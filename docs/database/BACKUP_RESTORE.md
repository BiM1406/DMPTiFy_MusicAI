# Backup và khôi phục

Ở instance Windows dành riêng cho dự án, chạy từ root.

```powershell
npm.cmd run db:backup
```

Script gọi `mysqldump --single-transaction`, bỏ câu lệnh xóa bảng và ghi file vào `.mysql-dev/backups`. File backup có dữ liệu ứng dụng và phải được bảo vệ như database thật. `.mysql-dev/admin.cnf` chứa thông tin quản trị local và nằm ngoài Git.

Khôi phục trước tiên vào **schema mới và trống**. Điều chỉnh tên file và schema đích trong ví dụ. Không chỉ định database ứng dụng đang dùng.

```powershell
$mysqlClient = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe'
$dbClientConfig = (Resolve-Path .mysql-dev\admin.cnf).Path
$dumpPath = (Resolve-Path .mysql-dev\backups\dmptify-<timestamp>.sql).Path.Replace('\', '/')
& $mysqlClient "--defaults-extra-file=$dbClientConfig" --execute 'CREATE DATABASE dmptify_restore_new CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;'
& $mysqlClient "--defaults-extra-file=$dbClientConfig" --database=dmptify_restore_new "--execute=source $dumpPath"
& $mysqlClient "--defaults-extra-file=$dbClientConfig" --database=dmptify_restore_new --execute 'SHOW TABLES; SELECT COUNT(*) FROM _prisma_migrations;'
```

Thay `dmptify-<timestamp>.sql` bằng tên thật trước khi chạy. So row counts và thử truy vấn ở bản restore trước khi chuyển kết nối. Với Docker, dùng `mysqldump` trong container với tài khoản được cấp quyền, cấu hình client bảo vệ riêng và cùng các tùy chọn `--single-transaction --skip-add-drop-table --no-tablespaces`. Lưu dump vào nơi có quyền truy cập phù hợp. Không đưa mật khẩu vào tham số command line.

Restore development đã được diễn tập vào `dmptify_restore_test`. Bản restore có 5 bài và 3 records migration, khớp với bản dump đã tạo.
