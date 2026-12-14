# Báo cáo kiểm thử database

MySQL Community 8.0.46 trên Windows, loopback 3307. Development ở `dmptify_db`. Integration test dùng `dmptify_test`, test nâng cấp dùng `dmptify_upgrade_test`. SMTP OTP test dùng transport ghi nhận mã trong tiến trình kiểm thử.

| Kiểm tra | Kết quả | Bằng chứng |
| --- | --- | --- |
| Prisma validate, generate, deploy và status | PASS | Prisma Client 6.19.3. Development và test có 4 migration. Ngay cả khi tạo từ schema trống, lần deploy thứ hai báo không còn migration và MySQL có 17 bảng |
| Nâng cấp schema cũ | PASS | Tạo `dmptify_upgrade_test` từ hai migration cũ, thêm user, playlist và AI turn kiểm thử. Deploy mới giữ `upgrade-list` và backfill `upgrade-turn` cho đúng owner |
| Seed idempotent | PASS | Chạy `db:seed` hai lần. MySQL có 5 song, 5 source và 5 artist links, không đổi số lượng |
| Backup và restore | PASS | Dump development, restore vào schema trống `dmptify_restore_test`. Khớp 5 song và đủ 3 records migration của thời điểm backup |
| Restart MySQL | PASS | Trước và sau restart instance native, số users, playlists, likes, qualified listens, preferences ở thời điểm đo là `9, 6, 3, 3, 3` |
| Đăng nhập sau restart MySQL và backend | PASS | Khởi động một tiến trình backend mới đọc `dmptify_test`, đăng nhập tài khoản kiểm thử đã tạo trước restart. HTTP 200, đọc lại 2 playlist riêng, 1 favorite, 1 lượt nghe và mode `SHUFFLE` |
| Readiness khi mất DB | PASS | Khi dừng MySQL, liveness HTTP 200, readiness HTTP 503, catalog HTTP 503. Sau khởi động readiness HTTP 200 |
| MySQL auth OTP | PASS | Đăng ký song song, từ chối login khi pending, sai mã, hết hạn, cấp challenge mới khi resend, consume đồng thời chỉ một lần, reset và thu hồi JWT cũ. [Auth MySQL](../../BE/test/auth-mysql.e2e-spec.ts) |
| MySQL private library và restart backend | PASS | Tạo, reorder, xóa bài, optimistic revision conflict, like song song chỉ một row, đọc từ backend mới sau restart. [Workspace MySQL](../../BE/test/workspace-mysql.e2e-spec.ts) |
| Lượt nghe và ranking | PASS | Start retry giữ cùng session, hoàn tất sớm bị từ chối, hai complete chỉ tăng một lượt, history và ranking trả lại sau restart backend |
| Preferences, AI, Jam và phân quyền | PASS | Lưu enum, volume và crossfade. Guest không ghi vào thư viện chung. Hai tài khoản không đọc/xóa hội thoại chéo. Member Jam bị chặn play của host. Logout cookie từ origin không đúng bị từ chối |
| Thanh toán test và constraint | PASS | Callback có chữ ký test, hai callback chỉ một lần cập nhật VIP. Test vi phạm FK và rollback dữ liệu chèn dở. Không gửi giao dịch đến VNPay |
| FE và BE unit | PASS | `npm.cmd run test:fe` 40/40, `npm.cmd run test:be` 66/66 |
| E2E toàn bộ | PASS | `npm.cmd --prefix BE run test:e2e` 12/12, gồm 5 bài trên MySQL thật |
| Typecheck, lint và build | PASS | TypeScript cả source và test BE, TypeScript FE. ESLint, Oxlint và production build cả hai phía |
| HTTP và Prisma Studio | PASS | FE và Studio trả HTTP 200. BE catalog trả 5 mẫu âm thanh từ MySQL |
| Chrome smoke | PASS | Catalog và HTML audio thật trên localhost. Một phần tử audio, WAV chạy hơn 2 giây, Shuffle và Repeat loại trừ. Khi chuyển sang Login, phần tử audio giữ nguyên. Register Chrome viewport 390 px không tràn, hai trường password |
| Docker Engine runtime | BLOCKED | Không có pipe Docker Engine đang chạy lúc kiểm. Compose config validate thành công. Restart kiểm bằng MySQL Windows native |
| Gmail, Gemini, Google OAuth và thanh toán nhà cung cấp | BLOCKED | Chưa có credentials hoặc môi trường external đã xác nhận. OTP và callback được kiểm bằng transport và khóa dành riêng cho test |
| Chrome/Edge đa thiết bị, YouTube crossfade thực, PiP, Jam audio nhiều trình duyệt, tải lớn | NOT_TESTED | Có kiểm thử store, API, auth và smoke Chrome trong phạm vi trên. Chưa chạy ma trận audio và browser đầy đủ |

Để chạy lại unit/E2E trên máy này, dùng PowerShell tại repo.

```powershell
npm.cmd run test:fe
npm.cmd run test:be
$localTestSettings = ConvertFrom-StringData (Get-Content BE\.env.database.test.local -Raw)
$env:AUTH_TEST_DATABASE_URL = $localTestSettings.AUTH_TEST_DATABASE_URL
npm.cmd --prefix BE run test:e2e
Remove-Item Env:AUTH_TEST_DATABASE_URL
```
