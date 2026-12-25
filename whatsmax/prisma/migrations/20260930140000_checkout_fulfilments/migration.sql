-- Checkout success URLs become single-use.
--
-- `fulfillCheckoutSession()` runs when the customer lands back on the success
-- URL, and it used to run again on every later visit to that URL. Replaying an
-- old one re-activated a subscription that had since been cancelled or
-- downgraded (Stripe), or recomputed `renews_at` from "now" so the card was
-- never charged again (MyFatoorah). One row per (gateway, session) makes the
-- second attempt a no-op; the unique key is what enforces it, so two concurrent
-- returns cannot both win.
CREATE TABLE `checkout_fulfilments` (
  `id`              INT NOT NULL AUTO_INCREMENT,
  `gateway`         VARCHAR(32)  NOT NULL,
  `session_id`      VARCHAR(191) NOT NULL,
  `user_id`         INT NULL,
  `subscription_id` INT NULL,
  `created_at`      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `checkout_fulfilments_gateway_session_id_key` (`gateway`, `session_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
