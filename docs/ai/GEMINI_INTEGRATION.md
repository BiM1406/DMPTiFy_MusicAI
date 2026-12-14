# Chạy hội thoại Gemini trên Windows

Từ root, điền `GEMINI_API_KEY` và `GEMINI_MODEL` trong `.env`. Model đã xác minh cho tài khoản này là `gemini-4-hydrogen`. API Google Models liệt kê model với `generateContent` và smoke test đã xác nhận `streamGenerateContent`. Không có model mặc định được hardcode hoặc tự động thay thế. Ví dụ cấu hình nằm trong `.env.example`. [Google Models API](https://ai.google.dev/api/models) · [Google Generate Content API](https://ai.google.dev/api/generate-content)

```powershell
npm.cmd run dev:ai
```

Mở [DMPTiFy](http://localhost:3000), chọn **Trợ lý AI**. Có thể dùng `npm.cmd run dev` nếu muốn chạy backend đầy đủ. AI-only bind localhost, không nạp AppModule hoặc Prisma, không cần DATABASE_URL hay JWT secret hợp lệ, và readiness MySQL vẫn trả 503. Trong sandbox hạn chế mạng, tiến trình Nest cần quyền gọi `generativelanguage.googleapis.com`.

Endpoint hội thoại nhận `message`, `conversationId` và cặp lịch sử `user`/`assistant`. Backend tự cấp system prompt, gọi Google REST với key trong header, đọc SSE và chuyển sang NDJSON `intent`, `delta`, `done` hoặc `error`. `AI_CHAT_STREAMING=false` dùng phản hồi hoàn chỉnh từ chính model đã cấu hình. Các lỗi Gemini hiển thị thông báo tiếng Việt. Frontend không tự retry, do một lượt có thể đã được tính phí.

Lịch sử dùng sessionStorage riêng theo tab và ID tài khoản hoặc guest, lưu tối đa 60 tin nhắn. Mỗi lượt gửi tối đa 20 mục lịch sử theo mặc định và 24.000 ký tự tổng. Server cho tối đa bốn lượt đang xử lý cùng lúc và giới hạn theo IP. Nút Dừng hủy fetch và tín hiệu đóng kết nối hủy request Google. Chỉ lượt trả lời thành công đi vào context. Không lưu lịch sử ở backend hoặc dùng Google Interactions để giữ session.

`GEMINI_ENABLED`, `AI_CHAT_ENABLED`, `AI_CHAT_STREAMING`, `AI_CHAT_HISTORY_LIMIT`, `AI_CHAT_MAX_INPUT_LENGTH`, `AI_CHAT_MAX_OUTPUT_TOKENS`, `AI_CHAT_TIMEOUT_MS`, `AI_CHAT_RATE_LIMIT`, `AI_CHAT_RATE_WINDOW_SECONDS` cấu hình từ root. Session storage là hành vi cố định. Luồng hội thoại không cấu hình offline fallback. Drawer chỉ tạo nút phát khi đề xuất trùng tên bài trong catalog có nguồn phát hiện có.

Một credential đã xuất hiện trong `.env.example` và được hiển thị khi kiểm tra. Giá trị đã được gỡ khỏi file mẫu. Thu hồi key cũ và cập nhật key mới trong `.env`; tránh sao chép key vào file mẫu, Git hoặc công cụ kiểm thử.
