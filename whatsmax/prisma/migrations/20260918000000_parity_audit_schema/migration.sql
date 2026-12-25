-- Parity audit 2026-09-18: schema pieces present in the Laravel app but missing here.

-- users.avatar (Laravel 2026_06_29_120000_add_avatar_to_users_table)
ALTER TABLE `users` ADD COLUMN `avatar` VARCHAR(255) NULL AFTER `email`;

-- contacts.avatar VARCHAR(512) -> TEXT (Laravel 2026_09_12_000100): Meta CDN URLs run 600-900 chars.
ALTER TABLE `contacts` MODIFY `avatar` TEXT NULL;

-- sms_provider_configs.provider: five global providers + msg91 (Laravel 2026_07_12_000001, 2026_08_10_000001)
ALTER TABLE `sms_provider_configs` MODIFY `provider` ENUM(
  'twilio','nexmo','messagebird','plivo','telnyx','infobip','clicksend',
  'smsbd','reve','bulksmsbd','sms_dot_bd','mimsms','fast2sms','msg91','amazon_sns'
) NOT NULL;

-- ecommerce_products.last_seen_at (Laravel 2026_07_16_000100): lets a completed sync prune vanished products.
ALTER TABLE `ecommerce_products` ADD COLUMN `last_seen_at` DATETIME(3) NULL AFTER `raw`;
CREATE INDEX `ecommerce_products_store_id_last_seen_at_idx` ON `ecommerce_products`(`store_id`, `last_seen_at`);

-- conversation_activities (Laravel Inbox 2026_08_10_000100)
CREATE TABLE `conversation_activities` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `workspace_id` INTEGER NOT NULL,
  `conversation_id` INTEGER NOT NULL,
  `type` VARCHAR(32) NOT NULL,
  `user_id` INTEGER NULL,
  `meta` JSON NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  INDEX `conversation_activities_conversation_id_created_at_idx`(`conversation_id`, `created_at`),
  INDEX `conversation_activities_workspace_id_idx`(`workspace_id`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `conversation_activities` ADD CONSTRAINT `conversation_activities_conversation_id_fkey`
  FOREIGN KEY (`conversation_id`) REFERENCES `conversations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
