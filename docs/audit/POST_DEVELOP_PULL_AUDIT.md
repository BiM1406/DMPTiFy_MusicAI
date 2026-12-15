# DMPTiFy — Audit sau khi cập nhật develop

Ngày 15/12/2026 · Windows · Node.js 24.19.0 · npm 11.17.0

## 1. Kết luận nghiệm thu

Source hiện tại khớp baseline `6aaac65`. Cả tám kiểm tra tĩnh, unit và build đều PASS, gồm FE **46/46** và BE **84/84**. Tuy nhiên, **chưa nên nghiệm thu để triển khai production**. Backend có thể tạo admin demo bằng thông tin xác thực cố định ngay khi khởi động production. File mẫu chưa stage chứa giá trị trùng với khóa cấu hình runtime. Bảng xếp hạng ngày/tuần và chỉ số biến động dùng phép tính giả lập. Native crossfade thiếu bước bàn giao nguồn đã phát sang deck chính. [Khởi tạo DB](../../BE/src/database/database.service.ts#L386) · [Dữ liệu demo](../../BE/src/database/seed-data.ts#L48) · [Charts](../../BE/src/modules/catalog/catalog.service.ts#L300) · [Crossfade](../../FE/src/components/player/BottomPlayer.tsx#L541)

Tương thích với **database thủ công hiện hành là BLOCKED**. Có DDL tham chiếu và bản dump cục bộ để so sánh ngoại tuyến. Chưa có DDL đã xác nhận cho đúng instance thủ công hiện hành và sai khác collation đã xuất hiện giữa hai bản lưu. Kiểm toán không khởi động ứng dụng, gọi endpoint runtime hay kết nối tới MySQL của người dùng. [DDL tham chiếu](../database/schema.reference.sql) · [Ghi nhận Database First](../refactor/DATABASE_FIRST_INTEGRATION.md)

## 2. Git và phạm vi đối chiếu

| Mục | Kết quả |
| --- | --- |
| Branch và HEAD | `develop`, `6aaac65b39a16baa0c26d2f2fdc76b45b61cebfa` |
| Tracking | `origin/develop = 6aaac65`. Ahead 0, behind 0 theo ref cục bộ |
| Ref khác | `demo = origin/demo = 720d662`, `main = origin/main = origin/HEAD = 900e561`, `pass = origin/pass = d3992ae`, `upgrade/nextjs-16.4.6 = 2895710` ở worktree khác |
| Remote | Fetch/push của `origin` cùng trỏ đến repository DMPTiFy của BiM1406. [Repository](https://github.com/BiM1406/DMPTiFy_MusicAI) |
| Staged | Rỗng lúc bắt đầu |
| Unstaged | `.env.example`, 4 dòng thêm, 3 dòng bỏ. Chỉ các giá trị của `GEMINI_API_KEY`, `GEMINI_MODEL` và `YOUTUBE_API_KEY` khác sau khi parse |
| Untracked | Rỗng khi bắt đầu theo `git status -uall`. File báo cáo này xuất hiện ở cuối lần audit. `.env` và `.mysql-dev` thuộc phạm vi ignore |
| `demo...develop` | Merge base là chính `720d662`. Demo có 0 commit riêng, develop có 6. Diff hai đầu có 273 file, +13.384/-2.884 dòng, gồm cả ảnh và tài liệu |
| Cách kiểm tra | `git status --porcelain=v2 -b -uall`, `git branch --show-current`, `git branch -avv`, `git log --oneline -15`, `git remote -v`, `git diff --cached` và diff/name-status qua ref. Ref remote dùng bản đã có tại máy |

Các commit sau mốc `origin/main = 900e561`, cũng là mốc develop trước lần cập nhật đã ghi nhận, gồm:

| Commit | Nội dung nhận diện theo log và diff |
| --- | --- |
| `720d662` | Mốc demo với authentication, giao diện và phát nhạc |
| `a111b70` | Pro Stage, thay đổi VIP, lyrics và player |
| `d3992ae` | Liquid Glass, chatbox, YouTube Data API v3 và hero YouTube |
| `e3ccb0a` | Tích hợp pass và bỏ Pro Stage |
| `1b8590f` | Đồng bộ seed theo pass |
| `1f722a3` | Admin, profile, refresh, tốc độ/EQ và bộ lọc charts |
| `6aaac65` | Compose MySQL ở root và auto-seed MySQL |

Phần log gần nhất còn có `900e561`, `2d755d8`, `4892336`, `f9f76a9`, `918a3d3`, `3dd2b6c`. Vì demo là tổ tiên, các chức năng biến mất là do sửa hoặc xóa trong các commit tiếp theo. Pro Stage thuộc mốc trung gian `a111b70`, đã bị bỏ trên develop và cũng vắng ở snapshot demo `720d662`. Các ảnh Pro Stage trong tài liệu chỉ phản ánh bản từng tồn tại. [Roadmap](../ROADMAP_PENDING_FEATURES.md) · [Commit Pro Stage](https://github.com/BiM1406/DMPTiFy_MusicAI/commit/a111b70) · [Commit tích hợp pass](https://github.com/BiM1406/DMPTiFy_MusicAI/commit/e3ccb0a)

## 3. Kiến trúc đang có

| Lớp | Thành phần và bằng chứng |
| --- | --- |
| Root | Hai package ứng dụng độc lập, Node/NPM scripts điều phối. `dev` mở Nest watch và Next dev, `dev:ai` build BE rồi chạy module rút gọn. Root không có lockfile riêng. [Package root](../../package.json) · [Dev runner](../../scripts/dev.mjs) |
| FE | Next.js App Router 16.4.6, React 19.3.0, Zustand 5.0.16, TypeScript 5.9.3, Tailwind 4.3.3 và Turbopack. `MusicWorkspace` nối store, player, chat, Jam và bố cục. Các route có auth, admin, profile, playlist detail. Lock v3 có 440 mục `packages`. [Manifest](../../FE/package.json) · [Lock](../../FE/package-lock.json) · [Workspace](../../FE/src/app/MusicWorkspace.tsx) · [Next config](../../FE/next.config.ts) |
| BE | NestJS 12.2.0 với Express, Prisma 6.19.3, Nodemailer 10.6.1, TypeScript 6.0.3, Vitest 4.1.12. App module nối Config, Database, Auth, Users, Admin, Catalog/Listening, AI Mood/Conversation, YouTube và YouTube Data API, Jam, Media, Billing, Notifications, Docs. JWT và roles đi qua global guard. Lock v3 có 420 mục `packages`. Các dependency trực tiếp đã cài khớp cả hai lock tại thời điểm test. So với demo, chỉ FE lock thay đổi. [Manifest](../../BE/package.json) · [Lock](../../BE/package-lock.json) · [AppModule](../../BE/src/app.module.ts) · [Bootstrap](../../BE/src/main.ts) |
| Data | Runtime Nest dùng Prisma MySQL. Schema chứa 16 model nghiệp vụ. FE dùng cache/store trong phiên và các endpoint theo danh tính, player dùng native audio hoặc YouTube IFrame adapter. Integrations gồm Gemini, YouTube, LRCLIB/iTunes, Google Identity, SMTP, VNPay, Resend, Cloudinary. [Schema](../../BE/prisma/schema.prisma) · [Playback provider](../../FE/src/lib/playback-source.ts) · [Env](../../BE/src/config/env.config.ts) |
| Tài liệu | Đã kiểm kê README root/BE, chỉ dẫn `FE/AGENTS.md`, tài liệu văn bản, SQL/ERD và các gói Word/Excel dưới `docs`. Phần chữ trong sáu Word và bốn Excel được đọc qua XML đóng gói. Ảnh/wireframe là tư liệu lịch sử, mức tương đồng giao diện hiện hành chưa được nghiệm thu bằng ảnh. README có dòng stack PostgreSQL/MongoDB trái với schema và phần hướng dẫn MySQL cùng file. Roadmap còn các đoạn cũ về `BE/.env`, Pro Stage và kết quả charts. [README](../../README.md) · [AGENTS](../../FE/AGENTS.md) · [Roadmap](../ROADMAP_PENDING_FEATURES.md) |

## 4. Ma trận chức năng demo → develop

Trạng thái phản ánh điều quan sát được trong hai Git tree và các kiểm tra đã chạy. **PRESERVED** = còn luồng cốt lõi. **IMPROVED** = mới hoặc mở rộng có thể chỉ ra trong code. **MODIFIED** = thay đổi hợp đồng, nguồn hoặc trải nghiệm. **MISSING** = chưa có luồng yêu cầu đầy đủ. **REGRESSION** = luồng cũ mất hoặc có lỗi có thể suy ra từ mã. **CONFLICT** = các lớp hoặc tài liệu đưa ra hợp đồng khác nhau. **UNVERIFIED** = còn cần nghiệm thu runtime. Chức năng có tích hợp ngoài vẫn cần kiểm chứng thực tế dù trạng thái source là PRESERVED hoặc IMPROVED.

### AI Assistant

| Chức năng | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Gemini API | IMPROVED | Demo có client mood một lượt. Develop thêm client hội thoại, xác thực cấu hình và ánh xạ lỗi nhà cung cấp. [Gemini client](../../BE/src/modules/ai-mood/gemini.client.ts#L48) |
| Real Conversation | IMPROVED | `POST /ai/conversation` gửi lịch sử user/assistant có kiểm tra vai trò và độ dài sang Gemini. [Controller](../../BE/src/modules/ai-mood/conversation.controller.ts#L72) |
| Streaming Response | IMPROVED | Gemini SSE hoặc JSON theo cờ, backend phát luồng NDJSON và drawer nối từng phần. [Gemini](../../BE/src/modules/ai-mood/gemini.client.ts#L57) · [Client](../../FE/src/lib/conversation-api.ts) |
| Conversation Memory | CONFLICT | Drawer giữ cửa sổ lượt trong tab và gửi lại mỗi request. Endpoint hội thoại streaming không lưu qua Prisma. Các API hội thoại lịch sử của luồng mood là đường riêng. [Drawer](../../FE/src/components/ai/AiChatDrawer.tsx#L278) · [Streaming](../../BE/src/modules/ai-mood/conversation.controller.ts#L111) · [Mood history](../../BE/src/modules/ai-mood/ai-mood.controller.ts#L30) |
| SessionStorage | MODIFIED | Chat lưu theo `dmptify:gemini:<owner>`, tối đa 60 message, tải lại lượt đang phát dưới trạng thái stopped. [Drawer](../../FE/src/components/ai/AiChatDrawer.tsx#L46) · [Lưu phiên](../../FE/src/components/ai/AiChatDrawer.tsx#L183) |
| Stop Generating | IMPROVED | Drawer abort request; backend hủy qua tín hiệu vòng đời HTTP, hiển thị stopped. [Drawer](../../FE/src/components/ai/AiChatDrawer.tsx#L330) · [Controller](../../BE/src/modules/ai-mood/conversation.controller.ts#L112) |
| Retry | IMPROVED | Phục hồi input lỗi và tránh tạo lại cùng lượt user nếu lượt cuối chưa được trả lời. [Drawer](../../FE/src/components/ai/AiChatDrawer.tsx#L278) |
| Regenerate Response | IMPROVED | Drawer dựng lại danh sách lượt để thay phản hồi trước. [Drawer](../../FE/src/components/ai/AiChatDrawer.tsx#L278) |
| New Chat | IMPROVED | `reset()` hủy request cũ, cấp ID phiên mới, xóa draft và trạng thái tạm. [Drawer](../../FE/src/components/ai/AiChatDrawer.tsx#L234) |
| Clear History | MODIFIED | Nút xóa reset hội thoại trong tab. Các endpoint xóa hội thoại MySQL của mood là thao tác độc lập. [Drawer](../../FE/src/components/ai/AiChatDrawer.tsx#L445) · [Mood controller](../../BE/src/modules/ai-mood/ai-mood.controller.ts#L38) |
| AI-only mode | IMPROVED | Module rút gọn, bind loopback và allowlist route, bỏ yêu cầu DB/JWT khi có `--ai-only`. [AI-only module](../../BE/src/ai-only.module.ts) · [Bootstrap](../../BE/src/main.ts#L7) |
| Guest Chat | PRESERVED | Endpoint cũ và streaming mới có `@Public`; drawer tách khóa guest/user, có hạn mức IP và số request đồng thời ở backend. [Mood](../../BE/src/modules/ai-mood/ai-mood.controller.ts#L19) · [Streaming](../../BE/src/modules/ai-mood/conversation.controller.ts#L92) |
| Music Recommendation | IMPROVED | Mood cũ còn engine gợi ý; hội thoại mới chỉ tìm YouTube theo intent gợi ý và trả track theo kết quả. Hoạt động thật phụ thuộc hai nhà cung cấp. [Mood service](../../BE/src/modules/ai-mood/ai-mood.service.ts) · [Intent](../../BE/src/modules/ai-mood/conversation.controller.ts#L45) |
| Gemini Timeout Handling | IMPROVED | Client kết hợp cancellation và timeout, ánh xạ 504; có unit timeout. [Gemini](../../BE/src/modules/ai-mood/gemini.client.ts#L57) · [Tests](../../BE/src/modules/ai-mood/conversation.spec.ts) |

### YouTube

| Chức năng | Trạng thái | Bằng chứng |
| --- | --- | --- |
| YouTube Data API v3 | IMPROVED | `YouTubeDataApiService` bổ sung search/list metadata và ràng buộc embeddable. [Service](../../BE/src/modules/youtube/youtube-data-api.service.ts) |
| Music Search | IMPROVED | `GET /music/search`, debounce/abort ở FE và hỗ trợ song search cũ. [Controller](../../BE/src/modules/youtube/music-discovery.controller.ts#L42) · [Search hook](../../FE/src/hooks/useLiveSongSearch.ts) |
| Music Discover | IMPROVED | `GET /music/discover` truy vấn theo ngữ cảnh. Màn home còn điều phối catalog và showcase riêng. [Controller](../../BE/src/modules/youtube/music-discovery.controller.ts#L73) · [Home](../../FE/src/components/layout/MainContent.tsx) |
| Track Detail | IMPROVED | Có `GET /music/tracks/:id` bên cạnh `/songs/:id`; mới ở bề mặt API. [Discovery](../../BE/src/modules/youtube/music-discovery.controller.ts#L104) · [Songs](../../BE/src/modules/catalog/songs.controller.ts) |
| Pagination | IMPROVED | `nextPageToken` theo Provider và load-more ở FE; `/songs` còn page/limit riêng. [Search hook](../../FE/src/hooks/useLiveSongSearch.ts#L80) · [Songs](../../BE/src/modules/catalog/songs.controller.ts#L28) |
| YouTube API Key Configuration | MODIFIED | Key được đọc từ root và dùng phía BE. Kiểm tra chỉ xác nhận cấu hình tĩnh. [Env](../../BE/src/config/env.config.ts#L253) · [Next allowlist](../../FE/next.config.ts#L6) |
| Music Provider | IMPROVED | Loại nguồn, ID, attribution và khả năng phát riêng cho YouTube/native/unavailable. [Playback source](../../FE/src/lib/playback-source.ts) · [MusicSource](../../BE/prisma/schema.prisma#L214) |
| Music Source Resolution | IMPROVED | Route nguồn trả credits/provider; resolver embeddable tiếp tục tồn tại, với đường phục hồi trong adapter/player. [Songs](../../BE/src/modules/catalog/songs.controller.ts#L110) · [Catalog](../../BE/src/modules/catalog/catalog.service.ts#L355) |
| YouTube Playback | MODIFIED | IFrame singleton đặt ở Hero khi phù hợp, BottomPlayer điều phối state. Unit adapter PASS; play thật, autoplay, quota và hạn chế nhúng UNVERIFIED. [Adapter](../../FE/src/lib/youtube-playback-adapter.ts) · [Hero](../../FE/src/components/layout/MainContent.tsx#L201) |

### Music Player

| Chức năng | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Bottom Audio Player | MODIFIED | Thanh dưới còn, xử lý native và điều khiển adapter YouTube dùng chung với Hero. [BottomPlayer](../../FE/src/components/player/BottomPlayer.tsx) |
| Play/Pause | PRESERVED | Store và hiệu ứng đồng bộ cho cả hai nguồn. [Player](../../FE/src/components/player/BottomPlayer.tsx#L379) |
| Next/Previous | PRESERVED | Store chuyển theo queue/mode; thao tác chung ở BottomPlayer và Mini Player. [Store](../../FE/src/store/useAudioStore.ts) |
| Seek | PRESERVED | `seekTarget` và xử lý theo khả năng nguồn; thời điểm chính xác phụ thuộc IFrame/native. [Player](../../FE/src/components/player/BottomPlayer.tsx) |
| Volume | PRESERVED | Store giữ volume/mute, đồng bộ audio và YouTube. [Player](../../FE/src/components/player/BottomPlayer.tsx#L497) |
| Shuffle và Repeat loại trừ nhau | IMPROVED | Một `PlaybackMode` hợp nhất, kế hoạch shuffle và tùy chọn theo user. [Store](../../FE/src/store/useAudioStore.ts#L15) · [Preferences schema](../../BE/prisma/schema.prisma#L229) |
| Crossfade | REGRESSION | Hai deck native còn chạy ramp, nhưng khi hoàn tất standby bị pause và volume primary được phục hồi. Không có bước tiếp quản track/timestamp đã phát trên standby. Demo có cơ chế bàn giao trong `demo:FE/src/components/player/BottomPlayer.tsx`. YouTube bị vô hiệu hóa theo khả năng provider. [Fade](../../FE/src/components/player/BottomPlayer.tsx#L541) · [Capabilities](../../FE/src/lib/playback-source.ts#L82) |
| Dual-Deck Audio | REGRESSION | Hai phần tử audio vẫn hiện diện; sự kiện kết thúc deck chính và logic đổi bài tách khỏi ramp. Nguy cơ nghe lại đầu bài hoặc gián đoạn. Cần kiểm tra âm thanh thực khi seek/pause/đổi nguồn trong đoạn fade. [Player](../../FE/src/components/player/BottomPlayer.tsx#L541) · [Audio elements](../../FE/src/components/player/BottomPlayer.tsx#L792) |
| Playback Speed | IMPROVED | Có UI và áp dụng rate lên native/deck và adapter YouTube. Các rate YouTube thật còn phụ thuộc player. [Player](../../FE/src/components/player/BottomPlayer.tsx#L230) · [Adapter](../../FE/src/lib/youtube-playback-adapter.ts#L366) |
| Equalizer | IMPROVED | EQ Web Audio 3 band mới; chain hiện gắn deck chính. Cần thử CORS/âm thanh native cross-origin và độ đồng nhất với standby. [EQ](../../FE/src/components/player/BottomPlayer.tsx#L247) |
| Mini Player | PRESERVED | Mini Player render trong tab hoặc cửa sổ riêng. [BottomPlayer](../../FE/src/components/player/BottomPlayer.tsx#L959) |
| Picture-in-Picture | UNVERIFIED | Có Document PiP và fallback mini trong tab. Chưa chạy thử browser/permission/vòng đời đóng cửa sổ. [PiP hook](../../FE/src/hooks/useTabVisibility.ts#L124) |
| Karaoke LRC | MODIFIED | Vẫn phân biệt LRC đồng bộ và lời plain theo resolver. Audio/LRC chuẩn demo chuyển từ public sang test fixtures; không còn đường public cũ cho bài mẫu. [Lyrics](../../BE/src/modules/catalog/catalog.service.ts#L375) · [Fixtures](../../FE/tests/fixtures) · [Player tests](../../FE/tests/youtube-player.test.mjs) |

### Authentication, User Profile và Admin

| Chức năng | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Login | PRESERVED | AuthPortal, xác minh scrypt/trạng thái và phát session; thêm cookie refresh. [Portal](../../FE/src/components/auth/AuthPortal.tsx) · [Auth](../../BE/src/modules/auth/auth.service.ts#L40) |
| Register | PRESERVED | Form register, điều khoản, challenge OTP và email verification. [Portal](../../FE/src/components/auth/AuthPortal.tsx) · [Auth controller](../../BE/src/modules/auth/auth.controller.ts) |
| Gmail OTP | CONFLICT | Transport và flow tồn tại. Root thiếu SMTP credentials, mẫu HEAD không đưa nhóm SMTP từng có ở demo. [Mail service](../../BE/src/modules/auth/auth-mail.service.ts) · [Setup](../auth/EMAIL_OTP_SETUP.md) |
| Verify Email | PRESERVED | Challenge scoped theo purpose, xác nhận và tạo user trong transaction. [OTP](../../BE/src/modules/auth/otp.service.ts) |
| Forgot Password | PRESERVED | Endpoint tạo reset challenge và phản hồi chung, có thể không gửi mail khi SMTP thiếu. [OTP](../../BE/src/modules/auth/otp.service.ts) |
| Reset Password | IMPROVED | Verify/reset và tăng version của phiên để thu hồi token cũ. [OTP](../../BE/src/modules/auth/otp.service.ts) · [Guard](../../BE/src/modules/auth/guards/jwt-auth.guard.ts) |
| Google OAuth | CONFLICT | Backend và GSI còn trong source; thiếu cặp cấu hình client FE/BE đầy đủ ở máy này. [Portal](../../FE/src/components/auth/AuthPortal.tsx#L37) · [Google service](../../BE/src/modules/auth/google-oauth.service.ts) |
| Refresh Token | IMPROVED | Có refresh endpoint, cookie và retry sau 401; thiếu cơ chế vô hiệu hóa refresh cũ sau mỗi lần đổi. [Controller](../../BE/src/modules/auth/auth.controller.ts#L134) · [Service](../../BE/src/modules/auth/auth.service.ts#L120) |
| Session Management | MODIFIED | Cookie HttpOnly/SameSite và version tập trung; frontend vẫn lưu access token ở browser storage, logout/đổi mật khẩu có thể thu hồi toàn bộ phiên. [Cookies](../../BE/src/modules/auth/auth.controller.ts#L38) · [Client](../../FE/src/lib/api-client.ts#L105) |
| Cập nhật thông tin | IMPROVED | Route `/profile`, `PATCH /users/profile` và validate tên/URL. [Profile](../../FE/src/app/profile/page.tsx) · [Users](../../BE/src/modules/users/users.service.ts#L57) |
| Avatar | IMPROVED | Upload và serve ảnh theo controller; lưu file dưới `.uploads/avatars` của tiến trình. Cần ổ lưu bền khi deploy nhiều replica. [Controller](../../BE/src/modules/users/users.controller.ts#L75) · [Service](../../BE/src/modules/users/users.service.ts#L18) |
| Change Password | IMPROVED | Yêu cầu password hiện tại, ghi hash mới và tăng session version. [Users service](../../BE/src/modules/users/users.service.ts) · [Database](../../BE/src/database/database.service.ts#L1634) |
| Listening History (profile) | IMPROVED | Profile đọc lịch sử nghe theo user; yêu cầu có phiên đã qualified. [Profile](../../FE/src/app/profile/page.tsx) · [Listening](../../BE/src/modules/catalog/listening.service.ts) |
| Billing History | IMPROVED | Endpoint và tab lịch sử hóa đơn riêng của user. [Users](../../BE/src/modules/users/users.controller.ts#L109) · [Profile](../../FE/src/app/profile/page.tsx) |
| Admin Dashboard | IMPROVED | Route `/admin` và overview tổng hợp users, songs, payments. [FE Admin](../../FE/src/app/admin/page.tsx) · [API](../../BE/src/modules/admin/admin.controller.ts#L12) |
| User Management | IMPROVED | List/update role, tier, trạng thái trong Admin service. [Admin](../../BE/src/modules/admin/admin.service.ts#L49) |
| Song Management | IMPROVED | List/create/update/delete nội dung có kiểm tra ở backend. [Admin API](../../BE/src/modules/admin/admin.controller.ts#L36) |
| Payment Management | IMPROVED | Admin liệt kê giao dịch; route hiện là đọc, chưa có refund/chỉnh trạng thái từ portal. [Admin API](../../BE/src/modules/admin/admin.controller.ts#L60) |
| Authorization | IMPROVED | Backend áp `@Roles('ADMIN')` và global guards, FE chặn theo user. Admin mặc định là vấn đề bootstrap riêng. [Admin](../../BE/src/modules/admin/admin.controller.ts#L7) · [AppModule](../../BE/src/app.module.ts) |

### Music Library, Realtime và UI/UX

| Chức năng | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Playlist CRUD | MISSING | Create/read, sửa bài và visibility có mặt. Thiếu API rename/update metadata và xóa playlist hoàn chỉnh. Đây là thiếu bao phủ CRUD, không phải tính năng bị xóa khỏi demo. [API](../../BE/src/modules/catalog/playlists.controller.ts) · [Detail](<../../FE/src/app/playlist/[id]/page.tsx>) |
| Favorite | IMPROVED | Auth đặt like qua API, guest giữ dữ liệu riêng trong store. [Songs](../../BE/src/modules/catalog/songs.controller.ts) · [Store](../../FE/src/store/useAudioStore.ts#L210) |
| Listening History (library) | IMPROVED | Start/complete/history với actor, idempotency, threshold và read theo user. [Listening controller](../../BE/src/modules/catalog/listening.controller.ts) · [Listening service](../../BE/src/modules/catalog/listening.service.ts) |
| Playlist Detail | IMPROVED | Route riêng, play, sửa bài và visibility theo owner. [Detail](<../../FE/src/app/playlist/[id]/page.tsx>) |
| Mood Hub | IMPROVED | Thẻ mood, filter và lời chào theo thời điểm. [MainContent](../../FE/src/components/layout/MainContent.tsx#L249) |
| Charts | CONFLICT | UI có All/Week/Day/Mood. Week/Day xếp theo hệ số sinh từ ID nhân tổng lượt thay vì ngày nghe. [FE](../../FE/src/components/layout/MainContent.tsx#L278) · [BE](../../BE/src/modules/catalog/catalog.service.ts#L300) |
| Ranking | CONFLICT | `rankDelta` và `isNew` do ID quyết định, chưa đối chiếu hai kỳ thống kê. [Charts](../../BE/src/modules/catalog/catalog.service.ts#L322) |
| Jam Room | IMPROVED | Demo room in-memory. Develop dùng snapshot/revision trong MySQL và SSE app; vẫn có nhánh in-memory khi DB không phải Prisma. [Persistent Jam](../../BE/src/modules/jam/persistent-jam.service.ts) |
| Host Permission | IMPROVED | Host được điều khiển playback, rời phòng thì đóng phòng; server xác nhận actor từ auth. [Jam](../../BE/src/modules/jam/persistent-jam.service.ts#L100) |
| Member Permission | MODIFIED | Member được thêm hàng đợi và reaction, quyền phát thuộc host. REST/SSE gắn membership; guest truy cập room thu hẹp so với luồng demo. [Jam](../../BE/src/modules/jam/persistent-jam.service.ts#L124) · [Controller](../../BE/src/modules/jam/jam.controller.ts) |
| Shared Queue | IMPROVED | Queue trong snapshot, có giới hạn, chặn xung đột dựa trên revision. [Jam](../../BE/src/modules/jam/persistent-jam.service.ts#L146) |
| Playback Synchronization | UNVERIFIED | FE EventSource có credentials và nhận revision. Chưa đo độ lệch, reconnect, luồng nhiều thiết bị và nguồn bị chặn. [FE Jam store](../../FE/src/store/useJamStore.ts#L37) · [BE stream](../../BE/src/modules/jam/persistent-jam.service.ts#L175) |
| Liquid Glass | MODIFIED | Tiếp tục dùng theme token, surfaces, sidebar/chat layout theo bản pass. [Tokens](../../FE/src/app/tokens.css) · [Shell](../../FE/src/app/shell.css) |
| Sidebar | MODIFIED | Điều hướng và collapse/layout đổi theo workspace; component còn. [Sidebar](../../FE/src/components/layout/Sidebar.tsx) |
| Header | MODIFIED | TopNav mới nối auth/profile/admin, giữ tìm kiếm và điều hướng. [TopNav](../../FE/src/components/layout/TopNav.tsx) |
| Hero Banner | IMPROVED | Banner chuyển giữa đĩa và stage YouTube dựa vào track. [Hero](../../FE/src/components/layout/MainContent.tsx#L201) |
| Animated Vinyl | PRESERVED | CSS quay khi người dùng cho phép motion, Hero đổi sang stage video khi thích hợp. [CSS](../../FE/src/components/layout/discovery.css#L243) |
| Animated Sound Wave | MODIFIED | Hiệu ứng thanh âm/visualizer trong giao diện và player vẫn có; lớp reactive Pro Stage ở mốc trung gian bị bỏ. Chưa đo animation khi audio thực. [Player](../../FE/src/components/player/BottomPlayer.tsx) · [Roadmap Pro Stage](../ROADMAP_PENDING_FEATURES.md) |
| AI Chatbox | MODIFIED | Drawer mới, Markdown, màn welcome, streaming, trạng thái lỗi và thao tác theo lượt. [Drawer](../../FE/src/components/ai/AiChatDrawer.tsx) |
| Music Grid | IMPROVED | Card/grid còn và thêm remote search, load-more, mood/ranking. [MainContent](../../FE/src/components/layout/MainContent.tsx#L354) · [SongCard](../../FE/src/components/layout/SongCard.tsx) |
| Authentication Portal | PRESERVED | App Router có login/register/forgot/reset/verify, dùng portal chung. [Auth routes](<../../FE/src/app/(auth)>) · [Portal](../../FE/src/components/auth/AuthPortal.tsx) |
| Popup | MODIFIED | Dùng Popover, modal Jam và mini PiP. Pro customizer ở commit trung gian không còn điểm gọi. [Popover](../../FE/src/components/common/Popover.tsx) · [Jam modal](../../FE/src/components/jam/JamRoomModal.tsx) |
| Responsive | UNVERIFIED | Có CSS breakpoint và script browser regression hiện hữu. Chưa chạy script browser/live trong lần này. [Discovery CSS](../../FE/src/components/layout/discovery.css#L96) · [Browser fixture](../../FE/tests/layout-regression.browser.mjs) |
| Pro Stage (ngoài snapshot demo) | MISSING | Có ở `a111b70:FE/src/app/page.tsx` và `components/pro`, bị bỏ trong tích hợp pass. Gói VIP và VNPay vẫn có đường nghiệp vụ riêng. [Roadmap](../ROADMAP_PENDING_FEATURES.md) · [Billing](../../BE/src/modules/billing/billing.service.ts) |

Khác biệt cần giữ riêng khi đối chiếu là main/demo dùng workflow config BE, khóa auth và tài nguyên player theo snapshot cũ; develop đưa config về root, có thêm DB persistence, đổi adapter và dời assets mẫu. Không có commit demo độc lập để lấy lại nguyên nhánh. Phần nên đối chiếu từng đoạn là giao thức bàn giao deck, tài nguyên demo được cấp phép và hành vi guest Jam. [Config cũ/mới](../refactor/ENVIRONMENT_AUDIT.md) · [Lịch sử recovery](DATABASE_REGRESSION_RECOVERY.md)

## 5. Environment configuration

### Kết quả theo thành phần

Đây là kiểm tra tĩnh cấu hình hiệu lực ở workspace, gồm độ đầy đủ của nhóm biến và đối chiếu FE/BE khi cần. Trạng thái không xác nhận provider đã cấp quyền, credential còn hiệu lực hoặc database đang truy cập được.

| Thành phần | Trạng thái |
| --- | --- |
| Gemini | CONFIGURED |
| YouTube | CONFIGURED |
| Gmail SMTP | MISSING |
| JWT | CONFIGURED |
| Google OAuth | MISSING |
| VNPay | CONFIGURED |
| Database | CONFIGURED |

### File và cơ chế nạp

| Phạm vi | Kết quả |
| --- | --- |
| File hiện có | Root `.env`, root `.env.example` và một bản lưu `.mysql-dev/.env.example.before-develop-…`. Kiểm tra cả file ẩn/ignored ngoài dependencies, build cache và datadir. Không có file `.env*` runtime dưới FE/BE. So thêm `HEAD:.env.example` và `demo:BE/.env.example`; tệp archive dạng `.conf` là dữ liệu lịch sử, không tham gia nạp mặc định. Không có khai báo tên biến lặp trong các file dotenv đã kiểm. [Ignore](../../.gitignore) · [Tài liệu archive](../refactor/LEGACY_DATABASE_CLEANUP.md) |
| Root `.env` | BE đọc qua URL tương đối với module rồi để `process.env` ghi đè. Nếu process có `NODE_ENV=test`, BE bỏ qua file. Cơ chế này cũng được dùng cho cấu hình validation và mode AI-only. [Env loader](../../BE/src/config/env.config.ts#L66) |
| `BE/.env` | `BE/src/config/env.config.ts` không đọc đường dẫn này. Template demo trước đây chứa SMTP và OTP. Nếu chép file BE cũ trở lại, app loader hiện hành vẫn đọc root. [Env loader](../../BE/src/config/env.config.ts#L66) |
| Frontend | Next nạp môi trường app theo quy tắc của FE; `next.config.ts` đọc thêm root và allowlist `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, ưu tiên giá trị trong process. API URL vắng ở root hiện tại nên client rơi về mặc định localhost. Google ID server có cấu hình nhưng thiếu public ID tương ứng. Public env được đóng gói khi build. [Next config](../../FE/next.config.ts#L6) · [API base](../../FE/src/lib/api-client.ts#L80) · [Auth Portal](../../FE/src/components/auth/AuthPortal.tsx#L37) |
| Docker | Các script root gọi Compose mặc định từ root. Root dotenv dùng cho nội suy, chỉ các biến có trong `environment` mới truyền vào container. Hai compose file khai báo bộ biến và volume khác nhau. Compose root dùng `MYSQL_ROOT_PASSWORD`, `MYSQL_DATABASE`, `MYSQL_HOST_PORT`; profile existing thêm `MYSQL_EXISTING_VOLUME`, `MYSQL_USER`, `MYSQL_PASSWORD`. [Compose root](../../docker-compose.yml) · [Compose BE](../../BE/docker-compose.mysql.yml) · [Scripts](../../package.json) |
| Prisma | `BE/prisma.config.ts` nạp root qua `loadEnvFile`; Prisma dùng `env("DATABASE_URL")`. CLI path này khác runtime validation của Nest và không kế thừa kiểm tra `DB_MODE`/OTP/JWT của Nest. `db:status` có loader riêng và chỉ truy vấn catalog/metadata. [Prisma config](../../BE/prisma.config.ts) · [Datasource](../../BE/prisma/schema.prisma#L5) · [Status](../../scripts/database-status.mjs) |
| Dư/legacy | `AUTH_TEST_DATABASE_URL` dùng riêng cho harness MySQL gated. `OTP_LENGTH` còn ở template demo, flow hiện định dạng 6 chữ số trong source. `DB_MODE=auto` còn được nhận để tương thích, được chuẩn hóa về mysql. Nhóm `MYSQL_*` phục vụ Compose; thay nhóm này không tự thay `DATABASE_URL`. [Harness](../../BE/test/isolated-mysql.ts) · [OTP](../../BE/src/modules/auth/otp.service.ts#L148) · [Config](../../BE/src/config/env.config.ts#L171) |
| Biến còn thiếu | Root thiếu `SMTP_USER`, `SMTP_PASS`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_API_URL`. `SMTP_HOST/PORT/SECURE/FROM_NAME/FROM_EMAIL`, cờ và giới hạn `GEMINI_*/AI_CHAT_*/YOUTUBE_*`, `DEV_FALLBACK_MEMORY`, các TTL/cooldown OTP có default trong code. File mẫu HEAD cần bổ sung nhóm SMTP, public Google ID và các cờ vận hành tùy chọn dưới dạng placeholder. [Config](../../BE/src/config/env.config.ts#L204) · [Next config](../../FE/next.config.ts) |
| File mẫu chưa stage | Hai trường khóa provider khác với blob HEAD và khớp giá trị ở root runtime. Một trường có hình dạng khóa provider hợp lệ về cú pháp. HEAD giữ hai trường khóa trống. Tránh đưa bản working tree này vào Git/chia sẻ. Việc lộ ra ngoài máy và hiệu lực của khóa chưa được xác minh. [File mẫu cục bộ](../../.env.example) · [Phạm vi ignore](../../.gitignore) |

**Kết luận** Một root `.env` đủ cho FE, BE, Prisma và Compose ở workflow hiện tại. Vẫn cần giữ hai nhóm tên FE/BE khi cấu hình Google, API URL phía browser khi deploy, và phân biệt credential bootstrap Compose với tài khoản runtime của Prisma. Các tham số timeout/language/region có thể để giá trị mặc định nếu phù hợp. [Root workflow](../../README.md) · [Config](../refactor/ENVIRONMENT_CONFIGURATION.md)

## 6. Database compatibility

### 16 bảng nghiệp vụ hiện tại

Tên cột trong hai cột cuối là tên field Prisma. Cột vật lý dùng các `@map` trong schema. Các trường bắt buộc có default hoặc do Prisma điền vẫn là non-nullable. Các relation Prisma dạng mảng không phải cột vật lý. Cơ sở có migration ledger `_prisma_migrations` khi được quản lý bởi Prisma Migrate, ngoài 16 bảng dưới đây. [Schema](../../BE/prisma/schema.prisma) · [Reference DDL](../database/schema.reference.sql) · [Từ điển dữ liệu](../database/DATA_DICTIONARY.md)

| Bảng | PK, unique, index và FK | Bắt buộc | Nullable |
| --- | --- | --- | --- |
| `users` | PK id; unique email, googleId; parent của library/profile/payment/AI/Jam | id, email, fullName, role, planTier, createdAt, updatedAt, status, sessionVersion | passwordHash, avatarUrl, googleId, vipExpiresAt, emailVerifiedAt |
| `auth_otp_challenges` | PK id; unique (email,purpose); index expiresAt. userId là scalar, không có FK | id, email, purpose, digest, expiresAt, sentAt, windowStart, sends, attempts | userId, sessionVersion, fullName, passwordHash, consumedAt |
| `songs` | PK id; index mood và playCount | id, title, artist, album, duration, audioUrl, coverUrl, mood, moodLabel, bpm, playCount, isVipOnly, createdAt | lyricsUrl |
| `user_song_likes` | PK (userId,songId); index songId; FK users và songs đều Cascade | userId, songId, createdAt | — |
| `playlists` | PK id; index userId/mood; FK users SetNull | id, title, description, coverUrl, isAiGenerated, isPublic, revision, createdAt, updatedAt | userId, mood |
| `playlist_songs` | PK (playlistId,songId); index songId và (playlistId,position); FK playlists/songs Cascade | playlistId, songId, position, addedAt | — |
| `ai_chat_logs` | PK id; index (userId,createdAt), generatedPlaylistId, (conversationId,createdAt,id); FK user/playlist SetNull, conversation Cascade | id, userMessage, aiReply, detectedMood, targetBpm, createdAt | userId, generatedPlaylistId, conversationId |
| `artists` | PK id; unique slug | id, name, slug | — |
| `song_artists` | PK (songId,artistId); index (artistId,songId); FK song Cascade/artist Restrict | songId, artistId, position | — |
| `music_sources` | PK id; unique (provider,externalId); index (songId,provider); song Cascade | id, songId, provider, externalId, url, attribution | lyricsUrl |
| `playback_preferences` | PK/FK userId Cascade; index/FK lastSongId SetNull | userId, volume, mode, crossfadeEnabled, crossfadeDuration, updatedAt | lastSongId, resumePosition |
| `listening_sessions` | PK id; unique (actorKey,requestKey); index (userId,qualifiedAt,id), (songId,qualifiedAt); user Cascade/song Restrict | id, requestKey, actorKey, songId, startedAt | userId, qualifiedAt, listenedSeconds |
| `ai_conversations` | PK id; index (userId,updatedAt,id); FK user Cascade | id, userId, title, createdAt, updatedAt | — |
| `jam_rooms` | PK id; unique code; index (hostId,closedAt), expiresAt; FK host Restrict | id, code, hostId, expiresAt, snapshot, revision, createdAt | closedAt |
| `jam_room_members` | PK (roomId,userId); index (userId,roomId); FK room/user Cascade | roomId, userId, joinedAt | — |
| `payment_transactions` | PK id; unique txnRef; index (userId,createdAt), status; FK user Cascade | id, txnRef, userId, amountVnd, status, createdAt | vnpTransactionNo, rawIpnPayload, paidAt |

### Migration history và đối chiếu ngoài DB

| Migration | Ý nghĩa |
| --- | --- |
| `20261118000000_init_mysql_3nf` | 7 bảng ban đầu và các FK cho library, chat, billing. [SQL](../../BE/prisma/migrations/20261118000000_init_mysql_3nf/migration.sql) |
| `20261129000000_auth_otp` | Bổ sung cột auth trong users và bảng OTP, tạo mốc 8 bảng. [SQL](../../BE/prisma/migrations/20261129000000_auth_otp/migration.sql) |
| `20261211090000_persistent_music_workspace` | Thêm 8 bảng, hai cột workspace ở playlist/chat cùng dữ liệu cập nhật/backfill khi áp dụng, FK/index và 4 CHECK cho playback/listening. [SQL](../../BE/prisma/migrations/20261211090000_persistent_music_workspace/migration.sql) |
| `20261211110000_case_sensitive_music_sources` | Đặt `music_sources.external_id` sang `utf8mb4_bin`. Prisma schema không biểu diễn collation và CHECK tương đương. [SQL](../../BE/prisma/migrations/20261211110000_case_sensitive_music_sources/migration.sql) |

Đối chiếu bằng parser ngoại tuyến xác nhận `schema.reference.sql` và dump đã lưu ngày 11/12 cùng có đầy đủ 16 bảng nghiệp vụ, 20 FK và 4 CHECK. Tập tên cột và nullability trùng với mapping Prisma ở cả hai. Dump ngày 11/12 có ledger và dùng `utf8mb4_unicode_ci` cho `music_sources.external_id`; DDL tham chiếu có `utf8mb4_bin`. Một ID nguồn chỉ khác hoa/thường có thể đụng unique hoặc được so sánh sai trên snapshot dùng collation cũ. File `BE/database/dmptify_mysql_3nf.sql` đã rút thành chú thích, không thể bootstrap schema. **BLOCKED đối với instance thủ công hiện hành** cho tới khi có DDL/ledger chỉ đọc đã được người sở hữu xác nhận. Snapshot cũ không xác định bảng nào đang thiếu, quyền runtime hay migration nào đã chạy trên instance đích. [DDL](../database/schema.reference.sql#L131) · [Migration collation](../../BE/prisma/migrations/20261211110000_case_sensitive_music_sources/migration.sql) · [Legacy SQL](../../BE/database/dmptify_mysql_3nf.sql)

### Khởi động, fallback và thao tác có thể ghi

| Đường chạy | Tác động theo source |
| --- | --- |
| Nest bình thường | `DatabaseService.onModuleInit()` gọi `initializeDriver()`, tạo Prisma và thử `SELECT 1` với timeout 1,5 giây. Nếu kết nối được và môi trường không phải test, chạy `ensureMysqlSeedData()`. Chức năng này áp dụng cả production. [Database](../../BE/src/database/database.service.ts#L368) |
| Auto-seed users | Mỗi startup thử `upsert` ba user FREE/VIP/ADMIN theo email, dùng hash và vai trò trong seed-data, nhánh update rỗng. Xảy ra cả khi catalog đã có bài. Tài khoản mới nhận mặc định ACTIVE của schema. Xóa seed user trên DB trong khi startup tự seed vẫn bật có thể khiến user được tạo lại. [Seed startup](../../BE/src/database/database.service.ts#L427) · [User defaults](../../BE/prisma/schema.prisma#L34) |
| Auto-seed catalog | Sau user, đếm bài theo `visibleSongWhere`. Nếu bằng 0, upsert mỗi bài V-Pop theo ID rồi upsert nguồn YouTube theo khóa ghép. Không thấy insert playlist, like, artist hoặc migration trong method này. Không có transaction bao toàn bộ vòng lặp; sau lỗi giữa chừng, restart có thể thấy ít nhất một bài và bỏ qua phần còn lại. [Seed catalog](../../BE/src/database/database.service.ts#L452) |
| Lỗi seed/readiness | Các catch ghi cảnh báo và để app tiếp tục. Readiness dựa trên probe kết nối, nên có thể báo ready trong khi thiếu bảng/schema hoặc seed chưa đủ. Các lỗi Prisma ở startup được đưa vào logger dưới dạng message; cần rà redaction trên môi trường vận hành. [Init](../../BE/src/database/database.service.ts#L413) · [Readiness](../../BE/src/app.controller.ts#L37) · [DB health](../../BE/src/database/database.service.ts#L562) |
| `DEV_FALLBACK_MEMORY` | Chỉ bật khi development và giá trị đúng `true`. Khi probe lỗi, module chốt store memory có dữ liệu mẫu theo init promise, mất dữ liệu tạm khi restart, không tự chuyển lại MySQL. Production bỏ qua cờ này. `DB_MODE=memory` dùng test, `auto` chuẩn hóa về mysql. [Config](../../BE/src/config/env.config.ts#L171) · [Fallback](../../BE/src/database/database.service.ts#L379) |
| `dev:ai` và test | AI-only dùng module riêng, bỏ kết nối Prisma runtime; normal test mode memory không chạy seed MySQL. Unit có một fixture probe một địa chỉ loopback riêng giả lập DB không sẵn sàng. [AI-only](../../BE/src/ai-only.module.ts) · [DB unit](../../BE/src/database/database.service.spec.ts#L44) |
| `db:up` | `docker compose up -d mysql`. Root Compose MySQL 8.0 bind loopback 3307 mặc định. Khi volume mới, entrypoint khởi tạo data dir, database và root bootstrap. Compose root không tạo app user tương ứng với mọi `DATABASE_URL`. Dùng default yếu nếu thiếu biến mật khẩu. 3307 xung đột nếu instance native hoặc compose khác đang giữ cổng. [Root Compose](../../docker-compose.yml) |
| Compose hiện có | `BE/docker-compose.mysql.yml` dùng MySQL 8.4, profile `existing-mysql`, external volume và healthcheck bằng user đã cấu hình. Hai compose file dùng tên volume/điều kiện bootstrap khác, cùng mặc định cổng host 3307. Không coi hai volume là cùng dữ liệu. [Compose BE](../../BE/docker-compose.mysql.yml) |
| `db:down` | Script gọi `docker compose down` cho project mặc định, dừng và xóa container/network của project, không có cờ `-v`. [Scripts](../../package.json) |
| `db:push` | Gọi `prisma db push`, có khả năng đổi cấu trúc target theo schema mà không ghi migration tương ứng. Có thể bỏ qua ngữ nghĩa CHECK/collation của SQL thủ công, và có thể yêu cầu xác nhận mất dữ liệu khi gặp drift. [BE scripts](../../BE/package.json) · [Migration SQL](../../BE/prisma/migrations/20261211110000_case_sensitive_music_sources/migration.sql) |
| `db:status` | Thực thi SELECT database/version, bảng/cột/constraints từ `information_schema`. Không xác nhận từng kiểu, FK, index, collation hay ledger. Script không được gọi trong audit này. [Status](../../scripts/database-status.mjs) |

Ngoài startup, thao tác người dùng mới đi vào ghi playlist/like/listening, OTP, AI mood, Jam, IPN VNPay hoặc upload. Module init kiểm kê được chỉ gọi DB init ở trên. Phương án tương thích nên dựa trên DDL hiện hành gồm PK/FK, unique, CHECK, kiểu enum, collation, version, ledger và quyền của app user trước khi cân nhắc thay đổi schema. [AppModule](../../BE/src/app.module.ts) · [Database service](../../BE/src/database/database.service.ts)
+
## 7. Security audit

| Kiểm tra | Kết quả |
| --- | --- |
| Hardcoded passwords, admin và demo | Seed có hash cố định cho ba tài khoản, admin có role ADMIN, route login hợp lệ cho user có hash và trạng thái active. Seed từ startup không loại trừ production. Nếu admin seed chưa có và quyền app cho phép insert, có thể tạo lại tài khoản đặc quyền với thông tin xác thực mặc định. Compose có mặc định mật khẩu root yếu, chỉ bind loopback trong file hiện tại. Không thử đăng nhập, khôi phục hash hoặc kiểm chứng bất kỳ credential thật nào. [Seed](../../BE/src/database/seed-data.ts#L48) · [Startup](../../BE/src/database/database.service.ts#L413) · [Login](../../BE/src/modules/auth/auth.service.ts#L40) · [Compose](../../docker-compose.yml) |
| JWT Secret | Chữ ký HS256 và kiểm tra expiry/token type. Config production yêu cầu tối thiểu 32 ký tự và chặn một số mẫu placeholder, dev cho độ dài tối thiểu thấp hơn. Độ dài và định dạng không xác thực được entropy. Guard kiểm tra lại user, suspension, role theo danh tính hiện tại và sessionVersion. [JWT](../../BE/src/modules/auth/jwt.service.ts) · [Config](../../BE/src/config/env.config.ts#L180) · [Guard](../../BE/src/modules/auth/guards/jwt-auth.guard.ts#L50) |
| Refresh Token | Cookie HttpOnly, SameSite Lax và Secure ở production. Access/refresh được phân loại riêng. Refresh ký token mới trên cùng sessionVersion, không có jti/family/ledger thu hồi token cũ theo từng lần refresh. Tài liệu gọi rotation, server thực tế chỉ phát lại và hỗ trợ revoke theo user. Refresh còn nâng cookie lên dạng persistent sau login chọn không ghi nhớ; cần chốt chính sách phiên. [Auth controller](../../BE/src/modules/auth/auth.controller.ts#L38) · [Refresh](../../BE/src/modules/auth/auth.service.ts#L120) · [JWT](../../BE/src/modules/auth/jwt.service.ts#L41) |
| Session/CSRF | Access token còn trong sessionStorage/localStorage và gửi Bearer. Cookie state-changing của route có guard kiểm tra Origin. Refresh là public và có cookie riêng với SameSite Lax. Cần kiểm thử proxy/origin và cookie theo topology deploy thật. [Client](../../FE/src/lib/api-client.ts#L105) · [Guard](../../BE/src/modules/auth/guards/jwt-auth.guard.ts#L64) · [Auth controller](../../BE/src/modules/auth/auth.controller.ts#L134) |
| OTP Security | Dùng randomInt, HMAC digest, timing-safe compare, TTL, giới hạn gửi/thử và transaction tiêu thụ challenge. Tách purpose REGISTER/RESET_PASSWORD. Gmail thật và concurrency trên DB thật chưa được chạy. [OTP service](../../BE/src/modules/auth/otp.service.ts) · [Config](../../BE/src/config/env.config.ts#L204) |
| API Key Exposure | FE chỉ allowlist hai biến public. Working copy của `.env.example` có credential-like settings bằng runtime trong khi HEAD để trống. Không có bằng chứng chúng đã được commit trong diff này hoặc gửi tới client. Nên coi file mẫu chưa stage là nhạy cảm. [Next config](../../FE/next.config.ts#L6) · [Template](../../.env.example) |
| Authorization | Admin có global guard và role ADMIN. Auth guard tải user hiện hành giúp cache role/token claim cũ không quyết định quyền. Việc seed admin vẫn mở một đường cấp quyền đặc biệt tại bootstrap. [App module](../../BE/src/app.module.ts) · [Roles guard](../../BE/src/modules/auth/guards/roles.guard.ts) · [Admin](../../BE/src/modules/admin/admin.controller.ts#L7) |
| Database Fallback | Fallback giới hạn dev, nhưng store mẫu làm cho thay đổi có vẻ thành công và biến mất khi restart. Nhánh complete listening memory dùng threshold 1 và duration tính theo catalog, khác quy tắc của MySQL. Không dùng mode này làm bằng chứng cho kết quả runtime MySQL. [Fallback](../../BE/src/database/database.service.ts#L386) · [Listening](../../BE/src/modules/catalog/listening.service.ts#L50) |
| VNPay Signature | HMAC-SHA512, so sánh timing-safe, kiểm tra merchant và số tiền, cập nhật payment/VIP trong transaction với điều kiện idempotency. Return route chỉ phản ánh kết quả, IPN là đường xác nhận nghiệp vụ. Delivery thực và retry ngoài mạng thử nghiệm còn UNVERIFIED. [Signer](../../BE/src/modules/billing/vnpay.signer.ts#L64) · [Billing](../../BE/src/modules/billing/billing.service.ts#L110) |
| Guest Data Isolation | FE tách guest library và scope chat; track request gắn `guest:`/ `user:` server-side. Guest actor là ID giả danh do client cung cấp, dùng cho listening và không thay thế auth người dùng. Streaming chat public nhận lịch sử do client gửi, giới hạn theo IP/concurrency ở từng process. [Audio store](../../FE/src/store/useAudioStore.ts#L210) · [Listening actor](../../BE/src/modules/catalog/listening.service.ts#L13) · [AI rate limit](../../BE/src/modules/ai-mood/conversation.controller.ts#L92) |
| Playlist Ownership | Read phân biệt public/owner, ghi dùng actor đăng nhập và owner, edit bài dùng revision để xử lý cạnh tranh. Cần nghiệm thu chéo hai user qua DB cô lập cho list/detail/update và race khi đổi visibility. [Catalog](../../BE/src/modules/catalog/catalog.service.ts#L489) · [Playlist API](../../BE/src/modules/catalog/playlists.controller.ts) |
| Jam Room Permissions | Server kiểm membership để read/stream, phân quyền host đối với play, pause, seek và điều khiển queue. Member được thêm bài và reaction. Mutation dùng guard revision và transaction. Chưa xác minh đồng thời trên nhiều tab/replica với DB thật. [Jam service](../../BE/src/modules/jam/persistent-jam.service.ts) · [Controller](../../BE/src/modules/jam/jam.controller.ts) |

## 8. Baseline testing

| Kiểm tra | Lệnh kiểm tra | Baseline yêu cầu | Kết quả |
| --- | --- | --- | --- |
| FE Typecheck | `npm.cmd --prefix FE run typecheck -- --incremental false` | PASS | PASS |
| BE Typecheck | `npm.cmd --prefix BE run typecheck -- --incremental false` | PASS | PASS |
| FE Lint | `npm.cmd run lint:fe` | PASS | PASS |
| BE Lint | `npm.cmd run lint:be` | PASS | PASS |
| FE Unit | `npm.cmd run test:fe` | 46/46 | PASS 46/46 |
| BE Unit | `npm.cmd run test:be` | 84/84 | PASS 84/84, 20 file |
| FE Build | `npm.cmd run build:fe` | PASS | PASS, Next/Turbopack, 12 mục prerender được xử lý |
| BE Build | `npm.cmd run build:be` | PASS | PASS, Nest build |

Unit chạy với `NODE_ENV=test`, không sao chép bất kỳ file môi trường thật nào vào snapshot test, bộ MySQL E2E không chạy. Fixture BE dùng một port loopback giả định không có listener để kiểm tra DB unreachable. FE build dùng API loopback không hoạt động và output riêng trong bản sao. Hai lượt FE đầu gặp giới hạn của cách cô lập dependency bằng junction và cache Turbopack còn tham chiếu đường dẫn loader cũ. Lượt cuối dùng bản copy dependency vật lý, chuyển junction ra khỏi FE, tạo output mới và PASS với script mặc định. Oxlint bỏ qua snapshot nằm trong thư mục bị Git ignore, nên BE lint chạy lại trực tiếp ở workspace bằng lệnh gốc và PASS. Các script và test giữ nguyên. [Root scripts](../../package.json) · [Vitest](../../BE/vitest.config.ts) · [DB unit](../../BE/src/database/database.service.spec.ts#L44) · [FE tests](../../FE/tests)

Mốc 84/84 và 46/46 là chuẩn yêu cầu cho lần audit này. `FINAL_TEST_REPORT.md` mô tả mốc refactor cũ 41/41 và 69/69. Báo cáo YouTube trước đó ghi BE 81/81. Các số lịch sử khác nhau vì scope và thời điểm khác nhau. Browser/layout, Gmail, Google OAuth, Gemini, YouTube playback, VNPay live, DB thủ công và MySQL E2E không thuộc các kết quả PASS này. [Kết quả refactor](../refactor/FINAL_TEST_REPORT.md) · [YouTube report](../integration/YOUTUBE_DATA_API_REPORT.md)

## 9. Danh sách lỗi và file cần chỉnh trong đợt sau

| Mức và mã | Phát hiện, tác động | Nơi cần sửa hoặc nghiệm thu |
| --- | --- | --- |
| **P0 — DB-01** | Startup production có thể tạo admin demo ACTIVE với hash cố định. Block triển khai cho đến khi bỏ đường tạo mặc định và kiểm tra tài khoản đã từng được seed tại môi trường đích được phép. | [Database init](../../BE/src/database/database.service.ts#L413), [seed-data](../../BE/src/database/seed-data.ts#L74), [config](../../BE/src/config/env.config.ts) |
| **P1 — ENV-01** | Khóa runtime xuất hiện trong file mẫu chưa stage. Rủi ro chia sẻ/commit nhầm, trạng thái phát tán chưa xác nhận. | [Template](../../.env.example), [Git ignore](../../.gitignore) và quy trình secret scanning. Nghiệm thu xử lý khóa với chủ sở hữu nếu đã chia sẻ |
| **P1 — DB-02** | Tương thích DB hiện hành BLOCKED. Dump và reference dùng collation khác nhau cho external ID. `db:push` có thể áp DDL sai đích hoặc mất các ràng buộc ngoài Prisma. | [Schema](../../BE/prisma/schema.prisma), [migrations](../../BE/prisma/migrations), [workflow DB](../database/MIGRATION_GUIDE.md), [scripts](../../package.json) |
| **P1 — AUTH-01** | Refresh token cũ vẫn hợp lệ tới expiry hoặc revoke toàn user, thiếu rotation/family. Remember-me bị thay đổi khi refresh. | [JWT](../../BE/src/modules/auth/jwt.service.ts), [service](../../BE/src/modules/auth/auth.service.ts#L120), [controller](../../BE/src/modules/auth/auth.controller.ts#L134), [client](../../FE/src/lib/api-client.ts#L245) |
| **P1 — AUTH-02** | Gmail SMTP và Google OAuth MISSING ở cấu hình tĩnh. Đăng ký qua mail, reset bằng OTP hoặc login Google chưa nghiệm thu được trên cấu hình hiện tại. | [Example](../../.env.example), [mail service](../../BE/src/modules/auth/auth-mail.service.ts), [Next config](../../FE/next.config.ts), [AuthPortal](../../FE/src/components/auth/AuthPortal.tsx) |
| **P1 — PLAY-01** | Native crossfade thiếu bàn giao standby và phụ thuộc song end riêng. Demo còn handshake; develop dùng singleton cho YouTube nên không thể phục hồi nguyên player. | [BottomPlayer](../../FE/src/components/player/BottomPlayer.tsx#L541), [Audio store](../../FE/src/store/useAudioStore.ts), [adapter](../../FE/src/lib/youtube-playback-adapter.ts) |
| **P1 — CHART-01** | Ngày/tuần và ▲/▼/NEW hiển thị như số đo thật nhưng được suy từ tổng lượt và ID. | [Catalog ranking](../../BE/src/modules/catalog/catalog.service.ts#L300), [Listening](../../BE/src/modules/catalog/listening.service.ts), [Chart UI](../../FE/src/components/layout/MainContent.tsx#L278) |
| **P2 — DB-03** | Port 3307 trùng giữa hai Compose và local. Root Compose mặc định dùng root credential yếu/volume mới; profile existing dùng credential/volume có trước. | [Compose root](../../docker-compose.yml), [Compose BE](../../BE/docker-compose.mysql.yml), [database setup](../database/DATABASE_SETUP.md) |
| **P2 — DB-04** | Seed catalog có thể dở dang và không tự bổ sung nếu đã có một bài. Readiness chỉ probe kết nối. Memory completion khác threshold MySQL. | [Seed](../../BE/src/database/database.service.ts#L452), [readiness](../../BE/src/app.controller.ts#L37), [Listening](../../BE/src/modules/catalog/listening.service.ts#L50) |
| **P2 — AI-01** | History của streaming drawer chỉ ở tab, độc lập với luồng lưu lịch sử MySQL. Nút clear không xóa dữ liệu phía server của luồng khác. | [Drawer](../../FE/src/components/ai/AiChatDrawer.tsx#L183), [Conversation](../../BE/src/modules/ai-mood/conversation.controller.ts#L111), [AI Mood](../../BE/src/modules/ai-mood/ai-mood.controller.ts#L30) |
| **P2 — LIB-01** | Thiếu rename/change metadata và delete playlist xuyên suốt API/FE. | [Playlists](../../BE/src/modules/catalog/playlists.controller.ts), [Catalog](../../BE/src/modules/catalog/catalog.service.ts), [Detail](<../../FE/src/app/playlist/[id]/page.tsx>) |
| **P2 — QA-01** | Chưa có kết quả cho player native/YouTube, PiP, responsive, Jam multi-client và auth/payment qua provider trong audit. Điều kiện kiểm thử cần môi trường cô lập. | [Browser script](../../FE/tests/layout-regression.browser.mjs), [Jam store](../../FE/src/store/useJamStore.ts), [MySQL test gate](../../BE/test/isolated-mysql.ts) |
| **P3 — DOC-01** | README/roadmap/setup mô tả xen kẽ PostgreSQL/MongoDB, file/env/script cũ, charts hoàn tất và Pro Stage. Git diff giữa hai mốc còn whitespace trong một số docs/migration. | [README](../../README.md), [Roadmap](../ROADMAP_PENDING_FEATURES.md), [DB setup](../database/DATABASE_SETUP.md), [Migration](../../BE/prisma/migrations/20261211090000_persistent_music_workspace/migration.sql) |

## 10. Phương án giữ chức năng tốt và lộ trình

1. **Chốt an toàn vận hành.** Ưu tiên ngăn production seed demo theo mọi mode và dùng bước cấp admin riêng có kiểm soát. Đối chiếu tài khoản demo từng được tạo trong môi trường được phê duyệt, làm sạch mẫu env và chốt rotation của refresh. Tiêu chí nghiệm thu gồm không tạo admin khi khởi động production và token refresh trước đó không được dùng lại theo chính sách mới. [DB init](../../BE/src/database/database.service.ts#L386) · [Auth](../../BE/src/modules/auth/auth.service.ts#L120)
2. **Chốt tương thích MySQL ngoại tuyến.** Nhận DDL/ledger xác nhận của DB thủ công, so với mapping và migration qua từng cột/index/FK/CHECK/collation. Chốt một workflow native hoặc Docker cho mỗi môi trường, tách runtime account và bootstrap, chuẩn hóa root env mẫu theo mục 5. Chỉ sau duyệt mới kiểm thử schema disposable. [Reference](../database/schema.reference.sql) · [Migrations](../../BE/prisma/migrations) · [Compose](../../docker-compose.yml)
3. **Phục hồi hành vi phát nhạc có chọn lọc.** Giữ Liquid Glass, singleton YouTube, adapter và nguồn nhạc của develop. Dùng hành vi handshake `executeSequentialHandshake` từ `demo:FE/src/components/player/BottomPlayer.tsx:244` làm chuẩn cho bàn giao native. Nghiệm thu tiếp thời điểm đã nghe, hủy khi pause/seek/next, chính xác shuffle/repeat, đồng nhất EQ và không phát hai nguồn trái ý. Chỉ đưa lại demo asset nếu phạm vi cấp phép và URL ứng dụng đã rõ. [Develop player](../../FE/src/components/player/BottomPlayer.tsx#L541) · [Playback capabilities](../../FE/src/lib/playback-source.ts)
4. **Chốt hợp đồng dữ liệu chức năng.** Tính charts từ `qualifiedAt` theo ngày/tuần và kỳ so sánh trước, hoặc hiển thị rõ là minh họa cho đến khi có dữ liệu thật. Quyết định history của streaming có persist theo owner hay chỉ giữ tab. Khép CRUD playlist và chốt quyền guest Jam. Giữ Admin/Profile, AI streaming và cải tiến nguồn/search từ develop. [Listening](../../BE/src/modules/catalog/listening.service.ts) · [AI](../../BE/src/modules/ai-mood/conversation.controller.ts) · [Playlists](../../BE/src/modules/catalog/playlists.controller.ts) · [Jam](../../BE/src/modules/jam/persistent-jam.service.ts)
5. **Nghiệm thu theo hành vi.** Duy trì tám gate và chạy thêm browser desktop/mobile, native/YouTube, PiP, Jam hai client, auth với SMTP/OAuth test, callback VNPay test và E2E trên MySQL cô lập được duyệt. Đối chiếu lại ảnh báo cáo với bố cục thực. Xác nhận riêng yêu cầu giữ hay bỏ Pro Stage trước khi có đề xuất phục hồi mã. [FE browser](../../FE/tests/layout-regression.browser.mjs) · [MySQL harness](../../BE/test/isolated-mysql.ts) · [Roadmap](../ROADMAP_PENDING_FEATURES.md)

Kết thúc tại báo cáo audit. Quyết định sửa lỗi, hợp nhất chức năng và kiểm tra database hiện hành thuộc lượt nghiệm thu tiếp theo.
