"use client"

import { useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { signIn } from "next-auth/react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PasswordInput } from "@/components/auth/password-input"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"

const makeSchema = (t: (key: string) => string) =>
  z
    .object({
      name: z.string().min(2, t("auth.error_name_required")),
      email: z.string().email(t("auth.error_invalid_email")),
      password: z.string().min(8, t("auth.error_password_min")),
      password_confirmation: z.string(),
      agree_terms: z.boolean().refine((v) => v === true, {
        message: t("auth.error_terms_required"),
      }),
    })
    .refine((d) => d.password === d.password_confirmation, {
      message: t("auth.error_password_mismatch"),
      path: ["password_confirmation"],
    })
type Values = z.infer<ReturnType<typeof makeSchema>>

function browserTimezone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null
  } catch {
    return null
  }
}

export function RegisterForm() {
  const { t } = useTranslation()
  const router = useRouter()
  const params = useSearchParams()
  const [loading, setLoading] = useState(false)
  const schema = useMemo(() => makeSchema(t), [t])
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      password_confirmation: "",
      agree_terms: false,
    },
  })

  async function onSubmit(values: Values) {
    setLoading(true)
    const planId = params.get("plan_id")
    const cycle = params.get("cycle") === "year" ? "year" : "month"

    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...values,
        timezone: browserTimezone(),
        plan_id: planId ?? null,
        cycle,
      }),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      setLoading(false)
      if (body?.errors?.email) form.setError("email", { message: body.errors.email[0] })
      toast.error(body?.message || t("auth.registration_failed"))
      return
    }

    const signin = await signIn("web", {
      email: values.email,
      password: values.password,
      redirect: false,
    })
    setLoading(false)
    if (!signin || signin.error) {
      toast.success(t("auth.account_created_sign_in"))
      router.push("/login")
      return
    }

    // From the pricing page? Continue into checkout.
    if (body?.checkout?.plan_id) {
      const q = new URLSearchParams({
        plan_id: String(body.checkout.plan_id),
        cycle: body.checkout.cycle || "month",
      })
      router.push(`/app/pricing?${q.toString()}`)
      router.refresh()
      return
    }

    if (!body?.email_verified) {
      toast.success(t("auth.account_created_verify"))
    }
    router.push("/app")
    router.refresh()
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("auth.name")}</FormLabel>
              <FormControl>
                <Input autoComplete="name" placeholder={t("auth.full_name_placeholder")} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("auth.email")}</FormLabel>
              <FormControl>
                <Input type="email" autoComplete="email" placeholder="you@example.com" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("auth.password")}</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="new-password" placeholder="••••••••" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="password_confirmation"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("auth.confirm_password")}</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="new-password" placeholder="••••••••" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="agree_terms"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-start gap-2">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(v) => field.onChange(v === true)}
                    className="mt-0.5"
                  />
                </FormControl>
                <label className="text-muted-foreground text-sm leading-snug">
                  {t("auth.agree_prefix")}{" "}
                  <Link href="/terms" className="text-foreground hover:underline" target="_blank">
                    {t("auth.terms_of_service")}
                  </Link>{" "}
                  {t("auth.and")}{" "}
                  <Link href="/privacy" className="text-foreground hover:underline" target="_blank">
                    {t("auth.privacy_policy")}
                  </Link>
                  .
                </label>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="w-full" disabled={loading}>
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {loading ? t("auth.creating_account") : t("auth.register")}
        </Button>
      </form>
    </Form>
  )
}
