# 🎬 DMPTiFy Pro UI — Bản Kế Hoạch Thiết Kế & Triển Khai Giao Diện Pro

> **Dự án**: Nền tảng nghe nhạc trực tuyến tích hợp AI theo tâm trạng (**DMPTiFy**)  
> **Chủ sở hữu**: Nguyễn Tuấn Đạt  
> **Thời gian cập nhật**: 20/11/2026  
> **Trạng thái**: Sẵn sàng phê duyệt triển khai *(Chưa chỉnh sửa mã nguồn)*  
> **Cảm hứng tham chiếu**: [iBaila · Light that keeps time](https://aestheticmac.com/ibaila)

---

## 1. Ranh Giới Phạm Vi & Phân Công Nhóm (Scope & Team Split)

> [!IMPORTANT]
> Bản kế hoạch này tập trung **100% vào Giao diện Pro (`Pro Stage`)** do anh **Nguyễn Tuấn Đạt** trực tiếp phụ trách, tận dụng trọn vẹn Backend & Dual-Deck Audio Engine hiện có (**không thêm Backend mới**).

### Phạm vi trong bản kế hoạch này (Phần giao diện Pro):
- Chế độ sân khấu toàn màn hình **DMPTiFy Pro Stage** lấy cảm hứng từ **iBaila**:
  - MV YouTube phát trực tiếp làm nền chuyển động phía sau (**Single-Source Dual-Deck Promotion**).
  - Ánh sáng viền 4 cạnh phản hồi theo màu bìa đĩa & nhịp BPM (**Reactive Edge Lighting**) kèm cơ chế *Pause-to-Dark*.
  - Hệ thống widget kính mờ nổi (**Floating Glass Clock**, **Glass Cover Card**, **Continue Playing Rail**).
  - Lời bài hát trồi lên từng dòng theo thời gian thực (**Rising Synced Lyrics**).
  - **Biên đạo hiệu ứng chuyển bài 5 lớp (Track Transition Choreography)** đồng bộ 2 pha với Audio Handshake — MV Dip-to-Dark / Cross-Dissolve, Cover Flow 3D theo hướng Next/Prev, Edge Light Color Morph, Staggered Lyrics Sweep và 3 phong cách chuyển bài tùy chọn.
  - Thanh điều khiển nổi **Floating Glass Dock**, bảng tùy chỉnh **Pro Customizer Popover** và bộ chuyển đổi **Standard ↔ Pro**.
  - Modal giới thiệu & mở khóa Pro (`ProUpgradeModal`) kết nối thẳng vào endpoint VNPay sẵn có (`POST /api/v1/payments/vnpay/create-url`) kèm chế độ **Xem thử Pro (Preview)** cho quá trình demo.

### Các phân hệ khác bàn giao cho thành viên còn lại:
Toàn bộ nghiệp vụ ngoài Giao diện Pro được giữ tách biệt trong [ROADMAP_PENDING_FEATURES.md](./ROADMAP_PENDING_FEATURES.md) để các thành viên khác pull nhánh `develop` về triển khai song song:
- Trang Auth chuyên biệt (`/login`, `/register`, `/forgot-password`, `/profile`).
- Cổng Quản trị viên Admin Portal (`/admin` + `AdminController`).
- Bảng xếp hạng nâng cao (`Charts Hub` lọc ngày/tuần/tháng, rank badges `▲/▼`).
- Playlist CRUD chi tiết (thêm/xóa bài từ menu 3 chấm, `/playlist/[id]`) & `Recently Played`.
- Trợ lý AI Mood Chat Persistence, Voice Input & cấu hình `GEMINI_API_KEY`.
- Bộ chỉnh tốc độ phát nhạc (`0.75x - 2.0x`), Equalizer Presets & Mood Hub Cards.

---

## 2. Định Hướng Thiết Kế 5 Dòng (Chuẩn `ui-craft` + `ui-ux-pro-max-skill`)

- **Product**: Chế độ sân khấu toàn màn hình **DMPTiFy Pro Stage** biến trình phát nhạc web thành không gian nghe nhạc điện ảnh đồng bộ MV, ánh sáng viền, hiệu ứng chuyển bài và lời bài hát.
- **Character**: Điện ảnh phòng tối, trong suốt khúc xạ, phản hồi theo nhịp (*dark-room cinematic, refractive glass, beat-reactive*).
- **World**: Phòng nghe nhạc tắt đèn ban đêm với màn chiếu MV làm nền, dải đèn hắt viền bốn cạnh và các lớp kính mờ nổi tách lớp theo chiều sâu.
- **Moments**:
  1. MV phát trực tiếp phía sau kết hợp ánh sáng viền 4 cạnh bắt màu bìa đĩa đập theo BPM.
  2. Nhịp chuyển bài 2 pha: MV cũ dịu tối dần, ánh sáng viền lấy hơi đổi sắc, bìa đĩa lật trượt Cover Flow 3D đúng hướng Next/Prev trước khi MV & lời mới trồi sáng lên khớp âm thanh.
- **Signature**:
  - **Single-Source Dual-Deck Promotion**: Nâng trực tiếp 2 deck YouTube đang phát lên nền toàn màn hình — `0ms` lệch tiếng/hình, `0%` rò âm khi chuyển bài.
  - **Pause-to-Dark**: Bấm dừng nhạc là ánh sáng viền lắng dần rồi tắt hẳn giống iBaila.

---

## 3. Bảng So Sánh Giao Diện: Bản Thường (Standard) vs Bản Pro (Pro Stage)

*(Chỉ tập trung vào khía cạnh giao diện UI & trải nghiệm hiển thị)*

| Khía cạnh UI | ⚪ Bản Thường (Standard UI) | 🟡 Bản Pro (`Pro Stage` UI) |
| :--- | :--- | :--- |
| **Layout tổng thể** | 3 vùng cố định: Sidebar + Feed + BottomPlayer (4 theme Sáng / Tối / Thủy tinh / Hệ thống) | Toàn màn hình `Pro Stage` không viền, ẩn thanh điều hướng thừa, tự ẩn chrome/dock khi đứng yên |
| **Lớp nền (Background)** | Nền màu phẳng hoặc Liquid Glass mesh tĩnh | **MV YouTube chính thức phát trực tiếp toàn màn hình** + thanh trượt chỉnh độ mờ (`0–20px`) & độ tối (`20–75%`), tự fallback về ảnh bìa mờ trôi nhẹ nếu bài không có MV |
| **Ánh sáng viền (Edge Lighting)** | Không có | **4 cạnh màn hình phát sáng theo màu rút từ bìa đĩa**, đập nhẹ theo chu kỳ `60 / song.bpm` giây, tự tắt hẳn khi Pause hoặc bật Low Power |
| **Hiệu ứng chuyển bài** | Đổi ảnh bìa & tên bài tức thì *(âm thanh crossfade ngầm)* | **Biên đạo chuyển bài 5 lớp đồng bộ 2 pha với Audio Handshake**: MV Dip-to-Dark / Dissolve, Cover Flow 3D theo chiều Next/Prev, Edge Light Color Morph, Staggered Lyrics/Title Sweep, tùy chọn 3 phong cách chuyển bài |
| **Lời bài hát (Lyrics)** | `KaraokeLyricsModal` dạng hộp thoại danh sách cuộn | **Rising Synced Lyrics** trồi lên từng dòng nổi trên nền scrim tương phản cao, bấm trực tiếp vào dòng để tua |
| **Widgets kính nổi** | Không có | **Đồng hồ kính viền mảnh (`tabular-nums`)**, **Card bìa đĩa kính nổi**, **Cột "Tiếp theo" bên trái** (bật/tắt độc lập từng lớp) |
| **Thanh điều khiển** | `BottomPlayer` gắn cố định cạnh đáy | **Floating Glass Dock** dạng viên thuốc nổi giữa đáy + **Popover Tùy biến Pro** |
| **Truy cập / Phân quyền UI** | Mặc định miễn phí | Mở khóa trọn vẹn cho `user.planTier === 'VIP'`; người dùng Free có thể bật **Chế độ Xem thử Pro (Preview)** hoặc mở `ProUpgradeModal` nối thẳng `POST /api/v1/payments/vnpay/create-url` |

---

## 4. Kiến Trúc Kỹ Thuật Cốt Lõi (Deep Modules)

### A. Sơ đồ phân tầng 6 lớp Z-Index của `ProStageOverlay`

```mermaid
flowchart TB
    subgraph ZStack["ProStageOverlay (z-55 đến z-80)"]
        direction TB
        L0["Layer 0 (z-55): Promoted Dual-Deck YouTube MV Backdrop (#dmptify-yt-player-a & b)"]
        L1["Layer 1 (z-56): Fallback Moving Artwork (Khi tắt MV / không có youtubeVideoId / Low Power)"]
        L2["Layer 2 (z-57): Vignette & Dimming Scrim (Bảo đảm tương phản chữ >= 4.5:1)"]
        L3["Layer 3 (z-60): Reactive Edge Lighting - ProEdgeLight (GPU opacity & scale theo BPM)"]
        L4["Layer 4 (z-65): Floating Spatial Layer (ProLiveClock, ProContinueRail, ProGlassCoverCard, ProRisingLyrics)"]
        L5["Layer 5 (z-70): ProGlassDock, ProCustomizerPopover & Nút thoát Esc / Fullscreen F"]
        L0 --> L1 --> L2 --> L3 --> L4 --> L5
    end

    Store["useProUiStore + useAudioStore (activeDeck, isCrossfading, transitionDirection)"] -->|Toggles, Sliders & Nhịp chuyển bài| ZStack
    Color["color-extractor.ts (Canvas RGB / Mood fallback)"] -->|Màu chủ đạo| L3
    Lyrics["useSongLyrics.ts (Shared LRC hook)"] -->|Dòng active & time| L4
```

### B. Single-Source Dual-Deck Promotion (Nâng MV lên nền không gián đoạn tiếng)

Hiện tại trong [BottomPlayer.tsx](file:///c:/DMPTiFy_MusicAI/FE/src/components/player/BottomPlayer.tsx#L665-L675) và [BottomPlayer.tsx](file:///c:/DMPTiFy_MusicAI/FE/src/components/player/BottomPlayer.tsx#L1170-L1177), hai deck `#dmptify-yt-player-a` và `#dmptify-yt-player-b` đang được mount cố định ở khung `160x90`, `opacity-[0.01]`, `z-[-1]`, và `activeDeckRef` mới nằm ở `useRef` nội bộ nên UI ngoài chưa biết deck nào đang phát.

Để nâng trực tiếp MV lên nền toàn màn hình mà **không làm khựng nhạc, không lệch tiếng/hình và giữ nguyên Dual-Deck 2-Phase Sequential Audio Handshake**:
1. Expose `activeDeck: 'A' | 'B'` và `setActiveDeck` trong [useAudioStore.ts](file:///c:/DMPTiFy_MusicAI/FE/src/store/useAudioStore.ts), đồng bộ mỗi lần `executeSequentialHandshake` đổi deck trong `BottomPlayer.tsx`.
2. Đổi kích thước khởi tạo `yt.Player` sang `width: '100%', height: '100%'` để kích thước hiển thị do container cha quyết định:
   - Khi ở **Standard UI**: Container giữ kích thước `160x90` với `opacity-[0.01] z-[-1]` để tránh Chrome throttle background và tiết kiệm băng thông render.
   - Khi mở **Pro Stage** (và `showMvBackground && !lowPowerMode && ytVideoId`): Chỉ thay đổi CSS class của chính wrapper DOM đó lên `fixed inset-0 z-[55] pointer-events-none overflow-hidden` kèm khung 16:9 phủ kín màn hình (`min-w-[177.78vh] min-h-[56.25vw] scale-[1.12]`) nhằm cắt sạch viền đen và chữ tiêu đề mặc định của YouTube.
3. Deck đang giữ `activeDeck` có `opacity-100`, deck standby có `opacity-0` với `transition-opacity duration-700`, khớp hoàn toàn lúc chuyển bài qua `executeSequentialHandshake`.
4. **Quy tắc bất biến**: **Không bao giờ remount** container chứa `#dmptify-yt-player-a` và `#dmptify-yt-player-b` khi đóng/mở Pro Stage — toàn bộ thao tác chỉ là chuyển đổi CSS classes.

### C. Trích xuất màu bìa đĩa an toàn (`FE/src/lib/color-extractor.ts`)
- Khi bài hát thay đổi, thử nạp `coverUrl` (`crossOrigin = 'anonymous'`) vào offscreen Canvas `16x16` để lấy màu RGB chủ đạo rực rỡ nhất.
- Nếu máy chủ ảnh bên ngoài (như `mzstatic.com` hoặc `ytimg.com`) chặn CORS khi đọc pixel, bắt lỗi êm và fallback ngay sang bảng màu chuẩn hóa theo `song.mood`:
  - `chill` ➔ `#34d399` (Emerald)
  - `sad` ➔ `#60a5fa` (Indigo/Blue)
  - `energetic` ➔ `#fb923c` (Amber/Orange)
  - `focus` ➔ `#2dd4bf` (Teal)
  - `acoustic` ➔ `#fbbf24` (Warm Gold)
- Cache kết quả theo `song.id` trong `Map<string, string>` để không tính toán lại.

### D. State tách biệt (`FE/src/store/useProUiStore.ts`)
Giữ [useAudioStore.ts](file:///c:/DMPTiFy_MusicAI/FE/src/store/useAudioStore.ts) gọn nhẹ; toàn bộ cấu hình giao diện Pro lưu riêng tại `useProUiStore` (persist qua `localStorage` key `dmptify-pro-ui`):
- **Stage & Quyền hiển thị**:
  - `isProStageOpen: boolean`
  - `isProPreviewMode: boolean` *(cho phép anh Đạt hoặc người dùng Free xem thử Pro Stage ngay cả khi chưa nâng cấp VIP VNPay)*
  - `isUpgradeModalOpen: boolean`
- **Hiệu ứng & Phong cách chuyển bài**:
  - `transitionStyle: 'cinematic-dissolve' | 'cover-flow-3d' | 'soft-fade'` *(mặc định `'cinematic-dissolve'`)*
- **Toggles bật/tắt độc lập**: `showMvBackground`, `showEdgeLight`, `showLyrics`, `showClock`, `showContinueRail`, `showCoverCard`, `lowPowerMode`.
- **Sliders tinh chỉnh**: `mvBlur` (`0–20px`, mặc định `4`), `mvDim` (`20–75%`, mặc định `45`), `edgeIntensity` (`0–100%`, mặc định `75`).

### E. Tái sử dụng Deep Module cho Lyrics (`FE/src/hooks/useSongLyrics.ts`)
- Tách logic `fetchSongLyrics`, `parseLrcText`, tính `activeIndex` theo `currentTime` và `lyricOffset` đang nằm trong [KaraokeLyricsModal.tsx](file:///c:/DMPTiFy_MusicAI/FE/src/components/player/KaraokeLyricsModal.tsx) thành hook dùng chung `useSongLyrics(song, enabled)`.
- Cả **Standard Karaoke Modal** và **Pro Rising Lyrics** dùng chung 1 nguồn state & parser duy nhất, không lặp code.

### F. Biên Đạo Hiệu Ứng Chuyển Bài 5 Lớp (Track Transition Choreography)

Mọi chuyển động hình ảnh được neo trực tiếp vào chu kỳ 2 pha của `executeSequentialHandshake` (`isCrossfading` + `activeDeck`) và hướng điều hướng (`transitionDirection`), bảo đảm **hình và tiếng ăn khớp tuyệt đối**:

```mermaid
flowchart LR
    Trigger["Chuyển bài (Next / Prev / Hết bài)"] --> P1["Pha 1: Fade-out Bài Cũ (isCrossfading = true)"]
    subgraph Phase1["Pha 1 - Hạ sáng & Thu hình"]
        P1 --> MV1["MV cũ: Scrim tăng tối nhẹ + zoom 1.04 + blur nhẹ"]
        P1 --> Edge1["ProEdgeLight: Hạ sáng 1 nhịp (lấy hơi)"]
        P1 --> Card1["Cover & Lyrics cũ: Trượt mờ theo hướng thoát"]
    end
    Phase1 --> Swap["Đổi activeDeck (A <-> B) & nạp currentSong mới"]
    subgraph Phase2["Pha 2 - Trồi sáng & Lên hình"]
        Swap --> MV2["MV mới: Fade-in opacity 0 -> 1 & scale 1.06 -> 1.0"]
        Swap --> Edge2["ProEdgeLight: Color Morph sang màu bìa mới & nhịp BPM mới"]
        Swap --> Card2["ProGlassCoverCard: Cover Flow 3D trượt xoay vào tâm (Next/Prev/Jump)"]
        Swap --> Lyr2["Tiêu đề -> Ca sĩ -> Lyrics đầu: Stagger Sweep trồi lên"]
        Swap --> Rail2["ProContinueRail: Đẩy mượt bài kế tiếp lên đầu cột"]
    end
```

1. **State & Props phối hợp nhịp chuyển**:
   - Trong [useAudioStore.ts](file:///c:/DMPTiFy_MusicAI/FE/src/store/useAudioStore.ts): Bổ sung `transitionDirection: 'next' | 'prev' | 'jump'` (tự động set `'next'` trong `nextSong`, `'prev'` trong `prevSong`, `'jump'` trong `playSong`) kết hợp cùng `isCrossfading` và `activeDeck` sẵn có.
   - Trong `useProUiStore.ts`: Bổ sung `transitionStyle: 'cinematic-dissolve' | 'cover-flow-3d' | 'soft-fade'`.
2. **Chi tiết 5 lớp chuyển động**:
   - **MV Cross-Dissolve / Dip-to-Dark**: Pha 1 giữ deck cũ ở `opacity` giảm dần kết hợp Scrim dịu tối; Pha 2 crossfade sang deck mới kèm nhịp `scale(1.06 → 1.0)` êm dịu, không bao giờ nháy khung trắng giữa 2 video YouTube.
   - **Cover Flow 3D (`ProGlassCoverCard`)**: Bấm `Next`, bìa cũ trượt xoay nhẹ sang trái (`translateX(-28px) rotateY(8deg) opacity-0`) và bìa mới trượt từ phải vào tâm; bấm `Prev` đảo ngược hướng; bấm chọn trực tiếp (`jump`) phóng nhẹ từ sâu vào (`scale(0.94 → 1.0)`).
   - **Edge Light Color Morph (`ProEdgeLight`)**: Khi `isCrossfading === true`, giảm nhẹ `--pro-edge-opacity` trong 1 nhịp rồi transition mượt mà `--pro-edge-color` sang màu mới của `color-extractor.ts` cùng chu kỳ `--pro-beat-duration` mới.
   - **Staggered Typography & Lyrics Sweep (`ProGlassCoverCard` & `ProRisingLyrics`)**: Tên bài hát (0ms) ➔ tên nghệ sĩ (+60ms) ➔ dòng lời đầu tiên (+120ms) trồi lên tuần tự bằng `transform` và `opacity`.
   - **Queue Rail Shift (`ProContinueRail`)**: Bài vừa phát trượt ra khỏi đầu hàng đợi, bài kế tiếp trượt mượt lên vị trí nổi bật.
3. **3 Phong cách chuyển bài tùy chọn trong `ProCustomizerPopover`**:
   - **`Cinematic Dissolve`** *(Mặc định — Điện ảnh mượt)*: MV Dip-to-Dark + crossfade mềm + Color Morph + Stagger nhẹ.
   - **`Glass Slide 3D`** *(Cover Flow 3D kiểu iBaila)*: Đẩy mạnh hiệu ứng trượt nghiêng 3D Cover Flow theo chiều `Next / Prev` + đổi màu nhanh.
   - **`Soft Fade`** *(Tối giản)*: Chỉ hòa mờ `opacity` nhẹ nhàng giữa 2 bài, không trượt góc 3D.
4. **Quy chuẩn 60fps (`ui-craft` + `ui-ux`)**:
   - 100% sử dụng thuộc tính GPU-composited (`transform`, `opacity`, CSS custom property `--pro-edge-color` transition); **không** `transition: all`, **không** animate `width/height/top/left/box-shadow`.
   - Khi thiết bị bật `prefers-reduced-motion: reduce` hoặc người dùng bật `lowPowerMode: true`, tự động hạ mọi chuyển động trượt/xoay 3D về chế độ `Soft Fade` tức thì (`opacity` ngắn).

### G. Tokens, Hiệu Năng 60fps & Phím Tắt
- Khai báo toàn bộ CSS custom properties `--pro-*` (`--pro-edge-color`, `--pro-mv-blur`, `--pro-mv-dim`, `--pro-edge-opacity`, `--pro-beat-duration`, `--pro-glass-bg`, `--pro-transition-ms`) trong [tokens.css](file:///c:/DMPTiFy_MusicAI/FE/src/app/tokens.css).
- Bắt buộc tôn trọng `@media (prefers-reduced-motion: reduce)` trong [globals.css](file:///c:/DMPTiFy_MusicAI/FE/src/app/globals.css), tự tạm dừng nhịp Edge Light khi `!isPlaying` (*Pause-to-Dark*) hoặc khi tab trình duyệt bị ẩn (tái sử dụng `useTabVisibility`).
- **Phím tắt Pro Stage**: `P` (mở/đóng Pro Stage), `Esc` (thoát Pro Stage), `F` (bật/tắt Fullscreen trình duyệt), `L` (ẩn/hiện Rising Lyrics).
- **Responsive Mobile (`< 768px`)**: Ẩn cột trái `ProContinueRail`, giữ Đồng hồ + Card nhỏ + Rising Lyrics + Floating Dock gọn trong vùng an toàn, giữ `overflow-x: clip`.

---

## 5. Bản Đồ File Sẽ Tạo & Chỉnh Sửa (File Map)

### Tạo mới (12 files gọn, tách trách nhiệm rõ ràng):
1. `FE/src/store/useProUiStore.ts` — Zustand store quản lý trạng thái Pro Stage, `transitionStyle`, toggles, sliders & preview mode.
2. `FE/src/lib/color-extractor.ts` — Trích xuất màu bìa đĩa via offscreen Canvas + mood palette fallback có cache.
3. `FE/src/hooks/useSongLyrics.ts` — Hook dùng chung tải & đồng bộ LRC/plain lyrics.
4. `FE/src/components/pro/ProStageOverlay.tsx` — Lớp điều phối 6 layer z-index, nhịp chuyển bài 2 pha, phím tắt (`P`/`Esc`/`F`/`L`) & auto-hide UI khi idle.
5. `FE/src/components/pro/ProEdgeLight.tsx` — Dải đèn hắt 4 viền màn hình GPU-only theo BPM & màu bìa, *Color Morph*, *1-beat dip* lúc chuyển bài và *Pause-to-Dark*.
6. `FE/src/components/pro/ProLiveClock.tsx` — Đồng hồ kính viền mảnh (`tabular-nums`) định dạng ngày/giờ gọn gàng.
7. `FE/src/components/pro/ProGlassCoverCard.tsx` — Card bìa đĩa kính nổi hiển thị Cover Flow 3D theo hướng `Next/Prev/Jump`, tên bài, nghệ sĩ, album, nhãn mood (stagger reveal).
8. `FE/src/components/pro/ProContinueRail.tsx` — Cột trái "Tiếp theo" dạng kính mờ bấm chuyển bài tức thì kèm hiệu ứng trượt mượt khi đổi queue.
9. `FE/src/components/pro/ProRisingLyrics.tsx` — Lời bài hát trồi từng dòng nổi trên nền scrim tương phản cao, Stagger Sweep khi sang bài mới, bấm để tua.
10. `FE/src/components/pro/ProGlassDock.tsx` — Thanh điều khiển viên thuốc nổi ở đáy màn hình.
11. `FE/src/components/pro/ProCustomizerPopover.tsx` — Menu popover bật/tắt 6 lớp, chọn 3 phong cách chuyển bài (`Cinematic Dissolve` / `Glass Slide 3D` / `Soft Fade`), chỉnh Blur/Dim/Glow & Low Power Mode.
12. `FE/src/components/pro/ProUpgradeModal.tsx` — Modal đối chiếu Standard vs Pro, nút thanh toán VNPay 1-chạm + nút Xem thử Pro.

### Chỉnh sửa vi phẫu (7 files hiện có):
1. `FE/src/app/tokens.css` & `FE/src/app/globals.css` — Bổ sung `--pro-*` tokens và GPU keyframes (`opacity`, `transform`, Cover Flow 3D & Stagger).
2. `FE/src/store/useAudioStore.ts` — Expose `activeDeck: 'A' | 'B'`, `setActiveDeck` và `transitionDirection: 'next' | 'prev' | 'jump'`.
3. `FE/src/components/player/BottomPlayer.tsx` — Đồng bộ `activeDeck`, nâng cấp wrapper Dual-Deck hỗ trợ promote nền MV không remount kèm chuyển cảnh Dip-to-Dark / Cross-Dissolve theo `isCrossfading`, thêm nút mở `Pro Stage`.
4. `FE/src/components/player/KaraokeLyricsModal.tsx` — Tái sử dụng hook `useSongLyrics` vừa tách.
5. `FE/src/components/layout/TopNav.tsx` — Thêm nút chuyển nhanh `Pro` (hiển thị huy hiệu VIP hoặc Xem thử).
6. `FE/src/app/page.tsx` — Mount `<ProStageOverlay />` và `<ProUpgradeModal />`.
7. `FE/src/lib/api-client.ts` — Bổ sung hàm `createVnpayPaymentUrl()` gọi endpoint `POST /api/v1/payments/vnpay/create-url` sẵn có.

---

## 6. Lộ Trình Thực Thi Bẻ Nhỏ 2–5 Phút (6 Pha — 16 Micro-Tasks)

### Pha 1 — Nền tảng State, Tokens & Shared Hooks (4 tasks · ~15 phút)
- **Task 1.1**: Tạo `FE/src/store/useProUiStore.ts` (gồm cả `transitionStyle`) + unit test lưu cấu hình & bật/tắt từng lớp.
- **Task 1.2**: Tạo `FE/src/lib/color-extractor.ts` kèm fallback màu theo `song.mood` + unit test.
- **Task 1.3**: Tách `FE/src/hooks/useSongLyrics.ts` và đấu nối lại vào `KaraokeLyricsModal.tsx`.
- **Task 1.4**: Bổ sung `--pro-*` tokens và GPU keyframes (Pulse BPM, Cover Flow 3D, Stagger Sweep) vào `tokens.css` & `globals.css`.

### Pha 2 — Single-Source Live MV Background & Edge Lighting (3 tasks · ~15 phút)
- **Task 2.1**: Expose `activeDeck` & `transitionDirection` trong `useAudioStore.ts` và đồng bộ tại `executeSequentialHandshake` của `BottomPlayer.tsx`.
- **Task 2.2**: Nâng cấp Dual-Deck host container trong `BottomPlayer.tsx` để promote nền MV 16:9 toàn màn hình không remount kèm hiệu ứng Cross-Dissolve / Dip-to-Dark + fallback ảnh bìa mờ trôi khi không có MV.
- **Task 2.3**: Xây dựng `ProEdgeLight.tsx` phản hồi theo màu bìa + BPM, *Color Morph* + *1-beat dip* lúc chuyển bài, tự tắt mượt khi Pause / Low Power / reduced-motion.

### Pha 3 — Hệ Sinh Thái Glass Widgets & Rising Lyrics (4 tasks · ~18 phút)
- **Task 3.1**: Xây dựng `ProLiveClock.tsx` (`tabular-nums`, ngày/giờ tinh gọn).
- **Task 3.2**: Xây dựng `ProGlassCoverCard.tsx` (bìa đĩa kính nổi với Cover Flow 3D theo hướng `Next/Prev/Jump`, staggered title/artist).
- **Task 3.3**: Xây dựng `ProContinueRail.tsx` (danh sách chờ bên trái trượt mượt khi sang bài, ẩn trên mobile `< 768px`).
- **Task 3.4**: Xây dựng `ProRisingLyrics.tsx` (lời bài hát trồi từng dòng tương phản cao, Stagger Sweep khi đổi bài, bấm để tua).

### Pha 4 — Floating Glass Dock, Customizer & Stage Orchestrator (3 tasks · ~14 phút)
- **Task 4.1**: Xây dựng `ProGlassDock.tsx` (Play/Pause, tua, tim, âm lượng, Lyrics, Customizer, Fullscreen, thoát Pro).
- **Task 4.2**: Xây dựng `ProCustomizerPopover.tsx` (6 công tắc lớp hiển thị + bộ chọn 3 phong cách chuyển bài + 3 thanh trượt Blur/Dim/Glow + Low Power).
- **Task 4.3**: Xây dựng `ProStageOverlay.tsx` (lắp ráp toàn bộ layer, phối hợp nhịp chuyển bài, phím tắt `P`/`Esc`/`F`/`L`, auto-hide chrome khi idle).

### Pha 5 — Nút Chuyển Standard ↔ Pro & Modal Nâng Cấp VIP (2 tasks · ~10 phút)
- **Task 5.1**: Thêm `createVnpayPaymentUrl` vào `api-client.ts` và dựng `ProUpgradeModal.tsx` (so sánh Standard vs Pro, nút thanh toán VNPay + nút Xem thử Pro).
- **Task 5.2**: Gắn nút bật `Pro Stage` ở `TopNav.tsx` & `BottomPlayer.tsx`, mount overlay/modal tại `FE/src/app/page.tsx`.

### Pha 6 — Kiểm Định Chất Lượng, Sloplint & Nghiệm Thu Thực Tế (2 tasks · ~10 phút)
- **Task 6.1**: Viết unit tests trong `FE/tests/pro-ui.test.mjs` (bao gồm `transitionDirection` & `transitionStyle`), chạy `npm run test:fe`, `npm run lint:fe`, `npx tsc -p FE/tsconfig.json --noEmit`.
- **Task 6.2**: Chạy `sloplint.mjs` bảo đảm `0 FAIL` trên toàn bộ `FE/src/components/pro/`; kiểm thử thực tế trên trình duyệt Desktop (`1440px`) & Mobile (`390px`): bật/tắt Pro Stage không gián đoạn tiếng, đổi bài không rò âm 1s, **bấm Next/Prev liên tục nhanh (spam chuyển bài)** không vỡ animation / không nháy trắng, đổi màu Edge Light & Cover Flow chạy đúng hướng, Pause là Edge Light tắt hẳn, chữ Lyrics/Clock đọc rõ trên MV sáng.

---

## 7. Rủi Ro Kỹ Thuật & Cách Phòng Tránh (Pitfalls)

| Rủi ro tiềm ẩn | Hệ quả nếu bỏ sót | Phương án phòng tránh triệt để |
| :--- | :--- | :--- |
| **Remount iframe YouTube khi vào/thoát Pro Stage** | Nhạc bị cắt đứt quãng 1–2 giây, mất vị trí đang phát | Giữ `#dmptify-yt-player-a` & `#dmptify-yt-player-b` cố định trong cây DOM `BottomPlayer.tsx`, chỉ đổi class CSS (Single-Source Promotion) |
| **Bấm Next/Prev liên tục nhanh (spam chuyển bài)** | Vỡ animation Cover Flow, lệch pha Fade-out/Fade-in hoặc nháy khung trắng | Key component chuyển cảnh theo `song.id` kết hợp CSS transition hủy/nối pha mượt, luôn giữ lớp scrim tối làm đệm phía dưới thay vì unmount thô |
| **Cảnh MV nền quá sáng làm mờ chữ** | Mất khả năng đọc lời bài hát & đồng hồ (`contrast < 4.5:1`) | Đặt lớp `Vignette & Dimming Scrim` trung gian với `--pro-mv-dim` tối thiểu `20%` kèm soft text-shadow |
| **Lỗi CORS khi đọc pixel ảnh bìa** | `canvas.getImageData()` ném `SecurityError`, Edge Light mất màu | Bọc `try/catch` an toàn, tự fallback ngay sang bảng màu chuẩn hóa theo `song.mood` và cache theo `song.id` |
| **Ngốn GPU trên laptop chạy pin** | Quạt quay ồn, tụt khung hình khi render blur + LED liên tục | Chỉ animate `transform` & `opacity`, tự dừng khi Pause hoặc tab ẩn (`useTabVisibility`), kèm nút `Low Power Mode` tắt MV & hạ chuyển bài về `Soft Fade` |

---

*Bản kế hoạch chuyên biệt cho Giao diện Pro được khởi tạo theo chuẩn `/plan` + `/ui-ux` + `ui-craft` dành riêng cho anh Nguyễn Tuấn Đạt.*
