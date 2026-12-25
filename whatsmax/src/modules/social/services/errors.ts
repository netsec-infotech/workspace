/**
 * A publish failure that retrying will never fix (missing media, disconnected
 * account, expired token with no refresh path) — port of
 * app/Modules/Social/Exceptions/PermanentPublishException.php. The publisher
 * records the real message immediately and does not burn job retries on it.
 */
export class PermanentPublishError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "PermanentPublishError"
  }
}
