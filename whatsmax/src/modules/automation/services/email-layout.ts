/**
 * HTML layout for the automation "Send email" node — the port of
 * resources/views/mail/automation-email.blade.php:
 *
 *   <x-mail::message>
 *   {!! nl2br(e($emailBody)) !!}
 *   </x-mail::message>
 *
 * i.e. the rendered body is HTML-escaped (contact fields and webhook values are
 * untrusted), newlines become <br>, and the result sits inside the framework's
 * branded mail layout (header with the app name, white card, footer).
 * Pure — no I/O — so it is unit-testable.
 */

export function escapeHtml(value: string): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
}

/** PHP `nl2br(e($text))`: escape first, then insert <br> before every newline. */
export function nl2brEscaped(text: string): string {
  return escapeHtml(text).replace(/(\r\n|\n|\r)/g, "<br />$1")
}

export interface AutomationEmailLayoutOptions {
  appName: string
  appUrl?: string
  year?: number
}

/** Wrap an automation email body in the Laravel-style markdown mail layout. */
export function renderAutomationEmail(body: string, opts: AutomationEmailLayoutOptions): string {
  const appName = escapeHtml(opts.appName)
  const appUrl = escapeHtml(opts.appUrl ?? "#")
  const year = opts.year ?? new Date().getFullYear()
  const font =
    "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${appName}</title>
</head>
<body style="margin:0;padding:0;width:100%;background-color:#edf2f7;font-family:${font};color:#718096;">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#edf2f7;margin:0;padding:0;width:100%;">
<tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation">
<tr><td style="padding:25px 0;text-align:center;">
<a href="${appUrl}" style="color:#3d4852;font-size:19px;font-weight:bold;text-decoration:none;display:inline-block;">${appName}</a>
</td></tr>
<tr><td width="100%" cellpadding="0" cellspacing="0" style="background-color:#edf2f7;border-top:1px solid #edf2f7;border-bottom:1px solid #edf2f7;">
<table align="center" width="570" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#ffffff;border:1px solid #e8e5ef;border-radius:2px;margin:0 auto;width:570px;max-width:100%;">
<tr><td style="max-width:100vw;padding:32px;">
<p style="font-size:16px;line-height:1.5em;margin:0;text-align:left;color:#718096;">${nl2brEscaped(body)}</p>
</td></tr>
</table>
</td></tr>
<tr><td>
<table align="center" width="570" cellpadding="0" cellspacing="0" role="presentation" style="margin:0 auto;text-align:center;width:570px;max-width:100%;">
<tr><td align="center" style="padding:32px;">
<p style="line-height:1.5em;margin:0;color:#b0adc5;font-size:12px;text-align:center;">&copy; ${year} ${appName}. All rights reserved.</p>
</td></tr>
</table>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}
