"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { Calendar } from "@/components/ui/calendar"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { sileo } from "sileo"

interface ProjectCompletionDialogProps {
  projectId: string
  suggestedDate: Date
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}

export function ProjectCompletionDialog({
  projectId,
  suggestedDate,
  open,
  onOpenChange,
  onConfirm
}: ProjectCompletionDialogProps) {
  const [realFinishDate, setRealFinishDate] = useState(suggestedDate)
  const [loading, setLoading] = useState(false)

  async function handleConfirm() {
    setLoading(true)

    try {
      const res = await fetch(`/api/projects/${projectId}/confirm-completion`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ realFinishDate })
      })

      if (res.ok) {
        sileo.success({ title: "Fecha de finalización confirmada" })
        onConfirm()
        onOpenChange(false)
      } else {
        const data = await res.json()
        sileo.error({ title: data.error || "Error al confirmar finalización" })
      }
    } catch (error) {
      sileo.error({ title: "Error al confirmar finalización" })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¡Todas las tareas completadas!</DialogTitle>
          <DialogDescription>
            Todas las tareas del proyecto han sido completadas. Confirma la fecha real de finalización.
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          <p className="text-sm text-muted-foreground mb-2">
            Fecha sugerida: {format(suggestedDate, "PPP", { locale: es })}
          </p>
          <Calendar
            mode="single"
            selected={realFinishDate}
            onSelect={(date) => date && setRealFinishDate(date)}
            locale={es}
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleConfirm} disabled={loading}>
            Confirmar Fecha
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
