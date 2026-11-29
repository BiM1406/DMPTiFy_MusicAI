# Audit xác thực DMPTiFy

NestJS dùng Prisma/MySQL và JWT Bearer, với trình xác thực tra cứu lại tài khoản trên mỗi yêu cầu. Mật khẩu đã dùng scrypt. Google Identity gửi ID token, backend kiểm tra audience và email_verified. Dự án chưa có refresh token.

Trước refactor, đăng ký tạo User và cấp JWT ngay. Schema thiếu bảng challenge và phiên bản phiên. AuthModal cũ từng dùng pseudo-element trang trí tuyệt đối trong dialog có giới hạn chiều rộng, nên khu vực banner và form không được phân chia trong layout. Working tree hiện tại đã có PanelDialog, nhưng vẫn gắn auth với shell phát nhạc.

Giữ hợp đồng Bearer và hồ sơ. Tách đăng ký chưa xác thực thành bản ghi challenge chứa hash mật khẩu. MySQL chịu trách nhiệm lưu OTP và đồng bộ các yêu cầu. Các route xác thực dùng layout riêng và shell nghe nhạc tồn tại ở layout gốc.
