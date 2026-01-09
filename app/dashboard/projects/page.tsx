"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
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
import { Checkbox } from "@/components/ui/checkbox"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Plus, Trash2, Building2, Download, Loader2, FolderOpen, FileText } from "lucide-react"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import { LoadingSpinner } from "@/components/loading-spinner"
import { FormError } from "@/components/form-error"
import { Pagination } from "@/components/pagination"
import { Alert } from "@/components/ui/alert"
import { SortableTableHead } from "@/components/sortable-table-head"
import { EmptyState } from "@/components/empty-state"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"

type Project = {
  id: string
  name: string
  description?: string | null
  client: {
    id: string
    name: string
    type: string
  }
  _count: {
    monthlyReports: number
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
  const { data: session } = useSession()
  const [projects, setProjects] = useState<Project[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isDownloadDialogOpen, setIsDownloadDialogOpen] = useState(false)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [isBulkDeleteDialogOpen, setIsBulkDeleteDialogOpen] = useState(false)
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [searchTerm, setSearchTerm] = useState("")
  const [clientFilter, setClientFilter] = useState<string>("ALL")
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(20)
  const [sortField, setSortField] = useState<string | null>(null)
  const [sortDirection, setSortDirection] = useState<"asc" | "desc" | null>(null)
  const [formData, setFormData] = useState({
    clientId: "",
    name: "",
    description: "",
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

  useEffect(() => {
    fetchProjects()
    fetchClients()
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
        body: JSON.stringify(formData),
      })

      if (response.ok) {
        setIsDialogOpen(false)
        setFormData({ clientId: "", name: "", description: "" })
        setValidationErrors({})
        toast.success("¡Proyecto creado exitosamente!")
        fetchProjects()
      } else {
        const error = await response.json()

        // Check if it's a validation error
        if (error.details) {
          const errors: Record<string, string> = {}
          error.details.forEach((detail: any) => {
            errors[detail.path.join(".")] = detail.message
          })
          setValidationErrors(errors)
          toast.error("Por favor, corrige los errores en el formulario")
          return
        }

        toast.error(error.error || "Error al crear el proyecto")
      }
    } catch (error) {
      console.error("Error creating project:", error)
      toast.error("Ocurrió un error al crear el proyecto")
    } finally {
      setIsSubmitting(false)
    }
  }

  const openDeleteDialog = (project: Project) => {
    setSelectedProject(project)
    setIsDeleteDialogOpen(true)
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
        toast.success("Proyecto eliminado exitosamente")
        fetchProjects()
      } else {
        const error = await response.json()
        toast.error(error.error || "Error al eliminar el proyecto")
      }
    } catch (error) {
      console.error("Error deleting project:", error)
      toast.error("Ocurrió un error al eliminar el proyecto")
    }
  }

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return

    try {
      const deletePromises = Array.from(selectedIds).map(id =>
        fetch(`/api/projects/${id}`, { method: "DELETE" })
      )

      const results = await Promise.all(deletePromises)
      const successCount = results.filter(r => r.ok).length
      const failCount = results.length - successCount

      setIsBulkDeleteDialogOpen(false)
      setSelectedIds(new Set())

      if (failCount === 0) {
        toast.success(`${successCount} proyecto${successCount !== 1 ? 's' : ''} eliminado${successCount !== 1 ? 's' : ''} exitosamente`)
      } else {
        toast.warning(`${successCount} eliminado${successCount !== 1 ? 's' : ''}, ${failCount} fallido${failCount !== 1 ? 's' : ''}`)
      }

      fetchProjects()
    } catch (error) {
      console.error("Error deleting projects:", error)
      toast.error("Ocurrió un error al eliminar los proyectos")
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
        toast.success("¡Reportes descargados exitosamente!")
        setIsDownloadDialogOpen(false)
      } else {
        const error = await response.json()
        toast.error(error.error || "Error al descargar los reportes")
      }
    } catch (error) {
      console.error("Error downloading reports:", error)
      toast.error("Ocurrió un error al descargar los reportes")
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

  const canDownloadBulk = session?.user?.role === "ADMIN" || session?.user?.role === "SUPERVISOR"

  // Filter projects
  const filteredProjects = projects.filter(project => {
    const matchesSearch = project.name.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesClient =
      clientFilter === "ALL" ||
      project.client.id === clientFilter

    return matchesSearch && matchesClient
  })

  // Sort projects
  const sortedProjects = sortField && sortDirection
    ? [...filteredProjects].sort((a, b) => {
        let aVal: any
        let bVal: any

        switch (sortField) {
          case "name":
            aVal = a.name.toLowerCase()
            bVal = b.name.toLowerCase()
            break
          case "client":
            aVal = a.client.name.toLowerCase()
            bVal = b.client.name.toLowerCase()
            break
          default:
            return 0
        }

        if (sortDirection === "asc") {
          return aVal > bVal ? 1 : aVal < bVal ? -1 : 0
        } else {
          return aVal < bVal ? 1 : aVal > bVal ? -1 : 0
        }
      })
    : filteredProjects

  // Pagination
  const totalPages = Math.ceil(sortedProjects.length / itemsPerPage)
  const paginatedProjects = sortedProjects.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  )

  // Handle sorting
  const handleSort = (field: string) => {
    if (sortField === field) {
      if (sortDirection === "asc") {
        setSortDirection("desc")
      } else if (sortDirection === "desc") {
        setSortField(null)
        setSortDirection(null)
      }
    } else {
      setSortField(field)
      setSortDirection("asc")
    }
  }

  // Reset to page 1 when filters change
  const handleSearchChange = (value: string) => {
    setSearchTerm(value)
    setCurrentPage(1)
  }

  const handleClientFilterChange = (value: string) => {
    setClientFilter(value)
    setCurrentPage(1)
  }

  const handleItemsPerPageChange = (value: number) => {
    setItemsPerPage(value)
    setCurrentPage(1)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Proyectos</h1>
          <p className="text-muted-foreground mt-2">Administrar proyectos de clientes</p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="w-full sm:w-auto">
              <Plus className="mr-2 h-4 w-4" />
              Agregar Proyecto
            </Button>
          </DialogTrigger>
          <DialogContent>
            <form onSubmit={handleSubmit}>
              <DialogHeader>
                <DialogTitle>Crear Nuevo Proyecto</DialogTitle>
                <DialogDescription>
                  Agregar un nuevo proyecto para un cliente
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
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
                      setValidationErrors({ ...validationErrors, name: "" })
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
              </div>
              <DialogFooter>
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
            onClick: () => setIsDialogOpen(true)
          }}
        />
      ) : !error && !isLoading && (
        <>
          {/* Search and Filter UI */}
          <div className="flex gap-4">
            <Input
              placeholder="Buscar por nombre del proyecto..."
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="max-w-sm"
            />
            <Select value={clientFilter} onValueChange={handleClientFilterChange}>
              <SelectTrigger className="w-[240px]">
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
            {(searchTerm || clientFilter !== "ALL") && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  handleSearchChange("")
                  handleClientFilterChange("ALL")
                }}
              >
                Limpiar filtros
              </Button>
            )}
          </div>

          {/* Bulk Actions Bar */}
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-4 p-4 bg-accent rounded-md border">
              <span className="text-sm font-medium">{selectedIds.size} seleccionado{selectedIds.size !== 1 ? 's' : ''}</span>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setIsBulkDeleteDialogOpen(true)}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Eliminar seleccionados
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedIds(new Set())}
              >
                Cancelar
              </Button>
            </div>
          )}

          {/* Desktop Table View */}
          <div className="hidden md:block bg-card rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox
                      checked={paginatedProjects.length > 0 && paginatedProjects.every(p => selectedIds.has(p.id))}
                      onChange={(e) => {
                        const newSet = new Set(selectedIds)
                        if (e.target.checked) {
                          paginatedProjects.forEach(p => newSet.add(p.id))
                        } else {
                          paginatedProjects.forEach(p => newSet.delete(p.id))
                        }
                        setSelectedIds(newSet)
                      }}
                      aria-label="Seleccionar todos"
                    />
                  </TableHead>
                  <SortableTableHead
                    label="Nombre del Proyecto"
                    field="name"
                    currentSortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                  />
                  <SortableTableHead
                    label="Cliente"
                    field="client"
                    currentSortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                  />
                  <TableHead>Descripción</TableHead>
                  <TableHead>Reportes</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedProjects.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      {filteredProjects.length === 0 ? (
                        "No se encontraron proyectos que coincidan con los filtros"
                      ) : (
                        "No hay proyectos en esta página"
                      )}
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedProjects.map((project) => (
                  <TableRow
                    key={project.id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => router.push(`/dashboard/projects/${project.id}`)}
                  >
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedIds.has(project.id)}
                        onChange={(e) => {
                          const newSet = new Set(selectedIds)
                          if (e.target.checked) {
                            newSet.add(project.id)
                          } else {
                            newSet.delete(project.id)
                          }
                          setSelectedIds(newSet)
                        }}
                        aria-label={`Seleccionar ${project.name}`}
                      />
                    </TableCell>
                    <TableCell className="font-medium">{project.name}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                        {project.client.name}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-md truncate">
                      {project.description || "-"}
                    </TableCell>
                    <TableCell>{project._count.monthlyReports}</TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-2">
                        {canDownloadBulk && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openDownloadDialog(project)}
                            title="Descargar todos los reportes de un período"
                          >
                            <Download className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openDeleteDialog(project)}
                          title="Eliminar proyecto"
                        >
                          <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          {filteredProjects.length > 0 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filteredProjects.length}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={handleItemsPerPageChange}
            />
          )}
        </div>

          {/* Mobile Card View */}
          <div className="md:hidden space-y-3">
            {paginatedProjects.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                {filteredProjects.length === 0 ? (
                  "No se encontraron proyectos que coincidan con los filtros"
                ) : (
                  "No hay proyectos en esta página"
                )}
              </div>
            ) : (
              paginatedProjects.map((project) => (
                <Card
                  key={project.id}
                  className="p-4 cursor-pointer hover:bg-muted/50 active:bg-muted"
                  onClick={() => router.push(`/dashboard/projects/${project.id}`)}
                >
                  <div className="space-y-3">
                    {/* Header with name and checkbox */}
                    <div className="flex items-start gap-3">
                      <div onClick={(e) => e.stopPropagation()} className="pt-1">
                        <Checkbox
                          checked={selectedIds.has(project.id)}
                          onChange={(e) => {
                            const newSet = new Set(selectedIds)
                            if (e.target.checked) {
                              newSet.add(project.id)
                            } else {
                              newSet.delete(project.id)
                            }
                            setSelectedIds(newSet)
                          }}
                          aria-label={`Seleccionar ${project.name}`}
                        />
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold text-base">{project.name}</h3>
                        <div className="flex items-center gap-2 mt-1">
                          <Building2 className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                          <span className="text-sm text-muted-foreground">{project.client.name}</span>
                        </div>
                      </div>
                      <Badge variant="info" className="text-xs">
                        {project._count.monthlyReports} {project._count.monthlyReports === 1 ? 'reporte' : 'reportes'}
                      </Badge>
                    </div>

                    {/* Description */}
                    {project.description && (
                      <p className="text-sm text-muted-foreground line-clamp-2">
                        {project.description}
                      </p>
                    )}

                    {/* Actions */}
                    <div className="flex items-center justify-end gap-2 pt-2 border-t" onClick={(e) => e.stopPropagation()}>
                      {canDownloadBulk && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openDownloadDialog(project)}
                          className="h-8"
                        >
                          <Download className="h-4 w-4 mr-1 text-blue-600 dark:text-blue-400" />
                          <span className="text-xs">Descargar</span>
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openDeleteDialog(project)}
                        className="h-8"
                      >
                        <Trash2 className="h-4 w-4 mr-1 text-red-600 dark:text-red-400" />
                        <span className="text-xs">Eliminar</span>
                      </Button>
                    </div>
                  </div>
                </Card>
              ))
            )}
            {filteredProjects.length > 0 && (
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={filteredProjects.length}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={handleItemsPerPageChange}
              />
            )}
          </div>
        </>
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

      {/* Bulk Delete Confirmation Dialog */}
      <Dialog open={isBulkDeleteDialogOpen} onOpenChange={setIsBulkDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar Múltiples Proyectos</DialogTitle>
            <DialogDescription>
              Esta acción eliminará permanentemente {selectedIds.size} proyecto{selectedIds.size !== 1 ? 's' : ''} y todos sus datos asociados.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Alert variant="warning">
              <strong>Advertencia:</strong> Esta acción no se puede deshacer. Se eliminarán:
              <ul className="list-disc ml-5 mt-2">
                <li>{selectedIds.size} proyecto{selectedIds.size !== 1 ? 's' : ''}</li>
                <li>Todos los reportes mensuales de estos proyectos</li>
                <li>Todas las actividades registradas en esos reportes</li>
                <li>Historial completo de estos proyectos</li>
              </ul>
            </Alert>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsBulkDeleteDialogOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" variant="destructive" onClick={handleBulkDelete}>
              Eliminar {selectedIds.size} Proyecto{selectedIds.size !== 1 ? 's' : ''}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
