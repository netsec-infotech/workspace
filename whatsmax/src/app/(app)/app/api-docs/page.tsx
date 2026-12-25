import { Fragment } from "react"
import type { TFunction } from "i18next"
import Link from "next/link"
import { requireUserPage } from "@/lib/session"
import { getT } from "@/lib/t"
import { env } from "@/lib/env"
import { ChevronRight, FileJson, Key, ShieldCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/page-header"
import { PageOverview } from "@/components/page-overview"
import {
  API_BASE_PATH,
  API_CATALOGUE,
  API_ERRORS,
  API_QUICKSTART,
  API_RATE_LIMITS,
  API_SCOPES,
  allEndpoints,
  fillPlaceholders,
  renderExample,
  type ApiEndpoint,
  type ApiParam,
  type HttpMethod,
} from "@/modules/developer/api-catalogue"
import { WEBHOOK_EVENTS, WEBHOOK_TEST_EVENT } from "@/modules/developer/constants"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("api.docs_title") }
}

/**
 * REST API reference — port of resources/js/Pages/client/Api/Docs.jsx. Rendered
 * entirely from API_CATALOGUE, the same source as /api/v1/openapi.json.
 */

const OPENAPI_PATH = `${API_BASE_PATH}/openapi.json`

// HTTP method badges use the usual semantic colours (Docs.jsx METHOD_COLORS).
const METHOD_CLASS: Record<HttpMethod, string> = {
  GET: "border-transparent bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
  POST: "border-transparent bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400",
  PATCH: "border-transparent bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  PUT: "border-transparent bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  DELETE: "border-transparent bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400",
}

const PARAM_GROUPS: { in: ApiParam["in"]; titleKey: string }[] = [
  { in: "path", titleKey: "api.path_parameters" },
  { in: "query", titleKey: "api.query_parameters" },
  { in: "body", titleKey: "api.request_body" },
]

const PAGINATION_LABEL = { page: "api.page_paginated", cursor: "api.cursor_paginated" } as const

function CodeBlock({ children }: { children: string }) {
  return <pre className="bg-muted overflow-x-auto rounded-lg p-4 font-mono text-xs">{children}</pre>
}

function SubHeading({ children }: { children: React.ReactNode }) {
  return <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{children}</p>
}

// Renders the <code>…</code> / <a>…</a> markers of a translated sentence so translators keep
// whole sentences while identifiers stay styled exactly as before.
function RichText({ text, href }: { text: string; href?: string }) {
  return (
    <>
      {text.split(/(<code>.*?<\/code>|<a>.*?<\/a>)/g).map((part, i) => {
        const code = part.match(/^<code>(.*)<\/code>$/)
        if (code) {
          return (
            <code key={i} className="text-foreground font-mono">
              {code[1]}
            </code>
          )
        }
        const link = part.match(/^<a>(.*)<\/a>$/)
        if (link && href) {
          return (
            <Link key={i} href={href} className="text-brand hover:underline">
              {link[1]}
            </Link>
          )
        }
        return <Fragment key={i}>{part}</Fragment>
      })}
    </>
  )
}

