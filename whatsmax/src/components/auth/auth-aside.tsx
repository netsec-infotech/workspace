"use client";

import { useTranslation } from "react-i18next";
import { Inbox, Megaphone, Workflow, type LucideIcon } from "lucide-react";
import {
  ChannelBrandMark,
  type ChannelBrand,
} from "@/components/brand/channel-marks";

type Point = { icon: LucideIcon; title: string; body: string };

/*
 * The copy lives in en.json under auth.aside_* (Layouts/AuthLayout.jsx keeps
 * its LeftPane copy under auth.tagline / auth.feature1..3; this pane has a
 * title + body per point, so it carries its own keys). /login is the single
 * sign-in page for clients and admins alike, so there is one set of copy.
 */
const COPY = {
  title: "auth.aside_client_title",
  subtitle: "auth.aside_client_subtitle",
  points: [
    {
      icon: Inbox,
      title: "auth.aside_client_point1_title",
      body: "auth.aside_client_point1_body",
    },
    {
      icon: Workflow,
      title: "auth.aside_client_point2_title",
      body: "auth.aside_client_point2_body",
    },
    {
      icon: Megaphone,
      title: "auth.aside_client_point3_title",
      body: "auth.aside_client_point3_body",
    },
  ] satisfies Point[],
};

// Drawn white: on the ink panel the brands' own colours compete with the mint,
// and the panel is dark in both themes.
const CHANNELS: { slug: ChannelBrand; name: string }[] = [
  { slug: "whatsapp", name: "WhatsApp" },
  { slug: "instagram", name: "Instagram" },
  { slug: "messenger", name: "Messenger" },
  { slug: "telegram", name: "Telegram" },
  { slug: "shopify", name: "Shopify" },
];

/**
 * The brand half of the auth split: an ink panel, dark in both themes, that
 * says what the product does while the form half stays quiet. Desktop only;
 * below `lg` the form takes the full width.
 */
export function AuthAside() {
  const { t } = useTranslation();
  const copy = COPY;

  return (
    <aside className="hidden p-3 lg:block">
      <div className="marketing-glow bg-ink relative isolate flex h-full ring-1 ring-white/10 flex-col justify-between overflow-hidden rounded-3xl p-12 xl:p-16">
        <div className="relative my-auto max-w-lg">
          <h2
            data-reveal
            style={{ animationDelay: "80ms" }}
            className="font-display text-4xl leading-[1.1] font-bold tracking-tight text-brand-gradient text-balance xl:text-5xl"
          >
            {t(copy.title)}
          </h2>
          <p
            data-reveal
            style={{ animationDelay: "160ms" }}
            className="text-ink-foreground mt-5 text-base leading-relaxed text-pretty"
          >
            {t(copy.subtitle)}
          </p>

          <ul className="mt-12 space-y-6">
            {copy.points.map((point, i) => (
              <li
                key={point.title}
                data-reveal
                style={{ animationDelay: `${240 + i * 80}ms` }}
                className="flex items-start gap-4"
              >
                <span className="bg-brand-gradient text-primary-foreground flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                  <point.icon className="h-5 w-5" strokeWidth={1.75} />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-white">
                    {t(point.title)}
                  </span>
                  <span className="text-ink-muted mt-1 block text-sm leading-relaxed">
                    {t(point.body)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative border-t border-white/10 pt-8">
          <p className="text-ink-muted text-sm">{t("auth.aside_channels")}</p>
          <ul className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-4">
            {CHANNELS.map((channel) => (
              <li key={channel.slug}>
                <ChannelBrandMark
                  brand={channel.slug}
                  title={channel.name}
                  color="#ffffff"
                  className="h-6 w-6 opacity-70"
                />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}
