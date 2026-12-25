import { prisma } from "@/lib/db"
import { handler, parseBody, ok, created } from "@/lib/api"
import { requireUser } from "@/lib/session"
import { guardDemo } from "@/lib/demo"
import { mintToken, parseAbilities } from "@/lib/bearer"
import { tokenCreateSchema } from "@/modules/developer/schemas"
import { TOKENABLE_TYPE } from "@/modules/developer/constants"

export const GET = handler(async () => {
  const user = await requireUser()
  const tokens = await prisma.personalAccessToken.findMany({
    where: { tokenable_type: TOKENABLE_TYPE, tokenable_id: user.id },
    orderBy: { id: "desc" },
  })
  return ok(
    tokens.map((t) => ({
      id: t.id,
      name: t.name,
      abilities: parseAbilities(t.abilities),
      last_used_at: t.last_used_at?.toISOString() ?? null,
      expires_at: t.expires_at?.toISOString() ?? null,
      created_at: t.created_at.toISOString(),
    }))
  )
})

export const POST = handler(async (req) => {
  const user = await requireUser()
  guardDemo()
  const { name, abilities, expires_at } = await parseBody(req, tokenCreateSchema)

  // Empty selection grants full access (`*`), mirroring the Laravel behaviour.
  const grantedAbilities = abilities.length ? abilities : ["*"]
  // `expires_at` (nullable|date|after:now) is validated by the schema — ApiTokenController@store.
  const expiresAt = expires_at ? new Date(expires_at) : null

  // Token stored HASHED (sha256); the plaintext "{id}|{plain}" is returned once.
  const minted = await mintToken(user.id, name, grantedAbilities, expiresAt)

  return created({
    id: minted.id,
    name,
    abilities: grantedAbilities,
    token: minted.plainTextToken,
    expires_at: expiresAt?.toISOString() ?? null,
    created_at: minted.createdAt.toISOString(),
  })
})
