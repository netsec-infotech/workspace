const http = require('http');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');

const app = require('../src/index');
const db = require('../src/db');
const { JWT_SECRET } = require('../src/middleware/auth');

function request(server, { method = 'GET', path: reqPath, headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const payload = body && !(body instanceof Buffer) ? JSON.stringify(body) : body;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path: reqPath,
        method,
        headers: {
          ...(payload && !(payload instanceof Buffer)
            ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
            : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          let json = null;
          try { json = JSON.parse(buf.toString('utf8')); } catch (_) {}
          resolve({ status: res.statusCode, headers: res.headers, buf, json });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

(async () => {
  const server = app.listen(0);
  const results = [];
  const check = async (name, fn) => {
    try {
      await fn();
      results.push({ name, pass: true });
      console.log(`PASS: ${name}`);
    } catch (err) {
      results.push({ name, pass: false, error: err.message });
      console.error(`FAIL: ${name} -> ${err.message}`);
    }
  };

  try {
    const userRes = await db.query('SELECT id, email, username, role, employee_id FROM users ORDER BY id ASC LIMIT 1');
    assert(userRes.rows.length > 0, 'No users found in DB');
    const u = userRes.rows[0];
    const token = jwt.sign(
      { sub: u.id, email: u.email, username: u.username, role: u.role, employee_id: u.employee_id },
      JWT_SECRET,
      { expiresIn: '1h' }
    );
    const authHeader = { Authorization: `Bearer ${token}` };

    await check('GET /api/health returns 200 and live DB connected', async () => {
      const r = await request(server, { path: '/api/health' });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.database, 'connected');
    });

    await check('Unauthenticated GET /api/clients returns 401', async () => {
      const r = await request(server, { path: '/api/clients' });
      assert.strictEqual(r.status, 401);
    });

    await check('Unauthenticated GET /api/stats returns 401', async () => {
      const r = await request(server, { path: '/api/stats' });
      assert.strictEqual(r.status, 401);
    });

    await check('Universal backdoor password rejected with 401', async () => {
      const r = await request(server, {
        method: 'POST',
        path: '/api/auth/login',
        body: { email: u.email, password: 'password123' },
      });
      assert.strictEqual(r.status, 401);
    });

    await check('GET /api/auth/me returns authenticated user without password', async () => {
      const r = await request(server, { path: '/api/auth/me', headers: authHeader });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.id, u.id);
      assert.strictEqual(r.json.password, undefined);
    });

    await check('GET /api/auth/users/:id never leaks password', async () => {
      const r = await request(server, { path: `/api/auth/users/${u.id}`, headers: authHeader });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.password, undefined);
    });

    const getEndpoints = [
      '/api/stats', '/api/files', '/api/tasks', '/api/calendar', '/api/quotations',
      '/api/leaves', '/api/leaves/types', '/api/leaves/balances', '/api/leaves/holidays',
      '/api/hrms/documents', '/api/hrms/policies',
      '/api/performance/cycles', '/api/performance/goals', '/api/performance/reviews',
      '/api/recruitment/jobs', '/api/recruitment/candidates', '/api/recruitment/interviews',
      '/api/notifications', '/api/search?q=ne', '/api/chat/channels',
      '/api/reports/finance/summary', '/api/attendance/organization', '/api/payroll',
      '/api/invoices', '/api/payments', '/api/tickets', '/api/alerts',
      '/api/clients', '/api/projects', '/api/services', '/api/employees',
    ];
    for (const ep of getEndpoints) {
      await check(`GET ${ep} returns 200`, async () => {
        const r = await request(server, { path: ep, headers: authHeader });
        assert.strictEqual(r.status, 200, `got ${r.status}`);
      });
    }

    await check('Real PDF export returns %PDF header', async () => {
      const r = await request(server, { path: '/api/reports/finance/export?format=pdf', headers: authHeader });
      assert.strictEqual(r.status, 200);
      assert(r.buf.slice(0, 4).toString('utf8') === '%PDF', 'Missing PDF header');
    });

    await check('Real CSV export returns text/csv', async () => {
      const r = await request(server, { path: '/api/reports/finance/export?format=csv', headers: authHeader });
      assert.strictEqual(r.status, 200);
      assert(String(r.headers['content-type']).includes('text/csv'));
    });

    await check('Real XLSX export returns spreadsheet bytes', async () => {
      const r = await request(server, { path: '/api/reports/finance/export?format=xlsx', headers: authHeader });
      assert.strictEqual(r.status, 200);
      assert(r.buf.length > 500, 'XLSX buffer too small');
    });

    await check('Real multipart file upload, download, and delete lifecycle', async () => {
      const boundary = '----NetSecSmokeBoundary';
      const bodyStr =
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="category"\r\n\r\nGeneral\r\n` +
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="file"; filename="smoke_test.txt"\r\n` +
        `Content-Type: text/plain\r\n\r\nNetSec Smoke Test Payload\r\n` +
        `--${boundary}--\r\n`;
      const buf = Buffer.from(bodyStr, 'utf8');
      const up = await request(server, {
        method: 'POST',
        path: '/api/files',
        headers: {
          ...authHeader,
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Content-Length': buf.length,
        },
        body: buf,
      });
      assert.strictEqual(up.status, 201);
      const dl = await request(server, { path: `/api/files/${up.json.id}/download`, headers: authHeader });
      assert.strictEqual(dl.status, 200);
      assert.strictEqual(dl.buf.toString('utf8'), 'NetSec Smoke Test Payload');
      const del = await request(server, { method: 'DELETE', path: `/api/files/${up.json.id}`, headers: authHeader });
      assert.strictEqual(del.status, 200);
    });

    await check('Zero remaining Unsplash URLs in backend runtime src', async () => {
      let hits = 0;
      const walk = (d) => {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          const f = path.join(d, e.name);
          if (e.isDirectory()) walk(f);
          else if (e.name.endsWith('.js') && e.name !== 'migrate_production_v1.js') {
            const m = fs.readFileSync(f, 'utf8').match(/images\.unsplash\.com/g);
            if (m) hits += m.length;
          }
        }
      };
      walk(path.join(__dirname, '../src'));
      assert.strictEqual(hits, 0, `Found ${hits} unsplash URLs`);
    });
  } finally {
    server.close();
    await db.pool.end();
  }

  const passed = results.filter((r) => r.pass).length;
  const failed = results.filter((r) => !r.pass).length;
  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed out of ${results.length}`);
  if (failed > 0) process.exit(1);
})();
