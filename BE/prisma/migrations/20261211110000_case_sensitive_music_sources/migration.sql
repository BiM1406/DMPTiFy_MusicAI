-- External playback IDs (such as YouTube IDs) distinguish uppercase and lowercase.
ALTER TABLE `music_sources`
  MODIFY `external_id` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL;
