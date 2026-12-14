# Báo cáo Khôi phục Phát nhạc YouTube trên Hero Banner & Đồng bộ Bottom Player

- **Ngày thực hiện:** 2026-12-14
- **Nhánh Git:** `demo`
- **Chế độ chạy:** `AI-only` (Frontend `http://localhost:3000` + Backend `http://127.0.0.1:3001/api`, không yêu cầu MySQL)

---

## 1. Nguyên nhân không phát được nhạc trước đây

1. Trong bước chuyển sang *Bottom Audio Player Only* trước đó, khung gắn YouTube IFrame Player đã bị loại bỏ hoàn toàn khỏi giao diện (để xóa Popup *Đang phát* và xóa *YouTube Panel* dưới Sidebar), đồng thời hệ thống tuân thủ chính sách không dùng iframe YouTube ẩn nền.
2. Toàn bộ 15 bài hát trong danh mục showcase hiện tại không có URL audio trực tiếp có bản quyền (chỉ gồm 9 bài nguồn YouTube và 6 bài nguồn bị chặn `audioUrl: ""`), dẫn tới không có bài hát nào phát trực tiếp được trong ứng dụng.
3. Trong `useAudioStore.ts`, điều kiện kiểm tra khả năng phát trước đây chỉ dựa vào `Boolean(song.audioUrl)`, khiến các đối tượng bài hát chỉ có `youtubeVideoId` (mà `audioUrl` trống) bị báo lỗi *"Nguồn phát gốc của bài hát hiện không khả dụng."*

---

## 2. Kiến trúc YouTube Hero Player mới

```
Hero Banner (.catalog-hero)
├── HeroContent (.catalog-hero-copy)
│   ├── Heading & Description (hiển thị tên bài đang phát khi active)
│   └── ActionButtons (Phát nhạc / Tạm dừng, Trò chuyện, Thu về đĩa Vinyl khi dừng)
└── HeroMedia (.hero-media)
    ├── VinylArtwork (.hero-vinyl — hiển thị khi chưa phát / IDLE / Native Audio)
    └── YouTubePlayer (.hero-youtube-stage — tỷ lệ 16:9, ~478×268px Desktop, >= 200×200px Mobile)
           ▲
           │ Singleton YouTubePlaybackAdapter (tái sử dụng duy nhất 1 YT.Player instance)
           ▼
Bottom Audio Player ([data-player]) & Zustand Store (useAudioStore)
```

- **Singleton `YouTubePlaybackAdapter` (`FE/src/lib/youtube-playback-adapter.ts`):**
  - Chỉ nạp script `https://www.youtube.com/iframe_api` 1 lần và khởi tạo **lazy** (0 iframe khi chưa nhấn Play, giữ nguyên đĩa Vinyl ban đầu).
  - Hỗ trợ đầy đủ: `loadVideoById`, `cueVideoById`, `playVideo`, `pauseVideo`, `stopVideo`, `seekTo`, `setVolume`, `mute`, `unMute`, `getCurrentTime`, `getDuration`, `getPlayerState`, `destroy`.
  - Quản lý máy trạng thái: `IDLE` → `LOADING` → `BUFFERING` → `PLAYING` | `PAUSED` | `ENDED` | `ERROR`.
  - Tái sử dụng duy nhất **1 iframe** khi chuyển bài (`Next`/`Previous`), khi mở/đóng AI Chatbox, khi lọc Mood/Search, đổi Theme và khi chuyển đổi giữa các view nội bộ (*Khám phá*, *Bảng xếp hạng*, *Thư viện*, *Playlist*).
  - Chống lặp sự kiện `ENDED` (`endedDispatchedForKey`) và phát hiện trường hợp trình duyệt chặn Autoplay (`onAutoplayBlocked`) để không bao giờ hiển thị trạng thái `PLAYING` giả hoặc tăng `currentTime` giả.
