import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"

/**
 * Public click-to-chat widget embed — port of WhatsappWidgetController@embed.
 *
 * GET /widget/{key}.js (no auth) returns an application/javascript payload
 * that injects a floating WhatsApp button + greeting card and deep-links to
 * wa.me. Enforcement:
 *  - allowed_domains: server-side Referer check (403) + client-side hostname
 *    check baked into the served JS (mirrors the Laravel embed);
 *  - working_hours_json: client-side schedule gate in the served JS.
 */

export const dynamic = "force-dynamic"

type Ctx = { params: Promise<{ key: string }> }

const JS_HEADERS = {
  "Content-Type": "application/javascript; charset=utf-8",
  "Cache-Control": "public, max-age=300",
  "X-Content-Type-Options": "nosniff",
}

/** Escape a value for embedding inside a single-quoted JS string literal. */
function jsEsc(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/\r?\n/g, "\\n")
    .replace(/<\//g, "<\\/")
}

/** Escape a value for embedding inside generated HTML markup. */
function htmlEsc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

/** Only accept CSS hex colors (the values the widget form writes). */
function safeColor(value: string | null | undefined, fallback: string): string {
  const v = (value ?? "").trim()
  return /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : fallback
}

function normalizeDomain(value: string): string {
  return value
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .trim()
}

function hostMatches(host: string, domains: string[]): boolean {
  const h = host.toLowerCase().replace(/^www\./, "")
  return domains.some((raw) => {
    const d = normalizeDomain(raw)
    return d !== "" && (h === d || h.endsWith(`.${d}`))
  })
}

// Inline SVG icons (no external requests) — same shapes as the Laravel embed.
const WA_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" fill="white" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>'

const CLOSE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="white" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12" stroke="white" stroke-width="2.5" stroke-linecap="round"/></svg>'

