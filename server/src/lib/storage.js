const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const STORAGE_DRIVER = (process.env.STORAGE_DRIVER || 'local').toLowerCase();
const MAX_UPLOAD_SIZE_MB = parseInt(process.env.MAX_UPLOAD_SIZE_MB || '20', 10);
const LOCAL_ROOT = path.resolve(
  process.cwd(),
  process.env.STORAGE_LOCAL_DIR || './storage/uploads'
);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
]);

const ALLOWED_EXTENSIONS = new Set([
  '.pdf', '.png', '.jpg', '.jpeg', '.webp', '.gif',
  '.txt', '.csv', '.doc', '.docx', '.xls', '.xlsx', '.zip',
]);

function ensureLocalDir() {
  if (!fs.existsSync(LOCAL_ROOT)) {
    fs.mkdirSync(LOCAL_ROOT, { recursive: true });
  }
}

function sanitizeKey(key) {
  const base = path.basename(String(key || ''));
  if (!base || base === '.' || base === '..') {
    throw new Error('Invalid storage key');
  }
  return base;
}

function resolveLocalPath(storageKey) {
  ensureLocalDir();
  const safeKey = sanitizeKey(storageKey);
  const resolved = path.resolve(LOCAL_ROOT, safeKey);
  if (!resolved.startsWith(LOCAL_ROOT + path.sep)) {
    throw new Error('Path traversal detected');
  }
  return resolved;
}

function validateFile(file) {
  if (!file) throw new Error('No file provided');
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    const err = new Error(`File extension "${ext}" is not allowed`);
    err.status = 400;
    throw err;
  }
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    const err = new Error(`MIME type "${file.mimetype}" is not allowed`);
    err.status = 400;
    throw err;
  }
  if (file.size > MAX_UPLOAD_SIZE_MB * 1024 * 1024) {
    const err = new Error(`File exceeds maximum size of ${MAX_UPLOAD_SIZE_MB} MB`);
    err.status = 400;
    throw err;
  }
}

async function saveBuffer({ buffer, originalName, mimeType }) {
  const ext = path.extname(originalName || '').toLowerCase();
  const storageKey = `${crypto.randomUUID()}${ext}`;
  const checksum = crypto.createHash('sha256').update(buffer).digest('hex');

  if (STORAGE_DRIVER === 's3') {
    throw new Error('S3 storage adapter requires S3 SDK credentials. Set STORAGE_DRIVER=local or configure S3.');
  }

  const targetPath = resolveLocalPath(storageKey);
  await fs.promises.writeFile(targetPath, buffer);

  return {
    storageDriver: 'local',
    storageKey,
    checksum,
    sizeBytes: buffer.length,
    mimeType,
  };
}

async function getReadStream(storageKey, driver = 'local') {
  if (driver === 's3') {
    throw new Error('S3 storage adapter is not configured in this environment');
  }
  const targetPath = resolveLocalPath(storageKey);
  if (!fs.existsSync(targetPath)) {
    const err = new Error('Stored file not found');
    err.status = 404;
    throw err;
  }
  return fs.createReadStream(targetPath);
}

async function deleteFile(storageKey, driver = 'local') {
  if (driver === 's3') {
    throw new Error('S3 storage adapter is not configured in this environment');
  }
  const targetPath = resolveLocalPath(storageKey);
  if (fs.existsSync(targetPath)) {
    await fs.promises.unlink(targetPath);
  }
}

function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

module.exports = {
  STORAGE_DRIVER,
  MAX_UPLOAD_SIZE_MB,
  LOCAL_ROOT,
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
  ensureLocalDir,
  validateFile,
  saveBuffer,
  getReadStream,
  deleteFile,
  formatBytes,
};
