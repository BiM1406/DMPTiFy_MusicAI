# Từ điển dữ liệu

Đọc trực tiếp từ `information_schema` của database đã migrate. Dấu — chỉ cột không có default được MySQL báo cáo. Prisma có thể cấp ID và updatedAt từ ứng dụng.

Timestamp theo UTC ở môi trường hiện tại. Chi tiết CHECK nằm trong [SQL tham chiếu](schema.reference.sql).

## ai_chat_logs

Mỗi row lưu một cặp prompt và reply, mood và playlist đã tạo nếu có.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `id` | `varchar(64)` | NO | — | PK |
| `user_id` | `varchar(64)` | YES | — | FK → `users.id` |
| `user_message` | `text` | NO | — | — |
| `ai_reply` | `text` | NO | — | — |
| `detected_mood` | `varchar(64)` | NO | — | — |
| `target_bpm` | `int` | NO | — | — |
| `generated_playlist_id` | `varchar(64)` | YES | — | FK → `playlists.id` |
| `created_at` | `datetime(3)` | NO | `CURRENT_TIMESTAMP(3)` | — |
| `conversation_id` | `varchar(64)` | YES | — | FK → `ai_conversations.id` |

- `ai_chat_logs_conversation_id_created_at_id_idx` (conversation_id, created_at, id).
- `idx_ai_chat_logs_playlist_id` (generated_playlist_id).
- `idx_ai_chat_logs_user_created` (user_id, created_at).
- `PRIMARY` (id) duy nhất.
- FK `conversation_id` → `ai_conversations.id`. Delete CASCADE, update CASCADE.
- FK `generated_playlist_id` → `playlists.id`. Delete SET NULL, update CASCADE.
- FK `user_id` → `users.id`. Delete SET NULL, update CASCADE.

## ai_conversations

Hội thoại theo owner.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `id` | `varchar(64)` | NO | — | PK |
| `user_id` | `varchar(64)` | NO | — | FK → `users.id` |
| `title` | `varchar(120)` | NO | — | — |
| `created_at` | `datetime(3)` | NO | `CURRENT_TIMESTAMP(3)` | — |
| `updated_at` | `datetime(3)` | NO | — | — |

- `ai_conversations_user_id_updated_at_id_idx` (user_id, updated_at, id).
- `PRIMARY` (id) duy nhất.
- FK `user_id` → `users.id`. Delete CASCADE, update CASCADE.

## artists

Nghệ sĩ do hệ thống quản lý.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `id` | `varchar(64)` | NO | — | PK |
| `name` | `varchar(200)` | NO | — | — |
| `slug` | `varchar(200)` | NO | — | UK |

- `artists_slug_key` (slug) duy nhất.
- `PRIMARY` (id) duy nhất.

## auth_otp_challenges

Một challenge hiện hành theo email và purpose. FK user_id là tham chiếu logic kế thừa.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `id` | `varchar(64)` | NO | — | PK |
| `email` | `varchar(255)` | NO | — | — |
| `purpose` | `enum('REGISTER','RESET_PASSWORD')` | NO | — | — |
| `user_id` | `varchar(64)` | YES | — | — |
| `session_version` | `int` | YES | — | — |
| `full_name` | `varchar(120)` | YES | — | — |
| `password_hash` | `varchar(255)` | YES | — | — |
| `digest` | `char(64)` | NO | — | — |
| `expires_at` | `datetime(3)` | NO | — | — |
| `sent_at` | `datetime(3)` | NO | — | — |
| `window_start` | `datetime(3)` | NO | — | — |
| `sends` | `int` | NO | — | — |
| `attempts` | `int` | NO | `0` | — |
| `consumed_at` | `datetime(3)` | YES | — | — |

- `auth_otp_challenges_email_purpose_key` (email, purpose) duy nhất.
- `auth_otp_challenges_expires_at_idx` (expires_at).
- `PRIMARY` (id) duy nhất.

## jam_room_members

Membership theo người dùng đã xác thực.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `room_id` | `varchar(64)` | NO | — | PK FK → `jam_rooms.id` |
| `user_id` | `varchar(64)` | NO | — | PK FK → `users.id` |
| `joined_at` | `datetime(3)` | NO | `CURRENT_TIMESTAMP(3)` | — |

- `jam_room_members_user_id_room_id_idx` (user_id, room_id).
- `PRIMARY` (room_id, user_id) duy nhất.
- FK `room_id` → `jam_rooms.id`. Delete CASCADE, update CASCADE.
- FK `user_id` → `users.id`. Delete CASCADE, update CASCADE.

## jam_rooms

Host, expiry, close, revision và snapshot queue theo thứ tự.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `id` | `varchar(64)` | NO | — | PK |
| `code` | `varchar(24)` | NO | — | UK |
| `host_id` | `varchar(64)` | NO | — | FK → `users.id` |
| `expires_at` | `datetime(3)` | NO | — | — |
| `closed_at` | `datetime(3)` | YES | — | — |
| `snapshot` | `json` | NO | — | — |
| `revision` | `int` | NO | `0` | — |
| `created_at` | `datetime(3)` | NO | `CURRENT_TIMESTAMP(3)` | — |

