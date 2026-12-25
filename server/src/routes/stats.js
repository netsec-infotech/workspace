const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate, isAdmin, isSuperAdmin } = require('../middleware/auth');
const logger = require('../lib/logger');

function timeAgo(ts) {
  if (!ts) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function resolveDashboardRole(user) {
  if (!user) return 'employee';
  if (isSuperAdmin(user)) return 'super_admin';
  const r = String(user.role || '').trim().toLowerCase();
  if (r === 'admin' || r === 'administrator') return 'admin';
  if (r.includes('hr')) return 'hr';
  if (r.includes('team leader') || r.includes('team lead') || r === 'lead') return 'team_leader';
  if (r.includes('manager')) return 'manager';
  return 'employee';
}

async function safeQuery(sql, params = []) {
  try {
    const r = await db.query(sql, params);
    return r.rows;
  } catch (_) {
    return [];
  }
}

// GET /api/stats/role-dashboard — Strictly role-scoped, live PostgreSQL dashboard data
router.get('/role-dashboard', authenticate, async (req, res) => {
  try {
    const roleKey = resolveDashboardRole(req.user);
    const tenantId = Number(req.user.tenant_id || 1);
    const uid = Number(req.user.id);
    const uname = String(req.user.name || '').toLowerCase();
    const uDept = req.user.department ? String(req.user.department).trim() : null;

    // EMPLOYEE DASHBOARD — strictly own assigned work ONLY
    if (roleKey === 'employee') {
      const arrId = JSON.stringify([{ id: uid }]);
      const arrName = JSON.stringify([{ name: req.user.name }]);
      const myTasks = await safeQuery(
        `SELECT t.id, t.task_code, t.title, t.project_name, t.priority, t.status, t.progress,
                t.due_date, t.start_date, t.reviewer_name, t.latest_review_comment, t.actual_hours,
                t.estimated_hours, t.checklist, t.created_at,
                (SELECT COUNT(*)::int FROM tasks s WHERE s.parent_task_id = t.id AND NOT COALESCE(s.is_archived, FALSE)) AS subtask_count,
                (SELECT COUNT(*)::int FROM tasks s WHERE s.parent_task_id = t.id AND NOT COALESCE(s.is_archived, FALSE) AND UPPER(s.status) = 'COMPLETED') AS subtask_completed_count
         FROM tasks t
         WHERE t.tenant_id = $1 AND NOT COALESCE(t.is_archived, FALSE) AND t.parent_task_id IS NULL
           AND (
             t.assignee_id = $2
             OR LOWER(COALESCE(t.assignee_name, '')) = $3
             OR COALESCE(t.assignees, '[]'::jsonb) @> $4::jsonb
             OR COALESCE(t.assignees, '[]'::jsonb) @> $5::jsonb
             OR EXISTS (SELECT 1 FROM tasks st WHERE st.parent_task_id = t.id AND st.assignee_id = $2)
             OR EXISTS (SELECT 1 FROM task_checklist_items ci WHERE ci.task_id = t.id AND ci.assignee_id = $2)
           )
         ORDER BY t.updated_at DESC NULLS LAST, t.id DESC`,
        [tenantId, uid, uname, arrId, arrName]
      );

      const todayStr = new Date().toISOString().slice(0, 10);
      const countStatus = (list, fn) => list.filter(fn).length;
      const myStats = {
        total: myTasks.length,
        todo: countStatus(myTasks, (t) => ['TO DO', 'OPEN'].includes(String(t.status || '').toUpperCase())),
        inProgress: countStatus(myTasks, (t) => String(t.status || '').toUpperCase() === 'IN PROGRESS'),
        inReview: countStatus(myTasks, (t) => ['IN REVIEW', 'UNDER REVIEW'].includes(String(t.status || '').toUpperCase())),
        changesRequested: countStatus(myTasks, (t) => String(t.status || '').toUpperCase() === 'CHANGES REQUESTED'),
        completed: countStatus(myTasks, (t) => String(t.status || '').toUpperCase() === 'COMPLETED'),
        overdue: countStatus(myTasks, (t) => {
          const s = String(t.status || '').toUpperCase();
          return s !== 'COMPLETED' && s !== 'CANCELLED' && t.due_date && String(t.due_date).slice(0, 10) < todayStr;
        }),
      };

      const avgProgress = myTasks.length > 0
        ? Math.round(myTasks.reduce((a, t) => a + Number(t.progress || 0), 0) / myTasks.length)
        : 0;
      const subTotal = myTasks.reduce((a, t) => a + Number(t.subtask_count || 0), 0);
      const subDone = myTasks.reduce((a, t) => a + Number(t.subtask_completed_count || 0), 0);
      const chkRows = await safeQuery(
        `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE is_completed = TRUE)::int AS done
         FROM task_checklist_items WHERE tenant_id = $1 AND assignee_id = $2`,
        [tenantId, uid]
      );
      const chkTotal = chkRows[0]?.total || 0;
      const chkDone = chkRows[0]?.done || 0;
      const loggedHours = myTasks.reduce((a, t) => a + Number(t.actual_hours || 0), 0);
      const estHours = myTasks.reduce((a, t) => a + Number(t.estimated_hours || 0), 0);

      const notifications = await safeQuery(
        `SELECT id, category, title, message, link, is_read, created_at
         FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 8`,
        [uid]
      );

      return res.json({
        dashboardRole: 'employee',
        user: { id: uid, name: req.user.name, role: req.user.role, department: uDept },
        myStats,
        progress: {
          taskCompletionPct: myStats.total > 0 ? Math.round((myStats.completed / myStats.total) * 100) : 0,
          avgProgress,
          subtaskTotal: subTotal,
          subtaskDone: subDone,
          subtaskPct: subTotal > 0 ? Math.round((subDone / subTotal) * 100) : 0,
          checklistTotal: chkTotal,
          checklistDone: chkDone,
          checklistPct: chkTotal > 0 ? Math.round((chkDone / chkTotal) * 100) : 0,
          loggedHours,
          estimatedHours: estHours,
        },
        recentTasks: myTasks.slice(0, 6),
        todayTasks: myTasks.filter((t) => t.due_date && String(t.due_date).slice(0, 10) === todayStr).slice(0, 5),
        upcomingDeadlines: myTasks
          .filter((t) => t.due_date && String(t.due_date).slice(0, 10) >= todayStr && String(t.status || '').toUpperCase() !== 'COMPLETED')
          .sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))
          .slice(0, 5),
        attentionTasks: myTasks.filter((t) => {
          const s = String(t.status || '').toUpperCase();
          return s === 'CHANGES REQUESTED' || (s !== 'COMPLETED' && t.due_date && String(t.due_date).slice(0, 10) < todayStr);
        }).slice(0, 5),
        notifications,
      });
    }

    // Shared real DB aggregates for Super Admin, Admin, Manager, HR, Team Leader
    const [allUsers, allProjects, allTasks, deptRows, activityRows] = await Promise.all([
      safeQuery('SELECT id, name, department, role, status, created_at FROM users'),
      safeQuery('SELECT id, title, client_name, status, progress, due_date, created_at FROM projects ORDER BY id DESC'),
      safeQuery(
        `SELECT id, task_code, title, project_name, status, priority, progress, department,
                assignee_id, assignee_name, reviewer_id, reviewer_name, due_date, submitted_at, approved_at
         FROM tasks WHERE tenant_id = $1 AND NOT COALESCE(is_archived, FALSE) AND parent_task_id IS NULL
         ORDER BY updated_at DESC NULLS LAST, id DESC`,
        [tenantId]
      ),
      safeQuery(
        `SELECT COALESCE(NULLIF(department, ''), 'Unassigned') AS department,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE LOWER(COALESCE(status, 'Active')) <> 'inactive')::int AS active
         FROM users GROUP BY 1 ORDER BY total DESC`
      ),
      safeQuery(
        `SELECT id, actor_name, action, entity_type, created_at
         FROM audit_logs ORDER BY created_at DESC LIMIT 8`
      ),
    ]);

    // Scope users & tasks for Manager / Team Leader by department when set
    const isScopedLead = (roleKey === 'manager' || roleKey === 'team_leader') && uDept;
    const scopedUsers = isScopedLead
      ? allUsers.filter((u) => String(u.department || '').toLowerCase() === uDept.toLowerCase())
      : allUsers;
    const scopedTasks = isScopedLead
      ? allTasks.filter((t) =>
          String(t.department || '').toLowerCase() === uDept.toLowerCase() ||
          Number(t.reviewer_id) === uid ||
          Number(t.assignee_id) === uid
        )
      : allTasks;

    const todayStr = new Date().toISOString().slice(0, 10);
    const taskOverview = {
      total: scopedTasks.length,
      todo: scopedTasks.filter((t) => ['TO DO', 'OPEN'].includes(String(t.status || '').toUpperCase())).length,
      inProgress: scopedTasks.filter((t) => String(t.status || '').toUpperCase() === 'IN PROGRESS').length,
      inReview: scopedTasks.filter((t) => ['IN REVIEW', 'UNDER REVIEW'].includes(String(t.status || '').toUpperCase())).length,
      changesRequested: scopedTasks.filter((t) => String(t.status || '').toUpperCase() === 'CHANGES REQUESTED').length,
      completed: scopedTasks.filter((t) => String(t.status || '').toUpperCase() === 'COMPLETED').length,
      overdue: scopedTasks.filter((t) => {
        const s = String(t.status || '').toUpperCase();
        return s !== 'COMPLETED' && s !== 'CANCELLED' && t.due_date && String(t.due_date).slice(0, 10) < todayStr;
      }).length,
    };

    const projectOverview = {
      total: allProjects.length,
      active: allProjects.filter((p) => !['completed', 'canceled', 'cancelled'].includes(String(p.status || '').toLowerCase())).length,
      completed: allProjects.filter((p) => String(p.status || '').toLowerCase() === 'completed').length,
      delayed: allProjects.filter((p) =>
        String(p.status || '').toLowerCase() !== 'completed' && p.due_date && String(p.due_date).slice(0, 10) < todayStr
      ).length,
      avgProgress: allProjects.length > 0
        ? Math.round(allProjects.reduce((a, p) => a + Number(p.progress || 0), 0) / allProjects.length)
        : 0,
      recent: allProjects.slice(0, 5),
    };

    const activeEmpCount = scopedUsers.filter((u) => String(u.status || '').toLowerCase() !== 'inactive').length;
    const workloadMap = new Map();
    for (const t of scopedTasks) {
      const name = t.assignee_name || 'Unassigned';
      if (!workloadMap.has(name)) workloadMap.set(name, { name, total: 0, completed: 0, active: 0 });
      const w = workloadMap.get(name);
      w.total += 1;
      if (String(t.status || '').toUpperCase() === 'COMPLETED') w.completed += 1;
      else w.active += 1;
    }
    const employeeWorkload = Array.from(workloadMap.values()).sort((a, b) => b.active - a.active).slice(0, 6);

    const basePayload = {
      dashboardRole: roleKey,
      user: { id: uid, name: req.user.name, role: req.user.role, department: uDept },
      organization: {
        totalEmployees: scopedUsers.length,
        activeEmployees: activeEmpCount,
        inactiveEmployees: Math.max(0, scopedUsers.length - activeEmpCount),
        totalDepartments: deptRows.length,
      },
      taskOverview,
      projectOverview,
      departments: deptRows,
      employeeWorkload,
      pendingReviews: scopedTasks
        .filter((t) => ['IN REVIEW', 'UNDER REVIEW'].includes(String(t.status || '').toUpperCase()))
        .slice(0, 6),
      recentActivities: activityRows.map((a) => ({
        id: a.id,
        title: `${a.actor_name || 'System'} — ${String(a.action || '').replace(/_/g, ' ').toLowerCase()} (${a.entity_type || 'system'})`,
        time: timeAgo(a.created_at),
      })),
    };

    // Super Admin ONLY: Finance & Sales/CRM aggregates
    if (roleKey === 'super_admin') {
      const [payments, expenses, invoices, leads] = await Promise.all([
        safeQuery('SELECT amount, status FROM payments'),
        safeQuery('SELECT amount, status FROM expenses'),
        safeQuery("SELECT amount, status FROM invoices WHERE COALESCE(doc_type, 'invoice') = 'invoice'"),
        safeQuery('SELECT status, value FROM crm_leads'),
      ]);
      const revenue = payments
        .filter((p) => ['success', 'cleared'].includes(String(p.status || '').toLowerCase()))
        .reduce((s, p) => s + Number(p.amount || 0), 0);
      const pendingPayments = payments
        .filter((p) => String(p.status || '').toLowerCase() === 'pending')
        .reduce((s, p) => s + Number(p.amount || 0), 0);
      const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
      const outstandingInvoices = invoices
        .filter((i) => !['paid', 'cancelled'].includes(String(i.status || '').toLowerCase()))
        .reduce((s, i) => s + Number(i.amount || 0), 0);

      basePayload.finance = {
        totalRevenue: revenue,
        totalExpenses,
        pendingPayments,
        outstandingInvoices,
      };
      basePayload.sales = {
        totalLeads: leads.length,
        activeDeals: leads.filter((l) => !['won', 'lost', 'converted'].includes(String(l.status || '').toLowerCase())).length,
        convertedLeads: leads.filter((l) => ['won', 'converted'].includes(String(l.status || '').toLowerCase())).length,
        pipelineValue: leads.reduce((s, l) => s + Number(l.value || 0), 0),
      };
    }

    // HR: attendance & leaves summaries
    if (roleKey === 'hr' || roleKey === 'super_admin') {
      const [leaves, attendance, empJoiners] = await Promise.all([
        safeQuery('SELECT status FROM leave_requests'),
        safeQuery('SELECT status FROM attendance WHERE date = CURRENT_DATE'),
        safeQuery("SELECT COUNT(*)::int AS cnt FROM employees WHERE joining_date >= CURRENT_DATE - INTERVAL '30 days'"),
      ]);
      basePayload.hr = {
        newJoiners: empJoiners[0]?.cnt || 0,
        pendingLeaves: leaves.filter((l) => String(l.status || '').toLowerCase() === 'pending').length,
        approvedLeaves: leaves.filter((l) => String(l.status || '').toLowerCase() === 'approved').length,
        presentToday: attendance.filter((a) => ['present', 'late'].includes(String(a.status || '').toLowerCase())).length,
        totalAttendanceToday: attendance.length,
      };
    }

    res.json(basePayload);
  } catch (err) {
    logger.error('Error in GET /api/stats/role-dashboard', { error: err.message });
    res.status(500).json({ error: 'Failed to load role dashboard' });
  }
});

