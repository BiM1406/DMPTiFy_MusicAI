# Kết quả kiểm thử refactor

Nhánh `demo` đồng bộ với `origin/demo` lúc bắt đầu. Index sạch, working tree có nhiều thay đổi chưa stage và nhiều file untracked. Kiểm tra trước refactor dùng bản dependencies đã có.

| Hạng mục | Baseline | Sau refactor |
| --- | --- | --- |
| FE build, lint, typecheck | PASS | PASS |
| BE build, lint, typecheck | PASS | PASS |
| FE unit | PASS 41/41 | PASS 41/41 |
| BE unit | PASS 66/66 | PASS 69/69 |
| E2E cô lập backend | PASS 7/7 | PASS 7/7 |
| E2E MySQL | NOT_TESTED, 6 ca không chạy | BLOCKED, 6 ca không chạy |
| Prisma validate và generate | NOT_TESTED | PASS |
| Readiness khi MySQL không truy cập được, không fallback sang memory | PASS trong unit | PASS trong unit và smoke HTTP |
| Root dotenv khi backend chạy từ cwd khác | NOT_TESTED | PASS |
| Root `npm.cmd run dev` | NOT_TESTED | PASS cho khởi động FE và BE, HTTP 200 ở login/liveness |
| Dọn toàn bộ tiến trình con khi một app dev dừng đột ngột trên Windows | NOT_TESTED | BLOCKED trong môi trường kiểm thử. Sandbox từ chối `taskkill`. Lần chạy ngoài sandbox gặp EPERM trên cache Next dev |
| Thiếu biến bắt buộc, sai kiểu SMTP/OTP và production | Có bộ test baseline | PASS trong unit cho các ca được bổ sung |
| Quét secret trong output client | NOT_TESTED | PASS. 13 JS assets, 6 giá trị backend đủ dài |
| Cú pháp Docker Compose | NOT_TESTED | PASS với `config --quiet`. Docker daemon chưa kết nối được |
| Prisma db pull, FK và schema runtime | NOT_TESTED | BLOCKED bởi đích MySQL chưa xác nhận và kết nối từ chối |
| Gmail, OAuth, Gemini, YouTube và VNPay live | NOT_TESTED | NOT_TESTED |
| Chrome desktop/mobile khi API bị chặn | NOT_TESTED | PASS. Sáu route ở 1440×900 và 390×844, không tràn ngang ở root hoặc có lỗi JavaScript chưa xử lý. Form login, register và forgot-password có input email |
| Layout, playback và tài khoản trên trình duyệt với catalog thật | NOT_TESTED | BLOCKED do kết nối MySQL và provider chưa xác minh |
| Load test và memory profiling kéo dài | NOT_TESTED | NOT_TESTED |

Popover, useTabVisibility và lỗi kiểu supertest được kiểm tra lại bằng lint/typecheck. Guest isolation đã qua test frontend. Các ca liên quan ownership/privacy, quyền host/member và lượt nghe trùng cần chạy lại với schema MySQL cô lập để nghiệm thu runtime.

Khi đã có schema test riêng, điền `AUTH_TEST_DATABASE_URL` rồi chỉ bật E2E MySQL trong phiên chạy kiểm thử.

```powershell
$env:DMPTIFY_RUN_MYSQL_TESTS = '1'
npm.cmd run test:e2e
Remove-Item Env:DMPTIFY_RUN_MYSQL_TESTS
```

## File trong đợt refactor

| Nhóm | Thay đổi |
| --- | --- |
| Workflow | `package.json`, `BE/package.json`, `FE/package.json`, `scripts/dev.mjs`, `scripts/database-status.mjs` |
| Env, Prisma và Compose | `.gitignore`, `.env.example`, `FE/next.config.ts`, `BE/prisma.config.ts`, `BE/docker-compose.mysql.yml`, `BE/src/config/env.config.ts` và test cấu hình |
| Backend | `BE/src/main.ts`, OTP, AuthMail, Google OAuth, Billing, Notifications và các unit test liên quan |
| Kiểm thử MySQL | `BE/test/isolated-mysql.ts`, `BE/test/auth-mysql.e2e-spec.ts`, `BE/test/workspace-mysql.e2e-spec.ts` |
| File rời vị trí cũ | `BE/.env`, `BE/.env.database.local`, `BE/.env.database.test.local`, `BE/.env.example`, `BE/.env.docker.example`, `scripts/database.mjs`, `BE/prisma/seed.ts`, `BE/tsconfig.seed.json` |
| Tài liệu | `README.md`, `docs/refactor`, mã lưu trữ trong `docs/database/legacy` |

## Nghiệm thu

| Tiêu chí | Kết quả |
| --- | --- |
| 1–2. Một file runtime root và một file mẫu | PASS. Các file cấu hình cũ đã rời đường dẫn nạp |
| 3. FE/BE dùng cấu hình root | PASS. Đã build FE và thử bộ nạp BE từ cwd khác |
| 4. Prisma kết nối đúng MySQL thủ công | BLOCKED |
| 5–8. Workflow không tạo/reset/seed, không sửa dữ liệu và không fallback DB | PASS cho workflow và lần chạy này. Smoke xác nhận mode Prisma khi database không sẵn sàng |
| 9–10. Catalog thật và chức năng đầy đủ | BLOCKED cho kiểm thử đầu cuối với MySQL thật và provider. Unit, E2E cô lập và rà code đã thực hiện |
| 11. Giao diện | PASS cho phạm vi diff và smoke layout. Chưa so sánh hình ảnh pixel-level |
| 12–13. Secret trong bundle và Git | PASS cho các giá trị đã quét và Git diff của đợt này. Legacy JWT cần rotate |
| 14. Build và test | PASS cho build, lint, typecheck, unit và E2E cô lập. BLOCKED cho E2E MySQL |
| 15. Tài liệu | PASS. Đã ghi lại cả cấu hình, archival, rollback và phạm vi bị chặn |

Việc nghiệm thu vẫn mở. Xem [đích MySQL và mapping](DATABASE_FIRST_INTEGRATION.md), [cách chạy](ENVIRONMENT_CONFIGURATION.md), [archive và rollback](LEGACY_DATABASE_CLEANUP.md).
