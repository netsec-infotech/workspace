-- ai_kb_documents.error_message: surface why indexing failed (port addition; Laravel logs only).
ALTER TABLE `ai_kb_documents` ADD COLUMN `error_message` VARCHAR(512) NULL AFTER `source_ref`;

-- lead_activities.user_id -> users (Laravel Leads migration 2026_07_16_000500, nullOnDelete).
CREATE INDEX `lead_activities_user_id_idx` ON `lead_activities`(`user_id`);
ALTER TABLE `lead_activities` ADD CONSTRAINT `lead_activities_user_id_fkey`
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