- **Hệ thống phân giải nguồn & Playback Capabilities (`FE/src/lib/playback-source.ts`):**
  - Phân biệt rõ `YOUTUBE_VIDEO`, `NATIVE_AUDIO`, `LICENSED_AUDIO`, `METADATA_ONLY`, `UNAVAILABLE`.
  - Không yêu cầu `audioUrl` đối với `YOUTUBE_VIDEO` nếu có `youtubeVideoId` hợp lệ.
  - Tự động vô hiệu hóa **Crossfade** kèm tooltip giải thích khi phát `YOUTUBE_VIDEO`, và giữ nguyên **Dual-Deck Equal-Power Crossfade** trên 2 thẻ `<audio>` cho nguồn `NATIVE_AUDIO` / `LICENSED_AUDIO`.
- **Compact Liquid Glass Toast (`FE/src/components/player/player.css`):**
  - Thay thế thanh báo lỗi đỏ kéo dài toàn màn hình bằng Toast nhỏ gọn góc dưới phải (`player-toast`), hỗ trợ nút **Tìm trên YouTube** cho bài chưa có nguồn và **Mở YouTube** khi video bị chủ sở hữu chặn nhúng (`error 101 / 150`).

---

## 3. Danh sách file đã tạo mới / chỉnh sửa

