# Cấu hình gửi OTP

Đặt cấu hình ở `BE/.env` hoặc biến môi trường của tiến trình backend, dùng tên biến trong `BE/.env.example`. Cấu hình MySQL đang hoạt động trước khi bật luồng email. Dùng `migrate deploy` để áp dụng migration bổ sung. Khi chạy phát triển, có thể dừng tiến trình backend trước khi sinh lại Prisma Client nếu Windows đang giữ DLL của Prisma.

```powershell
cd BE
npm.cmd ci
npm.cmd exec -- prisma migrate deploy
npm.cmd run prisma:generate
npm.cmd run start:dev
```

Backend mặc định ở cổng 3001. Ở terminal thứ hai chạy `npm.cmd run dev:fe` từ gốc repository và mở `http://localhost:3000/login`.

Để hiển thị nút Google, đặt `NEXT_PUBLIC_GOOGLE_CLIENT_ID` ở frontend và `GOOGLE_CLIENT_ID` ở backend theo cùng một OAuth client. Cấu hình origin frontend trên Google Cloud.

Cấu hình Gmail dùng `smtp.gmail.com`, cổng 587 và `SMTP_SECURE=false` để bắt buộc STARTTLS. Với cổng 465 dùng `SMTP_SECURE=true`. Điền địa chỉ Gmail vào `SMTP_USER`. Điền App Password của tài khoản gửi vào `SMTP_PASS` và giữ địa chỉ gửi thuộc tài khoản hoặc alias được cấp phép. Gmail yêu cầu tài khoản đủ điều kiện và bật xác minh hai bước để tạo App Password. Xem [hướng dẫn App Password của Google](https://support.google.com/accounts/answer/185833).

Đặt `OTP_SECRET` riêng, ngẫu nhiên và tối thiểu 32 ký tự. OTP cố định 6 chữ số. Backend mặc định hết hạn 300 giây, chờ gửi lại 60 giây, tối đa 5 lần sai trên mỗi mã và 5 lần cấp mã trong một giờ trên mỗi email và mục đích. FE dùng thời gian đồng bộ với phản hồi backend để hiển thị đếm ngược.

Chạy bộ e2e với `AUTH_TEST_DATABASE_URL` trỏ đến database MySQL kiểm thử đã migrate. Bộ kiểm thử dùng transport giữ mã trong bộ nhớ nên chạy được mà không gửi Gmail.
