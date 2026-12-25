"use client"

/* eslint-disable @next/next/no-img-element -- remote, user-supplied media URLs */

import type { ComponentType } from "react"
import { useTranslation } from "react-i18next"
import { Bookmark, Heart, MessageCircle, Repeat2, Share2, ThumbsUp } from "lucide-react"

/**
 * Per-network live post mock-ups — port of the six preview cards in
 * resources/js/Pages/Social/Composer.jsx (Twitter / Facebook / Instagram /
 * LinkedIn / TikTok / YouTube).
 */

export interface PreviewProps {
  body: string
  mediaUrls: string[]
  accountName: string | null
  pictureUrl: string | null
}

const isVideo = (url: string) => /\.(mp4|mov|webm|m4v)(\?|$)/i.test(url)

function Media({ url, className }: { url: string; className: string }) {
  return isVideo(url) ? (
    <video src={url} className={className} muted playsInline controls={false} />
  ) : (
    <img src={url} alt="" className={className} />
  )
}

function PreviewAvatar({
  name,
  pictureUrl,
  className = "h-10 w-10",
  ring = false,
}: {
  name: string | null
  pictureUrl: string | null
  className?: string
  ring?: boolean
}) {
  const initial = (name?.[0] ?? "U").toUpperCase()
  if (ring) {
    return (
      <div
        className={`${className} shrink-0 rounded-full bg-gradient-to-tr from-yellow-400 via-pink-500 to-purple-600 p-0.5`}
      >
        {pictureUrl ? (
          <img src={pictureUrl} alt={name ?? ""} className="h-full w-full rounded-full object-cover" />
        ) : (
          <div className="bg-card text-muted-foreground flex h-full w-full items-center justify-center rounded-full text-xs font-bold">
            {initial}
          </div>
        )}
      </div>
    )
  }
  return pictureUrl ? (
    <img src={pictureUrl} alt={name ?? ""} className={`${className} shrink-0 rounded-full object-cover`} />
  ) : (
    <div
      className={`${className} bg-muted text-muted-foreground flex shrink-0 items-center justify-center rounded-full text-xs font-bold`}
    >
      {initial}
    </div>
  )
}

const Placeholder = ({ children }: { children: string }) => (
  <span className="text-muted-foreground italic">{children}</span>
)

const shell = "bg-card rounded-2xl border text-sm font-[system-ui]"

