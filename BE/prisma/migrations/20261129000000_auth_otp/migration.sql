ALTER TABLE `users`
  ADD COLUMN `email_verified_at` DATETIME(3) NULL,
  ADD COLUMN `status` ENUM('ACTIVE', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN `session_version` INTEGER NOT NULL DEFAULT 0;

CREATE TABLE `auth_otp_challenges` (
  `id` VARCHAR(64) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `purpose` ENUM('REGISTER', 'RESET_PASSWORD') NOT NULL,
  `user_id` VARCHAR(64) NULL,
  `session_version` INTEGER NULL,
  `full_name` VARCHAR(120) NULL,
  `password_hash` VARCHAR(255) NULL,
  `digest` CHAR(64) NOT NULL,
  `expires_at` DATETIME(3) NOT NULL,
  `sent_at` DATETIME(3) NOT NULL,
  `window_start` DATETIME(3) NOT NULL,
  `sends` INTEGER NOT NULL,
  `attempts` INTEGER NOT NULL DEFAULT 0,
  `consumed_at` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `auth_otp_challenges_email_purpose_key` (`email`, `purpose`),
  INDEX `auth_otp_challenges_expires_at_idx` (`expires_at`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
