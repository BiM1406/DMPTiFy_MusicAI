# Hoàn thiện trang đăng ký DMPTiFy

## Nguyên nhân và cách xử lý

| Vấn đề | Nguyên nhân trong mã | Thay đổi |
|---|---|---|
| Hai biểu tượng Eye | PasswordField chỉ render một nút tùy chỉnh. CSS chưa ẩn nút Reveal tích hợp của Edge | Thêm `.auth-password-input::-ms-reveal` cho đúng ba luồng dùng PasswordField. Nút tùy chỉnh vẫn dùng `type="button"` và autocomplete theo từng luồng |
| Viền focus kép | Input có border riêng và chịu outline toàn cục khi focus | Chuyển border sang wrapper. Focus chỉ đổi màu border có sẵn. Eye Button vẫn có focus-visible riêng khi tab đến nút |
| Icon và thanh độ mạnh | PasswordField thiếu leading icon. Bốn đoạn độ mạnh bị cố định ở 70 px | Thêm icon Lock, đồng nhất padding và dàn bốn thanh trên toàn chiều rộng. Giữ cách chấm theo độ dài và độ đa dạng ký tự |
| Form chưa hợp lệ vẫn trông như gửi được | Nút chỉ disabled lúc request. Kiểm tra mật khẩu xác nhận chỉ xảy ra khi submit | Tính hợp lệ theo giá trị thật của form, báo lỗi từng trường sau khi rời ô, hiển thị xác nhận trùng khớp. Nút disabled thật và kiểm tra lại dữ liệu trước request. Email trùng hiển thị ngay dưới ô email |
| Step và điều khoản | Step chưa có đường nối, checkbox chưa có biến thể lỗi | Thêm đường nối và trạng thái đã hoàn thành. Giữ hai dialog điều khoản, bảo mật cùng một checkbox nhận đồng ý |
| Chất liệu và bố cục | Divider cứng và bề rộng chưa cân đối | Dùng gradient mờ cho divider, đặt container tối đa 1080 px, giữ Grid hai cột và breakpoint một cột. Giữ cuộn tự nhiên khi viewport thấp |

## File và thành phần

- `FE/src/components/auth/AuthFields.tsx` tái sử dụng AuthInput, PasswordField, PasswordStrength và TermsConsent cho các trang auth.
- `FE/src/components/auth/AuthPortal.tsx` nối trạng thái validation, loading, lỗi và các bước đăng ký vào luồng hiện có.
- `FE/src/components/auth/registration-validation.ts` kiểm tra tên, email, mật khẩu 8–128 ký tự, xác nhận và đồng ý.
- `FE/src/components/auth/auth-portal.css` chứa CSS reveal, focus, thanh độ mạnh, step, checkbox, submit và divider.
- `FE/tests/frontend.test.mjs` bổ sung hồi quy validation.

OTP giữ nguyên hợp đồng API. Portal chỉ điều hướng khi nhận challenge được backend chấp nhận và dữ liệu challenge hợp lệ. Session chỉ giữ challenge đã kiểm tra, email che và mốc thời gian. Khi transport xác nhận gửi thất bại, Verify hiện lỗi, không mở ô OTP và áp dụng cooldown gửi lại. Step xác thực chỉ chuyển sang hoàn tất sau phản hồi thành công từ backend.

## Kết quả kiểm thử

- Chrome và Microsoft Edge kiểm tra mỗi ô có một nút Eye tùy chỉnh, chuyển type vẫn giữ nguyên giá trị và kích thước, focus một viền, bốn thanh trải hết chiều rộng, điều khoản và trạng thái submit. Edge nhận quy tắc ẩn Reveal tích hợp.
- Mỗi trình duyệt kiểm tra tám viewport ở bốn chiều rộng CSS tương đương 100%, 125%, 150% và 200%, tổng 64 tổ hợp. Kiểm tra bề ngang tài liệu và giao nhau của hai panel.
- Chrome xác minh bốn thiết lập theme đã lưu, sóng âm ở tâm đĩa chạy tự động và đĩa tiếp tục quay 12 giây mỗi vòng khi nhập mật khẩu.
- Chrome chạy qua NestJS và MySQL riêng. Đăng ký hợp lệ tạo OTP, hiển thị email đã che, giữ challenge và cooldown sau F5, từ chối mã sai, chấp nhận mã đúng và quay lại Login. Email trùng hiện lỗi inline giữ nguyên form. Lỗi transport hiện đúng trạng thái thông báo trên Verify.
- Frontend 40/40, backend 66/66, E2E 8/8 với MySQL kiểm thử. Hết hạn và gửi lại có kiểm thử service. Build production, TypeScript và lint các file sửa đạt. Lint toàn frontend vẫn có hai lỗi đã tồn tại trong Popover và useTabVisibility.
- Gmail thực tế **BLOCKED** vì chưa có cấu hình SMTP kiểm thử được cấp phép. Bài trình duyệt dùng mã do NestJS tạo với transport email cục bộ, không gửi thư ngoài. Password manager bên thứ ba, bàn phím ảo thiết bị vật lý và zoom trình duyệt native chưa được kiểm thử.

Ảnh [trước khi sửa](register-refined-desktop.png), [Chrome sau khi sửa](register-refinement-after.png), [Edge sau khi sửa](register-edge-after.png) và [Register mobile](register-refinement-mobile.png).
