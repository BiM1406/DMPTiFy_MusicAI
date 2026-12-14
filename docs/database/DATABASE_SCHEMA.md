# Schema MySQL đã triển khai

MySQL 8.0.46, Prisma 6.19.3, charset `utf8mb4`, collation mặc định `utf8mb4_unicode_ci` và instance dùng UTC. Database có **16 bảng nghiệp vụ và một bảng ledger Prisma**. Bốn model kế thừa giữ nguyên định nghĩa Prisma. Bốn model được mở rộng, gồm `User`, `Song`, `Playlist` và `AiChatLog`. Trong đó chỉ `Playlist` và `AiChatLog` thêm hoặc đổi cột. Tám model mới dùng cho catalog, tùy chọn, lịch sử nghe, AI và Jam. External ID dùng collation phân biệt hoa thường.

| Nghiệp vụ | Bảng và ràng buộc chính |
| --- | --- |
| Auth, profile, subscription | `users` dùng PK nội bộ, email và Google ID unique, hash scrypt, trạng thái, email verified, session version và hạn VIP. `auth_otp_challenges` unique email + purpose |
| Catalog | `songs` giữ ID cũ, metadata và nguồn mặc định. `artists`, `song_artists`, `music_sources` cho credit và nguồn phát. `(provider, external_id)` unique |
| Library | `playlists` theo owner và visibility. `playlist_songs` PK playlist + song và index thứ tự. `user_song_likes` PK user + song |
| Listening và settings | `listening_sessions` unique actor + request key. `playback_preferences` PK user, một enum mode và giới hạn volume/crossfade |
| AI | `ai_conversations` thuộc một user, `ai_chat_logs` chứa các lượt. Chỉ hội thoại của owner được đọc/xóa |
| Jam | `jam_rooms` có code duy nhất, host, TTL, revision. `jam_room_members` có khóa ghép. Queue và mốc thời gian nằm trong snapshot JSON được cập nhật theo action |
| Payment | `payment_transactions` có reference unique, tiền nguyên VND, trạng thái và mốc thanh toán. Quyền VIP được cập nhật cùng transaction callback |

Album tiếp tục là nhãn trong Song, mood là enum hiện hữu. Genre, album administration, chat trong Jam và catalog kế hoạch subscription độc lập chưa có luồng sử dụng. Bản triển khai giữ các quy ước này và lưu queue Jam như một snapshot nguyên tử. Cột khôi phục playback nằm trong schema nhưng ứng dụng chưa đồng bộ vị trí tiếp tục. Lượt nghe được tính một lần sau `min(30s, ceil(duration/2))` và thời gian tường phải phù hợp. Ngưỡng này tránh đếm một lần nhấn Play, còn số giây client báo là một tín hiệu có kiểm tra, phù hợp cho môi trường development.

[Prisma schema](../../BE/prisma/schema.prisma) · [Data Dictionary](DATA_DICTIONARY.md) · [Mermaid ERD](ERD.mmd) · [Draw.io ERD](ERD.drawio) · [SQL tham chiếu](schema.reference.sql)
