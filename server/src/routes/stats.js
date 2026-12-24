const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');
const logger = require('../lib/logger');

function timeAgo(ts) {
  if (!ts) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

// GET /api/stats - Live PostgreSQL Dashboard statistics
router.get('/', authenticate, async (req, res) => {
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
