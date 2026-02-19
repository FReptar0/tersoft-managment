"use client"

import { useEffect, useState, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Breadcrumb } from "@/components/breadcrumb"
import { sileo } from "sileo"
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
import { Plus, Trash2, Download, Loader2, FolderOpen, Search, Grid3x3, Layers, CalendarIcon, AlertCircle } from "lucide-react"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { cn } from "@/lib/utils"
import { usePermissions } from "@/lib/hooks/use-permissions"
import { useRouter } from "next/navigation"
import { LoadingSpinner } from "@/components/loading-spinner"
import { FormError } from "@/components/form-error"
import { Alert } from "@/components/ui/alert"
import { EmptyState } from "@/components/empty-state"
import { ProjectsDashboardStats } from "@/components/projects/projects-dashboard-stats"
import { ProjectsGroupedByClient } from "@/components/projects/projects-grouped-by-client"
import { ProjectCard } from "@/components/projects/project-card"

type Project = {
  id: string
  name: string
  description?: string | null
  client: {
    id: string
    name: string
    type: string
  }
  stats: {
    totalTasks: number
    completedTasks: number
    completionPercentage: number
  }
  _count: {
    monthlyReports: number
    tasks: number
  }
}

type Client = {
  id: string
  name: string
  type: string
  contacts: any[]
}

