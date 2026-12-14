# Kết quả kiểm thử Authentication Portal

| Kiểm tra | Kết quả |
|---|---|
| Build production và TypeScript NestJS | Đạt |
| Build production và TypeScript Next.js | Đạt. Năm route xác thực được tạo trong build |
| Prisma validate | Đạt |
| Lint BE và lint riêng nhóm file Auth FE | Đạt |
| Lint toàn frontend | Còn 2 lỗi có sẵn trong Popover và useTabVisibility, cùng cảnh báo BottomPlayer |
| Unit BE | 66/66 |
| Unit FE | 33/33 |
| E2E BE | 8/8, gồm bộ kiểm thử MySQL riêng và các bài catalog, auth/RBAC, AI, Jam và VNPay hiện có theo phạm vi suite |
| Migration | Cả hai migration chạy thành công trên MySQL 8.0 kiểm thử ở cổng riêng |
| HTTP dev | Năm route xác thực trả HTTP 200 |

Bộ OTP kiểm tra digest, từ chối thiếu đồng ý, hết hạn, giới hạn nhập sai, cooldown, xoay challenge, purpose không khớp, lỗi transport, khôi phục với email không có tài khoản và tăng version phiên. Bộ e2e với MySQL xác minh hai yêu cầu đăng ký đồng thời, từ chối đăng nhập khi đang chờ xác thực, chặn xác minh song song tiêu thụ cùng một mã và từ chối JWT cũ sau reset. Email test đi qua transport trong bộ nhớ.

Chrome headless kiểm tra năm route với tám kích thước màn hình, năm kích thước CSS tương đương zoom và bốn trạng thái theme, tổng cộng 800 trường hợp. Đã đo bề ngang tài liệu và khoảng cách giữa branding và form. Verify và Reset dùng dữ liệu challenge cục bộ trong phiên để đo form OTP. Đã xác minh node audio tồn tại xuyên suốt thao tác mở Login từ Header và trở lại workspace. Xem [Login desktop](login-desktop.png) và [OTP mobile](verify-email-mobile.png).

Gửi Gmail và Google Identity thực tế chưa được xác minh. Môi trường ứng dụng cần cấu hình SMTP và kết nối MySQL đã migrate. Kiểm thử browser chưa đo bàn phím ảo trên thiết bị vật lý, zoom native của trình duyệt hoặc âm thanh đang phát từ nguồn YouTube khi đổi route.
