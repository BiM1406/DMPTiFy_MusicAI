# Rà soát kiến trúc và hiệu năng

Baseline trên nhánh `demo` dùng Next.js 16.4.6, React 19, Zustand, Tailwind CSS, NestJS 12, Prisma 6.19.3, Node.js 24.19.0 và npm. Frontend chạy với Next/Turbopack. Backend chạy Nest qua Express, dùng một Prisma Client cho DatabaseService, nhận kết nối từ pool Prisma. Jam Room dùng SSE. Frontend dùng Node test runner, backend dùng Vitest và Supertest.

| Vùng | Quan sát và thay đổi |
| --- | --- |
| Startup và shutdown | Các entry point chọn nguồn cấu hình root ổn định. Nest chạy shutdown hooks để gọi `$disconnect()`. |
| Readiness | Backend kiểm tra truy vấn MySQL trên các bảng nghiệp vụ đại diện. Khi MySQL không có sẵn, liveness trả HTTP 200, readiness trả HTTP 503 và database mode vẫn là Prisma MySQL. |
| Auth và OTP | Cấu hình SMTP/OTP dùng cùng AppConfigService. Truy vấn phát OTP chỉ chọn trường cần thiết. Google token verification có timeout 5 giây. |
| Dịch vụ ngoài | Gemini, YouTube, iTunes, LRCLIB, Resend và Cloudinary đã có timeout ở các điểm gọi chính. Resend giữ outbox giả lập trong test để tránh giữ nội dung và địa chỉ email trong bộ nhớ runtime. |
| Phát nhạc | Các luồng đọc catalog dùng dữ liệu MySQL và provider hiện có. Unit bao phủ lựa chọn nguồn, playback store, Shuffle, Repeat, crossfade và parse LRC. Tính khả dụng của video thật cần xác minh trên danh mục thật. |
| Frontend | API client chỉ nhận cấu hình public qua allowlist. Hook đồng bộ có huỷ fetch và Auth stylesheet có quy tắc reduced motion. Mã giao diện và engine playback giữ theo working tree ban đầu. |

Truy vấn listening history đã phân trang. Luồng cập nhật artwork playlist duyệt các playlist và có thể ghi từng playlist khi artwork thay đổi. Chưa có query plan và cardinality thật để đo khối lượng ghi hoặc đề xuất index cụ thể. Profiling browser, đo heap theo phiên dài và phân tích tải MySQL chưa thực hiện.
