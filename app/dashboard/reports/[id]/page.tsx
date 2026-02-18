"use client"

import { useEffect, useState, useRef, useCallback } from "react"
import { useParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { ArrowLeft, Plus, Trash2, Pencil, FileCheck, Download, RotateCcw, Eye, Loader2, Calendar, History } from "lucide-react"
import { sileo } from "sileo"
import Link from "next/link"
import { minutesToDecimal } from "@/lib/time-utils"
import { usePermissions } from "@/lib/hooks/use-permissions"
import { LoadingSpinner } from "@/components/loading-spinner"
import { Breadcrumb } from "@/components/breadcrumb"
import { FormError } from "@/components/form-error"
import { activityFormSchema, validateForm } from "@/lib/client-validations"
import { getAllSupportTypes, getSupportTypeInfo, formatSupportType } from "@/lib/support-types"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { RichTextEditor } from "@/components/rich-text-editor"
import { Save, Check } from "lucide-react"

type Activity = {
  id: string
  day: number | null
  description: string
  contactName: string
  startTime: string | null
  endTime: string | null
  hours: number
  status: string
}

type Report = {
  id: string
  period: string
  month: number
  year: number
  status: string
  totalHours: number
  supportTypes: string[]
  observations: string | null
  client: {
    id: string
    name: string
    type: string
    contacts: Array<{ name: string }>
  }
  project: {
    name: string
  }
  consultant: {
    name: string
  }
  activities: Activity[]
}

export default function ReportDetailPage() {
  const params = useParams()
  const { can } = usePermissions()
  const [report, setReport] = useState<Report | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isPublishDialogOpen, setIsPublishDialogOpen] = useState(false)
  const [isUnpublishDialogOpen, setIsUnpublishDialogOpen] = useState(false)
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false)
  const [isAddContactDialogOpen, setIsAddContactDialogOpen] = useState(false)
  const [isDeleteActivityDialogOpen, setIsDeleteActivityDialogOpen] = useState(false)
  const [activityToDelete, setActivityToDelete] = useState<string | null>(null)
  const [isDownloading, setIsDownloading] = useState(false)
  const [isAddingActivity, setIsAddingActivity] = useState(false)
  const [isEditingActivity, setIsEditingActivity] = useState(false)
  const [isDeletingActivity, setIsDeletingActivity] = useState(false)
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null)
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null)
  const [isLoadingPdf, setIsLoadingPdf] = useState(false)
  const [activityForm, setActivityForm] = useState({
    day: "",
    description: "",
    contactName: "",
    hoursInput: "",
    minutesInput: "0",
    hours: "",
    status: "EN_PROCESO",
  })
  const [newContactForm, setNewContactForm] = useState({
    name: "",
    email: "",
    phone: "",
    isPrimary: false,
  })
  const [activityValidationErrors, setActivityValidationErrors] = useState<Record<string, string>>({})
  const [contactValidationErrors, setContactValidationErrors] = useState<Record<string, string>>({})

  const isActivityFormDirty = activityForm.description !== "" || activityForm.contactName !== "" || activityForm.hoursInput !== "" || activityForm.day !== ""

  const handleActivityDialogOpenChange = (open: boolean) => {
    if (!open && isActivityFormDirty) {
      if (!window.confirm("Tienes cambios sin guardar en el formulario. ¿Deseas descartarlos?")) return
      setActivityForm({ day: "", description: "", contactName: "", hoursInput: "", minutesInput: "0", hours: "", status: "EN_PROCESO" })
      setActivityValidationErrors({})
    }
    setIsDialogOpen(open)
  }
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [lastSaved, setLastSaved] = useState<Date | null>(null)
  const [originalReport, setOriginalReport] = useState<{ supportTypes: string[], observations: string | null } | null>(null)
  const [autoSaveStatus, setAutoSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle")
  const [changeCount, setChangeCount] = useState(0)
  const [isDateDialogOpen, setIsDateDialogOpen] = useState(false)
  const [isChangingDate, setIsChangingDate] = useState(false)
  const [dateForm, setDateForm] = useState<{ month: number; year: number }>({ month: 1, year: new Date().getFullYear() })
  const [dateConflicts, setDateConflicts] = useState<{
    activities: Array<{ id: string; day: number | null; description: string; contactName: string; hours: number }>
    maxDay: number
    targetMonth: number
    targetYear: number
  } | null>(null)
  const reportRef = useRef<Report | null>(null)
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const fetchReport = async () => {
    try {
      const response = await fetch(`/api/reports/${params.id}`)
      if (response.ok) {
        const data = await response.json()
        setReport(data)
        setOriginalReport({
          supportTypes: data.supportTypes,
          observations: data.observations
        })
        setHasUnsavedChanges(false)
      } else {
        sileo.error({ title: "Error al cargar el reporte" })
      }
    } catch (error) {
      console.error("Error fetching report:", error)
      sileo.error({ title: "Ocurrió un error al cargar el reporte" })
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchReport()
  }, [params.id])

  // Keep reportRef in sync so auto-save always has the latest data
  useEffect(() => {
    reportRef.current = report
  }, [report])

  // Auto-save: triggers 2 seconds after the last change (debounced)
  useEffect(() => {
    if (changeCount === 0) return

    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current)

    autoSaveTimerRef.current = setTimeout(async () => {
      const currentReport = reportRef.current
      if (!currentReport || currentReport.status !== "DRAFT") return

      setAutoSaveStatus("saving")
      setIsSaving(true)
      try {
        const response = await fetch(`/api/reports/${params.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            supportTypes: currentReport.supportTypes,
            observations: currentReport.observations,
          }),
        })

        if (response.ok) {
          setHasUnsavedChanges(false)
          setLastSaved(new Date())
          setAutoSaveStatus("saved")
          setOriginalReport({
            supportTypes: currentReport.supportTypes,
            observations: currentReport.observations,
          })
          setTimeout(() => setAutoSaveStatus(s => s === "saved" ? "idle" : s), 3000)
        } else {
          setAutoSaveStatus("error")
        }
      } catch {
        setAutoSaveStatus("error")
      } finally {
        setIsSaving(false)
      }
    }, 2000)

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current)
    }
  }, [changeCount])

  // Warn user about unsaved changes when leaving page
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault()
        e.returnValue = ""
      }
    }

    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [hasUnsavedChanges])

  const handleAddActivity = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isAddingActivity) return

    setIsAddingActivity(true)
    try {
      const response = await fetch("/api/activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monthlyReportId: params.id,
          day: activityForm.day ? parseInt(activityForm.day) : null,
          description: activityForm.description,
          contactName: activityForm.contactName,
          hours: parseFloat(activityForm.hours),
          status: activityForm.status,
        }),
      })

      if (response.ok) {
        setIsDialogOpen(false)
        setActivityForm({ day: "", description: "", contactName: "", hoursInput: "", minutesInput: "0", hours: "", status: "EN_PROCESO" })
        setActivityValidationErrors({})
        sileo.success({ title: "Actividad agregada exitosamente" })
        fetchReport()
      } else {
        const error = await response.json()

        // Check if it's a validation error
        if (error.details) {
          const errors: Record<string, string> = {}
          error.details.forEach((detail: any) => {
            errors[detail.path.join(".")] = detail.message
          })
          setActivityValidationErrors(errors)
          sileo.error({ title: "Por favor, corrige los errores en el formulario" })
          return
        }

        sileo.error({ title: error.error || "Error al agregar la actividad" })
      }
    } catch (error) {
      console.error("Error adding activity:", error)
      sileo.error({ title: "Ocurrió un error al agregar la actividad" })
    } finally {
      setIsAddingActivity(false)
    }
  }

  const handleEditActivity = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingActivity || isEditingActivity) return

    setIsEditingActivity(true)
    try {
      const response = await fetch(`/api/activities/${editingActivity.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          day: activityForm.day ? parseInt(activityForm.day) : null,
          description: activityForm.description,
          contactName: activityForm.contactName,
          hours: parseFloat(activityForm.hours),
          status: activityForm.status,
        }),
      })

      if (response.ok) {
        setIsDialogOpen(false)
        setEditingActivity(null)
        setActivityForm({ day: "", description: "", contactName: "", hoursInput: "", minutesInput: "0", hours: "", status: "EN_PROCESO" })
        setActivityValidationErrors({})
        sileo.success({ title: "Actividad actualizada exitosamente" })
        fetchReport()
      } else {
        const error = await response.json()

        // Check if it's a validation error
        if (error.details) {
          const errors: Record<string, string> = {}
          error.details.forEach((detail: any) => {
            errors[detail.path.join(".")] = detail.message
          })
          setActivityValidationErrors(errors)
          sileo.error({ title: "Por favor, corrige los errores en el formulario" })
          return
        }

        sileo.error({ title: error.error || "Error al actualizar la actividad" })
      }
    } catch (error) {
      console.error("Error updating activity:", error)
      sileo.error({ title: "Ocurrió un error al actualizar la actividad" })
    } finally {
      setIsEditingActivity(false)
    }
  }

  const openDeleteActivityDialog = (activityId: string) => {
    setActivityToDelete(activityId)
    setIsDeleteActivityDialogOpen(true)
  }

  const handleDeleteActivity = async () => {
    if (!activityToDelete || isDeletingActivity) return

    setIsDeletingActivity(true)
    try {
      const response = await fetch(`/api/activities/${activityToDelete}`, {
        method: "DELETE",
      })

      if (response.ok) {
        sileo.success({ title: "Actividad eliminada exitosamente" })
        setIsDeleteActivityDialogOpen(false)
        setActivityToDelete(null)
        fetchReport()
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al eliminar la actividad" })
      }
    } catch (error) {
      console.error("Error deleting activity:", error)
      sileo.error({ title: "Ocurrió un error al eliminar la actividad" })
    } finally {
      setIsDeletingActivity(false)
    }
  }

  // Manual save (Ctrl+S): cancels pending auto-save timer and saves immediately
  const handleUpdateReport = async () => {
    if (!report || isSaving) return

    // Cancel pending auto-save to avoid double-save
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current)

    setIsSaving(true)
    setAutoSaveStatus("saving")
    try {
      const response = await fetch(`/api/reports/${params.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supportTypes: report.supportTypes,
          observations: report.observations,
        }),
      })

      if (response.ok) {
        setHasUnsavedChanges(false)
        setLastSaved(new Date())
        setAutoSaveStatus("saved")
        setOriginalReport({
          supportTypes: report.supportTypes,
          observations: report.observations,
        })
        setTimeout(() => setAutoSaveStatus(s => s === "saved" ? "idle" : s), 3000)
        sileo.success({ title: "Cambios guardados" })
      } else {
        const error = await response.json()
        setAutoSaveStatus("error")
        sileo.error({ title: error.error || "Error al actualizar el reporte" })
      }
    } catch (error) {
      console.error("Error updating report:", error)
      setAutoSaveStatus("error")
      sileo.error({ title: "Ocurrió un error al actualizar el reporte" })
    } finally {
      setIsSaving(false)
    }
  }

  const getPublishBlockers = () => {
    if (!report) return { errors: [], warnings: [], canPublish: false }

    const errors: string[] = []
    const warnings: string[] = []

    // Check for errors (blocking)
    if (!report.activities || report.activities.length === 0) {
      errors.push("No hay actividades agregadas")
    }
    if (!report.supportTypes || report.supportTypes.length === 0) {
      errors.push("No se han seleccionado tipos de soporte")
    }

    // Check for warnings (non-blocking)
    if (report.totalHours === 0) {
      warnings.push("El total de horas es 0")
    }
    if (!report.observations || report.observations.trim() === "") {
      warnings.push("No hay observaciones agregadas")
    }

    return {
      errors,
      warnings,
      canPublish: errors.length === 0
    }
  }

  const openChangeDateDialog = () => {
    if (!report) return
    setDateForm({ month: report.month, year: report.year })
    setDateConflicts(null)
    setIsDateDialogOpen(true)
  }

  const handleChangeDate = async () => {
    if (!report || isChangingDate) return
    if (dateForm.month === report.month && dateForm.year === report.year) {
      setIsDateDialogOpen(false)
      return
    }

    setIsChangingDate(true)
    setDateConflicts(null)
    try {
      const response = await fetch(`/api/reports/${params.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month: dateForm.month, year: dateForm.year }),
      })

      if (response.ok) {
        setIsDateDialogOpen(false)
        sileo.success({ title: "Fecha del reporte actualizada" })
        fetchReport()
        return
      }

      const error = await response.json().catch(() => ({}))
      if (response.status === 422 && error.code === "ACTIVITY_DAY_OUT_OF_RANGE") {
        setDateConflicts({
          activities: error.conflictingActivities || [],
          maxDay: error.maxDayInTargetMonth,
          targetMonth: error.targetMonth,
          targetYear: error.targetYear,
        })
        return
      }
      if (response.status === 409) {
        sileo.error({ title: error.error || "Ya existe un reporte para esa fecha" })
        return
      }
      if (response.status === 403) {
        sileo.error({ title: error.error || "No puedes cambiar la fecha de este reporte" })
        return
      }
      sileo.error({ title: error.error || "Error al cambiar la fecha" })
    } catch (err) {
      console.error("Error changing report date:", err)
      sileo.error({ title: "Ocurrió un error al cambiar la fecha" })
    } finally {
      setIsChangingDate(false)
    }
  }

  const handlePublishReport = async () => {
    if (!report) return

    try {
      const response = await fetch(`/api/reports/${params.id}/publish`, {
        method: "POST",
      })

      if (response.ok) {
        setIsPublishDialogOpen(false)
        sileo.action({
          title: "¡Reporte publicado exitosamente!",
          description: "El PDF ha sido generado y está listo para descargar.",
          button: {
            title: "Descargar PDF",
            onClick: () => handleDownloadPDF()
          }
        })
        fetchReport()
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al publicar el reporte" })
      }
    } catch (error) {
      console.error("Error publishing report:", error)
      sileo.error({ title: "Ocurrió un error al publicar el reporte" })
    }
  }

  const handleUnpublishReport = async () => {
    if (!report) return

    try {
      const response = await fetch(`/api/reports/${params.id}/unpublish`, {
        method: "POST",
      })

      if (response.ok) {
        setIsUnpublishDialogOpen(false)
        sileo.success({ title: "¡Reporte despublicado exitosamente! Ahora puedes editarlo de nuevo." })
        fetchReport()
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al despublicar el reporte" })
      }
    } catch (error) {
      console.error("Error unpublishing report:", error)
      sileo.error({ title: "Ocurrió un error al despublicar el reporte" })
    }
  }

  const loadPdfPreview = async () => {
    if (!report?.id) return

    setIsLoadingPdf(true)
    try {
      const response = await fetch(`/api/reports/${report.id}/download`)
      if (response.ok) {
        const blob = await response.blob()
        const url = URL.createObjectURL(blob)
        setPdfBlobUrl(url)
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al cargar la vista previa del PDF" })
      }
    } catch (error) {
      console.error("Error loading PDF preview:", error)
      sileo.error({ title: "Ocurrió un error al cargar la vista previa del PDF" })
    } finally {
      setIsLoadingPdf(false)
    }
  }

  const handleDownloadPDF = async () => {
    setIsDownloading(true)
    try {
      const response = await fetch(`/api/reports/${params.id}/download`)

      if (response.ok) {
        // Get filename from Content-Disposition header or generate default
        const contentDisposition = response.headers.get("Content-Disposition")
        let fileName = `${report?.client.name.substring(0, 3).toUpperCase()} ${report?.month} ${report?.year}.pdf`
        if (contentDisposition) {
          const match = contentDisposition.match(/filename="(.+)"/)
          if (match) {
            fileName = match[1]
          }
        }

        const blob = await response.blob()
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = fileName
        document.body.appendChild(a)
        a.click()
        window.URL.revokeObjectURL(url)
        document.body.removeChild(a)
        sileo.success({ title: "¡PDF descargado exitosamente!" })
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al descargar el PDF" })
      }
    } catch (error) {
      console.error("Error downloading PDF:", error)
      sileo.error({ title: "Ocurrió un error al descargar el PDF" })
    } finally {
      setIsDownloading(false)
    }
  }

  const openEditDialog = (activity: Activity) => {
    setEditingActivity(activity)
    // Convert decimal hours back to hours and minutes
    const totalMinutes = Math.round(activity.hours * 60)
    const hours = Math.floor(totalMinutes / 60)
    const minutes = totalMinutes % 60
    setActivityForm({
      day: activity.day?.toString() || "",
      description: activity.description,
      contactName: activity.contactName,
      hoursInput: hours.toString(),
      minutesInput: minutes.toString(),
      hours: activity.hours.toString(),
      status: activity.status,
    })
    setIsDialogOpen(true)
  }

  const openAddDialog = () => {
    setEditingActivity(null)
    setActivityForm({ day: "", description: "", contactName: "", hoursInput: "", minutesInput: "0", hours: "", status: "EN_PROCESO" })
    setIsDialogOpen(true)
  }

  const toggleSupportType = (type: string) => {
    if (!report) return
    setReport({
      ...report,
      supportTypes: report.supportTypes.includes(type)
        ? report.supportTypes.filter(t => t !== type)
        : [...report.supportTypes, type]
    })
    setHasUnsavedChanges(true)
    setChangeCount(c => c + 1)
  }

  const convertMinutesToDecimal = (minutes: string) => {
    const min = parseInt(minutes)
    if (isNaN(min)) return ""
    return (min / 60).toFixed(2)
  }

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!report) return

    try {
      const response = await fetch("/api/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: report.client.id,
          name: newContactForm.name,
          email: newContactForm.email || null,
          phone: newContactForm.phone || null,
          isPrimary: newContactForm.isPrimary,
        }),
      })

      if (response.ok) {
        const newContact = await response.json()
        setIsAddContactDialogOpen(false)
        setNewContactForm({ name: "", email: "", phone: "", isPrimary: false })
        setContactValidationErrors({})
        sileo.success({ title: "Contacto agregado exitosamente" })

        // Refresh report to get updated contacts
        await fetchReport()

        // Auto-select the new contact
        setActivityForm({ ...activityForm, contactName: newContact.name })
      } else {
        const error = await response.json()

        // Check if it's a validation error
        if (error.details) {
          const errors: Record<string, string> = {}
          error.details.forEach((detail: any) => {
            errors[detail.path.join(".")] = detail.message
          })
          setContactValidationErrors(errors)
          sileo.error({ title: "Por favor, corrige los errores en el formulario" })
          return
        }

        sileo.error({ title: error.error || "Error al agregar el contacto" })
      }
    } catch (error) {
      console.error("Error adding contact:", error)
      sileo.error({ title: "Ocurrió un error al agregar el contacto" })
    }
  }

  const openAddContactDialog = () => {
    setNewContactForm({ name: "", email: "", phone: "", isPrimary: false })
    setIsAddContactDialogOpen(true)
  }

  // Auto-calculate decimal hours when hours or minutes change
  useEffect(() => {
    const hours = parseInt(activityForm.hoursInput) || 0
    const minutes = parseInt(activityForm.minutesInput) || 0
    const totalMinutes = (hours * 60) + minutes
    const decimalHours = minutesToDecimal(totalMinutes)
    setActivityForm(prev => ({ ...prev, hours: decimalHours.toString() }))
  }, [activityForm.hoursInput, activityForm.minutesInput])

  // Keyboard shortcut for saving (Ctrl+S / Cmd+S)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault()
        if (report?.status === "DRAFT" && hasUnsavedChanges && !isSaving) {
          handleUpdateReport()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [report?.status, hasUnsavedChanges, isSaving])

  // Load PDF preview when dialog opens
  useEffect(() => {
    if (isPdfPreviewOpen && report?.status === "PUBLISHED" && !pdfBlobUrl) {
      loadPdfPreview()
    }

    // Cleanup blob URL when dialog closes
    return () => {
      if (pdfBlobUrl) {
        URL.revokeObjectURL(pdfBlobUrl)
        setPdfBlobUrl(null)
      }
    }
  }, [isPdfPreviewOpen, report?.status])

  if (isLoading) {
    return <LoadingSpinner message="Cargando reporte..." />
  }

  if (!report) {
    return <div className="text-center py-12">Reporte no encontrado</div>
  }

  const isDraft = report.status === "DRAFT"
  const isPublished = report.status === "PUBLISHED"
  const canUnpublish = can("reports", "unpublish")

  return (
    <div className="space-y-6 max-w-full overflow-x-hidden">
      <Breadcrumb items={[
        { label: "Dashboard", href: "/dashboard" },
        { label: "Reportes", href: "/dashboard/reports" },
        { label: report.period }
      ]} />

      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Link href="/dashboard/reports">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Volver</span>
            </Button>
          </Link>
          <span className={`inline-flex items-center px-2 sm:px-3 py-1 rounded-full text-xs sm:text-sm font-medium ${report.status === "PUBLISHED"
              ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
              : "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400"
            }`}>
            {report.status === "PUBLISHED" ? "Publicado" : "Borrador"}
          </span>
        </div>

        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-bold break-words">{report.period}</h1>
            {isDraft && can("reports", "edit") && (
              <Button variant="ghost" size="sm" onClick={openChangeDateDialog} className="h-8 gap-1.5">
                <Calendar className="h-4 w-4" />
                <span className="text-xs sm:text-sm">Cambiar fecha</span>
              </Button>
            )}
            {can("reports", "view_audit") && (
              <Link href={`/dashboard/reports/${report.id}/history`}>
                <Button variant="ghost" size="sm" className="h-8 gap-1.5">
                  <History className="h-4 w-4" />
                  <span className="text-xs sm:text-sm">Historial</span>
                </Button>
              </Link>
            )}
          </div>
          <p className="text-sm sm:text-base text-muted-foreground mt-1 line-clamp-2">
            {report.client.name} · {report.project.name} · {report.consultant.name}
          </p>
        </div>

        {isPublished && (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setIsPdfPreviewOpen(true)} variant="outline" size="sm">
              <Eye className="h-4 w-4 mr-2" />
              Vista Previa PDF
            </Button>
            <Button onClick={handleDownloadPDF} variant="outline" size="sm" disabled={isDownloading}>
              {isDownloading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Generando PDF...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  Descargar PDF
                </>
              )}
            </Button>
            {canUnpublish && (
              <Button onClick={() => setIsUnpublishDialogOpen(true)} variant="outline" size="sm">
                <RotateCcw className="h-4 w-4 mr-2" />
                Despublicar
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Publication Progress Panel - only for DRAFT reports */}
      {isDraft && (() => {
        const blockers = getPublishBlockers()
        const hasActivities = report.activities.length > 0
        const hasSupportTypes = report.supportTypes.length > 0
        const hasObservations = !!(report.observations && report.observations.trim() !== "" && report.observations !== "<p></p>")

        return (
          <Card className={`border-2 ${blockers.canPublish ? "border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-900/10" : "border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-900/10"}`}>
            <CardContent className="p-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex-1 space-y-3">
                  <p className="text-sm font-semibold text-foreground">
                    {blockers.canPublish ? "¡Listo para publicar!" : "Pasos para publicar el reporte:"}
                  </p>
                  <div className="flex flex-wrap gap-x-6 gap-y-2">
                    {/* Step 1: Activities */}
                    <div className={`flex items-center gap-2 text-sm ${hasActivities ? "text-green-700 dark:text-green-400" : "text-destructive font-medium"}`}>
                      {hasActivities ? (
                        <div className="h-5 w-5 rounded-full bg-green-100 dark:bg-green-900/40 flex items-center justify-center shrink-0">
                          <Check className="h-3 w-3" />
                        </div>
                      ) : (
                        <div className="h-5 w-5 rounded-full bg-red-100 dark:bg-red-900/40 border-2 border-destructive flex items-center justify-center shrink-0 text-xs font-bold">1</div>
                      )}
                      <span>
                        Actividades
                        {hasActivities && <span className="ml-1 text-xs font-normal text-muted-foreground">({report.activities.length} registrada{report.activities.length !== 1 ? "s" : ""})</span>}
                      </span>
                    </div>

                    {/* Step 2: Support Types */}
                    <div className={`flex items-center gap-2 text-sm ${hasSupportTypes ? "text-green-700 dark:text-green-400" : "text-destructive font-medium"}`}>
                      {hasSupportTypes ? (
                        <div className="h-5 w-5 rounded-full bg-green-100 dark:bg-green-900/40 flex items-center justify-center shrink-0">
                          <Check className="h-3 w-3" />
                        </div>
                      ) : (
                        <div className="h-5 w-5 rounded-full bg-red-100 dark:bg-red-900/40 border-2 border-destructive flex items-center justify-center shrink-0 text-xs font-bold">2</div>
                      )}
                      <span>
                        Tipos de soporte
                        {hasSupportTypes && <span className="ml-1 text-xs font-normal text-muted-foreground">({report.supportTypes.length} seleccionado{report.supportTypes.length !== 1 ? "s" : ""})</span>}
                      </span>
                    </div>

                    {/* Step 3: Observations (optional) */}
                    <div className={`flex items-center gap-2 text-sm ${hasObservations ? "text-green-700 dark:text-green-400" : "text-muted-foreground"}`}>
                      {hasObservations ? (
                        <div className="h-5 w-5 rounded-full bg-green-100 dark:bg-green-900/40 flex items-center justify-center shrink-0">
                          <Check className="h-3 w-3" />
                        </div>
                      ) : (
                        <div className="h-5 w-5 rounded-full border-2 border-muted-foreground/40 shrink-0" />
                      )}
                      <span>Observaciones <span className="text-xs font-normal opacity-70">(opcional)</span></span>
                    </div>

                    {/* Auto-save status */}
                    {autoSaveStatus === "saving" && (
                      <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Guardando...</span>
                      </div>
                    )}
                    {autoSaveStatus === "saved" && (
                      <div className="flex items-center gap-1.5 text-sm text-green-600 dark:text-green-400">
                        <Check className="h-3.5 w-3.5" />
                        <span>Guardado automáticamente</span>
                      </div>
                    )}
                    {autoSaveStatus === "error" && (
                      <div className="flex items-center gap-1.5 text-sm text-destructive font-medium">
                        <span>Error al guardar</span>
                        <button onClick={handleUpdateReport} className="underline text-xs">Reintentar</button>
                      </div>
                    )}
                    {autoSaveStatus === "idle" && hasUnsavedChanges && (
                      <div className="flex items-center gap-1.5 text-sm text-amber-600 dark:text-amber-400">
                        <div className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                        <span>Guardando en 2s...</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Publish action */}
                <div className="flex items-center gap-3 shrink-0">
                  <Button
                    onClick={() => setIsPublishDialogOpen(true)}
                    disabled={!blockers.canPublish || isSaving}
                    size="lg"
                    className={`font-semibold ${blockers.canPublish ? "" : "opacity-60"}`}
                  >
                    <FileCheck className="h-4 w-4 mr-2" />
                    Publicar Reporte
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )
      })()}

      <div className="grid gap-6 md:grid-cols-3 min-w-0">
        <Card className="md:col-span-2 min-w-0">
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
              <div>
                <CardTitle>Actividades</CardTitle>
                <CardDescription>
                  Total Horas: {report.totalHours.toFixed(2)}
                </CardDescription>
              </div>
              {isDraft && (
                <Button onClick={openAddDialog} size="sm" className="w-full sm:w-auto">
                  <Plus className="h-4 w-4 mr-2" />
                  Agregar Actividad
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table className="table-fixed w-full">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12 shrink-0">Día</TableHead>
                  <TableHead className="w-[45%]">Descripción</TableHead>
                  <TableHead className="w-[18%]">Contacto</TableHead>
                  <TableHead className="w-16">Horas</TableHead>
                  <TableHead className="w-28">Estado</TableHead>
                  {isDraft && <TableHead className="w-20 text-right">Acciones</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.activities.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={isDraft ? 6 : 5}>
                      <div className="flex flex-col items-center justify-center py-10 gap-3 text-center">
                        <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center">
                          <Plus className="h-6 w-6 text-muted-foreground" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">Sin actividades registradas</p>
                          <p className="text-sm text-muted-foreground mt-1">
                            {isDraft
                              ? "Registra las actividades realizadas durante el período para poder publicar el reporte."
                              : "Este reporte no tiene actividades registradas."}
                          </p>
                        </div>
                        {isDraft && (
                          <Button onClick={openAddDialog} size="sm" className="mt-1">
                            <Plus className="h-4 w-4 mr-2" />
                            Agregar primera actividad
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  report.activities.map((activity) => (
                    <TableRow
                      key={activity.id}
                      onClick={() => isDraft && openEditDialog(activity)}
                      className={isDraft ? "cursor-pointer hover:bg-accent/60 transition-colors group" : ""}
                    >
                      <TableCell className="text-center">{activity.day || "-"}</TableCell>
                      <TableCell className="py-3">
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <p className="line-clamp-2 text-sm leading-snug">
                                {activity.description}
                              </p>
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="max-w-sm whitespace-pre-wrap">
                              {activity.description}
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      </TableCell>
                      <TableCell className="truncate text-sm">{activity.contactName}</TableCell>
                      <TableCell className="tabular-nums">{activity.hours.toFixed(2)}</TableCell>
                      <TableCell>
                        <span role="status" className={`inline-flex text-xs px-2 py-1 rounded whitespace-nowrap ${
                          activity.status === "COMPLETADO"
                            ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                            : "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                        }`}>
                          {activity.status === "COMPLETADO" ? "Completado" : "En Progreso"}
                        </span>
                      </TableCell>
                      {isDraft && (
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={(e) => { e.stopPropagation(); openEditDialog(activity) }}
                              aria-label="Editar actividad"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={(e) => { e.stopPropagation(); openDeleteActivityDialog(activity.id) }}
                              aria-label="Eliminar actividad"
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="space-y-6 min-w-0">
          <Card>
            <CardHeader>
              <CardTitle>Detalles del Reporte</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="text-sm text-muted-foreground">Consultor</Label>
                <p className="font-medium">{report.consultant.name}</p>
              </div>
              <div>
                <Label className="text-sm text-muted-foreground">Período</Label>
                <p className="font-medium">{report.period}</p>
              </div>
              <div>
                <Label className="text-sm text-muted-foreground">Total Horas</Label>
                <p className="text-2xl font-bold">{report.totalHours.toFixed(2)}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <CardTitle>Información Adicional</CardTitle>
                    {hasUnsavedChanges && (
                      <Badge variant="warning" className="animate-pulse">
                        Sin guardar
                      </Badge>
                    )}
                    {!hasUnsavedChanges && lastSaved && (
                      <Badge variant="success" className="gap-1">
                        <Check className="h-3 w-3" />
                        Guardado {new Date(lastSaved).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                      </Badge>
                    )}
                  </div>
                  <CardDescription className="mt-1">
                    {isDraft ? "Tipos de soporte y observaciones del reporte" : "Información adicional del reporte"}
                  </CardDescription>
                </div>
                {isDraft && (
                  <div className="shrink-0 text-xs text-muted-foreground min-w-[100px] text-right">
                    {autoSaveStatus === "saving" && (
                      <span className="flex items-center justify-end gap-1">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Guardando...
                      </span>
                    )}
                    {autoSaveStatus === "saved" && (
                      <span className="flex items-center justify-end gap-1 text-green-600 dark:text-green-400">
                        <Check className="h-3 w-3" />
                        Guardado
                      </span>
                    )}
                    {autoSaveStatus === "error" && (
                      <span className="text-destructive">Error al guardar</span>
                    )}
                    {autoSaveStatus === "idle" && lastSaved && !hasUnsavedChanges && (
                      <span className="flex items-center justify-end gap-1 text-green-600 dark:text-green-400">
                        <Check className="h-3 w-3" />
                        {new Date(lastSaved).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                    {autoSaveStatus === "idle" && hasUnsavedChanges && (
                      <span className="text-amber-600 dark:text-amber-400">Guardando en 2s...</span>
                    )}
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div>
                <Label className="text-base font-semibold mb-3 block">Tipos de Soporte</Label>
                <TooltipProvider>
                  <div className="flex flex-wrap gap-2">
                    {getAllSupportTypes().map(type => {
                      const info = getSupportTypeInfo(type)
                      if (!info) return null
                      const isSelected = report.supportTypes.includes(type)
                      const Icon = info.icon

                      return (
                        <Tooltip key={type}>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              onClick={() => isDraft && toggleSupportType(type)}
                              disabled={!isDraft}
                              className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium border-2 transition-all ${
                                isSelected
                                  ? "border-primary shadow-sm scale-105" + " " + info.color
                                  : "border-border bg-background"
                              } ${isDraft ? "hover:border-muted-foreground cursor-pointer" : "cursor-default opacity-75"}`}
                            >
                              <Icon className="h-4 w-4" aria-hidden="true" />
                              {info.label}
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p className="max-w-xs">{info.description}</p>
                          </TooltipContent>
                        </Tooltip>
                      )
                    })}
                  </div>
                </TooltipProvider>
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <Label className="text-base font-semibold">Observaciones</Label>
                </div>
                <RichTextEditor
                  content={report.observations || ""}
                  onChange={(content) => {
                    setReport({ ...report, observations: content })
                    setHasUnsavedChanges(true)
                    setChangeCount(c => c + 1)
                  }}
                  placeholder="Agrega observaciones, notas importantes, o detalles adicionales del reporte..."
                  disabled={!isDraft}
                />
              </div>

              {isDraft && hasUnsavedChanges && (
                <p className="text-xs text-muted-foreground">
                  Guardado automático activo · Usa{" "}
                  <kbd className="px-1 py-0.5 font-mono bg-muted border rounded text-xs">Ctrl+S</kbd>{" "}
                  para guardar de inmediato
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={handleActivityDialogOpenChange}>
        <DialogContent className="max-w-2xl">
          <form onSubmit={editingActivity ? handleEditActivity : handleAddActivity}>
            <DialogHeader>
              <DialogTitle>{editingActivity ? "Editar Actividad" : "Agregar Actividad"}</DialogTitle>
              <DialogDescription>
                {editingActivity ? "Actualizar los detalles de la actividad" : "Agregar una nueva actividad a este reporte"}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-4 gap-4">
                <div className="col-span-1">
                  <Label>Día</Label>
                  <Input
                    type="number"
                    min="1"
                    max="31"
                    value={activityForm.day}
                    onChange={(e) => setActivityForm({ ...activityForm, day: e.target.value })}
                    placeholder="1-31"
                  />
                </div>
                <div className="col-span-3">
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <Label>Nombre del Contacto *</Label>
                      <Select
                        value={activityForm.contactName}
                        onValueChange={(value) => setActivityForm({ ...activityForm, contactName: value })}
                        required
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar contacto" />
                        </SelectTrigger>
                        <SelectContent>
                          {report.client.contacts.length === 0 ? (
                            <SelectItem value="_none" disabled>Sin contactos registrados</SelectItem>
                          ) : (
                            report.client.contacts.map((contact, idx) => (
                              <SelectItem key={idx} value={contact.name}>
                                {contact.name}
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                    {report.client.type === "COMPANY" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={openAddContactDialog}
                        className="whitespace-nowrap"
                      >
                        <Plus className="h-4 w-4 mr-1" />
                        Nuevo
                      </Button>
                    )}
                  </div>
                </div>
              </div>
              <div>
                <Label>Descripción *</Label>
                <Textarea
                  value={activityForm.description}
                  onChange={(e) => {
                    setActivityForm({ ...activityForm, description: e.target.value })
                    setActivityValidationErrors({ ...activityValidationErrors, description: "" })
                  }}
                  onBlur={(e) => {
                    if (e.target.value && (e.target.value.length < 1 || e.target.value.length > 1000)) {
                      setActivityValidationErrors({
                        ...activityValidationErrors,
                        description: e.target.value.length < 1 ? "La descripción es requerida" : "La descripción no puede exceder 1000 caracteres"
                      })
                    }
                  }}
                  required
                  rows={3}
                  placeholder="Describe la actividad realizada..."
                  className={activityValidationErrors.description ? "border-destructive" : ""}
                  maxLength={1000}
                />
                <div className="flex justify-between items-center mt-1">
                  <FormError message={activityValidationErrors.description} />
                  <span className={`text-xs ${activityForm.description.length > 900 ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`}>
                    {activityForm.description.length}/1000 caracteres
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Horas *</Label>
                  <Input
                    type="number"
                    value={activityForm.hoursInput}
                    onChange={(e) => setActivityForm({ ...activityForm, hoursInput: e.target.value })}
                    placeholder="0"
                    min="0"
                    max="23"
                  />
                </div>
                <div>
                  <Label>Minutos *</Label>
                  <Select
                    value={activityForm.minutesInput}
                    onValueChange={(value) => setActivityForm({ ...activityForm, minutesInput: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">00 min (hora completa)</SelectItem>
                      <SelectItem value="30">30 min (media hora)</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground mt-1">Solo incrementos de 30 min</p>
                </div>
              </div>
              {(activityForm.hoursInput || activityForm.minutesInput !== "0") && (
                <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 p-3 rounded-lg">
                  <p className="text-sm text-blue-900 dark:text-blue-200 font-medium">
                    {activityForm.hoursInput || "0"}h {activityForm.minutesInput}m = <span className="font-bold">{(parseInt(activityForm.hoursInput || "0") + parseInt(activityForm.minutesInput || "0") / 60).toFixed(2)} horas decimales</span>
                  </p>
                  <p className="text-xs text-blue-700 dark:text-blue-300 mt-1">
                    Esta es la conversión que se guardará en el reporte
                  </p>
                </div>
              )}
              <div>
                <Label>Estado</Label>
                <Select
                  value={activityForm.status}
                  onValueChange={(value) => setActivityForm({ ...activityForm, status: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EN_PROCESO">En Progreso</SelectItem>
                    <SelectItem value="COMPLETADO">Completado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setIsDialogOpen(false)
                  setEditingActivity(null)
                  setActivityForm({ day: "", description: "", contactName: "", hoursInput: "", minutesInput: "0", hours: "", status: "EN_PROCESO" })
                  setActivityValidationErrors({})
                }}
                disabled={isAddingActivity || isEditingActivity}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isAddingActivity || isEditingActivity}>
                {(isAddingActivity || isEditingActivity) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingActivity
                  ? (isEditingActivity ? "Actualizando..." : "Actualizar Actividad")
                  : (isAddingActivity ? "Agregando..." : "Agregar Actividad")
                }
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isPublishDialogOpen} onOpenChange={setIsPublishDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publicar Reporte</DialogTitle>
            <DialogDescription>
              {canUnpublish ? (
                "¿Estás seguro de que deseas publicar este reporte? Como administrador/supervisor, podrás despublicarlo más tarde si es necesario."
              ) : (
                "¿Estás seguro de que deseas publicar este reporte? Una vez publicado, no podrás editarlo ni despublicarlo."
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            {(() => {
              const blockers = getPublishBlockers()
              return (
                <>
                  {/* Errors Section */}
                  {blockers.errors.length > 0 && (
                    <div className="bg-red-50 border border-red-200 dark:bg-red-900/20 dark:border-red-800 rounded-lg p-4">
                      <h4 className="font-semibold text-red-900 dark:text-red-300 mb-2 flex items-center gap-2">
                        <span className="text-destructive">✕</span>
                        Errores que deben corregirse:
                      </h4>
                      <ul className="space-y-1 text-sm text-red-800 dark:text-red-300">
                        {blockers.errors.map((error, idx) => (
                          <li key={idx} className="flex items-center gap-2">
                            <span className="text-destructive">✕</span>
                            {error}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Warnings Section */}
                  {blockers.warnings.length > 0 && (
                    <div className="bg-amber-50 border border-amber-200 dark:bg-amber-900/20 dark:border-amber-800 rounded-lg p-4">
                      <h4 className="font-semibold text-amber-900 dark:text-amber-300 mb-2 flex items-center gap-2">
                        <span className="text-amber-600 dark:text-amber-400">⚠</span>
                        Advertencias (puedes publicar de todos modos):
                      </h4>
                      <ul className="space-y-1 text-sm text-amber-800 dark:text-amber-300">
                        {blockers.warnings.map((warning, idx) => (
                          <li key={idx} className="flex items-center gap-2">
                            <span className="text-amber-600 dark:text-amber-400">⚠</span>
                            {warning}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Success Checklist */}
                  {blockers.canPublish && (
                    <div className="bg-green-50 border border-green-200 dark:bg-green-900/20 dark:border-green-800 rounded-lg p-4">
                      <h4 className="font-semibold text-green-900 dark:text-green-300 mb-2">✓ Listo para publicar</h4>
                      <ul className="space-y-1 text-sm text-green-800 dark:text-green-300">
                        <li className="flex items-center gap-2">
                          <span className="text-green-600 dark:text-green-400">✓</span>
                          {report?.activities?.length || 0} actividades agregadas
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="text-green-600 dark:text-green-400">✓</span>
                          {report?.supportTypes?.length || 0} tipos de soporte seleccionados
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="text-green-600 dark:text-green-400">✓</span>
                          Total de horas: <span className="font-bold">{report?.totalHours.toFixed(2)} horas</span>
                        </li>
                      </ul>
                    </div>
                  )}

                  <p className="text-sm text-muted-foreground">
                    {canUnpublish
                      ? "El reporte será bloqueado para edición hasta que sea despublicado. Estará listo para generación de PDF."
                      : "Esta acción no se puede deshacer. El reporte será bloqueado y estará listo para generación de PDF."
                    }
                  </p>
                </>
              )
            })()}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsPublishDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handlePublishReport}
              variant="default"
              disabled={!getPublishBlockers().canPublish}
            >
              Publicar Reporte
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isUnpublishDialogOpen} onOpenChange={setIsUnpublishDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Despublicar Reporte</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas despublicar este reporte?
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
              <h4 className="font-semibold text-blue-900 dark:text-blue-300 mb-2">Qué sucede al despublicar:</h4>
              <ul className="space-y-1 text-sm text-blue-800 dark:text-blue-300">
                <li>• El reporte regresa a estado BORRADOR</li>
                <li>• Puedes editar actividades y detalles de nuevo</li>
                <li>• El PDF permanecerá disponible hasta que se republique</li>
                <li>• Necesitarás publicar de nuevo cuando esté listo</li>
              </ul>
            </div>
            <p className="text-sm text-muted-foreground">
              Esto te permite hacer correcciones o actualizaciones al reporte.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsUnpublishDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleUnpublishReport} variant="default">
              Despublicar Reporte
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isPdfPreviewOpen} onOpenChange={setIsPdfPreviewOpen}>
        <DialogContent className="max-w-4xl h-[90vh]">
          <DialogHeader>
            <DialogTitle>Vista Previa PDF - {report?.period}</DialogTitle>
            <DialogDescription>
              Vista previa del reporte generado para {report?.client.name} - {report?.project.name}
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 h-full py-4">
            {report?.status === "PUBLISHED" ? (
              isLoadingPdf ? (
                <div className="flex flex-col items-center justify-center h-full gap-4">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  <p className="text-sm text-muted-foreground">Cargando vista previa del PDF...</p>
                </div>
              ) : pdfBlobUrl ? (
                <iframe
                  src={pdfBlobUrl}
                  className="w-full h-full border rounded-lg"
                  title="PDF Preview"
                />
              ) : (
                <div className="flex flex-col items-center justify-center h-full gap-4 text-muted-foreground">
                  <p>No se pudo cargar la vista previa del PDF.</p>
                  <Button onClick={loadPdfPreview} variant="outline" size="sm">
                    Reintentar
                  </Button>
                </div>
              )
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                PDF no disponible. Por favor publica el reporte primero.
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsPdfPreviewOpen(false)}>
              Cerrar
            </Button>
            <Button onClick={handleDownloadPDF} disabled={isDownloading}>
              {isDownloading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Generando PDF...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  Descargar PDF
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isAddContactDialogOpen} onOpenChange={setIsAddContactDialogOpen}>
        <DialogContent>
          <form onSubmit={handleAddContact}>
            <DialogHeader>
              <DialogTitle>Agregar Nuevo Contacto</DialogTitle>
              <DialogDescription>
                Agregar un nuevo contacto para {report?.client.name}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div>
                <Label>Nombre del Contacto *</Label>
                <Input
                  value={newContactForm.name}
                  onChange={(e) => {
                    setNewContactForm({ ...newContactForm, name: e.target.value })
                    setContactValidationErrors({ ...contactValidationErrors, name: "" })
                  }}
                  placeholder="Ej: Juan Pérez"
                  required
                  className={contactValidationErrors.name ? "border-destructive" : ""}
                />
                <FormError message={contactValidationErrors.name} />
              </div>
              <div>
                <Label>Email</Label>
                <Input
                  type="email"
                  value={newContactForm.email}
                  onChange={(e) => {
                    setNewContactForm({ ...newContactForm, email: e.target.value })
                    setContactValidationErrors({ ...contactValidationErrors, email: "" })
                  }}
                  placeholder="juan.perez@empresa.com"
                  className={contactValidationErrors.email ? "border-destructive" : ""}
                />
                <FormError message={contactValidationErrors.email} />
              </div>
              <div>
                <Label>Teléfono</Label>
                <Input
                  type="tel"
                  value={newContactForm.phone}
                  onChange={(e) => {
                    setNewContactForm({ ...newContactForm, phone: e.target.value })
                    setContactValidationErrors({ ...contactValidationErrors, phone: "" })
                  }}
                  placeholder="+52 1234567890"
                  className={contactValidationErrors.phone ? "border-destructive" : ""}
                />
                <FormError message={contactValidationErrors.phone} />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="isPrimary"
                  checked={newContactForm.isPrimary}
                  onChange={(e) => setNewContactForm({ ...newContactForm, isPrimary: e.target.checked })}
                  className="rounded border-gray-300"
                />
                <Label htmlFor="isPrimary" className="cursor-pointer">
                  Marcar como contacto principal
                </Label>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAddContactDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">
                <Plus className="h-4 w-4 mr-2" />
                Agregar Contacto
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Activity Confirmation Dialog */}
      <Dialog open={isDeleteActivityDialogOpen} onOpenChange={setIsDeleteActivityDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar Actividad</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas eliminar esta actividad?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteActivityDialogOpen(false)} disabled={isDeletingActivity}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDeleteActivity} disabled={isDeletingActivity}>
              {isDeletingActivity && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isDeletingActivity ? "Eliminando..." : "Eliminar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Change Date Dialog (DRAFT only) */}
      <Dialog open={isDateDialogOpen} onOpenChange={(open) => {
        setIsDateDialogOpen(open)
        if (!open) setDateConflicts(null)
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cambiar fecha del reporte</DialogTitle>
            <DialogDescription>
              Selecciona el mes y año al que quieres mover este reporte. Solo se permite mientras esté en borrador.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="change-date-month">Mes</Label>
              <Select
                value={String(dateForm.month)}
                onValueChange={(v) => setDateForm((f) => ({ ...f, month: parseInt(v) }))}
              >
                <SelectTrigger id="change-date-month">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"].map((name, idx) => (
                    <SelectItem key={idx + 1} value={String(idx + 1)}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="change-date-year">Año</Label>
              <Select
                value={String(dateForm.year)}
                onValueChange={(v) => setDateForm((f) => ({ ...f, year: parseInt(v) }))}
              >
                <SelectTrigger id="change-date-year">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(() => {
                    const current = new Date().getFullYear()
                    const reportYear = report?.year ?? current
                    const minYear = Math.min(current - 2, reportYear)
                    const maxYear = Math.max(current + 2, reportYear)
                    const years: number[] = []
                    for (let y = minYear; y <= maxYear; y++) years.push(y)
                    return years.map((y) => (
                      <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                    ))
                  })()}
                </SelectContent>
              </Select>
            </div>
          </div>

          {dateConflicts && (
            <div className="rounded-md border border-destructive/50 bg-destructive/5 p-3 space-y-2">
              <p className="text-sm font-medium text-destructive">
                No se puede mover a este mes: hay actividades con un día que no existe.
              </p>
              <p className="text-xs text-muted-foreground">
                El mes destino tiene {dateConflicts.maxDay} días. Edita el día de las siguientes actividades antes de reintentar:
              </p>
              <ul className="text-sm space-y-1 max-h-40 overflow-auto">
                {dateConflicts.activities.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 border-b last:border-0 pb-1 last:pb-0">
                    <span className="truncate">
                      <span className="font-medium">Día {a.day}</span>
                      {" — "}
                      <span className="text-muted-foreground">{a.contactName}</span>
                      {" · "}
                      <span className="text-muted-foreground">{a.hours}h</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDateDialogOpen(false)} disabled={isChangingDate}>
              Cancelar
            </Button>
            <Button onClick={handleChangeDate} disabled={isChangingDate}>
              {isChangingDate && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isChangingDate ? "Guardando..." : "Cambiar fecha"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
