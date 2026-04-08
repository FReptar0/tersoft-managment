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
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { CalendarIcon, Edit2, Loader2, AlertCircle, Settings, User as UserIcon, Calendar as CalendarIconOutline } from "lucide-react"
import { sileo } from "sileo"
import { cn } from "@/lib/utils"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { usePermissions } from "@/lib/hooks/use-permissions"

type ProjectType = "INTERNAL" | "IMPLEMENTATION" | null
type ProjectStatus = "DRAFT" | "ACTIVE" | "COMPLETED" | "CANCELLED"

interface ProjectEditDialogProps {
  project: {
    id: string
    name: string
    description: string | null
    startDate: string | null
    endDate: string | null
    realFinishDate?: string | null
    type?: ProjectType
    status?: ProjectStatus
    responsibleId?: string | null
    client: {
      id: string
      name: string
    }
    responsible?: {
      id: string
      name: string
      email: string
    } | null
  }
  onUpdate: () => void
  trigger?: React.ReactNode
}

interface User {
  id: string
  name: string
  email: string
  role: string
}

export function ProjectEditDialog({ project, onUpdate, trigger }: ProjectEditDialogProps) {
  const { can } = usePermissions()
  const canEditConfig = can("projects", "edit")
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [users, setUsers] = useState<User[]>([])
  const [formData, setFormData] = useState({
    name: project.name,
    description: project.description || "",
    startDate: project.startDate ? new Date(project.startDate) : null,
    endDate: project.endDate ? new Date(project.endDate) : null,
    realFinishDate: project.realFinishDate ? new Date(project.realFinishDate) : null,
    type: project.type || null,
    status: project.status || "DRAFT",
    responsibleId: project.responsibleId || "",
  })

  const isLocked = project.type === "IMPLEMENTATION" && project.status === "ACTIVE"

  useEffect(() => {
    if (open) {
      fetchUsers()
    }
  }, [open])

  async function fetchUsers() {
    try {
      const res = await fetch("/api/users")
      if (res.ok) {
        const data = await res.json()
        // Filter out CLIENT role users
        const internalUsers = data.filter(
          (u: User) => u.role !== "CLIENT"
        )
        setUsers(internalUsers)
      }
    } catch (error) {
      console.error("Error fetching users:", error)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)

    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: project.client.id,
          name: formData.name,
          description: formData.description || null,
          startDate: formData.startDate?.toISOString(),
          endDate: formData.endDate?.toISOString(),
          realFinishDate: formData.realFinishDate?.toISOString(),
          type: formData.type,
          status: formData.status,
          responsibleId: formData.responsibleId || null,
        }),
      })

      if (res.ok) {
        sileo.success({ title: "Proyecto actualizado exitosamente" })
        setOpen(false)
        onUpdate()
      } else {
        const data = await res.json()
        sileo.error({ title: data.error || "Error al actualizar proyecto" })
      }
    } catch (error) {
      sileo.error({ title: "Error al actualizar proyecto" })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm">
            <Edit2 className="h-4 w-4 mr-2" />
            Editar Proyecto
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[95vh] sm:max-h-[90vh] overflow-hidden flex flex-col p-0">
        <form onSubmit={handleSubmit} className="flex flex-col h-full overflow-hidden">
          <DialogHeader className="pb-4 px-6 pt-6 flex-shrink-0">
            <DialogTitle className="text-xl">Editar Proyecto</DialogTitle>
            <DialogDescription>
              {canEditConfig
                ? "Actualizar la información y configuración del proyecto"
                : "Actualizar información básica y fechas del proyecto"}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6">
            {isLocked && (
              <Alert variant="default" className="mb-4 border-amber-500 bg-amber-50 dark:bg-amber-950/20">
                <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-500" />
                <AlertTitle className="text-amber-900 dark:text-amber-300">Proyecto Publicado</AlertTitle>
                <AlertDescription className="text-amber-800 dark:text-amber-400">
                  Este proyecto está publicado. Las fechas no pueden ser modificadas por nadie.
                </AlertDescription>
              </Alert>
            )}
            {!canEditConfig && !isLocked && (
              <Alert variant="default" className="mb-4 border-blue-500 bg-blue-50 dark:bg-blue-950/20">
                <AlertCircle className="h-4 w-4 text-blue-600 dark:text-blue-500" />
                <AlertTitle className="text-blue-900 dark:text-blue-300">Permisos de Edición</AlertTitle>
                <AlertDescription className="text-blue-800 dark:text-blue-400">
                  Puedes editar la información básica y las fechas. Solo los administradores pueden modificar el tipo, estado y responsable del proyecto.
                </AlertDescription>
              </Alert>
            )}

            <div className="space-y-5 py-2 pb-4">
              {/* Basic Information Section */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Settings className="h-4 w-4" />
                  <span>Información Básica</span>
                </div>

                <div className="space-y-3 pl-4 sm:pl-6">
                {/* Name */}
                <div className="space-y-2">
                  <Label htmlFor="name">Nombre del Proyecto *</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>

                {/* Description */}
                <div className="space-y-2">
                  <Label htmlFor="description">Descripción</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    rows={3}
                    placeholder="Descripción detallada del proyecto..."
                  />
                </div>
              </div>
            </div>

              <Separator />

              {/* Configuration Section */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Settings className="h-4 w-4" />
                  <span>Configuración</span>
                </div>

                <div className="space-y-3 pl-4 sm:pl-6">
                {/* Type */}
                <div className="space-y-2">
                  <Label htmlFor="type">Tipo de Proyecto *</Label>
                  <Select
                    value={formData.type || ""}
                    onValueChange={(value) =>
                      setFormData({ ...formData, type: value as ProjectType })
                    }
                    disabled={!canEditConfig}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar tipo..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="INTERNAL">Interno</SelectItem>
                      <SelectItem value="IMPLEMENTATION">Implementación</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {!canEditConfig
                      ? "Solo administradores pueden modificar el tipo de proyecto"
                      : "Los proyectos de implementación requieren publicación y bloquean fechas"}
                  </p>
                </div>

                {/* Status */}
                <div className="space-y-2">
                  <Label htmlFor="status">Estado</Label>
                  <Select
                    value={formData.status}
                    onValueChange={(value) =>
                      setFormData({ ...formData, status: value as ProjectStatus })
                    }
                    disabled={!canEditConfig || project.status === "ACTIVE"}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DRAFT">Borrador</SelectItem>
                      <SelectItem value="ACTIVE">Activo</SelectItem>
                      <SelectItem value="COMPLETED">Completado</SelectItem>
                      <SelectItem value="CANCELLED">Cancelado</SelectItem>
                    </SelectContent>
                  </Select>
                  {!canEditConfig ? (
                    <p className="text-xs text-muted-foreground">
                      Solo administradores pueden modificar el estado del proyecto
                    </p>
                  ) : project.status === "ACTIVE" ? (
                    <p className="text-xs text-muted-foreground">
                      No se puede cambiar el estado de un proyecto activo directamente
                    </p>
                  ) : null}
                </div>

                {/* Responsible */}
                <div className="space-y-2">
                  <Label htmlFor="responsible" className="flex items-center gap-2">
                    <UserIcon className="h-3.5 w-3.5" />
                    Responsable
                  </Label>
                  <Select
                    value={formData.responsibleId || "unassigned"}
                    onValueChange={(value) =>
                      setFormData({ ...formData, responsibleId: value === "unassigned" ? "" : value })
                    }
                    disabled={!canEditConfig}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar responsable..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unassigned">Sin asignar</SelectItem>
                      {users.map((user) => (
                        <SelectItem key={user.id} value={user.id}>
                          {user.name} ({user.role})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!canEditConfig && (
                    <p className="text-xs text-muted-foreground">
                      Solo administradores pueden asignar responsables
                    </p>
                  )}
                </div>
              </div>
            </div>

              <Separator />

              {/* Timeline Section */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <CalendarIconOutline className="h-4 w-4" />
                  <span>Cronograma del Proyecto</span>
                </div>

                <div className="space-y-3 pl-4 sm:pl-6">
                  {/* Start Date */}
                  <div className="space-y-2">
                    <Label>Fecha de Inicio</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start text-left font-normal",
                            !formData.startDate && "text-muted-foreground"
                          )}
                          disabled={isLocked}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {formData.startDate ? (
                            format(formData.startDate, "PPP", { locale: es })
                          ) : (
                            <span>Seleccionar fecha</span>
                          )}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={formData.startDate || undefined}
                          onSelect={(date) => {
                            const newData: any = { ...formData, startDate: date || null }

                            // If new start date is after end date, clear end date
                            if (date && formData.endDate && date > formData.endDate) {
                              newData.endDate = null
                            }
                            // If new start date is after real finish date, clear real finish date
                            if (date && formData.realFinishDate && date > formData.realFinishDate) {
                              newData.realFinishDate = null
                            }

                            setFormData(newData)
                          }}
                          locale={es}
                        />
                      </PopoverContent>
                    </Popover>
                  </div>

                  {/* End Date */}
                  <div className="space-y-2">
                    <Label>Fecha de Fin</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start text-left font-normal",
                            !formData.endDate && "text-muted-foreground"
                          )}
                          disabled={isLocked}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {formData.endDate ? (
                            format(formData.endDate, "PPP", { locale: es })
                          ) : (
                            <span>Seleccionar fecha</span>
                          )}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={formData.endDate || undefined}
                          onSelect={(date) => setFormData({ ...formData, endDate: date || null })}
                          disabled={(date) => {
                            // Disable dates before start date
                            if (formData.startDate) {
                              const startDate = new Date(formData.startDate)
                              const startOfStartDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate())
                              const compareDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())
                              return compareDate < startOfStartDate
                            }
                            return false
                          }}
                          locale={es}
                        />
                      </PopoverContent>
                    </Popover>
                  </div>

                  {/* Real Finish Date */}
                  <div className="space-y-2">
                    <Label>Fecha Real de Finalización</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full justify-start text-left font-normal",
                            !formData.realFinishDate && "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {formData.realFinishDate ? (
                            format(formData.realFinishDate, "PPP", { locale: es })
                          ) : (
                            <span>Seleccionar fecha</span>
                          )}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={formData.realFinishDate || undefined}
                          onSelect={(date) => setFormData({ ...formData, realFinishDate: date || null })}
                          disabled={(date) => {
                            // Disable dates before start date
                            if (formData.startDate) {
                              const startDate = new Date(formData.startDate)
                              const startOfStartDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate())
                              const compareDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())
                              return compareDate < startOfStartDate
                            }
                            return false
                          }}
                          locale={es}
                        />
                      </PopoverContent>
                    </Popover>
                    <p className="text-xs text-muted-foreground">
                      {formData.startDate
                        ? "No puede ser anterior a la fecha de inicio"
                        : "Se sugiere automáticamente cuando todas las tareas estén completadas"}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="pt-4 pb-6 px-6 border-t flex-shrink-0 mt-0">
            <div className="flex flex-col-reverse sm:flex-row gap-2 w-full sm:w-auto sm:justify-end">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="w-full sm:w-auto">
                Cancelar
              </Button>
              <Button type="submit" disabled={loading} className="w-full sm:w-auto">
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Guardando...
                  </>
                ) : (
                  "Guardar Cambios"
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
