# Khởi động DMPTiFy với MySQL

Lệnh chạy tại thư mục gốc bằng PowerShell. Môi trường đã triển khai dùng MySQL Community Server **8.0.46**, instance Windows dành riêng cho dự án, địa chỉ **127.0.0.1:3307**. Dữ liệu nằm ở `.mysql-dev/data`. Service Windows cũ ở cổng 3306 được giữ riêng.

```powershell
npm.cmd run db:start
npm.cmd run db:status
npm.cmd run db:migrate
npm.cmd run db:generate
npm.cmd run db:seed
```

Chạy hai terminal cho ứng dụng.

```powershell
npm.cmd run dev:be
```

```powershell
npm.cmd run dev:fe
```

Mở [DMPTiFy](http://localhost:3000). Kiểm tra [backend readiness](http://localhost:3001/api/v1/health/ready). Liveness tại `/api/v1/health/live` chỉ xác nhận tiến trình.

## MySQL Workbench và DBeaver

| Trường | Giá trị |
| --- | --- |
| Connection name | DMPTiFy Development |
| Driver và protocol | MySQL · Standard TCP/IP |
| Host, port | `127.0.0.1`, `3307` |
| Default schema | `dmptify_db` |
| Username | `dmptify_user` |
| Vị trí mật khẩu local | Phần password của `DATABASE_URL` trong `BE/.env.database.local` |

Trong SQL Editor chạy `SELECT VERSION();` và `SHOW TABLES FROM dmptify_db;`. Prisma Studio dùng tài khoản ứng dụng và chạy tại [http://localhost:5555](http://localhost:5555) sau lệnh sau.

```powershell
npm.cmd run db:studio
```

## Environment

- `BE/.env.database.local` chứa kết nối runtime và migration trên máy này. `BE/.env.database.test.local` có URL riêng cho test. Quản lý các file này như credentials local. `BE/.env` hiện tại vẫn là nơi đặt SMTP, Google, Gemini và các tích hợp đã cấu hình.
- Cookie phiên dùng HttpOnly, SameSite Lax và Secure trong production. Cấu hình frontend và backend dùng cùng site. Khi phát triển dùng `localhost` nhất quán trên cổng 3000 và 3001. `FRONTEND_URL` phải là origin thật của FE.
- Gmail yêu cầu `SMTP_USER`, `SMTP_PASS` và cấu hình `OTP_SECRET` ngẫu nhiên riêng. Khi SMTP thiếu, registration/reset báo dịch vụ không khả dụng. Logout hiện thu hồi mọi JWT đã phát cho tài khoản.
- Gemini, YouTube và VNPay yêu cầu cấu hình nhà cung cấp. Kết quả fallback AI do engine nghiệp vụ phía server và được đánh dấu. Catalog seed là mẫu phát triển có nhãn rõ.

## Docker trên máy khác

Sao chép `BE/.env.docker.example` thành `BE/.env.docker.local` và tạo hai mật khẩu ngẫu nhiên riêng. Khi máy chưa có cấu hình native, `npm.cmd run db:start` gọi Compose với file đó. Container `dmptify_mysql` dùng named volume `dmptify_mysql_dev_data` theo project Compose và MySQL 8.4. Chọn host port trống trong env. MySQL tạo database và tài khoản bootstrap. Tạo tài khoản runtime chỉ có SELECT/INSERT/UPDATE/DELETE và tài khoản migration riêng cho đúng schema, rồi khai báo hai URL trong `BE/.env.database.local`. Tài khoản do entrypoint Docker cấp ban đầu có quyền rộng trong schema, nên dùng làm tài khoản migration hoặc hạ quyền trước khi dùng làm runtime. 

Docker Engine trên máy audit không chạy. Compose đã qua validate cấu hình. Khi chuyển sang Docker trên cùng máy, dừng instance native trước để tránh xung đột cổng. `npm.cmd run db:stop` dừng instance native hoặc container đã cấu hình và giữ dữ liệu. [Migration](MIGRATION_GUIDE.md) · [Backup và khôi phục](BACKUP_RESTORE.md)
