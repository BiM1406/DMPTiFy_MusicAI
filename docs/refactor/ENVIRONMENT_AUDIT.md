# Kiểm kê biến môi trường

Trước refactor, Nest đọc `BE/.env` rồi ghi đè bằng `BE/.env.database.local` trong development. Script phát triển cũng nạp file local. Prisma CLI thường đọc theo thư mục chạy. Cấu hình test MySQL và Compose có file riêng. Sau refactor, ứng dụng và CLI lấy cấu hình từ `.env` ở root. Biến do hệ điều hành hoặc môi trường triển khai cấp có độ ưu tiên cao hơn.

| Biến | Nguồn trước đây | Consumer | Phân loại | Yêu cầu và mặc định | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| `PORT` | BE/.env | Nest | Server | Tùy chọn, 3001 | Giữ |
| `NODE_ENV` | BE/.env hoặc tiến trình | Nest, Next và runner | Server | Tùy chọn, development cho Nest | Giữ. Production nên đặt trên tiến trình |
| `FRONTEND_URL` | BE/.env | Nest CORS, auth, billing | Server | Tùy chọn, http://localhost:3000 | Giữ |
| `NEXT_PUBLIC_API_URL` | Tiến trình FE | API client | Public | Tùy chọn, http://localhost:3001/api | Allowlist |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Tiến trình FE | Auth frontend | Public | Cần khi bật Google OAuth | Allowlist |
| `DATABASE_URL` | BE/.env và BE/.env.database.local | Nest, Prisma | Secret | Bắt buộc cho MySQL | Trùng. Giữ nguồn development có ưu tiên cao hơn trong root |
| `DB_MODE` | BE/.env và BE/.env.database.local | Nest | Server | MySQL ngoài test, memory mặc định trong test | Trùng. Bỏ khỏi file runtime, giữ khả năng chọn MySQL hoặc memory trong test |
| `JWT_SECRET` | BE/.env | Auth | Secret | Bắt buộc ngoài test. Production tối thiểu 32 ký tự | Giữ cấu hình dev hiện hành. Production từ chối secret mẫu |
| `JWT_EXPIRES_IN_SECONDS` | BE/.env | Auth | Server | Tùy chọn, 86400 | Giữ |
| `GOOGLE_CLIENT_ID` | BE/.env | Xác minh audience OAuth | Public | Cần khi bật Google OAuth | Giữ, dùng cùng ID với frontend |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | BE/.env.example hoặc tiến trình | AuthMail | Server | Tùy chọn, smtp.gmail.com, 587, false | Giữ |
| `SMTP_USER`, `SMTP_PASS` | BE/.env.example hoặc tiến trình | AuthMail | Secret | Cần để gửi email OTP | Giữ |
| `SMTP_FROM_NAME`, `SMTP_FROM_EMAIL` | BE/.env.example hoặc tiến trình | AuthMail | Server | Tùy chọn, DMPTiFy và SMTP_USER | Giữ |
| `OTP_SECRET` | BE/.env.database.local | OTP | Secret | Cần cho OTP, tối thiểu 32 ký tự | Giữ |
| `OTP_EXPIRES_SECONDS`, `OTP_RESEND_COOLDOWN_SECONDS`, `OTP_MAX_ATTEMPTS`, `OTP_MAX_SENDS_PER_HOUR` | BE/.env.example hoặc tiến trình | OTP | Server | Tùy chọn, lần lượt 300, 60, 5, 5 | Giữ |
| `GEMINI_API_KEY`, `YOUTUBE_API_KEY` | BE/.env | AI, nhạc | Secret | Tùy chọn, cần cho provider tương ứng | Giữ |
| `GEMINI_MODEL` | BE/.env | Gemini | Server | Tùy chọn, gemini-2.5-flash | Giữ |
| `VNPAY_TMN_CODE`, `VNPAY_URL`, `VNPAY_RETURN_URL` | BE/.env | Thanh toán | Server | Production cần khai báo URL HTTPS | Giữ |
| `VNPAY_HASH_SECRET` | BE/.env | Ký và kiểm tra IPN | Secret | Cần khi bật VNPay | Giữ |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | BE/.env | Media | Server, Secret, Secret | Tùy chọn, cần cả bộ để upload | Giữ |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | BE/.env | Thông báo | Secret, Server | Tùy chọn, cần API key để gửi | Giữ |
| `AUTH_TEST_DATABASE_URL` | BE/.env.database.test.local | MySQL E2E | Secret | Chỉ cần cho E2E MySQL có chủ đích | Giữ |
| `DMPTIFY_RUN_MYSQL_TESTS` | Tiến trình | MySQL E2E | Server | Mặc định tắt, `1` để bật | Thêm |
| `MYSQL_EXISTING_VOLUME`, `MYSQL_HOST_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` | Compose và BE/.env.docker.example | Profile MySQL đã khởi tạo | Server, riêng mật khẩu là Secret | Tùy chọn với runtime native. Health check profile cần tài khoản | Giữ hoặc thêm cho Compose |
| `MYSQL_ROOT_PASSWORD`, `MIGRATION_DATABASE_URL`, `TEST_MIGRATION_DATABASE_URL`, `UPGRADE_MIGRATION_DATABASE_URL`, `DMPTIFY_MYSQL_BIN` | Mẫu Compose, file local hoặc shell | Khởi tạo, migration và native launcher cũ | Secret hoặc Server | Đã rời workflow runtime | Lưu cấu hình cũ cục bộ |

Jam Room dùng SSE. Rate limit và cache nội bộ hiện vận hành theo tham số trong code. Repo không có Dockerfile ứng dụng hoặc workflow CI để chuyển cấu hình.