function ParamsTable({ t, title, params }: { t: TFunction; title: string; params: ApiParam[] }) {
  if (params.length === 0) return null
  return (
    <div className="space-y-1.5">
      <SubHeading>{title}</SubHeading>
      <div className="divide-y rounded-md border">
        {params.map((p) => (
          <div key={p.name} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-start sm:gap-3">
            <code className="text-brand w-40 shrink-0 text-xs break-all">{p.name}</code>
            <span className="text-muted-foreground w-28 shrink-0 font-mono text-xs">{p.type}</span>
            <span className="w-16 shrink-0">
              {p.required && (
                <Badge variant="outline" className="text-[10px]">
                  {t("api.required")}
                </Badge>
              )}
            </span>
            <span className="text-muted-foreground text-xs">
              {p.description}
              {p.enum && (
                <>
                  {" "}
                  {t("api.one_of")}{" "}
                  {p.enum.map((v, i) => (
                    <span key={v}>
                      {i > 0 && ", "}
                      <code className="text-foreground font-mono">{v}</code>
                    </span>
                  ))}
                  .
                </>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function EndpointBlock({ t, ep, apiBaseUrl }: { t: TFunction; ep: ApiEndpoint; apiBaseUrl: string }) {
  return (
    <details id={ep.id} className="group scroll-mt-20 rounded-lg border">
      <summary className="hover:bg-muted/50 flex cursor-pointer list-none flex-wrap items-center gap-2 rounded-lg p-4 [&::-webkit-details-marker]:hidden">
        <Badge variant="outline" className={`font-mono ${METHOD_CLASS[ep.method]}`}>
          {ep.method}
        </Badge>
        <code className="text-sm font-medium break-all">{ep.path}</code>
        <span className="ml-auto flex items-center gap-2">
          {ep.scope ? (
            <Badge variant="secondary" className="font-mono text-[11px]">
              <ShieldCheck className="mr-1 size-3" aria-hidden />
              {ep.scope}
            </Badge>
          ) : (
            <Badge variant="outline" className="text-[11px]">
              {t("api.any_token")}
            </Badge>
          )}
          <ChevronRight
            className="text-muted-foreground size-4 transition-transform group-open:rotate-90"
            aria-hidden
          />
        </span>
        <span className="text-muted-foreground w-full text-sm">{ep.summary}</span>
      </summary>

      <div className="space-y-4 border-t p-4">
        {(ep.description || ep.paginated) && (
          <p className="text-muted-foreground text-sm">
            {ep.paginated && (
              <Badge variant="outline" className="mr-2 text-[11px]">
                {t(PAGINATION_LABEL[ep.paginated])}
              </Badge>
            )}
            {ep.description}
          </p>
        )}

        {PARAM_GROUPS.map((g) => (
          <ParamsTable key={g.in} t={t} title={t(g.titleKey)} params={ep.params.filter((p) => p.in === g.in)} />
        ))}

        {ep.requestExample !== undefined && (
          <div className="space-y-1.5">
            <SubHeading>{t("api.request_example")}</SubHeading>
            <CodeBlock>{renderExample(ep.requestExample, apiBaseUrl)}</CodeBlock>
          </div>
        )}

        <div className="space-y-1.5">
          <SubHeading>{t("api.response")} · {ep.responseStatus}</SubHeading>
          <CodeBlock>{renderExample(ep.responseExample, apiBaseUrl)}</CodeBlock>
        </div>
      </div>
    </details>
  )
}

export default async function ApiDocsPage() {
  await requireUserPage()
  const { t } = await getT()
  const apiBaseUrl = `${env.appUrl.replace(/\/+$/, "")}${API_BASE_PATH}`
  const endpointCount = allEndpoints().length

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("api.rest_docs")}
        description={t("api.reference_description", { total: endpointCount })}
      >
        <Button variant="outline" asChild>
          <a href={OPENAPI_PATH} target="_blank" rel="noreferrer">
            <FileJson className="mr-2 h-4 w-4" /> {t("api.openapi_document")}
          </a>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/app/api-tokens">
            <Key className="mr-2 h-4 w-4" /> {t("api.manage_tokens")}
          </Link>
        </Button>
      </PageHeader>

      <PageOverview feature="api-docs" />

      <nav aria-label={t("api.sections_nav")} className="flex flex-wrap gap-2">
        {[
          { id: "quickstart", title: t("api.tab_quickstart") },
          { id: "auth", title: t("api.nav_auth") },
          { id: "conventions", title: t("api.nav_conventions") },
          { id: "webhook-signatures", title: t("api.webhook_signatures") },
          ...API_CATALOGUE.map((s) => ({
            id: `section-${s.id}`,
            title: t(`api.group_${s.id.replace(/-/g, "_")}`),
          })),
        ].map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            className="text-muted-foreground hover:text-foreground hover:bg-muted rounded-full border px-3 py-1 text-xs"
          >
            {item.title}
          </a>
        ))}
      </nav>

      <Card id="quickstart" className="scroll-mt-20">
        <CardHeader>
          <CardTitle className="text-base">{t("api.quick_start")}</CardTitle>
          <p className="text-muted-foreground text-sm">
            <RichText text={t("api.quickstart_intro", { base: apiBaseUrl })} href="/app/api-tokens" />
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          {API_QUICKSTART.map((step, i) => (
            <div key={step.title} className="space-y-1.5">
              <p className="text-sm font-medium">
                {i + 1}. {step.title}
              </p>
              <p className="text-muted-foreground text-sm">{step.description}</p>
              <CodeBlock>{fillPlaceholders(step.curl, apiBaseUrl)}</CodeBlock>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card id="auth" className="scroll-mt-20">
        <CardHeader>
          <CardTitle className="text-base">{t("api.auth_heading")}</CardTitle>
          <p className="text-muted-foreground text-sm">
            <RichText text={t("api.auth_intro")} />
          </p>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <CodeBlock>{"Authorization: Bearer <your_token>\nAccept: application/json"}</CodeBlock>
          <p className="text-muted-foreground">
            <RichText text={t("api.scopes_description")} />
          </p>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-muted-foreground px-4 py-2.5 text-left text-xs font-medium">{t("api.col_scope")}</th>
                  <th className="text-muted-foreground px-4 py-2.5 text-left text-xs font-medium">{t("api.col_grants")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {API_SCOPES.map(({ scope }) => (
                  <tr key={scope}>
                    <td className="text-brand px-4 py-2.5 font-mono text-xs whitespace-nowrap">{scope}</td>
                    <td className="text-muted-foreground px-4 py-2.5 text-xs">{t(`api.scope_${scope.replace(":", "_")}`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card id="conventions" className="scroll-mt-20">
        <CardHeader>
          <CardTitle className="text-base">{t("api.conventions_heading")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 text-sm">
          <div className="space-y-2">
            <p className="font-medium">{t("pagination.label")}</p>
            <p className="text-muted-foreground">
              <RichText text={t("api.pagination_page")} />
            </p>
            <p className="text-muted-foreground">
              <RichText text={t("api.pagination_cursor", { base: API_BASE_PATH })} />
            </p>
          </div>

          <div className="space-y-2">
            <p className="font-medium">{t("api.rate_limits")}</p>
            <p className="text-muted-foreground">
              <RichText
                text={t("api.rate_limits_description", {
                  perMinute: API_RATE_LIMITS.perMinute,
                  loginPerMinute: API_RATE_LIMITS.loginPerMinute,
                })}
              />
            </p>
          </div>

          <div className="space-y-3">
            <p className="font-medium">{t("api.errors")}</p>
            <div className="grid gap-3 lg:grid-cols-2">
              {API_ERRORS.map((err) => (
                <div key={err.status} className="space-y-1.5 rounded-lg border p-3">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <Badge variant="outline" className="font-mono">
                      {err.status}
                    </Badge>
                    {err.title}
                  </p>
                  <p className="text-muted-foreground text-xs">{err.description}</p>
                  <CodeBlock>{renderExample(err.example, apiBaseUrl)}</CodeBlock>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card id="webhook-signatures" className="scroll-mt-20">
        <CardHeader>
          <CardTitle className="text-base">{t("api.webhook_signatures")}</CardTitle>
          <p className="text-muted-foreground text-sm">
            <RichText text={t("api.webhook_signatures_description")} />
          </p>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="divide-y rounded-md border">
            {WEBHOOK_EVENTS.map((event) => (
              <div key={event} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:gap-3">
                <code className="text-brand w-48 shrink-0 text-xs">{event}</code>
                <span className="text-muted-foreground text-xs">{t(`webhook.event_${event.replace(".", "_")}`)}</span>
              </div>
            ))}
            <div className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:gap-3">
              <code className="text-brand w-48 shrink-0 text-xs">{WEBHOOK_TEST_EVENT}</code>
              <span className="text-muted-foreground text-xs">
                {t("webhook.event_test_ping")}
              </span>
            </div>
          </div>
          <CodeBlock>{"X-Webhook-Signature: t=<unix_timestamp>,v1=<signature>"}</CodeBlock>
          <p className="text-muted-foreground">
            <RichText text={t("api.webhook_signature_details")} />
          </p>
        </CardContent>
      </Card>

      {API_CATALOGUE.map((section) => (
        <Card key={section.id} id={`section-${section.id}`} className="scroll-mt-20">
          <CardHeader>
            <CardTitle className="text-base">{t(`api.group_${section.id.replace(/-/g, "_")}`)}</CardTitle>
            <p className="text-muted-foreground text-sm">{section.description}</p>
          </CardHeader>
          <CardContent className="space-y-3">
            {section.endpoints.map((ep) => (
              <EndpointBlock key={ep.id} t={t} ep={ep} apiBaseUrl={apiBaseUrl} />
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
