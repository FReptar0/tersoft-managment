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

export interface AdvancedFilters {
  startMonth?: number
  startYear?: number
  endMonth?: number
  endYear?: number
  status: string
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

export function AdvancedFilterDialog({ filters, onFiltersChange, onClearFilters }: AdvancedFilterDialogProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [localFilters, setLocalFilters] = useState<AdvancedFilters>(filters)

  useEffect(() => {
    setLocalFilters(filters)
  }, [filters])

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

  const hasActiveFilters = filters.startMonth || filters.startYear || filters.endMonth || filters.endYear || filters.status !== "ALL"

  const getActiveFilterCount = () => {
    let count = 0
    if (filters.startMonth || filters.startYear) count++
    if (filters.endMonth || filters.endYear) count++
    if (filters.status !== "ALL") count++
    return count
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
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Filtros Avanzados</DialogTitle>
          <DialogDescription>
            Filtra reportes por rango de fechas y estado
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Date Range - Start */}
          <div className="space-y-3">
            <Label className="text-base font-semibold">Fecha desde</Label>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm text-muted-foreground">Mes</Label>
                <Select
                  value={localFilters.startMonth?.toString()}
                  onValueChange={(value) => setLocalFilters({ ...localFilters, startMonth: value ? parseInt(value) : undefined })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Cualquier mes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Cualquier mes</SelectItem>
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
                  value={localFilters.startYear?.toString()}
                  onValueChange={(value) => setLocalFilters({ ...localFilters, startYear: value ? parseInt(value) : undefined })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Cualquier año" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Cualquier año</SelectItem>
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
                  value={localFilters.endMonth?.toString()}
                  onValueChange={(value) => setLocalFilters({ ...localFilters, endMonth: value ? parseInt(value) : undefined })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Cualquier mes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Cualquier mes</SelectItem>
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
                  value={localFilters.endYear?.toString()}
                  onValueChange={(value) => setLocalFilters({ ...localFilters, endYear: value ? parseInt(value) : undefined })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Cualquier año" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Cualquier año</SelectItem>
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
          <div className="space-y-3">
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

          {/* Placeholder for Phase 3 - Multi-select filters */}
          <div className="border-t pt-4">
            <p className="text-sm text-muted-foreground italic">
              Filtros adicionales por consultor y cliente estarán disponibles próximamente
            </p>
          </div>
        </div>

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
}

export function ActiveFilterBadges({ filters, onRemoveFilter }: ActiveFilterBadgesProps) {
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
