# Khôi phục layout sau tích hợp Chatbox

Thực hiện trên nhánh `demo`, giữ các thay đổi đang có trong working tree. Đối chiếu source hiện tại, Git history, báo cáo UI và kết quả khôi phục danh mục V‑Pop trước đây. Bố cục được sửa theo hành vi đo được trong bản hiện tại. [Báo cáo khôi phục trước đây](../audit/DATABASE_REGRESSION_RECOVERY.md)

## Nguyên nhân và thay đổi

| Phân loại | File và xử lý |
| --- | --- |
| FIX_LAYOUT | `MusicWorkspace.tsx` đặt thông báo lỗi và Main Content thành hai phần tử cùng cấp trong `.app-page`, còn `shell.css` dùng flex mặc định theo hàng. Chuyển trạng thái thư viện vào bên trong `MainContent.tsx` và đặt `.app-page` theo chiều dọc. |
| RESTORE_UI | App Shell vẫn dùng Grid với Sidebar, Workspace, Drawer và Player. Từ 1.280px, Drawer dùng một cột 380–420px. Dưới ngưỡng này, Drawer chồng trong hàng workspace và không đè Player. |
| FIX_FUNCTIONAL_REGRESSION | `BottomPlayer.tsx` từng trả `null` khi `currentSong` trống. Thêm Player idle với control tắt. Khi có bài, UI và audio engine hiện tại vẫn dùng cùng component và store. |
| FIX_FUNCTIONAL_REGRESSION | `useBackendSync.ts`, `api-client.ts`, `MainContent.tsx` và `Sidebar.tsx` phân biệt loading, ready, empty, unavailable và lỗi. Catalog vẫn hiển thị nếu playlist đồng bộ lỗi. Ranking không dùng dữ liệu lượt nghe suy diễn trong AI-only. |
| RESTORE_UI | `AiChatDrawer.tsx`, `panels.css`, `discovery.css` và `player.css` dùng token Liquid Glass cho bubble, nút thao tác, composer, banner và Player idle. Mood wrap ở desktop và scroll bên trong ở mobile. |
| KEEP_AI_IMPLEMENTATION | Client Gemini, model, prompt hệ thống, protocol streaming, session history và guard hiện tại được giữ. Drawer vẫn chỉ phát khi người dùng nhấn nút trên kết quả khớp catalog có nguồn. |
| KEEP_CONFIGURATION | `scripts/dev.mjs` cho phép chọn cổng preview frontend bằng biến tiến trình `DMPTIFY_FE_PORT`. Root `.env` giữ nguyên. |
| NEEDS_REVIEW | Các URL đã được rà soát ở đợt trước. Phát live, lyrics, xếp hạng, đồng bộ tài khoản và kịch bản media theo từng provider nằm ngoài kiểm thử UI cô lập lần này. |

Cấu trúc hiện tại là Shell → Sidebar / Workspace (Header và Main Content) / AI Drawer / Player / Overlay Root. Bên trong Main Content là banner trạng thái, Hero, bộ lọc Mood và các grid. Cuộn dọc của Drawer nằm trong MessageList, Header và Composer là các sibling. Bộ Quick Prompts có thể thu gọn.

### Đo trước và sau

| Viewport | Trước | Sau khi Chatbox mở và thư viện lỗi |
| --- | --- | --- |
| 1920×1080 | Workspace 1.240px. Main 877px, dịch phải 363px do banner. Hero 837px. Player không render. | Main khớp workspace 1.204px. Hero rộng 1.164px, khớp vùng nội dung sau padding. Drawer 420px. Player idle nằm dưới Drawer. |
| 390×844 | Workspace 378px. Main còn 16px do banner chiếm 362px. Hero tràn sang phải. | Main khớp workspace, Hero nằm trong vùng nội dung. Drawer overlay không dồn cột. Không tràn ngang toàn trang. |

[Trước 1920](layout-evidence/before-1920.png) · [Sau 1920](layout-evidence/after-1920.png) · [Trước 390](layout-evidence/before-390.png) · [Sau 390](layout-evidence/after-390.png) · [Sau 1440 với catalog và chat dài](layout-evidence/after-1440-catalog-chat.png)

## Danh mục AI-only

`GET /api/v1/songs` ở AI-only trả metadata của 15 bài V‑Pop từ danh mục sẵn có. Giữ 9 nguồn YouTube theo danh sách đã rà soát trước đó. Sáu bài có nguồn chưa được xác minh hoặc bị chặn chỉ hiển thị metadata. Không sử dụng Audio Test, số lượt phát demo hoặc metadata tự tạo. Search hỗ trợ từ khóa tiếng Việt có hoặc không dấu. Charts, playlist đồng bộ và MySQL readiness tiếp tục phản hồi 503 trong AI-only. Không gọi MySQL và không thay đổi schema.

## Kiểm thử

| Trạng thái | Kết quả |
| --- | --- |
| PASS | FE và BE build, lint, typecheck. FE 41/41 unit, BE 77/77 unit, E2E cô lập 7/7. Sáu ca MySQL bỏ qua theo phạm vi yêu cầu. |
| PASS | Chrome và Edge kiểm tra 1920×1080, 1536×864, 1440×900, 1366×768, 1280×720, 1024×768, 768×1024, 390×844, 360×800. Mỗi kích thước đo cả drawer đóng và mở. |
| PASS | Kích thước CSS tương đương zoom 80%, 100%, 125%, 150%, 200%. Kiểm tra tràn trang, Hero, Drawer và Player bằng computed styles và bounding box. |
| PASS | Kịch bản catalog có dữ liệu, rỗng và thất bại. Player idle và Player có bài được render. Chat fixture kiểm tra Markdown dài, streaming, dừng, thử lại và tạo chat mới, không có lỗi JavaScript chưa bắt. Chrome cũng xác nhận đóng/mở, F5 giữ hội thoại và nút Phát chỉ dùng bài khớp catalog. |
| NOT_TESTED | Zoom bằng menu trình duyệt, phát media thật, PiP/Crossfade live, thao tác copy, đổi theme và đổi tài khoản trong lúc stream. |
| NOT_TESTED | Gemini live trong đợt này. Browser chặn request thật bằng fixture cô lập. Key từng lộ không được dùng để thử lại. |

Chạy bộ kiểm thử layout từ root khi preview đang chạy. Browser cần quyền chạy Chrome hoặc Edge headless.

Nếu cổng mặc định đang bận, dùng cặp cổng preview dưới đây. Bản kiểm tra hiện tại đang chạy theo cấu hình này.

```powershell
$env:DMPTIFY_FE_PORT = '34100'
$env:PORT = '34102'
$env:FRONTEND_URL = 'http://localhost:34100'
$env:NEXT_PUBLIC_API_URL = 'http://localhost:34102/api'
npm.cmd run dev:ai
```

```powershell
node FE/tests/layout-regression.browser.mjs http://localhost:34100 'C:/Program Files/Google/Chrome/Application/chrome.exe'
```
