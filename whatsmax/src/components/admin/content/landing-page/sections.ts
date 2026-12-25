/**
 * The editor's section catalogue — a data description of every tab in
 * Pages/Admin/LandingPage/Index.jsx, rendered by landing-page-form.tsx. Field
 * names are the `landing.*` key without the prefix. Keeping this a plain table
 * means the 241 keys are listed once here and once in LANDING_DEFAULTS.
 */

export type FieldKind = "text" | "textarea" | "icon" | "channel" | "url"

export interface FieldSpec {
  name: string
  label: string
  kind?: FieldKind
  hint?: string
  placeholder?: string
  rows?: number
  /** Spans the whole row in a two-column grid. */
  wide?: boolean
}

/** A numbered family: `${prefix}_${i}_${field}` for i in 1..count. */
export interface RepeatSpec {
  title: string
  prefix: string
  count: number
  /** `null` field name means the item key is `${prefix}_${i}` with no suffix. */
  fields: (Omit<FieldSpec, "name"> & { name: string | null })[]
  columns?: 2 | 3
}

export interface SectionSpec {
  key: string
  group: "general" | "home" | "pages"
  label: string
  /** Section heading shown on the card. */
  title: string
  /** `landing.<toggle>` — the per-section visibility switch, when there is one. */
  toggle?: string
  /** Public URL for the "Preview" link. */
  preview?: string
  note?: string
  fields?: FieldSpec[]
  repeats?: RepeatSpec[]
}

// Lucide slugs Laravel offers in its icon <select>; landing/icons.tsx maps them.
export const ICON_OPTIONS = [
  "cpu",
  "message-square",
  "bar-chart-2",
  "users",
  "share-2",
  "shield-check",
  "zap",
  "star",
  "layout",
  "arrow-right",
  "globe",
  "trending-up",
  "check-circle",
  "server",
] as const

export const CHANNEL_OPTIONS = [
  "whatsapp",
  "messenger",
  "instagram",
  "telegram",
  "wechat",
  "sms",
  "email",
] as const

const badgeTitleSubtitle = (prefix: string): FieldSpec[] => [
  { name: `${prefix}_badge`, label: "Section badge" },
  { name: `${prefix}_title`, label: "Section title" },
  {
    name: `${prefix}_subtitle`,
    label: "Section subtitle",
    hint: "Displayed below the title",
    kind: "textarea",
    rows: 2,
    wide: true,
  },
]

const iconTitleDesc = [
  { name: "icon", label: "Icon", kind: "icon" as const },
  { name: "title", label: "Title" },
  { name: "desc", label: "Description" },
]

