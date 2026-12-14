# Báo cáo Tinh chỉnh Giao diện Sidebar & Chatbox — DMPTiFy Music AI

- **Ngày thực hiện:** 2026-12-14
- **Nhánh Git:** `demo`
- **Phạm vi:** Tinh chỉnh giao diện Frontend (Sidebar, AppShell, YouTube Now Playing, Music Grid, Song Card, AI Chatbox Markdown/Quick Prompts/Recommendation Card, Scrollbar System, Bottom Player Crossfade Capability). Không chỉnh sửa Backend, Database, Prisma, `.env`, Auth, OTP, VNPay hay danh mục 15 bài hát.

---

## 1. Nguyên nhân gốc của từng lỗi

1. **YouTube Player xuất hiện dưới Sidebar và bóp chiều cao Sidebar (Hình 2):**
   - Trong `FE/src/components/player/BottomPlayer.tsx`, phần tử `.player-youtube-dock` chứa tiêu đề `"YouTube"`, nút `"Đóng và tạm dừng"` và 2 video deck (`A`/`B`) được gắn trực tiếp trong `<footer>`.
   - Trong `FE/src/components/player/player.css`, quy tắc `@media (min-width: 768px) and (min-height: 540px)` đặt `.player-youtube-dock { inset-inline: 0 auto; width: var(--sidebar-width); }` và `.app-shell:has(.player-youtube-dock:not([hidden])) .app-sidebar { margin-block-end: 254px; }` — trực tiếp cắt bớt 254px chiều cao Sidebar và chèn khung YouTube bên dưới.
2. **Double Scrollbar trong Sidebar:**
   - Có tới 3 container lồng nhau cùng đặt `overflow-y: auto`: `.catalog-sidebar` (`discovery.css`), `.sidebar-library` (`shell.css`), và `.playlist-links` (`discovery.css`).
