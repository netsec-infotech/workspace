const express = require('express');
const router = express.Router();
const db = require('../db');
const { isAdmin, isSuperAdmin, hasPermission } = require('../middleware/auth');
const logger = require('../lib/logger');

const MONTH_MAP = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function parseFlexibleDate(value) {
  if (!value) return null;
  const raw = String(value).trim();
  if (!raw) return null;

  // YYYY-MM-DD or ISO timestamp
  const isoMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10) - 1;
    const day = parseInt(isoMatch[3], 10);
    const d = new Date(year, month, day);
    if (!isNaN(d.getTime())) return { date: d, year, month, day };
  }

  // DD MMM YYYY (e.g. "12 Apr 2000")
  const dmyText = raw.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (dmyText) {
    const day = parseInt(dmyText[1], 10);
    const month = MONTH_MAP[dmyText[2].toLowerCase()];
    const year = parseInt(dmyText[3], 10);
    if (month !== undefined) {
      const d = new Date(year, month, day);
      if (!isNaN(d.getTime())) return { date: d, year, month, day };
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyNum = raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
  if (dmyNum) {
    const day = parseInt(dmyNum[1], 10);
    const month = parseInt(dmyNum[2], 10) - 1;
    const year = parseInt(dmyNum[3], 10);
    const d = new Date(year, month, day);
    if (!isNaN(d.getTime())) return { date: d, year, month, day };
  }

  const parsed = new Date(raw);
  if (!isNaN(parsed.getTime())) {
    return {
      date: parsed,
      year: parsed.getFullYear(),
      month: parsed.getMonth(),
      day: parsed.getDate(),
    };
  }
  return null;
}

function getInitials(name) {
  if (!name || !String(name).trim()) return 'NS';
  const parts = String(name).trim().split(/\s+/);
  return parts.length >= 2
    ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    : parts[0].slice(0, 2).toUpperCase();
}

function sanitizeEmployee(row, includeSensitive) {
  const base = {
    id: String(row.id),
    employeeId: row.employee_id || `EMP-${row.id}`,
    name: row.name || 'Unnamed Employee',
    email: row.email || '',
    designation: row.designation || 'Team Member',
    department: row.department || 'Unassigned',
    workType: row.work_type || 'Office',
    joiningDate: row.joining_date || '',
    experience: row.experience || '',
    status: row.status || 'Active',
    role: row.role || 'Employee',
    accessLevel: row.access_level || '',
    tags: Array.isArray(row.tags) ? row.tags : [],
    avatarImg: row.avatar_img || null,
    avatarInitials: row.avatar_initials || getInitials(row.name),
    avatarBg: row.avatar_bg || 'bg-blue-600',
    reportingManager: row.reporting_manager || '',
    location: row.location || '',
    employmentType: row.employment_type || 'Full Time',
    isVirtualRoot: false,
    source: 'employees',
  };

  if (includeSensitive) {
    return {
      ...base,
      phone: row.phone || '',
      alternatePhone: row.alternate_phone || '',
      dob: row.dob || '',
      gender: row.gender || '',
      address: row.address || '',
      city: row.city || '',
      state: row.state || '',
      country: row.country || 'India',
      monthlySalary: row.monthly_salary || '',
      annualCtc: row.annual_ctc || '',
      performanceScore: row.performance_score ?? null,
      performanceRating: row.performance_rating || '',
    };
  }

  return base;
}

function isActiveStatus(status) {
  const s = String(status || 'Active').trim().toLowerCase();
  return s !== 'inactive' && s !== 'terminated' && s !== 'exited' && s !== 'resigned';
}

function buildHierarchy(employeeRows, superAdminRow, { includeInactive = false, includeSensitive = false } = {}) {
  const filteredRows = includeInactive
    ? employeeRows
    : employeeRows.filter((r) => isActiveStatus(r.status));

  const nodes = filteredRows.map((row) => sanitizeEmployee(row, includeSensitive));

  // Build lookup indexes by normalized employeeId and name
  const byId = new Map();
  const byEmployeeId = new Map();
  const byName = new Map();

  for (const n of nodes) {
    byId.set(n.id, n);
    if (n.employeeId) byEmployeeId.set(n.employeeId.trim().toLowerCase(), n);
    const normName = n.name.trim().toLowerCase();
    if (!byName.has(normName)) byName.set(normName, n);
  }

  // Resolve parent pointer for each employee
  const rawParentById = new Map();
  const rawChildCount = new Map();

  for (const n of nodes) {
    rawChildCount.set(n.id, 0);
  }

  for (const n of nodes) {
    const mgrKey = String(n.reportingManager || '').trim().toLowerCase();
    let parent = null;
    if (mgrKey) {
      parent = byEmployeeId.get(mgrKey) || byName.get(mgrKey) || null;
      if (parent && parent.id === n.id) parent = null; // ignore self-reference
    }
    rawParentById.set(n.id, parent ? parent.id : null);
    if (parent) {
      rawChildCount.set(parent.id, (rawChildCount.get(parent.id) || 0) + 1);
    }
  }

  // Detect and break cycles deterministically
  const cycleBrokenLinks = [];
  const visitState = new Map(); // 0/undefined = unvisited, 1 = visiting, 2 = done

  function scoreRootCandidate(node) {
    const dept = String(node.department || '').toLowerCase();
    const desig = String(node.designation || '').toLowerCase();
    const role = String(node.role || '').toLowerCase();
    let score = (rawChildCount.get(node.id) || 0) * 10;
    if (dept.includes('executive') || dept.includes('management')) score += 20;
    if (desig.includes('ceo') || desig.includes('director') || desig.includes('head') || desig.includes('manager')) score += 10;
    if (role.includes('admin') || role.includes('lead')) score += 5;
    return score;
  }

  for (const n of nodes) {
    if (visitState.get(n.id) === 2) continue;
    const path = [];
    const pathIndex = new Map();
    let cur = n.id;

    while (cur && visitState.get(cur) !== 2) {
      if (pathIndex.has(cur)) {
        // Found a cycle slice
        const cycleIds = path.slice(pathIndex.get(cur));
        // Promote highest-scoring candidate in the cycle to root (detach its parent)
        cycleIds.sort((a, b) => {
          const diff = scoreRootCandidate(byId.get(b)) - scoreRootCandidate(byId.get(a));
          if (diff !== 0) return diff;
          return Number(a) - Number(b);
        });
        const promoteId = cycleIds[0];
        const formerParentId = rawParentById.get(promoteId);
        rawParentById.set(promoteId, null);
        cycleBrokenLinks.push({
          employeeId: byId.get(promoteId)?.employeeId,
          employeeName: byId.get(promoteId)?.name,
          detachedFrom: formerParentId ? byId.get(formerParentId)?.name : null,
        });
        break;
      }
      pathIndex.set(cur, path.length);
      path.push(cur);
      visitState.set(cur, 1);
      cur = rawParentById.get(cur);
    }

    for (const id of path) {
      visitState.set(id, 2);
    }
  }

  // Optional virtual root from active Super Admin in users table (when not already in employees)
  let virtualRoot = null;
  if (superAdminRow) {
    const adminNameKey = String(superAdminRow.name || '').trim().toLowerCase();
    const adminEmpIdKey = String(superAdminRow.employee_id || '').trim().toLowerCase();
    const alreadyExists =
      (adminEmpIdKey && byEmployeeId.has(adminEmpIdKey)) ||
      (adminNameKey && byName.has(adminNameKey));

    if (!alreadyExists) {
      virtualRoot = {
        id: `admin-${superAdminRow.id}`,
        employeeId: superAdminRow.employee_id || 'ORG-HEAD',
        name: superAdminRow.name || 'Organization Head',
        email: superAdminRow.email || '',
        designation: superAdminRow.designation || 'Super Administrator',
        department: superAdminRow.department || 'Executive',
        workType: 'Office',
        joiningDate: '',
        experience: '',
        status: superAdminRow.status || 'Active',
        role: superAdminRow.role || 'Super Admin',
        accessLevel: 'Executive',
        tags: [{ text: 'Organization Head', color: 'bg-blue-50 text-blue-700' }],
        avatarImg: superAdminRow.avatar_img || null,
        avatarInitials: getInitials(superAdminRow.name),
        avatarBg: 'bg-[#00194b]',
        reportingManager: '',
        location: superAdminRow.location || '',
        employmentType: 'Full Time',
        isVirtualRoot: true,
        source: 'users',
      };
    }
  }

  // Build adjacency list & attach manager IDs
  const allNodes = virtualRoot ? [virtualRoot, ...nodes] : [...nodes];
  const nodeMap = new Map(allNodes.map((n) => [n.id, n]));
  const childrenMap = new Map(allNodes.map((n) => [n.id, []]));

  for (const n of nodes) {
    let parentId = rawParentById.get(n.id);
    if (!parentId && virtualRoot) {
      parentId = virtualRoot.id;
    }
    n.resolvedManagerId = parentId || null;
    if (parentId && childrenMap.has(parentId)) {
      childrenMap.get(parentId).push(n.id);
    }
  }

  if (virtualRoot) {
    virtualRoot.resolvedManagerId = null;
  }

  // Compute direct & recursive report counts
  const totalCache = new Map();
  function computeTotalReports(id) {
    if (totalCache.has(id)) return totalCache.get(id);
    const kids = childrenMap.get(id) || [];
    let total = kids.length;
    for (const k of kids) {
      total += computeTotalReports(k);
    }
    totalCache.set(id, total);
    return total;
  }

  for (const n of allNodes) {
    const kids = childrenMap.get(n.id) || [];
    n.directReportsCount = kids.length;
    n.totalReportsCount = computeTotalReports(n.id);
    n.directReportIds = kids;
    if (n.resolvedManagerId && nodeMap.has(n.resolvedManagerId)) {
      n.resolvedManagerName = nodeMap.get(n.resolvedManagerId).name;
    } else {
      n.resolvedManagerName = n.reportingManager || null;
    }
  }

  const rootIds = allNodes.filter((n) => !n.resolvedManagerId).map((n) => n.id);

  const departments = [...new Set(nodes.map((n) => n.department).filter(Boolean))].sort();
  const designations = [...new Set(nodes.map((n) => n.designation).filter(Boolean))].sort();
  const managers = allNodes
    .filter((n) => n.directReportsCount > 0)
    .map((n) => ({ id: n.id, name: n.name, employeeId: n.employeeId }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    nodes: allNodes,
    rootIds,
    meta: {
      totalEmployees: nodes.length,
      totalNodes: allNodes.length,
      activeCount: employeeRows.filter((r) => isActiveStatus(r.status)).length,
      inactiveCount: employeeRows.filter((r) => !isActiveStatus(r.status)).length,
      departmentsCount: departments.length,
      managersCount: managers.length,
      hasVirtualRoot: Boolean(virtualRoot),
      cycleBrokenLinks,
      includeInactive,
      includeSensitive,
    },
    facets: {
      departments,
      designations,
      managers,
    },
  };
}

let announcementsReady = false;
async function ensureAnnouncementsTable() {
  if (announcementsReady) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS announcements (
      id SERIAL PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      content TEXT NOT NULL,
      category VARCHAR(80) DEFAULT 'General',
      priority VARCHAR(30) DEFAULT 'Normal',
      is_pinned BOOLEAN DEFAULT FALSE,
      created_by_id INT,
      created_by_name VARCHAR(150),
      created_by_role VARCHAR(100),
      expires_at TIMESTAMP WITH TIME ZONE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);
  announcementsReady = true;
}

// GET /api/organization/tree
router.get('/tree', async (req, res) => {
  try {
    if (!isSuperAdmin(req.user) && !hasPermission(req.user, 'org_employee_tree', 'view')) {
      return res.status(403).json({ error: 'Forbidden: missing org_employee_tree:view permission' });
    }
    const includeInactive = String(req.query.includeInactive || 'false').toLowerCase() === 'true';
    const privileged = isSuperAdmin(req.user) || hasPermission(req.user, 'employees', 'edit');

    const [empRes, adminRes] = await Promise.all([
      db.query('SELECT * FROM employees ORDER BY id ASC'),
      db.query(
        `SELECT id, employee_id, name, email, role, designation, department, avatar_img, location, status
         FROM users
         WHERE LOWER(role) IN ('super admin', 'super administrator')
           AND LOWER(COALESCE(status, 'active')) = 'active'
         ORDER BY id ASC
         LIMIT 1`
      ),
    ]);

    const payload = buildHierarchy(empRes.rows, adminRes.rows[0] || null, {
      includeInactive,
      includeSensitive: privileged,
    });

    res.json(payload);
  } catch (err) {
    logger.error('Error building organization tree', { error: err.message });
    res.status(500).json({ error: 'Failed to load organization tree' });
  }
});

// GET /api/organization/departments
router.get('/departments', async (req, res) => {
  try {
    if (
      !isSuperAdmin(req.user) &&
      !hasPermission(req.user, 'org_department_tree', 'view') &&
      !hasPermission(req.user, 'org_department_directory', 'view')
    ) {
      return res.status(403).json({ error: 'Forbidden: missing department view permission' });
    }
    const includeInactive = String(req.query.includeInactive || 'false').toLowerCase() === 'true';
    const privileged = isSuperAdmin(req.user) || hasPermission(req.user, 'employees', 'edit');

    const { rows } = await db.query('SELECT * FROM employees ORDER BY id ASC');
    const filtered = includeInactive ? rows : rows.filter((r) => isActiveStatus(r.status));
    const deptMap = new Map();

    for (const row of filtered) {
      const emp = sanitizeEmployee(row, privileged);
      const deptName = emp.department || 'Unassigned';
      if (!deptMap.has(deptName)) {
        deptMap.set(deptName, []);
      }
      deptMap.get(deptName).push(emp);
    }

    const departments = [];
    for (const [name, members] of deptMap.entries()) {
      // Infer department head: highest title priority or member who manages others in the dept
      const rankScore = (m) => {
        const d = `${m.designation} ${m.role}`.toLowerCase();
        let score = 0;
        if (d.includes('head') || d.includes('director') || d.includes('vp')) score += 40;
        else if (d.includes('manager')) score += 30;
        else if (d.includes('lead') || d.includes('senior')) score += 20;
        const managedInDept = members.filter(
          (other) => other.id !== m.id && String(other.reportingManager || '').trim().toLowerCase() === m.name.trim().toLowerCase()
        ).length;
        return score + managedInDept * 15;
      };

      const sortedMembers = [...members].sort((a, b) => rankScore(b) - rankScore(a) || a.name.localeCompare(b.name));
      const head = sortedMembers[0] || null;
      const activeCount = members.filter((m) => isActiveStatus(m.status)).length;
      const designCounts = {};
      for (const m of members) {
        designCounts[m.designation] = (designCounts[m.designation] || 0) + 1;
      }

      departments.push({
        id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        name,
        head,
        memberCount: members.length,
        activeCount,
        inactiveCount: members.length - activeCount,
        designations: Object.entries(designCounts).map(([title, count]) => ({ title, count })),
        members: sortedMembers,
      });
    }

    departments.sort((a, b) => b.memberCount - a.memberCount || a.name.localeCompare(b.name));

    res.json({
      totalDepartments: departments.length,
      totalEmployees: filtered.length,
      departments,
    });
  } catch (err) {
    logger.error('Error fetching organization departments', { error: err.message });
    res.status(500).json({ error: 'Failed to load department directory' });
  }
});

// GET /api/organization/birthdays
router.get('/birthdays', async (req, res) => {
  try {
    if (!isSuperAdmin(req.user) && !hasPermission(req.user, 'org_birthday_folks', 'view')) {
      return res.status(403).json({ error: 'Forbidden: missing org_birthday_folks:view permission' });
    }
    const privileged = isSuperAdmin(req.user) || hasPermission(req.user, 'employees', 'edit');
    const { rows } = await db.query('SELECT * FROM employees ORDER BY name ASC');
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const birthdays = [];
    for (const row of rows) {
      if (!isActiveStatus(row.status)) continue;
      const parsed = parseFlexibleDate(row.dob);
      if (!parsed) continue;

      let nextBirthday = new Date(now.getFullYear(), parsed.month, parsed.day);
      if (nextBirthday < todayStart) {
        nextBirthday = new Date(now.getFullYear() + 1, parsed.month, parsed.day);
      }
      const daysUntil = Math.round((nextBirthday.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24));
      const emp = sanitizeEmployee(row, false);

      birthdays.push({
        ...emp,
        birthMonth: parsed.month + 1,
        birthDay: parsed.day,
        birthMonthLabel: nextBirthday.toLocaleDateString('en-US', { month: 'long' }),
        displayDate: nextBirthday.toLocaleDateString('en-US', { day: '2-digit', month: 'short' }),
        daysUntil,
        isToday: daysUntil === 0,
        isThisMonth: parsed.month === now.getMonth(),
        ...(privileged ? { dob: row.dob } : {}),
      });
    }

    birthdays.sort((a, b) => a.daysUntil - b.daysUntil || a.name.localeCompare(b.name));

    res.json({
      todayCount: birthdays.filter((b) => b.isToday).length,
      thisMonthCount: birthdays.filter((b) => b.isThisMonth).length,
      totalCount: birthdays.length,
      currentMonth: now.getMonth() + 1,
      birthdays,
    });
  } catch (err) {
    logger.error('Error fetching birthdays', { error: err.message });
    res.status(500).json({ error: 'Failed to load birthdays' });
  }
});

// GET /api/organization/new-hires
router.get('/new-hires', async (req, res) => {
  try {
    if (!isSuperAdmin(req.user) && !hasPermission(req.user, 'org_new_hires', 'view')) {
      return res.status(403).json({ error: 'Forbidden: missing org_new_hires:view permission' });
    }
    const privileged = isSuperAdmin(req.user) || hasPermission(req.user, 'employees', 'edit');
    const { rows } = await db.query('SELECT * FROM employees ORDER BY id DESC');
    const now = new Date();

    const hires = [];
    for (const row of rows) {
      if (!isActiveStatus(row.status)) continue;
      const parsed = parseFlexibleDate(row.joining_date);
      const emp = sanitizeEmployee(row, privileged);
      const daysSinceJoining = parsed
        ? Math.max(0, Math.floor((now.getTime() - parsed.date.getTime()) / (1000 * 60 * 60 * 24)))
        : null;

      hires.push({
        ...emp,
        joinedTimestamp: parsed ? parsed.date.getTime() : 0,
        formattedJoiningDate: parsed
          ? parsed.date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
          : row.joining_date || 'N/A',
        daysSinceJoining,
        isLast30Days: daysSinceJoining !== null && daysSinceJoining <= 30,
        isLast90Days: daysSinceJoining !== null && daysSinceJoining <= 90,
      });
    }

    hires.sort((a, b) => b.joinedTimestamp - a.joinedTimestamp || Number(b.id) - Number(a.id));

    res.json({
      last30DaysCount: hires.filter((h) => h.isLast30Days).length,
      last90DaysCount: hires.filter((h) => h.isLast90Days).length,
      totalCount: hires.length,
      hires,
    });
  } catch (err) {
    logger.error('Error fetching new hires', { error: err.message });
    res.status(500).json({ error: 'Failed to load new hires' });
  }
});

// ==================== ANNOUNCEMENTS ====================

// GET /api/organization/announcements
router.get('/announcements', async (req, res) => {
  try {
    if (!isSuperAdmin(req.user) && !hasPermission(req.user, 'org_announcements', 'view')) {
      return res.status(403).json({ error: 'Forbidden: missing org_announcements:view permission' });
    }
    await ensureAnnouncementsTable();
    const { rows } = await db.query(
      `SELECT * FROM announcements
       ORDER BY is_pinned DESC, created_at DESC`
    );
    res.json(rows);
  } catch (err) {
    logger.error('Error fetching announcements', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
});

// POST /api/organization/announcements
router.post('/announcements', async (req, res) => {
  try {
    if (!isSuperAdmin(req.user) && !hasPermission(req.user, 'org_announcements', 'create')) {
      return res.status(403).json({ error: 'Forbidden: missing org_announcements:create permission' });
    }
    await ensureAnnouncementsTable();
    const { title, content, category = 'General', priority = 'Normal', is_pinned = false, expires_at = null } = req.body;
    if (!title || !String(title).trim() || !content || !String(content).trim()) {
      return res.status(400).json({ error: 'Title and content are required' });
    }

    const { rows } = await db.query(
      `INSERT INTO announcements (title, content, category, priority, is_pinned, created_by_id, created_by_name, created_by_role, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        String(title).trim(),
        String(content).trim(),
        category,
        priority,
        Boolean(is_pinned),
        req.user.id,
        req.user.name,
        req.user.role,
        expires_at || null,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    logger.error('Error creating announcement', { error: err.message });
    res.status(500).json({ error: 'Failed to create announcement' });
  }
});

// PATCH /api/organization/announcements/:id/pin
router.patch('/announcements/:id/pin', async (req, res) => {
  try {
    if (!isSuperAdmin(req.user) && !hasPermission(req.user, 'org_announcements', 'edit')) {
      return res.status(403).json({ error: 'Forbidden: missing org_announcements:edit permission' });
    }
    await ensureAnnouncementsTable();
    const { rows } = await db.query(
      `UPDATE announcements
       SET is_pinned = NOT is_pinned, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING *`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Announcement not found' });
    res.json(rows[0]);
  } catch (err) {
    logger.error('Error pinning announcement', { error: err.message });
    res.status(500).json({ error: 'Failed to update announcement' });
  }
});

// DELETE /api/organization/announcements/:id
router.delete('/announcements/:id', async (req, res) => {
  try {
    if (!isSuperAdmin(req.user) && !hasPermission(req.user, 'org_announcements', 'delete')) {
      return res.status(403).json({ error: 'Forbidden: missing org_announcements:delete permission' });
    }
    await ensureAnnouncementsTable();
    const { rowCount } = await db.query('DELETE FROM announcements WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Announcement not found' });
    res.json({ success: true });
  } catch (err) {
    logger.error('Error deleting announcement', { error: err.message });
    res.status(500).json({ error: 'Failed to delete announcement' });
  }
});

module.exports = router;
module.exports._helpers = { parseFlexibleDate, buildHierarchy, sanitizeEmployee };
