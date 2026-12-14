# Migration Guide

Prisma Migrate quản lý schema. File SQL khởi tạo cũ đã được vô hiệu hóa và chưa được Compose mount. `schema.reference.sql` là bản trích metadata dùng để tra cứu.

```powershell
npm.cmd run db:status
npm.cmd run db:migrate
npm.cmd run db:generate
```

Dùng URL migration trong biến `MIGRATION_DATABASE_URL` hoặc `BE/.env.database.local`. Chỉ dùng URL của schema đích đã kiểm tra. Script deploy dùng `prisma migrate deploy` và không yêu cầu shadow database.

## Tạo migration tiếp theo

1. Kiểm tra branch và migration status. Backup schema/dữ liệu trước thay đổi.
2. Chỉnh `BE/prisma/schema.prisma` và chạy `npm.cmd --prefix BE run prisma:validate`.
3. Chạy `prisma migrate dev --create-only` với URL của database phát triển có thể bỏ qua và shadow database riêng, hoặc dùng `prisma migrate diff --from-schema-datamodel <schema-trước> --to-schema-datamodel BE/prisma/schema.prisma --script` để so hai schema. Lưu SQL đã review vào một thư mục migration mới.
4. Diễn tập fresh database và bản sao upgrade. Kiểm tra count, constraint, FK, quyền owner, drift và chạy lại `db:migrate` để kiểm tra ledger. Sau đó mới áp dụng môi trường đích hợp lệ.
5. Với schema cũ được tạo từ SQL mà chưa có ledger, đối chiếu từng migration trên bản sao, kiểm tra dữ liệu, rồi cân nhắc Prisma baseline. Chỉ đánh dấu applied sau khi cấu trúc tương ứng đã được kiểm tra. Khi có drift, giữ nguyên database và thiết kế migration bổ sung.

Migration `20261211090000_persistent_music_workspace` thêm bảng/cột, chuyển mặc định playlist sang private và backfill AI có owner. Trạng thái public và ID của playlist hiện hữu được bảo toàn. Migration `20261211110000_case_sensitive_music_sources` giữ ký tự hoa thường của external ID trong unique constraint. Các migration mới không chứa lệnh xóa bảng. DDL MySQL có thể tự commit theo câu lệnh. Khi deploy dở, kiểm ledger và cấu trúc rồi chọn phương án phục hồi từ bản sao hoặc sửa tiếp bằng migration được duyệt. [Backup](BACKUP_RESTORE.md) · [Kết quả kiểm thử](DATABASE_TEST_REPORT.md)
