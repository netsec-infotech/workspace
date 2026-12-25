import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { SUCCESS, flags, out, run } from "./_cli"

/**
 * `npm run inbox:duplicate-report -- [--workspace=<id>]` — mirrors
 * InboxDuplicateReportCommand. Read-only diagnostic for the "same person shown
 * many times" inbox problem: duplicate conversations per (workspace, contact,
 * channel account) and duplicate contacts sharing a messenger/instagram PSID.
 */
const opts = flags({ workspace: { type: "string" } })

type Row = Record<string, unknown>
const n = (v: unknown) => Number(v ?? 0)

run(async () => {
  const ws = opts.workspace ? Number(opts.workspace) : null
  const wsFilter = ws ? Prisma.sql`AND workspace_id = ${ws}` : Prisma.empty

  // ── 1. Duplicate conversations ───────────────────────────────────────────
  const convDupes = (await prisma.$queryRaw`
    SELECT workspace_id, contact_id, channel_account_id,
           COUNT(*) AS cnt, MIN(id) AS keep_id, MAX(id) AS newest_id
    FROM conversations
    WHERE 1 = 1 ${wsFilter}
    GROUP BY workspace_id, contact_id, channel_account_id
    HAVING COUNT(*) > 1
    ORDER BY cnt DESC
  `) as Row[]

  out.line()
  out.line("  \x1b[36;1mDuplicate CONVERSATIONS (same contact + same channel account)\x1b[0m")
  if (convDupes.length === 0) {
    out.line("  none ✓")
  } else {
    let extra = 0
    for (const row of convDupes) {
      extra += n(row.cnt) - 1
      out.line(
        `  ws=${row.workspace_id} contact=${row.contact_id} channel_account=${row.channel_account_id ?? "null"} → ${n(row.cnt)} conversations (keep #${row.keep_id}, ${n(row.cnt) - 1} extra)`
      )
    }
    out.warn(`  → ${convDupes.length} duplicated thread(s); ${extra} extra conversation row(s) could be merged away.`)
  }

  // ── 2. Duplicate contacts by channel identity ────────────────────────────
  for (const key of ["messenger_psid", "instagram_psid"]) {
    const path = `$."${key}"`
    const contactDupes = (await prisma.$queryRaw`
      SELECT workspace_id,
             JSON_UNQUOTE(JSON_EXTRACT(custom_fields, ${path})) AS ident,
             COUNT(*) AS cnt, MIN(id) AS keep_id
      FROM contacts
      WHERE JSON_EXTRACT(custom_fields, ${path}) IS NOT NULL ${wsFilter}
      GROUP BY workspace_id, ident
      HAVING COUNT(*) > 1
      ORDER BY cnt DESC
    `) as Row[]

    out.line()
    out.line(`  \x1b[36;1mDuplicate CONTACTS by ${key}\x1b[0m`)
    if (contactDupes.length === 0) {
      out.line("  none ✓")
      continue
    }
    let extra = 0
    for (const row of contactDupes) {
      extra += n(row.cnt) - 1
      out.line(
        `  ws=${row.workspace_id} ${key}=${row.ident} → ${n(row.cnt)} contacts (keep #${row.keep_id}, ${n(row.cnt) - 1} extra)`
      )
    }
    out.warn(`  → ${contactDupes.length} duplicated person(s); ${extra} extra contact row(s).`)
  }

  out.line()
  out.line("  \x1b[90mRead-only — nothing was modified.\x1b[0m")
  out.line()
  return SUCCESS
})
