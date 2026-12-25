import { prisma } from "@/lib/db"
import { decryptJson } from "@/lib/crypto"
import { FAILURE, SUCCESS, flags, out, run } from "./_cli"

/**
 * `npm run messenger:test-profile -- [--account=<id>] [--psid=<psid>]` —
 * mirrors MessengerProfileTestCommand. Calls Meta's Messenger User Profile API
 * with the stored page token and prints the raw response, to tell a token
 * problem apart from a permission problem (pages_messaging Advanced Access /
 * app not Live).
 */
const opts = flags({ account: { type: "string" }, psid: { type: "string" } })

const GRAPH = "https://graph.facebook.com/v20.0"

async function graphGet(path: string, token: string, fields: string) {
  const url = new URL(`${GRAPH}/${path}`)
  url.searchParams.set("fields", fields)
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  })
  let json: Record<string, unknown> = {}
  try {
    json = (await res.json()) as Record<string, unknown>
  } catch {
    // non-JSON body
  }
  return { ok: res.ok, status: res.status, json }
}

run(async () => {
  const account = opts.account
    ? await prisma.channelAccount.findFirst({ where: { channel: "messenger", id: Number(opts.account) } })
    : await prisma.channelAccount.findFirst({ where: { channel: "messenger" }, orderBy: { id: "desc" } })

  if (!account) {
    out.error("No Messenger channel account found.")
    return FAILURE
  }

  out.label("ChannelAccount:", `${account.id}  (${account.display_name})`)
  out.label("Workspace:", String(account.workspace_id))

  // Credentials are encrypted at rest; a value that will not decrypt is itself the diagnosis.
  let token = ""
  try {
    token = String(decryptJson<Record<string, string>>(account.credentials)?.page_access_token ?? "")
  } catch (err) {
    out.error(`credentials could not be decrypted: ${err instanceof Error ? err.message : String(err)}`)
    out.warn("→ The page token is corrupted. Reconnect Messenger.")
    return FAILURE
  }
  if (token === "") {
    out.error("No page_access_token stored on this account. Reconnect Messenger.")
    return FAILURE
  }
  out.label("Token:", `${token.slice(0, 12)}… (${token.length} chars)`)
  out.line()

  // Probe what KIND of token this is: a page token's /me returns the Page (has a
  // category); a user token returns a person. The User Profile API needs a PAGE token.
  const me = await graphGet("me", token, "id,name,category")
  out.label("/me:", JSON.stringify(me.json))
  const metaJson = (account.meta_json ?? {}) as Record<string, unknown>
  const isPageToken = Boolean(me.json.category) || (me.json.id != null && me.json.id === metaJson.page_id)
  if (isPageToken) {
    out.info("  → This is a PAGE token (good).")
  } else {
    out.error("  → This looks like a USER token, NOT a page token.")
    out.warn("    A user token cannot resolve page-scoped PSIDs → error 100. The connect flow must")
    out.warn("    store the page access_token from /me/accounts, not the user long-lived token.")
  }
  out.line()

  let psid = opts.psid ?? null
  if (!psid) {
    const rows = (await prisma.$queryRaw`
      SELECT JSON_UNQUOTE(JSON_EXTRACT(custom_fields, '$.messenger_psid')) AS psid
      FROM contacts
      WHERE workspace_id = ${account.workspace_id}
        AND JSON_EXTRACT(custom_fields, '$.messenger_psid') IS NOT NULL
      ORDER BY id DESC LIMIT 1
    `) as { psid: string | null }[]
    psid = rows[0]?.psid ?? null
  }
  if (!psid) {
    out.error("No PSID given and no messenger contact found. Pass --psid=...")
    return FAILURE
  }
  out.label("PSID:", psid)
  out.line()

  const resp = await graphGet(psid, token, "first_name,last_name,profile_pic")
  out.label("HTTP status:", String(resp.status))
  out.label("Response:", "")
  out.line(JSON.stringify(resp.json, null, 2))
  out.line()

  if (resp.ok && (resp.json.first_name || resp.json.last_name)) {
    out.info("✓ Profile API works — name returned. The driver will populate the contact on the next message.")
    return SUCCESS
  }

  const error = (resp.json.error ?? {}) as Record<string, unknown>
  out.warn(`✗ No name returned. Meta error code: ${error.code ?? "none"} — ${error.message ?? "empty profile"}`)
  out.warn('  Common cause: the Meta app lacks "pages_messaging" Advanced Access, or the app is not in Live mode,')
  out.warn("  so the User Profile API returns nothing for non-tester users. Grant Advanced Access + set the app Live,")
  out.warn("  then reconnect Messenger. (This is the Messenger equivalent of Instagram's instagram_manage_messages.)")
  return SUCCESS
})
