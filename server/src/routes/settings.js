const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate, requireSuperAdmin } = require('../middleware/auth');

const DEFAULT_SETTINGS = {
  companyProfile: {
    companyName: 'NetSec InfoTech',
    gstin: '24ABCDE1234F1Z5',
    email: 'info@netsecinfotech.com',
    pan: 'ABCDE1234F',
    phone: '+91 98255 43210',
    website: 'https://www.netsecinfotech.com',
    address: 'Suite 808, Cyber Plaza\nTech Corridor, Sector 62, Noida\nUttar Pradesh - 201309',
    industry: 'IT Services & Consulting',
    financialYear: 'April - March',
    tagline: 'Secure Today, Stronger Tomorrow',
    logoUrl: '/logo.png',
  },
  generalSettings: {
    appName: 'NetSec InfoTech',
    appUrl: 'https://app.netsecinfotech.com',
    supportEmail: 'support@netsecinfotech.com',
    defaultTimezone: '(GMT+05:30) India Standard Time (IST)',
    defaultLanguage: 'English',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '12 Hour (AM/PM)',
    themeMode: 'Light',
    primaryColor: '#2563EB',
    sidebarStyle: 'Expanded',
    enableCompactMode: false,
    showCompanyTagline: true,
    showSidebarIcons: true,
    enableAnimations: true,
  },
  invoiceConfig: {
    prefix: 'NETSEC',
    startingNumber: 1001,
    invoiceFormat: 'NETSEC/{YYYY}/{0000}',
    defaultPaymentTerms: '30 Days',
    dueDays: 30,
    currency: 'INR - Indian Rupee (₹)',
    enableGst: true,
    showGstBreakdown: true,
    defaultNotes: 'Thank you for your business!',
  },
  taxConfig: {
    gstStatus: 'Registered',
    gstin: '24AAACC7769A1Z9',
    taxType: 'CGST + SGST',
    placeOfSupply: 'Gujarat (24)',
    defaultGstRate: 18,
    pricingType: 'Tax Exclusive',
    reverseCharge: false,
    roundOff: true,
    roundOffType: 'Nearest Rupee (₹1)',
    hsnSacList: [
      { id: '1', code: '852351', description: 'Office 2024 Professional License', rate: 18 },
      { id: '2', code: '998313', description: 'Service Charge', rate: 18 },
      { id: '3', code: '998314', description: 'Online Support', rate: 18 },
    ],
  },
};

// GET /api/settings/preferences — authenticated user's personal preferences ONLY
router.get('/preferences', authenticate, async (req, res) => {
  try {
    const userId = Number(req.user.id);
    const tenantId = Number(req.user.tenant_id || 1);
    const { rows } = await db.query(
      `SELECT appearance_mode, notify_task_assigned, notify_task_deadline,
              notify_task_review, notify_task_approval, notify_general,
              language, timezone, date_format, default_dashboard,
              default_task_view, sidebar_collapsed, updated_at
       FROM user_preferences
       WHERE user_id = $1`,
      [userId]
    );
    if (rows.length > 0) {
      return res.json(rows[0]);
    }
    const inserted = await db.query(
      `INSERT INTO user_preferences (tenant_id, user_id)
       VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET updated_at = user_preferences.updated_at
       RETURNING appearance_mode, notify_task_assigned, notify_task_deadline,
                 notify_task_review, notify_task_approval, notify_general,
                 language, timezone, date_format, default_dashboard,
                 default_task_view, sidebar_collapsed, updated_at`,
      [tenantId, userId]
    );
    return res.json(inserted.rows[0]);
  } catch (err) {
    console.error('Error fetching user preferences:', err);
    res.status(500).json({ error: 'Failed to fetch personal preferences' });
  }
});

