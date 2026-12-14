# Kiểm tra giao diện DMPTiFy

Đối tượng kiểm tra là working tree hiện tại, đã có thay đổi ở cả FE và BE cùng các tệp chưa được Git theo dõi. Các nhận xét dưới đây dựa trên mã tại thời điểm bắt đầu. Backend đang chạy bằng dữ liệu dự phòng trong RAM vì MySQL từ chối xác thực.

| Ưu tiên | Khu vực | Nguyên nhân | Hướng xử lý |
|---|---|---|---|
| P0 | Mini và Document PiP | Hook dựng lại nội dung HTML và listener mỗi lần Zustand cập nhật. Màu nền cố định, thiếu tiến độ, thời gian và âm lượng. | Một giao diện React dùng portal, cùng hành động phát, style và theme theo document. |
| P0 | Header | Hai bản mood filter và các nút phụ cạnh tranh với ô tìm kiếm. | Đưa mood vào Discover, dùng menu khi hẹp. |
| P0 | Player và karaoke | Vùng seek dùng margin âm, volume biến mất trên màn hình nhỏ. Karaoke đã nằm trong workspace nhưng phần điều khiển có thể lấn phần lời khi hẹp. | Chỉnh nhóm điều khiển và kích thước theo không gian thực. |
| P0 | Focus và overlay | Listener Escape riêng ở mỗi modal, cùng thay đổi inert ở phần tử ngoài panel. Auth dùng phần trang trí có kích thước cố định. | Dùng dialog của trình duyệt, quản lý focus theo document và giới hạn chiều cao nội dung. |
| P1 | Queue | Có queue và lệnh chọn bài trong store, thiếu màn hình xem hàng phát. | Dùng chung vùng panel với AI và hiển thị queue hiện tại. |
| P1 | Sidebar, danh sách phát | Nhiều dấu cộng, tên dài bị cắt, trạng thái tài khoản dễ gây hiểu nhầm về dữ liệu cục bộ. | Một điểm tạo playlist, hành động đăng nhập qua luồng hiện có. |
| P1 | Card và grid | Cỡ cột phụ thuộc viewport, favorite cạnh tranh với tiêu đề, badge giới hạn bề rộng. | Cột tự chia theo container, metadata xuống dòng và nút độc lập. |
| P1 | Chat và Jam | Chat đã giữ lịch sử trong state. Jam báo sao chép trước kết quả clipboard. | Giữ component AI qua các lần đóng, phản ánh đúng kết quả thao tác. |
| P2 | Token và material | Hai bảng màu cùng điều khiển chrome, blur có chỗ chứa cả hàm CSS thay vì độ dài. Selector theo data-glass can thiệp kích thước và vị trí. | Một bảng màu ngữ nghĩa với ba cấp vật liệu, đưa hình học về stylesheet của component. |

## Kiểm kê chức năng

Frontend dùng Next.js 16.4.3 App Router, React 19.3, Tailwind 4 qua Turbopack, Lucide và Zustand. Một route gốc chứa Discover, Charts, Library, Favorites và playlist detail. Đã có tìm kiếm, likes, tạo playlist, LRC và offset, hai deck YouTube, phát native, crossfade, Now Playing, đăng nhập/đăng ký/Google, chat AI và Jam qua Server-Sent Events. Có bộ nhớ đệm màu bìa theo URL. Mini dùng Document Picture-in-Picture cùng fallback trong tab. Chưa thấy Video PiP hoặc window.open trong luồng này.

Chưa có trang quản trị, hồ sơ riêng, thanh toán/VIP, lịch sử hóa đơn, kết quả VNPay, đổi/quên mật khẩu, recently played, artist/album detail hay điều khiển tốc độ trong engine. Backend đã có route thanh toán VNPay. API danh mục, xác thực, AI, playlist và Jam tiếp tục dùng hợp đồng hiện tại.