function TwitterPreview({ body, mediaUrls, accountName, pictureUrl }: PreviewProps) {
  const { t } = useTranslation()
  const handle = accountName ? `@${accountName.toLowerCase().replace(/\s+/g, "")}` : "@youraccount"
  return (
    <div className={`${shell} p-4`}>
      <div className="flex gap-3">
        <PreviewAvatar name={accountName} pictureUrl={pictureUrl} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold">{accountName ?? t("social.preview_your_account")}</span>
            <span className="text-muted-foreground text-xs">{handle} · {t("social.preview_now")}</span>
          </div>
          <p className="mt-1 leading-snug break-words whitespace-pre-wrap">
            {body || <Placeholder>{t("social.preview_tweet_placeholder")}</Placeholder>}
          </p>
          {mediaUrls[0] && (
            <Media url={mediaUrls[0]} className="mt-2 max-h-48 w-full rounded-xl object-cover" />
          )}
          <div className="text-muted-foreground mt-3 flex items-center gap-5 text-xs">
            <span className="flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" /> 0</span>
            <span className="flex items-center gap-1"><Repeat2 className="h-3.5 w-3.5" /> 0</span>
            <span className="flex items-center gap-1"><Heart className="h-3.5 w-3.5" /> 0</span>
            <span className="flex items-center gap-1"><Bookmark className="h-3.5 w-3.5" /> 0</span>
            <span className="flex items-center gap-1"><Share2 className="h-3.5 w-3.5" /> 0</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function FacebookPreview({ body, mediaUrls, accountName, pictureUrl }: PreviewProps) {
  const { t } = useTranslation()
  return (
    <div className={`${shell} overflow-hidden p-4`}>
      <div className="mb-3 flex items-center gap-2">
        <PreviewAvatar name={accountName} pictureUrl={pictureUrl} className="h-9 w-9" />
        <div>
          <p className="text-sm font-semibold">{accountName ?? t("social.preview_your_page")}</p>
          <p className="text-muted-foreground text-xs">
            {t("social.preview_just_now")} · <span className="text-blue-500">{t("social.preview_public")}</span>
          </p>
        </div>
      </div>
      <p className="leading-snug break-words whitespace-pre-wrap">
        {body || <Placeholder>{t("social.preview_post_placeholder")}</Placeholder>}
      </p>
      {mediaUrls[0] && (
        <Media url={mediaUrls[0]} className="-mx-4 mt-3 max-h-52 w-[calc(100%+2rem)] max-w-none object-cover" />
      )}
      <div className="text-muted-foreground mt-3 flex items-center justify-between border-t pt-2 text-xs">
        <span className="flex items-center gap-1"><ThumbsUp className="h-3.5 w-3.5" /> {t("social.preview_like")}</span>
        <span className="flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" /> {t("social.preview_comment")}</span>
        <span className="flex items-center gap-1"><Share2 className="h-3.5 w-3.5" /> {t("social.preview_share")}</span>
      </div>
    </div>
  )
}

function InstagramPreview({ body, mediaUrls, accountName, pictureUrl }: PreviewProps) {
  const { t } = useTranslation()
  const handle = accountName
    ? accountName.startsWith("@")
      ? accountName.slice(1)
      : accountName.toLowerCase().replace(/\s+/g, "_")
    : "youraccount"
  return (
    <div className={`${shell} overflow-hidden`}>
      <div className="flex items-center gap-2 border-b px-3 py-2.5">
        <PreviewAvatar name={accountName} pictureUrl={pictureUrl} className="h-8 w-8" ring />
        <span className="text-xs font-semibold">@{handle}</span>
      </div>
      {mediaUrls[0] ? (
        <Media url={mediaUrls[0]} className="max-h-52 w-full object-cover" />
      ) : (
        <div className="bg-muted text-muted-foreground flex h-36 w-full items-center justify-center text-xs">
          {t("social.preview_photo_video")}
        </div>
      )}
      <div className="px-3 pt-2 pb-3">
        <div className="text-muted-foreground mb-2 flex items-center gap-3">
          <Heart className="h-5 w-5" />
          <MessageCircle className="h-5 w-5" />
          <Share2 className="h-5 w-5" />
          <Bookmark className="ml-auto h-5 w-5" />
        </div>
        <p className="text-xs leading-snug break-words whitespace-pre-wrap">
          <span className="mr-1 font-semibold">{handle}</span>
          {body || <Placeholder>{t("social.preview_caption_placeholder")}</Placeholder>}
        </p>
      </div>
    </div>
  )
}

function LinkedInPreview({ body, mediaUrls, accountName, pictureUrl }: PreviewProps) {
  const { t } = useTranslation()
  return (
    <div className={`${shell} p-4`}>
      <div className="mb-3 flex items-center gap-2">
        <PreviewAvatar name={accountName} pictureUrl={pictureUrl} />
        <div>
          <p className="text-sm font-semibold">{accountName ?? t("social.preview_your_profile")}</p>
          <p className="text-muted-foreground text-xs">{t("social.preview_now")} · 🌐</p>
        </div>
      </div>
      <p className="leading-snug break-words whitespace-pre-wrap">
        {body || <Placeholder>{t("social.preview_post_placeholder")}</Placeholder>}
      </p>
      {mediaUrls[0] && (
        <Media url={mediaUrls[0]} className="mt-3 max-h-48 w-full rounded-lg object-cover" />
      )}
      <div className="text-muted-foreground mt-3 flex items-center gap-4 border-t pt-2 text-xs">
        <span className="flex items-center gap-1"><ThumbsUp className="h-3.5 w-3.5" /> {t("social.preview_like")}</span>
        <span className="flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" /> {t("social.preview_comment")}</span>
        <span className="flex items-center gap-1"><Repeat2 className="h-3.5 w-3.5" /> {t("social.preview_repost")}</span>
        <span className="flex items-center gap-1"><Share2 className="h-3.5 w-3.5" /> {t("social.preview_send")}</span>
      </div>
    </div>
  )
}

function TikTokPreview({ body, mediaUrls, accountName }: PreviewProps) {
  const { t } = useTranslation()
  const handle = accountName ? `@${accountName.toLowerCase().replace(/\s+/g, "")}` : "@youraccount"
  return (
    <div className="overflow-hidden rounded-2xl border bg-black text-sm font-[system-ui]">
      <div className="relative">
        {mediaUrls[0] ? (
          <Media url={mediaUrls[0]} className="max-h-64 w-full object-cover" />
        ) : (
          <div className="flex h-52 w-full items-center justify-center bg-neutral-900 text-xs text-neutral-500">
            {t("social.preview_video")}
          </div>
        )}
        <div className="absolute right-0 bottom-0 left-0 bg-gradient-to-t from-black/80 to-transparent p-3">
          <p className="mb-1 text-xs font-semibold text-white">{handle}</p>
          <p className="line-clamp-2 text-xs break-words whitespace-pre-wrap text-white/90">
            {body || <span className="text-white/50 italic">{t("social.preview_caption_short")}</span>}
          </p>
        </div>
        <div className="absolute right-2 bottom-10 flex flex-col items-center gap-3 text-xs text-white">
          <div className="flex flex-col items-center"><Heart className="h-5 w-5" /><span>0</span></div>
          <div className="flex flex-col items-center"><MessageCircle className="h-5 w-5" /><span>0</span></div>
          <div className="flex flex-col items-center"><Share2 className="h-5 w-5" /><span>0</span></div>
        </div>
      </div>
    </div>
  )
}

function YouTubePreview({ body, mediaUrls, accountName }: PreviewProps) {
  const { t } = useTranslation()
  return (
    <div className={`${shell} overflow-hidden`}>
      {mediaUrls[0] ? (
        <Media url={mediaUrls[0]} className="max-h-44 w-full object-cover" />
      ) : (
        <div className="bg-muted flex h-36 w-full items-center justify-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-600">
            <div className="ml-1 border-t-[8px] border-b-[8px] border-l-[14px] border-t-transparent border-b-transparent border-l-white" />
          </div>
        </div>
      )}
      <div className="p-3">
        <p className="line-clamp-2 leading-snug font-semibold">
          {body?.split("\n")[0] || <Placeholder>{t("social.preview_video_title_placeholder")}</Placeholder>}
        </p>
        <p className="text-muted-foreground mt-1 text-xs">
          {accountName ?? t("social.preview_your_channel")} · {t("social.preview_youtube_meta")}
        </p>
      </div>
    </div>
  )
}

export const PREVIEW_COMPONENTS: Record<string, ComponentType<PreviewProps>> = {
  twitter: TwitterPreview,
  facebook: FacebookPreview,
  instagram: InstagramPreview,
  linkedin: LinkedInPreview,
  tiktok: TikTokPreview,
  youtube: YouTubePreview,
}
