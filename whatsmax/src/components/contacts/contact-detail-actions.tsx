"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Pencil, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { ContactFormDialog, type ContactLike } from "./contact-form-dialog"
import { useTranslation } from "react-i18next"

export function ContactDetailActions({
  contact,
  staticSegments = [],
  tags = [],
}: {
  contact: ContactLike
  staticSegments?: { id: number; name: string }[]
  tags?: { id: number; name: string }[]
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  async function onDelete() {
    const res = await fetch(`/api/app/contacts/${contact.uuid}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("contacts_page.toast_deleted"))
      router.push("/app/contacts")
    } else {
      const b = await res.json().catch(() => ({}))
      toast.error(b?.message || t("contacts_page.toast_delete_failed"))
      setDeleteOpen(false)
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => setEditOpen(true)}>
        <Pencil className="mr-2 h-4 w-4" /> {t("common.edit")}
      </Button>
      <Button variant="outline" className="text-destructive" onClick={() => setDeleteOpen(true)}>
        <Trash2 className="mr-2 h-4 w-4" /> {t("common.delete")}
      </Button>

      <ContactFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        contact={contact}
        staticSegments={staticSegments}
        tags={tags}
      />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("contacts_page.confirm_delete_one")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("contacts_page.delete_one_desc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete}>{t("common.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
