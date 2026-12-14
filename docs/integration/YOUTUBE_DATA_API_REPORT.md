# Báo cáo Tích hợp YouTube Data API v3 — DMPTiFy Music AI

- **Ngày thực hiện:** 2026-12-14
- **Nhánh Git:** `demo`
- **Phạm vi:** Tích hợp YouTube Data API v3 (`search`, `videos`, `playlistItems`) không phụ thuộc MySQL, nối thanh tìm kiếm Frontend (debounce 500ms, hủy request cũ, Load More, error/empty/loading state) và kết hợp Gemini AI Recommendation an toàn. Giữ nguyên giao diện Liquid Glass, Bottom Audio Player Only (không popup Đang phát, không YouTube Panel dưới Sidebar, không iframe ẩn) và toàn bộ 15 bài hát ban đầu.

---

## 1. Trạng thái kết nối YouTube Data API v3

| Hạng mục | Trạng thái | Chi tiết thực tế |
|---|---|---|
| Kiểm tra biến `YOUTUBE_API_KEY` trong root `.env` | **PASS** | Đã nạp thành công từ `D:\CS445\DMPTiFy_MusicAI\.env` ở tầng Backend (không lộ ra Frontend/log). |
| `GET /api/v1/music/search` (tiếng Việt `"Nàng Thơ Hoàng Dũng"`) | **PASS (HTTP 200)** | Trả về 3 kết quả thật, `nextPageToken: true`, `embeddable: true`, `durationSeconds: 245` (`videoId: X2KxXagnIDg`, `YEAH1 MUSIC`). |
| `GET /api/v1/music/search` (Phân trang `pageToken` trang 2) | **PASS (HTTP 200)** | Trả về 3 kết quả trang 2 thật (`firstVideoId: Tqv0x1_QJlo`). |
| `GET /api/v1/music/discover` (`chart=mostPopular`, `regionCode=VN`) | **PASS (HTTP 200)** | Trả về 3 video âm nhạc thịnh hành Việt Nam (`SON TUNG M-TP \| SUPERCAR \| OFFICIAL MUSIC VIDEO`, `Sơn Tùng M-TP Official`, `173s`). |
| `GET /api/v1/music/tracks/:id` | **PASS (HTTP 200)** | Trả về metadata chi tiết thật (`sourceType: youtube-video`, `durationSeconds: 245`). |

---

## 2. Các Endpoint Backend đã triển khai (Không yêu cầu MySQL)

Hoạt động ở cả chế độ `AI-only` và chế độ đầy đủ (`AppModule`), đều được bảo vệ bởi Rate Limit (`30 req/phút/IP`), Query Validation, Timeout (`AbortSignal.timeout`), Cache bộ nhớ ngắn hạn (`10 phút`, tối đa `200` mục) và chuẩn hóa lỗi (`YOUTUBE_API_KEY_MISSING`, `YOUTUBE_API_KEY_INVALID`, `YOUTUBE_QUOTA_EXCEEDED`, `YOUTUBE_VIDEO_UNAVAILABLE`, `YOUTUBE_TIMEOUT`, `YOUTUBE_NETWORK_ERROR`):

1. **`GET /api/v1/music/search`**
   - Tham số: `q` (1–200 ký tự, hỗ trợ tiếng Việt & tiếng Anh), `pageToken`, `maxResults` (1–50, mặc định `20`), `regionCode` (mặc định `VN`), `relevanceLanguage` (mặc định `vi`).
   - Gọi `GET https://www.googleapis.com/youtube/v3/search` (`part=snippet&type=video&videoCategoryId=10&videoEmbeddable=true`) sau đó hydrate metadata thật bằng `GET https://www.googleapis.com/youtube/v3/videos` (`part=snippet,contentDetails,status`) để lấy `videoId`, `title`, `channelTitle`, `thumbnailUrl`, `durationSeconds`, `embeddable`, `available`, `publishedAt`.
   - Lọc bỏ các video không khả dụng hoặc không cho phép nhúng (`!available || !embeddable`). Không tự tạo BPM, Artist hay Album giả (`bpm: 0`, giữ nguyên `channelTitle`).
