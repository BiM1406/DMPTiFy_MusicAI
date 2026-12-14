# Nợ kỹ thuật và hướng thiết kế database

| Ưu tiên | Khoản nợ và bằng chứng | Đề xuất theo thứ tự phụ thuộc |
| --- | --- | --- |
| P0 | Billing thiếu cấu hình vẫn dùng fallback key. [AUD-01](BUG_REPORT.md) | Quyết định bật/tắt billing và cấu hình strict trước khi mở cho người dùng thật |
| P1 | Hai nguồn bootstrap MySQL, migration OTP lệch legacy, runtime có side effect seed. [AUD-04–06](BUG_REPORT.md) | Giữ MySQL và Prisma. Chụp cấu trúc DB được cấp quyền ở chế độ đọc, xác nhận migration ledger, chính sách account và backup trước thiết kế nâng cấp |
| P1 | Quyền dữ liệu mơ hồ giữa demo, account và Jam. [AUD-02–03, 08](BUG_REPORT.md) | Phase 2 chốt guest/owner/host, visibility, session revocation và retention trước thay schema/API |
| P1 | Ranking và listening cùng dùng một counter không thể audit. [AUD-07](BUG_REPORT.md) | Thiết kế ngưỡng hợp lệ, idempotency theo event, transaction và pagination. Chỉ thêm aggregate theo khối lượng và truy vấn đã đo |
| P2 | Metadata catalog và nguồn play nằm cùng row, import/provider và truy vấn chưa tách. [AUD-10, 16](BUG_REPORT.md) | Bảo toàn song ID, định nghĩa danh tính artist/song/source, bản quyền, cross-provider dedup và cách nhúng. Đưa search/pagination về DB khi đo được cải thiện |
| P2 | FE trộn UI state, dữ liệu guest và copy catalogue API trong store audio. [AUD-08–09, 13](BUG_REPORT.md) | Chuẩn hóa hydration và ownership tại ranh giới thư viện/API. Giữ Zustand playback và lifecycle deck; thiết kế checkpoint tách khỏi timeupdate |
| P2 | AI chưa có conversation, retention, policy xóa và phân biệt fallback rõ. [AUD-13](BUG_REPORT.md) | Xác nhận cần multi-turn hoặc chỉ history, sau đó dự kiến backfill từng lượt hoặc giữ dạng hiện hành, kèm quyền người dùng và policy xóa |
| P2 | Jam giữ toàn bộ room/members/queue/reaction trong tiến trình. [AUD-02, 11](BUG_REPORT.md) | Xác định TTL, reconnect, snapshot revision và nhu cầu multi-instance bằng số liệu. Giữ SSE nếu đáp ứng. Chỉ cân nhắc Redis khi cần broadcast/coordination nhiều instance |
| P2 | FE lint đỏ, docs API thiếu và chưa có CI/deployment tracked. [Baseline](FULL_PROJECT_AUDIT.md) · [Stack](TECH_STACK.md) | Hoàn thiện quality gate sau khi được duyệt, chạy smoke trên build, bổ sung test browser và tách integration environment |

## Đề xuất phạm vi Phase 2 và Phase 3

1. Kiểm kê tám model hiện hữu trên schema. Đối chiếu PK/FK, nullability, UTC/collation, index và delete policy. Dùng tài khoản read-only được cấp quyền để so thực trạng với migration history. Ưu tiên giữ `users`, `auth_otp_challenges`, `songs`, `user_song_likes`, `playlists`, `playlist_songs`, `ai_chat_logs` và `payment_transactions` trong giai đoạn tương thích.
2. Thiết kế từ actor và use case. Quan hệ Artist–Song và source của Song là ứng viên do metadata hiện có chỉ là text và nguồn đơn. Album, Genres và Mood đa nhãn chỉ thêm khi có truy vấn/ownership rõ. ID nội bộ tồn tại độc lập provider, mỗi nguồn có khóa dedup thích hợp. Catalog cũ được backfill với mapping và báo cáo ngoại lệ.
3. Chốt playlist hiện loại trùng theo `(playlistId, songId)`, position đã có index, create hiện public. Thuật toán reorder phải bảo đảm owner và chống cập nhật đè. Favorite cần trạng thái đích idempotent. Xác định có thật sự cần artist/album favorites trước tạo bảng.
4. Định nghĩa listening event bền vững, attribution và idempotency. Volume, mode đơn, crossfade có thể phục vụ đồng bộ account nếu yêu cầu. Theme/panel, cue, position tick và queue đang chạy tiếp tục là state thiết bị/realtime trừ checkpoint được duyệt.
5. OTP đã có nền tảng purpose, HMAC, expiry, attempt, resend và consume. Bổ sung retention, trạng thái tài khoản và quyết định về revoke/refresh có căn cứ. Thiết kế AI conversation/messages chỉ khi cần ownership đa lượt và xóa/lưu có chủ đích. Tách trạng thái Jam realtime khỏi phần metadata cần lưu.
6. Chuẩn bị phương án migration theo hướng thêm schema, backfill, kiểm tra, chuyển traffic rồi xử lý legacy trong quyết định riêng. Dùng Prisma Migrate là đường chính, account migrate tách runtime, seed chỉ dev/test có chủ đích. Diễn tập fresh và upgrade trên bản sao cô lập, xác nhận backup/restore, không sửa DB đang dùng trong các phase thiết kế.

Điều kiện Phase 2 là người dùng duyệt audit, xử lý hoặc chấp nhận rõ các điểm chặn và chốt các quyết định nghiệp vụ ưu tiên. Điều kiện Phase 4 là duyệt thiết kế Phase 3 và sẵn sàng môi trường migration cô lập.
