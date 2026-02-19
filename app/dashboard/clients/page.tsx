"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Breadcrumb } from "@/components/breadcrumb"
import { sileo } from "sileo"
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
import { Checkbox } from "@/components/ui/checkbox"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Plus, Pencil, Trash2, Building2, User, Loader2 } from "lucide-react"
import Link from "next/link"
import { LoadingSpinner } from "@/components/loading-spinner"
import { FormError } from "@/components/form-error"
import { Badge } from "@/components/ui/badge"
import { Alert } from "@/components/ui/alert"
import { Pagination } from "@/components/pagination"
import { SortableTableHead } from "@/components/sortable-table-head"
import { EmptyState } from "@/components/empty-state"
import { Card } from "@/components/ui/card"

type Client = {
  id: string
  name: string
  type: string
  contacts: any[]
  projects: any[]
  _count: {
    projects: number
    monthlyReports: number
  }
}

export default function ClientsPage() {
  const router = useRouter()
  const [clients, setClients] = useState<Client[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [isBulkDeleteDialogOpen, setIsBulkDeleteDialogOpen] = useState(false)
  const [selectedClient, setSelectedClient] = useState<Client | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [searchTerm, setSearchTerm] = useState("")
  const [typeFilter, setTypeFilter] = useState<string>("ALL")
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(20)
  const [sortField, setSortField] = useState<string | null>(null)
  const [sortDirection, setSortDirection] = useState<"asc" | "desc" | null>(null)
  const [formData, setFormData] = useState<{
    name: string
    type: string
    email: string | null
    phone: string | null
  }>({
    name: "",
    type: "INDIVIDUAL",
    email: null,
    phone: null,
  })
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({})

  const validateEmail = (email: string) => {
    if (!email) return ""
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    return emailRegex.test(email) ? "" : "Formato de email inválido"
  }

  const fetchClients = async () => {
    setIsLoading(true)
    setError(null)
    try {
      const response = await fetch("/api/clients")
      if (!response.ok) {
        throw new Error("Failed to load clients")
      }
      const data = await response.json()
      setClients(data)
    } catch (error) {
      console.error("Error fetching clients:", error)
      setError("Error al cargar los clientes. Por favor, intenta de nuevo.")
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchClients()
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const response = await fetch("/api/clients", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      })

      if (response.ok) {
        const client = await response.json()
        setIsDialogOpen(false)
        setFormData({ name: "", type: "INDIVIDUAL", email: "", phone: "" })
        setValidationErrors({})

        sileo.success({ title: "¡Cliente creado exitosamente!" })

        // If company, redirect to detail page to add contacts
        if (client.type === "COMPANY") {
          sileo.info({ title: "Por favor agrega al menos un contacto para esta empresa" })
          router.push(`/dashboard/clients/${client.id}`)
        } else {
          fetchClients()
        }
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

        sileo.error({ title: error.error || "Error al crear el cliente" })
      }
    } catch (error) {
      console.error("Error creating client:", error)
      sileo.error({ title: "Ocurrió un error al crear el cliente" })
    } finally {
      setIsSubmitting(false)
    }
  }

  const openDeleteDialog = (client: Client) => {
    setSelectedClient(client)
    setIsDeleteDialogOpen(true)
  }

  const handleDelete = async () => {
    if (!selectedClient) return

    try {
      const response = await fetch(`/api/clients/${selectedClient.id}`, {
        method: "DELETE",
      })

      if (response.ok) {
        setIsDeleteDialogOpen(false)
        setSelectedClient(null)
        sileo.success({ title: "Cliente eliminado exitosamente" })
        fetchClients()
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al eliminar el cliente" })
      }
    } catch (error) {
      console.error("Error deleting client:", error)
      sileo.error({ title: "Ocurrió un error al eliminar el cliente" })
    }
  }

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return

    try {
      const deletePromises = Array.from(selectedIds).map(id =>
        fetch(`/api/clients/${id}`, { method: "DELETE" })
      )

      const results = await Promise.all(deletePromises)
      const successCount = results.filter(r => r.ok).length
      const failCount = results.length - successCount

      setIsBulkDeleteDialogOpen(false)
      setSelectedIds(new Set())

      if (failCount === 0) {
        sileo.success({ title: `${successCount} cliente${successCount !== 1 ? 's' : ''} eliminado${successCount !== 1 ? 's' : ''} exitosamente` })
      } else {
        sileo.warning({ title: `${successCount} eliminado${successCount !== 1 ? 's' : ''}, ${failCount} fallido${failCount !== 1 ? 's' : ''}` })
      }

      fetchClients()
    } catch (error) {
      console.error("Error deleting clients:", error)
      sileo.error({ title: "Ocurrió un error al eliminar los clientes" })
    }
  }

  // Filter clients
  const filteredClients = clients.filter(client => {
    const matchesSearch = client.name.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesType =
      typeFilter === "ALL" ||
      client.type === typeFilter

    return matchesSearch && matchesType
  })

  // Sort clients
  const sortedClients = sortField && sortDirection
    ? [...filteredClients].sort((a, b) => {
        let aVal: any
        let bVal: any

        switch (sortField) {
          case "name":
            aVal = a.name.toLowerCase()
            bVal = b.name.toLowerCase()
            break
          case "type":
            aVal = a.type
            bVal = b.type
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
    : filteredClients

  // Pagination
  const totalPages = Math.ceil(sortedClients.length / itemsPerPage)
  const paginatedClients = sortedClients.slice(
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

  const handleTypeFilterChange = (value: string) => {
    setTypeFilter(value)
    setCurrentPage(1)
  }

  const handleItemsPerPageChange = (value: number) => {
    setItemsPerPage(value)
    setCurrentPage(1)
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Clientes" }]} />
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Clientes</h1>
          <p className="text-muted-foreground mt-2">Administra tus clientes y contactos</p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="w-full sm:w-auto">
              <Plus className="mr-2 h-4 w-4" />
              Agregar Cliente
            </Button>
          </DialogTrigger>
          <DialogContent>
            <form onSubmit={handleSubmit}>
              <DialogHeader>
                <DialogTitle>Crear Nuevo Cliente</DialogTitle>
                <DialogDescription>
                  Agrega un nuevo cliente a tu base de datos
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="type">Tipo *</Label>
                  <Select
                    value={formData.type}
                    onValueChange={(value) => {
                      // Clear email and phone when switching to COMPANY
                      if (value === "COMPANY") {
                        setFormData({ ...formData, type: value, email: null, phone: null })
                      } else {
                        setFormData({ ...formData, type: value })
                      }
                      setValidationErrors({ ...validationErrors, type: "", email: "", phone: "" })
                    }}
                  >
                    <SelectTrigger className={validationErrors.type ? "border-destructive" : ""}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="INDIVIDUAL">Persona Física</SelectItem>
                      <SelectItem value="COMPANY">Empresa</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormError message={validationErrors.type} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="name">
                    {formData.type === "INDIVIDUAL" ? "Nombre Completo *" : "Nombre de la Empresa *"}
                  </Label>
                  <Input
                    id="name"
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
                {formData.type === "INDIVIDUAL" && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="email">Correo Electrónico</Label>
                      <Input
                        id="email"
                        type="email"
                        value={formData.email || ""}
                        onChange={(e) => {
                          const value = e.target.value || null
                          setFormData({ ...formData, email: value })
                          setValidationErrors({
                            ...validationErrors,
                            email: validateEmail(e.target.value)
                          })
                        }}
                        onBlur={() => {
                          setValidationErrors({
                            ...validationErrors,
                            email: validateEmail(formData.email || "")
                          })
                        }}
                        className={validationErrors.email ? "border-destructive" : ""}
                      />
                      <FormError message={validationErrors.email} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="phone">Teléfono</Label>
                      <Input
                        id="phone"
                        value={formData.phone || ""}
                        onChange={(e) => {
                          const value = e.target.value || null
                          setFormData({ ...formData, phone: value })
                          setValidationErrors({ ...validationErrors, phone: "" })
                        }}
                        className={validationErrors.phone ? "border-destructive" : ""}
                      />
                      <FormError message={validationErrors.phone} />
                    </div>
                  </>
                )}
              </div>
              <DialogFooter>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creando...
                    </>
                  ) : (
                    "Crear Cliente"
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
          <Button onClick={fetchClients}>Reintentar</Button>
        </div>
      )}

      {!error && isLoading && <LoadingSpinner message="Cargando clientes..." />}

      {!error && !isLoading && clients.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No hay clientes"
          description="Comienza creando tu primer cliente. Los clientes pueden ser empresas o personas físicas a las que brindas servicios."
          action={{
            label: "Agregar Cliente",
            onClick: () => setIsDialogOpen(true)
          }}
        />
      ) : !error && !isLoading && (
        <>
          {/* Search and Filter UI */}
          <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
            <Input
              placeholder="Buscar por nombre..."
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full sm:max-w-sm"
            />
            <Select value={typeFilter} onValueChange={handleTypeFilterChange}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="Filtrar por tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Todos</SelectItem>
                <SelectItem value="INDIVIDUAL">Persona Física</SelectItem>
                <SelectItem value="COMPANY">Empresa</SelectItem>
              </SelectContent>
            </Select>
            {(searchTerm || typeFilter !== "ALL") && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  handleSearchChange("")
                  handleTypeFilterChange("ALL")
                }}
                className="w-full sm:w-auto"
              >
                Limpiar filtros
              </Button>
            )}
          </div>

          {/* Bulk Actions Bar */}
          {selectedIds.size > 0 && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 p-4 bg-accent rounded-md border">
              <span className="text-sm font-medium text-center sm:text-left">{selectedIds.size} seleccionado{selectedIds.size !== 1 ? 's' : ''}</span>
              <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setIsBulkDeleteDialogOpen(true)}
                  className="w-full sm:w-auto"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Eliminar seleccionados
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedIds(new Set())}
                  className="w-full sm:w-auto"
                >
                  Cancelar
                </Button>
              </div>
            </div>
          )}

          {/* Desktop Table View */}
          <div className="hidden md:block bg-card rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox
                      checked={paginatedClients.length > 0 && paginatedClients.every(c => selectedIds.has(c.id))}
                      onChange={(e) => {
                        const newSet = new Set(selectedIds)
                        if (e.target.checked) {
                          paginatedClients.forEach(c => newSet.add(c.id))
                        } else {
                          paginatedClients.forEach(c => newSet.delete(c.id))
                        }
                        setSelectedIds(newSet)
                      }}
                      aria-label="Seleccionar todos"
                    />
                  </TableHead>
                  <SortableTableHead
                    label="Nombre"
                    field="name"
                    currentSortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                  />
                  <SortableTableHead
                    label="Tipo"
                    field="type"
                    currentSortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                  />
                  <TableHead>Contactos</TableHead>
                  <TableHead>Proyectos</TableHead>
                  <TableHead>Reportes</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedClients.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      {filteredClients.length === 0 ? (
                        "No se encontraron clientes que coincidan con los filtros"
                      ) : (
                        "No hay clientes en esta página"
                      )}
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedClients.map((client) => (
                  <TableRow 
                    key={client.id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => router.push(`/dashboard/clients/${client.id}`)}
                  >
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedIds.has(client.id)}
                        onChange={(e) => {
                          const newSet = new Set(selectedIds)
                          if (e.target.checked) {
                            newSet.add(client.id)
                          } else {
                            newSet.delete(client.id)
                          }
                          setSelectedIds(newSet)
                        }}
                        aria-label={`Seleccionar ${client.name}`}
                      />
                    </TableCell>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        {client.type === "COMPANY" ? (
                          <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                        ) : (
                          <User className="h-4 w-4 text-green-600 dark:text-green-400" />
                        )}
                        {client.name}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={client.type === "COMPANY" ? "info" : "success"}>
                        {client.type === "COMPANY" ? "Empresa" : "Persona Física"}
                      </Badge>
                    </TableCell>
                    <TableCell>{client.contacts.length}</TableCell>
                    <TableCell>{client._count.projects}</TableCell>
                    <TableCell>{client._count.monthlyReports}</TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openDeleteDialog(client)}
                          title="Eliminar cliente"
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          {filteredClients.length > 0 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filteredClients.length}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={handleItemsPerPageChange}
            />
          )}
        </div>

          {/* Mobile Card View */}
          <div className="md:hidden space-y-3">
            {paginatedClients.length === 0 ? (
              <Card className="p-6">
                <p className="text-center text-muted-foreground">
                  {filteredClients.length === 0 ? (
                    "No se encontraron clientes que coincidan con los filtros"
                  ) : (
                    "No hay clientes en esta página"
                  )}
                </p>
              </Card>
            ) : (
              paginatedClients.map((client) => (
                <Card
                  key={client.id}
                  className="p-4 cursor-pointer hover:bg-muted/50 active:bg-muted"
                  onClick={() => router.push(`/dashboard/clients/${client.id}`)}
                >
                  <div className="space-y-3">
                    {/* Header with checkbox and name */}
                    <div className="flex items-start gap-3">
                      <div onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={selectedIds.has(client.id)}
                          onChange={(e) => {
                            const newSet = new Set(selectedIds)
                            if (e.target.checked) {
                              newSet.add(client.id)
                            } else {
                              newSet.delete(client.id)
                            }
                            setSelectedIds(newSet)
                          }}
                          aria-label={`Seleccionar ${client.name}`}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          {client.type === "COMPANY" ? (
                            <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
                          ) : (
                            <User className="h-4 w-4 text-green-600 dark:text-green-400 flex-shrink-0" />
                          )}
                          <h3 className="font-semibold text-base truncate">{client.name}</h3>
                        </div>
                        <Badge variant={client.type === "COMPANY" ? "info" : "success"} className="text-xs">
                          {client.type === "COMPANY" ? "Empresa" : "Persona Física"}
                        </Badge>
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-3 gap-2 text-center pt-2 border-t">
                      <div>
                        <p className="text-xs text-muted-foreground">Contactos</p>
                        <p className="text-sm font-semibold">{client.contacts.length}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Proyectos</p>
                        <p className="text-sm font-semibold">{client._count.projects}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Reportes</p>
                        <p className="text-sm font-semibold">{client._count.monthlyReports}</p>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-end gap-2 pt-2 border-t">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation()
                          openDeleteDialog(client)
                        }}
                        title="Eliminar cliente"
                        className="w-full sm:w-auto"
                      >
                        <Trash2 className="h-4 w-4 text-destructive mr-2" />
                        Eliminar
                      </Button>
                    </div>
                  </div>
                </Card>
              ))
            )}
          </div>

          {/* Mobile Pagination */}
          <div className="md:hidden">
            {filteredClients.length > 0 && (
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={filteredClients.length}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={handleItemsPerPageChange}
              />
            )}
          </div>
        </>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar Cliente</DialogTitle>
            <DialogDescription>
              Esta acción eliminará permanentemente este cliente y todos sus datos asociados.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            {selectedClient && (
              <>
                <Alert variant="warning">
                  <strong>Advertencia:</strong> Se eliminarán los siguientes datos:
                  <ul className="list-disc ml-5 mt-2">
                    <li>{selectedClient.contacts.length} contacto{selectedClient.contacts.length !== 1 ? 's' : ''}</li>
                    <li>{selectedClient._count.projects} proyecto{selectedClient._count.projects !== 1 ? 's' : ''}</li>
                    <li>{selectedClient._count.monthlyReports} reporte{selectedClient._count.monthlyReports !== 1 ? 's' : ''} mensual{selectedClient._count.monthlyReports !== 1 ? 'es' : ''}</li>
                    <li>Todas las actividades asociadas a los reportes</li>
                  </ul>
                </Alert>
                <div className="mt-4 space-y-2">
                  <p className="text-sm"><strong>Cliente:</strong> {selectedClient.name}</p>
                  <p className="text-sm"><strong>Tipo:</strong> {selectedClient.type === "COMPANY" ? "Empresa" : "Persona Física"}</p>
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
            <DialogTitle>Eliminar Múltiples Clientes</DialogTitle>
            <DialogDescription>
              Esta acción eliminará permanentemente {selectedIds.size} cliente{selectedIds.size !== 1 ? 's' : ''} y todos sus datos asociados.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Alert variant="warning">
              <strong>Advertencia:</strong> Esta acción no se puede deshacer. Se eliminarán:
              <ul className="list-disc ml-5 mt-2">
                <li>{selectedIds.size} cliente{selectedIds.size !== 1 ? 's' : ''}</li>
                <li>Todos los contactos asociados</li>
                <li>Todos los proyectos de estos clientes</li>
                <li>Todos los reportes mensuales</li>
                <li>Todas las actividades registradas</li>
              </ul>
            </Alert>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsBulkDeleteDialogOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" variant="destructive" onClick={handleBulkDelete}>
              Eliminar {selectedIds.size} Cliente{selectedIds.size !== 1 ? 's' : ''}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
