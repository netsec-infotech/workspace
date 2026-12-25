-- DropIndex
DROP INDEX `leads_google_place_id_key` ON `leads`;

-- AlterTable
ALTER TABLE `leads` ADD COLUMN `board_position` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `last_activity_at` DATETIME(3) NULL,
    ADD COLUMN `next_follow_up_at` DATETIME(3) NULL,
    ADD COLUMN `score` TINYINT UNSIGNED NULL,
    ADD COLUMN `score_band` ENUM('hot', 'warm', 'cold') NULL,
    ADD COLUMN `score_breakdown` JSON NULL,
    ADD COLUMN `scored_at` DATETIME(3) NULL,
    ADD COLUMN `stage_changed_at` DATETIME(3) NULL,
    ADD COLUMN `stage_id` INTEGER NULL;

-- CreateTable
CREATE TABLE `iyzico_pricing_plans` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `plan_id` INTEGER NOT NULL,
    `billing_cycle` VARCHAR(10) NOT NULL,
    `mode` VARCHAR(10) NOT NULL,
    `fingerprint` VARCHAR(64) NOT NULL,
    `product_reference_code` VARCHAR(191) NOT NULL,
    `pricing_plan_reference_code` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `iyzico_pricing_plans_fingerprint_key`(`fingerprint`),
    INDEX `iyzico_plans_mode_ref_idx`(`mode`, `pricing_plan_reference_code`),
    INDEX `iyzico_pricing_plans_plan_id_idx`(`plan_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `iyzico_checkout_sessions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `token` VARCHAR(191) NOT NULL,
    `user_id` INTEGER NOT NULL,
    `plan_id` INTEGER NOT NULL,
    `billing_cycle` VARCHAR(10) NOT NULL,
    `pricing_plan_reference_code` VARCHAR(191) NOT NULL,
    `checkout_form_content` LONGTEXT NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `consumed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `iyzico_checkout_sessions_token_key`(`token`),
    INDEX `iyzico_checkout_sessions_expires_at_idx`(`expires_at`),
    INDEX `iyzico_checkout_sessions_user_id_idx`(`user_id`),
    INDEX `iyzico_checkout_sessions_plan_id_idx`(`plan_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `lead_pipeline_stages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `name` VARCHAR(128) NOT NULL,
    `color` VARCHAR(32) NOT NULL DEFAULT 'neutral',
    `position` INTEGER NOT NULL DEFAULT 0,
    `is_won` BOOLEAN NOT NULL DEFAULT false,
    `is_lost` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `lead_pipeline_stages_workspace_id_idx`(`workspace_id`),
    INDEX `lead_pipeline_stages_workspace_id_position_idx`(`workspace_id`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `lead_scoring_configs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `weights` JSON NULL,
    `thresholds` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `lead_scoring_configs_workspace_id_key`(`workspace_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `lead_activities` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `lead_id` INTEGER NOT NULL,
    `user_id` INTEGER NULL,
    `type` VARCHAR(32) NOT NULL,
    `body` TEXT NULL,
    `meta` JSON NULL,
    `occurred_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `lead_activities_lead_id_occurred_at_idx`(`lead_id`, `occurred_at`),
    INDEX `lead_activities_workspace_id_occurred_at_idx`(`workspace_id`, `occurred_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `inbox_label_conversation_conversation_id_idx` ON `inbox_label_conversation`(`conversation_id`);

-- CreateIndex
CREATE INDEX `leads_board_idx` ON `leads`(`workspace_id`, `stage_id`, `board_position`);

-- CreateIndex
CREATE INDEX `leads_workspace_id_score_band_idx` ON `leads`(`workspace_id`, `score_band`);

-- CreateIndex
CREATE INDEX `leads_workspace_id_next_follow_up_at_idx` ON `leads`(`workspace_id`, `next_follow_up_at`);

-- CreateIndex
CREATE UNIQUE INDEX `leads_workspace_id_google_place_id_key` ON `leads`(`workspace_id`, `google_place_id`);

-- AddForeignKey
ALTER TABLE `iyzico_pricing_plans` ADD CONSTRAINT `iyzico_pricing_plans_plan_id_fkey` FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `iyzico_checkout_sessions` ADD CONSTRAINT `iyzico_checkout_sessions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `iyzico_checkout_sessions` ADD CONSTRAINT `iyzico_checkout_sessions_plan_id_fkey` FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inbox_label_conversation` ADD CONSTRAINT `inbox_label_conversation_conversation_id_fkey` FOREIGN KEY (`conversation_id`) REFERENCES `conversations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `leads` ADD CONSTRAINT `leads_stage_id_fkey` FOREIGN KEY (`stage_id`) REFERENCES `lead_pipeline_stages`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `lead_activities` ADD CONSTRAINT `lead_activities_lead_id_fkey` FOREIGN KEY (`lead_id`) REFERENCES `leads`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

