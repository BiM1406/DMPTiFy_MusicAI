# API xác thực

Tất cả đường dẫn nằm dưới `/api/v1/auth`. Phản hồi thành công dùng `{ success: true, data: ... }`. Lỗi trả HTTP status và `error.code`, `error.message`.

| Phương thức | Đường dẫn | JSON | Phản hồi |
|---|---|---|---|
| POST | /register | fullName, email, password, acceptTerms | Challenge đăng ký |
| POST | /verify-email | challengeId, otp | verified |
| POST | /resend-otp | challengeId | Challenge mới |
| POST | /forgot-password | email | Challenge khôi phục chung |
| POST | /resend-reset-otp | challengeId | Challenge mới |
| POST | /reset-password | challengeId, otp, newPassword | verified |
| POST | /login | email, password, rememberMe | accessToken, user |
| POST | /google | idToken | accessToken, user |
| GET | /me | Authorization Bearer | Hồ sơ |

Challenge gồm `challengeId`, `emailMasked`, `expiresAt`, `resendAt`, `serverTime` (epoch ms) và `deliveryFailed`. Trường cuối báo lỗi giao thư trong luồng đăng ký và giữ ID để thử gửi lại. Luồng khôi phục xác nhận đã nhận yêu cầu với thông báo điều kiện chung. OTP là chuỗi, gồm cả số 0 đầu.

Ví dụ dữ liệu đăng ký khi dùng transport kiểm thử.

```json
{"fullName":"Nguyen Van A","email":"listener@example.test","password":"A long sample password","acceptTerms":true}
```

Ví dụ xác thực. Thay giá trị minh họa bằng dữ liệu từ lần kiểm thử.

```json
{"challengeId":"<challenge-id>","otp":"012345"}
```

Các mã lỗi OTP bao gồm `INVALID_OTP`, `OTP_EXPIRED`, `OTP_ATTEMPTS_EXCEEDED` và `OTP_RATE_LIMIT`. Người dùng có đúng mật khẩu của đăng ký đang chờ xác minh nhận `EMAIL_NOT_VERIFIED`.
