# DMPTiFy — Tổng quan dự án

Phase 0, ngày 11/12/2026. Nhánh `demo`, HEAD `720d662`, working tree sạch lúc bắt đầu. Phạm vi gồm mã nguồn và cấu hình của frontend, backend, schema, migration, asset mẫu và test trong repository.

## Kiến trúc hiện tại

```mermaid
flowchart LR
  Browser["Next.js · React · Zustand"] -->|"REST JSON · /api/v1"| BE["NestJS · Express"]
  Browser -->|"EventSource · snapshot SSE"| Jam["JamService · RxJS · RAM"]
  BE --> DB["DatabaseService · Prisma"]
  DB --> MySQL["MySQL"]
  DB --> RAM["Dữ liệu demo trong RAM"]
  BE --> External["Gemini · YouTube · iTunes · LRCLIB · lyrics.ovh · Google · VNPay · Cloudinary · SMTP · Resend"]
  Browser --> Playback["HTML audio · YouTube IFrame API"]
```

- Workspace gốc chứa Discover, tìm kiếm, Charts, thư viện, player và các panel. Năm route xác thực dùng portal riêng. Root layout giữ workspace và player trong cây React khi đổi route. [Layout](../../FE/src/app/layout.tsx) · [Workspace](../../FE/src/app/MusicWorkspace.tsx)
- API REST dùng prefix `/api`, route nghiệp vụ `/v1`, guard JWT/role và rate limit toàn cục. HTTP docs và health đi qua cùng server. Jam chạy HTTP + SSE và giữ phòng trong tiến trình. [Bootstrap](../../BE/src/main.ts) · [AppModule](../../BE/src/app.module.ts) · [Jam controller](../../BE/src/modules/jam/jam.controller.ts)
- Prisma có hai migration và tám model MySQL. Compose còn bootstrap bằng SQL đời đầu. Backend dùng MySQL khi kết nối thành công và dùng dữ liệu mẫu trong chế độ `memory` hoặc khi `auto` rơi vào fallback. OTP yêu cầu Prisma thật. [Schema](../../BE/prisma/schema.prisma) · [Data access](../../BE/src/database/database.service.ts) · [Compose](../../BE/docker-compose.mysql.yml)
- Khảo sát chỉ áp dụng các hướng dẫn repo và không cần skill chuyên biệt trong danh sách hiện có. Người dùng yêu cầu tệp Markdown trong repo nên báo cáo được lưu trực tiếp tại đây. Báo cáo cũ cung cấp bối cảnh lịch sử. Cấu hình chạy, lockfile và mã hiện tại xác định kết luận audit.

## Kết quả Phase 0

Đã kiểm kê entry point, cấu hình, runtime và phiên bản, luồng dữ liệu, route, test và hướng dẫn repository. README gốc có sơ đồ đề xuất PostgreSQL/MongoDB, trong khi MySQL là engine được cấu hình trong source. Máy hiện có dịch vụ Windows MySQL80 đang chạy và Docker CLI có mặt, Docker daemon chưa truy cập được. Lượt khởi động trước trong phiên này cho thấy MySQL từ chối xác thực và API phục vụ bằng RAM. Phase 0 không thử kết nối lại vì đường khởi động có thể ghi seed và cập nhật catalog.

Ba tài liệu Phase 0 là file mới. Phase 1 được thực hiện cùng lượt theo yêu cầu và dùng các baseline trong [báo cáo tổng hợp](FULL_PROJECT_AUDIT.md). [Công nghệ và cấu hình](TECH_STACK.md) · [Cấu trúc và phạm vi file](PROJECT_STRUCTURE.md)
