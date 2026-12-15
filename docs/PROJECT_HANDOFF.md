# Bàn giao DMPTiFy MusicAI

Ngày đối chiếu 15/12/2026. Nhánh `develop`, HEAD `6aaac65` (`chore(db): add Docker MySQL 8 compose setup and auto-seed MySQL catalog/demo users`). Working tree là mốc tiếp quản. Các thay đổi chưa commit chứa phần sửa YouTube/Gemini và phần xóa Mini Player. Lúc tiếp quản, index trống, 22 file tracked có thay đổi và `docs/audit/POST_DEVELOP_PULL_AUDIT.md` chưa được Git theo dõi. Lịch sử hiện có 13 commit. Các mốc trước đó gồm `1f722a3` cho Admin, hồ sơ, refresh token và tùy chỉnh phát, cùng `d3992ae` cho Liquid Glass, Chatbox và Hero YouTube.

Hướng dẫn cục bộ tìm thấy tại [FE/AGENTS.md](../FE/AGENTS.md). Đọc tài liệu Next.js đi kèm dependency trước khi sửa frontend. Các báo cáo trong `docs/`, `Donetask.md` và README có thông tin lịch sử từ nhiều mốc. Dùng manifest, source, Compose và working tree để xác nhận hành vi hiện tại. Mô tả Mini Player trong các báo cáo cũ thuộc phiên bản trước khi gỡ. [README](../README.md) · [Donetask](../Donetask.md) · [Audit trước bàn giao](audit/POST_DEVELOP_PULL_AUDIT.md)

## Tổng quan và kiến trúc

DMPTiFy là ứng dụng khám phá và nghe nhạc theo tâm trạng, quản lý thư viện và playlist, nhận gợi ý nhạc qua Gemini và nghe chung qua Jam.

| Khu vực | Công nghệ và điểm vào |
| --- | --- |
| Frontend | Next.js 16.4.6 App Router, React 19.3, TypeScript, Zustand, Tailwind CSS 4/Turbopack và Lucide. `FE/src/app/MusicWorkspace.tsx` kết nối Sidebar, Header, catalog, Bottom Player và các panel. `FE/src/app` chứa các route xác thực, playlist, hồ sơ và Admin. |
| Phát nhạc | `MainContent.tsx` chứa host của YouTube IFrame Player trong Hero. `BottomPlayer.tsx` điều khiển phát, âm lượng, tiến độ và điều phối HTML Audio cho nguồn native. `useAudioStore.ts` giữ trạng thái bài đang phát, queue, playlist và chế độ phát. |
| Backend | NestJS 12/Express ở `BE/src/main.ts`, dùng prefix `/api`. `app.module.ts` nạp các module auth, users, admin, catalog, YouTube, AI Mood, Jam, billing, media và docs. `ai-only.module.ts` cung cấp catalog showcase, YouTube Search và hội thoại AI mà không mở kết nối MySQL. |
| Dữ liệu | Prisma 6.19 và MySQL 8.0. Schema ở `BE/prisma/schema.prisma`, lớp truy cập ở `BE/src/database/`. Compose tại root ánh xạ cổng host mặc định `3307` sang `3306` trong container. |
| Tích hợp | Frontend gọi API NestJS. Backend gọi Gemini REST và YouTube Data API v3. `POST /api/v1/ai/conversation` đọc SSE của Gemini và trả NDJSON cho Chatbox. `GET /api/v1/music/search` trả metadata YouTube đã lọc. |

## Chạy dự án

Dùng Node.js 24 và npm. Từ root, cài dependency khi cần và tạo Prisma Client cục bộ.

```powershell
npm.cmd --prefix FE ci
npm.cmd --prefix BE ci
npm.cmd run db:generate
```

Giữ `.env` hiện có. Với máy mới, tạo `.env` riêng theo tên biến trong mẫu sau khi kiểm tra mẫu đã được làm sạch. Cấu hình `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_URL` và `NEXT_PUBLIC_API_URL` theo môi trường. Đặt cấu hình Gemini và YouTube ở backend. Hai cờ `GEMINI_ENABLED` và `YOUTUBE_ENABLED` hiện là `true` trong `.env` tại thời điểm tiếp quản.

