# DMPTiFy · Báo cáo thiết kế Liquid Glass

## Giao diện ban đầu

Frontend dùng Next.js 16.4.3, React 19.3, TypeScript, Tailwind CSS 4, Zustand và Lucide. Layout đã tách thanh điều hướng, vùng cuộn, drawer và player. Player quản lý audio, YouTube và crossfade tại một vị trí trong cây React. Các selector Zustand theo từng trường cho phép chỉnh giao diện mà vẫn giữ cơ chế phát nhạc hiện có.

Chế độ Glass cũ chọn tất cả section, article, aside và header để áp cùng độ blur và shadow, kể cả card trong vùng cuộn. Navbar và player sát mép viewport. Các nút phụ trên player cạnh tranh chiều rộng với tên bài trên điện thoại. Script theme trước hydration bỏ sót lựa chọn Glass. Modal đăng nhập nhận cả quy tắc bottom dành cho drawer. CoverImage bỏ qua toàn bộ ảnh trong thư mục covers dù dự án có sẵn các tệp SVG.

## Thiết kế và hành vi

| Khu vực | Thay đổi |
|---|---|
| Vật liệu | Card dùng viền sáng bên trong và bề mặt đổi theo theme. Navigation, toolbar và dropdown dùng lớp kính chuẩn. Player, drawer và modal dùng lớp nổi với phản chiếu chéo, nền đặc dự phòng và bóng mềm. |
| Ambient | Đọc ảnh bìa trên canvas 8 × 8, lấy trung bình có trọng số theo độ bão hòa và chuyển màu khi đổi bìa. Ảnh thiếu, bị chặn CORS hoặc gần đơn sắc dùng màu xanh trầm dự phòng. |
| Khám phá | Hero lấy nhãn đĩa từ ảnh bìa hiện tại. Có lời chào khi đăng nhập, lịch sử tối đa sáu bài của phiên hiện tại, mục thịnh hành khi nhận được charts, mood filter và playlist hiện có. Card dùng lưới thích ứng. |
| Điều hướng | Sidebar nổi, mục hiện tại có dấu bên trái, toolbar có search capsule. Menu tài khoản hiển thị tên, email, hạng thành viên và đăng xuất. |
| Player | Chừa khoảng riêng phía dưới vùng cuộn. Thu các công cụ phụ vào menu ở chiều rộng dưới 1280px. Chạm bìa để mở Đang phát với artwork, tiêu đề, nghệ sĩ, seek và transport dùng chung state. Dialog chiếm toàn màn hình trên điện thoại. |
| AI, lời nhạc và Jam | Drawer dùng nền kính nổi. Các thẻ AI giữ ảnh và nút phát. Jam hiển thị hàng đợi từ room DTO và trạng thái kết nối từ EventSource. Bổ sung xử lý Escape, click nền và quản lý focus cho Jam. |
| Xác thực | Form nổi có mảng hình đĩa ở desktop, cuộn khi thiếu chiều cao, input capsule và nút hiện mật khẩu. Giữ luồng Google đang có trong working tree. |

## Tệp và token

Tạo mới `FE/src/hooks/useAlbumAmbient.ts` và `LIQUID_GLASS_REDESIGN_REPORT.md`.

Các tệp đã sửa trong `FE/src/`:

- `app/tokens.css`, `app/globals.css`, `app/layout.tsx`, `app/page.tsx`.
- `components/layout/Sidebar.tsx`, `TopNav.tsx`, `ThemeSwitcher.tsx`, `MainContent.tsx` (cùng thư mục).
- `components/player/BottomPlayer.tsx`, `components/player/KaraokeLyricsModal.tsx`, `components/common/CoverImage.tsx`.
- `components/ai/AiChatDrawer.tsx`, `components/auth/AuthModal.tsx`, `components/jam/JamRoomModal.tsx`, `store/useJamStore.ts`.

Các token được bổ sung hoặc chuẩn hóa gồm `--album-tint`, `--background-primary/secondary`, `--text-primary/secondary/muted`, `--accent-color`, `--glass-solid/bg/bg-hover/bg-active/border/highlight/shadow/blur/blur-floating/saturation`, `--radius-card/panel`, `--shell-gap`, `--motion-hover/theme` và `--layer-player`. Quy ước dấu gạch chéo ở đây liệt kê các hậu tố cùng nhóm. Các component chọn vật liệu bằng thuộc tính `data-glass` hoặc lớp `glass-card`.

## Hiệu năng

Card trong danh sách không áp backdrop-filter. Cache màu chứa tối đa 96 URL và hook chỉ theo dõi URL bìa. Callback ảnh cũ được gỡ khi đổi bài. Trang chủ chỉ cập nhật lịch sử khi trạng thái phát hoặc bài đang phát thay đổi. Không thêm dependency. Chưa đo FPS, bộ nhớ GPU hoặc mức tiêu thụ pin trên thiết bị thực.

## Kết quả kiểm thử

| Kiểm tra | Kết quả |
|---|---|
| TypeScript | Đạt với tsc --noEmit |
| ESLint frontend | Đạt |
| Test frontend | 31/31 đạt |
| E2E backend hiện có | 7/7 đạt, dùng database trong RAM |
| Next production build | Thành công ở lần chạy lại. CLI dừng lần đầu và vẫn cảnh báo bảo mật Next.js 16.4.3. |
| Light, Dark, Glass, System | Chọn từng chế độ qua giao diện trên Chrome headless. Cả 32 tổ hợp theme và chiều rộng đều có class theme tương ứng. System cập nhật sang Light khi đổi cấu hình hệ điều hành giả lập. |
| Responsive | Đã đo ở 360, 390, 768, 1024, 1280, 1440, 1920 và 2560px. Tại cả 32 tổ hợp, chiều rộng tài liệu nằm trong viewport và cạnh dưới main nằm phía trên player. Đây là phép đo layout trang chính. |
| Audio và bàn phím | Phần tử audio đầu tiên giữ nguyên danh tính qua các lần đổi theme. Ở 360px, nút bìa mở dialog Đang phát, Escape đóng được và phần tử audio vẫn giữ nguyên. |

## Phạm vi còn lại

- **Chưa kiểm thử** bằng Safari, Firefox, thiết bị cảm ứng thực, screen reader hoặc đo tỷ lệ tương phản trên mọi bề mặt. Chưa xác nhận mọi popover ở từng viewport, hydration trên mọi đường đăng nhập hoặc chuyển theme trong một phiên crossfade đang phát âm thanh thật.
- **Chưa kiểm thử đầu cuối qua nhà cung cấp** đối với Google, AI trực tuyến, VNPay và Jam nhiều thiết bị. Các bài test API và store dùng môi trường kiểm thử của dự án.
- **Thiếu dữ liệu để triển khai chính xác** bảng nghệ sĩ phổ biến và bản phát hành mới. Song DTO hiện tại thiếu ngày phát hành và số liệu xếp hạng nghệ sĩ. Thông tin thành viên nằm trong menu tài khoản. Chưa có màn lịch sử hóa đơn hoặc trang quản lý hồ sơ riêng.
- Một số control cũ vẫn dùng màu Tailwind trực tiếp và tooltip trình duyệt. Chưa chuẩn hóa toàn bộ hiệu ứng đóng hoặc đo ngân sách khung hình.
- **Ưu tiên tiếp theo** là xử lý cảnh báo phiên bản Next.js, kiểm thử thực địa với VoiceOver và Safari iOS, rồi đo hiệu năng trên điện thoại tầm trung trong phiên phát có crossfade, Jam và AI.
