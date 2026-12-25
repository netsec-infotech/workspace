import { createHash } from "crypto"
import { resolveGoogleWorkspace } from "./credential-resolver"

/**
 * Thin REST client for Google Workspace APIs (Sheets, Docs, Drive, Calendar/
 * Meet, Forms) — the Next.js port of
 * app/Modules/Integrations/Services/Clients/GoogleClient.php.
 *
 * Credentials are resolved from the `google_workspace` IntegrationConfig
 * provider (legacy slug `google` also accepted), which stores an OAuth
 * client_id / client_secret and a long-lived refresh_token. No interactive
 * OAuth login flow is built — an admin pastes a refresh token (obtained once
 * via the Google OAuth Playground or an offline-access grant) and this client
 * exchanges it for short-lived access tokens at runtime.
 *
 * Every method throws an Error with a clear, surfaceable message so the
 * automation engine can record it on the run log.
 */

const TOKEN_URL = "https://oauth2.googleapis.com/token"
const TIMEOUT_MS = 20_000

type Json = Record<string, unknown>

function get(obj: unknown, dotted: string): unknown {
  let cur: unknown = obj
  for (const part of dotted.split(".")) {
    if (cur === null || typeof cur !== "object") return undefined
    cur = (cur as Json)[part]
  }
  return cur
}

async function readJson(res: Response): Promise<Json> {
  try {
    return (await res.json()) as Json
  } catch {
    return {}
  }
}

export interface CalendarEventOptions {
  calendarId: string
  summary: string
  startIso: string
  endIso: string
  attendeeEmails?: string[]
  withMeet?: boolean
  description?: string | null
  timezone?: string | null
}

