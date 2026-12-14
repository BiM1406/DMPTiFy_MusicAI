# Công việc đã thực hiện trên DMPTiFy

## Giao diện nghe nhạc

- Rà soát và chỉnh bố cục App Shell cho desktop và mobile, với vùng riêng cho thanh phát nhạc, nội dung, Karaoke và các panel.
- Chuẩn hóa Liquid Glass, theme, layout của Discover, tìm kiếm, thẻ bài hát, sidebar, AI Chat và Jam. Thêm panel hàng phát dùng queue hiện có.
- Cập nhật Mini Player trong tab và Document Picture-in-Picture với chung trạng thái phát, thanh tiến độ, âm lượng, theme và điều khiển. Giữ player trong layout gốc để chuyển vào trang xác thực rồi quay lại.

## Authentication Portal

- Thêm Login, Register, Verify Email, Forgot Password và Reset Password với layout riêng. Giữ luồng đăng nhập email và Google Identity, kết hợp return URL nội bộ đã kiểm tra.
- Bổ sung xác thực và khôi phục bằng OTP, migration Prisma/MySQL, transport Gmail SMTP qua Nodemailer và thu hồi JWT cũ sau đổi mật khẩu. Backend lưu HMAC của mã, giới hạn lượt thử và lượt gửi, đồng thời tiêu thụ mã trong transaction.
- Sửa challenge trong session để Verify Email phân biệt thiếu dữ liệu, hết hạn, gửi lỗi và xác thực thành công. Hiển thị email đã che và giữ mốc countdown khi tải lại.
- Tinh chỉnh Register với một nút hiện mật khẩu trên mỗi ô, viền focus dùng chung, lỗi theo từng trường, bước đăng ký có đường nối và nút gửi chỉ bật khi form hợp lệ. Đĩa quay tự động 12 giây/vòng ở chế độ thường, sóng âm dùng CSS và hỗ trợ Giảm chuyển động.

## Chế độ phát

- Gom Normal, Shuffle, Repeat All và Repeat One vào một trạng thái. Đồng bộ giữa Main, Mini, PiP và Now Playing, lưu chế độ khi tải lại trang.
- Shuffle giữ hàng đợi gốc, lịch sử Previous và cùng bài kế tiếp cho nạp trước và crossfade. Repeat One chỉ lặp khi kết thúc tự nhiên và hủy crossfade đang chuẩn bị sang bài khác.

## Kiểm thử và tài liệu

- Các lượt kiểm tra gần nhất đạt build frontend, TypeScript, lint các file đã sửa, 40 bài test frontend, 66 bài test backend và 8 bài E2E với MySQL kiểm thử. Lint toàn frontend còn hai lỗi có sẵn trong Popover và hook PiP.
- Đã chạy Chrome và Edge cho Register, cùng kiểm thử OTP bằng mã do NestJS tạo và transport email cục bộ. Gmail SMTP và Google OAuth với tài khoản thật chưa được xác minh.
- Đã xác minh Document PiP, Mini Player trong tab và phát WAV cục bộ trên Chrome. Crossfade YouTube được kiểm tra bằng mô phỏng IFrame API.
- Xem [audit giao diện](docs/ui-ux/UI_UX_AUDIT.md), [kiến trúc xác thực](docs/auth/AUTH_ARCHITECTURE.md), [hướng dẫn Gmail OTP](docs/auth/EMAIL_OTP_SETUP.md) và [báo cáo Register cùng ảnh trước/sau](docs/auth/REGISTER_UI_REFINEMENT_REPORT.md).
