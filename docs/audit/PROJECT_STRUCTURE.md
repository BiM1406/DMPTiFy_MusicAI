# Cấu trúc và phạm vi khảo sát

| Khu vực đã kiểm tra | Nội dung và điểm vào |
| --- | --- |
| Root và hướng dẫn | `README.md`, `package.json`, `.gitignore`, `Donetask.md`, báo cáo Layout/Liquid Glass, tài liệu auth/UI và roadmap. Chỉ tìm thấy một `AGENTS.md` trong repository. [FE AGENTS](../../FE/AGENTS.md) |
| FE route và layout | `src/app` gồm root, workspace, CSS shell/tokens/globals và nhóm `(auth)` chứa login, register, verify-email, forgot-password, reset-password. [App](../../FE/src/app) |
| FE giao diện | `components/layout`, `player`, `auth`, `common`, `ai`, `jam`. Các lớp chia theo thành phần và dùng token Liquid Glass. [Components](../../FE/src/components) |
| FE dữ liệu và điều khiển | `hooks` có backend sync, live search, library navigation, PiP, focus, docked panel và ambient. `store` có Audio, Auth, Jam, Theme. `lib` có API client, mock, navigation, motion và YouTube. `types/music.ts` định hình DTO phía client. [Hooks](../../FE/src/hooks) · [Stores](../../FE/src/store) · [Lib](../../FE/src/lib) |
| FE browser assets | `public/audio`, `covers`, `lyrics` chứa các WAV, SVG và LRC mẫu. [Public](../../FE/public) |
| BE bootstrap và lớp HTTP | `src/main.ts`, `app.module.ts`, controller/service gốc, `config/env.config.ts` và `common` cho decorator, guard, pipe, interceptor, filter và envelope. [BE source](../../BE/src) |
| BE modules | `auth`, `users`, `catalog`, `youtube`, `ai-mood`, `jam`, `billing`, `media`, `notifications`, `docs`. [Modules](../../BE/src/modules) |
| Database | `BE/prisma/schema.prisma`, hai `migration.sql`, CLI seed, `src/database` cho adapter và seed, `BE/database` cho SQL init, Compose bên BE. [Prisma](../../BE/prisma) · [Database service](../../BE/src/database) |
| Tests và toolchain | FE ba file `.test.mjs`, BE 16 suite unit và ba suite E2E, plus manifest, lockfile, TypeScript/ESLint/Oxlint/Vitest/Nest/Next config. [FE tests](../../FE/tests) · [BE E2E](../../BE/test) |

## Kiểm kê theo entry point

- HTTP trang `/` và năm route auth. Discover, Charts, Library, Favorites và playlist detail đổi view trong workspace. Hook điều hướng quản lý URL; backend hydration đi qua API client và Zustand. Không tìm thấy frontend route handlers/proxy/middleware hoặc thư mục React Context của ứng dụng.
- HTTP backend có health, docs/OpenAPI, auth, users/me, songs, playlists, AI, Jam, billing và media. Danh sách API theo tính năng nằm trong [Feature Matrix](FEATURE_MATRIX.md).
- Cấu hình deploy hiện diện ở mức script và Compose database. Kiểm kê tracked files không thấy pipeline trong `.github`, Dockerfile hay cấu hình reverse proxy. `node_modules`, `.next`, `dist` và cache TypeScript là dependency hoặc sản phẩm build tại máy.

Các kết luận về giao diện cũ được đối chiếu với [báo cáo layout](../../LAYOUT_FIX_REPORT.md) và [báo cáo Register](../auth/REGISTER_UI_REFINEMENT_REPORT.md). Kết quả browser trong các báo cáo đó là bằng chứng lịch sử.