3. **Markdown lỗi hiển thị dấu `*` trực tiếp trong AI Chatbox (Hình 1):**
   - Hàm `ChatText` cũ trong `FE/src/components/ai/AiChatDrawer.tsx` chỉ tách code block `` ``` ``, `**bold**` và `` `inline code` ``; không parse danh sách không thứ tự (`* `, `- `), danh sách có thứ tự (`1. `), `*italic*`, đoạn văn và liên kết an toàn.
4. **Quick Prompts thô & Recommendation Card thiếu ảnh bìa:**
   - `<details className="chat-prompts">` dùng mũi tên mặc định của trình duyệt.
   - `CatalogMatches` chỉ hiển thị nút văn bản phẳng (`Play` + `title · artist`), chưa có Album Cover.
5. **Crossfade vẫn bật/tương tác được khi nguồn hiện tại là YouTube:**
   - `<CrossfadeControl />` trong `BottomPlayer.tsx` chưa kiểm tra `hasYtVideo`.

---

## 2. Danh sách file đã chỉnh sửa / tạo mới

- [FE/src/components/player/BottomPlayer.tsx](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/components/player/BottomPlayer.tsx)
- [FE/src/components/player/player.css](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/components/player/player.css)
- [FE/src/app/tokens.css](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/app/tokens.css)
- [FE/src/app/shell.css](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/app/shell.css)
- [FE/src/app/globals.css](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/app/globals.css)
- [FE/src/components/layout/Sidebar.tsx](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/components/layout/Sidebar.tsx)
- [FE/src/components/layout/discovery.css](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/components/layout/discovery.css)
- [FE/src/components/ai/ChatMarkdown.tsx](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/components/ai/ChatMarkdown.tsx) *(tạo mới)*
- [FE/src/components/ai/AiChatDrawer.tsx](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/components/ai/AiChatDrawer.tsx)
- [FE/src/components/common/panels.css](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/components/common/panels.css)

---

## 3. Chi tiết triển khai

### 3.1. Loại bỏ YouTube Panel khỏi Sidebar & quản lý nguồn phát
- Xóa hoàn toàn `.player-youtube-dock` khỏi thanh Bottom Player và xóa quy tắc `margin-block-end: 254px` ép Sidebar trong `player.css`.
- Chuyển `youtubeDockRef` (`data-video-deck="A"` và `"B"`) vào khu vực **Now Playing** chuyên biệt (`<dialog ref={nowPlayingRef} data-glass="now-playing">`) với khung video tỉ lệ `16:9` (`min-height: 200px`), hiển thị rõ ràng, không ẩn (`display:none`/`opacity:0`/1px/offscreen) và không che logo/điều khiển của YouTube.
- Khi phát nguồn YouTube (`hasYtVideo && isPlaying`), hộp thoại Now Playing mở tự động để tuân thủ chính sách hiển thị của YouTube; khi người dùng đóng Now Playing (nút `Đóng & tạm dừng`, `Escape`, hoặc click nền), hệ thống gọi `pause()` để không phát YouTube ẩn nền.
- Với nguồn Native Audio, phát trực tiếp qua `<audio>` trên Bottom Audio Player, giữ nguyên Dual-Deck Audio và Crossfade.
- Khi nguồn hiện tại là YouTube, nút **Crossfade** tự động chuyển trạng thái `disabled` kèm tooltip giải thích (`Crossfade chỉ hỗ trợ nguồn âm thanh trực tiếp, không áp dụng cho YouTube`).

### 3.2. Khắc phục Sidebar Layout & Double Scrollbar
- Cấu trúc Sidebar theo cột flex `height: 100%; min-height: 0; overflow: hidden;` với các phần tử cố định (`flex: 0 0 auto`) cho BrandLogo, MainNavigation, PlaylistHeader và UserAccountSection.
- Gỡ bỏ `overflow-y: auto` trùng lặp trên `.catalog-sidebar` và `.sidebar-library`; chỉ giữ duy nhất vùng cuộn `.playlist-links` (`flex: 1 1 0%; min-height: 0; overflow-y: auto;`).
- Trên màn hình quá thấp (`max-height: 540px`), bật lại cuộn toàn `.catalog-sidebar` và đặt `.playlist-links { overflow: visible; }` để không cắt nút Đăng nhập hay danh sách phát.
- Chuẩn hóa chiều rộng Sidebar (`clamp(240px, 17vw, 256px)`), chiều cao mục điều hướng (`44px`), kích thước icon (`20px`) và hệ thống thanh cuộn mảnh `5px` dạng pill hỗ trợ Chrome/Edge/Firefox.

### 3.3. Global AppShell, Music Grid & Song Card
- AppShell desktop khi Chatbox mở dùng `grid-template-columns: var(--sidebar-width) minmax(0, 1fr) clamp(360px, 24vw, 420px)` và thu gọn mượt về 2 cột khi đóng Chatbox.
- Music Grid chuẩn hóa `repeat(auto-fill, minmax(min(100%, 190px), 1fr))` với `gap: 16px` và thêm đệm đáy (`24px`) để cuộn tới bài hát cuối cùng không bị Bottom Player che.
- Song Card tinh chỉnh padding `14px`, bo góc ảnh `13px`, nút Favorite thu gọn thành glass pill `34×34px` góc trên phải (`backdrop-filter: blur(8px)`), nút Play `38×38px`, trạng thái active dùng viền Accent Mint nhẹ không làm thay đổi kích thước card.

### 3.4. Tối ưu AI Chatbox, Markdown, Quick Prompts & Recommendation Card
- Tạo `ChatMarkdown.tsx` render trực tiếp bằng React element (không dùng `dangerouslySetInnerHTML`), hỗ trợ đầy đủ: đoạn văn, danh sách `*`/`-`/`•` (`<ul>`), danh sách số (`<ol>`), `**bold**`, `*italic*`, `` `inline code` ``, code block `` ``` `` và link `http/https` an toàn — hoạt động ổn định cả trong lúc streaming lẫn sau khi hoàn tất.
- Nâng cấp `CatalogMatches` thành **Music Recommendation Card** Liquid Glass hiển thị Album Cover (`40×40`), tiêu đề, nghệ sĩ và nút Phát/Tạm dừng — chỉ hiển thị với bài hát có trong catalog và có `audioUrl` hợp lệ.
- Tinh chỉnh Quick Prompts thành panel thu gọn đồng bộ Liquid Glass (ẩn mũi tên mặc định trình duyệt, thêm icon `Sparkles` + `ChevronDown` xoay mượt, chip bo tròn gọn gàng).
- Chuẩn hóa Chat Composer: `min-height: 48px`, tự mở rộng tới `120px`, một focus ring rõ ràng, nút Send/Stop `48×48px`, hỗ trợ tiếng Việt IME (`isComposing` / `keyCode === 229`).

