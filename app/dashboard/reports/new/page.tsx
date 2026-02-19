"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { sileo } from "sileo"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ArrowLeft, FilePlus2, Loader2 } from "lucide-react"
import Link from "next/link"
import { FormError } from "@/components/form-error"
import { Breadcrumb } from "@/components/breadcrumb"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { getAllSupportTypes, getSupportTypeInfo } from "@/lib/support-types"

type Client = { id: string; name: string; type: string; contacts: any[] }
type Project = { id: string; name: string; clientId: string }

export default function NewReportPage() {
  const router = useRouter()
  const [clients, setClients] = useState<Client[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [filteredProjects, setFilteredProjects] = useState<Project[]>([])
  const [formData, setFormData] = useState({
    clientId: "",
    projectId: "",
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    supportTypes: [] as string[],
  })
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({})
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    fetch("/api/clients").then(r => r.json()).then(setClients)
    fetch("/api/projects").then(r => r.json()).then(setProjects)
  }, [])

  useEffect(() => {
    if (formData.clientId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFilteredProjects(projects.filter(p => p.clientId === formData.clientId))
    }
  }, [formData.clientId, projects])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return
    setIsSubmitting(true)

    // Validate that company clients have at least one contact
    const selectedClient = clients.find(c => c.id === formData.clientId)
    if (selectedClient?.type === "COMPANY" && (!selectedClient.contacts || selectedClient.contacts.length === 0)) {
      sileo.error({
        title: "No se puede crear el reporte",
        description: "Esta empresa no tiene contactos. Por favor agrega al menos un contacto antes de crear un reporte."
      })
      return
    }

    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })

      if (response.ok) {
        const report = await response.json()
        setValidationErrors({})
        sileo.success({ title: "¡Reporte creado exitosamente!" })
        router.push(`/dashboard/reports/${report.id}`)
      } else {
        const error = await response.json()

        // Check if it's a validation error
        if (error.details) {
          const errors: Record<string, string> = {}
          error.details.forEach((detail: any) => {
            errors[detail.path.join(".")] = detail.message
          })
          setValidationErrors(errors)
          sileo.error({ title: "Por favor, corrige los errores en el formulario" })
          return
        }

        sileo.error({ title: error.error || "Error al crear el reporte" })
      }
    } catch (error) {
      console.error("Error creating report:", error)
      sileo.error({ title: "Ocurrió un error al crear el reporte" })
    } finally {
      setIsSubmitting(false)
    }
  }

  const toggleSupportType = (type: string) => {
    setFormData(prev => ({
      ...prev,
      supportTypes: prev.supportTypes.includes(type)
        ? prev.supportTypes.filter(t => t !== type)
        : [...prev.supportTypes, type]
    }))
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[
        { label: "Dashboard", href: "/dashboard" },
        { label: "Reportes", href: "/dashboard/reports" },
        { label: "Nuevo Reporte" }
      ]} />

      <div className="flex items-center gap-4">
        <Link href="/dashboard/reports">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Volver
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold">Nuevo Reporte Mensual</h1>
          <p className="text-muted-foreground mt-1 text-sm">Después de crear el reporte podrás agregar actividades, tipos de soporte y observaciones antes de publicarlo.</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Detalles del Reporte</CardTitle>
          <CardDescription>Completa los datos básicos para crear el reporte. Podrás editar el contenido después.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-sm text-muted-foreground">Los campos marcados con <span className="text-destructive">*</span> son obligatorios</p>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Cliente <span className="text-destructive">*</span></Label>
                <Select value={formData.clientId} onValueChange={(value) => { setFormData({ ...formData, clientId: value, projectId: "" }); setValidationErrors({ ...validationErrors, clientId: "" }) }} required>
                  <SelectTrigger className={validationErrors.clientId ? "border-destructive" : ""}>
                    <SelectValue placeholder="Seleccionar cliente" />
                  </SelectTrigger>
                  <SelectContent>
                    {clients.map(c => {
                      const isCompanyWithoutContacts = c.type === "COMPANY" && c.contacts.length === 0
                      return (
                        <SelectItem
                          key={c.id}
                          value={c.id}
                          disabled={isCompanyWithoutContacts}
                        >
                          {c.name}
                          {isCompanyWithoutContacts && " (Sin contactos - agregar contacto primero)"}
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
                <FormError message={validationErrors.clientId} />
              </div>
              <div className="space-y-2">
                <Label>Proyecto <span className="text-destructive">*</span></Label>
                <Select value={formData.projectId} onValueChange={(value) => { setFormData({ ...formData, projectId: value }); setValidationErrors({ ...validationErrors, projectId: "" }) }} required disabled={!formData.clientId}>
                  <SelectTrigger className={validationErrors.projectId ? "border-destructive" : ""}>
                    <SelectValue placeholder="Seleccionar proyecto" />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredProjects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <FormError message={validationErrors.projectId} />
              </div>
              <div className="space-y-2">
                <Label>Mes <span className="text-destructive">*</span></Label>
                <Select value={formData.month.toString()} onValueChange={(value) => { setFormData({ ...formData, month: parseInt(value) }); setValidationErrors({ ...validationErrors, month: "" }) }}>
                  <SelectTrigger className={validationErrors.month ? "border-destructive" : ""}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"].map((m, i) => (
                      <SelectItem key={i} value={(i + 1).toString()}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormError message={validationErrors.month} />
              </div>
              <div className="space-y-2">
                <Label>Año <span className="text-destructive">*</span></Label>
                <Input
                  type="number"
                  value={formData.year}
                  onChange={(e) => {
                    setFormData({ ...formData, year: parseInt(e.target.value) })
                    setValidationErrors({ ...validationErrors, year: "" })
                  }}
                  onBlur={(e) => {
                    const y = parseInt(e.target.value)
                    const currentYear = new Date().getFullYear()
                    if (!y || y < 2020 || y > currentYear + 1) {
                      setValidationErrors({ ...validationErrors, year: `Año debe estar entre 2020 y ${currentYear + 1}` })
                    }
                  }}
                  required
                  className={validationErrors.year ? "border-destructive" : ""}
                />
                <FormError message={validationErrors.year} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Tipos de Soporte</Label>
              <p className="text-xs text-muted-foreground">Selecciona todos los tipos de soporte que se utilizarán (puedes elegir varios)</p>
              <TooltipProvider>
                <div className="flex flex-wrap gap-2">
                  {getAllSupportTypes().map(type => {
                    const info = getSupportTypeInfo(type)
                    if (!info) return null
                    const isSelected = formData.supportTypes.includes(type)
                    const Icon = info.icon

                    return (
                      <Tooltip key={type}>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() => { toggleSupportType(type); setValidationErrors({ ...validationErrors, supportTypes: "" }) }}
                            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border-2 transition-all ${
                              isSelected
                                ? "border-primary shadow-sm scale-105" + " " + info.color
                                : "border-border bg-background hover:border-muted-foreground"
                            }`}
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
              <FormError message={validationErrors.supportTypes} />
            </div>
            <div className="flex items-center gap-4 pt-2">
              <Button type="submit" size="lg" disabled={isSubmitting} className="font-semibold min-w-[160px]">
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Creando...
                  </>
                ) : (
                  <>
                    <FilePlus2 className="h-4 w-4 mr-2" />
                    Crear Reporte
                  </>
                )}
              </Button>
              <p className="text-sm text-muted-foreground">Podrás agregar actividades a continuación</p>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
