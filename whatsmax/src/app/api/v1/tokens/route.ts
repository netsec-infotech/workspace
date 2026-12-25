import { prisma } from "@/lib/db"
import { ok, created } from "@/lib/api"
import { guardDemo } from "@/lib/demo"
import { requireBearer, mintToken, parseAbilities } from "@/lib/bearer"
import { TOKENABLE_TYPE } from "@/modules/developer/constants"
import { iso } from "../_lib/resources"
import { tokenStoreSchema } from "../_lib/schemas"
import { v1Handler, parseInput } from "../_lib/http"

/** GET /api/v1/tokens — list the token user's personal access tokens. */
export const GET = v1Handler(async (req) => {
  const { user } = await requireBearer(req)
  const tokens = await prisma.personalAccessToken.findMany({
    where: { tokenable_type: TOKENABLE_TYPE, tokenable_id: user.id },
    orderBy: { id: "desc" },
  })
  return ok({
    data: tokens.map((t) => ({
      id: t.id,
      name: t.name,
      abilities: parseAbilities(t.abilities),
      last_used_at: iso(t.last_used_at),
      expires_at: iso(t.expires_at),
      created_at: iso(t.created_at),
    })),
  })
})

/** POST /api/v1/tokens — issue a new token (plaintext returned once). */
export const POST = v1Handler(async (req) => {
  const { user } = await requireBearer(req)
  guardDemo()
  const data = await parseInput(req, tokenStoreSchema)

  const abilities = data.abilities?.length ? data.abilities : ["*"]
  // `date` + `after:now` are enforced by the schema (422 with an `errors` map).
  const expiresAt = data.expires_at ? new Date(data.expires_at) : null

  const minted = await mintToken(user.id, data.name, abilities, expiresAt)

  return created({
    id: minted.id,
    name: data.name,
    token: minted.plainTextToken,
    abilities,
    expires_at: iso(expiresAt),
    created_at: iso(minted.createdAt),
  })
})
