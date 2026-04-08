"use client"

import { useState, useEffect, useMemo } from "react"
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
import { Filter, X, Check, ChevronsUpDown, Search } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"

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
  const [projectSearch, setProjectSearch] = useState("")

  useEffect(() => {
    setLocalFilters(filters)
  }, [filters])

  // Fetch consultants, clients and projects when dialog opens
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

  // Reset project search when dialog closes
  useEffect(() => {
    if (!isOpen) setProjectSearch("")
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

  const filteredProjects = useMemo(() => {
    if (!projectSearch.trim()) return projects
    const term = projectSearch.toLowerCase()
    return projects.filter(p =>
      p.name.toLowerCase().includes(term) || p.clientName.toLowerCase().includes(term)
    )
  }, [projects, projectSearch])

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
      <DialogContent className="w-[95vw] max-h-[90vh] sm:max-w-[700px] md:max-w-[900px] flex flex-col overflow-hidden p-0">
        <DialogHeader className="px-4 pt-4 sm:px-6 sm:pt-6">
          <DialogTitle>Filtros Avanzados</DialogTitle>
          <DialogDescription>
            Filtra reportes por rango de fechas, estado, consultores, clientes y proyectos
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto min-h-0 px-4 sm:px-6">
          <div className="grid gap-4 py-4 sm:gap-6 md:grid-cols-2">
          {/* Date Range - Start */}
            <div className="space-y-2 sm:space-y-3">
            <Label className="text-sm sm:text-base font-semibold">Fecha desde</Label>
            <div className="grid grid-cols-2 gap-2 sm:gap-4">
              <div className="space-y-1 sm:space-y-2">
                <Label className="text-xs sm:text-sm text-muted-foreground">Mes</Label>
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
              <div className="space-y-1 sm:space-y-2">
                <Label className="text-xs sm:text-sm text-muted-foreground">Año</Label>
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
            <div className="space-y-2 sm:space-y-3">
            <Label className="text-sm sm:text-base font-semibold">Fecha hasta</Label>
            <div className="grid grid-cols-2 gap-2 sm:gap-4">
              <div className="space-y-1 sm:space-y-2">
                <Label className="text-xs sm:text-sm text-muted-foreground">Mes</Label>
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
              <div className="space-y-1 sm:space-y-2">
                <Label className="text-xs sm:text-sm text-muted-foreground">Año</Label>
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
            <div className="space-y-2 sm:space-y-3 md:col-span-2">
            <Label className="text-sm sm:text-base font-semibold">Estado</Label>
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
            <div className="space-y-2 sm:space-y-3 border-t pt-3 sm:pt-4">
            <div className="flex items-center justify-between">
              <Label className="text-sm sm:text-base font-semibold">Consultores</Label>
              {localFilters.consultantIds && localFilters.consultantIds.length > 0 && (
                <Badge variant="info" className="text-xs">
                  {localFilters.consultantIds.length} seleccionado{localFilters.consultantIds.length > 1 ? 's' : ''}
                </Badge>
              )}
            </div>
            <div className="max-h-[100px] sm:max-h-[120px] overflow-y-auto rounded-md border p-2 sm:p-3">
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
            </div>
            </div>

          {/* Client Multi-select */}
            <div className="space-y-2 sm:space-y-3 border-t pt-3 sm:pt-4">
            <div className="flex items-center justify-between">
              <Label className="text-sm sm:text-base font-semibold">Clientes</Label>
              {localFilters.clientIds && localFilters.clientIds.length > 0 && (
                <Badge variant="info" className="text-xs">
                  {localFilters.clientIds.length} seleccionado{localFilters.clientIds.length > 1 ? 's' : ''}
                </Badge>
              )}
            </div>
            <div className="max-h-[100px] sm:max-h-[120px] overflow-y-auto rounded-md border p-2 sm:p-3">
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
            </div>
            </div>

          {/* Project Searchable Multi-select */}
            <div className="space-y-2 sm:space-y-3 border-t pt-3 sm:pt-4 md:col-span-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm sm:text-base font-semibold">Proyectos</Label>
              {localFilters.projectIds && localFilters.projectIds.length > 0 && (
                <Badge variant="info" className="text-xs">
                  {localFilters.projectIds.length} seleccionado{localFilters.projectIds.length > 1 ? 's' : ''}
                </Badge>
              )}
            </div>
            {/* Selected project badges */}
            {localFilters.projectIds && localFilters.projectIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {localFilters.projectIds.map((id) => {
                  const project = projects.find(p => p.id === id)
                  return (
                    <Badge key={id} variant="secondary" className="gap-1 text-xs">
                      {project?.name || id}
                      <button
                        onClick={() => toggleProject(id)}
                        className="ml-0.5 hover:bg-destructive/20 rounded-full p-0.5"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  )
                })}
              </div>
            )}
            <div className="rounded-md border">
              <div className="flex items-center border-b px-3">
                <Search className="h-4 w-4 shrink-0 opacity-50" />
                <Input
                  placeholder="Buscar proyecto..."
                  value={projectSearch}
                  onChange={(e) => setProjectSearch(e.target.value)}
                  className="border-0 shadow-none focus-visible:ring-0 h-9 text-sm"
                />
              </div>
              <div className="max-h-[120px] sm:max-h-[150px] overflow-y-auto p-2">
                {isLoading ? (
                  <p className="text-sm text-muted-foreground p-1">Cargando proyectos...</p>
                ) : filteredProjects.length === 0 ? (
                  <p className="text-sm text-muted-foreground p-1">
                    {projectSearch ? "Sin resultados" : "No hay proyectos disponibles"}
                  </p>
                ) : (
                  <div className="space-y-1">
                    {filteredProjects.map((project) => {
                      const isSelected = localFilters.projectIds?.includes(project.id)
                      return (
                        <button
                          key={project.id}
                          type="button"
                          onClick={() => toggleProject(project.id)}
                          className={`flex items-center gap-2 w-full rounded-sm px-2 py-1.5 text-sm text-left hover:bg-accent hover:text-accent-foreground transition-colors ${isSelected ? 'bg-accent/50' : ''}`}
                        >
                          <div className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border ${isSelected ? 'bg-primary border-primary text-primary-foreground' : 'border-muted-foreground/30'}`}>
                            {isSelected && <Check className="h-3 w-3" />}
                          </div>
                          <span className="flex-1 truncate">{project.name}</span>
                          {project.clientName && (
                            <span className="text-xs text-muted-foreground truncate max-w-[40%]">
                              {project.clientName}
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 px-4 pb-4 sm:px-6 sm:pb-6">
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