export const SECTIONS: SectionSpec[] = [
  {
    key: "navbar",
    group: "general",
    label: "Navbar",
    title: "Navbar buttons",
    fields: [
      { name: "signin_label", label: "Sign in button label", placeholder: "Sign In" },
      { name: "getstarted_label", label: "Get started button label", placeholder: "Start Free Trial" },
    ],
  },
  {
    key: "seo",
    group: "general",
    label: "SEO",
    title: "Search engine optimization",
    fields: [
      {
        name: "seo_title",
        label: "Meta title",
        placeholder: ":brand — One Inbox for WhatsApp, Messenger & Instagram",
        wide: true,
      },
      { name: "seo_description", label: "Meta description", kind: "textarea", rows: 3, wide: true },
      { name: "seo_keywords", label: "Keywords", hint: "Comma separated", wide: true },
      {
        name: "seo_og_image",
        label: "Social share image (Open Graph)",
        kind: "url",
        hint: "Absolute URL of a 1200×630 image. Leave blank for the generated card.",
        placeholder: "https://example.com/og-image.png",
        wide: true,
      },
    ],
  },
  {
    key: "hero",
    group: "home",
    label: "Hero",
    title: "Hero section",
    toggle: "hero_enabled",
    fields: [
      {
        name: "hero_badge",
        label: "Badge text",
        hint: "Small pill above the headline (leave empty to hide)",
        wide: true,
      },
      { name: "hero_title", label: "Headline", wide: true },
      { name: "hero_subtitle", label: "Subtitle", kind: "textarea", rows: 2, wide: true },
      { name: "hero_cta_primary", label: "Primary CTA" },
      { name: "hero_cta_secondary", label: "Secondary CTA" },
    ],
    repeats: [
      {
        title: "Trust badges",
        prefix: "hero_trust",
        count: 3,
        fields: [{ name: null, label: "Badge" }],
        columns: 3,
      },
    ],
  },
  {
    key: "metrics",
    group: "home",
    label: "Metrics",
    title: "Metrics band",
    toggle: "metrics_enabled",
    repeats: [
      {
        title: "Metrics",
        prefix: "metric",
        count: 4,
        fields: [
          { name: "value", label: "Value", placeholder: "50M+" },
          { name: "label", label: "Label", placeholder: "Messages delivered" },
        ],
      },
    ],
  },
  {
    key: "trustedby",
    group: "home",
    label: "Trusted by",
    title: "Trusted-by logos",
    toggle: "stats_enabled",
    fields: [
      { name: "stats_heading", label: "Heading", hint: "Small text above the brand names", wide: true },
    ],
    repeats: [
      {
        title: "Brands",
        prefix: "stats",
        count: 6,
        fields: [{ name: "label", label: "Brand" }],
        columns: 3,
      },
    ],
  },
  {
    key: "channels",
    group: "home",
    label: "Channels",
    title: "Channels showcase",
    toggle: "channels_enabled",
    fields: badgeTitleSubtitle("channels"),
    repeats: [
      {
        title: "Channels",
        prefix: "channel",
        count: 7,
        fields: [
          { name: "key", label: "Channel", kind: "channel" },
          { name: "title", label: "Title" },
          { name: "desc", label: "Description" },
        ],
        columns: 3,
      },
    ],
  },
  {
    key: "problems",
    group: "home",
    label: "Problem / Solution",
    title: "Problem / solution",
    toggle: "problems_enabled",
    fields: [
      { name: "problems_title", label: "Problem column title" },
      { name: "solution_title", label: "Solution column title" },
      {
        name: "solution_desc",
        label: "Solution intro",
        hint: "Short intro line below the title",
        kind: "textarea",
        rows: 2,
        wide: true,
      },
    ],
    repeats: [
      { title: "Problems", prefix: "problem", count: 4, fields: [{ name: null, label: "Problem" }] },
      { title: "Solutions", prefix: "solution", count: 4, fields: [{ name: null, label: "Solution" }] },
    ],
  },
  {
    key: "features",
    group: "home",
    label: "Features",
    title: "Features",
    toggle: "features_enabled",
    fields: badgeTitleSubtitle("features"),
    repeats: [{ title: "Features", prefix: "feature", count: 9, fields: iconTitleDesc, columns: 3 }],
  },
  {
    key: "howitworks",
    group: "home",
    label: "How it works",
    title: "How it works",
    toggle: "howitworks_enabled",
    fields: badgeTitleSubtitle("howitworks"),
    repeats: [
      {
        title: "Steps",
        prefix: "step",
        count: 3,
        fields: [
          { name: "title", label: "Title" },
          { name: "desc", label: "Description" },
        ],
      },
    ],
  },
  {
    key: "integrations_strip",
    group: "home",
    label: "Integrations strip",
    title: "Integrations strip (home)",
    toggle: "integrations_strip_enabled",
    note: "The logo chips shown here are pulled from the integrations listed on the Integrations page tab.",
    fields: [
      { name: "integrations_strip_title", label: "Title", wide: true },
      {
        name: "integrations_strip_subtitle",
        label: "Subtitle",
        kind: "textarea",
        rows: 2,
        wide: true,
      },
    ],
  },
  {
    key: "why",
    group: "home",
    label: "Why us",
    title: "Why choose us",
    toggle: "why_enabled",
    fields: badgeTitleSubtitle("why"),
    repeats: [{ title: "Reasons", prefix: "why", count: 6, fields: iconTitleDesc, columns: 3 }],
  },
  {
    key: "security",
    group: "home",
    label: "Security",
    title: "Security & compliance",
    toggle: "security_enabled",
    fields: badgeTitleSubtitle("security"),
    repeats: [{ title: "Items", prefix: "security", count: 4, fields: iconTitleDesc, columns: 3 }],
  },
  {
    key: "testimonials",
    group: "home",
    label: "Testimonials",
    title: "Testimonials",
    toggle: "testimonials_enabled",
    fields: badgeTitleSubtitle("testimonials"),
    repeats: [
      {
        title: "Testimonials",
        prefix: "testimonial",
        count: 6,
        fields: [
          { name: "name", label: "Name" },
          { name: "role", label: "Role / company" },
          { name: "avatar", label: "Avatar URL", kind: "url", placeholder: "https://…" },
          { name: "text", label: "Quote", kind: "textarea", rows: 2, wide: true },
        ],
      },
    ],
  },
  {
    key: "faq",
    group: "home",
    label: "FAQ",
    title: "Frequently asked questions",
    toggle: "faq_enabled",
    fields: badgeTitleSubtitle("faq"),
    repeats: [
      {
        title: "Questions",
        prefix: "faq",
        count: 5,
        fields: [
          { name: "q", label: "Question", wide: true },
          { name: "a", label: "Answer", kind: "textarea", rows: 2, wide: true },
        ],
      },
    ],
  },
  {
    key: "cta",
    group: "home",
    label: "CTA",
    title: "Closing call to action",
    toggle: "cta_enabled",
    fields: [
      { name: "cta_title", label: "Title", wide: true },
      { name: "cta_subtitle", label: "Subtitle", kind: "textarea", rows: 2, wide: true },
      { name: "cta_primary", label: "Primary button" },
      { name: "cta_secondary", label: "Secondary button" },
    ],
  },
  {
    key: "about",
    group: "pages",
    label: "About page",
    title: "About page",
    preview: "/about",
    fields: [
      { name: "about_badge", label: "Badge" },
      { name: "about_title", label: "Headline" },
      { name: "about_subtitle", label: "Subtitle", kind: "textarea", rows: 2, wide: true },
      { name: "about_story_title", label: "Story title", wide: true },
      { name: "about_story_body", label: "Story body", kind: "textarea", rows: 5, wide: true },
      { name: "about_cta_title", label: "CTA title" },
      { name: "about_cta_subtitle", label: "CTA subtitle" },
    ],
    repeats: [
      { title: "Values", prefix: "about_value", count: 4, fields: iconTitleDesc, columns: 3 },
      {
        title: "Stats",
        prefix: "about_stat",
        count: 4,
        fields: [
          { name: "value", label: "Value" },
          { name: "label", label: "Label" },
        ],
      },
    ],
  },
  {
    key: "integrations_page",
    group: "pages",
    label: "Integrations page",
    title: "Integrations page",
    preview: "/integrations",
    fields: [
      { name: "integrations_page_badge", label: "Badge" },
      { name: "integrations_page_title", label: "Headline" },
      {
        name: "integrations_page_subtitle",
        label: "Subtitle",
        kind: "textarea",
        rows: 2,
        wide: true,
      },
    ],
    repeats: [
      {
        title: "Categories",
        prefix: "intcat",
        count: 7,
        fields: [
          { name: "title", label: "Category title" },
          {
            name: "items",
            label: "Integrations (one per line)",
            kind: "textarea",
            rows: 4,
            placeholder: "WhatsApp Business\nMessenger\nInstagram",
          },
        ],
      },
    ],
  },
]

export const GROUPS: { key: SectionSpec["group"]; label: string }[] = [
  { key: "general", label: "General" },
  { key: "home", label: "Home page" },
  { key: "pages", label: "Other pages" },
]