- Chế độ AI và kiểm tra UI cô lập dùng `npm.cmd run dev:ai`. Mở frontend tại `http://localhost:3000` và API tại `http://localhost:3001/api`. Health liveness ở `/api/v1/health/live`. Readiness MySQL trả 503 trong chế độ này. [Cấu hình Gemini](ai/GEMINI_INTEGRATION.md)
- Chế độ đầy đủ dùng `npm.cmd run dev` với MySQL hiện có. Nếu dự án dùng container MySQL đã được cấu hình, `npm.cmd run db:up` khởi động dịch vụ Compose với cổng host mặc định `3307`. Kiểm tra trạng thái qua `npm.cmd run db:status` hoặc `/api/v1/health/ready`. Backend đầy đủ có đường tự tạo dữ liệu demo lúc khởi động. Khi cần giữ nguyên dữ liệu MySQL, dùng chế độ AI hoặc fixture cô lập cho smoke test. [Compose](../docker-compose.yml) · [DatabaseService](../BE/src/database/database.service.ts)

## Chức năng đã triển khai

- **Mini Player đã gỡ khỏi runtime.** `FloatingMiniPip.tsx` và `useTabVisibility.ts` đã bị xóa trong working tree. Header và Bottom Player đã bỏ nút mở, portal, state, event và CSS dành cho cửa sổ nổi. Listener `visibilitychange` còn trong `BottomPlayer` chỉ tạm dừng YouTube khi tab ẩn. Hero tiếp tục là nơi chứa YouTube IFrame chính thức. Bottom Player vẫn điều khiển phát và cung cấp các tùy chọn nghe nhạc.
- **YouTube Search.** `useLiveSongSearch.ts` debounce 500 ms, hủy truy vấn cũ, cache kết quả và hỗ trợ tải thêm hoặc thử lại. Backend ánh xạ lỗi provider, hydrate metadata theo video ID và trả kết quả theo trang. Unit test và fixture trình duyệt kiểm tra luồng ứng dụng. [Hook](../FE/src/hooks/useLiveSongSearch.ts) · [Service](../BE/src/modules/youtube/youtube-data-api.service.ts)
- **Gemini Chatbox.** FE và BE có timeout theo thời gian không hoạt động khi stream, nhận diện lỗi và xử lý hủy request. Controller tìm metadata YouTube cho các intent đề xuất nhạc và trả kết quả về drawer. Drawer giữ lịch sử theo tab qua `sessionStorage`. [Drawer](../FE/src/components/ai/AiChatDrawer.tsx) · [Gemini client](../BE/src/modules/ai-mood/gemini.client.ts) · [Conversation controller](../BE/src/modules/ai-mood/conversation.controller.ts)
- **Giao diện và tính năng đang sử dụng.** Source có Liquid Glass, Light, Dark và System, Sidebar, thư viện, playlist, xác thực, hồ sơ và Admin. Queue, Karaoke và Jam có panel riêng. Unit test hiện có bao phủ một số luồng playlist, xác thực và API Admin. Nghiệm thu provider và MySQL thuộc đợt kiểm thử tích hợp.

## Công việc đang phát triển và vấn đề còn mở

- Cần nghiệm thu end-to-end với Gemini và YouTube thật. Kiểm tra stream dài, timeout khi provider chậm, hủy request, metadata trả về từ Chatbox và quyền nhúng video. Test fixture dùng dữ liệu kiểm soát được nên chưa xác nhận credential, quota hay khả năng phát nhúng của video thật.
- Playlist hiện có tạo mới, sửa danh sách bài và visibility. Đổi tên và xóa playlist vẫn là phần việc mở ở cả API và UI. [Playlists controller](../BE/src/modules/catalog/playlists.controller.ts)
- Khởi động backend đầy đủ có thể thêm tài khoản demo và catalog vào MySQL. Rà soát nhánh seed khi khởi động trước khi triển khai production và xác nhận tương thích schema trên môi trường được phê duyệt. [DatabaseService](../BE/src/database/database.service.ts) · [Audit DB](audit/POST_DEVELOP_PULL_AUDIT.md)
- Bản bàn giao cục bộ phát hiện một giá trị khớp định dạng khóa YouTube trong .env.example. Bản đưa lên nhánh pass để trống khóa YouTube và Gemini trong file mẫu. Chủ khóa cần xác minh và xử lý nếu giá trị đã được chia sẻ.

## File thay đổi chưa commit

