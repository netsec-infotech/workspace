/**
 * Laravel paginator JSON shapes for /api/v1.
 *
 *  - `resourceCollection()`  → `Resource::collection($query->paginate())`:
 *        `{ data, links:{first,last,prev,next}, meta:{current_page,from,last_page,links,path,per_page,to,total} }`
 *  - `paginatorArray()`      → a raw `LengthAwarePaginator` returned from a controller:
 *        top-level `current_page,data,first_page_url,from,last_page,last_page_url,links,next_page_url,path,per_page,prev_page_url,to,total`
 *  - `cursorCollection()`    → `Resource::collection($query->cursorPaginate())`:
 *        `{ data, links:{first:null,last:null,prev,next}, meta:{path,per_page,next_cursor,prev_cursor} }`
 *
 * Pure functions (no I/O) so they are unit-testable.
 */

export interface PageLink {
  url: string | null
  label: string
  active: boolean
}

/** `?page=` as Laravel resolves it: a positive integer, anything else → 1. */
export function pageParam(req: Request | URL | string, name = "page"): number {
  const url = typeof req === "string" ? new URL(req) : req instanceof URL ? req : new URL(req.url)
  const raw = url.searchParams.get(name)
  if (!raw || !/^\d+$/.test(raw)) return 1
  const n = Number(raw)
  return Number.isSafeInteger(n) && n >= 1 ? n : 1
}

/** The paginator `path`: the request URL without its query string. */
export function requestPath(req: Request | string): string {
  const url = new URL(typeof req === "string" ? req : req.url)
  return `${url.origin}${url.pathname}`
}

function range(from: number, to: number): number[] {
  const out: number[] = []
  for (let i = from; i <= to; i++) out.push(i)
  return out
}

/**
 * Illuminate\Pagination\UrlWindow (onEachSide = 3): the page numbers shown in
 * `meta.links`, with `"..."` separators.
 */
export function pageWindow(current: number, last: number, onEachSide = 3): (number | "...")[] {
  if (last < onEachSide * 2 + 8) return range(1, last)
  const window = onEachSide + 4
  if (current <= window) {
    return [...range(1, window + onEachSide), "...", last - 1, last]
  }
  if (current > last - window) {
    return [1, 2, "...", ...range(last - (window + (onEachSide - 1)), last)]
  }
  return [1, 2, "...", ...range(current - onEachSide, current + onEachSide), "...", last - 1, last]
}

interface PageState {
  page: number
  perPage: number
  total: number
  /** Number of rows actually returned for this page. */
  count: number
  path: string
}

function pageNumbers(s: PageState) {
  const lastPage = Math.max(1, Math.ceil(s.total / s.perPage))
  const from = s.count > 0 ? (s.page - 1) * s.perPage + 1 : null
  const to = s.count > 0 ? (s.page - 1) * s.perPage + s.count : null
  const url = (p: number) => `${s.path}?page=${p}`
  const prev = s.page > 1 ? url(s.page - 1) : null
  const next = s.page < lastPage ? url(s.page + 1) : null
  const links: PageLink[] = [
    { url: prev, label: "&laquo; Previous", active: false },
    ...pageWindow(s.page, lastPage).map((p) =>
      p === "..."
        ? { url: null, label: "...", active: false }
        : { url: url(p), label: String(p), active: p === s.page }
    ),
    { url: next, label: "Next &raquo;", active: false },
  ]
  return { lastPage, from, to, url, prev, next, links }
}

/** `Resource::collection($paginator)` */
export function resourceCollection<T>(data: T[], state: Omit<PageState, "count">) {
  const s = { ...state, count: data.length }
  const n = pageNumbers(s)
  return {
    data,
    links: { first: n.url(1), last: n.url(n.lastPage), prev: n.prev, next: n.next },
    meta: {
      current_page: s.page,
      from: n.from,
      last_page: n.lastPage,
      links: n.links,
      path: s.path,
      per_page: s.perPage,
      to: n.to,
      total: s.total,
    },
  }
}

/** A `LengthAwarePaginator` serialised directly (`return $query->paginate()`). */
export function paginatorArray<T>(data: T[], state: Omit<PageState, "count">) {
  const s = { ...state, count: data.length }
  const n = pageNumbers(s)
  return {
    current_page: s.page,
    data,
    first_page_url: n.url(1),
    from: n.from,
    last_page: n.lastPage,
    last_page_url: n.url(n.lastPage),
    links: n.links,
    next_page_url: n.next,
    path: s.path,
    per_page: s.perPage,
    prev_page_url: n.prev,
    to: n.to,
    total: s.total,
  }
}

// ── Cursor pagination ────────────────────────────────────────────────────────

export interface CursorState {
  /** Ordering column values of the boundary row, e.g. `{ id: 42 }`. */
  params: Record<string, string | number | null>
  /** Laravel's `_pointsToNextItems`. */
  next: boolean
}

/** Illuminate\Pagination\Cursor::encode() — url-safe base64 of the JSON params. */
export function encodeCursor(c: CursorState): string {
  const json = JSON.stringify({ ...c.params, _pointsToNextItems: c.next })
  return Buffer.from(json, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

/** Cursor::fromEncoded() — returns null for anything malformed (Laravel then serves page one). */
export function decodeCursor(raw: string | null | undefined): CursorState | null {
  if (!raw) return null
  try {
    const b64 = raw.replace(/-/g, "+").replace(/_/g, "/")
    const parsed = JSON.parse(Buffer.from(b64, "base64").toString("utf8"))
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null
    const { _pointsToNextItems, ...params } = parsed as Record<string, unknown>
    for (const v of Object.values(params)) {
      if (v !== null && typeof v !== "string" && typeof v !== "number") return null
    }
    return { params: params as CursorState["params"], next: _pointsToNextItems !== false }
  } catch {
    return null
  }
}

/**
 * Finish a cursor page. `rows` must have been fetched with `take: perPage + 1`
 * in the cursor's direction (for a "previous" cursor: reversed ordering — this
 * function flips the slice back into display order).
 */
export function sliceCursorPage<T>(
  rows: T[],
  perPage: number,
  cursor: CursorState | null,
  paramsOf: (row: T) => CursorState["params"]
): { items: T[]; nextCursor: string | null; prevCursor: string | null } {
  const hasMore = rows.length > perPage
  let items = rows.slice(0, perPage)
  const backwards = cursor !== null && !cursor.next
  if (backwards) items = items.reverse()

  // CursorPaginator::nextCursor()/previousCursor()
  const hasNext = cursor === null || cursor.next ? hasMore : true
  const hasPrev = cursor === null ? false : cursor.next ? true : hasMore

  const first = items[0]
  const last = items[items.length - 1]
  return {
    items,
    nextCursor: hasNext && last ? encodeCursor({ params: paramsOf(last), next: true }) : null,
    prevCursor: hasPrev && first ? encodeCursor({ params: paramsOf(first), next: false }) : null,
  }
}

/** `Resource::collection($query->cursorPaginate())` */
export function cursorCollection<T>(
  data: T[],
  state: { path: string; perPage: number; nextCursor: string | null; prevCursor: string | null }
) {
  const url = (c: string | null) => (c ? `${state.path}?cursor=${c}` : null)
  return {
    data,
    links: { first: null, last: null, prev: url(state.prevCursor), next: url(state.nextCursor) },
    meta: {
      path: state.path,
      per_page: state.perPage,
      next_cursor: state.nextCursor,
      prev_cursor: state.prevCursor,
    },
  }
}
