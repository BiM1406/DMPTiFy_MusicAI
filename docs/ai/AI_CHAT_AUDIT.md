# Audit Chatbox DMPTiFy AI

Nhánh `demo`. Chat Drawer trước đây gọi `POST /api/v1/ai/chat` để phân tích cảm xúc. Gemini Client buộc model gọi công cụ đề xuất mood. Khi credential thiếu, provider trả lỗi hoặc kết quả thiếu tool call, service chuyển sang MoodFallbackEngine. Đây là nguồn câu trả lời mẫu, Mood Chill và BPM khi chỉ chào hỏi. Client cũ không gửi lịch sử lượt trò chuyện cho Gemini. Endpoint cũ có thể đọc catalog và lưu hội thoại, còn guard có thể kiểm tra MySQL nếu trình duyệt gửi cookie.

Drawer hiện gọi `POST /api/v1/ai/conversation` với `credentials: omit`, luôn sử dụng hợp đồng hội thoại stateless. Endpoint mood và các endpoint lịch sử cũ vẫn có thể phục vụ consumer riêng. AI-only chỉ đăng ký module hội thoại và health, trả 503 cho API ứng dụng còn lại. Prisma schema, dữ liệu MySQL, authentication và audio engine không được chỉnh sửa.

Các thay đổi tập trung ở `BE/src/modules/ai-mood`, biến cấu hình và bootstrap của BE, `FE/src/components/ai/AiChatDrawer.tsx`, `FE/src/lib/conversation-api.ts`, script dev và tài liệu. Các ca regression mới nằm trong `BE/src/modules/ai-mood/conversation.spec.ts`. Unit cũ vẫn kiểm tra recommendation truyền thống.
