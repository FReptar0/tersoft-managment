"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { sileo } from "sileo"
import { Loader2, FileText } from "lucide-react"
import { useRouter } from "next/navigation"

type Task = {
  id: string
  name: string
  status: string
  completedAt: string | null
  requestedBy: {
    id: string
    name: string
  } | null
  project: {
    id: string
    name: string
    client: {
      id: string
      name: string
    }
  }
  client: {
    id: string
    name: string
    type: string
  } | null
}

type AddToReportDialogProps = {
  task: Task | null
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
}

type ClientContact = {
  id: string
  name: string
  email: string | null
}

export function AddToReportDialog({
  task,
  isOpen,
  onClose,
  onSuccess,
}: AddToReportDialogProps) {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [hours, setHours] = useState<string>("")
  const [markComplete, setMarkComplete] = useState(false)
  const [contactId, setContactId] = useState<string>("")
  const [customContactName, setCustomContactName] = useState<string>("")
  const [clientContacts, setClientContacts] = useState<ClientContact[]>([])

  // Fetch client contacts
  useEffect(() => {
    const fetchContacts = async () => {
      if (!isOpen || !task) return

      // Get client ID from task
      const taskClientId = task.project?.client?.id || task.client?.id
      if (!taskClientId) return

      try {
        const response = await fetch(`/api/clients/${taskClientId}/contacts`)
        if (response.ok) {
          const data = await response.json()
          setClientContacts(Array.isArray(data) ? data : data.contacts || [])
        }
      } catch (error) {
        console.error("Error fetching contacts:", error)
      }
    }

    fetchContacts()
  }, [isOpen, task])

  // Reset form when dialog opens
  useEffect(() => {
    if (isOpen && task) {
      setHours("")
      setMarkComplete(false)
      setContactId(task.requestedBy?.id || "")
      setCustomContactName("")
    }
  }, [isOpen, task])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!task) return

    const hoursNum = parseFloat(hours)
    if (isNaN(hoursNum) || hoursNum <= 0 || hoursNum > 24) {
      sileo.error({ title: "Por favor ingresa horas válidas (0.1 a 24)" })
      return
    }

    setIsLoading(true)

    try {
      // Determine contact name: use selected contact or custom name
      let finalContactName = ""
      if (contactId === "CUSTOM") {
        finalContactName = customContactName
      } else if (contactId && contactId !== "NONE") {
        const selectedContact = clientContacts.find(c => c.id === contactId)
        finalContactName = selectedContact?.name || ""
      }

      const response = await fetch(`/api/tasks/${task.id}/add-to-report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hours: hoursNum,
          markComplete,
          contactName: finalContactName || undefined,
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "Failed to add task to report")
      }

      const responseData = await response.json();

      // Extract report info
      const reportInfo = responseData?.report || {};
      const reportPeriod = reportInfo.period;

      // Show success toast with link to report
      const reportId = reportInfo.id;
      if (reportId) {
        sileo.action({
          title: "¡Tarea agregada al reporte exitosamente!",
          description: reportPeriod ? ("Reporte de " + reportPeriod) : undefined,
          button: {
            title: "Ver Reporte",
            onClick: () => router.push(`/dashboard/reports/${reportId}`),
          },
        });
      } else {
        sileo.success({
          title: "¡Tarea agregada al reporte exitosamente!",
          description: reportPeriod ? ("Reporte de " + reportPeriod) : undefined,
        });
      }

      // Close dialog and refresh
      onSuccess();
      onClose();
    } catch (error) {
      console.error("Error adding task to report:", error)
      sileo.error({ title: error instanceof Error ? error.message : "Failed to add task to report" })
    } finally {
      setIsLoading(false)
    }
  }

  if (!task) return null

  const currentMonth = new Date().toLocaleDateString("es-ES", { month: "long", year: "numeric" })

  // Get project and client names, handling both structures
  const projectName = task.project?.name || "Proyecto actual"
  const clientName = task.project?.client?.name || task.client?.name || "Cliente"

  return (
    <>
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Agregar Tarea al Reporte</DialogTitle>
          <DialogDescription>
            Agregar "{task.name}" a tu reporte mensual
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Preview Info */}
          <Alert>
            <FileText className="h-4 w-4" />
            <AlertDescription className="ml-6">
              <p className="font-medium">Se agregará a:</p>
              <p className="text-sm text-muted-foreground">
                Reporte de {currentMonth} para {projectName} - {clientName}
              </p>
            </AlertDescription>
          </Alert>

          {/* Hours Input */}
          <div className="space-y-2">
            <Label htmlFor="hours">
              Horas Trabajadas <span className="text-destructive">*</span>
            </Label>
            <Input
              id="hours"
              type="number"
              step="0.1"
              min="0.1"
              max="24"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              placeholder="ej. 2.5"
              required
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              Ingresa las horas como decimal (ej. 1.5 para 1 hora 30 minutos)
            </p>
          </div>

          {/* Contact Name */}
          <div className="space-y-2">
            <Label htmlFor="contactId">Contacto del Cliente</Label>
            {clientContacts.length > 0 ? (
              <>
                <Select value={contactId || "NONE"} onValueChange={(value) => setContactId(value === "NONE" ? "" : value)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar contacto" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Ninguno</SelectItem>
                    {clientContacts.map((contact) => (
                      <SelectItem key={contact.id} value={contact.id}>
                        {contact.name}
                      </SelectItem>
                    ))}
                    <SelectItem value="CUSTOM">Otro (escribir manualmente)</SelectItem>
                  </SelectContent>
                </Select>
                {contactId === "CUSTOM" && (
                  <Input
                    value={customContactName}
                    onChange={(e) => setCustomContactName(e.target.value)}
                    placeholder="Nombre del contacto"
                    className="mt-2"
                  />
                )}
              </>
            ) : (
              <Input
                value={customContactName}
                onChange={(e) => setCustomContactName(e.target.value)}
                placeholder="Nombre del contacto"
              />
            )}
            <p className="text-xs text-muted-foreground">
              {task.requestedBy
                ? `Pre-seleccionado desde la tarea: ${task.requestedBy.name}`
                : "Selecciona el contacto que solicitó esta tarea"}
            </p>
          </div>

          {/* Mark Complete Checkbox */}
          {task.status !== "DONE" && (
            <div className="flex items-center space-x-2">
              <Checkbox
                id="markComplete"
                checked={markComplete}
                onChange={(e) => setMarkComplete(e.target.checked)}
              />
              <Label
                htmlFor="markComplete"
                className="text-sm font-normal cursor-pointer"
              >
                Marcar tarea como completada
              </Label>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Agregando...
                </>
              ) : (
                "Agregar al Reporte"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
    </>
  )
}
