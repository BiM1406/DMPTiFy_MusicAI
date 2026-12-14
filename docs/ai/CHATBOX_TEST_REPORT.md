# Kết quả kiểm thử Chatbox

| Hạng mục | Kết quả |
| --- | --- |
| Google Models API và model `gemini-4-hydrogen` | PASS. Google trả model hỗ trợ generateContent |
| Gemini thật, nhiều lượt | PASS. Backend AI-only gửi lời chào cùng tên Minh, sau đó gửi câu hỏi nối tiếp và nhận câu trả lời chứa Minh |
| Streaming thật | PASS. Mỗi lượt trên nhận hai delta từ Google và kết thúc bằng sự kiện done |
| Guest, database bị vô hiệu hóa | PASS. Smoke chạy `--ai-only` với DATABASE_URL cố ý không hợp lệ, không nạp Prisma và readiness HTTP 503. MySQL đang chạy cho phiên khác được giữ nguyên |
| Backend provider errors và kiểm soát | PASS. Test hội thoại xác minh header key, UTF-8 qua nhiều chunk, ngữ cảnh nối tiếp, system role bị từ chối, thiếu key, key sai, model 404, quyền, quota, timeout và rate limit |
| FE/BE build, lint và typecheck | PASS |
| FE unit | PASS 41/41 |
| BE suite | PASS 77/77, gồm 8 ca conversation |
| E2E cô lập hiện có | PASS 7/7. Sáu ca E2E MySQL nằm ngoài phạm vi AI-only |
| Chrome với luồng truyền thử nghiệm cô lập | PASS. Mở Drawer, nhận chunk, dừng, thử lại, khôi phục lịch sử sau tải lại và tạo cuộc trò chuyện mới. Viewport 1440×900 và 390×844. Không có lỗi JavaScript chưa bắt |
| Các câu hỏi live còn lại, đổi tài khoản, đổi theme, phân quyền media và Chrome đa phiên | NOT_TESTED trong lượt live tối thiểu |

Frontend được khởi động ở cổng 3000 và backend AI-only ở cổng 3001. Truy cập [frontend](http://localhost:3000) và [liveness](http://localhost:3001/api/v1/health/live). Liveness chỉ xác nhận tiến trình đang hoạt động. Gemini thật được xác minh qua POST hội thoại.
