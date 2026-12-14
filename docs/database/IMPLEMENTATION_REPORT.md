# Báo cáo triển khai MySQL và tích hợp hệ thống

## Môi trường thực tế

| Mục | Kết quả triển khai |
| --- | --- |
| Git | `demo`, baseline `720d662`. Không commit hoặc push |
| Engine | MySQL Community Server 8.0.46, Prisma 6.19.3 |
| Kết nối | `127.0.0.1:3307/dmptify_db`, user `dmptify_user`, ứng dụng tại localhost:3000 |
| Lưu trữ | Native Windows, datadir riêng `.mysql-dev/data`. Cấu hình Docker khai báo container `dmptify_mysql` và named volume `dmptify_mysql_dev_data` |
| Schema | 16 bảng nghiệp vụ, 1 ledger. 4 model kế thừa giữ nguyên, 4 mở rộng, 8 mới |
| Migration | 4 migration. Development, test và bản sao nâng cấp có migration history |
| Credentials | Runtime và migrate tách user, lưu ở `BE/.env.database.local`. Các credential đã có trong `BE/.env` được giữ lại |

## Luồng đã nối dữ liệu

- Auth, profile và OTP dùng User/AuthOtpChallenge. Client web dùng HttpOnly cookie. Bearer API giữ tương thích. Session version làm logout và password reset thu hồi rộng theo tài khoản.
- Catalog, search, sources và ranking dùng dữ liệu MySQL. Seed chỉ chạy thủ công. Guest nghe qua API, playlist tạm giữ theo tab, favorite tạm theo trạng thái client và AI guest không được ghi vào history.
- Playlist mới private, explicit visibility, membership theo thứ tự và revision để chặn ghi đè. Favorite có PUT idempotent. Lượt nghe đủ điều kiện mới tăng counter, mỗi session chỉ qualify một lần. Lịch sử và preferences đọc theo owner.
- AI có danh sách, đọc và xóa conversation. Cặp prompt/reply lưu cùng lần tạo playlist AI nếu yêu cầu qua API. Jam dùng auth và membership do server xác minh, queue có thứ tự, revision, TTL và SSE.
- VNPay chỉ nhận cấu hình merchant hợp lệ, tạo đơn theo người dùng, xác minh chữ ký/mã merchant/amount/status và nhận callback một lần trong transaction. Redirect chỉ phản ánh trạng thái chữ ký. Một gói VIP hiện hữu dùng User và PaymentTransaction.

## Các nhóm file

| Nhóm | File được tạo hoặc thay đổi |
| --- | --- |
| Vận hành | `.gitignore`, `package.json`, `scripts/database.mjs`, `BE/package.json`, `BE/.env.example`, `BE/.env.docker.example`, `BE/docker-compose.mysql.yml`, `BE/tsconfig.seed.json` |
| Dữ liệu | `BE/prisma/schema.prisma`, `BE/prisma/seed.ts`, hai migration mới và `migration_lock.toml`. `BE/database/dmptify_mysql_3nf.sql` được vô hiệu hóa và helper seed legacy được bỏ |
| Backend | `BE/src/database/database.service.ts`, `BE/src/config/env.config.ts`, `BE/src/app.controller.ts`, middleware/filter, domain DTO và modules auth, billing, catalog, docs, ai-mood, jam, youtube |
| Backend mới | `session-cookie.ts`, `listening.controller.ts`, `listening.service.ts`, `persistent-jam.service.ts`, `BE/test/workspace-mysql.e2e-spec.ts` |
| Frontend | Workspace, account/Jam/AI/auth/playlist UI, Popover, Audio/Auth/Jam stores, API client, music types, các hook sync/playback/navigation/PiP. Dữ liệu mẫu FE chuyển sang `FE/tests/fixtures/mock-songs.ts` |
| Kiểm thử và docs | BE config/database/AI/billing/catalog unit và App/Pillars E2E, ba file Node test FE, tài liệu và SQL tham chiếu trong thư mục hiện tại |

```powershell
git status --short --branch --untracked-files=all
git diff --stat
git diff --name-status
```

Các file audit từ lượt trước vẫn ở `docs/audit`.

## Phạm vi còn lại

- Người dùng cần SMTP riêng để nhận OTP qua Gmail trong môi trường development. Các dịch vụ ngoài thiếu bằng chứng dùng credential thật. Payment flow từ chối cấu hình mẫu.
- Genre và admin catalog, token refresh theo thiết bị, lịch giữ/xóa dữ liệu tự động, resume playlist theo account và lịch sử message Jam chưa có trong luồng hiện tại. Queue Jam là snapshot JSON thay vì bảng membership từng track. UI audio dùng nguồn mặc định của Song và endpoint sources cho metadata mở rộng.
- Phiên nghe kiểm định thời gian do trình duyệt quan sát và thời gian tường server. Kiến trúc này chưa chứng minh nguồn âm thanh đã được phát tại máy người dùng.
- Browser smoke chỉ đo Chrome và WAV local. Các phiên YouTube/Chrome/Edge/PiP/nhạc nhiều máy vẫn cần kiểm thử riêng.

[Thiết lập](DATABASE_SETUP.md) · [Kết quả test](DATABASE_TEST_REPORT.md) · [Schema và ERD](DATABASE_SCHEMA.md)
