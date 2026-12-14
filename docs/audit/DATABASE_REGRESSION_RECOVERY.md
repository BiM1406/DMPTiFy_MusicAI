# Khôi phục DMPTiFy sau tích hợp MySQL và Prisma

Ngày 12/12/2026, nhánh `demo`. Trạng thái nghiệm thu **một phần**. Catalog MySQL có đủ 15 bản ghi V‑Pop và ứng dụng hiển thị đủ 15 bài. Sáu nguồn phát gốc và một ảnh bìa vẫn **BLOCKED**. Phần cuối ghi rõ phạm vi kiểm thử và các điểm còn thiếu bằng chứng.

## Baseline và nguyên nhân

`720d6625be4fa02a841278ec616ddc5c79de212d` là HEAD của `demo` và `origin/demo` khi bắt đầu. Git log và nội dung working tree cho thấy phần tích hợp MySQL nằm trong các thay đổi chưa commit sau commit này. Đã xem `git status`, nhánh, log, nội dung và thống kê diff, index và danh sách untracked. Index ban đầu rỗng. `git diff` và `git diff 720d662` có cùng nội dung trước phục hồi. Đã dùng `git show` để đọc source cũ. Các audit và migration mới trong working tree được dùng làm bằng chứng. [Ma trận chức năng](FEATURE_MATRIX.md) · [Audit ban đầu](FULL_PROJECT_AUDIT.md) · [Audit dữ liệu](DATA_SOURCE_AUDIT.md)

