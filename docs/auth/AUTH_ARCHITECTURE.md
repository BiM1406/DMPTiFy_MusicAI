# Kiến trúc xác thực

Next.js App Router có layout riêng cho năm trang xác thực. Layout gốc giữ MusicWorkspace và BottomPlayer trong cùng cây React. Portal ẩn workspace khỏi màn hình và thứ tự focus trong khi mở. Portal dùng token giao diện Light, Dark, Glass và System. Bố cục Grid đặt bìa vinyl và biểu mẫu ở hai cột độc lập, chuyển sang một cột khi màn hình hẹp.

NestJS tái sử dụng AuthModule, PasswordService (scrypt), JwtTokenService và JwtAuthGuard. Đăng ký lưu họ tên và hash vào challenge rồi chỉ tạo User sau khi xác thực. Mỗi email và mục đích có một challenge hiện tại. HMAC SHA-256 ràng buộc mã với ID và mục đích. MySQL dùng transaction Serializable với retry khi tranh chấp để xoay mã, đếm lần sai và tiêu thụ mã cùng thay đổi tài khoản. Lần gửi kế tiếp dọn các hàng quá hạn trên 24 giờ.

JWT giữ hợp đồng Bearer. Người dùng cũ mặc định ACTIVE, sessionVersion 0. JWT cũ thiếu claim sv vẫn hợp lệ ở version 0. Đặt lại mật khẩu tăng sessionVersion trong transaction, khiến JWT trước đó bị từ chối. Remember Me dùng localStorage và TTL cấu hình, phiên thường dùng sessionStorage và TTL tối đa một giờ. Kiến trúc hiện tại dùng access token, logout xóa token phía trình duyệt. Refresh rotation và thu hồi từng token khi logout chưa có.

Google dùng nút Identity Services và xác thực ID token trên backend. Tự liên kết email chỉ khi Google có thẩm quyền cho Gmail hoặc Workspace và tài khoản chưa liên kết subject khác. Tài khoản Google cũ vẫn truy cập theo subject được lưu. Đăng nhập Google giả lập chỉ có trong môi trường test.

Giới hạn gửi theo email và mục đích nằm trong MySQL. Giới hạn IP được áp dụng theo API trên mỗi instance Nest. Forgot Password trả ACK chung cho email tồn tại, email không tồn tại và tài khoản chỉ dùng Google. Email khôi phục được gửi bất đồng bộ sau khi đặt challenge. Gửi email trong tiến trình Nest chưa có hàng đợi bền vững.
