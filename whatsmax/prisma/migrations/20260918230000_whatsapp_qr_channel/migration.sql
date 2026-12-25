-- WhatsApp QR (Baileys) channel: enum values, session/auth-state storage,
-- number verification, and the campaign "send from" pointer.
--
-- Hand-written rather than generated. Prisma's MySQL enum diff likes to
-- drop-and-recreate the column; these MODIFY statements append the new value
-- in place. Appending at the END of the value list matters: MySQL stores enums
-- by ordinal, so inserting mid-list silently rewrites every existing row.

-- ── Enum extensions ─────────────────────────────────────────────────────────
ALTER TABLE `channel_accounts`
  MODIFY `channel` ENUM('whatsapp','instagram','messenger','sms','email','whatsapp_qr') NOT NULL;

ALTER TABLE `campaigns`
  MODIFY `channel` ENUM('whatsapp','sms','email','whatsapp_qr') NOT NULL;

-- ── Campaign "send from" for account-identified channels ────────────────────
-- Deliberately NOT reusing whatsapp_phone_number_id: QR accounts have no Meta
-- phone_number_id, and overloading that column would break the
-- CloudApi.forPhoneNumber lookups that the Cloud API path depends on.
ALTER TABLE `campaigns`
  ADD COLUMN `channel_account_id` INT NULL,
  ADD INDEX `campaigns_channel_account_id_idx`(`channel_account_id`);

-- ── Contact verification projection ─────────────────────────────────────────
-- Nullable with no default, so these are instant metadata-only ADD COLUMNs on
-- MySQL 8 even on a large contacts table. NULL means "never checked" and must
-- stay distinguishable from FALSE ("checked, not on WhatsApp").
ALTER TABLE `contacts`
  ADD COLUMN `has_whatsapp` TINYINT(1) NULL,
  ADD COLUMN `whatsapp_checked_at` DATETIME(3) NULL,
  ADD COLUMN `whatsapp_jid` VARCHAR(64) NULL,
  ADD INDEX `contacts_workspace_id_has_whatsapp_idx`(`workspace_id`, `has_whatsapp`);

-- ── Baileys session state ───────────────────────────────────────────────────
CREATE TABLE `whatsapp_qr_sessions` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `workspace_id` INTEGER NOT NULL,
  `channel_account_id` INTEGER NOT NULL,
  `status` VARCHAR(24) NOT NULL DEFAULT 'closed',
  `qr` TEXT NULL,
  `qr_expires_at` DATETIME(3) NULL,
  `qr_attempts` INTEGER NOT NULL DEFAULT 0,
  `pairing_phone` VARCHAR(20) NULL,
  `pairing_code` VARCHAR(16) NULL,
  `creds_enc` MEDIUMTEXT NULL,
  `wa_jid` VARCHAR(64) NULL,
  `wa_lid` VARCHAR(64) NULL,
  `phone_e164` VARCHAR(20) NULL,
  `push_name` VARCHAR(128) NULL,
  `platform` VARCHAR(32) NULL,
  `device_json` JSON NULL,
  `connected_at` DATETIME(3) NULL,
  `last_seen_at` DATETIME(3) NULL,
  `disconnect_reason` VARCHAR(64) NULL,
  `last_error` TEXT NULL,
  `consented_at` DATETIME(3) NULL,
  `consented_by` INTEGER NULL,
  `pacing_json` JSON NULL,
  `owner_id` VARCHAR(64) NULL,
  `owner_seen_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  UNIQUE INDEX `whatsapp_qr_sessions_channel_account_id_key`(`channel_account_id`),
  INDEX `whatsapp_qr_sessions_workspace_id_idx`(`workspace_id`),
  INDEX `whatsapp_qr_sessions_status_idx`(`status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Signal protocol keys. key_id is capped at 191 chars so the composite unique
-- fits MySQL's 3072-byte index limit under utf8mb4.
CREATE TABLE `whatsapp_qr_auth_keys` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `session_id` INTEGER NOT NULL,
  `key_type` VARCHAR(40) NOT NULL,
  `key_id` VARCHAR(191) NOT NULL,
  `value_enc` MEDIUMTEXT NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,

  UNIQUE INDEX `whatsapp_qr_auth_keys_session_id_key_type_key_id_key`(`session_id`, `key_type`, `key_id`),
  INDEX `whatsapp_qr_auth_keys_session_id_key_type_idx`(`session_id`, `key_type`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `whatsapp_qr_auth_keys`
  ADD CONSTRAINT `whatsapp_qr_auth_keys_session_id_fkey`
  FOREIGN KEY (`session_id`) REFERENCES `whatsapp_qr_sessions`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;

-- ── Number verification ─────────────────────────────────────────────────────
CREATE TABLE `whatsapp_number_check_batches` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `uuid` CHAR(36) NOT NULL,
  `workspace_id` INTEGER NOT NULL,
  `channel_account_id` INTEGER NULL,
  `source` VARCHAR(16) NOT NULL,
  `source_ref` VARCHAR(191) NULL,
  `status` VARCHAR(16) NOT NULL DEFAULT 'queued',
  `total` INTEGER NOT NULL DEFAULT 0,
  `processed` INTEGER NOT NULL DEFAULT 0,
  `valid_count` INTEGER NOT NULL DEFAULT 0,
  `invalid_count` INTEGER NOT NULL DEFAULT 0,
  `skipped_count` INTEGER NOT NULL DEFAULT 0,
  `error` TEXT NULL,
  `created_by` INTEGER NULL,
  `started_at` DATETIME(3) NULL,
  `finished_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  UNIQUE INDEX `whatsapp_number_check_batches_uuid_key`(`uuid`),
  INDEX `whatsapp_number_check_batches_workspace_id_created_at_idx`(`workspace_id`, `created_at`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `whatsapp_number_checks` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `workspace_id` INTEGER NOT NULL,
  `batch_id` INTEGER NULL,
  `phone_e164` VARCHAR(20) NOT NULL,
  `result` VARCHAR(16) NOT NULL DEFAULT 'unknown',
  `wa_jid` VARCHAR(64) NULL,
  `business` BOOLEAN NOT NULL DEFAULT false,
  `contact_id` INTEGER NULL,
  `lead_id` INTEGER NULL,
  `checked_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  UNIQUE INDEX `whatsapp_number_checks_workspace_id_phone_e164_key`(`workspace_id`, `phone_e164`),
  INDEX `whatsapp_number_checks_workspace_id_result_idx`(`workspace_id`, `result`),
  INDEX `whatsapp_number_checks_batch_id_idx`(`batch_id`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `whatsapp_number_checks`
  ADD CONSTRAINT `whatsapp_number_checks_batch_id_fkey`
  FOREIGN KEY (`batch_id`) REFERENCES `whatsapp_number_check_batches`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
