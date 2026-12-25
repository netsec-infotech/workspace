-- Webhook automation: capture every inbound hit on an automation's public
-- webhook URL so the builder can show what Shopify / WooCommerce / any other
-- platform actually sent, and why a delivery was rejected.
--
-- Rows are pruned with the idempotency table (prune-inbound-webhook-events,
-- weekly, 30-day cutoff), so this stays small without an extra scheduler entry.

CREATE TABLE `automation_webhook_deliveries` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `automation_id` INTEGER NOT NULL,
  `workspace_id` INTEGER NOT NULL,
  `platform` VARCHAR(32) NOT NULL,
  `event` VARCHAR(128) NULL,
  `status` VARCHAR(16) NOT NULL,
  `error` TEXT NULL,
  `payload` JSON NULL,
  `headers` JSON NULL,
  `contact_id` INTEGER NULL,
  `run_id` INTEGER NULL,
  `source_ip` VARCHAR(45) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  INDEX `automation_webhook_deliveries_automation_id_id_idx`(`automation_id`, `id`),
  INDEX `automation_webhook_deliveries_created_at_idx`(`created_at`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `automation_webhook_deliveries`
  ADD CONSTRAINT `automation_webhook_deliveries_automation_id_fkey`
  FOREIGN KEY (`automation_id`) REFERENCES `automations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
