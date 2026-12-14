-- AlterTable
ALTER TABLE `playlists` ADD COLUMN `revision` INTEGER NOT NULL DEFAULT 0,
    MODIFY `is_public` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `ai_chat_logs` ADD COLUMN `conversation_id` VARCHAR(64) NULL;

-- CreateTable
CREATE TABLE `artists` (
    `id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(200) NOT NULL,
    `slug` VARCHAR(200) NOT NULL,

    UNIQUE INDEX `artists_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `song_artists` (
    `song_id` VARCHAR(64) NOT NULL,
    `artist_id` VARCHAR(64) NOT NULL,
    `position` INTEGER NOT NULL DEFAULT 0,

    INDEX `song_artists_artist_id_song_id_idx`(`artist_id`, `song_id`),
    PRIMARY KEY (`song_id`, `artist_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `music_sources` (
    `id` VARCHAR(64) NOT NULL,
    `song_id` VARCHAR(64) NOT NULL,
    `provider` VARCHAR(32) NOT NULL,
    `external_id` VARCHAR(191) NOT NULL,
    `url` VARCHAR(500) NOT NULL,
    `lyrics_url` VARCHAR(500) NULL,
    `attribution` VARCHAR(255) NOT NULL,

    INDEX `music_sources_song_id_provider_idx`(`song_id`, `provider`),
    UNIQUE INDEX `music_sources_provider_external_id_key`(`provider`, `external_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `playback_preferences` (
    `user_id` VARCHAR(64) NOT NULL,
    `volume` DOUBLE NOT NULL DEFAULT 0.75,
    `mode` ENUM('NORMAL', 'SHUFFLE', 'REPEAT_ALL', 'REPEAT_ONE') NOT NULL DEFAULT 'NORMAL',
    `crossfade_enabled` BOOLEAN NOT NULL DEFAULT true,
    `crossfade_duration` INTEGER NOT NULL DEFAULT 5,
    `last_song_id` VARCHAR(64) NULL,
    `resume_position` INTEGER NULL,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `playback_preferences_last_song_id_idx`(`last_song_id`),
    PRIMARY KEY (`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `listening_sessions` (
    `id` VARCHAR(64) NOT NULL,
    `request_key` VARCHAR(64) NOT NULL,
    `actor_key` VARCHAR(70) NOT NULL,
    `user_id` VARCHAR(64) NULL,
    `song_id` VARCHAR(64) NOT NULL,
    `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `qualified_at` DATETIME(3) NULL,
    `listened_seconds` INTEGER NULL,

    INDEX `listening_sessions_user_id_qualified_at_id_idx`(`user_id`, `qualified_at`, `id`),
    INDEX `listening_sessions_song_id_qualified_at_idx`(`song_id`, `qualified_at`),
    UNIQUE INDEX `listening_sessions_actor_key_request_key_key`(`actor_key`, `request_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_conversations` (
    `id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NOT NULL,
    `title` VARCHAR(120) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `ai_conversations_user_id_updated_at_id_idx`(`user_id`, `updated_at`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `jam_rooms` (
    `id` VARCHAR(64) NOT NULL,
    `code` VARCHAR(24) NOT NULL,
    `host_id` VARCHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `closed_at` DATETIME(3) NULL,
    `snapshot` JSON NOT NULL,
    `revision` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `jam_rooms_code_key`(`code`),
    INDEX `jam_rooms_host_id_closed_at_idx`(`host_id`, `closed_at`),
    INDEX `jam_rooms_expires_at_idx`(`expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `jam_room_members` (
    `room_id` VARCHAR(64) NOT NULL,
    `user_id` VARCHAR(64) NOT NULL,
    `joined_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `jam_room_members_user_id_room_id_idx`(`user_id`, `room_id`),
    PRIMARY KEY (`room_id`, `user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `ai_chat_logs_conversation_id_created_at_id_idx` ON `ai_chat_logs`(`conversation_id`, `created_at`, `id`);

-- AddForeignKey
ALTER TABLE `ai_chat_logs` ADD CONSTRAINT `ai_chat_logs_conversation_id_fkey` FOREIGN KEY (`conversation_id`) REFERENCES `ai_conversations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `song_artists` ADD CONSTRAINT `song_artists_song_id_fkey` FOREIGN KEY (`song_id`) REFERENCES `songs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `song_artists` ADD CONSTRAINT `song_artists_artist_id_fkey` FOREIGN KEY (`artist_id`) REFERENCES `artists`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `music_sources` ADD CONSTRAINT `music_sources_song_id_fkey` FOREIGN KEY (`song_id`) REFERENCES `songs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `playback_preferences` ADD CONSTRAINT `playback_preferences_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `playback_preferences` ADD CONSTRAINT `playback_preferences_last_song_id_fkey` FOREIGN KEY (`last_song_id`) REFERENCES `songs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `listening_sessions` ADD CONSTRAINT `listening_sessions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `listening_sessions` ADD CONSTRAINT `listening_sessions_song_id_fkey` FOREIGN KEY (`song_id`) REFERENCES `songs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_conversations` ADD CONSTRAINT `ai_conversations_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `jam_rooms` ADD CONSTRAINT `jam_rooms_host_id_fkey` FOREIGN KEY (`host_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `jam_room_members` ADD CONSTRAINT `jam_room_members_room_id_fkey` FOREIGN KEY (`room_id`) REFERENCES `jam_rooms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `jam_room_members` ADD CONSTRAINT `jam_room_members_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Preserve existing turns under an owner-scoped conversation.
INSERT INTO `ai_conversations` (`id`, `user_id`, `title`, `created_at`, `updated_at`)
SELECT SHA2(CONCAT('legacy-ai:', `user_id`), 256), `user_id`, 'Lịch sử trước khi cập nhật',
       MIN(`created_at`), MAX(`created_at`)
FROM `ai_chat_logs`
WHERE `user_id` IS NOT NULL AND `user_id` <> 'user-dat-01'
GROUP BY `user_id`;

UPDATE `ai_chat_logs` AS logs
JOIN `ai_conversations` AS conversations
  ON conversations.`id` = SHA2(CONCAT('legacy-ai:', logs.`user_id`), 256)
SET logs.`conversation_id` = conversations.`id`;

ALTER TABLE `playback_preferences`
  ADD CONSTRAINT `playback_preferences_volume_check` CHECK (`volume` BETWEEN 0 AND 1),
  ADD CONSTRAINT `playback_preferences_crossfade_check` CHECK (`crossfade_duration` BETWEEN 0 AND 12),
  ADD CONSTRAINT `playback_preferences_position_check` CHECK (`resume_position` >= 0);

ALTER TABLE `listening_sessions`
  ADD CONSTRAINT `listening_sessions_qualification_check` CHECK (
    (`qualified_at` IS NULL AND `listened_seconds` IS NULL)
    OR (`qualified_at` IS NOT NULL AND `qualified_at` >= `started_at` AND `listened_seconds` IS NOT NULL AND `listened_seconds` > 0)
  );

