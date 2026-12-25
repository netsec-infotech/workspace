import { describe, it, expect } from "vitest"
import {
  pageParam,
  requestPath,
  pageWindow,
  resourceCollection,
  paginatorArray,
  encodeCursor,
  decodeCursor,
  sliceCursorPage,
  cursorCollection,
} from "@/app/api/v1/_lib/pagination"

/** Laravel paginator JSON shapes, as consumed by API clients following `links.next` / `meta.next_cursor`. */

describe("pageParam / requestPath", () => {
  it("resolves ?page= like Laravel (positive integer, else 1)", () => {
    expect(pageParam("http://x/api/v1/segments")).toBe(1)
    expect(pageParam("http://x/api/v1/segments?page=3")).toBe(3)
    for (const bad of ["0", "-2", "abc", "1.5", ""]) {
      expect(pageParam(`http://x/api/v1/segments?page=${bad}`), bad).toBe(1)
    }
  })

  it("strips the query string for `path`", () => {
    expect(requestPath("http://x/api/v1/segments?page=2&foo=1")).toBe("http://x/api/v1/segments")
  })
})

describe("pageWindow (UrlWindow, onEachSide=3)", () => {
  it("lists every page for short paginators", () => {
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5])
    expect(pageWindow(7, 13)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])
  })

  it("elides the middle near the beginning", () => {
    expect(pageWindow(2, 30)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, "...", 29, 30])
  })

  it("elides the middle near the end", () => {
    expect(pageWindow(29, 30)).toEqual([1, 2, "...", 21, 22, 23, 24, 25, 26, 27, 28, 29, 30])
  })

  it("shows both elisions in the middle", () => {
    expect(pageWindow(15, 30)).toEqual([1, 2, "...", 12, 13, 14, 15, 16, 17, 18, "...", 29, 30])
  })
})

describe("resourceCollection()", () => {
  const path = "http://x/api/v1/segments"

  it("emits {data, links, meta} exactly like Resource::collection($paginator)", () => {
    const out = resourceCollection([{ id: 3 }, { id: 2 }], { page: 2, perPage: 2, total: 5, path })
    expect(Object.keys(out)).toEqual(["data", "links", "meta"])
    expect(out.links).toEqual({
      first: `${path}?page=1`,
      last: `${path}?page=3`,
      prev: `${path}?page=1`,
      next: `${path}?page=3`,
    })
    expect(out.meta).toMatchObject({
      current_page: 2,
      from: 3,
      last_page: 3,
      path,
      per_page: 2,
      to: 4,
      total: 5,
    })
    expect(Object.keys(out.meta)).toEqual([
      "current_page", "from", "last_page", "links", "path", "per_page", "to", "total",
    ])
    expect(out.meta.links[0]).toEqual({ url: `${path}?page=1`, label: "&laquo; Previous", active: false })
    expect(out.meta.links.at(-1)).toEqual({ url: `${path}?page=3`, label: "Next &raquo;", active: false })
    expect(out.meta.links[2]).toEqual({ url: `${path}?page=2`, label: "2", active: true })
  })

  it("has null prev/next/from/to on an empty single page", () => {
    const out = resourceCollection([], { page: 1, perPage: 25, total: 0, path })
    expect(out.links.prev).toBeNull()
    expect(out.links.next).toBeNull()
    expect(out.meta.from).toBeNull()
    expect(out.meta.to).toBeNull()
    expect(out.meta.last_page).toBe(1)
  })
})

describe("paginatorArray()", () => {
  it("emits the raw LengthAwarePaginator keys at top level", () => {
    const path = "http://x/api/v1/audit-log"
    const out = paginatorArray([{ id: 1 }], { page: 1, perPage: 50, total: 1, path })
    expect(Object.keys(out)).toEqual([
      "current_page", "data", "first_page_url", "from", "last_page", "last_page_url", "links",
      "next_page_url", "path", "per_page", "prev_page_url", "to", "total",
    ])
    expect(out.first_page_url).toBe(`${path}?page=1`)
    expect(out.next_page_url).toBeNull()
    expect(out.prev_page_url).toBeNull()
    expect(out.from).toBe(1)
    expect(out.to).toBe(1)
  })
})

describe("cursor pagination", () => {
  it("round-trips Laravel's url-safe base64 cursor", () => {
    const cursor = encodeCursor({ params: { id: 42 }, next: true })
    expect(cursor).not.toMatch(/[+/=]/)
    expect(JSON.parse(Buffer.from(cursor, "base64").toString())).toEqual({
      id: 42,
      _pointsToNextItems: true,
    })
    expect(decodeCursor(cursor)).toEqual({ params: { id: 42 }, next: true })
  })

  it("ignores malformed cursors (Laravel serves the first page)", () => {
    expect(decodeCursor("not base64 json")).toBeNull()
    expect(decodeCursor(Buffer.from("[1,2]").toString("base64"))).toBeNull()
    expect(decodeCursor(Buffer.from('{"id":{"x":1}}').toString("base64"))).toBeNull()
    expect(decodeCursor(null)).toBeNull()
  })

  it("first page: next cursor only when there is more", () => {
    const rows = [{ id: 5 }, { id: 4 }, { id: 3 }]
    const page = sliceCursorPage(rows, 2, null, (r) => ({ id: r.id }))
    expect(page.items).toEqual([{ id: 5 }, { id: 4 }])
    expect(decodeCursor(page.nextCursor)).toEqual({ params: { id: 4 }, next: true })
    expect(page.prevCursor).toBeNull()

    const last = sliceCursorPage([{ id: 5 }], 2, null, (r) => ({ id: r.id }))
    expect(last.nextCursor).toBeNull()
  })

  it("forward page: prev cursor always, next only with more", () => {
    const cursor = { params: { id: 4 }, next: true }
    const page = sliceCursorPage([{ id: 3 }, { id: 2 }], 2, cursor, (r) => ({ id: r.id }))
    expect(page.items).toEqual([{ id: 3 }, { id: 2 }])
    expect(page.nextCursor).toBeNull()
    expect(decodeCursor(page.prevCursor)).toEqual({ params: { id: 3 }, next: false })
  })

  it("backward page: rows arrive reversed and are flipped back", () => {
    const cursor = { params: { id: 3 }, next: false }
    // Reversed query (id asc): 4, 5, 6 with perPage 2 → has more
    const page = sliceCursorPage([{ id: 4 }, { id: 5 }, { id: 6 }], 2, cursor, (r) => ({ id: r.id }))
    expect(page.items).toEqual([{ id: 5 }, { id: 4 }])
    expect(decodeCursor(page.nextCursor)).toEqual({ params: { id: 4 }, next: true })
    expect(decodeCursor(page.prevCursor)).toEqual({ params: { id: 5 }, next: false })
  })

  it("cursorCollection() emits the CursorPaginator resource shape", () => {
    const out = cursorCollection([{ id: 1 }], {
      path: "http://x/api/v1/contacts",
      perPage: 25,
      nextCursor: "abc",
      prevCursor: null,
    })
    expect(out.links).toEqual({ first: null, last: null, prev: null, next: "http://x/api/v1/contacts?cursor=abc" })
    expect(out.meta).toEqual({
      path: "http://x/api/v1/contacts",
      per_page: 25,
      next_cursor: "abc",
      prev_cursor: null,
    })
  })
})