2. **`GET /api/v1/music/discover`**
   - Hỗ trợ 2 chế độ:
     - Mặc định: gọi `videos.list` (`chart=mostPopular&videoCategoryId=10&regionCode=VN`).
     - Có `playlistId`: gọi `GET https://www.googleapis.com/youtube/v3/playlistItems` (`part=snippet,contentDetails`) rồi hydrate bằng `videos.list`.
3. **`GET /api/v1/music/tracks/:id`**
   - Kiểm tra định dạng 11 ký tự Video ID (`[A-Za-z0-9_-]{11}`), gọi `videos.list`, trả `404 YOUTUBE_VIDEO_UNAVAILABLE` nếu video đã bị xóa/không tồn tại.

---

## 3. Danh sách file đã tạo mới / chỉnh sửa

### Backend (`BE/`)
- [BE/src/config/env.config.ts](file:///D:/CS445/DMPTiFy_MusicAI/BE/src/config/env.config.ts) — Đọc & validate `YOUTUBE_ENABLED`, `YOUTUBE_API_KEY`, `YOUTUBE_REGION_CODE`, `YOUTUBE_RELEVANCE_LANGUAGE`, `YOUTUBE_MAX_RESULTS`, `YOUTUBE_TIMEOUT_MS` (chỉ ở Backend).
- [BE/src/modules/youtube/youtube-data-api.service.ts](file:///D:/CS445/DMPTiFy_MusicAI/BE/src/modules/youtube/youtube-data-api.service.ts) *(tạo mới)* — Tích hợp chính thức YouTube Data API v3 (`search`, `videos`, `playlistItems`), cache, timeout, phân loại lỗi quota/key/network.
- [BE/src/modules/youtube/music-discovery.controller.ts](file:///D:/CS445/DMPTiFy_MusicAI/BE/src/modules/youtube/music-discovery.controller.ts) *(tạo mới)* — Controller `v1/music` (`search`, `discover`, `tracks/:id`) có rate-limiting.
- [BE/src/modules/youtube/youtube-data-api.module.ts](file:///D:/CS445/DMPTiFy_MusicAI/BE/src/modules/youtube/youtube-data-api.module.ts) *(tạo mới)* — Module độc lập không phụ thuộc Prisma/MySQL.
- [BE/src/modules/youtube/youtube.module.ts](file:///D:/CS445/DMPTiFy_MusicAI/BE/src/modules/youtube/youtube.module.ts) — Gắn và export `YouTubeDataApiModule`.
- [BE/src/ai-only.module.ts](file:///D:/CS445/DMPTiFy_MusicAI/BE/src/ai-only.module.ts) & [BE/src/main.ts](file:///D:/CS445/DMPTiFy_MusicAI/BE/src/main.ts) — Mở quyền gọi `GET /api/v1/music/*` ở chế độ `AI-only`.
- [BE/src/modules/ai-mood/conversation.module.ts](file:///D:/CS445/DMPTiFy_MusicAI/BE/src/modules/ai-mood/conversation.module.ts) & [BE/src/modules/ai-mood/conversation.controller.ts](file:///D:/CS445/DMPTiFy_MusicAI/BE/src/modules/ai-mood/conversation.controller.ts) — Bổ sung tra cứu YouTube Data API v3 cho các bài hát Gemini đề xuất (`timeout <= 3s`, lỗi YouTube không bao giờ làm hỏng phản hồi Gemini).
- [BE/src/modules/youtube/youtube-data-api.service.spec.ts](file:///D:/CS445/DMPTiFy_MusicAI/BE/src/modules/youtube/youtube-data-api.service.spec.ts) *(tạo mới)* — Bộ unit test cho search, pagination, cache, `playlistItems`, invalid key, quota exceeded, unavailable video, network error.

### Frontend (`FE/`)
- [FE/src/lib/api-client.ts](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/lib/api-client.ts) — Thêm `searchYouTubeMusic()` và `mapYouTubeTrackToSong()` (`id: yt-<videoId>`, không ghi đè ID 15 bài gốc).
- [FE/src/store/useAudioStore.ts](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/store/useAudioStore.ts) — Thêm `remoteSearchError`, `remoteNextPageToken`, `isLoadingMoreRemote` hỗ trợ Load More.
- [FE/src/hooks/useLiveSongSearch.ts](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/hooks/useLiveSongSearch.ts) — Debounce `500ms`, hủy request cũ bằng `AbortController`, hàm `loadMoreYouTubeSearch()`.
- [FE/src/components/layout/MainContent.tsx](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/components/layout/MainContent.tsx) — Hiển thị Loading, Empty, Error State và nút **`Tải thêm kết quả YouTube`** giữ nguyên bố cục Liquid Glass và 15 bài gốc.
- [FE/src/lib/conversation-api.ts](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/lib/conversation-api.ts) & [FE/src/components/ai/AiChatDrawer.tsx](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/components/ai/AiChatDrawer.tsx) — Nhận sự kiện `recommendations` từ stream Backend và hiển thị thẻ bài hát YouTube đã xác thực (Thumbnail, Title, Channel Title).

---

## 4. Khả năng tích hợp Gemini & Khả năng phát theo nguồn

- **Gemini AI Recommendation:** Gemini chỉ sinh văn bản tư vấn và tên bài hát dạng chữ đậm (`**Tên bài hát**`), tuyệt đối không tự tạo Video ID, thumbnail URL hay audio URL. Backend trích tối đa 3 tên bài hát và gọi `YouTubeDataApiService.searchTracks(..., { maxResults: 1, timeoutMs: 3000 })` song song bằng `Promise.allSettled`. Nếu YouTube API tắt, thiếu key, hết quota hoặc timeout, cuộc trò chuyện Gemini vẫn hoàn tất bình thường.
- **Phân loại khả năng phát:**
  - `native-audio` / `licensed-audio`: Phát trực tiếp qua `<audio>` trên Bottom Audio Player (giữ nguyên Crossfade & Dual-Deck Audio).
  - `youtube-video`: Không dùng iframe ẩn, không trích xuất MP3, không tự mở Popup Đang phát; cập nhật thông tin trên Bottom Audio Player và cung cấp nút **`Mở trên YouTube`**.
  - `unavailable`: Hiển thị trạng thái chưa có nguồn phát khả dụng.

---

## 5. Kết quả kiểm thử

| Hạng mục | Trạng thái | Chi tiết |
|---|---|---|
| Backend Build (`tsc -p BE/tsconfig.build.json`) | **PASS** | Biên dịch sạch ra `BE/dist` |
| Backend Typecheck (`npm --prefix BE run typecheck`) | **PASS** | 0 lỗi |
| Backend Lint (`oxlint src/ test/`) | **PASS** | 0 lỗi, 0 cảnh báo trên 96 files |
| Backend Unit Tests (`npm --prefix BE run test`) | **PASS** | **81 / 81 PASS** (18 test files, gồm 4 test mới cho `YouTubeDataApiService`) |
| Backend E2E Tests (`npm --prefix BE run test:e2e`) | **PASS** | **7 / 7 PASS** (6 ca MySQL-only skip đúng chế độ không DB) |
| Frontend Typecheck (`npm --prefix FE run typecheck`) | **PASS** | 0 lỗi |
| Frontend Lint (`npm --prefix FE run lint`) | **PASS** | 0 lỗi, 0 cảnh báo |
| Frontend Unit Tests (`npm --prefix FE run test:fe`) | **PASS** | **41 / 41 PASS** |
| Live YouTube Data API v3 Smoke Test | **PASS** | `search` (VI + trang 2), `discover` (VN trending), `tracks/:id` đều trả HTTP `200` với dữ liệu thật từ Google YouTube Data API v3. |
| Frontend Production Build (`next build`) | **BLOCKED (SANDBOX)** | Sandbox chặn `unlink` trên `FE/.next/build/chunks/...` (`EPERM`); dev server live vẫn chạy sạch bằng `NEXT_DIST_DIR='.next/live'` tại `http://localhost:3000`. |
