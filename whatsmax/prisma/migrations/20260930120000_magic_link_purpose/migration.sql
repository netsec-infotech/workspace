-- One-time login tokens gain a purpose.
--
-- Every `magic_links` row used to be interchangeable: the token emailed to a
-- user, the one minted after an OAuth sign-in, the one behind an invitation and
-- the one an admin mints to impersonate a client all looked identical to the
-- credentials provider. That made it impossible to tell "the user is proving
-- who they are" (which must still clear the second factor) from "an already
-- authenticated admin is switching session" (which must not ask the client for
-- their TOTP).
--
-- Existing rows are short-lived login links, so `magic_link` is the right
-- default for them as well as for the column.
ALTER TABLE `magic_links`
  ADD COLUMN `purpose` VARCHAR(32) NOT NULL DEFAULT 'magic_link';
