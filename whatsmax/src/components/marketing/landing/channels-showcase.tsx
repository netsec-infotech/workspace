import { Mail, MessageSquareText } from "lucide-react";
import {
  ChannelBrandMark,
  isChannelBrand,
} from "@/components/brand/channel-marks";
import { SectionHeading } from "./section-heading";

/**
 * Channels showcase — Welcome.jsx ChannelsSection. Brand marks are drawn inline
 * from channel-marks.tsx in each brand's own colour (as channel-strip.tsx did);
 * SMS and email have no brand, so they take lucide glyphs on the brand tint.
 */
function ChannelGlyph({ channel }: { channel: string }) {
  if (isChannelBrand(channel)) {
    return <ChannelBrandMark brand={channel} className="h-7 w-7" />;
  }
  return channel === "sms" ? (
    <MessageSquareText className="text-brand h-7 w-7" aria-hidden />
  ) : (
    <Mail className="text-brand h-7 w-7" aria-hidden />
  );
}

export function ChannelsShowcase({
  badge,
  title,
  subtitle,
  channels,
}: {
  badge?: string;
  title: string;
  subtitle?: string;
  channels: { key: string; title: string; desc: string }[];
}) {
  if (channels.length === 0) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
      <SectionHeading badge={badge} title={title} subtitle={subtitle} />
      <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {channels.map((c, i) => (
          <li
            key={`${c.key}-${i}`}
            data-reveal-on-scroll
            className="bg-card border-border hover:border-primary/40 rounded-3xl border p-7 transition-all duration-300 hover:shadow-lg"
          >
            <span className="bg-muted mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl">
              <ChannelGlyph channel={c.key} />
            </span>
            <h3 className="font-display text-lg font-bold tracking-tight">
              {c.title}
            </h3>
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
              {c.desc}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