// PUT /api/settings/preferences — strictly updates ONLY the logged-in user's own preferences
router.put('/preferences', authenticate, async (req, res) => {
  try {
    const userId = Number(req.user.id);
    const tenantId = Number(req.user.tenant_id || 1);
    const body = req.body || {};
    const validModes = ['light', 'dark', 'system'];
    const appearance = validModes.includes(String(body.appearance_mode || '').toLowerCase())
      ? String(body.appearance_mode).toLowerCase()
      : 'light';

    const { rows } = await db.query(
      `INSERT INTO user_preferences (
         tenant_id, user_id, appearance_mode,
         notify_task_assigned, notify_task_deadline, notify_task_review,
         notify_task_approval, notify_general,
         language, timezone, date_format,
         default_dashboard, default_task_view, sidebar_collapsed, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,CURRENT_TIMESTAMP)
       ON CONFLICT (user_id) DO UPDATE SET
         appearance_mode = EXCLUDED.appearance_mode,
         notify_task_assigned = EXCLUDED.notify_task_assigned,
         notify_task_deadline = EXCLUDED.notify_task_deadline,
         notify_task_review = EXCLUDED.notify_task_review,
         notify_task_approval = EXCLUDED.notify_task_approval,
         notify_general = EXCLUDED.notify_general,
         language = EXCLUDED.language,
         timezone = EXCLUDED.timezone,
         date_format = EXCLUDED.date_format,
         default_dashboard = EXCLUDED.default_dashboard,
         default_task_view = EXCLUDED.default_task_view,
         sidebar_collapsed = EXCLUDED.sidebar_collapsed,
         updated_at = CURRENT_TIMESTAMP
       RETURNING appearance_mode, notify_task_assigned, notify_task_deadline,
                 notify_task_review, notify_task_approval, notify_general,
                 language, timezone, date_format, default_dashboard,
                 default_task_view, sidebar_collapsed, updated_at`,
      [
        tenantId,
        userId,
        appearance,
        body.notify_task_assigned !== undefined ? Boolean(body.notify_task_assigned) : true,
        body.notify_task_deadline !== undefined ? Boolean(body.notify_task_deadline) : true,
        body.notify_task_review !== undefined ? Boolean(body.notify_task_review) : true,
        body.notify_task_approval !== undefined ? Boolean(body.notify_task_approval) : true,
        body.notify_general !== undefined ? Boolean(body.notify_general) : true,
        String(body.language || 'English').slice(0, 40),
        String(body.timezone || 'Asia/Kolkata').slice(0, 80),
        String(body.date_format || 'DD/MM/YYYY').slice(0, 30),
        String(body.default_dashboard || '/').slice(0, 60),
        String(body.default_task_view || 'list').slice(0, 40),
        Boolean(body.sidebar_collapsed),
      ]
    );
    res.json({ success: true, preferences: rows[0] });
  } catch (err) {
    console.error('Error saving user preferences:', err);
    res.status(500).json({ error: 'Failed to save personal preferences' });
  }
});

// GET /api/settings — strictly restricted to Super Admin
router.get('/', authenticate, requireSuperAdmin, async (req, res) => {
  try {
    const { rows } = await db.query("SELECT key, value FROM settings WHERE key IN ('all_settings', 'general', 'company_profile', 'invoice_config', 'tax_configuration')");
    
    let merged = { ...DEFAULT_SETTINGS };
    const allRow = rows.find(r => r.key === 'all_settings');
    if (allRow && allRow.value) {
      merged = { ...merged, ...allRow.value };
    } else {
      rows.forEach(r => {
        if (r.key === 'company_profile') merged.companyProfile = { ...merged.companyProfile, ...r.value };
        if (r.key === 'general') merged.generalSettings = { ...merged.generalSettings, ...r.value };
        if (r.key === 'invoice_config') merged.invoiceConfig = { ...merged.invoiceConfig, ...r.value };
        if (r.key === 'tax_configuration') merged.taxConfig = { ...merged.taxConfig, ...r.value };
      });
    }

    res.json(merged);
  } catch (err) {
    console.error('Error fetching settings:', err);
    res.status(500).json({ error: 'Failed to fetch settings', details: err.message });
  }
});

// GET /api/settings/tax
router.get('/tax', async (req, res) => {
  try {
    const { rows } = await db.query("SELECT value FROM settings WHERE key = 'tax_configuration'");
    if (rows.length > 0 && rows[0].value) {
      return res.json({ success: true, taxConfig: { ...DEFAULT_SETTINGS.taxConfig, ...rows[0].value } });
    }
    return res.json({ success: true, taxConfig: DEFAULT_SETTINGS.taxConfig });
  } catch (err) {
    console.error('Error fetching tax settings:', err);
    res.status(500).json({ error: 'Failed to fetch tax settings', details: err.message });
  }
});

// PUT /api/settings/tax — restricted to Super Admin
router.put('/tax', authenticate, requireSuperAdmin, async (req, res) => {
  try {
    const taxConfig = req.body;
    await db.query(
      `INSERT INTO settings (key, value, updated_at)
       VALUES ('tax_configuration', $1, CURRENT_TIMESTAMP)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP`,
      [JSON.stringify(taxConfig)]
    );
    res.json({ success: true, message: 'Tax configuration saved successfully', taxConfig });
  } catch (err) {
    console.error('Error saving tax settings:', err);
    res.status(500).json({ error: 'Failed to save tax settings', details: err.message });
  }
});

