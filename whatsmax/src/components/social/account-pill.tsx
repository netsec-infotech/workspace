/* eslint-disable @next/next/no-img-element -- remote platform avatars */
import { SocialBrandIcon } from "@/components/social/networks"

/** Profile picture with a network badge, falling back to the brand icon. */
export function AccountAvatar({
  network,
  name,
  pictureUrl,
  size = "h-5 w-5",
}: {
  network: string
  name: string | null
  pictureUrl: string | null
  size?: string
}) {
  if (!pictureUrl) return <SocialBrandIcon network={network} className="h-4 w-4 shrink-0" />
  return (
    <span className="relative shrink-0">
      <img src={pictureUrl} alt={name ?? ""} className={`${size} rounded-full object-cover`} />
      <span className="bg-background ring-background absolute -right-0.5 -bottom-0.5 flex h-3 w-3 items-center justify-center rounded-full ring-1">
        <SocialBrandIcon network={network} className="h-2.5 w-2.5" />
      </span>
    </span>
  )
}

/** Read-only "posted to" pill (Posts/Index.jsx account pills). */
export function AccountPill({
  network,
  name,
  pictureUrl,
}: {
  network: string
  name: string | null
  pictureUrl: string | null
}) {
  return (
    <span className="bg-muted/60 inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs">
      <AccountAvatar network={network} name={name} pictureUrl={pictureUrl} size="h-4 w-4" />
      <span className="truncate">{name ?? network}</span>
    </span>
  )
}
