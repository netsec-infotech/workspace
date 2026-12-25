-- CreateTable
CREATE TABLE `admin_users` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `password` VARCHAR(255) NOT NULL,
    `two_factor_secret` TEXT NULL,
    `two_factor_recovery_codes` TEXT NULL,
    `two_factor_confirmed_at` DATETIME(3) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    `remember_token` VARCHAR(100) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `admin_users_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `roles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NOT NULL,
    `key` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `is_system` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `roles_key_key`(`key`),
    INDEX `roles_key_idx`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `permissions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `key` VARCHAR(255) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `category` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `permissions_key_key`(`key`),
    INDEX `permissions_category_idx`(`category`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `role_permission` (
    `role_id` INTEGER NOT NULL,
    `permission_id` INTEGER NOT NULL,

    INDEX `role_permission_permission_id_idx`(`permission_id`),
    PRIMARY KEY (`role_id`, `permission_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `admin_role` (
    `admin_user_id` INTEGER NOT NULL,
    `role_id` INTEGER NOT NULL,

    INDEX `admin_role_role_id_idx`(`role_id`),
    PRIMARY KEY (`admin_user_id`, `role_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `clients` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NOT NULL,
    `logo_path` VARCHAR(255) NULL,
    `logo_disk` VARCHAR(255) NULL DEFAULT 'public',
    `primary_color` VARCHAR(7) NULL,
    `custom_domain` VARCHAR(255) NULL,
    `tagline` VARCHAR(255) NULL,
    `support_email` VARCHAR(255) NULL,
    `email` VARCHAR(255) NULL,
    `phone` VARCHAR(64) NULL,
    `address` TEXT NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'active',
    `base_currency` VARCHAR(10) NOT NULL DEFAULT 'USD',
    `currency_symbol` VARCHAR(16) NOT NULL DEFAULT '$',
    `currency_position` VARCHAR(32) NOT NULL DEFAULT 'before',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `clients_email_idx`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `client_settings` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `client_id` INTEGER NOT NULL,
    `key` VARCHAR(255) NOT NULL,
    `value` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `client_settings_client_id_key_key`(`client_id`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `workspaces` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `owner_id` INTEGER NULL,
    `client_id` INTEGER NULL,
    `name` VARCHAR(255) NOT NULL,
    `default_locale` VARCHAR(10) NOT NULL DEFAULT 'en',
    `currency_code` VARCHAR(10) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `workspaces_client_id_idx`(`client_id`),
    INDEX `workspaces_owner_id_idx`(`owner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `workspace_user` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `user_id` INTEGER NOT NULL,
    `role` VARCHAR(32) NOT NULL DEFAULT 'member',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `workspace_user_user_id_idx`(`user_id`),
    UNIQUE INDEX `workspace_user_workspace_id_user_id_key`(`workspace_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `client_id` INTEGER NULL,
    `workspace_id` INTEGER NULL,
    `name` VARCHAR(255) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `role` VARCHAR(32) NOT NULL DEFAULT 'client',
    `status` VARCHAR(32) NOT NULL DEFAULT 'active',
    `client_role` VARCHAR(32) NULL,
    `email_verified_at` DATETIME(3) NULL,
    `password` VARCHAR(255) NOT NULL,
    `two_factor_secret` TEXT NULL,
    `two_factor_recovery_codes` TEXT NULL,
    `two_factor_confirmed_at` DATETIME(3) NULL,
    `locale` VARCHAR(10) NULL,
    `display_currency` VARCHAR(10) NULL,
    `theme` ENUM('dark', 'light') NOT NULL DEFAULT 'light',
    `timezone` VARCHAR(64) NULL DEFAULT 'UTC',
    `remember_token` VARCHAR(100) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    INDEX `users_client_id_idx`(`client_id`),
    INDEX `users_workspace_id_idx`(`workspace_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `invitations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `client_id` INTEGER NULL,
    `email` VARCHAR(255) NOT NULL,
    `role` VARCHAR(255) NULL,
    `client_role` VARCHAR(255) NULL,
    `token` VARCHAR(64) NOT NULL,
    `invited_by` INTEGER NULL,
    `accepted_at` DATETIME(3) NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `invitations_token_key`(`token`),
    INDEX `invitations_client_id_idx`(`client_id`),
    INDEX `invitations_email_client_id_idx`(`email`, `client_id`),
    INDEX `invitations_invited_by_idx`(`invited_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `magic_links` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(255) NOT NULL,
    `token` VARCHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `used_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `magic_links_token_key`(`token`),
    INDEX `magic_links_token_idx`(`token`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `password_reset_tokens` (
    `email` VARCHAR(255) NOT NULL,
    `token` VARCHAR(255) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`email`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `personal_access_tokens` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `tokenable_type` VARCHAR(255) NOT NULL,
    `tokenable_id` INTEGER NOT NULL,
    `name` TEXT NOT NULL,
    `token` VARCHAR(64) NOT NULL,
    `abilities` TEXT NULL,
    `last_used_at` DATETIME(3) NULL,
    `expires_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `personal_access_tokens_token_key`(`token`),
    INDEX `personal_access_tokens_tokenable_type_tokenable_id_idx`(`tokenable_type`, `tokenable_id`),
    INDEX `personal_access_tokens_expires_at_idx`(`expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `social_accounts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `provider` VARCHAR(32) NOT NULL,
    `provider_id` VARCHAR(255) NOT NULL,
    `email` VARCHAR(255) NULL,
    `avatar_url` VARCHAR(255) NULL,
    `access_token` VARCHAR(255) NULL,
    `refresh_token` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `social_accounts_user_id_provider_idx`(`user_id`, `provider`),
    UNIQUE INDEX `social_accounts_provider_provider_id_key`(`provider`, `provider_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notification_preferences` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `channel` VARCHAR(32) NOT NULL DEFAULT 'database',
    `event` VARCHAR(100) NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `notification_preferences_user_id_channel_event_key`(`user_id`, `channel`, `event`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifications` (
    `id` CHAR(36) NOT NULL,
    `type` VARCHAR(255) NOT NULL,
    `notifiable_type` VARCHAR(255) NOT NULL,
    `notifiable_id` INTEGER NOT NULL,
    `data` JSON NOT NULL,
    `read_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `notifications_notifiable_type_notifiable_id_idx`(`notifiable_type`, `notifiable_id`),
    INDEX `notifications_notifiable_type_notifiable_id_read_at_idx`(`notifiable_type`, `notifiable_id`, `read_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `onboarding_steps` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `step` VARCHAR(100) NOT NULL,
    `completed` BOOLEAN NOT NULL DEFAULT false,
    `completed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `onboarding_steps_user_id_step_key`(`user_id`, `step`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `push_subscriptions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `endpoint` TEXT NOT NULL,
    `p256dh_key` TEXT NOT NULL,
    `auth_key` TEXT NOT NULL,
    `ua` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `push_subscriptions_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `plans` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NOT NULL,
    `slug` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `price_cents` INTEGER NOT NULL,
    `currency_code` VARCHAR(10) NOT NULL,
    `interval` VARCHAR(20) NOT NULL DEFAULT 'month',
    `monthly_price_cents` INTEGER NULL,
    `yearly_price_cents` INTEGER NULL,
    `trial_days` INTEGER NOT NULL DEFAULT 0,
    `stripe_monthly_id` VARCHAR(255) NULL,
    `stripe_yearly_id` VARCHAR(255) NULL,
    `paddle_monthly_id` VARCHAR(255) NULL,
    `paddle_yearly_id` VARCHAR(255) NULL,
    `features` JSON NULL,
    `limits` JSON NULL,
    `featured` BOOLEAN NOT NULL DEFAULT false,
    `popular` BOOLEAN NOT NULL DEFAULT false,
    `white_label_enabled` BOOLEAN NOT NULL DEFAULT false,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `plans_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `subscriptions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `plan_id` INTEGER NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `billing_cycle` VARCHAR(16) NULL,
    `starts_at` DATETIME(3) NULL,
    `ends_at` DATETIME(3) NULL,
    `gateway` VARCHAR(32) NOT NULL,
    `gateway_subscription_id` VARCHAR(255) NULL,
    `gateway_metadata` JSON NULL,
    `renews_at` DATETIME(3) NULL,
    `trial_ends_at` DATETIME(3) NULL,
    `trial_reminder_sent_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `subscriptions_gateway_subscription_id_idx`(`gateway_subscription_id`),
    INDEX `subscriptions_plan_id_idx`(`plan_id`),
    INDEX `subscriptions_user_id_status_idx`(`user_id`, `status`),
    UNIQUE INDEX `subscriptions_gateway_gateway_subscription_id_key`(`gateway`, `gateway_subscription_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `client_subscriptions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `client_id` INTEGER NOT NULL,
    `plan_id` INTEGER NOT NULL,
    `billing_cycle` VARCHAR(16) NOT NULL,
    `starts_at` DATETIME(3) NULL,
    `ends_at` DATETIME(3) NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'active',
    `assigned_by_admin_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `client_subscriptions_assigned_by_admin_id_idx`(`assigned_by_admin_id`),
    INDEX `client_subscriptions_client_id_status_idx`(`client_id`, `status`),
    INDEX `client_subscriptions_plan_id_idx`(`plan_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_transactions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `subscription_id` INTEGER NULL,
    `coupon_id` INTEGER NULL,
    `user_id` INTEGER NULL,
    `gateway` VARCHAR(32) NOT NULL,
    `gateway_transaction_id` VARCHAR(255) NULL,
    `amount_cents` INTEGER NOT NULL DEFAULT 0,
    `currency_code` VARCHAR(10) NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'pending',
    `refunded_at` DATETIME(3) NULL,
    `refund_reason` VARCHAR(255) NULL,
    `refunded_cents` INTEGER NULL,
    `invoice_path` VARCHAR(255) NULL,
    `tax_amount_cents` INTEGER NULL,
    `payload` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `payment_transactions_coupon_id_idx`(`coupon_id`),
    INDEX `payment_transactions_gateway_transaction_id_idx`(`gateway_transaction_id`),
    INDEX `payment_transactions_subscription_id_idx`(`subscription_id`),
    INDEX `payment_transactions_user_id_idx`(`user_id`),
    UNIQUE INDEX `payment_transactions_gateway_gateway_transaction_id_key`(`gateway`, `gateway_transaction_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `coupons` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(64) NOT NULL,
    `kind` ENUM('percent', 'fixed') NOT NULL DEFAULT 'percent',
    `amount` INTEGER NOT NULL,
    `duration` ENUM('once', 'forever', 'repeating') NOT NULL DEFAULT 'once',
    `duration_in_months` INTEGER NULL,
    `applies_to_plan_ids` JSON NULL,
    `max_redemptions` INTEGER NULL,
    `times_redeemed` INTEGER NOT NULL DEFAULT 0,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `expires_at` DATETIME(3) NULL,
    `stripe_coupon_id` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `coupons_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `currencies` (
    `code` VARCHAR(10) NOT NULL,
    `symbol` VARCHAR(10) NOT NULL,
    `decimals` INTEGER NOT NULL DEFAULT 2,
    `exchange_rate` DECIMAL(18, 8) NOT NULL DEFAULT 1.00000000,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`code`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_gateway_configs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `gateway` VARCHAR(32) NOT NULL,
    `test_mode` BOOLEAN NOT NULL DEFAULT true,
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `credentials` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `payment_gateway_configs_gateway_key`(`gateway`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tax_rates` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NOT NULL,
    `country` VARCHAR(2) NOT NULL,
    `region` VARCHAR(255) NULL,
    `percentage` DECIMAL(5, 2) NOT NULL,
    `inclusive` BOOLEAN NOT NULL DEFAULT false,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `stripe_tax_rate_id` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `tax_rates_country_region_idx`(`country`, `region`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `billing_events` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `gateway` VARCHAR(32) NOT NULL,
    `event_id` VARCHAR(255) NULL,
    `event_type` VARCHAR(255) NOT NULL,
    `payload` JSON NOT NULL,
    `processed_at` DATETIME(3) NULL,
    `error` TEXT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `billing_events_event_type_processed_at_idx`(`event_type`, `processed_at`),
    INDEX `billing_events_gateway_event_id_idx`(`gateway`, `event_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `contacts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `uuid` CHAR(36) NOT NULL,
    `workspace_id` INTEGER NOT NULL,
    `phone_e164` VARCHAR(20) NULL,
    `email` VARCHAR(191) NULL,
    `first_name` VARCHAR(128) NULL,
    `last_name` VARCHAR(128) NULL,
    `avatar` VARCHAR(512) NULL,
    `country` VARCHAR(4) NULL,
    `language` VARCHAR(8) NULL,
    `opt_in_whatsapp` BOOLEAN NOT NULL DEFAULT false,
    `opt_in_sms` BOOLEAN NOT NULL DEFAULT false,
    `opt_in_email` BOOLEAN NOT NULL DEFAULT true,
    `custom_fields` JSON NULL,
    `last_seen_at` DATETIME(3) NULL,
    `source` VARCHAR(64) NULL,
    `lead_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `contacts_uuid_key`(`uuid`),
    INDEX `contacts_email_idx`(`email`),
    INDEX `contacts_workspace_id_idx`(`workspace_id`),
    UNIQUE INDEX `contacts_workspace_id_phone_e164_key`(`workspace_id`, `phone_e164`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `contact_tags` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `name` VARCHAR(64) NOT NULL,
    `color` VARCHAR(16) NOT NULL DEFAULT '#6366f1',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `contact_tags_workspace_id_name_key`(`workspace_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `contact_tag_pivot` (
    `contact_id` INTEGER NOT NULL,
    `tag_id` INTEGER NOT NULL,

    INDEX `contact_tag_pivot_tag_id_idx`(`tag_id`),
    PRIMARY KEY (`contact_id`, `tag_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `segments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `name` VARCHAR(128) NOT NULL,
    `type` ENUM('static', 'dynamic') NOT NULL DEFAULT 'static',
    `rules_json` JSON NULL,
    `contact_count` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `segments_workspace_id_idx`(`workspace_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `segment_contact` (
    `segment_id` INTEGER NOT NULL,
    `contact_id` INTEGER NOT NULL,

    INDEX `segment_contact_contact_id_idx`(`contact_id`),
    PRIMARY KEY (`segment_id`, `contact_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `channel_accounts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `channel` ENUM('whatsapp', 'instagram', 'messenger', 'sms', 'email') NOT NULL,
    `provider` VARCHAR(64) NULL,
    `credentials` TEXT NULL,
    `display_name` VARCHAR(128) NOT NULL,
    `phone_number_id` VARCHAR(64) NULL,
    `business_account_id` VARCHAR(64) NULL,
    `status` ENUM('active', 'inactive', 'error') NOT NULL DEFAULT 'inactive',
    `meta_json` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `channel_accounts_workspace_id_idx`(`workspace_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `conversations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `uuid` CHAR(36) NOT NULL,
    `workspace_id` INTEGER NOT NULL,
    `channel_account_id` INTEGER NULL,
    `contact_id` INTEGER NOT NULL,
    `external_thread_id` VARCHAR(128) NULL,
    `status` ENUM('open', 'pending', 'resolved', 'snoozed') NOT NULL DEFAULT 'open',
    `assigned_user_id` INTEGER NULL,
    `assigned_to` VARCHAR(16) NOT NULL DEFAULT 'bot',
    `handover_at` DATETIME(3) NULL,
    `last_message_at` DATETIME(3) NULL,
    `first_response_at` DATETIME(3) NULL,
    `resolved_at` DATETIME(3) NULL,
    `last_inbound_at` DATETIME(3) NULL,
    `unread_count` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `conversations_uuid_key`(`uuid`),
    INDEX `conversations_contact_id_idx`(`contact_id`),
    INDEX `conversations_last_message_at_idx`(`last_message_at`),
    INDEX `conversations_workspace_id_idx`(`workspace_id`),
    INDEX `conversations_workspace_id_status_idx`(`workspace_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `messages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `conversation_id` INTEGER NOT NULL,
    `direction` ENUM('in', 'out') NOT NULL,
    `channel` VARCHAR(32) NOT NULL,
    `type` ENUM('text', 'template', 'media', 'interactive', 'reaction', 'image', 'video', 'document', 'audio', 'location', 'contacts', 'sticker', 'order', 'poll', 'event', 'unsupported') NOT NULL DEFAULT 'text',
    `payload` JSON NULL,
    `body` TEXT NULL,
    `media_id` INTEGER NULL,
    `status` ENUM('queued', 'sent', 'delivered', 'read', 'failed') NOT NULL DEFAULT 'queued',
    `provider_message_id` VARCHAR(255) NULL,
    `error_json` JSON NULL,
    `sent_by` ENUM('human', 'bot', 'automation', 'broadcast') NOT NULL DEFAULT 'human',
    `user_id` INTEGER NULL,
    `sent_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `messages_conversation_id_status_idx`(`conversation_id`, `status`),
    INDEX `messages_conversation_id_idx`(`conversation_id`),
    INDEX `messages_conversation_id_sent_at_idx`(`conversation_id`, `sent_at`),
    INDEX `messages_provider_message_id_idx`(`provider_message_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `internal_notes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `conversation_id` INTEGER NOT NULL,
    `user_id` INTEGER NOT NULL,
    `body` TEXT NOT NULL,
    `mentioned_user_ids` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `internal_notes_conversation_id_idx`(`conversation_id`),
    INDEX `internal_notes_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inbox_notes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `conversation_id` INTEGER NOT NULL,
    `user_id` INTEGER NULL,
    `body` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `inbox_notes_conversation_id_idx`(`conversation_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inbox_assignments` (
    `conversation_id` INTEGER NOT NULL,
    `user_id` INTEGER NOT NULL,
    `assigned_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `assigned_by` INTEGER NULL,

    PRIMARY KEY (`conversation_id`, `user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inbox_canned_replies` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `shortcut` VARCHAR(64) NOT NULL,
    `body` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `inbox_canned_replies_workspace_id_shortcut_key`(`workspace_id`, `shortcut`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inbox_labels` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `name` VARCHAR(64) NOT NULL,
    `color` VARCHAR(16) NOT NULL DEFAULT '#6366f1',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `inbox_labels_workspace_id_name_key`(`workspace_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inbox_label_conversation` (
    `label_id` INTEGER NOT NULL,
    `conversation_id` INTEGER NOT NULL,

    PRIMARY KEY (`label_id`, `conversation_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_business_accounts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `waba_id` VARCHAR(64) NOT NULL,
    `credentials` TEXT NULL,
    `webhook_verify_token` VARCHAR(512) NULL,
    `webhook_verify_token_hash` VARCHAR(64) NULL,
    `status` ENUM('active', 'inactive', 'error') NOT NULL DEFAULT 'inactive',
    `meta_json` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `whatsapp_business_accounts_waba_id_key`(`waba_id`),
    UNIQUE INDEX `whatsapp_business_accounts_webhook_verify_token_key`(`webhook_verify_token`),
    INDEX `whatsapp_business_accounts_webhook_verify_token_hash_idx`(`webhook_verify_token_hash`),
    INDEX `whatsapp_business_accounts_workspace_id_idx`(`workspace_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_phone_numbers` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `waba_id_fk` INTEGER NOT NULL,
    `phone_number_id` VARCHAR(64) NOT NULL,
    `display_phone` VARCHAR(32) NULL,
    `verified_name` VARCHAR(128) NULL,
    `quality_rating` VARCHAR(32) NULL,
    `messaging_limit_tier` VARCHAR(64) NULL,
    `code_verification_status` VARCHAR(255) NULL,
    `name_status` VARCHAR(64) NULL,
    `requested_verified_name` VARCHAR(128) NULL,
    `account_mode` VARCHAR(32) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `whatsapp_phone_numbers_phone_number_id_key`(`phone_number_id`),
    INDEX `whatsapp_phone_numbers_waba_id_fk_idx`(`waba_id_fk`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_templates` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `waba_id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(128) NOT NULL,
    `language` VARCHAR(8) NOT NULL DEFAULT 'en',
    `category` ENUM('MARKETING', 'UTILITY', 'AUTHENTICATION') NOT NULL DEFAULT 'MARKETING',
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'PAUSED') NOT NULL DEFAULT 'PENDING',
    `components` JSON NULL,
    `rejection_reason` TEXT NULL,
    `meta_template_id` VARCHAR(64) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `whatsapp_templates_waba_id_idx`(`waba_id`),
    INDEX `whatsapp_templates_workspace_id_idx`(`workspace_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_template_submissions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `template_id` INTEGER NOT NULL,
    `user_id` INTEGER NULL,
    `action` VARCHAR(32) NOT NULL,
    `payload` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `whatsapp_template_submissions_template_id_idx`(`template_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_auto_replies` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `channel_account_id` INTEGER NULL,
    `trigger_type` ENUM('keyword', 'welcome', 'away', 'out_of_hours') NOT NULL DEFAULT 'keyword',
    `match_mode` ENUM('exact', 'contains', 'regex') NOT NULL DEFAULT 'contains',
    `keywords` JSON NULL,
    `schedule_json` JSON NULL,
    `response_kind` ENUM('text', 'template', 'media', 'flow') NOT NULL DEFAULT 'text',
    `payload_json` JSON NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `priority` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `whatsapp_auto_replies_workspace_id_idx`(`workspace_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_widgets` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `name` VARCHAR(128) NULL,
    `widget_key` VARCHAR(64) NOT NULL,
    `phone_number_id` VARCHAR(64) NULL,
    `display_phone` VARCHAR(32) NULL,
    `prefilled_message` TEXT NULL,
    `greeting_message` TEXT NULL,
    `agent_name` VARCHAR(64) NULL,
    `agent_avatar_color` VARCHAR(16) NOT NULL DEFAULT '#25D366',
    `button_color` VARCHAR(16) NOT NULL DEFAULT '#25D366',
    `position` ENUM('bottom_right', 'bottom_left') NOT NULL DEFAULT 'bottom_right',
    `allowed_domains` JSON NULL,
    `working_hours_json` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `whatsapp_widgets_widget_key_key`(`widget_key`),
    INDEX `whatsapp_widgets_workspace_id_idx`(`workspace_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_provider_configs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `provider` ENUM('openai', 'anthropic', 'gemini') NOT NULL,
    `credentials` TEXT NULL,
    `default_model_chat` VARCHAR(64) NULL,
    `default_model_embed` VARCHAR(64) NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ai_provider_configs_workspace_id_provider_key`(`workspace_id`, `provider`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_knowledge_bases` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `uuid` CHAR(36) NOT NULL,
    `workspace_id` INTEGER NOT NULL,
    `name` VARCHAR(128) NOT NULL,
    `embedding_model` VARCHAR(64) NOT NULL DEFAULT 'text-embedding-3-small',
    `dimensions` INTEGER NOT NULL DEFAULT 1536,
    `status` ENUM('active', 'indexing', 'error') NOT NULL DEFAULT 'active',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ai_knowledge_bases_uuid_key`(`uuid`),
    INDEX `ai_knowledge_bases_workspace_id_status_idx`(`workspace_id`, `status`),
    INDEX `ai_knowledge_bases_workspace_id_idx`(`workspace_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_kb_documents` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `uuid` CHAR(36) NOT NULL,
    `kb_id` INTEGER NOT NULL,
    `source_type` ENUM('file', 'url', 'text', 'sitemap', 'faq') NOT NULL,
    `source_ref` VARCHAR(512) NULL,
    `title` VARCHAR(256) NULL,
    `status` ENUM('pending', 'indexing', 'indexed', 'error') NOT NULL DEFAULT 'pending',
    `tokens` INTEGER NOT NULL DEFAULT 0,
    `last_indexed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ai_kb_documents_uuid_key`(`uuid`),
    INDEX `ai_kb_documents_kb_id_status_idx`(`kb_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_kb_chunks` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `kb_id` INTEGER NULL,
    `document_id` INTEGER NOT NULL,
    `ord` INTEGER NOT NULL DEFAULT 0,
    `content` TEXT NOT NULL,
    `tokens` INTEGER NOT NULL DEFAULT 0,
    `embedding` LONGTEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `ai_kb_chunks_document_id_idx`(`document_id`),
    INDEX `ai_kb_chunks_kb_id_idx`(`kb_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_chatbots` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `uuid` CHAR(36) NOT NULL,
    `workspace_id` INTEGER NOT NULL,
    `name` VARCHAR(128) NOT NULL,
    `ai_kb_id` INTEGER NULL,
    `system_prompt` TEXT NULL,
    `tone` VARCHAR(64) NOT NULL DEFAULT 'professional',
    `max_context_chunks` INTEGER NOT NULL DEFAULT 5,
    `fallback_reply` VARCHAR(512) NULL,
    `channels` JSON NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ai_chatbots_uuid_key`(`uuid`),
    INDEX `ai_chatbots_workspace_id_idx`(`workspace_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_runs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `chatbot_id` INTEGER NULL,
    `conversation_id` INTEGER NULL,
    `prompt_tokens` INTEGER NOT NULL DEFAULT 0,
    `completion_tokens` INTEGER NOT NULL DEFAULT 0,
    `cost_cents` INTEGER NOT NULL DEFAULT 0,
    `latency_ms` INTEGER NOT NULL DEFAULT 0,
    `model` VARCHAR(64) NULL,
    `status` ENUM('ok', 'error', 'guardrail_trip') NOT NULL DEFAULT 'ok',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `ai_runs_chatbot_id_created_at_idx`(`chatbot_id`, `created_at`),
    INDEX `ai_runs_chatbot_id_idx`(`chatbot_id`),
    INDEX `ai_runs_conversation_id_idx`(`conversation_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `automations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `uuid` CHAR(36) NOT NULL,
    `workspace_id` INTEGER NOT NULL,
    `name` VARCHAR(128) NOT NULL,
    `status` ENUM('active', 'paused', 'draft') NOT NULL DEFAULT 'draft',
    `trigger_type` VARCHAR(64) NULL,
    `trigger_config` JSON NULL,
    `trigger_token` VARCHAR(64) NULL,
    `nodes` JSON NULL,
    `edges` JSON NULL,
    `run_count` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `automations_uuid_key`(`uuid`),
    UNIQUE INDEX `automations_trigger_token_key`(`trigger_token`),
    INDEX `automations_workspace_id_idx`(`workspace_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `automation_runs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `automation_id` INTEGER NOT NULL,
    `contact_id` INTEGER NULL,
    `status` ENUM('pending', 'running', 'completed', 'failed', 'cancelled', 'waiting') NOT NULL DEFAULT 'pending',
    `context` JSON NULL,
    `current_node_id` VARCHAR(64) NULL,
    `resume_node_id` VARCHAR(64) NULL,
    `error` TEXT NULL,
    `started_at` DATETIME(3) NULL,
    `completed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `automation_runs_automation_id_idx`(`automation_id`),
    INDEX `automation_runs_contact_id_idx`(`contact_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `automation_run_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `run_id` INTEGER NOT NULL,
    `node_id` VARCHAR(64) NULL,
    `node_type` VARCHAR(64) NULL,
    `result` ENUM('ok', 'skipped', 'error') NOT NULL DEFAULT 'ok',
    `message` TEXT NULL,
    `output` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `automation_run_logs_run_id_idx`(`run_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `campaigns` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `uuid` CHAR(36) NOT NULL,
    `workspace_id` INTEGER NOT NULL,
    `name` VARCHAR(128) NOT NULL,
    `channel` ENUM('whatsapp', 'sms', 'email') NOT NULL,
    `whatsapp_phone_number_id` VARCHAR(255) NULL,
    `audience_type` ENUM('segment', 'contact_list', 'tag', 'csv') NOT NULL DEFAULT 'segment',
    `audience_ref` VARCHAR(256) NULL,
    `template_ref` JSON NULL,
    `payload_json` JSON NULL,
    `schedule_at` DATETIME(3) NULL,
    `timezone` VARCHAR(64) NULL,
    `status` ENUM('draft', 'queued', 'sending', 'paused', 'completed', 'failed') NOT NULL DEFAULT 'draft',
    `totals_json` JSON NULL,
    `created_by` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `campaigns_uuid_key`(`uuid`),
    INDEX `campaigns_schedule_at_idx`(`schedule_at`),
    INDEX `campaigns_workspace_id_idx`(`workspace_id`),
    INDEX `campaigns_workspace_id_status_idx`(`workspace_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `campaign_recipients` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `campaign_id` INTEGER NOT NULL,
    `contact_id` INTEGER NOT NULL,
    `status` ENUM('queued', 'sent', 'delivered', 'read', 'failed') NOT NULL DEFAULT 'queued',
    `provider_message_id` VARCHAR(128) NULL,
    `tracking_token` VARCHAR(64) NULL,
    `unsubscribe_token` VARCHAR(64) NULL,
    `sent_at` DATETIME(3) NULL,
    `delivered_at` DATETIME(3) NULL,
    `read_at` DATETIME(3) NULL,
    `clicked_at` DATETIME(3) NULL,
    `opted_out_at` DATETIME(3) NULL,
    `failed_reason` VARCHAR(512) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `campaign_recipients_tracking_token_key`(`tracking_token`),
    UNIQUE INDEX `campaign_recipients_unsubscribe_token_key`(`unsubscribe_token`),
    INDEX `campaign_recipients_campaign_id_idx`(`campaign_id`),
    INDEX `campaign_recipients_campaign_id_status_idx`(`campaign_id`, `status`),
    INDEX `campaign_recipients_provider_message_id_idx`(`provider_message_id`),
    UNIQUE INDEX `campaign_recipients_campaign_id_contact_id_key`(`campaign_id`, `contact_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sms_provider_configs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `provider` ENUM('twilio', 'nexmo', 'messagebird', 'smsbd', 'reve', 'bulksmsbd', 'sms_dot_bd', 'mimsms', 'fast2sms', 'amazon_sns') NOT NULL,
    `credentials` TEXT NULL,
    `sender_id` VARCHAR(64) NULL,
    `default` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `sms_provider_configs_workspace_id_provider_key`(`workspace_id`, `provider`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `workspace_smtp_configs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `host` VARCHAR(255) NOT NULL,
    `port` INTEGER NOT NULL DEFAULT 587,
    `username` VARCHAR(255) NOT NULL,
    `password` TEXT NOT NULL,
    `encryption` VARCHAR(16) NOT NULL DEFAULT 'tls',
    `from_email` VARCHAR(255) NOT NULL,
    `from_name` VARCHAR(255) NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `workspace_smtp_configs_workspace_id_idx`(`workspace_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `usage_meters` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `metric` VARCHAR(64) NOT NULL,
    `period` INTEGER NOT NULL,
    `value` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `usage_meters_workspace_id_metric_period_key`(`workspace_id`, `metric`, `period`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `social_media_accounts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `network` ENUM('facebook', 'instagram', 'linkedin', 'twitter', 'youtube', 'tiktok') NOT NULL,
    `account_id` VARCHAR(128) NOT NULL,
    `name` VARCHAR(256) NULL,
    `picture_url` TEXT NULL,
    `access_token` TEXT NOT NULL,
    `refresh_token` TEXT NULL,
    `token_expires_at` DATETIME(3) NULL,
    `scopes` JSON NULL,
    `meta` JSON NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `social_media_accounts_workspace_id_idx`(`workspace_id`),
    UNIQUE INDEX `social_media_accounts_workspace_id_network_account_id_key`(`workspace_id`, `network`, `account_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `social_media_posts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `title` VARCHAR(256) NULL,
    `body` TEXT NULL,
    `media_urls` JSON NULL,
    `target_accounts` JSON NULL,
    `status` ENUM('draft', 'scheduled', 'publishing', 'published', 'failed') NOT NULL DEFAULT 'draft',
    `scheduled_at` DATETIME(3) NULL,
    `timezone` VARCHAR(64) NULL,
    `published_at` DATETIME(3) NULL,
    `provider_post_id` VARCHAR(255) NULL,
    `post_url` VARCHAR(255) NULL,
    `publish_results` JSON NULL,
    `ai_generated` BOOLEAN NOT NULL DEFAULT false,
    `ai_prompt` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `social_media_posts_scheduled_at_idx`(`scheduled_at`),
    INDEX `social_media_posts_workspace_id_idx`(`workspace_id`),
    INDEX `social_media_posts_status_scheduled_at_idx`(`status`, `scheduled_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `social_media_post_accounts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `post_id` INTEGER NOT NULL,
    `social_account_id` INTEGER NOT NULL,
    `status` ENUM('pending', 'published', 'failed') NOT NULL DEFAULT 'pending',
    `platform_post_id` VARCHAR(256) NULL,
    `error` TEXT NULL,
    `published_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `social_media_post_accounts_post_id_idx`(`post_id`),
    UNIQUE INDEX `social_media_post_accounts_post_id_social_account_id_key`(`post_id`, `social_account_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `leads` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `name` VARCHAR(256) NULL,
    `phone` VARCHAR(32) NULL,
    `email` VARCHAR(256) NULL,
    `website` VARCHAR(512) NULL,
    `address` VARCHAR(512) NULL,
    `city` VARCHAR(128) NULL,
    `country` VARCHAR(64) NULL,
    `lat` DECIMAL(10, 7) NULL,
    `lng` DECIMAL(10, 7) NULL,
    `category` VARCHAR(128) NULL,
    `rating` DECIMAL(3, 1) NULL,
    `review_count` INTEGER NOT NULL DEFAULT 0,
    `google_place_id` VARCHAR(128) NULL,
    `whatsapp_status` ENUM('unknown', 'valid', 'invalid') NOT NULL DEFAULT 'unknown',
    `pushed_to_contacts` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `leads_google_place_id_key`(`google_place_id`),
    INDEX `leads_workspace_id_idx`(`workspace_id`),
    INDEX `leads_workspace_id_phone_idx`(`workspace_id`, `phone`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `lead_scrape_jobs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `keyword` VARCHAR(256) NOT NULL,
    `location` VARCHAR(256) NOT NULL,
    `radius_meters` INTEGER NOT NULL DEFAULT 5000,
    `status` ENUM('pending', 'running', 'done', 'failed') NOT NULL DEFAULT 'pending',
    `leads_found` INTEGER NOT NULL DEFAULT 0,
    `error` TEXT NULL,
    `started_at` DATETIME(3) NULL,
    `completed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `lead_scrape_jobs_workspace_id_idx`(`workspace_id`),
    INDEX `lead_scrape_jobs_workspace_id_status_idx`(`workspace_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ecommerce_stores` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `uuid` CHAR(36) NULL,
    `workspace_id` INTEGER NOT NULL,
    `platform` VARCHAR(20) NOT NULL,
    `name` VARCHAR(255) NULL,
    `domain` VARCHAR(255) NOT NULL,
    `credentials` TEXT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
    `external_meta` JSON NULL,
    `webhook_secret` VARCHAR(64) NULL,
    `last_tested_at` DATETIME(3) NULL,
    `last_test_status` VARCHAR(20) NOT NULL DEFAULT 'untested',
    `last_test_message` VARCHAR(512) NULL,
    `customers_synced_at` DATETIME(3) NULL,
    `orders_synced_at` DATETIME(3) NULL,
    `products_synced_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ecommerce_stores_uuid_key`(`uuid`),
    INDEX `ecommerce_stores_workspace_id_idx`(`workspace_id`),
    UNIQUE INDEX `ecommerce_stores_workspace_id_platform_domain_key`(`workspace_id`, `platform`, `domain`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ecommerce_orders` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `store_id` INTEGER NOT NULL,
    `contact_id` INTEGER NULL,
    `external_order_id` VARCHAR(255) NOT NULL,
    `platform` VARCHAR(20) NOT NULL,
    `number` VARCHAR(255) NULL,
    `status` VARCHAR(40) NULL,
    `financial_status` VARCHAR(40) NULL,
    `fulfillment_status` VARCHAR(40) NULL,
    `currency` VARCHAR(8) NULL,
    `total` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `line_items` JSON NULL,
    `tracking_url` VARCHAR(512) NULL,
    `tracking_number` VARCHAR(255) NULL,
    `placed_at` DATETIME(3) NULL,
    `raw` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `ecommerce_orders_workspace_id_contact_id_placed_at_idx`(`workspace_id`, `contact_id`, `placed_at`),
    INDEX `ecommerce_orders_workspace_id_placed_at_idx`(`workspace_id`, `placed_at`),
    INDEX `ecommerce_orders_workspace_id_store_id_idx`(`workspace_id`, `store_id`),
    UNIQUE INDEX `ecommerce_orders_store_id_external_order_id_key`(`store_id`, `external_order_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ecommerce_products` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `store_id` INTEGER NOT NULL,
    `external_id` VARCHAR(255) NOT NULL,
    `platform` VARCHAR(20) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `sku` VARCHAR(255) NULL,
    `price` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `inventory_quantity` INTEGER NULL,
    `status` VARCHAR(40) NULL,
    `image_url` VARCHAR(1024) NULL,
    `raw` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `ecommerce_products_workspace_id_sku_idx`(`workspace_id`, `sku`),
    INDEX `ecommerce_products_workspace_id_store_id_idx`(`workspace_id`, `store_id`),
    UNIQUE INDEX `ecommerce_products_store_id_external_id_key`(`store_id`, `external_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ecommerce_carts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `workspace_id` INTEGER NOT NULL,
    `store_id` INTEGER NOT NULL,
    `contact_id` INTEGER NULL,
    `external_id` VARCHAR(255) NOT NULL,
    `total` DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    `currency` VARCHAR(8) NULL,
    `line_items` JSON NULL,
    `recovery_url` VARCHAR(1024) NULL,
    `abandoned_at` DATETIME(3) NULL,
    `recovered_at` DATETIME(3) NULL,
    `recovery_triggered_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `ecommerce_carts_workspace_id_contact_id_idx`(`workspace_id`, `contact_id`),
    UNIQUE INDEX `ecommerce_carts_store_id_external_id_key`(`store_id`, `external_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `integration_configs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `provider` VARCHAR(64) NOT NULL,
    `label` VARCHAR(128) NOT NULL,
    `mode` ENUM('test', 'live') NOT NULL DEFAULT 'live',
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `credentials` TEXT NULL,
    `webhook_secret` TEXT NULL,
    `meta_json` JSON NULL,
    `updated_by_admin_id` INTEGER NULL,
    `last_tested_at` DATETIME(3) NULL,
    `last_test_status` ENUM('ok', 'fail', 'untested') NOT NULL DEFAULT 'untested',
    `last_test_message` VARCHAR(512) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `integration_configs_provider_mode_key`(`provider`, `mode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `integration_audit_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `admin_user_id` INTEGER NULL,
    `integration_config_id` INTEGER NULL,
    `provider` VARCHAR(64) NULL,
    `action` ENUM('create', 'update', 'delete', 'enable', 'disable', 'test', 'rotate') NOT NULL,
    `diff_json` JSON NULL,
    `ip` VARCHAR(45) NULL,
    `user_agent` VARCHAR(512) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `media` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `mediable_type` VARCHAR(255) NULL,
    `mediable_id` INTEGER NULL,
    `disk` VARCHAR(32) NOT NULL DEFAULT 'public',
    `path` VARCHAR(255) NOT NULL,
    `filename` VARCHAR(255) NOT NULL,
    `mime_type` VARCHAR(255) NOT NULL,
    `size_bytes` INTEGER NOT NULL,
    `collection` VARCHAR(64) NOT NULL DEFAULT 'default',
    `meta` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `media_mediable_type_mediable_id_collection_idx`(`mediable_type`, `mediable_id`, `collection`),
    INDEX `media_mediable_type_mediable_id_idx`(`mediable_type`, `mediable_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `actor_admin_id` INTEGER NULL,
    `user_id` INTEGER NULL,
    `client_id` INTEGER NULL,
    `action` VARCHAR(64) NOT NULL,
    `auditable_type` VARCHAR(128) NULL,
    `auditable_id` INTEGER NULL,
    `old_values` JSON NULL,
    `new_values` JSON NULL,
    `meta` JSON NULL,
    `ip` VARCHAR(45) NULL,
    `user_agent` TEXT NULL,
    `url` VARCHAR(512) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `audit_logs_actor_admin_id_idx`(`actor_admin_id`),
    INDEX `audit_logs_auditable_type_auditable_id_idx`(`auditable_type`, `auditable_id`),
    INDEX `audit_logs_client_id_idx`(`client_id`),
    INDEX `audit_logs_user_id_created_at_idx`(`user_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `webhook_endpoints` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `url` VARCHAR(255) NOT NULL,
    `secret` VARCHAR(64) NOT NULL,
    `events` JSON NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `description` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `webhook_endpoints_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `webhook_deliveries` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `webhook_endpoint_id` INTEGER NOT NULL,
    `event` VARCHAR(255) NOT NULL,
    `payload` JSON NOT NULL,
    `response_status` INTEGER NULL,
    `response_body` TEXT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `delivered_at` DATETIME(3) NULL,
    `next_retry_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `webhook_deliveries_webhook_endpoint_id_next_retry_at_idx`(`webhook_endpoint_id`, `next_retry_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `inbound_webhook_events` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `provider` VARCHAR(32) NOT NULL,
    `event_id` VARCHAR(128) NOT NULL,
    `received_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `inbound_webhook_events_received_at_idx`(`received_at`),
    UNIQUE INDEX `inbound_webhook_events_provider_event_id_key`(`provider`, `event_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `support_tickets` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NULL,
    `name` VARCHAR(255) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `subject` VARCHAR(255) NOT NULL,
    `message` LONGTEXT NOT NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'open',
    `priority` VARCHAR(16) NOT NULL DEFAULT 'normal',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `support_tickets_status_created_at_idx`(`status`, `created_at`),
    INDEX `support_tickets_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `support_replies` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ticket_id` INTEGER NOT NULL,
    `user_id` INTEGER NULL,
    `author_name` VARCHAR(255) NOT NULL,
    `is_staff` BOOLEAN NOT NULL DEFAULT false,
    `message` LONGTEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `support_replies_ticket_id_idx`(`ticket_id`),
    INDEX `support_replies_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `contact_messages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `subject` VARCHAR(255) NULL,
    `message` LONGTEXT NOT NULL,
    `status` VARCHAR(16) NOT NULL DEFAULT 'new',
    `ip_address` VARCHAR(45) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cms_pages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `slug` VARCHAR(255) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `content` LONGTEXT NULL,
    `meta_title` VARCHAR(255) NULL,
    `meta_description` VARCHAR(255) NULL,
    `published` BOOLEAN NOT NULL DEFAULT true,
    `layout` VARCHAR(32) NOT NULL DEFAULT 'marketing',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `cms_pages_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `system_settings` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `key` VARCHAR(128) NOT NULL,
    `value` TEXT NULL,
    `is_secret` BOOLEAN NOT NULL DEFAULT false,
    `group` VARCHAR(64) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `system_settings_key_key`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `translations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `group` VARCHAR(64) NOT NULL DEFAULT 'app',
    `key` VARCHAR(255) NOT NULL,
    `locale_code` VARCHAR(10) NOT NULL,
    `value` LONGTEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `translations_key_idx`(`key`),
    INDEX `translations_locale_code_idx`(`locale_code`),
    UNIQUE INDEX `translations_group_key_locale_code_key`(`group`, `key`, `locale_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `locales` (
    `code` VARCHAR(10) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `native_name` VARCHAR(255) NULL,
    `flag` VARCHAR(20) NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `is_rtl` BOOLEAN NOT NULL DEFAULT false,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`code`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `templates` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NOT NULL,
    `slug` VARCHAR(128) NOT NULL,
    `subject` VARCHAR(255) NULL,
    `type` VARCHAR(32) NOT NULL DEFAULT 'email',
    `content` TEXT NULL,
    `meta` JSON NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `templates_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `smtp_configurations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `host` VARCHAR(255) NOT NULL,
    `port` INTEGER NOT NULL DEFAULT 587,
    `username` VARCHAR(255) NOT NULL,
    `password` TEXT NOT NULL,
    `encryption` VARCHAR(16) NOT NULL DEFAULT 'tls',
    `from_email` VARCHAR(255) NOT NULL,
    `from_name` VARCHAR(255) NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `role_permission` ADD CONSTRAINT `role_permission_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `role_permission` ADD CONSTRAINT `role_permission_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `admin_role` ADD CONSTRAINT `admin_role_admin_user_id_fkey` FOREIGN KEY (`admin_user_id`) REFERENCES `admin_users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `admin_role` ADD CONSTRAINT `admin_role_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `client_settings` ADD CONSTRAINT `client_settings_client_id_fkey` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `workspaces` ADD CONSTRAINT `workspaces_owner_id_fkey` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `workspace_user` ADD CONSTRAINT `workspace_user_workspace_id_fkey` FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `workspace_user` ADD CONSTRAINT `workspace_user_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `invitations` ADD CONSTRAINT `invitations_client_id_fkey` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `invitations` ADD CONSTRAINT `invitations_invited_by_fkey` FOREIGN KEY (`invited_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `social_accounts` ADD CONSTRAINT `social_accounts_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notification_preferences` ADD CONSTRAINT `notification_preferences_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `onboarding_steps` ADD CONSTRAINT `onboarding_steps_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `push_subscriptions` ADD CONSTRAINT `push_subscriptions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `subscriptions` ADD CONSTRAINT `subscriptions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `subscriptions` ADD CONSTRAINT `subscriptions_plan_id_fkey` FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `client_subscriptions` ADD CONSTRAINT `client_subscriptions_client_id_fkey` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `client_subscriptions` ADD CONSTRAINT `client_subscriptions_plan_id_fkey` FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `client_subscriptions` ADD CONSTRAINT `client_subscriptions_assigned_by_admin_id_fkey` FOREIGN KEY (`assigned_by_admin_id`) REFERENCES `admin_users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_transactions` ADD CONSTRAINT `payment_transactions_subscription_id_fkey` FOREIGN KEY (`subscription_id`) REFERENCES `subscriptions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_transactions` ADD CONSTRAINT `payment_transactions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `contact_tag_pivot` ADD CONSTRAINT `contact_tag_pivot_contact_id_fkey` FOREIGN KEY (`contact_id`) REFERENCES `contacts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `contact_tag_pivot` ADD CONSTRAINT `contact_tag_pivot_tag_id_fkey` FOREIGN KEY (`tag_id`) REFERENCES `contact_tags`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `segment_contact` ADD CONSTRAINT `segment_contact_segment_id_fkey` FOREIGN KEY (`segment_id`) REFERENCES `segments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `segment_contact` ADD CONSTRAINT `segment_contact_contact_id_fkey` FOREIGN KEY (`contact_id`) REFERENCES `contacts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `conversations` ADD CONSTRAINT `conversations_contact_id_fkey` FOREIGN KEY (`contact_id`) REFERENCES `contacts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `conversations` ADD CONSTRAINT `conversations_channel_account_id_fkey` FOREIGN KEY (`channel_account_id`) REFERENCES `channel_accounts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `messages` ADD CONSTRAINT `messages_conversation_id_fkey` FOREIGN KEY (`conversation_id`) REFERENCES `conversations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `internal_notes` ADD CONSTRAINT `internal_notes_conversation_id_fkey` FOREIGN KEY (`conversation_id`) REFERENCES `conversations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `internal_notes` ADD CONSTRAINT `internal_notes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inbox_label_conversation` ADD CONSTRAINT `inbox_label_conversation_label_id_fkey` FOREIGN KEY (`label_id`) REFERENCES `inbox_labels`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `whatsapp_phone_numbers` ADD CONSTRAINT `whatsapp_phone_numbers_waba_id_fk_fkey` FOREIGN KEY (`waba_id_fk`) REFERENCES `whatsapp_business_accounts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `whatsapp_template_submissions` ADD CONSTRAINT `whatsapp_template_submissions_template_id_fkey` FOREIGN KEY (`template_id`) REFERENCES `whatsapp_templates`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_kb_documents` ADD CONSTRAINT `ai_kb_documents_kb_id_fkey` FOREIGN KEY (`kb_id`) REFERENCES `ai_knowledge_bases`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ai_kb_chunks` ADD CONSTRAINT `ai_kb_chunks_document_id_fkey` FOREIGN KEY (`document_id`) REFERENCES `ai_kb_documents`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `automation_runs` ADD CONSTRAINT `automation_runs_automation_id_fkey` FOREIGN KEY (`automation_id`) REFERENCES `automations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `automation_run_logs` ADD CONSTRAINT `automation_run_logs_run_id_fkey` FOREIGN KEY (`run_id`) REFERENCES `automation_runs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `campaign_recipients` ADD CONSTRAINT `campaign_recipients_campaign_id_fkey` FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `social_media_post_accounts` ADD CONSTRAINT `social_media_post_accounts_post_id_fkey` FOREIGN KEY (`post_id`) REFERENCES `social_media_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `social_media_post_accounts` ADD CONSTRAINT `social_media_post_accounts_social_account_id_fkey` FOREIGN KEY (`social_account_id`) REFERENCES `social_media_accounts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ecommerce_orders` ADD CONSTRAINT `ecommerce_orders_store_id_fkey` FOREIGN KEY (`store_id`) REFERENCES `ecommerce_stores`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ecommerce_products` ADD CONSTRAINT `ecommerce_products_store_id_fkey` FOREIGN KEY (`store_id`) REFERENCES `ecommerce_stores`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ecommerce_carts` ADD CONSTRAINT `ecommerce_carts_store_id_fkey` FOREIGN KEY (`store_id`) REFERENCES `ecommerce_stores`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `webhook_endpoints` ADD CONSTRAINT `webhook_endpoints_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `webhook_deliveries` ADD CONSTRAINT `webhook_deliveries_webhook_endpoint_id_fkey` FOREIGN KEY (`webhook_endpoint_id`) REFERENCES `webhook_endpoints`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `support_tickets` ADD CONSTRAINT `support_tickets_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `support_replies` ADD CONSTRAINT `support_replies_ticket_id_fkey` FOREIGN KEY (`ticket_id`) REFERENCES `support_tickets`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `support_replies` ADD CONSTRAINT `support_replies_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