// GET /api/stats - Live PostgreSQL Dashboard statistics (admin/manager only)
router.get('/', authenticate, async (req, res) => {
  if (!isAdmin(req.user)) {
    return res.status(403).json({ error: 'Access denied. Use /api/stats/role-dashboard for your personal dashboard.' });
  }
  try {
    const [
      projectsRes,
      clientsRes,
      ticketsRes,
      alertsRes,
      servicesRes,
      invoicesRes,
      paymentsRes,
      teamRes,
      auditRes,
      timelineRes,
      eventsRes,
    ] = await Promise.all([
      db.query('SELECT id, title, client_name, service, category, status, progress, due_date, created_at FROM projects ORDER BY id DESC'),
      db.query('SELECT id, status, created_at FROM clients'),
      db.query('SELECT id, status FROM tickets'),
      db.query('SELECT id, status, severity FROM security_alerts'),
      db.query('SELECT name, category, color FROM services'),
      db.query("SELECT id, amount, status, doc_type FROM invoices WHERE COALESCE(doc_type, 'invoice') = 'invoice'"),
      db.query("SELECT amount, status FROM payments"),
      db.query('SELECT id, status FROM users'),
      db.query('SELECT id, actor_name, action, entity_type, entity_id, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 6'),
      db.query('SELECT label, completed, in_progress FROM project_timeline ORDER BY display_order ASC LIMIT 6'),
      db.query("SELECT id, title, client_name, event_type, start_at FROM calendar_events WHERE start_at >= CURRENT_DATE ORDER BY start_at ASC LIMIT 4"),
    ]);

    const projects = projectsRes.rows;
    const totalProjects = projects.length;
    const statusCounts = { inProgress: 0, completed: 0, onHold: 0, canceled: 0 };
    const categoryCounts = {};

    for (const p of projects) {
      const st = String(p.status || '').toLowerCase();
      if (st === 'completed') statusCounts.completed++;
      else if (st === 'on hold' || st === 'pending') statusCounts.onHold++;
      else if (st === 'canceled' || st === 'cancelled') statusCounts.canceled++;
      else statusCounts.inProgress++;

      const cat = p.category || p.service || 'Other';
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    }

    const pct = (n) => (totalProjects > 0 ? Number(((n / totalProjects) * 100).toFixed(1)) : 0);

    const openTickets = ticketsRes.rows.filter(
      (t) => !['resolved', 'closed'].includes(String(t.status || '').toLowerCase())
    ).length;

    const activeAlerts = alertsRes.rows.filter(
      (a) => String(a.status || '').toLowerCase() !== 'resolved'
    ).length;

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const newClientsThisMonth = clientsRes.rows.filter(
      (c) => c.created_at && new Date(c.created_at) >= monthStart
    ).length;

    const totalRevenue = paymentsRes.rows
      .filter((p) => ['success', 'cleared'].includes(String(p.status || '').toLowerCase()))
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const invPaid = invoicesRes.rows.filter((i) => String(i.status || '').toLowerCase() === 'paid').length;
    const invOverdue = invoicesRes.rows.filter((i) => String(i.status || '').toLowerCase() === 'overdue').length;
    const invPending = invoicesRes.rows.length - invPaid - invOverdue;

    const activeUsers = teamRes.rows.filter((u) => String(u.status || '').toLowerCase() !== 'inactive').length;

    const palette = ['#2563eb', '#8b5cf6', '#06b6d4', '#f59e0b', '#ec4899', '#10b981'];
    const serviceDistribution = Object.entries(categoryCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, count], idx) => ({
        name,
        count,
        percentage: pct(count),
        color: palette[idx % palette.length],
      }));

    const projectTrend = timelineRes.rows.map((r) => ({
      month: r.label,
      inProgress: Number(r.in_progress || 0),
      completed: Number(r.completed || 0),
      onHold: 0,
      canceled: 0,
    }));

    const recentProjectsList = projects.slice(0, 5).map((p) => ({
      id: p.id,
      name: p.title,
      client: p.client_name || 'Internal',
      status: p.status,
      progress: Number(p.progress || 0),
      dueDate: p.due_date || '-',
    }));

    const recentActivity = auditRes.rows.length > 0
      ? auditRes.rows.map((a) => ({
          id: a.id,
          title: `${a.actor_name || 'System'} — ${String(a.action).replace(/_/g, ' ').toLowerCase()} (${a.entity_type})`,
          time: timeAgo(a.created_at),
          avatarType: 'user',
          avatarLetter: String(a.actor_name || 'S')[0].toUpperCase(),
          avatarBg: 'bg-blue-600',
        }))
      : projects.slice(0, 5).map((p) => ({
          id: p.id,
          title: `Project "${p.title}" (${p.status})`,
          time: timeAgo(p.created_at),
          avatarType: 'project',
          avatarLetter: String(p.title || 'P')[0].toUpperCase(),
          avatarBg: 'bg-indigo-600',
        }));

    const upcomingDeadlines = eventsRes.rows.length > 0
      ? eventsRes.rows.map((e) => {
          const days = Math.max(0, Math.ceil((new Date(e.start_at).getTime() - Date.now()) / 86400000));
          return {
            id: e.id,
            title: e.title,
            milestone: e.event_type || 'Event',
            dueDate: new Date(e.start_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
            daysLeft: days === 0 ? 'Today' : `${days} days left`,
            isUrgent: days <= 2,
            type: String(e.event_type || 'web').toLowerCase(),
          };
        })
      : projects
          .filter((p) => String(p.status || '').toLowerCase() !== 'completed' && p.due_date)
          .slice(0, 4)
          .map((p) => ({
            id: p.id,
            title: p.title,
            milestone: p.client_name || 'Project',
            dueDate: p.due_date,
            daysLeft: p.status,
            isUrgent: String(p.status || '').toLowerCase() === 'on hold',
            type: 'web',
          }));

    res.json({
      metrics: {
        totalProjects: {
          value: totalProjects,
          trend: `${statusCounts.completed} completed`,
          trendType: 'positive',
          chart: [Math.max(0, totalProjects - 5), Math.max(0, totalProjects - 4), Math.max(0, totalProjects - 2), totalProjects],
        },
        totalClients: {
          value: clientsRes.rows.length,
          trend: `${newClientsThisMonth} added this month`,
          trendType: 'positive',
          chart: [Math.max(0, clientsRes.rows.length - newClientsThisMonth), clientsRes.rows.length],
        },
        openTickets: {
          value: openTickets,
          trend: `${ticketsRes.rows.length} total tickets`,
          trendType: openTickets > 10 ? 'warning' : 'positive',
          chart: [ticketsRes.rows.length, openTickets],
        },
        securityAlerts: {
          value: activeAlerts,
          trend: `${alertsRes.rows.length} total logged`,
          trendType: activeAlerts > 0 ? 'warning' : 'positive',
          chart: [alertsRes.rows.length, activeAlerts],
        },
      },
      projectStatusBreakdown: {
        inProgress: { count: statusCounts.inProgress, percentage: pct(statusCounts.inProgress), color: '#2563eb' },
        completed: { count: statusCounts.completed, percentage: pct(statusCounts.completed), color: '#10b981' },
        onHold: { count: statusCounts.onHold, percentage: pct(statusCounts.onHold), color: '#f59e0b' },
        canceled: { count: statusCounts.canceled, percentage: pct(statusCounts.canceled), color: '#ef4444' },
      },
      projectStatusOverview: [
        { name: 'In Progress', count: statusCounts.inProgress, percentage: pct(statusCounts.inProgress), color: '#2563eb' },
        { name: 'Completed', count: statusCounts.completed, percentage: pct(statusCounts.completed), color: '#10b981' },
        { name: 'On Hold', count: statusCounts.onHold, percentage: pct(statusCounts.onHold), color: '#f59e0b' },
        { name: 'Canceled', count: statusCounts.canceled, percentage: pct(statusCounts.canceled), color: '#ef4444' },
      ],
      projectTrend,
      serviceDistribution,
      totalProjectsCount: totalProjects,
      upcomingDeadlines,
      recentProjectsList,
      recentActivity,
      bottomMetrics: {
        revenue: {
          value: `₹${totalRevenue.toLocaleString('en-IN')}`,
          trend: `${paymentsRes.rows.length} payments recorded`,
          bars: [totalRevenue > 0 ? 1 : 0, totalRevenue > 0 ? 2 : 0],
        },
        invoices: {
          value: invoicesRes.rows.length,
          breakdown: `${invPaid} Paid | ${invPending} Pending | ${invOverdue} Overdue`,
          bars: [invPaid, invPending, invOverdue],
        },
        newClients: {
          value: newClientsThisMonth,
          trend: `${clientsRes.rows.length} total clients`,
          bars: [newClientsThisMonth, clientsRes.rows.length],
        },
        teamMembers: {
          value: teamRes.rows.length,
          status: `${activeUsers} Active | ${teamRes.rows.length - activeUsers} Inactive`,
        },
      },
    });
  } catch (err) {
    logger.error('Error fetching dashboard stats', { error: err.message });
    res.status(500).json({ error: 'Failed to fetch dashboard stats' });
  }
});

module.exports = router;
