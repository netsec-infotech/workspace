import fs from "node:fs"
import path from "node:path"

/**
 * Filesystem route inventory. The smoke suite sweeps whatever the App Router
 * actually exposes, so a new page/endpoint is covered the moment it is added
 * rather than when someone remembers to extend a list.
 */

const APP_DIR = path.resolve(process.cwd(), "src/app")

export interface RouteEntry {
  /** URL path with route groups stripped, e.g. /app/contacts */
  url: string
  /** Source file, relative to the repo root. */
  file: string
  /** true when the path still contains a [param] / [...catchAll] segment. */
  dynamic: boolean
  /** Exported HTTP methods (route handlers only). */
  methods: string[]
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

/** src/app/(app)/contacts/page.tsx → /contacts */
function toUrl(file: string): string {
  const rel = path.relative(APP_DIR, file)
  const segments = path
    .dirname(rel)
    .split(path.sep)
    .filter((s) => s !== "." && !(s.startsWith("(") && s.endsWith(")")) && !s.startsWith("@"))
  return "/" + segments.join("/")
}

const METHOD_RE = /export\s+(?:async\s+)?(?:const|function)\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g

function readMethods(file: string): string[] {
  const src = fs.readFileSync(file, "utf8")
  const found = new Set<string>()
  for (const m of src.matchAll(METHOD_RE)) found.add(m[1])
  return [...found]
}

let cache: { pages: RouteEntry[]; handlers: RouteEntry[] } | null = null

function scan() {
  if (cache) return cache
  const files = walk(APP_DIR)
  const pages: RouteEntry[] = []
  const handlers: RouteEntry[] = []
  for (const file of files) {
    const base = path.basename(file)
    const rel = path.relative(process.cwd(), file)
    const url = toUrl(file)
    const dynamic = /\[.+?\]/.test(url)
    if (base === "page.tsx" || base === "page.ts") {
      pages.push({ url: url === "" ? "/" : url, file: rel, dynamic, methods: ["GET"] })
    } else if (base === "route.ts" || base === "route.tsx") {
      handlers.push({ url, file: rel, dynamic, methods: readMethods(file) })
    }
  }
  cache = { pages, handlers }
  return cache
}

export function allPages(): RouteEntry[] {
  return scan().pages
}

export function allHandlers(): RouteEntry[] {
  return scan().handlers
}

/** Static (no [param]) GET endpoints under a URL prefix — the sweepable set. */
export function staticGetEndpoints(prefix: string): RouteEntry[] {
  return allHandlers().filter(
    (r) => !r.dynamic && r.url.startsWith(prefix) && r.methods.includes("GET")
  )
}

/** Static pages under a URL prefix. */
export function staticPages(prefix: string): RouteEntry[] {
  return allPages().filter((r) => !r.dynamic && r.url.startsWith(prefix))
}
