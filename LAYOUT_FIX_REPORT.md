# DMPTiFy · Sửa bố cục toàn ứng dụng

## Chẩn đoán

| Triệu chứng | Nguyên nhân trong mã nguồn | Thay đổi |
|---|---|---|
| Karaoke tràn sang khu vực điều hướng | Panel là con trực tiếp của shell và dùng fixed cùng offset md:left-64. Offset bỏ qua padding, gap và không theo chiều rộng thực của Sidebar. | Đặt Karaoke bên dưới Header trong workspace. Trang đang xem vẫn mount và được ẩn khi mở lời. |
| Player cần bù khoảng trống ở nhiều nơi | Player fixed, shell bù padding-bottom, drawer và lyrics tự tính bottom. | Grid cấp một hàng riêng cho player. Cả workspace và sidebar kết thúc trước hàng này. |
| AI chiếm lên nội dung desktop | Drawer luôn fixed theo viewport. Store buộc AI và Karaoke loại trừ nhau. Focus trap khóa cả các vùng còn nhìn thấy. | Từ 1280 CSS px trở lên, AI nhận một cột riêng. Ở chiều rộng nhỏ hơn, AI có backdrop và trap focus cho panel cùng player. Hai trạng thái mở độc lập. |
| Cuộn lời có thể kéo trang ngoài | scrollIntoView có thể cuộn nhiều ancestor. | Tính khoảng cách đến dòng active trong chính vùng lời và gọi scrollTo trên vùng này. Chat cuộn danh sách tin nhắn tương tự. |
| Playlist dài làm điều hướng cuộn theo | Toàn sidebar từng là scroll container. | Vùng thư viện có min-height 0 và cuộn riêng. |
| Modal cạnh tranh với các lớp kính | Header, player, drawer và nhiều modal cùng dùng chỉ số lớp cục bộ. Blur tạo thêm stacking context. | Shell cô lập stacking. Auth và Jam ở một overlay root ngang hàng với workspace và player. Dropdown neo vào header hoặc player, bên ngoài vùng cuộn của trang. |
| Footer lời bị đẩy ra ở zoom cao | Trên chiều rộng hiệu dụng 240–260px, cụm nút header xuống hàng và padding vùng lời chiếm phần lớn chiều cao. | Thu gọn các nút phụ, bớt padding và sắp lại timing controls ở breakpoint hẹp. |

## Cấu trúc và quy ước

Trước thay đổi, shell là flex ngang với sidebar, workspace và nhiều panel fixed. Hiện tại:

```text
App shell · nền ambient và CSS Grid
├── Sidebar · cột desktop hoặc menu nổi trên mobile
├── Workspace
│   ├── Toolbar và dropdown neo vào toolbar
│   ├── Trang hiện tại với vùng cuộn riêng
│   └── Karaoke với header, vùng lời cuộn, footer
├── AI · cột desktop hoặc drawer phía trên hàng player
├── Player · hàng riêng, popover công cụ, mini player, native dialog
└── Overlay root · Auth và Jam
    └── Queue của Jam · danh sách nội tuyến trong phòng
```

Kích thước shell được đặt trong `FE/src/app/shell.css` qua `--layout-padding`, `--layout-gap`, `--sidebar-width`, `--right-panel-width`. Giữ `--player-height` hiện có với safe-area. Header lấy chiều cao từ nội dung khi các control xuống hàng. Gap đạt 12–16px trên desktop lớn.

Các mức z của shell gồm content 1, header 3, player 4, scrim 5, drawer 6, modal root 7. Player cùng mức với drawer trên màn hình hẹp để người dùng tiếp tục điều khiển nhạc. Các chỉ số cục bộ bên trong modal hoặc popover chỉ có ý nghĩa trong stacking context của chúng. Dialog Đang phát sử dụng top layer của trình duyệt. Không thêm thư viện.

## Tệp trong phạm vi lần sửa này

