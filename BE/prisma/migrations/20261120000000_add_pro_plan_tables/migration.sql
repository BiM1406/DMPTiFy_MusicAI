-- DMPTiFy Music AI - Add Pro Plan Subscription & Preferences (3NF MySQL 8)

CREATE TABLE `subscription_plans` (
    `code` VARCHAR(48) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `description` TEXT NOT NULL,
    `price_vnd` INTEGER NOT NULL,
    `duration_days` INTEGER NOT NULL,
    `savings_percent` INTEGER NOT NULL DEFAULT 0,
    `badge_text` VARCHAR(64) NULL,
    `features` JSON NOT NULL,
    `is_recommended` BOOLEAN NOT NULL DEFAULT false,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `payment_transactions`
    ADD COLUMN `plan_code` VARCHAR(48) NULL,
    ADD COLUMN `duration_days` INTEGER NOT NULL DEFAULT 30,
    ADD INDEX `idx_payment_txns_plan_code`(`plan_code`),
    ADD CONSTRAINT `payment_transactions_plan_code_fkey`
        FOREIGN KEY (`plan_code`) REFERENCES `subscription_plans`(`code`)
        ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE `user_subscriptions` (
    `id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NOT NULL,
    `plan_code` VARCHAR(48) NOT NULL,
    `payment_txn_id` VARCHAR(64) NULL,
    `status` ENUM('ACTIVE', 'EXPIRED', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE',
    `starts_at` DATETIME(3) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `auto_renew` BOOLEAN NOT NULL DEFAULT false,
    `cancelled_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `user_subscriptions_payment_txn_id_key`(`payment_txn_id`),
    INDEX `idx_user_subs_user_status`(`user_id`, `status`),
    INDEX `idx_user_subs_expires_at`(`expires_at`),
    PRIMARY KEY (`id`),
    CONSTRAINT `user_subscriptions_user_id_fkey`
        FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `user_subscriptions_plan_code_fkey`
        FOREIGN KEY (`plan_code`) REFERENCES `subscription_plans`(`code`)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `user_subscriptions_payment_txn_id_fkey`
        FOREIGN KEY (`payment_txn_id`) REFERENCES `payment_transactions`(`id`)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `user_pro_preferences` (
    `user_id` VARCHAR(64) NOT NULL,
    `transition_style` ENUM('CINEMATIC_DISSOLVE', 'COVER_FLOW_3D', 'SOFT_FADE') NOT NULL DEFAULT 'CINEMATIC_DISSOLVE',
    `show_mv_background` BOOLEAN NOT NULL DEFAULT true,
    `show_edge_light` BOOLEAN NOT NULL DEFAULT true,
    `show_lyrics` BOOLEAN NOT NULL DEFAULT true,
    `show_clock` BOOLEAN NOT NULL DEFAULT true,
    `show_continue_rail` BOOLEAN NOT NULL DEFAULT true,
    `show_cover_card` BOOLEAN NOT NULL DEFAULT true,
    `low_power_mode` BOOLEAN NOT NULL DEFAULT false,
    `mv_blur` INTEGER NOT NULL DEFAULT 4,
    `mv_dim` INTEGER NOT NULL DEFAULT 45,
    `edge_intensity` INTEGER NOT NULL DEFAULT 75,
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`user_id`),
    CONSTRAINT `user_pro_preferences_user_id_fkey`
        FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO `subscription_plans` (`code`, `name`, `description`, `price_vnd`, `duration_days`, `savings_percent`, `badge_text`, `features`, `is_recommended`, `is_active`, `sort_order`)
VALUES
  (
    'pro-monthly',
    'DMPTiFy Pro · 1 Tháng',
    'Trải nghiệm sân khấu điện ảnh Pro Stage, MV nền trực tiếp và ánh sáng viền theo nhịp BPM trong 30 ngày.',
    49000,
    30,
    0,
    NULL,
    JSON_ARRAY('Sân khấu toàn màn hình Pro Stage', 'MV YouTube phát trực tiếp làm nền', 'Ánh sáng viền 4 cạnh đập theo BPM', 'Lời bài hát trồi dòng Rising Lyrics', 'Đồng bộ cấu hình Pro theo tài khoản'),
    false,
    true,
    1
  ),
  (
    'pro-quarterly',
    'DMPTiFy Pro · 3 Tháng',
    'Gói 90 ngày tối ưu cho học tập và nghe nhạc hằng ngày với đầy đủ hiệu ứng chuyển bài Cover Flow 3D.',
    129000,
    90,
    12,
    'Phổ biến nhất',
    JSON_ARRAY('Toàn bộ quyền lợi Pro Stage trong 90 ngày', 'Tiết kiệm 12% so với gia hạn từng tháng', 'Tùy biến không giới hạn lớp kính nổi & Blur/Dim', 'Ưu tiên trải nghiệm các chủ đề chuyển cảnh mới'),
    true,
    true,
    2
  ),
  (
    'pro-yearly',
    'DMPTiFy Pro · 1 Năm',
    'Đồng hành trọn vẹn 365 ngày với không gian âm nhạc điện ảnh và toàn bộ nâng cấp Pro tương lai.',
    499000,
    365,
    15,
    'Tiết kiệm nhất',
    JSON_ARRAY('Toàn bộ quyền lợi Pro Stage suốt 365 ngày', 'Tiết kiệm 15% chi phí cả năm', 'Đồng bộ tùy biến sân khấu trên mọi thiết bị', 'Huy hiệu VIP Pro và quyền truy cập sớm tính năng mới'),
    false,
    true,
    3
  );
