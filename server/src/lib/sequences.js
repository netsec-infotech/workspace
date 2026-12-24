const db = require('../db');

function getIndianFY(date = new Date()) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const startYear = month >= 3 ? year : year - 1;
  const endYear = startYear + 1;
  return `${String(startYear).slice(-2)}-${String(endYear).slice(-2)}`;
}

async function nextSequence(seqKey, client = null) {
  const executor = client || db;
  const { rows } = await executor.query(
    `INSERT INTO document_sequences (seq_key, current_val)
     VALUES ($1, 1)
     ON CONFLICT (seq_key) DO UPDATE
     SET current_val = document_sequences.current_val + 1,
         updated_at = CURRENT_TIMESTAMP
     RETURNING current_val`,
    [seqKey]
  );
  return Number(rows[0].current_val);
}

async function generateInvoiceNumber(docType = 'invoice', client = null) {
  const now = new Date();
  const fy = getIndianFY(now);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const isQuote = String(docType).toLowerCase() === 'quotation';
  const seqKey = isQuote ? `quotation_${fy}` : `invoice_${fy}`;
  const seq = await nextSequence(seqKey, client);
  return isQuote
    ? `NETSEC/QT/${fy}/${mm}/${String(seq).padStart(3, '0')}`
    : `NETSEC/${fy}/${mm}/${String(seq).padStart(3, '0')}`;
}

async function generateReceiptNumber(client = null) {
  const fy = getIndianFY(new Date());
  const seq = await nextSequence(`receipt_${fy}`, client);
  return `NETSEC/REC/${fy}/${String(seq).padStart(4, '0')}`;
}

async function generateTicketNumber(client = null) {
  const seq = await nextSequence('ticket', client);
  return `TK-${String(seq).padStart(4, '0')}`;
}

async function generateProjectCode(client = null) {
  const seq = await nextSequence('project', client);
  return `PRJ-${String(seq).padStart(3, '0')}`;
}

module.exports = {
  getIndianFY,
  nextSequence,
  generateInvoiceNumber,
  generateReceiptNumber,
  generateTicketNumber,
  generateProjectCode,
};
