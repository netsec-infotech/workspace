-- Telegram (Bot API) channel.
--
-- Hand-written rather than generated, for the same reason as the whatsapp_qr
-- migration: Prisma's MySQL enum diff likes to drop-and-recreate the column,
-- while MODIFY appends the new value in place. Appending at the END of the
-- value list matters — MySQL stores enums by ordinal, so inserting mid-list
-- silently rewrites every existing row.
--
-- Only `channel_accounts.channel` grows. Telegram is inbox-only for now: a bot
-- cannot open a thread the user has not started, so it is not a CampaignChannel
-- and `campaigns.channel` is left alone.
ALTER TABLE `channel_accounts`
  MODIFY `channel` ENUM('whatsapp','instagram','messenger','sms','email','whatsapp_qr','telegram') NOT NULL;