export default function ProjectsPage() {
  const router = useRouter()
  const { can } = usePermissions()
  const [projects, setProjects] = useState<Project[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [stats, setStats] = useState<{
    totalProjects: number
    activeProjects: number
    completedProjects: number
    totalHours: number
    projectsByClient: Array<{
      clientId: string
      clientName: string
      projectCount: number
    }>
  } | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isDownloadDialogOpen, setIsDownloadDialogOpen] = useState(false)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [clientFilter, setClientFilter] = useState<string>("ALL")
  const [sortBy, setSortBy] = useState<"name" | "recent" | "completion" | "tasks">("name")
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc")
  const [isGrouped, setIsGrouped] = useState(false)
  const [formData, setFormData] = useState({
    clientId: "",
    name: "",
    description: "",
    type: null as "INTERNAL" | "IMPLEMENTATION" | null,
    startDate: null as Date | null,
    endDate: null as Date | null,
  })
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({})
  const [downloadForm, setDownloadForm] = useState({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
  })

  const fetchProjects = async () => {
    setIsLoading(true)
    setError(null)
    try {
      const response = await fetch("/api/projects")
      if (!response.ok) {
        throw new Error("Failed to load projects")
      }
      const data = await response.json()
      setProjects(data)
    } catch (error) {
      console.error("Error fetching projects:", error)
      setError("Error al cargar los proyectos. Por favor, intenta de nuevo.")
    } finally {
      setIsLoading(false)
    }
  }

  const fetchClients = async () => {
    try {
      const response = await fetch("/api/clients")
      if (response.ok) {
        const data = await response.json()
        setClients(data)
      }
    } catch (error) {
      console.error("Error fetching clients:", error)
    }
  }

  const fetchStats = async () => {
    try {
      const response = await fetch("/api/projects/stats")
      if (response.ok) {
        const data = await response.json()
        setStats(data)
      }
    } catch (error) {
      console.error("Error fetching project stats:", error)
    }
  }

  useEffect(() => {
    fetchProjects()
    fetchClients()
    fetchStats()
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          clientId: formData.clientId,
          name: formData.name,
          description: formData.description || null,
          type: formData.type,
          startDate: formData.startDate?.toISOString(),
          endDate: formData.endDate?.toISOString(),
        }),
      })

      if (response.ok) {
        setIsDialogOpen(false)
        setFormData({ clientId: "", name: "", description: "", type: null, startDate: null, endDate: null })
        setValidationErrors({})
        sileo.success({ title: "¡Proyecto creado exitosamente!" })
        fetchProjects()
        fetchStats()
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

        sileo.error({ title: error.error || "Error al crear el proyecto" })
      }
    } catch (error) {
      console.error("Error creating project:", error)
      sileo.error({ title: "Ocurrió un error al crear el proyecto" })
    } finally {
      setIsSubmitting(false)
    }
  }

  const openDeleteDialog = (project: Project) => {
    setSelectedProject(project)
    setIsDeleteDialogOpen(true)
  }

  const handleDeleteClick = (projectId: string) => {
    const project = projects.find((p) => p.id === projectId)
    if (project) {
      openDeleteDialog(project)
    }
  }

  const handleDelete = async () => {
    if (!selectedProject) return

    try {
      const response = await fetch(`/api/projects/${selectedProject.id}`, {
        method: "DELETE",
      })

      if (response.ok) {
        setIsDeleteDialogOpen(false)
        setSelectedProject(null)
        sileo.success({ title: "Proyecto eliminado exitosamente" })
        fetchProjects()
        fetchStats()
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al eliminar el proyecto" })
      }
    } catch (error) {
      console.error("Error deleting project:", error)
      sileo.error({ title: "Ocurrió un error al eliminar el proyecto" })
    }
  }

  const handleDownloadReports = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedProject) return

    try {
      const response = await fetch(
        `/api/projects/${selectedProject.id}/download-reports?month=${downloadForm.month}&year=${downloadForm.year}`
      )

      if (response.ok) {
        const blob = await response.blob()
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = `${selectedProject.client.name}_${selectedProject.name}_${downloadForm.month}-${downloadForm.year}.zip`
        document.body.appendChild(a)
        a.click()
        window.URL.revokeObjectURL(url)
        document.body.removeChild(a)
        sileo.success({ title: "¡Reportes descargados exitosamente!" })
        setIsDownloadDialogOpen(false)
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al descargar los reportes" })
      }
    } catch (error) {
      console.error("Error downloading reports:", error)
      sileo.error({ title: "Ocurrió un error al descargar los reportes" })
    }
  }

  const openDownloadDialog = (project: Project) => {
    setSelectedProject(project)
    setDownloadForm({
      month: new Date().getMonth() + 1,
      year: new Date().getFullYear(),
    })
    setIsDownloadDialogOpen(true)
  }

  const canDownloadBulk = can("projects", "download_reports")

  // Filter and sort projects
  const sortedProjects = useMemo(() => {
    // First filter
    const filtered = projects.filter((project) => {
      const matchesSearch = project.name
        .toLowerCase()
        .includes(searchTerm.toLowerCase())

      const matchesClient =
        clientFilter === "ALL" || project.client.id === clientFilter

      return matchesSearch && matchesClient
    })

    // Then sort
    const sorted = [...filtered]

    switch (sortBy) {
      case "name":
        sorted.sort((a, b) => a.name.localeCompare(b.name))
        break
      case "recent":
        sorted.sort((a, b) => {
          // Since we don't have createdAt in the type, we'll use the order from API
          // which is already sorted by createdAt desc
          return 0
        })
        break
      case "completion":
        sorted.sort(
          (a, b) =>
            b.stats.completionPercentage - a.stats.completionPercentage
        )
        break
      case "tasks":
        sorted.sort((a, b) => b.stats.totalTasks - a.stats.totalTasks)
        break
    }

    return sortOrder === "desc" ? sorted.reverse() : sorted
  }, [projects, searchTerm, clientFilter, sortBy, sortOrder])

  const canDelete = can("projects", "delete")

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Proyectos" }]} />
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Proyectos</h1>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Nuevo Proyecto
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[95vh] sm:max-h-[90vh] overflow-hidden flex flex-col">
            <form onSubmit={handleSubmit} className="flex flex-col h-full overflow-hidden">
              <DialogHeader className="pb-4 flex-shrink-0">
                <DialogTitle>Crear Nuevo Proyecto</DialogTitle>
                <DialogDescription>
                  Agregar un nuevo proyecto para un cliente
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-2 overflow-y-auto flex-1 pr-2">
                <div className="space-y-2">
                  <Label htmlFor="client">Cliente *</Label>
                  <Select
                    value={formData.clientId}
                    onValueChange={(value) => {
                      setFormData({ ...formData, clientId: value })
                      setValidationErrors({ ...validationErrors, clientId: "" })
                    }}
                    required
                  >
                    <SelectTrigger className={validationErrors.clientId ? "border-destructive" : ""}>
                      <SelectValue placeholder="Seleccionar cliente" />
                    </SelectTrigger>
                    <SelectContent>
                      {clients.map((client) => {
                        const isCompanyWithoutContacts = client.type === "COMPANY" && client.contacts.length === 0
                        return (
                          <SelectItem
                            key={client.id}
                            value={client.id}
                            disabled={isCompanyWithoutContacts}
                          >
                            {client.name}
                            {isCompanyWithoutContacts && " (Sin contactos - agregar contacto primero)"}
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>
                  <FormError message={validationErrors.clientId} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="projectName">Nombre del Proyecto *</Label>
                  <Input
                    id="projectName"
                    value={formData.name}
                    onChange={(e) => {
                      setFormData({ ...formData, name: e.target.value })
                      if (e.target.value.trim()) setValidationErrors({ ...validationErrors, name: "" })
                    }}
                    onBlur={(e) => {
                      if (!e.target.value.trim()) setValidationErrors({ ...validationErrors, name: "El nombre es requerido" })
                    }}
                    required
                    className={validationErrors.name ? "border-destructive" : ""}
                  />
                  <FormError message={validationErrors.name} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description">Descripción</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => {
                      setFormData({ ...formData, description: e.target.value })
                      setValidationErrors({ ...validationErrors, description: "" })
                    }}
                    rows={3}
                    className={validationErrors.description ? "border-destructive" : ""}
                  />
                  <FormError message={validationErrors.description} />
                </div>

                {/* Project Type */}
                <div className="space-y-2">
                  <Label htmlFor="type">Tipo de Proyecto (Opcional)</Label>
                  <Select
                    value={formData.type || "unset"}
                    onValueChange={(value) =>
                      setFormData({
                        ...formData,
                        type: value === "unset" ? null : value as "INTERNAL" | "IMPLEMENTATION",
                        // Clear dates if switching away from IMPLEMENTATION
                        startDate: value === "IMPLEMENTATION" ? formData.startDate : null,
                        endDate: value === "IMPLEMENTATION" ? formData.endDate : null
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar tipo..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unset">No establecer ahora</SelectItem>
                      <SelectItem value="INTERNAL">Interno</SelectItem>
                      <SelectItem value="IMPLEMENTATION">Implementación</SelectItem>
                    </SelectContent>
                  </Select>
                  {formData.type === "IMPLEMENTATION" && (formData.startDate || formData.endDate) && (
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      Cambiar el tipo borrará las fechas ingresadas.
                    </p>
                  )}
                  <div className="flex items-start gap-2 text-xs bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-md p-3">
                    <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0 text-amber-600 dark:text-amber-500" />
                    <p className="text-amber-900 dark:text-amber-300">
                      Si no se establece ahora, un administrador deberá configurarlo más tarde antes de poder publicar el proyecto.
                    </p>
                  </div>
                </div>

                {/* Conditional Date Fields for IMPLEMENTATION projects */}
                {formData.type === "IMPLEMENTATION" && (
                  <>
                    <div className="space-y-2">
                      <Label>Fecha de Inicio (Opcional)</Label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            className={cn(
                              "w-full justify-start text-left font-normal",
                              !formData.startDate && "text-muted-foreground"
                            )}
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {formData.startDate ? (
                              format(formData.startDate, "PPP", { locale: es })
                            ) : (
                              <span>Seleccionar fecha</span>
                            )}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0">
                          <Calendar
                            mode="single"
                            selected={formData.startDate || undefined}
                            onSelect={(date) => {
                              const newData: any = { ...formData, startDate: date || null }
                              // Clear end date if new start date is after it
                              if (date && formData.endDate && date > formData.endDate) {
                                newData.endDate = null
                              }
                              setFormData(newData)
                            }}
                            locale={es}
                          />
                        </PopoverContent>
                      </Popover>
                    </div>

                    <div className="space-y-2">
                      <Label>Fecha de Fin (Opcional)</Label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            className={cn(
                              "w-full justify-start text-left font-normal",
                              !formData.endDate && "text-muted-foreground"
                            )}
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {formData.endDate ? (
                              format(formData.endDate, "PPP", { locale: es })
                            ) : (
                              <span>Seleccionar fecha</span>
                            )}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0">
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

                    <div className="flex items-start gap-2 text-xs bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-md p-3">
                      <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0 text-blue-600 dark:text-blue-500" />
                      <p className="text-blue-900 dark:text-blue-300">
                        <strong className="font-semibold">Proyectos de Implementación:</strong> Requieren fechas configuradas antes de poder publicarse. Las fechas se bloquean al publicar el proyecto.
                      </p>
                    </div>
                  </>
                )}
              </div>
              <DialogFooter className="pt-4 border-t flex-shrink-0 mt-4">
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creando...
                    </>
                  ) : (
                    "Crear Proyecto"
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {error && (
        <div className="text-center py-12">
          <p className="text-destructive mb-4">{error}</p>
          <Button onClick={fetchProjects}>Reintentar</Button>
        </div>
      )}

      {!error && isLoading && <LoadingSpinner message="Cargando proyectos..." />}

      {!error && !isLoading && projects.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No hay proyectos"
          description="Crea tu primer proyecto para comenzar a registrar actividades y generar reportes. Los proyectos están vinculados a clientes."
          action={{
            label: "Agregar Proyecto",
            onClick: () => setIsDialogOpen(true),
          }}
        />
      ) : (
        !error &&
        !isLoading && (
          <>
            {/* Dashboard Stats */}
            {stats && <ProjectsDashboardStats stats={stats} />}

            {/* Controls Bar */}
            <div className="flex flex-col sm:flex-row gap-4">
              {/* Search */}
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar proyectos..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>

              {/* Client Filter */}
              <Select value={clientFilter} onValueChange={setClientFilter}>
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue placeholder="Filtrar por cliente" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Todos los clientes</SelectItem>
                  {clients.map((client) => (
                    <SelectItem key={client.id} value={client.id}>
                      {client.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Sort Dropdown */}
              <Select
                value={`${sortBy}-${sortOrder}`}
                onValueChange={(value) => {
                  const [sort, order] = value.split("-")
                  setSortBy(sort as typeof sortBy)
                  setSortOrder(order as typeof sortOrder)
                }}
              >
                <SelectTrigger className="w-full sm:w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="name-asc">Nombre (A-Z)</SelectItem>
                  <SelectItem value="name-desc">Nombre (Z-A)</SelectItem>
                  <SelectItem value="recent-desc">Más reciente</SelectItem>
                  <SelectItem value="recent-asc">Más antiguo</SelectItem>
                  <SelectItem value="completion-desc">
                    Mayor completitud
                  </SelectItem>
                  <SelectItem value="completion-asc">
                    Menor completitud
                  </SelectItem>
                  <SelectItem value="tasks-desc">Más tareas</SelectItem>
                  <SelectItem value="tasks-asc">Menos tareas</SelectItem>
                </SelectContent>
              </Select>

              {/* Group Toggle Button */}
              <Button
                variant="outline"
                size="default"
                onClick={() => setIsGrouped(!isGrouped)}
                className="w-full sm:w-auto"
              >
                {isGrouped ? (
                  <>
                    <Grid3x3 className="h-4 w-4 mr-2" />
                    Mostrar todo
                  </>
                ) : (
                  <>
                    <Layers className="h-4 w-4 mr-2" />
                    Agrupar por cliente
                  </>
                )}
              </Button>
            </div>

            {/* Projects Display */}
            {sortedProjects.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-muted-foreground">
                  No se encontraron proyectos que coincidan con los filtros
                </p>
              </div>
            ) : isGrouped ? (
              <ProjectsGroupedByClient
                projects={sortedProjects}
                onDelete={handleDeleteClick}
                canDelete={canDelete}
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {sortedProjects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    onDelete={handleDeleteClick}
                    canDelete={canDelete}
                  />
                ))}
              </div>
            )}
          </>
        )
      )}

      <Dialog open={isDownloadDialogOpen} onOpenChange={setIsDownloadDialogOpen}>
        <DialogContent>
          <form onSubmit={handleDownloadReports}>
            <DialogHeader>
              <DialogTitle>Descargar Reportes por Período</DialogTitle>
              <DialogDescription>
                Descargar todos los reportes publicados de {selectedProject?.name} para un período específico
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Mes</Label>
                  <Select
                    value={downloadForm.month.toString()}
                    onValueChange={(value) => setDownloadForm({ ...downloadForm, month: parseInt(value) })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"].map((m, i) => (
                        <SelectItem key={i} value={(i + 1).toString()}>{m}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Año</Label>
                  <Input
                    type="number"
                    value={downloadForm.year}
                    onChange={(e) => setDownloadForm({ ...downloadForm, year: parseInt(e.target.value) })}
                    min={2020}
                    max={new Date().getFullYear()}
                    required
                  />
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                Esto descargará todos los reportes publicados de todos los consultores para este proyecto y período como un archivo ZIP.
              </p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsDownloadDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">
                <Download className="h-4 w-4 mr-2" />
                Descargar ZIP
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar Proyecto</DialogTitle>
            <DialogDescription>
              Esta acción eliminará permanentemente este proyecto y todos sus datos asociados.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            {selectedProject && (
              <>
                <Alert variant="warning">
                  <strong>Advertencia:</strong> Se eliminarán los siguientes datos:
                  <ul className="list-disc ml-5 mt-2">
                    <li>{selectedProject._count.monthlyReports} reporte{selectedProject._count.monthlyReports !== 1 ? 's' : ''} mensual{selectedProject._count.monthlyReports !== 1 ? 'es' : ''}</li>
                    <li>Todas las actividades registradas en esos reportes</li>
                    <li>Historial completo del proyecto</li>
                  </ul>
                </Alert>
                <div className="mt-4 space-y-2">
                  <p className="text-sm"><strong>Proyecto:</strong> {selectedProject.name}</p>
                  <p className="text-sm"><strong>Cliente:</strong> {selectedProject.client.name}</p>
                  {selectedProject.description && (
                    <p className="text-sm"><strong>Descripción:</strong> {selectedProject.description}</p>
                  )}
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" variant="destructive" onClick={handleDelete}>
              Eliminar Permanentemente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  )
}