// PUT /api/settings — restricted to Super Admin
router.put('/', authenticate, requireSuperAdmin, async (req, res) => {
  try {
    const payload = req.body;
    
    await db.query(
      `INSERT INTO settings (key, value, updated_at)
       VALUES ('all_settings', $1, CURRENT_TIMESTAMP)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP`,
      [JSON.stringify(payload)]
    );

    if (payload.companyProfile) {
      await db.query(
        `INSERT INTO settings (key, value, updated_at)
         VALUES ('company_profile', $1, CURRENT_TIMESTAMP)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP`,
        [JSON.stringify(payload.companyProfile)]
      );
    }

    if (payload.generalSettings) {
      await db.query(
        `INSERT INTO settings (key, value, updated_at)
         VALUES ('general', $1, CURRENT_TIMESTAMP)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP`,
        [JSON.stringify(payload.generalSettings)]
      );
    }

    if (payload.invoiceConfig) {
      await db.query(
        `INSERT INTO settings (key, value, updated_at)
         VALUES ('invoice_config', $1, CURRENT_TIMESTAMP)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP`,
        [JSON.stringify(payload.invoiceConfig)]
      );
    }

    res.json({ success: true, message: 'Settings saved successfully', settings: payload });
  } catch (err) {
    console.error('Error updating settings:', err);
    res.status(500).json({ error: 'Failed to update settings', details: err.message });
  }
});

// PUT /api/settings/:section — restricted to Super Admin
router.put('/:section', authenticate, requireSuperAdmin, async (req, res) => {
  try {
    const section = req.params.section;
    const data = req.body;

    await db.query(
      `INSERT INTO settings (key, value, updated_at)
       VALUES ($1, $2, CURRENT_TIMESTAMP)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP`,
      [section, JSON.stringify(data)]
    );

    res.json({ success: true, section, data });
  } catch (err) {
    console.error(`Error updating settings section ${req.params.section}:`, err);
    res.status(500).json({ error: 'Failed to update settings section', details: err.message });
  }
});

const DEFAULT_BANK_ACCOUNTS = [
  {
    id: 'bank-1',
    bankName: 'HDFC Bank',
    accountHolder: 'NetSec Infotech Pvt. Ltd.',
    accountNumber: '50200038914567',
    maskedAccountNumber: '**** 4567',
    ifsc: 'HDFC0001234',
    accountType: 'Current',
    branchName: 'Gotri Road Branch',
    branchAddress: 'Alkapuri, Vadodara, Gujarat 390007',
    status: 'Active',
    isDefault: true,
  },
  {
    id: 'bank-2',
    bankName: 'State Bank of India',
    accountHolder: 'NetSec Infotech Pvt. Ltd.',
    accountNumber: '20491028377890',
    maskedAccountNumber: '**** 7890',
    ifsc: 'SBIN0005678',
    accountType: 'Savings',
    branchName: 'Sayajigunj Main Branch',
    branchAddress: 'Sayajigunj, Vadodara, Gujarat 390005',
    status: 'Active',
    isDefault: false,
  },
  {
    id: 'bank-3',
    bankName: 'ICICI Bank',
    accountHolder: 'NetSec Infotech Pvt. Ltd.',
    accountNumber: '003405001234',
    maskedAccountNumber: '**** 1234',
    ifsc: 'ICIC0009012',
    accountType: 'Current',
    branchName: 'Old Padra Road',
    branchAddress: 'Old Padra Road, Vadodara, Gujarat 390020',
    status: 'Inactive',
    isDefault: false,
  },
  {
    id: 'bank-4',
    bankName: 'Axis Bank',
    accountHolder: 'NetSec Infotech Pvt. Ltd.',
    accountNumber: '91802003819876',
    maskedAccountNumber: '**** 9876',
    ifsc: 'UTIB0003456',
    accountType: 'Savings',
    branchName: 'Race Course Circle',
    branchAddress: 'Race Course, Vadodara, Gujarat 390007',
    status: 'Active',
    isDefault: false,
  },
];

// GET /api/settings/bank-accounts
router.get('/bank-accounts', async (req, res) => {
  try {
    const { rows } = await db.query("SELECT value FROM settings WHERE key = 'bank_accounts' LIMIT 1");
    if (rows.length === 0 || !Array.isArray(rows[0].value) || rows[0].value.length === 0) {
      return res.json(DEFAULT_BANK_ACCOUNTS);
    }
    res.json(rows[0].value);
  } catch (err) {
    console.error('Error fetching bank accounts:', err);
    res.json(DEFAULT_BANK_ACCOUNTS);
  }
});

// POST /api/settings/bank-accounts — restricted to Super Admin
router.post('/bank-accounts', authenticate, requireSuperAdmin, async (req, res) => {
  try {
    const accounts = req.body;
    await db.query(
      `INSERT INTO settings (key, value, updated_at)
       VALUES ('bank_accounts', $1, CURRENT_TIMESTAMP)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP`,
      [JSON.stringify(accounts)]
    );
    res.json(accounts);
  } catch (err) {
    console.error('Error updating bank accounts:', err);
    res.status(500).json({ error: 'Failed to update bank accounts' });
  }
});

module.exports = router;
