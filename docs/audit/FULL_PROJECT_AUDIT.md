# DMPTiFy — báo cáo audit Phase 0 và Phase 1

Ngày 11/12/2026 tại `D:\CS445\DMPTiFy_MusicAI`, nhánh `demo`, commit `720d662`. Working tree sạch trước audit. Mục tiêu là xác định kiến trúc đang chạy, tính năng và khiếm khuyết theo source, dữ liệu đang lưu và mức độ kiểm chứng trước khi thiết kế database.

## Phase 0 — Repository Discovery

- Đã kiểm tra `FE/AGENTS.md`, các README, báo cáo và roadmap repo, manifest/lockfile, cấu hình test/build, schema, SQL/migration, mẫu biến môi trường, entry points, Docker và deploy. Chỉ tìm thấy một AGENTS trong repo. Danh sách skill hiện có được rà soát, và audit repo bằng CLI cùng các file Markdown yêu cầu không cần skill chuyên biệt. [Phạm vi file](PROJECT_STRUCTURE.md)
- Kiến trúc thực là Next.js/React/Zustand, NestJS/Express REST, Prisma/MySQL, Jam SSE, native audio và YouTube IFrame. README gốc mô tả engine khác với cấu hình source. Có Compose chạy DB nhưng không thấy Dockerfile hoặc workflow CI/CD được track. [Overview](PROJECT_OVERVIEW.md) · [Stack](TECH_STACK.md)
- Đã tạo ba file discovery trong `docs/audit`. MySQL80 chạy trên máy, Docker daemon không truy cập được. Kết nối MySQL trước audit từng fallback sang RAM vì lỗi xác thực; không tái boot backend trong audit vì startup có side effect ghi DB. Theo yêu cầu thực hiện Phase 0 và Phase 1 trong cùng lượt, các kiểm thử dưới đây dùng môi trường cô lập theo phạm vi test.

## Phase 1 — Full Project Audit

Đã đối chiếu routes, guard và DTO, dịch vụ auth/OTP/Google, catalog/library/YouTube/lyrics, player/crossfade/PiP, AI, Jam, billing/media/notifications, theme và layout. Ma trận ghi nguồn, luồng, trạng thái, mức độ và test theo chức năng. [Feature Matrix](FEATURE_MATRIX.md) · [Data Source Audit](DATA_SOURCE_AUDIT.md)

| Ưu tiên | Kết luận |
| --- | --- |
| P0 | Nhánh cấu hình thiếu của VNPay có thể dùng khóa mặc định cho chữ ký callback. Đây là điểm chặn phát hành billing, được xác nhận qua source |
| P1 | Jam chưa kiểm quyền host/member phía server. Khách dùng dữ liệu demo chung cho AI/like/playlist. Playlist tạo qua API mặc định public. Logout thiếu revoke riêng và có rủi ro dữ liệu thư viện cũ khi refresh thất bại |
| P1 | Compose có bootstrap SQL chứa DROP TABLE, thiếu auth mới. Startup có thể ghi seed và báo health OK khi chạy RAM. Play count chỉ là counter công khai, thiếu dữ liệu xác nhận lượt nghe |
| P2 | ESLint frontend lỗi ở Popover và PiP. Typecheck toàn BE lỗi ở hai import type Supertest. Catalog paginate sau khi tải dữ liệu, chưa chống mất cập nhật playlist/like theo yêu cầu đồng thời |

[Báo cáo lỗi và điều kiện đóng](BUG_REPORT.md) · [Rà soát bảo mật](SECURITY_AUDIT.md)

## Baseline ngày 11/12/2026

Các lệnh dùng dependency đã cài. `npm.cmd` chạy trong PowerShell. Đường lệnh typecheck được chạy từ thư mục FE hoặc BE tương ứng. Không chạy Prisma generate hoặc migrate, seed, Docker Compose hay reset DB thật. Suite E2E được chạy với `DB_MODE=memory`, không cấp `AUTH_TEST_DATABASE_URL`.