- [FE/src/lib/playback-source.ts](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/lib/playback-source.ts) *(tạo mới)* — Phân loại nguồn phát & Playback Capability System.
- [FE/src/lib/youtube-playback-adapter.ts](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/lib/youtube-playback-adapter.ts) *(tạo mới)* — Singleton Adapter cho YouTube IFrame Player API chính thức.
- [FE/src/store/useAudioStore.ts](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/store/useAudioStore.ts) — Đồng bộ `ytPlayerState` và dùng `canPlaySong()` cho Queue / Shuffle / Next / Previous.
- [FE/src/components/layout/MainContent.tsx](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/components/layout/MainContent.tsx) & [FE/src/components/layout/discovery.css](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/components/layout/discovery.css) — Tích hợp khung video YouTube `16:9` vào Hero Banner thay thế vị trí đĩa Vinyl khi phát, tự chuyển bố cục dọc khi container hẹp (`<= 760px`).
- [FE/src/components/player/BottomPlayer.tsx](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/components/player/BottomPlayer.tsx) & [FE/src/components/player/player.css](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/components/player/player.css) — Đồng bộ hai chiều Play/Pause, Seek, Volume/Mute, Auto Next/Repeat/Shuffle, MediaSession, Tab Visibility và Compact Toast.
- [FE/src/hooks/useTabVisibility.ts](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/hooks/useTabVisibility.ts) & [FE/src/app/MusicWorkspace.tsx](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/app/MusicWorkspace.tsx) — Đảm bảo tuân thủ chính sách hiển thị khi đổi tab hoặc mở toàn màn hình Lyrics.
- [FE/src/components/ai/AiChatDrawer.tsx](file:///D:/CS445/DMPTiFy_MusicAI/FE/src/components/ai/AiChatDrawer.tsx) — Kết nối thẻ gợi ý bài hát với `canPlaySong()`.
- [FE/tests/youtube-player.test.mjs](file:///D:/CS445/DMPTiFy_MusicAI/FE/tests/youtube-player.test.mjs) — Bổ sung 2 bộ unit test mới cho `playback-source` và `YouTubePlaybackAdapter`.

---

## 4. Trạng thái từng bài hát trong danh mục 15 bài

| ID | Tên bài hát | Nghệ sĩ | Phân loại nguồn | Khả năng phát trên Hero Banner |
|---|---|---|---|---|
| `vpop-1` | Đừng Làm Trái Tim Anh Đau | Sơn Tùng M-TP | `UNAVAILABLE` | Đã khóa nguồn nhúng từ catalog audit -> Hiện Toast + nút *Tìm trên YouTube* |
| `vpop-2` | Chúng Ta Của Hiện Tại | Sơn Tùng M-TP | `UNAVAILABLE` | Đã khóa nguồn nhúng từ catalog audit -> Hiện Toast + nút *Tìm trên YouTube* |
| `vpop-3` | **Chuyện Đôi Ta** | Emcee L ft. Muộii | `YOUTUBE_VIDEO` (`BwWmzRQWex0`) | **Phát trực tiếp trong Hero Banner (Đã xác minh PLAYING)** |
| `vpop-4` | Bước Qua Nhau | Vũ. | `UNAVAILABLE` | Đã khóa nguồn nhúng từ catalog audit -> Hiện Toast + nút *Tìm trên YouTube* |
| `vpop-5` | **Nàng Thơ** | Hoàng Dũng | `YOUTUBE_VIDEO` (`0SJAzTGh1SE`) | **Phát trực tiếp trong Hero Banner** |
| `vpop-6` | **Mưa Tháng Sáu** | Văn Mai Hương | `YOUTUBE_VIDEO` (`dNNpfmUpxck`) | **Phát trực tiếp trong Hero Banner** |
| `vpop-7` | **Ánh Sao Và Bầu Trời** | T.R.I | `YOUTUBE_VIDEO` (`9vaLkYElidg`) | **Phát trực tiếp trong Hero Banner** |
| `vpop-8` | Có Chắc Yêu Là Đây | Sơn Tùng M-TP | `UNAVAILABLE` | Đã khóa nguồn nhúng từ catalog audit -> Hiện Toast + nút *Tìm trên YouTube* |
| `vpop-9` | **Ngày Đầu Tiên** | Đức Phúc | `YOUTUBE_VIDEO` (`R6aQJWWWTy4`) | **Phát trực tiếp trong Hero Banner** |
| `vpop-10` | Hẹn Một Mai | Bùi Anh Tuấn | `UNAVAILABLE` | Đã khóa nguồn nhúng từ catalog audit -> Hiện Toast + nút *Tìm trên YouTube* |
| `vpop-11` | **Tháng Tư Là Lời Nói Dối Của Em** | Hà Anh Tuấn | `YOUTUBE_VIDEO` (`kdLfaZPrIHY`) | **Phát trực tiếp trong Hero Banner** |
| `vpop-12` | **See Tình** | Hoàng Thùy Linh | `YOUTUBE_VIDEO` (`UfMEtjxzpBk`) | **Phát trực tiếp trong Hero Banner** |
| `vpop-13` | **Bài Này Chill Phết** | Đen ft. MIN | `YOUTUBE_VIDEO` (`xEXyWsgk9EY`) | **Phát trực tiếp trong Hero Banner** |
| `vpop-14` | **Không Thể Say** | HIEUTHUHAI | `YOUTUBE_VIDEO` (`d6pgocXnK8U`) | **Phát trực tiếp trong Hero Banner** |
| `vpop-15` | Lạ Lùng | Vũ. | `UNAVAILABLE` | Đã khóa nguồn nhúng từ catalog audit -> Hiện Toast + nút *Tìm trên YouTube* |

*(Ngoài 9/15 bài phát ngay từ danh mục mặc định, toàn bộ bài hát tìm kiếm trực tuyến qua YouTube Data API v3 trên Search Bar và AI Recommendation Card có `embeddable: true` đều phát trực tiếp ngay trong Hero Banner.)*

---

## 5. Kết quả kiểm thử thực tế & Phân loại

| Hạng mục kiểm thử | Phân loại | Bằng chứng đo đạc thực tế |
|---|---|---|
| Trạng thái ban đầu (chưa phát nhạc) | **PASS** | `vinylVisible: true`, `iframes: 0`, `trackCount: 15` |
| Phát bài YouTube thật trong Hero Banner (`Chuyện Đôi Ta`) | **PASS** | Khung `iframe` kích thước `478 × 268px` tại Hero Banner (`openDialogs: 0`, `sidebarDock: 0`, `totalIframes: 1`), chuyển sang **`PLAYING`**, thời gian thực tăng từ **`0:01` → `0:03 / 3:23`** |
| Đồng bộ Bottom Player & Next Track (`Chuyện Đôi Ta` → `Nàng Thơ`) | **PASS** | Tự bỏ qua bài `UNAVAILABLE` (`Bước Qua Nhau`), chuyển sang `Nàng Thơ` trên **cùng 1 iframe instance** (`sameIframeInstance: true`, `totalIframes: 1`) |
| Mở / Đóng AI Chatbox khi đang phát | **PASS** | Container hẹp tự chuyển Hero sang bố cục dọc mượt mà, `sameIframeInstance: true`, không gián đoạn video |
| Chuyển trang nội bộ (*Khám phá* ↔ *Bảng xếp hạng* ↔ *Thư viện*) | **PASS** | Hero YouTube giữ nguyên vị trí hiển thị hợp lệ (`visibleSize: 478 × 268px`), `sameIframeInstance: true`, không reset `currentTime` |
| Đổi tab trình duyệt (`visibilitychange`) | **PASS** | Với YouTube: tự động `pauseVideo()` khi `document.hidden === true` (không phát nền bằng player ẩn), bảo toàn bài hát và `currentTime` khi quay lại tab. Với Native Audio: giữ nguyên khả năng phát nền |
| Responsive 9 kích thước (`1920×1080` → `390×844`) | **PASS** | Tại `390×844`: `scrollWidth: 390 === clientWidth: 390` (0 tràn ngang), khung video `318 × 200px` (đạt chuẩn tối thiểu `200×200px` của YouTube) |
| Frontend Typecheck (`tsc --noEmit`) | **PASS** | 0 lỗi |
| Frontend Lint (`eslint src tests`) | **PASS** | 0 lỗi, 0 cảnh báo |
| Frontend Unit Tests (`npm --prefix FE run test:fe`) | **PASS** | **43 / 43 PASS** |
| Backend Unit Tests (`npm --prefix BE run test`) | **PASS** | **81 / 81 PASS** |
| Browser Layout Regression (`layout-regression.browser.mjs`) | **PASS** | 9 viewports + 5 mức zoom + AI Chat streaming/stop/retry/reset |
| Frontend Production Build (`next build`) | **BLOCKED** | Môi trường sandbox chặn quyền `unlink` trên file cache cũ `FE/.next/build/chunks/...` (`EPERM`); dev server chạy live sạch tại `http://localhost:3000` qua `NEXT_DIST_DIR='.next/live'` |

---

## 6. Giới hạn kỹ thuật của YouTube IFrame API (Tuân thủ chính sách)

1. **Không phát âm thanh nền khi ẩn tab / thu nhỏ trình duyệt:** Theo chính sách YouTube API Developer Policies, ứng dụng không dùng player ẩn để phát nền; khi người dùng chuyển sang tab khác, YouTube tự tạm dừng và lưu nguyên vị trí thời gian phát.
2. **Không hỗ trợ Crossfade / Dual-Deck trên nguồn YouTube:** Nút Crossfade tự động chuyển trạng thái `disabled` kèm tooltip khi phát YouTube (Crossfade & Dual-Deck vẫn hoạt động đầy đủ cho nguồn Native/Licensed Audio).
3. **Chính sách Autoplay của trình duyệt:** Nếu người dùng chưa có thao tác tương tác (click/tap) trên trang, trình duyệt có thể chặn `autoplay`; `YouTubePlaybackAdapter` phát hiện sau `3.8s` và đồng bộ về `PAUSED` kèm hướng dẫn bấm Play trên khung video (không bao giờ hiển thị trạng thái `PLAYING` giả).

---

## 7. Bộ Screenshot bằng chứng

- **Trước khi phát (Đĩa Vinyl mặc định — 1440×900):** [01-idle-hero-vinyl-1440.png](file:///D:/CS445/DMPTiFy_MusicAI/docs/ui-ux/hero-player-evidence/01-idle-hero-vinyl-1440.png)
- **Đang phát YouTube trực tiếp trong Hero Banner (`0:03 / 3:23` — 1440×900):** [02-playing-hero-youtube-1440.png](file:///D:/CS445/DMPTiFy_MusicAI/docs/ui-ux/hero-player-evidence/02-playing-hero-youtube-1440.png)
- **Đang phát YouTube kết hợp mở AI Chatbox (Bố cục dọc tự thích ứng — 1440×900):** [03-playing-with-chatbox-1440.png](file:///D:/CS445/DMPTiFy_MusicAI/docs/ui-ux/hero-player-evidence/03-playing-with-chatbox-1440.png)
- **Đang phát YouTube trên Mobile Responsive (390×844, video 318×200px):** [04-playing-hero-mobile-390.png](file:///D:/CS445/DMPTiFy_MusicAI/docs/ui-ux/hero-player-evidence/04-playing-hero-mobile-390.png)
