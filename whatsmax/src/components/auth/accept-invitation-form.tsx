"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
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
      password: z.string().min(8, t("auth.error_password_min")),
      password_confirmation: z.string(),
    })
    .refine((d) => d.password === d.password_confirmation, {
      message: t("auth.error_password_mismatch"),
      path: ["password_confirmation"],
    })
type Values = z.infer<ReturnType<typeof makeSchema>>

export function AcceptInvitationForm({
  token,
  email,
  defaultName,
}: {
  token: string
  email: string
  defaultName?: string
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const schema = useMemo(() => makeSchema(t), [t])
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: defaultName ?? "", password: "", password_confirmation: "" },
  })

  async function onSubmit(values: Values) {
    setLoading(true)
    const res = await fetch(`/api/auth/accept-invitation/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      setLoading(false)
      const firstErr =
        body?.errors && Object.values(body.errors)[0]
          ? (Object.values(body.errors)[0] as string[])[0]
          : null
      toast.error(firstErr || body?.message || t("auth.invitation_accept_failed"))
      return
    }

    // Exchange the one-time token for a session.
    const signin = await signIn("web", { token: body.token, redirect: false })
    setLoading(false)
    if (!signin || signin.error) {
      toast.success(t("auth.invitation_accepted_sign_in"))
      router.push("/login")
      return
    }
    toast.success(t("auth.welcome_to_team"))
    router.push("/app")
    router.refresh()
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1">
          <FormLabel>{t("auth.email")}</FormLabel>
          <Input type="email" value={email} disabled readOnly />
        </div>
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("auth.your_name")}</FormLabel>
              <FormControl>
                <Input autoComplete="name" placeholder={t("auth.full_name_placeholder")} {...field} />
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
        <Button type="submit" className="w-full" disabled={loading}>
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {loading ? t("auth.joining") : t("auth.accept_invitation")}
        </Button>
      </form>
    </Form>
  )
}
