import { redirect } from "next/navigation"

/** Mirrors Laravel's `client.whatsapp.setup` route — WhatsApp setup lives in Channel Setup. */
export default function WhatsappSetupRedirect() {
  redirect("/app/inbox/setup")
}