- `jam_rooms_code_key` (code) duy nhất.
- `jam_rooms_expires_at_idx` (expires_at).
- `jam_rooms_host_id_closed_at_idx` (host_id, closed_at).
- `PRIMARY` (id) duy nhất.
- FK `host_id` → `users.id`. Delete RESTRICT, update CASCADE.

## listening_sessions

Session một lần qualified, ràng buộc actor và request key.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `id` | `varchar(64)` | NO | — | PK |
| `request_key` | `varchar(64)` | NO | — | — |
| `actor_key` | `varchar(70)` | NO | — | — |
| `user_id` | `varchar(64)` | YES | — | FK → `users.id` |
| `song_id` | `varchar(64)` | NO | — | FK → `songs.id` |
| `started_at` | `datetime(3)` | NO | `CURRENT_TIMESTAMP(3)` | — |
| `qualified_at` | `datetime(3)` | YES | — | — |
| `listened_seconds` | `int` | YES | — | — |

- `listening_sessions_actor_key_request_key_key` (actor_key, request_key) duy nhất.
- `listening_sessions_song_id_qualified_at_idx` (song_id, qualified_at).
- `listening_sessions_user_id_qualified_at_id_idx` (user_id, qualified_at, id).
- `PRIMARY` (id) duy nhất.
- FK `song_id` → `songs.id`. Delete RESTRICT, update CASCADE.
- FK `user_id` → `users.id`. Delete CASCADE, update CASCADE.

## music_sources

Nguồn phát theo provider, có định danh và attribution.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `id` | `varchar(64)` | NO | — | PK |
| `song_id` | `varchar(64)` | NO | — | FK → `songs.id` |
| `provider` | `varchar(32)` | NO | — | — |
| `external_id` | `varchar(191)` | NO | — | — |
| `url` | `varchar(500)` | NO | — | — |
| `lyrics_url` | `varchar(500)` | YES | — | — |
| `attribution` | `varchar(255)` | NO | — | — |

- `music_sources_provider_external_id_key` (provider, external_id) duy nhất.
- `music_sources_song_id_provider_idx` (song_id, provider).
- `PRIMARY` (id) duy nhất.
- FK `song_id` → `songs.id`. Delete CASCADE, update CASCADE.

## payment_transactions

Giao dịch VNPay cho gói VIP, tiền nguyên VND, trạng thái và thời điểm thanh toán.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `id` | `varchar(64)` | NO | — | PK |
| `txn_ref` | `varchar(64)` | NO | — | UK |
| `user_id` | `varchar(64)` | NO | — | FK → `users.id` |
| `amount_vnd` | `int` | NO | — | — |
| `status` | `enum('PENDING','PAID','FAILED')` | NO | `PENDING` | — |
| `vnp_transaction_no` | `varchar(64)` | YES | — | — |
| `raw_ipn_payload` | `json` | YES | — | — |
| `paid_at` | `datetime(3)` | YES | — | — |
| `created_at` | `datetime(3)` | NO | `CURRENT_TIMESTAMP(3)` | — |

- `idx_payment_txns_status` (status).
- `idx_payment_txns_user_created` (user_id, created_at).
- `payment_transactions_txn_ref_key` (txn_ref) duy nhất.
- `PRIMARY` (id) duy nhất.
- FK `user_id` → `users.id`. Delete CASCADE, update CASCADE.

## playback_preferences

Tùy chọn của tài khoản, một enum duy nhất. Resume tùy chọn chưa bật trong UI.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `user_id` | `varchar(64)` | NO | — | PK FK → `users.id` |
| `volume` | `double` | NO | `0.75` | — |
| `mode` | `enum('NORMAL','SHUFFLE','REPEAT_ALL','REPEAT_ONE')` | NO | `NORMAL` | — |
| `crossfade_enabled` | `tinyint(1)` | NO | `1` | — |
| `crossfade_duration` | `int` | NO | `5` | — |
| `last_song_id` | `varchar(64)` | YES | — | FK → `songs.id` |
| `resume_position` | `int` | YES | — | — |
| `updated_at` | `datetime(3)` | NO | — | — |

- `playback_preferences_last_song_id_idx` (last_song_id).
- `PRIMARY` (user_id) duy nhất.
- FK `last_song_id` → `songs.id`. Delete SET NULL, update CASCADE.
- FK `user_id` → `users.id`. Delete CASCADE, update CASCADE.

## playlist_songs

Quan hệ playlist–song và thứ tự. Khóa ghép loại trùng.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `playlist_id` | `varchar(64)` | NO | — | PK FK → `playlists.id` |
| `song_id` | `varchar(64)` | NO | — | PK FK → `songs.id` |
| `position` | `int` | NO | `0` | — |
| `added_at` | `datetime(3)` | NO | `CURRENT_TIMESTAMP(3)` | — |

