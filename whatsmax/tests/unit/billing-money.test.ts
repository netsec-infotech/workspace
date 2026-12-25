import { describe, it, expect } from "vitest"
import { couponDiscountCents } from "@/modules/billing/service"
import { convertCents, formatCents, formatConverted, type CurrencyTable } from "@/modules/billing/currency"
import { majorAmount } from "@/modules/billing/shared"
import { buildInvoiceData, invoiceMoney, invoiceNumber } from "@/modules/billing/invoice"
import { buildLifecycleMessage, formatEventAmount, formatEventDate } from "@/modules/billing/notifier"

describe("billing/coupon math (Coupon::discountCents)", () => {
  it("percent coupons round to the nearest cent", () => {
    expect(couponDiscountCents("percent", 20, 1999)).toBe(400)
    expect(couponDiscountCents("percent", 15, 999)).toBe(150)
    expect(couponDiscountCents("percent", 100, 5000)).toBe(5000)
  })
  it("fixed coupons are capped at the price", () => {
    expect(couponDiscountCents("fixed", 500, 1999)).toBe(500)
    expect(couponDiscountCents("fixed", 5000, 1999)).toBe(1999)
  })
  it("never discounts a free plan", () => {
    expect(couponDiscountCents("percent", 50, 0)).toBe(0)
    expect(couponDiscountCents("fixed", 500, 0)).toBe(0)
  })
})

describe("billing/currency (CurrencyService)", () => {
  const table: CurrencyTable = {
    USD: { code: "USD", symbol: "$", decimals: 2, exchange_rate: 1, enabled: true },
    EUR: { code: "EUR", symbol: "€", decimals: 2, exchange_rate: 1.087, enabled: true },
    KWD: { code: "KWD", symbol: "KD", decimals: 3, exchange_rate: 3.25, enabled: true },
    GBP: { code: "GBP", symbol: "£", decimals: 2, exchange_rate: 1.27, enabled: false },
  }

  it("converts through the shared reference currency", () => {
    expect(convertCents(table, 1000, "USD", "USD")).toBe(1000)
    expect(convertCents(table, 1087, "EUR", "USD")).toBe(1182) // 10.87 * 1.087
    expect(convertCents(table, 1000, "USD", "EUR")).toBe(920) // 10 / 1.087
    // 10.00 USD → 3.077 KWD in 3-decimal minor units
    expect(convertCents(table, 1000, "USD", "KWD")).toBe(3077)
  })

  it("returns the amount unchanged for unknown or disabled currencies", () => {
    expect(convertCents(table, 1000, "USD", "GBP")).toBe(1000)
    expect(convertCents(table, 1000, "USD", "XXX")).toBe(1000)
  })

  it("formats with the currency's symbol and decimals", () => {
    expect(formatCents(table, 123456, "USD")).toBe("$1,234.56")
    expect(formatCents(table, 3077, "KWD")).toBe("KD3.077")
    expect(formatCents(table, 100, "XXX")).toBe("100")
    expect(formatConverted(table, 1000, "USD", "EUR")).toBe("€9.20")
  })
})

describe("billing/majorAmount (3-decimal currencies, G23)", () => {
  it("keeps 2 decimals for most currencies and 3 for KWD/BHD/OMR", () => {
    expect(majorAmount(1999, "USD")).toBe(19.99)
    expect(majorAmount(1050, "KWD")).toBe(10.5)
    expect(majorAmount(1234, "bhd")).toBe(12.34)
    expect(majorAmount(1, "OMR")).toBe(0.01)
  })
})