| Kiểm tra | Lệnh hoặc phạm vi | Kết quả và bằng chứng |
| --- | --- | --- |
| Typecheck FE | `node node_modules/typescript/bin/tsc --noEmit --incremental false` | **PASS**, exit 0 |
| Typecheck BE build scope | `node node_modules/typescript/bin/tsc -p tsconfig.build.json --noEmit --incremental false` | **PASS**, exit 0 |
| Typecheck toàn BE | `node node_modules/typescript/bin/tsc --noEmit --incremental false` | **FAIL**, exit 1, TS2307 `supertest/types` ở `app.e2e-spec.ts:5` và `cs445-pillars.e2e-spec.ts:5` |
| Lint FE | `npm.cmd run lint:fe` | **FAIL**, exit 1, 2 lỗi, 0 warning. `Popover.tsx:93` dùng refs trong render theo rule và `useTabVisibility.ts:103` thay đổi giá trị bắt nguồn từ state theo rule |
| Lint BE | `npm.cmd run lint:be` | **PASS**, exit 0 |
| Unit FE | `npm.cmd run test:fe` | **PASS**, 40/40. Bao gồm validation và challenge, auth API mock, mode độc quyền, queue, theme, cài đặt crossfade và YouTube mocks |
| Unit BE | `npm.cmd run test:be` | **PASS**, 66/66, 16 suite. Có warning Vitest về plugin paths và nhánh timeout iTunes |
| E2E BE cô lập | `npm.cmd --prefix BE run test:e2e` | **PASS**, 7 test trên 2 suite. Health, catalog, auth/RBAC, AI fallback, VNPay/IPN giả lập, docs/headers. Một suite MySQL bị skip |
| E2E MySQL | `BE/test/auth-mysql.e2e-spec.ts` | **BLOCKED**, 1 test skipped. Cần DB cô lập đã migrate và được phép ghi; bài test cover đăng ký/xác minh song song và revoke JWT sau reset |
| Prisma validate | `npm.cmd --prefix BE run prisma:validate` với URL placeholder trong process | **PASS**, schema valid; lệnh validate chỉ đọc cấu hình/schema, không kết nối DB |
| Build FE | `npm.cmd run build:fe` | **PASS**, Next.js 16.4.3 tạo `/` và đủ năm route xác thực tĩnh |
| Build BE | `npm.cmd run build:be` | **PASS**, exit 0 |
| Gmail OTP, Google, Gemini, YouTube/LRCLIB và dịch vụ ngoài | Môi trường audit local, test fixtures/mocks/fallback | **BLOCKED** cho tích hợp thật do chưa có môi trường/credential kiểm thử đã xác nhận. Không phát mail, yêu cầu thanh toán hay upload để chứng minh |
| Trình duyệt, audio thực, accessibility và Jam nhiều máy | Chrome/Edge, desktop/tablet/mobile, screen reader, playback/PiP và SSE | **NOT_TESTED** trong lượt này. Ảnh và số đo của lượt trước là bằng chứng lịch sử. [Register report](../auth/REGISTER_UI_REFINEMENT_REPORT.md) · [Layout report](../../LAYOUT_FIX_REPORT.md) |
| Migration fresh/upgrade, tải DB, backup/restore, đối chiếu CVE | Ngoài baseline cô lập của Phase 1 | **NOT_TESTED**. Cần môi trường và phạm vi của các phase tương ứng |

## Kế hoạch database để nghiệm thu

Giữ MySQL và Prisma. Bắt đầu Phase 2 từ các bảng hiện có và các quyết định thực sự ảnh hưởng dữ liệu. Cần chốt quyền khách, account và host, trạng thái phiên, playlist visibility, điều kiện tính lượt nghe, quyền dùng metadata/audio/lyrics và retention AI/OTP. Dùng bằng chứng truy vấn và policy để quyết định quan hệ Song–Artist, nhiều nguồn phát, event nghe và playback preference. Giữ queue đang chạy, focus, popup và tick playback ở client hoặc realtime.

Phase 3 cần so schema đang triển khai với hai migration bằng truy cập chỉ đọc hoặc bản sao được duyệt, rồi thiết kế nâng cấp có backfill, kiểm count/constraint, rehearsal fresh + upgrade và backup/restore. Prisma là ứng viên duy nhất cho luồng migration. Tách seed khỏi startup và DDL khỏi tài khoản runtime. Không nhập dữ liệu thật trước khi xác nhận quyền và thiết kế.

## Bàn giao và điều kiện chuyển giai đoạn

Chín tệp Markdown được tạo trong `docs/audit`. Không chỉnh sửa source nghiệp vụ, file cấu hình theo dõi, secret, schema hoặc DB. Build có thể cập nhật thư mục sinh tự động dùng local. Không cài dependency, chuyển nhánh, commit hoặc push. Các mục còn thiếu bằng chứng được giữ ở trạng thái BLOCKED hoặc NOT_TESTED. Phase 2 cần phê duyệt audit này. [Nợ kỹ thuật và thứ tự thiết kế](TECHNICAL_DEBT.md)
