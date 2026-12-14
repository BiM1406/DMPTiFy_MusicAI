# Công nghệ và cấu hình

Các phiên bản package dưới đây lấy từ lockfile. Runtime là phiên bản quan sát được trên máy audit.

| Khu vực | Công nghệ đang dùng | Bằng chứng |
| --- | --- | --- |
| Runtime và package manager | Node.js 24.19.0, npm 11.17.0. Hai cây dependency và lockfile riêng. Root có script điều phối | [Root scripts](../../package.json) · [FE lock](../../FE/package-lock.json) · [BE lock](../../BE/package-lock.json) |
| Frontend | Next.js 16.4.3 App Router, Turbopack, React 19.3.0, Zustand 5.0.16, Tailwind CSS 4.3.3, TypeScript 5.9.3, Lucide | [FE manifest](../../FE/package.json) · [Next config](../../FE/next.config.ts) |
| Backend | NestJS 12.2.0, Express adapter 12.2.0, RxJS, TypeScript 6.0.3, ESM | [BE manifest](../../BE/package.json) · [Bootstrap](../../BE/src/main.ts) |
| Database | MySQL provider, Prisma Client và CLI 6.19.3. Compose dùng MySQL 8.4, máy local có service MySQL80. Hai Prisma migration và một SQL bootstrap đời đầu | [Schema](../../BE/prisma/schema.prisma) · [Init](../../BE/prisma/migrations/20261118000000_init_mysql_3nf/migration.sql) · [OTP](../../BE/prisma/migrations/20261129000000_auth_otp/migration.sql) |
| Auth | JWT Bearer HS256 và tra user, role, status, sessionVersion phía server. Scrypt, OTP HMAC trong MySQL, SMTP/Nodemailer 10.6.1, Google Identity ID token | [Auth module](../../BE/src/modules/auth/auth.module.ts) · [JWT guard](../../BE/src/modules/auth/guards/jwt-auth.guard.ts) · [OTP](../../BE/src/modules/auth/otp.service.ts) |
| Audio | Zustand điều phối queue và transport, một HTML audio cho native, hai YouTube IFrame deck. LRC và Picture-in-Picture mức document | [Store](../../FE/src/store/useAudioStore.ts) · [Player](../../FE/src/components/player/BottomPlayer.tsx) · [PiP](../../FE/src/hooks/useTabVisibility.ts) |
| AI và integrations | Gemini REST function calling với model cấu hình, fallback luật cục bộ, YouTube Data/IFrame, iTunes, LRCLIB/lyrics.ovh, Cloudinary, VNPay, SMTP, Resend | [Gemini](../../BE/src/modules/ai-mood/gemini.client.ts) · [Module registry](../../BE/src/app.module.ts) |
| Realtime | HTTP action, Nest SSE và RxJS Subject, FE EventSource. Không thấy server WebSocket hoặc Redis | [Jam service](../../BE/src/modules/jam/jam.service.ts) · [Jam store](../../FE/src/store/useJamStore.ts) |
| Kiểm thử và lint | FE Node test runner với mock và ESLint 9.39.5. BE Vitest 4.1.12, Supertest và Oxlint 1.89.0 | [FE scripts](../../FE/package.json) · [Vitest](../../BE/vitest.config.ts) · [E2E config](../../BE/vitest.config.e2e.ts) |
| Docker và deploy | Compose DB có named volume, healthcheck, cổng host và init SQL. Next/Nest có script build/start, BE khai báo deploy qua Nest CLI. Không thấy Dockerfile, manifest deploy hay workflow CI/CD được track | [Compose](../../BE/docker-compose.mysql.yml) · [BE README](../../BE/README.md) · [BE scripts](../../BE/package.json) |

## Biến môi trường

| Nhóm | Tên cấu hình và vai trò |
| --- | --- |
| Backend HTTP | `PORT`, `NODE_ENV`, `FRONTEND_URL` |
| Backend database | `DB_MODE` nhận `auto`, `mysql`, `memory`. `DATABASE_URL` dùng MySQL |
| Backend auth | `JWT_SECRET`, `JWT_EXPIRES_IN_SECONDS`, `GOOGLE_CLIENT_ID`, `OTP_SECRET`, `OTP_EXPIRES_SECONDS`, `OTP_RESEND_COOLDOWN_SECONDS`, `OTP_MAX_ATTEMPTS`, `OTP_MAX_SENDS_PER_HOUR`. `OTP_LENGTH` có trong mẫu nhưng source dùng sáu chữ số cố định |
| Email auth | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_NAME`, `SMTP_FROM_EMAIL` |
| Catalog và AI | `YOUTUBE_API_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL` |
| Hóa đơn, thanh toán, media | `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_URL`, `VNPAY_RETURN_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| Frontend công khai | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID` |
| Kiểm thử riêng | `AUTH_TEST_DATABASE_URL` chỉ dành cho suite MySQL cô lập |

Chỉ liệt kê tên biến. Thông tin kiểm tra đến từ mẫu, loader và nơi sử dụng. [Mẫu BE](../../BE/.env.example) · [Loader](../../BE/src/config/env.config.ts) · [Mail](../../BE/src/modules/auth/auth-mail.service.ts) · [FE client](../../FE/src/lib/api-client.ts) · [MySQL suite](../../BE/test/auth-mysql.e2e-spec.ts)
