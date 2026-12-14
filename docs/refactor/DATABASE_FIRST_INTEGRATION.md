# Tích hợp MySQL Database First

**BLOCKED**. Development trước đây ưu tiên `127.0.0.1:3307/dmptify_db`. Port 3307 từ chối kết nối. Cấu hình backend cũ trỏ `localhost:3306/dmptify_db`, nơi MySQL từ chối xác thực bằng credential cũ. Đích introspection cần được xác nhận và root `DATABASE_URL` cần truy cập được. Version và quyền trên database thủ công chưa được xác minh.

Bản sao schema Prisma trước introspection nằm trong thư mục bỏ qua bởi Git `.mysql-dev/config-archive`. Schema hiện tại và Prisma Client 6.19.3 đã qua validate/generate. Kết quả đó xác nhận tính hợp lệ của schema cục bộ.

| Nghiệp vụ | Mapping đang có trong Prisma |
| --- | --- |
| Auth | User → users, AuthOtpChallenge → auth_otp_challenges |
| Catalog | Song → songs, Artist → artists, SongArtist → song_artists, MusicSource → music_sources |
| Thư viện | UserSongLike → user_song_likes, Playlist → playlists, PlaylistSong → playlist_songs |
| Playback | PlaybackPreferences → playback_preferences, ListeningSession → listening_sessions |
| AI | AiConversation → ai_conversations, AiChatLog → ai_chat_logs |
| Jam | JamRoom → jam_rooms, JamRoomMember → jam_room_members |
| Thanh toán | PaymentTransaction → payment_transactions |

Sau khi xác nhận đích, chạy `npm.cmd run db:status` để kiểm tra schema, version, bảng, view và constraint nhìn thấy dưới tài khoản ứng dụng. Dùng catalog `information_schema` để đối chiếu column, kiểu dữ liệu, enum, default, nullability, khóa ngoại và index. Kiểm tra quyền hiện hành bằng truy vấn chỉ đọc và giữ nội dung grant riêng tư.

```powershell
npm.cmd --prefix BE exec -- prisma db pull --print
npm.cmd --prefix BE exec -- prisma db pull
npm.cmd run db:generate
npm.cmd run db:validate
```

Đối chiếu kết quả xem trước với bản sao trước khi cập nhật schema. Giữ tên model phục vụ code qua `@map` và `@@map`. Nếu thiếu cột hoặc bảng, ghi rõ chức năng bị ảnh hưởng và trình SQL riêng để phê duyệt. Hiện chưa đủ dữ liệu để kết luận có schema drift hoặc đề xuất SQL thay đổi.

Rollback schema bằng cách khôi phục bản sao cục bộ sau khi kiểm tra các chỉnh sửa mới, rồi generate lại Prisma Client. Quy trình introspection chỉ đọc database. Tham khảo [Prisma ORM v6 và database hiện có](https://www.prisma.io/docs/orm/v6/overview/prisma-in-your-stack/is-prisma-an-orm).