export async function GET(req: Request, ctx: Ctx) {
  const { key: rawKey } = await ctx.params
  const key = decodeURIComponent(rawKey).replace(/\.js$/i, "")

  const widget = await prisma.whatsappWidget.findUnique({ where: { widget_key: key } })
  if (!widget) {
    return new NextResponse("/* widget not found */", { status: 404, headers: JS_HEADERS })
  }

  const allowedDomains = Array.isArray(widget.allowed_domains)
    ? (widget.allowed_domains as unknown[]).map(String).filter(Boolean)
    : []

  // Server-side domain allow-list: block embeds served to disallowed sites.
  // Lenient when no Referer is sent (direct fetches, some privacy setups) —
  // the client-side check below still applies.
  if (allowedDomains.length > 0) {
    const referer = req.headers.get("referer") ?? ""
    if (referer) {
      let host = ""
      try {
        host = new URL(referer).hostname
      } catch {
        /* unparsable referer → treat as absent */
      }
      if (host && !hostMatches(host, allowedDomains)) {
        return new NextResponse("/* domain not allowed */", {
          status: 403,
          headers: JS_HEADERS,
        })
      }
    }
  }

  // Client-side domain whitelist check (mirrors the Laravel embed).
  let domainCheck = ""
  if (allowedDomains.length > 0) {
    const domainsJson = JSON.stringify(allowedDomains)
    domainCheck = `
  var _allowed = ${domainsJson};
  var _host = (window.location.hostname || '').toLowerCase().replace(/^www\\./, '');
  var _ok = false;
  for (var _i = 0; _i < _allowed.length; _i++) {
    var _d = (_allowed[_i] || '').toLowerCase().replace(/^www\\./, '').replace(/^https?:\\/\\//, '').split('/')[0];
    if (_host === _d || _host.slice(-(_d.length + 1)) === '.' + _d) { _ok = true; break; }
  }
  if (!_ok) return;
`
  }

  // Working hours check — returns early when outside the configured schedule.
  let workingHoursCheck = ""
  const wh = widget.working_hours_json
  if (wh && typeof wh === "object" && !Array.isArray(wh) && Object.keys(wh).length > 0) {
    const whJson = JSON.stringify(wh)
    workingHoursCheck = `
  var _wh = ${whJson};
  if (_wh && _wh.enabled) {
    var _tz = _wh.timezone || 'UTC';
    var _now;
    try { _now = new Date(new Date().toLocaleString('en-US', { timeZone: _tz })); } catch(e) { _now = new Date(); }
    var _days = ['sun','mon','tue','wed','thu','fri','sat'];
    var _dayKey = _days[_now.getDay()];
    var _sched = (_wh.schedule || {})[_dayKey];
    var _isOpen = false;
    if (_sched && _sched.enabled) {
      var _cur = _now.getHours() * 60 + _now.getMinutes();
      var _oParts = (_sched.open || '00:00').split(':');
      var _cParts = (_sched.close || '23:59').split(':');
      var _open = parseInt(_oParts[0], 10) * 60 + parseInt(_oParts[1], 10);
      var _close = parseInt(_cParts[0], 10) * 60 + parseInt(_cParts[1], 10);
      _isOpen = _cur >= _open && _cur < _close;
    }
    if (!_isOpen) return;
  }
`
  }

  const phone = widget.display_phone ?? ""
  const waPhone = phone.replace(/[^0-9]/g, "")
  const msg = encodeURIComponent(widget.prefilled_message ?? "")
  const color = safeColor(widget.button_color, "#25D366")
  const posRight = widget.position !== "bottom_left"
  const posStyle = posRight ? "right:20px" : "left:20px"
  const greeting = jsEsc(htmlEsc(widget.greeting_message ?? ""))
  const agentName = jsEsc(htmlEsc(widget.agent_name || "Support"))
  const agentInitial = jsEsc(htmlEsc((widget.agent_name || "Support").charAt(0)))
  const agentColor = safeColor(widget.agent_avatar_color, color)
  const waUrl = `https://wa.me/${waPhone}?text=${msg}`
  const svgIcon = jsEsc(WA_SVG)
  const closeIcon = jsEsc(CLOSE_SVG)
  const seenKey = jsEsc(key)

  const js = `/* WhatsApp Chat Widget | ${phone.replace(/\*\//g, "")} */
(function () {
  'use strict';
${domainCheck}
${workingHoursCheck}
  if (document.getElementById('_wacw_root')) return;

  // ── Inject styles ────────────────────────────────────────────────────────
  var _style = document.createElement('style');
  _style.id = '_wacw_style';
  _style.textContent = [
    '#_wacw_root{position:fixed;bottom:20px;${posStyle};z-index:2147483647;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}',
    '#_wacw_btn{display:flex;align-items:center;justify-content:center;width:56px;height:56px;border-radius:50%;background:${color};cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.28);border:none;outline:none;transition:transform .2s,box-shadow .2s;-webkit-tap-highlight-color:transparent}',
    '#_wacw_btn:hover{transform:scale(1.1);box-shadow:0 6px 20px rgba(0,0,0,.35)}',
    '#_wacw_btn:active{transform:scale(.96)}',
    '#_wacw_pulse{position:absolute;width:56px;height:56px;border-radius:50%;background:${color};opacity:.5;animation:_wacw_pulse 2s ease-out infinite}',
    '@keyframes _wacw_pulse{0%{transform:scale(1);opacity:.5}100%{transform:scale(1.7);opacity:0}}',
    '#_wacw_badge{position:absolute;top:-3px;right:-3px;width:16px;height:16px;border-radius:50%;background:#ef4444;border:2px solid #fff;display:none}',
    '#_wacw_tooltip{position:absolute;bottom:66px;${posStyle};background:#fff;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,.18);width:280px;overflow:hidden;transform-origin:bottom ${posRight ? "right" : "left"};transform:scale(.85);opacity:0;pointer-events:none;transition:transform .25s cubic-bezier(.34,1.56,.64,1),opacity .2s}',
    '#_wacw_tooltip.open{transform:scale(1);opacity:1;pointer-events:auto}',
    '#_wacw_tip_head{background:${color};padding:14px 16px;display:flex;align-items:center;gap:10px}',
    '#_wacw_tip_avatar{width:38px;height:38px;border-radius:50%;background:${agentColor};flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:700;color:#fff;text-transform:uppercase}',
    '#_wacw_tip_info{}',
    '#_wacw_tip_name{color:#fff;font-weight:600;font-size:13px;line-height:1.3}',
    '#_wacw_tip_status{color:rgba(255,255,255,.8);font-size:11px;display:flex;align-items:center;gap:4px}',
    '#_wacw_tip_dot{width:7px;height:7px;border-radius:50%;background:#86efac;display:inline-block}',
    '#_wacw_tip_body{padding:14px 16px}',
    '#_wacw_tip_bubble{background:#f3f4f6;border-radius:0 10px 10px 10px;padding:10px 12px;font-size:13px;color:#1f2937;line-height:1.5;margin-bottom:12px;position:relative}',
    '#_wacw_tip_bubble::before{content:"";position:absolute;top:0;left:-7px;border-width:0 8px 8px 0;border-style:solid;border-color:transparent #f3f4f6 transparent transparent}',
    '#_wacw_tip_cta{display:block;text-align:center;background:${color};color:#fff;font-size:13px;font-weight:600;padding:10px;border-radius:8px;text-decoration:none;transition:opacity .15s}',
    '#_wacw_tip_cta:hover{opacity:.88}',
    '#_wacw_tip_close{position:absolute;top:10px;right:10px;background:rgba(255,255,255,.2);border:none;border-radius:50%;width:22px;height:22px;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;color:#fff;font-size:14px;line-height:1}',
    '@media(max-width:400px){#_wacw_tooltip{width:calc(100vw - 40px)}}'
  ].join('');
  document.head.appendChild(_style);

  // ── Build DOM ────────────────────────────────────────────────────────────
  var root = document.createElement('div');
  root.id = '_wacw_root';
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', 'WhatsApp Chat');

  var pulse = document.createElement('div');
  pulse.id = '_wacw_pulse';

  var badge = document.createElement('div');
  badge.id = '_wacw_badge';

  var btn = document.createElement('button');
  btn.id = '_wacw_btn';
  btn.setAttribute('aria-label', 'Chat on WhatsApp');
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '${svgIcon}';

  // Tooltip / greeting card
  var hasGreeting = '${greeting}' !== '';
  var tooltip = document.createElement('div');
  tooltip.id = '_wacw_tooltip';
  tooltip.setAttribute('role', 'dialog');
  tooltip.setAttribute('aria-label', 'WhatsApp greeting');
  tooltip.innerHTML = '<div id="_wacw_tip_head">'
    + '<div id="_wacw_tip_avatar">${agentInitial}</div>'
    + '<div id="_wacw_tip_info">'
      + '<div id="_wacw_tip_name">${agentName}</div>'
      + '<div id="_wacw_tip_status"><span id="_wacw_tip_dot"></span>Typically replies instantly</div>'
    + '</div>'
    + '<button id="_wacw_tip_close" aria-label="Close">&#x2715;</button>'
    + '</div>'
    + (hasGreeting
      ? '<div id="_wacw_tip_body"><div id="_wacw_tip_bubble">${greeting}</div>'
        + '<a id="_wacw_tip_cta" href="${waUrl}" target="_blank" rel="noopener noreferrer">Start Chat</a></div>'
      : '<div id="_wacw_tip_body"><a id="_wacw_tip_cta" href="${waUrl}" target="_blank" rel="noopener noreferrer">Start Chat on WhatsApp</a></div>');

  root.appendChild(pulse);
  root.appendChild(badge);
  root.appendChild(tooltip);
  root.appendChild(btn);
  document.body.appendChild(root);

  // ── State ───────────────────────────────────────────────────────────────
  var open = false;

  function showTooltip() {
    open = true;
    tooltip.classList.add('open');
    btn.setAttribute('aria-expanded', 'true');
    btn.innerHTML = '${closeIcon}';
    pulse.style.animationPlayState = 'paused';
    badge.style.display = 'none';
  }

  function hideTooltip() {
    open = false;
    tooltip.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '${svgIcon}';
    pulse.style.animationPlayState = 'running';
  }

  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    if (open) { hideTooltip(); } else { showTooltip(); }
  });

  var closeBtn = document.getElementById('_wacw_tip_close');
  if (closeBtn) {
    closeBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      hideTooltip();
    });
  }

  document.addEventListener('click', function (e) {
    if (open && !root.contains(e.target)) hideTooltip();
  });

  document.addEventListener('keydown', function (e) {
    if (open && (e.key === 'Escape' || e.keyCode === 27)) hideTooltip();
  });

  // Auto-show greeting after 3 s if greeting message is set and not dismissed
  if (hasGreeting && !sessionStorage.getItem('_wacw_seen_${seenKey}')) {
    setTimeout(function () {
      if (!open) {
        showTooltip();
        badge.style.display = 'block';
        sessionStorage.setItem('_wacw_seen_${seenKey}', '1');
      }
    }, 3000);
  }
})();
`

  return new NextResponse(js, { status: 200, headers: JS_HEADERS })
}