export class GoogleClient {
  private accessTokenValue: string | null = null

  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly refreshToken: string
  ) {}

  /**
   * Build a client from the configured `google_workspace` integration, or null
   * when it has not been configured/enabled. Handlers should treat null as
   * "integration not connected".
   */
  static async resolve(): Promise<GoogleClient | null> {
    const creds = await resolveGoogleWorkspace()
    if (!creds) return null

    const clientId = String(creds.client_id ?? "")
    const clientSecret = String(creds.client_secret ?? "")
    const refreshToken = String(creds.refresh_token ?? "")
    if (!clientId || !clientSecret || !refreshToken) return null

    return new GoogleClient(clientId, clientSecret, refreshToken)
  }

  /** Exchange the refresh token for a short-lived access token (memoised per instance). */
  async accessToken(): Promise<string> {
    if (this.accessTokenValue !== null) return this.accessTokenValue

    const res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: this.clientId,
        client_secret: this.clientSecret,
        refresh_token: this.refreshToken,
        grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const body = await readJson(res)
    const token = body.access_token
    if (!res.ok || typeof token !== "string" || !token) {
      throw new Error(
        `Google auth failed: ${String(body.error_description ?? body.error ?? JSON.stringify(body))}`
      )
    }
    this.accessTokenValue = token
    return token
  }

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    const token = await this.accessToken()
    return fetch(url, {
      ...init,
      headers: {
        authorization: `Bearer ${token}`,
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  }

  // ── Sheets ─────────────────────────────────────────────────────────────────

  /** Append a single row of values to a spreadsheet range (e.g. "Sheet1!A:Z"). */
  async appendSheetRow(
    spreadsheetId: string,
    range: string,
    values: unknown[]
  ): Promise<{ updated_range: string | null; updated_cells: number }> {
    const res = await this.request(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      { method: "POST", body: JSON.stringify({ values: [values] }) }
    )
    const body = await readJson(res)
    if (!res.ok) {
      throw new Error(
        `Google Sheets append failed: ${String(get(body, "error.message") ?? JSON.stringify(body))}`
      )
    }
    return {
      updated_range: (get(body, "updates.updatedRange") as string | undefined) ?? null,
      updated_cells: Number(get(body, "updates.updatedCells") ?? 0),
    }
  }

  /** Read a range and return the raw 2D value array. */
  async readSheetRange(spreadsheetId: string, range: string): Promise<unknown[][]> {
    const res = await this.request(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`
    )
    const body = await readJson(res)
    if (!res.ok) {
      throw new Error(
        `Google Sheets read failed: ${String(get(body, "error.message") ?? JSON.stringify(body))}`
      )
    }
    return Array.isArray(body.values) ? (body.values as unknown[][]) : []
  }

  // ── Docs (via Drive copy + Docs replace) ───────────────────────────────────

  /**
   * Copy a template Doc, run find/replace on {{placeholder}} tokens, and return
   * the new document id + share URL. Placeholder keys are given WITHOUT braces.
   */
  async createDocFromTemplate(
    templateDocId: string,
    title: string,
    replacements: Record<string, string> = {}
  ): Promise<{ doc_id: string; url: string }> {
    const copy = await this.request(
      `https://www.googleapis.com/drive/v3/files/${templateDocId}/copy`,
      { method: "POST", body: JSON.stringify({ name: title }) }
    )
    const copyBody = await readJson(copy)
    if (!copy.ok) {
      throw new Error(
        `Google Docs copy failed: ${String(get(copyBody, "error.message") ?? JSON.stringify(copyBody))}`
      )
    }

    const docId = String(copyBody.id ?? "")

    if (Object.keys(replacements).length > 0) {
      const requests = Object.entries(replacements).map(([key, value]) => ({
        replaceAllText: {
          containsText: { text: `{{${key}}}`, matchCase: false },
          replaceText: String(value),
        },
      }))

      const update = await this.request(
        `https://docs.googleapis.com/v1/documents/${docId}:batchUpdate`,
        { method: "POST", body: JSON.stringify({ requests }) }
      )
      if (!update.ok) {
        const updateBody = await readJson(update)
        throw new Error(
          `Google Docs replace failed: ${String(get(updateBody, "error.message") ?? JSON.stringify(updateBody))}`
        )
      }
    }

    return {
      doc_id: docId,
      url: `https://docs.google.com/document/d/${docId}/edit`,
    }
  }

  // ── Forms ──────────────────────────────────────────────────────────────────

  /** Fetch a form's metadata (title, responderUri, items). */
  async getForm(formId: string): Promise<Json> {
    const res = await this.request(`https://forms.googleapis.com/v1/forms/${formId}`)
    const body = await readJson(res)
    if (!res.ok) {
      throw new Error(
        `Google Forms lookup failed: ${String(get(body, "error.message") ?? JSON.stringify(body))}`
      )
    }
    return body
  }

  /** List a form's submitted responses (most recent first). */
  async listFormResponses(formId: string): Promise<Json[]> {
    const res = await this.request(
      `https://forms.googleapis.com/v1/forms/${formId}/responses`
    )
    const body = await readJson(res)
    if (!res.ok) {
      throw new Error(
        `Google Forms responses failed: ${String(get(body, "error.message") ?? JSON.stringify(body))}`
      )
    }
    const responses = Array.isArray(body.responses) ? (body.responses as Json[]) : []
    responses.sort((a, b) => {
      const ta = String(a.lastSubmittedTime ?? a.createTime ?? "")
      const tb = String(b.lastSubmittedTime ?? b.createTime ?? "")
      return tb.localeCompare(ta)
    })
    return responses
  }

  /** Latest submitted form response, or null when the form has none. */
  async getLatestFormResponse(formId: string): Promise<Json | null> {
    const responses = await this.listFormResponses(formId)
    return responses[0] ?? null
  }

  // ── Calendar / Meet ────────────────────────────────────────────────────────

  /**
   * Create a calendar event. When `withMeet` is true a Google Meet conference
   * is attached and the join URL is returned in `meet_url`.
   */
  async createCalendarEvent(opts: CalendarEventOptions): Promise<{
    event_id: string | null
    html_link: string | null
    meet_url: string | null
  }> {
    const {
      calendarId,
      summary,
      startIso,
      endIso,
      attendeeEmails = [],
      withMeet = false,
      description,
      timezone,
    } = opts

    const event: Json = {
      summary,
      start: { dateTime: startIso, ...(timezone ? { timeZone: timezone } : {}) },
      end: { dateTime: endIso, ...(timezone ? { timeZone: timezone } : {}) },
    }
    if (description) event.description = description

    const attendees = attendeeEmails.filter(Boolean)
    if (attendees.length > 0) {
      event.attendees = attendees.map((email) => ({ email }))
    }

    let query = "?sendUpdates=all"
    if (withMeet) {
      event.conferenceData = {
        createRequest: {
          requestId:
            "meet-" +
            createHash("md5").update(`${summary}${startIso}`).digest("hex").slice(0, 16),
          conferenceSolutionKey: { type: "hangoutsMeet" },
        },
      }
      query += "&conferenceDataVersion=1"
    }

    const res = await this.request(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events${query}`,
      { method: "POST", body: JSON.stringify(event) }
    )
    const body = await readJson(res)
    if (!res.ok) {
      throw new Error(
        `Google Calendar event failed: ${String(get(body, "error.message") ?? JSON.stringify(body))}`
      )
    }

    let meetUrl = (body.hangoutLink as string | undefined) ?? null
    if (!meetUrl) {
      const entryPoints = get(body, "conferenceData.entryPoints")
      if (Array.isArray(entryPoints)) {
        for (const entry of entryPoints as Json[]) {
          if ((entry.entryPointType ?? "") === "video") {
            meetUrl = (entry.uri as string | undefined) ?? null
            break
          }
        }
      }
    }

    return {
      event_id: (body.id as string | undefined) ?? null,
      html_link: (body.htmlLink as string | undefined) ?? null,
      meet_url: meetUrl,
    }
  }
}
