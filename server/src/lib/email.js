const nodemailer = require('nodemailer');
const db = require('../db');
const logger = require('./logger');

const EMAIL_PROVIDER = (process.env.EMAIL_PROVIDER || 'console').toLowerCase();
const EMAIL_FROM = process.env.EMAIL_FROM || 'no-reply@netsecinfotech.com';

let transporter = null;
function getTransporter() {
  if (transporter) return transporter;
  if (EMAIL_PROVIDER === 'smtp') {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: String(process.env.SMTP_SECURE || 'false') === 'true',
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    });
  }
  return transporter;
}

async function logEmail({ to, subject, template, status, errorMsg = null }) {
  try {
    await db.query(
      `INSERT INTO email_logs (recipient, subject, template, provider, status, error_message)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [to, subject, template || 'generic', EMAIL_PROVIDER, status, errorMsg]
    );
  } catch (err) {
    logger.warn('Failed to write email_logs', { error: err.message });
  }
}

async function sendEmail({ to, subject, html, text, template = 'generic', retries = 2 }) {
  if (!to || !subject) throw new Error('Email recipient and subject are required');

  if (EMAIL_PROVIDER !== 'smtp') {
    // Do NOT log sensitive HTML/text bodies (may contain reset links)
    logger.info('Email queued (console driver)', { to, subject, template });
    await logEmail({ to, subject, template, status: 'logged_console' });
    return { delivered: true, provider: EMAIL_PROVIDER };
  }

  const transport = getTransporter();
  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      await transport.sendMail({ from: EMAIL_FROM, to, subject, html, text });
      await logEmail({ to, subject, template, status: 'sent' });
      return { delivered: true, provider: 'smtp' };
    } catch (err) {
      lastError = err;
      logger.warn('Email send failed, retrying', { to, template, attempt, error: err.message });
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  await logEmail({ to, subject, template, status: 'failed', errorMsg: lastError?.message });
  throw lastError;
}

module.exports = { sendEmail, EMAIL_PROVIDER };