describe("billing/invoice (InvoiceService + pdf/invoice.blade.php)", () => {
  it("numbers invoices INV-000123 and prints CODE 12.34", () => {
    expect(invoiceNumber(123)).toBe("INV-000123")
    expect(invoiceNumber(1234567)).toBe("INV-1234567")
    expect(invoiceMoney(1999, "usd")).toBe("USD 19.99")
    expect(invoiceMoney(123456, null)).toBe("USD 1,234.56")
  })

  it("carries customer, coupon, tax and refund lines like the Blade view", () => {
    const data = buildInvoiceData({
      transaction: {
        id: 7,
        amount_cents: 2400,
        currency_code: "EUR",
        status: "refunded",
        tax_amount_cents: 400,
        refunded_cents: 2400,
        created_at: new Date("2026-09-18T12:00:00Z"),
      },
      user: { name: "Ada Lovelace", email: "ada@example.com" },
      planName: "Pro",
      couponCode: "SAVE20",
      brandName: "WhatsMax",
      supportEmail: "support@example.com",
    })
    expect(data.invoiceNumber).toBe("INV-000007")
    expect(data.description).toBe("Pro Plan")
    expect(data.customerName).toBe("Ada Lovelace")
    expect(data.customerEmail).toBe("ada@example.com")
    expect(data.couponCode).toBe("SAVE20")
    expect(data.supportEmail).toBe("support@example.com")
    expect(data.amount).toBe("EUR 24.00")
    expect(data.subtotal).toBe("20.00")
    expect(data.tax).toBe("4.00")
    expect(data.refunded).toBe("24.00")
    expect(data.total).toBe("EUR 24.00")
    expect(data.status).toBe("refunded")
    expect(data.issuedAt).toMatch(/September 18, 2026/)
  })

  it("falls back to 'Subscription' with no plan and omits tax rows when unset", () => {
    const data = buildInvoiceData({
      transaction: {
        id: 1,
        amount_cents: 500,
        currency_code: null,
        status: "paid",
        tax_amount_cents: null,
        refunded_cents: null,
        created_at: new Date(),
      },
      user: null,
      planName: null,
      couponCode: null,
      brandName: "X",
      supportEmail: null,
    })
    expect(data.description).toBe("Subscription")
    expect(data.subtotal).toBeNull()
    expect(data.tax).toBeNull()
    expect(data.refunded).toBeNull()
    expect(data.amount).toBe("USD 5.00")
  })
})

describe("billing/notifier (lifecycle listeners' template vars + notification payloads)", () => {
  const base = { userName: "Ada", planName: "Pro" }

  it("formats dates like Carbon 'M j, Y' and amounts like number_format", () => {
    expect(formatEventDate(new Date("2026-09-18T12:00:00Z"))).toBe("Sep 18, 2026")
    expect(formatEventDate(null)).toBeNull()
    expect(formatEventAmount(1999)).toBe("19.99")
    expect(formatEventAmount(123456)).toBe("1,234.56")
  })

  it("subscription.started → SubscriptionStartedNotification", () => {
    const m = buildLifecycleMessage("subscription.started", {
      ...base,
      billingCycle: "year",
      startsAt: new Date("2026-09-18T12:00:00Z"),
    })
    expect(m.template).toBe("subscription_started")
    expect(m.mailVars).toMatchObject({ plan_name: "Pro", billing_cycle: "year", starts_at: "Sep 18, 2026" })
    expect(m.data).toMatchObject({
      type: "subscription_started",
      message: "Your Pro subscription is now active.",
    })
    expect(String(m.data.url)).toMatch(/\/app\/billing$/)
  })

  it("subscription.renewed carries amount, currency and next renewal", () => {
    const m = buildLifecycleMessage("subscription.renewed", {
      ...base,
      amountCents: 4900,
      currency: "usd",
      renewsAt: new Date("2026-10-18T12:00:00Z"),
    })
    expect(m.template).toBe("subscription_renewed")
    expect(m.mailVars).toMatchObject({ amount: "49.00", currency: "USD", next_renewal: "Oct 18, 2026" })
    expect(m.data).toMatchObject({ type: "subscription_renewed", next_renewal: "Oct 18, 2026" })
    const none = buildLifecycleMessage("subscription.renewed", base)
    expect(none.mailVars.next_renewal).toBe("—")
    expect(none.data.next_renewal).toBeNull()
  })

  it("subscription.cancelled says 'immediately' without an end date", () => {
    expect(buildLifecycleMessage("subscription.cancelled", base).mailVars.ends_at).toBe("immediately")
    const m = buildLifecycleMessage("subscription.cancelled", {
      ...base,
      endsAt: new Date("2026-12-01T00:00:00Z"),
    })
    expect(m.mailVars.ends_at).toBe("Dec 1, 2026")
    expect(m.data.type).toBe("subscription_cancelled")
  })

  it("subscription.expired and plan.changed use Laravel's type keys and messages", () => {
    const e = buildLifecycleMessage("subscription.expired", base)
    expect(e.template).toBe("subscription_expired")
    expect(e.data).toMatchObject({ type: "subscription_expired", message: "Your Pro subscription has expired." })

    const p = buildLifecycleMessage("plan.changed", { ...base, oldPlanName: "Starter" })
    expect(p.template).toBe("plan_changed")
    expect(p.mailVars).toMatchObject({ old_plan: "Starter", new_plan: "Pro" })
    expect(p.data).toMatchObject({
      type: "plan_changed",
      old_plan_name: "Starter",
      new_plan_name: "Pro",
      message: "Your plan has changed from Starter to Pro.",
    })
  })
})
