import type { Metadata } from "next"
import { Mail, MessageSquare, Clock } from "lucide-react"
import { getBranding } from "@/lib/branding"
import { getT } from "@/lib/t"
import { MarketingHero } from "@/components/marketing/marketing-hero"
import { ContactForm } from "@/components/marketing/contact-form"

export async function generateMetadata(): Promise<Metadata> {
  const [branding, { t }] = await Promise.all([getBranding(), getT()])
  return {
    title: t("nav.contact"),
    description: t("contact_page.meta_desc", { name: branding.appName }),
  }
}

/** The admin-configured support address (Settings → General) fronts the info column. */
const infoCards = (contactEmail: string) => [
  {
    icon: Mail,
    labelKey: "contact_page.email_label",
    descKey: "contact_page.email_desc",
    value: contactEmail,
    href: `mailto:${contactEmail}`,
  },
  {
    icon: MessageSquare,
    labelKey: "contact_page.chat_label",
    descKey: "contact_page.chat_desc",
  },
  {
    icon: Clock,
    labelKey: "contact_page.response_label",
    descKey: "contact_page.response_desc",
  },
]

export default async function ContactPage() {
  const [branding, { t }] = await Promise.all([getBranding(), getT()])
  const INFO = infoCards(branding.supportEmail)
  return (
    <div>
      <MarketingHero
        eyebrow={t("contact_page.badge")}
        title={t("contact_page.title")}
        subtitle={t("contact_page.subtitle")}
      />

      <section className="mx-auto max-w-5xl px-4 py-16">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
          {/* Info column */}
          <div className="space-y-4">
            {INFO.map((card) => {
              const inner = (
                <div className="bg-card hover:border-primary/40 flex items-start gap-4 rounded-2xl border p-5 transition-colors">
                  <div className="bg-brand-gradient-soft text-brand flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl">
                    <card.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-semibold">{t(card.labelKey)}</p>
                    <p className="text-muted-foreground text-sm">{t(card.descKey)}</p>
                    {card.value && (
                      <p className="text-brand mt-1 text-sm font-medium">{card.value}</p>
                    )}
                  </div>
                </div>
              )
              return card.href ? (
                <a key={card.labelKey} href={card.href} className="block">
                  {inner}
                </a>
              ) : (
                <div key={card.labelKey}>{inner}</div>
              )
            })}
          </div>

          {/* Form column */}
          <ContactForm />
        </div>
      </section>
    </div>
  )
}