- Tạo `FE/src/app/shell.css` và `LAYOUT_FIX_REPORT.md`.
- Sửa `FE/src/app/page.tsx`, `layout.tsx`, `globals.css` trong thư mục app.
- Sửa `FE/src/components/layout/Sidebar.tsx`, `TopNav.tsx` trong thư mục layout.
- Sửa `FE/src/components/player/KaraokeLyricsModal.tsx`, `BottomPlayer.tsx` trong thư mục player và `FE/src/components/ai/AiChatDrawer.tsx`.
- Sửa `FE/src/store/useAudioStore.ts` ở trạng thái điều hướng/panel và `FE/src/hooks/usePanelFocus.ts` ở xử lý focus.

## Kiểm thử

Đo qua Chrome headless trên bản production. Mỗi tổ hợp mở đồng thời Karaoke và AI, so bounding rect của sidebar, workspace, header, lyrics, footer lời, player và AI. Kiểm tra chiều rộng/chiều cao tài liệu và danh tính phần tử audio. Resize ngay trong cùng phiên.

| Kích thước tham chiếu | 80% | 100% | 125% | 150% |
|---|---|---|---|---|
| 360 × 800 | Đạt | Đạt | Đạt | Đạt |
| 390 × 844 | Đạt | Đạt | Đạt | Đạt |
| 768 × 1024 | Đạt | Đạt | Đạt | Đạt |
| 1024 × 768 | Đạt | Đạt | Đạt | Đạt |
| 1280 × 720 | Đạt | Đạt | Đạt | Đạt |
| 1366 × 768 | Đạt | Đạt | Đạt | Đạt |
| 1440 × 900 | Đạt | Đạt | Đạt | Đạt |
| 1920 × 1080 | Đạt | Đạt | Đạt | Đạt |
| 2560 × 1440 | Đạt | Đạt | Đạt | Đạt |

Tỷ lệ zoom được mô phỏng qua viewport CSS hiệu dụng và device scale factor trên Chrome DevTools Protocol. Chưa thao tác zoom từ menu trình duyệt trên hệ điều hành thật.

| Trường hợp | Kết quả và giới hạn |
|---|---|
| Karaoke, chuyển bài, phát nhạc | Thao tác Play và Next, tiêu đề đổi, lyrics vẫn mở. Timeline đo được bằng 0 trong phiên headless. Chưa xác minh âm thanh liên tục, crossfade và đồng bộ LRC bằng tai. |
| Karaoke + AI | Panel cùng tồn tại. Desktop có cột riêng. Sau ba chu kỳ mở/đóng drawer mobile, workspace tương tác lại được. Chưa gửi yêu cầu AI thực trong phép đo. |
| Karaoke + Jam / Queue | Mở modal Jam cùng lyrics thành công. Queue thuộc Jam. Chưa xác minh với phòng nhiều thành viên có hàng đợi dài. |
| Dropdown, theme, xác thực | Đã mở dropdown, chọn cả bốn theme khi lyrics đang mở và mở modal xác thực cùng lyrics. Chưa đăng nhập Google trong phiên này. |
| Navigation, đóng Karaoke | Đóng lời hiển thị lại trang. Chuyển Charts cập nhật mục điều hướng active. Phần tử audio giữ nguyên. |
| Sidebar và nội dung dài | Menu mobile mở/đóng được. Đã tăng danh sách thêm 120 mục trong DOM kiểm thử và dùng tên bài 600 ký tự. Vùng thư viện cuộn được, tên bài rút gọn, tài liệu vừa chiều rộng. Sidebar desktop hiện có một chế độ cột. |
| Đang phát và PiP | Dialog Đang phát mở/đóng được. Chrome mở được cửa sổ Document Picture-in-Picture thực. Chưa kiểm tra chuyển màn hình vật lý. |
| TypeScript, ESLint, build | TypeScript noEmit và ESLint đạt. Production build thành công. CLI Next.js 16.4.3 vẫn có cảnh báo bảo mật đã ghi nhận trước đây. |
| Test dự án | 31/31 frontend, 62/62 unit backend và 7/7 E2E backend đạt. |
| Dịch vụ local | Frontend cổng 3000 và health API cổng 3001 trả HTTP 200 sau khi hoàn thành. |

Chưa xác minh trên Safari/iOS, Firefox hoặc bằng trình đọc màn hình. Ma trận kiểm tra hình học của các vùng chính; chưa bao phủ mọi nội dung provider, mọi tổ hợp popover hay lỗi hydration có thể xuất hiện sau đăng nhập.