- `idx_playlist_songs_order` (playlist_id, position).
- `idx_playlist_songs_song_id` (song_id).
- `PRIMARY` (playlist_id, song_id) duy nhất.
- FK `playlist_id` → `playlists.id`. Delete CASCADE, update CASCADE.
- FK `song_id` → `songs.id`. Delete CASCADE, update CASCADE.

## playlists

Danh sách theo owner, visibility riêng tư mặc định và revision.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `id` | `varchar(64)` | NO | — | PK |
| `user_id` | `varchar(64)` | YES | — | FK → `users.id` |
| `title` | `varchar(120)` | NO | — | — |
| `description` | `text` | NO | — | — |
| `cover_url` | `varchar(500)` | NO | — | — |
| `mood` | `enum('chill','sad','energetic','focus','acoustic')` | YES | — | — |
| `is_ai_generated` | `tinyint(1)` | NO | `0` | — |
| `is_public` | `tinyint(1)` | NO | `0` | — |
| `created_at` | `datetime(3)` | NO | `CURRENT_TIMESTAMP(3)` | — |
| `updated_at` | `datetime(3)` | NO | `CURRENT_TIMESTAMP(3)` | — |
| `revision` | `int` | NO | `0` | — |

- `idx_playlists_mood` (mood).
- `idx_playlists_user_id` (user_id).
- `PRIMARY` (id) duy nhất.
- FK `user_id` → `users.id`. Delete SET NULL, update CASCADE.

## song_artists

Quan hệ và thứ tự credit song–artist.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `song_id` | `varchar(64)` | NO | — | PK FK → `songs.id` |
| `artist_id` | `varchar(64)` | NO | — | PK FK → `artists.id` |
| `position` | `int` | NO | `0` | — |

- `PRIMARY` (song_id, artist_id) duy nhất.
- `song_artists_artist_id_song_id_idx` (artist_id, song_id).
- FK `artist_id` → `artists.id`. Delete RESTRICT, update CASCADE.
- FK `song_id` → `songs.id`. Delete CASCADE, update CASCADE.

## songs

Catalog chính, metadata và URL mặc định cho player.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `id` | `varchar(64)` | NO | — | PK |
| `title` | `varchar(200)` | NO | — | — |
| `artist` | `varchar(200)` | NO | — | — |
| `album` | `varchar(200)` | NO | — | — |
| `duration` | `int` | NO | — | — |
| `audio_url` | `varchar(500)` | NO | — | — |
| `cover_url` | `varchar(500)` | NO | — | — |
| `lyrics_url` | `varchar(500)` | YES | — | — |
| `mood` | `enum('chill','sad','energetic','focus','acoustic')` | NO | — | — |
| `mood_label` | `varchar(100)` | NO | — | — |
| `bpm` | `int` | NO | — | — |
| `play_count` | `int` | NO | `0` | — |
| `is_vip_only` | `tinyint(1)` | NO | `0` | — |
| `created_at` | `datetime(3)` | NO | `CURRENT_TIMESTAMP(3)` | — |

- `idx_songs_mood` (mood).
- `idx_songs_play_count` (play_count).
- `PRIMARY` (id) duy nhất.

## user_song_likes

Favorite của tài khoản, khóa ghép làm thao tác lưu idempotent.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `user_id` | `varchar(64)` | NO | — | PK FK → `users.id` |
| `song_id` | `varchar(64)` | NO | — | PK FK → `songs.id` |
| `created_at` | `datetime(3)` | NO | `CURRENT_TIMESTAMP(3)` | — |

- `idx_user_song_likes_song_id` (song_id).
- `PRIMARY` (user_id, song_id) duy nhất.
- FK `song_id` → `songs.id`. Delete CASCADE, update CASCADE.
- FK `user_id` → `users.id`. Delete CASCADE, update CASCADE.

## users

Tài khoản, hồ sơ, role, gói VIP và phiên bản phiên.

| Trường | Kiểu MySQL | Nullable | Default | Ràng buộc |
| --- | --- | --- | --- | --- |
| `id` | `varchar(64)` | NO | — | PK |
| `email` | `varchar(255)` | NO | — | UK |
| `password_hash` | `varchar(255)` | YES | — | — |
| `full_name` | `varchar(150)` | NO | — | — |
| `avatar_url` | `varchar(500)` | YES | — | — |
| `google_id` | `varchar(128)` | YES | — | UK |
| `role` | `enum('USER','ADMIN')` | NO | `USER` | — |
| `plan_tier` | `enum('FREE','VIP')` | NO | `FREE` | — |
| `vip_expires_at` | `datetime(3)` | YES | — | — |
| `created_at` | `datetime(3)` | NO | `CURRENT_TIMESTAMP(3)` | — |
| `updated_at` | `datetime(3)` | NO | `CURRENT_TIMESTAMP(3)` | — |
| `email_verified_at` | `datetime(3)` | YES | — | — |
| `status` | `enum('ACTIVE','SUSPENDED')` | NO | `ACTIVE` | — |
| `session_version` | `int` | NO | `0` | — |

- `PRIMARY` (id) duy nhất.
- `users_email_key` (email) duy nhất.
- `users_google_id_key` (google_id) duy nhất.