| Phạm vi | File |
| --- | --- |
| Gỡ Mini Player | `FE/src/components/layout/TopNav.tsx`, `FE/src/components/player/BottomPlayer.tsx`, `FE/src/components/player/player.css`. Đã xóa `FE/src/components/player/FloatingMiniPip.tsx` và `FE/src/hooks/useTabVisibility.ts`. `FE/src/components/common/Popover.tsx` cập nhật chú thích. `FE/src/store/useAudioStore.ts` bỏ state PiP và có thay đổi cho Search. |
| YouTube | `BE/src/modules/youtube/youtube-data-api.service.ts`, `BE/src/modules/youtube/youtube-data-api.service.spec.ts`, `FE/src/hooks/useLiveSongSearch.ts`, `FE/src/components/layout/MainContent.tsx`. |
| Gemini/Chatbox | `BE/src/modules/ai-mood/conversation-protocol.ts`, `conversation.controller.ts`, `conversation.spec.ts`, `gemini.client.ts` trong cùng module. `FE/src/components/ai/AiChatDrawer.tsx`, `FE/src/components/common/panels.css`, `FE/src/lib/conversation-api.ts`. |
| Test, cấu hình và audit đã có | `FE/tests/api-client.test.mjs`, `FE/tests/frontend.test.mjs`, `FE/tsconfig.json`, `.env.example` và file chưa track `docs/audit/POST_DEVELOP_PULL_AUDIT.md`. |
| Tiếp quản bằng Codex | Thêm `docs/PROJECT_HANDOFF.md`. Các bước tiếp quản, build và kiểm tra xác nhận phần gỡ Mini Player đã có sẵn trong working tree. |

## Kết quả kiểm thử ngày 15/12/2026

| Lệnh hoặc kiểm tra | Kết quả |
| --- | --- |
| `npm.cmd run lint` | PASS FE và BE. |
| `npm.cmd run typecheck` | PASS FE và BE. |
| `npm.cmd test` | PASS FE 49/49, gồm test xác nhận đã gỡ Mini Player và Document PiP. PASS BE 87/87 trên 20 file. |
| `npm.cmd run build` | PASS Nest và Next/Turbopack. Next xử lý 12 mục prerender. |
| Chrome headless | PASS bản build frontend với backend AI-only. Harness hiện có kiểm tra 9 viewport, 5 chiều rộng tương đương zoom, trạng thái catalog và stream/dừng/thử lại/reset của Chatbox. Smoke test bổ sung kiểm tra Light/Dark, Search và Hero IFrame bằng fixture YouTube, Bottom Player và menu mobile. Phát sự kiện `visibilitychange` với tab ở trạng thái ẩn xác nhận YouTube tạm dừng, không có UI Mini Player và không có lời gọi mở popup. |
| Rà soát runtime | Không còn API mở PiP, component nổi, hook cũ, state PiP hay selector PiP trong mã runtime. |
| MySQL E2E và provider live | Chưa chạy. Kiểm tra trình duyệt dùng backend AI-only và fixture. |

## Quy tắc bảo toàn giao diện và dữ liệu

- Giữ thiết kế Liquid Glass, token giao diện, Light/Dark/System, bố cục Sidebar/Header/Hero/Bottom Player và các breakpoint hiện có. Tôn trọng focus, keyboard, nhãn truy cập và hành vi panel ở viewport nhỏ. Xác nhận desktop và mobile khi thay đổi UI. [Báo cáo Liquid Glass](../LIQUID_GLASS_REDESIGN_REPORT.md) · [Báo cáo layout](../LAYOUT_FIX_REPORT.md)
- Duy trì Hero YouTube IFrame và Bottom Player đồng bộ với cùng bài đang phát. Giữ các popup chức năng như tùy chọn, Queue, Karaoke, Jam và Chatbox. Mini Player và thao tác tự mở cửa sổ nổi đã kết thúc vòng đời.
- Bảo toàn working tree và `.env`. Tránh các thao tác ghi đè file, reset, clean, stash tự động, pull/merge tự động, commit/push tự động và thay đổi dữ liệu MySQL. Chỉ thực hiện migration hoặc seed khi có yêu cầu riêng. Không hiển thị credential trong log, diff công khai hoặc tài liệu.

## Nhiệm vụ tiếp theo

1. Kiểm tra và làm sạch mẫu env cùng chủ cấu hình, rồi đánh giá đường seed tài khoản demo trước khi chạy production.
2. Soát Gemini và YouTube trên môi trường được phép, với kiểm tra stream dài, hủy và thử lại, tìm kiếm/phân trang và video thật trong Hero. Ở bước này cũng xác nhận lại rằng chuyển tab chỉ tạm dừng YouTube.
3. Nghiệm thu MySQL, playlist, xác thực và Admin trên môi trường cô lập đã được phê duyệt. Đối chiếu roadmap lịch sử với source trước khi lấy hạng mục tiếp theo. [Roadmap](ROADMAP_PENDING_FEATURES.md) · [Audit](audit/POST_DEVELOP_PULL_AUDIT.md)
