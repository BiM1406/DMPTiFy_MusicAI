# Cấu hình và vận hành

Chạy các lệnh từ root. Nếu `.env` chưa có, dùng `Copy-Item .env.example .env` rồi cập nhật cấu hình thật tại máy. Production nên cấp biến môi trường qua hệ thống triển khai. Backend và Prisma tìm file root theo vị trí module. Next.js chỉ đọc `NEXT_PUBLIC_API_URL` và `NEXT_PUBLIC_GOOGLE_CLIENT_ID` từ file root. Build lại frontend khi đổi giá trị public dùng trong bundle.

```powershell
npm.cmd run db:validate
npm.cmd run db:generate
npm.cmd run db:status
npm.cmd run dev
```

Trong BE có thể chạy `npm.cmd run start:dev`, `npm.cmd run prisma:validate` và `npm.cmd run prisma:generate`. Trong FE có thể chạy `npm.cmd run dev`. Production dùng `npm.cmd run build` tại root, `npm.cmd --prefix BE run start:prod` và `npm.cmd --prefix FE start`. Backend production yêu cầu `NODE_ENV=production` và JWT secret riêng.

Node.js 24 cung cấp bộ đọc dotenv. Khi dùng password MySQL chứa ký tự dành riêng trong URL, percent-encode phần username hoặc password, giữ nguyên cú pháp URL. Dùng origin backend có hậu tố `/api` cho `NEXT_PUBLIC_API_URL`, còn `FRONTEND_URL` là origin của frontend.

SMTP nhận `SMTP_SECURE=true` cho TLS trực tiếp, thường trên cổng 465. Cổng 587 mặc định yêu cầu STARTTLS. Thiếu hoặc sai cài đặt SMTP/OTP khiến endpoint liên quan báo lỗi cấu hình. VNPay production cần mã merchant, secret và hai URL HTTPS. Resend báo lỗi giao hàng khi thiếu credential hoặc provider từ chối. Billing giữ kết quả giao dịch đã ghi nhận.

Nếu MySQL chạy bên ngoài Docker, dùng trực tiếp địa chỉ mà backend truy cập được. Với container đã tồn tại, dùng cơ chế quản lý container hiện tại. Compose profile `existing-mysql` chỉ dành cho volume đã khởi tạo tương thích MySQL 8.4. `npm.cmd run docker:config` kiểm tra cấu hình mà không khởi động container. Điền đúng tên volume trước khi vận hành profile này.
