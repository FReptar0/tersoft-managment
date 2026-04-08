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
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Filter, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"

export interface AdvancedFilters {
  startMonth?: number
  startYear?: number
  endMonth?: number
  endYear?: number
  status: string
  consultantIds?: string[]
  clientIds?: string[]
  projectIds?: string[]
}

interface AdvancedFilterDialogProps {
  filters: AdvancedFilters
  onFiltersChange: (filters: AdvancedFilters) => void
  onClearFilters: () => void
}

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
]

const CURRENT_YEAR = new Date().getFullYear()
const YEARS = Array.from({ length: 10 }, (_, i) => CURRENT_YEAR - i)

type Consultant = { id: string; name: string }
type Client = { id: string; name: string }
type Project = { id: string; name: string; clientName: string }

export function AdvancedFilterDialog({ filters, onFiltersChange, onClearFilters }: AdvancedFilterDialogProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [localFilters, setLocalFilters] = useState<AdvancedFilters>(filters)
  const [consultants, setConsultants] = useState<Consultant[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    setLocalFilters(filters)
  }, [filters])

  // Fetch consultants and clients when dialog opens
  useEffect(() => {
    if (isOpen && consultants.length === 0) {
      setIsLoading(true)
      Promise.all([
        fetch("/api/users?role=CONSULTANT").then(r => r.json()),
        fetch("/api/clients").then(r => r.json()),
        fetch("/api/projects").then(r => r.json())
      ])
        .then(([consultantsData, clientsData, projectsData]) => {
          setConsultants(consultantsData)
          setClients(clientsData)
          const mappedProjects = (Array.isArray(projectsData) ? projectsData : []).map(
            (p: any) => ({ id: p.id, name: p.name, clientName: p.client?.name || "" })
          )
          setProjects(mappedProjects)
        })
        .catch(error => {
          console.error("Error fetching filter options:", error)
        })
        .finally(() => {
          setIsLoading(false)
        })
    }
  }, [isOpen])

  const handleApply = () => {
    onFiltersChange(localFilters)
    setIsOpen(false)
  }

  const handleClear = () => {
    const clearedFilters: AdvancedFilters = {
      status: "ALL"
    }
    setLocalFilters(clearedFilters)
    onClearFilters()
    setIsOpen(false)
  }

  const hasActiveFilters = filters.startMonth || filters.startYear || filters.endMonth || filters.endYear || filters.status !== "ALL" || (filters.consultantIds && filters.consultantIds.length > 0) || (filters.clientIds && filters.clientIds.length > 0) || (filters.projectIds && filters.projectIds.length > 0)

  const getActiveFilterCount = () => {
    let count = 0
    if (filters.startMonth || filters.startYear) count++
    if (filters.endMonth || filters.endYear) count++
    if (filters.status !== "ALL") count++
    if (filters.consultantIds && filters.consultantIds.length > 0) count++
    if (filters.clientIds && filters.clientIds.length > 0) count++
    if (filters.projectIds && filters.projectIds.length > 0) count++
    return count
  }

  const toggleConsultant = (consultantId: string) => {
    const current = localFilters.consultantIds || []
    const updated = current.includes(consultantId)
      ? current.filter(id => id !== consultantId)
      : [...current, consultantId]
    setLocalFilters({ ...localFilters, consultantIds: updated.length > 0 ? updated : undefined })
  }

  const toggleClient = (clientId: string) => {
    const current = localFilters.clientIds || []
    const updated = current.includes(clientId)
      ? current.filter(id => id !== clientId)
      : [...current, clientId]
    setLocalFilters({ ...localFilters, clientIds: updated.length > 0 ? updated : undefined })
  }

  const toggleProject = (projectId: string) => {
    const current = localFilters.projectIds || []
    const updated = current.includes(projectId)
      ? current.filter(id => id !== projectId)
      : [...current, projectId]
    setLocalFilters({ ...localFilters, projectIds: updated.length > 0 ? updated : undefined })
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="relative">
          <Filter className="h-4 w-4 mr-2" />
          Filtros Avanzados
          {hasActiveFilters && (
            <Badge variant="error" className="ml-2 px-1.5 py-0.5 text-xs">
              {getActiveFilterCount()}
            </Badge>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[95vw] max-h-[85vh] overflow-hidden sm:max-w-[700px] md:max-w-[900px]">
        <DialogHeader>
          <DialogTitle>Filtros Avanzados</DialogTitle>
          <DialogDescription>
            Filtra reportes por rango de fechas y estado
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[calc(85vh-11rem)] pr-4">
          <div className="grid gap-6 py-4 md:grid-cols-2">
          {/* Date Range - Start */}
            <div className="space-y-3">
            <Label className="text-base font-semibold">Fecha desde</Label>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm text-muted-foreground">Mes</Label>
                <Select
                  value={localFilters.startMonth?.toString() || "0"}
                  onValueChange={(value) => setLocalFilters({ ...localFilters, startMonth: value === "0" ? undefined : parseInt(value) })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Cualquier mes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Cualquier mes</SelectItem>
                    {MONTHS.map((month, index) => (
                      <SelectItem key={index} value={(index + 1).toString()}>
                        {month}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-sm text-muted-foreground">Año</Label>
                <Select
                  value={localFilters.startYear?.toString() || "0"}
                  onValueChange={(value) => setLocalFilters({ ...localFilters, startYear: value === "0" ? undefined : parseInt(value) })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Cualquier año" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Cualquier año</SelectItem>
                    {YEARS.map((year) => (
                      <SelectItem key={year} value={year.toString()}>
                        {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            </div>

          {/* Date Range - End */}
            <div className="space-y-3">
            <Label className="text-base font-semibold">Fecha hasta</Label>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm text-muted-foreground">Mes</Label>
                <Select
                  value={localFilters.endMonth?.toString() || "0"}
                  onValueChange={(value) => setLocalFilters({ ...localFilters, endMonth: value === "0" ? undefined : parseInt(value) })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Cualquier mes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Cualquier mes</SelectItem>
                    {MONTHS.map((month, index) => (
                      <SelectItem key={index} value={(index + 1).toString()}>
                        {month}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-sm text-muted-foreground">Año</Label>
                <Select
                  value={localFilters.endYear?.toString() || "0"}
                  onValueChange={(value) => setLocalFilters({ ...localFilters, endYear: value === "0" ? undefined : parseInt(value) })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Cualquier año" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Cualquier año</SelectItem>
                    {YEARS.map((year) => (
                      <SelectItem key={year} value={year.toString()}>
                        {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            </div>

          {/* Status Filter */}
            <div className="space-y-3 md:col-span-2">
            <Label className="text-base font-semibold">Estado</Label>
            <Select
              value={localFilters.status}
              onValueChange={(value) => setLocalFilters({ ...localFilters, status: value })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Todos</SelectItem>
                <SelectItem value="PUBLISHED">Publicados</SelectItem>
                <SelectItem value="DRAFT">Borradores</SelectItem>
              </SelectContent>
            </Select>
            </div>

          {/* Consultant Multi-select */}
            <div className="space-y-3 border-t pt-4">
            <div className="flex items-center justify-between">
              <Label className="text-base font-semibold">Consultores</Label>
              {localFilters.consultantIds && localFilters.consultantIds.length > 0 && (
                <Badge variant="info" className="text-xs">
                  {localFilters.consultantIds.length} seleccionado{localFilters.consultantIds.length > 1 ? 's' : ''}
                </Badge>
              )}
            </div>
            <ScrollArea className="h-[120px] rounded-md border p-3">
              {isLoading ? (
                <p className="text-sm text-muted-foreground">Cargando consultores...</p>
              ) : consultants.length === 0 ? (
                <p className="text-sm text-muted-foreground">No hay consultores disponibles</p>
              ) : (
                <div className="space-y-2">
                  {consultants.map((consultant) => (
                    <div key={consultant.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`consultant-${consultant.id}`}
                        checked={localFilters.consultantIds?.includes(consultant.id)}
                        onChange={() => toggleConsultant(consultant.id)}
                      />
                      <label
                        htmlFor={`consultant-${consultant.id}`}
                        className="text-sm font-normal cursor-pointer flex-1"
                      >
                        {consultant.name}
                      </label>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
            </div>

          {/* Client Multi-select */}
            <div className="space-y-3 border-t pt-4">
            <div className="flex items-center justify-between">
              <Label className="text-base font-semibold">Clientes</Label>
              {localFilters.clientIds && localFilters.clientIds.length > 0 && (
                <Badge variant="info" className="text-xs">
                  {localFilters.clientIds.length} seleccionado{localFilters.clientIds.length > 1 ? 's' : ''}
                </Badge>
              )}
            </div>
            <ScrollArea className="h-[120px] rounded-md border p-3">
              {isLoading ? (
                <p className="text-sm text-muted-foreground">Cargando clientes...</p>
              ) : clients.length === 0 ? (
                <p className="text-sm text-muted-foreground">No hay clientes disponibles</p>
              ) : (
                <div className="space-y-2">
                  {clients.map((client) => (
                    <div key={client.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`client-${client.id}`}
                        checked={localFilters.clientIds?.includes(client.id)}
                        onChange={() => toggleClient(client.id)}
                      />
                      <label
                        htmlFor={`client-${client.id}`}
                        className="text-sm font-normal cursor-pointer flex-1"
                      >
                        {client.name}
                      </label>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
            </div>

          {/* Project Multi-select */}
            <div className="space-y-3 border-t pt-4 md:col-span-2">
            <div className="flex items-center justify-between">
              <Label className="text-base font-semibold">Proyectos</Label>
              {localFilters.projectIds && localFilters.projectIds.length > 0 && (
                <Badge variant="info" className="text-xs">
                  {localFilters.projectIds.length} seleccionado{localFilters.projectIds.length > 1 ? 's' : ''}
                </Badge>
              )}
            </div>
            <ScrollArea className="h-[150px] rounded-md border p-3">
              {isLoading ? (
                <p className="text-sm text-muted-foreground">Cargando proyectos...</p>
              ) : projects.length === 0 ? (
                <p className="text-sm text-muted-foreground">No hay proyectos disponibles</p>
              ) : (
                <div className="space-y-2">
                  {projects.map((project) => (
                    <div key={project.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`project-${project.id}`}
                        checked={localFilters.projectIds?.includes(project.id)}
                        onChange={() => toggleProject(project.id)}
                      />
                      <label
                        htmlFor={`project-${project.id}`}
                        className="text-sm font-normal cursor-pointer flex-1"
                      >
                        {project.name}
                        {project.clientName && (
                          <span className="text-muted-foreground ml-1">({project.clientName})</span>
                        )}
                      </label>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
            </div>
          </div>
        </ScrollArea>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={handleClear}>
            Limpiar Todo
          </Button>
          <Button onClick={handleApply}>
            Aplicar Filtros
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface ActiveFilterBadgesProps {
  filters: AdvancedFilters
  onRemoveFilter: (filterKey: keyof AdvancedFilters) => void
  consultantNames?: Record<string, string>
  clientNames?: Record<string, string>
}

export function ActiveFilterBadges({ filters, onRemoveFilter, consultantNames = {}, clientNames = {} }: ActiveFilterBadgesProps) {
  const badges: { key: keyof AdvancedFilters; label: string }[] = []

  if (filters.startMonth && filters.startYear) {
    badges.push({ key: "startMonth", label: `Desde: ${MONTHS[filters.startMonth - 1]} ${filters.startYear}` })
  } else if (filters.startMonth) {
    badges.push({ key: "startMonth", label: `Desde mes: ${MONTHS[filters.startMonth - 1]}` })
  } else if (filters.startYear) {
    badges.push({ key: "startYear", label: `Desde año: ${filters.startYear}` })
  }

  if (filters.endMonth && filters.endYear) {
    badges.push({ key: "endMonth", label: `Hasta: ${MONTHS[filters.endMonth - 1]} ${filters.endYear}` })
  } else if (filters.endMonth) {
    badges.push({ key: "endMonth", label: `Hasta mes: ${MONTHS[filters.endMonth - 1]}` })
  } else if (filters.endYear) {
    badges.push({ key: "endYear", label: `Hasta año: ${filters.endYear}` })
  }

  if (filters.status !== "ALL") {
    badges.push({ key: "status", label: filters.status === "PUBLISHED" ? "Publicados" : "Borradores" })
  }

  if (filters.consultantIds && filters.consultantIds.length > 0) {
    const count = filters.consultantIds.length
    badges.push({ key: "consultantIds", label: `${count} Consultor${count > 1 ? 'es' : ''}` })
  }

  if (filters.clientIds && filters.clientIds.length > 0) {
    const count = filters.clientIds.length
    badges.push({ key: "clientIds", label: `${count} Cliente${count > 1 ? 's' : ''}` })
  }

  if (filters.projectIds && filters.projectIds.length > 0) {
    const count = filters.projectIds.length
    badges.push({ key: "projectIds", label: `${count} Proyecto${count > 1 ? 's' : ''}` })
  }

  if (badges.length === 0) return null

  return (
    <div className="flex flex-wrap gap-2 items-center">
      <span className="text-sm text-muted-foreground">Filtros activos:</span>
      {badges.map((badge) => (
        <Badge key={badge.key} variant="info" className="gap-1">
          {badge.label}
          <button
            onClick={() => onRemoveFilter(badge.key)}
            className="ml-1 hover:bg-destructive/20 rounded-full p-0.5"
            aria-label={`Eliminar filtro ${badge.label}`}
          >
            <X className="h-3 w-3" />
          </button>
        </Badge>
      ))}
    </div>
  )
}