| Phân loại | Nguyên nhân và xử lý |
| --- | --- |
| Database | Việc bỏ in-memory khỏi luồng chạy thật và bỏ seed tự động lúc startup khiến UI phụ thuộc vào danh mục trong MySQL. Giữ cấu hình, Prisma, khóa ngoại, bốn migration và kiểm tra readiness |
| Security | Giữ cookie `HttpOnly`, kiểm tra origin, session version, OTP, quyền sở hữu Playlist, quyền thành viên/host Jam và kiểm tra chữ ký VNPay. E2E cô lập tiếp tục kiểm tra các luồng này |
| Music data và fixture | `BE/prisma/seed.ts` dùng `INITIAL_SONGS` (5 WAV kiểm thử), gán `dev-audio-*`, đổi nghệ sĩ và gắn 5 SVG. Bản trước tích hợp có 15 mục `vpop-*` trong `FE/src/lib/mock-songs.ts` và `VPOP_SHOWCASE_SONGS`. Khi bắt đầu, `FE/public` và các file media tĩnh giống baseline. Bản ghi MySQL đã quyết định danh mục mà FE hiển thị |
| Functional | `DatabaseService` đọc mọi `Song`, kể cả fixture. Playlist, Favorite, Listening History, AI và Jam có thể truyền những bài này đến UI. Bổ sung điều kiện hiển thị thống nhất và lọc Jam snapshot cũ, đồng thời giữ hàng và liên kết lưu trữ |
| Playback | `hydrateFromBackend` lấy mục đầu tiên và cập nhật state theo `isPlaying`. Do đó seed thử trở thành bài mặc định, còn refresh có thể thay queue hoặc mang thời gian cũ sang bài thay thế. Hydration khớp ID và nguồn, giữ tiến độ kể cả khi tạm dừng. Khi bài cũ vắng mặt, chọn bài phát được đầu tiên. Chế độ phát vẫn dùng một giá trị Shuffle/Repeat duy nhất |
| UI | Ảnh đĩa thử đến từ URL database. Với catalog dài, hàng mood trên mobile bị co vì nằm trong flex container có cuộn ngang. Hàng mood nay giữ chiều cao và Vinyl Home tự quay theo tùy chọn motion. Các màn hình vẫn dùng Liquid Glass và các token cũ |
| YouTube | Baseline dùng IFrame ngoài màn hình, 160×90 và có thể khởi động deck chờ khi bị ẩn. Vùng YouTube nay hiện trong vùng riêng của player lúc phát, IFrame hoạt động tối thiểu 200 px chiều cao và giữ điều khiển của YouTube. Deck chờ chỉ cue, chuyển deck sau khi đã tạm dừng deck trước. Video tạm dừng khi tab bị ẩn. [YouTube IFrame](https://developers.google.com/youtube/player_parameters) · [Chính sách YouTube](https://developers.google.com/youtube/terms/developer-policies) |

## Dữ liệu và cách phục hồi

`npm.cmd run db:seed` gọi importer catalog một cách chủ động. Script đọc `VPOP_SHOWCASE_SONGS` ở backend, ghi trong một transaction `Serializable`, xác định danh tính theo ID gốc và khóa `(provider, externalId)`, tạo credit nghệ sĩ và liên kết nguồn. Khi một source đã gắn với một ID khác, script dùng lại ID hiện hữu nếu danh tính nhất quán. Xung đột nhiều bản ghi khiến transaction dừng. Script dành cho MySQL local và giữ play count, favorite, playlist, lịch sử, giao dịch và các quan hệ hiện có.

| Chỉ số | Trước | Sau hai lần nhập và restart |
| --- | ---: | ---: |
| Bài hiển thị trong catalog API | 5 fixture | 15 bài V‑Pop, `vpop-1` đến `vpop-15` |
| Bản ghi `songs` | 5 | 20 |
| Fixture được giữ và cô lập | 0 | 5 |
| Nguồn gốc YouTube duy nhất trong `music_sources` | 0 | 15 |
| Bài có nguồn phát được cấp cho player | 5 WAV kiểm thử | 9 tham chiếu YouTube gốc đã xác minh kênh phát hành |
| Ảnh bìa gốc khả dụng | 0 | 14 |
| Lượt nghe cũ liên kết với fixture | 8 | 8 |

Đã khôi phục nguyên ID, tiêu đề, credit nghệ sĩ, album, thời lượng, BPM, mood và nhãn mood. External ID và URL gốc nằm trong MySQL, kể cả URL bị chặn phát. `vpop-15` thiếu ảnh bìa sau khi URL gốc trả 404, UI dùng trạng thái thiếu ảnh sẵn có. Baseline 15 bài chưa lưu Genre, lyrics URL hoặc LRC. Không có giá trị nào để nhập cho các trường đó. Stats xếp hạng dùng lượt nghe đạt ngưỡng trong MySQL.

`dmptify_db` phục vụ dev, `dmptify_test` dành cho E2E. Các fixture bộ nhớ và mock FE tiếp tục được dùng trong test tương ứng. Năm WAV và năm LRC đã chuyển từ `FE/public` sang `FE/tests/fixtures` và giữ nguyên SHA-256. Các URL static mẫu đã kiểm tra trả 404. API loại các bản ghi trỏ tới WAV mẫu, còn LRC mẫu chỉ được đọc khi `NODE_ENV=test`. Tại lúc đối chiếu, `dmptify_db` có 0 tài khoản, playlist, favorite và giao dịch. E2E trên MySQL cô lập tạo các liên kết thật và xác nhận bộ lọc giữ nguyên khóa ngoại, kể cả khi chỉnh playlist ẩn một bài fixture.

### Nguồn bị chặn

| ID | External ID | Bằng chứng và trạng thái |
| --- | --- | --- |
| `vpop-1` | `bbVTzpI2njk` | oEmbed 200, bản lyrics ở kênh VieMusic. Chưa xác minh ủy quyền cho upload này |
| `vpop-2` | `Z8pMSslQpKM` | oEmbed 200, bản audio ở kênh NTM. Chưa xác minh ủy quyền |
| `vpop-4` | `gqC_RcJD-Ho` | oEmbed 200, bản đăng ở kênh Ju’x Gun Official. Chưa xác minh ủy quyền |
| `vpop-8` | `rg5cPEf18IU` | oEmbed 200, bản lyric ở kênh HARBEAT. Chưa xác minh ủy quyền |
| `vpop-10` | `tdV_jKCrRUo` | oEmbed 403. Chưa xác minh khả năng nhúng hoặc kênh phát hành |
| `vpop-15` | `gQL9Uq0sLw8` | oEmbed 404 và ảnh `maxresdefault.jpg` gốc trả 404 |

Ảnh bìa được đọc từ các URL CDN gốc và audio dùng player chính thức của nhà cung cấp. Không tải về hoặc phân phối bản sao media. Kiểm tra HTTP, oEmbed và phát trong Chrome không xác nhận quyền tái sử dụng toàn bộ ảnh bìa hoặc lời bài hát cho phát hành production. [Trạng thái nhúng video](https://developers.google.com/youtube/data/reference/rest/v3/videos)

## File chỉnh sửa

| Phạm vi | File |
| --- | --- |
| Nhập catalog và phân loại fixture | `BE/prisma/seed.ts`, `BE/src/database/catalog-visibility.ts`, `BE/src/database/database.service.ts` |
| Truy vấn nghiệp vụ | `BE/src/modules/catalog/catalog.service.ts`, `BE/src/modules/catalog/listening.service.ts`, `BE/src/modules/ai-mood/ai-mood.service.ts`, `BE/src/modules/jam/persistent-jam.service.ts` |
| Playback và UI | `FE/src/store/useAudioStore.ts`, `FE/src/hooks/useBackendSync.ts`, `FE/src/components/player/BottomPlayer.tsx`, `FE/src/components/player/player.css`, `FE/src/components/layout/discovery.css` |
| Regression tests và fixture | `BE/test/workspace-mysql.e2e-spec.ts`, `BE/src/modules/ai-mood/ai-mood.service.spec.ts`, `FE/tests/frontend.test.mjs`, chuyển 5 WAV và 5 LRC vào `FE/tests/fixtures/{audio,lyrics}` |
| Bằng chứng | Báo cáo này và thư mục `docs/audit/database-regression-screenshots` |

## Kết quả kiểm thử

| Phạm vi | Kết quả |
| --- | --- |
| Dev DB và API sau restart MySQL và NestJS | **PASS**. Health báo `mysql`, `prisma-mysql`, `connected: true`. Prisma báo 4 migration đã áp dụng. API trả đúng 15 ID, 14 artwork URL, 9 playback URL. Tìm `chuyen doi ta` ra `vpop-3`, filter `chill` trả 5, charts trả 15, truy cập `dev-audio-1` trả 404 |
| Build, lint, typecheck | **PASS** cho FE và BE. Dùng `npm.cmd run build:fe`, `build:be`, `lint:fe`, `lint:be` và `tsc -p FE/tsconfig.json --noEmit`, `tsc -p BE/tsconfig.json --noEmit` từ bản TypeScript cài trong từng dự án |
| Unit | **PASS**, FE 41/41 và BE 66/66. Gồm regression playback refresh, mode độc quyền, queue, mute, luồng giả lập YouTube, lyrics và auth |
| E2E và MySQL integration | **PASS**, 13/13 trên 4 suite với `AUTH_TEST_DATABASE_URL` trỏ `dmptify_test`. Gồm OTP đăng ký/reset và revoke session, Playback Preferences, Listening History, Favorite, quyền sửa Playlist, AI fallback và conversation, Jam membership/host, VNPay IPN chữ ký test, rollback/FK và cô lập fixture |
| Chrome CDP, Home | **PASS** ở 1920×1080, 1536×864, 1440×900, 1366×768, 1280×720, 768×1024 và 390×844. 15 card, cuộn đến dòng cuối, scroll width bằng viewport. Chrome tải được 14 ảnh gốc. 401 từ `/auth/me` khi là khách là trạng thái mong đợi |
| Chrome CDP, điều hướng | **PASS** cho filter mood, Ranking, mở Now Playing, Lyrics, AI Drawer, Jam cho khách, Chrome Document PiP và các trang Login, Register, Forgot Password. Layout playlist tài khoản và quy trình checkout chưa có kiểm thử browser đầy đủ |
| Chrome CDP, audio | **PASS**. Đã đo tiến độ phát thực trên cả 9 nguồn YouTube đủ điều kiện. Pause/resume, mute/unmute, Next và Previous đều chạy được. Tua tới 50,6 giây bằng thanh tiến độ, Next đổi deck A sang B và tiếp tục phát. Hai IFrame được giữ, chỉ một vùng video khả kiến. Vùng video không đè lên nội dung ở 1366×768 và 390×844. Browser mở PiP thành cửa sổ riêng. Shuffle/Repeat và tham số crossfade đã chạy unit. Chất lượng hòa âm đo bằng tín hiệu audio, phím media hệ điều hành và đồng bộ karaoke trên video dài chưa được xác minh |
| Motion và layout | **PASS**. Vinyl Home quay ở `no-preference`, đứng yên ở `reduce`. Auth có Vinyl và Sound Wave tự chạy và chuyển sang biến thể chuyển động nhẹ khi `reduce`. Tìm lỗi ảnh, runtime/hydration và API trong Network/Console |

## Ảnh chụp

- [Home trước phục hồi, 1366×768](database-regression-screenshots/before-home-1366.png) · [Home sau phục hồi, 1366×768](database-regression-screenshots/after-home-1366.png) · [Home sau phục hồi, 390×844](database-regression-screenshots/after-home-390.png)
- [YouTube desktop](database-regression-screenshots/after-provider-player-1366.png) · [YouTube mobile](database-regression-screenshots/after-provider-player-390.png) · [Now Playing](database-regression-screenshots/after-now-playing-1366.png) · [Karaoke](database-regression-screenshots/after-karaoke-1366.png) · [Bảng xếp hạng](database-regression-screenshots/after-ranking-1366.png)
- [Đăng nhập desktop](database-regression-screenshots/after-login-1366.png) · [Đăng ký mobile](database-regression-screenshots/after-register-390.png) · [Trợ lý AI](database-regression-screenshots/after-ai-1366.png) · [Jam cho khách](database-regression-screenshots/after-jam-guest-1366.png)

## BLOCKED và NOT_TESTED

- **BLOCKED**. Sáu nguồn phát và ảnh bìa nêu trên. Lời bài hát, LRC và Genre cho 15 bài thiếu dữ liệu gốc được xác nhận. UI Karaoke mở, unit kiểm parser/mốc LRC, và `GET /songs/vpop-3/lyrics` trả 404 trong dev.
- **BLOCKED / NOT_TESTED**. Gmail nhận OTP thật, Google OAuth, Gemini live và giao dịch VNPay phía nhà cung cấp. API dev trả `fallback-engine` khi thử AI. Suite kiểm tra OTP qua transport test, AI fallback và VNPay bằng chữ ký test. Hành vi browser nhiều tài khoản trong Jam và trang subscription/settings cần môi trường người dùng thử.
- **NOT_IMPLEMENTED ở baseline**. Source `720d662` và working tree không có Media Session API do ứng dụng điều khiển. Không lấy hành vi phím media của YouTube làm bằng chứng hỗ trợ Media Session của DMPTiFy.
