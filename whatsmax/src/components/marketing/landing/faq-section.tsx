import Link from "next/link"
import { Button } from "@/components/ui/button"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { getT } from "@/lib/t"
import { SectionHeading } from "./section-heading"

export interface FaqItem {
  q: string
  a: string
}

/** Accordion FAQ — Welcome.jsx FaqSection; the /faq page reuses it. */
export async function FaqSection({
  badge,
  title,
  subtitle,
  faqs,
  contactCard = false,
}: {
  badge?: string
  title: string
  subtitle?: string
  faqs: FaqItem[]
  /** The "Still have questions?" card from marketing/Faq.jsx. */
  contactCard?: boolean
}) {
  if (faqs.length === 0) return null
  const { t } = await getT()
  return (
    <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
      {title && <SectionHeading badge={badge} title={title} subtitle={subtitle} />}
      <Accordion type="single" collapsible className={title ? "mt-12 w-full" : "w-full"}>
        {faqs.map((faq, i) => (
          <AccordionItem key={i} value={`faq-${i}`}>
            <AccordionTrigger className="text-left text-base">{faq.q}</AccordionTrigger>
            <AccordionContent className="text-muted-foreground leading-relaxed">
              {faq.a}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      {contactCard && (
        <div className="bg-muted/40 mt-12 rounded-3xl border p-8 text-center">
          <h3 className="font-display text-lg font-bold">{t("faq.still_have_questions")}</h3>
          <p className="text-muted-foreground mt-2 text-sm">
            {t("faq.still_have_questions_desc")}
          </p>
          <Button asChild className="mt-5 rounded-full">
            <Link href="/contact">{t("faq.contact_support")}</Link>
          </Button>
        </div>
      )}
    </section>
  )
}
