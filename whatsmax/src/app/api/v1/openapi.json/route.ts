import { handler, ok } from "@/lib/api"
import { env } from "@/lib/env"
import { buildOpenApiDocument } from "@/modules/developer/api-catalogue"

/**
 * GET /api/v1/openapi.json — OpenAPI 3.1 description of the public REST API.
 * Public on purpose (no bearer token): it only describes the API, and tools
 * such as Postman or code generators fetch it without credentials. Built from
 * the same catalogue as the in-app reference page (/app/api-docs).
 */
export const GET = handler(async () =>
  ok(buildOpenApiDocument({ baseUrl: env.appUrl, appName: env.appName }), {
    headers: { "Cache-Control": "public, max-age=300" },
  })
)