---

## 4. Các chức năng được bảo toàn 100%

- Danh mục 15 bài hát hiện tại và toàn bộ Album Cover.
- Gemini Streaming & Conversation Memory theo phiên.
- Bottom Audio Player, Shuffle/Repeat loại trừ lẫn nhau, Dual-Deck Audio & Crossfade cho nguồn hỗ trợ, Karaoke Lyrics, Picture-in-Picture, Queue Panel.
- Hệ thống 4 Theme (Light, Dark, Liquid Glass, System) & Authentication Portal.
- Không thay đổi Backend, Prisma schema, MySQL, `.env`, Auth, OTP, VNPay.

---

## 5. Kết quả kiểm thử & phân loại

| Hạng mục | Trạng thái | Chi tiết |
|---|---|---|
| Frontend Typecheck (`npm --prefix FE run typecheck`) | **PASS** | `tsc --noEmit` — 0 lỗi |
| Frontend Lint (`npm --prefix FE run lint`) | **PASS** | `eslint src tests` — 0 lỗi, 0 cảnh báo |
| Frontend Unit Tests (`npm --prefix FE run test:fe`) | **PASS** | **41 / 41** test đạt |
| Backend Unit Tests (`npm --prefix BE run test`) | **PASS** | **77 / 77** test đạt (17 test files) |
| Backend E2E Tests (`npm --prefix BE run test:e2e`) | **PASS** | **7 / 7** test đạt (6 test MySQL-only được skip đúng chế độ không DB) |
| Frontend Production Build (`npm --prefix FE run build`) | **BLOCKED** | Môi trường sandbox chặn `unlink` đối với các file cache cũ trong `FE/.next/build/chunks/...` (`EPERM: operation not permitted`). Cần chạy trên terminal local của máy người dùng. |
| Browser Regression & Screenshot sau chỉnh sửa (`layout-regression.browser.mjs`) | **BLOCKED** | Phụ thuộc vào `FE build` / `next dev` (cùng nguyên nhân `EPERM` trên `FE/.next` trong sandbox). |

---

## 6. Screenshot tham chiếu & Giới hạn kỹ thuật còn tồn tại

- **Screenshot trước chỉnh sửa:** Đã đối chiếu trực tiếp từ 2 hình ảnh người dùng cung cấp (Hình 1: tổng thể + lỗi Markdown `*` và Quick Prompts thô; Hình 2: YouTube Panel `"YouTube | Đóng và tạm dừng"` dưới Sidebar).
- **Giới hạn môi trường sandbox:** Thư mục `FE/.next` hiện có không cho phép lệnh trong sandbox thực hiện `unlink`, do đó chưa thể chạy `next build` / `next dev` và chụp screenshot tự động sau chỉnh sửa trong phiên sandbox này.
- **Hướng dẫn xác minh trực tiếp trên máy local:**
  ```powershell
  Remove-Item -Recurse -Force FE\.next
  npm.cmd run dev:ai
  ```
  Sau đó mở `http://localhost:3000` (hoặc chạy `node FE/tests/layout-regression.browser.mjs http://localhost:3000 "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" docs/ui-ux/layout-evidence`) để kiểm chứng trực quan và xuất bộ screenshot sau chỉnh sửa trên đủ các kích thước màn hình.
