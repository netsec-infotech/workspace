const express = require('express');
const router = express.Router();
const multer = require('multer');
const crypto = require('crypto');
const db = require('../db');
const { authenticate, isAdmin } = require('../middleware/auth');
const storage = require('../lib/storage');
const { logAudit } = require('../lib/audit');
const logger = require('../lib/logger');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: storage.MAX_UPLOAD_SIZE_MB * 1024 * 1024 },
});

function formatFileRow(row) {
  return {
    id: row.id,
    fileUuid: row.file_uuid,
    name: row.original_name,
    category: row.category,
    module: row.module,
    entityType: row.entity_type,
    entityId: row.entity_id,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    size: storage.formatBytes(Number(row.size_bytes)),
    visibility: row.visibility,
    uploadedBy: row.uploaded_by || 'System',
    ownerId: row.owner_id,
    uploadedAt: row.created_at ? new Date(row.created_at).toISOString().split('T')[0] : null,
    downloadUrl: `/api/files/${row.id}/download`,
    type: row.mime_type?.startsWith('image/')
      ? 'image'
      : row.mime_type === 'application/pdf'
        ? 'pdf'
        : row.mime_type?.includes('sheet') || row.mime_type?.includes('excel') || row.mime_type === 'text/csv'
          ? 'sheet'
          : 'file',
  };
}

// GET /api/files
router.get('/', authenticate, async (req, res) => {
  try {
    const { category, module: mod, entity_id: entityId, search } = req.query;
    let query = 'SELECT * FROM files WHERE 1=1';
    const params = [];

    if (!isAdmin(req.user)) {
      params.push(req.user.id);
      query += ` AND (visibility = 'organization' OR owner_id = $${params.length})`;
    }
    if (category && category !== 'All') {
      params.push(category);
      query += ` AND category = $${params.length}`;
    }
    if (mod) {
      params.push(mod);
      query += ` AND module = $${params.length}`;
    }
    if (entityId) {
      params.push(String(entityId));
      query += ` AND entity_id = $${params.length}`;
    }
    if (search) {
      params.push(`%${search}%`);
      query += ` AND (original_name ILIKE $${params.length} OR category ILIKE $${params.length})`;
    }

    query += ' ORDER BY created_at DESC';
    const { rows } = await db.query(query, params);
    res.json(rows.map(formatFileRow));
  } catch (err) {
    logger.error('Error fetching files', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch files' });
  }
});

// POST /api/files (real multipart upload)
router.post('/', authenticate, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'File is required (multipart field name: "file")' });
    }
    storage.validateFile(req.file);

    const saved = await storage.saveBuffer({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
    });

    const fileUuid = crypto.randomUUID();
    const {
      category = 'General',
      module: mod = 'files',
      entity_type: entityType = null,
      entity_id: entityId = null,
      visibility = 'organization',
    } = req.body || {};

    const { rows } = await db.query(
      `INSERT INTO files (
        file_uuid, original_name, storage_key, storage_driver, mime_type,
        size_bytes, checksum, category, module, entity_type, entity_id,
        visibility, owner_id, uploaded_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      RETURNING *`,
      [
        fileUuid,
        req.file.originalname,
        saved.storageKey,
        saved.storageDriver,
        saved.mimeType,
        saved.sizeBytes,
        saved.checksum,
        category,
        mod,
        entityType,
        entityId ? String(entityId) : null,
        visibility === 'private' ? 'private' : 'organization',
        req.user.id,
        req.user.name,
      ]
    );

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'FILE_UPLOADED',
      entityType: 'file',
      entityId: rows[0].id,
      metadata: { name: req.file.originalname, size: saved.sizeBytes, module: mod },
      ipAddress: req.ip,
    });

    res.status(201).json(formatFileRow(rows[0]));
  } catch (err) {
    logger.error('Error uploading file', { error: err.message });
    const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 400 : 500);
    res.status(status).json({ error: err.message || 'Failed to upload file' });
  }
});

// GET /api/files/:id/download (authenticated download)
router.get('/:id/download', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const isNum = /^\d+$/.test(String(id));
    const { rows } = isNum
      ? await db.query('SELECT * FROM files WHERE id = $1', [parseInt(id, 10)])
      : await db.query('SELECT * FROM files WHERE file_uuid = $1', [id]);

    if (rows.length === 0) return res.status(404).json({ error: 'File not found' });
    const file = rows[0];

    if (file.visibility === 'private' && file.owner_id !== req.user.id && !isAdmin(req.user)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const stream = await storage.getReadStream(file.storage_key, file.storage_driver);
    res.setHeader('Content-Type', file.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.original_name)}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    stream.pipe(res);
  } catch (err) {
    logger.error('Error downloading file', { error: err.message });
    res.status(err.status || 500).json({ error: err.message || 'Failed to download file' });
  }
});

// DELETE /api/files/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await db.query('SELECT * FROM files WHERE id = $1', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'File not found' });
    const file = rows[0];

    if (file.owner_id !== req.user.id && !isAdmin(req.user)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    await storage.deleteFile(file.storage_key, file.storage_driver).catch((e) => {
      logger.warn('Physical file delete warning', { error: e.message });
    });
    await db.query('DELETE FROM files WHERE id = $1', [file.id]);

    await logAudit({
      userId: req.user.id,
      actorName: req.user.name,
      actorEmail: req.user.email,
      action: 'FILE_DELETED',
      entityType: 'file',
      entityId: file.id,
      metadata: { name: file.original_name },
      ipAddress: req.ip,
    });

    res.json({ message: 'File deleted successfully' });
  } catch (err) {
    logger.error('Error deleting file', { error: err.message });
    res.status(500).json({ error: 'Failed to delete file' });
  }
});

module.exports = router;
