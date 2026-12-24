# API Error Handling & Response Parser Fix

## Root Cause
`client/src/lib/api.ts` previously called `await res.json().catch(() => ({}))` and threw `new Error(data.error || ...)`, which dropped non-JSON bodies, masked HTML gateway errors, didn't capture `requestId` or HTTP `status`, and didn't support nested `{ error: { code, message, details } }` payloads.

## Fix Implemented (`client/src/lib/api.ts`)
- Added typed `ApiError` class (`message`, `status`, `code`, `details`, `requestId`).
- Added `parseApiResponse()` which reads `response.text()` **exactly once**, safely parses JSON if valid, avoids exposing raw HTML, handles empty `204`/`200` bodies cleanly, and maps HTTP statuses (`400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`, `502`, `503`) to clear user-facing messages.
- Preserved backward compatibility for `apiFetch`, `apiJson`, and `downloadWithAuth`.
