"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Plus, Eye, ChevronDown, ChevronRight, FileText, Trash2 } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { LoadingSpinner } from "@/components/loading-spinner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { EmptyState } from "@/components/empty-state"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "sonner"
import { useSession } from "next-auth/react"
import { Pagination } from "@/components/pagination"
import { useDebounce } from "@/lib/hooks/use-debounce"
import { AdvancedFilterDialog, ActiveFilterBadges, type AdvancedFilters } from "@/components/reports/advanced-filter-dialog"

type Report = {
  id: string
  period: string
  month: number
  year: number
  status: string
  totalHours: number
  client: {
    name: string
  }
  project: {
    name: string
  }
  consultant: {
    name: string
  }
  _count: {
    activities: number
  }
}

export default function ReportsPage() {
  const router = useRouter()
  const { data: session } = useSession()
  const [reports, setReports] = useState<Report[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [expandedPeriods, setExpandedPeriods] = useState<Set<string>>(new Set())
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [reportToDelete, setReportToDelete] = useState<Report | null>(null)

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(20)
  const [totalCount, setTotalCount] = useState(0)
  const [totalPages, setTotalPages] = useState(0)

  // Advanced filters state
  const [advancedFilters, setAdvancedFilters] = useState<AdvancedFilters>({
    status: "ALL"
  })

  // Debounce search term to avoid excessive API calls
  const debouncedSearch = useDebounce(searchTerm, 500)

  const fetchReports = async () => {
    setIsLoading(true)
    setError(null)
    try {
      // Build query parameters
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: itemsPerPage.toString(),
        search: debouncedSearch,
        status: advancedFilters.status,
      })

      // Add advanced filter parameters if set
      if (advancedFilters.startMonth) {
        params.append("startMonth", advancedFilters.startMonth.toString())
      }
      if (advancedFilters.startYear) {
        params.append("startYear", advancedFilters.startYear.toString())
      }
      if (advancedFilters.endMonth) {
        params.append("endMonth", advancedFilters.endMonth.toString())
      }
      if (advancedFilters.endYear) {
        params.append("endYear", advancedFilters.endYear.toString())
      }

      const response = await fetch(`/api/reports?${params.toString()}`)
      if (!response.ok) {
        throw new Error("Failed to load reports")
      }
      const data = await response.json()

      setReports(data.reports)
      setTotalCount(data.pagination.totalCount)
      setTotalPages(data.pagination.totalPages)

      // Expand all periods by default
      const allPeriodKeys = new Set<string>()
      data.reports.forEach((report: Report) => {
        const periodKey = `${report.year}-${String(report.month).padStart(2, '0')}`
        allPeriodKeys.add(periodKey)
      })
      setExpandedPeriods(allPeriodKeys)
    } catch (error) {
      console.error("Error fetching reports:", error)
      setError("Error al cargar los reportes. Por favor, intenta de nuevo.")
    } finally {
      setIsLoading(false)
    }
  }

  // Fetch reports when pagination or filters change
  useEffect(() => {
    fetchReports()
  }, [currentPage, itemsPerPage, debouncedSearch, advancedFilters])

  // Reset to page 1 when filters change
  useEffect(() => {
    if (currentPage !== 1) {
      setCurrentPage(1)
    }
  }, [debouncedSearch, advancedFilters])

  // Handler functions for advanced filters
  const handleFiltersChange = (newFilters: AdvancedFilters) => {
    setAdvancedFilters(newFilters)
  }

  const handleClearAllFilters = () => {
    setAdvancedFilters({ status: "ALL" })
    setSearchTerm("")
  }

  const handleRemoveFilter = (filterKey: keyof AdvancedFilters) => {
    const newFilters = { ...advancedFilters }

    // Remove related filters when removing date range
    if (filterKey === "startMonth" || filterKey === "startYear") {
      delete newFilters.startMonth
      delete newFilters.startYear
    } else if (filterKey === "endMonth" || filterKey === "endYear") {
      delete newFilters.endMonth
      delete newFilters.endYear
    } else if (filterKey === "status") {
      newFilters.status = "ALL"
    } else {
      delete newFilters[filterKey]
    }

    setAdvancedFilters(newFilters)
  }

  // Group reports by year and month (API already filtered them)
  const groupedReports = reports.reduce((acc, report) => {
    const year = report.year.toString()
    const monthName = new Date(report.year, report.month - 1).toLocaleString('es-ES', { month: 'long' })
    const periodKey = `${year}-${String(report.month).padStart(2, '0')}`

    if (!acc[year]) {
      acc[year] = {}
    }
    if (!acc[year][periodKey]) {
      acc[year][periodKey] = {
        label: `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} ${year}`,
        reports: []
      }
    }
    acc[year][periodKey].reports.push(report)

    return acc
  }, {} as Record<string, Record<string, { label: string; reports: Report[] }>>)

  // Sort years descending (newest first)
  const sortedYears = Object.keys(groupedReports).sort((a, b) => parseInt(b) - parseInt(a))

  const togglePeriod = (periodKey: string) => {
    const newSet = new Set(expandedPeriods)
    if (newSet.has(periodKey)) {
      newSet.delete(periodKey)
    } else {
      newSet.add(periodKey)
    }
    setExpandedPeriods(newSet)
  }

  const openDeleteDialog = (report: Report) => {
    setReportToDelete(report)
    setIsDeleteDialogOpen(true)
  }

  const handleDeleteReport = async () => {
    if (!reportToDelete) return

    try {
      const response = await fetch(`/api/reports/${reportToDelete.id}`, {
        method: "DELETE",
      })

      if (!response.ok) {
        const error = await response.json()
        toast.error(error.error || "Error al eliminar el reporte")
        return
      }

      toast.success("Reporte eliminado exitosamente")
      setIsDeleteDialogOpen(false)
      setReportToDelete(null)
      fetchReports()
    } catch (error) {
      console.error("Error deleting report:", error)
      toast.error("Ocurrió un error al eliminar el reporte")
    }
  }

  const canDeleteReport = (report: Report) => {
    // SUPERADMIN and ADMIN can always delete any report
    if (session?.user?.role === "SUPERADMIN" || session?.user?.role === "ADMIN") {
      return true
    }
    // SUPERVISOR can delete draft reports always, published reports need permission (checked by API)
    if (session?.user?.role === "SUPERVISOR") {
      return true // API will enforce the permission check for published reports
    }
    // Consultants can only delete their own draft reports
    return session?.user?.role === "CONSULTANT" && report.status === "DRAFT"
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Reportes Mensuales</h1>
          <p className="text-muted-foreground mt-2">Crear y administrar reportes de actividades</p>
        </div>
        <Link href="/dashboard/reports/new">
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            Nuevo Reporte
          </Button>
        </Link>
      </div>

      {error && (
        <div className="text-center py-12">
          <p className="text-destructive mb-4">{error}</p>
          <Button onClick={fetchReports}>Reintentar</Button>
        </div>
      )}

      {!error && isLoading && <LoadingSpinner message="Cargando reportes..." />}

      {!error && !isLoading && (
        <>
          {/* Search and Filter UI */}
          <div className="space-y-4 mb-6">
            <div className="flex gap-4">
              <Input
                placeholder="Buscar por cliente, proyecto o consultor..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="max-w-sm"
              />
              <AdvancedFilterDialog
                filters={advancedFilters}
                onFiltersChange={handleFiltersChange}
                onClearFilters={handleClearAllFilters}
              />
              {(searchTerm || advancedFilters.status !== "ALL" || advancedFilters.startMonth || advancedFilters.startYear || advancedFilters.endMonth || advancedFilters.endYear) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleClearAllFilters}
                >
                  Limpiar todo
                </Button>
              )}
            </div>

            {/* Active Filter Badges */}
            <ActiveFilterBadges
              filters={advancedFilters}
              onRemoveFilter={handleRemoveFilter}
            />
          </div>

          {/* Grouped Reports View */}
          {totalCount === 0 && !searchTerm && advancedFilters.status === "ALL" && !advancedFilters.startMonth && !advancedFilters.startYear && !advancedFilters.endMonth && !advancedFilters.endYear ? (
            <EmptyState
              icon={FileText}
              title="No hay reportes"
              description="Crea tu primer reporte mensual para comenzar a registrar actividades y generar documentación."
              action={{
                label: "Nuevo Reporte",
                onClick: () => router.push("/dashboard/reports/new")
              }}
            />
          ) : totalCount === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              No se encontraron reportes que coincidan con los filtros.
            </div>
          ) : (
            <div className="space-y-6">
              {sortedYears.map(year => (
                <div key={year} className="space-y-4">
                  <div className="flex items-center gap-3">
                    <h2 className="text-2xl font-bold">{year}</h2>
                    <span className="text-sm text-muted-foreground">
                      ({Object.values(groupedReports[year]).reduce((sum, period) => sum + period.reports.length, 0)} reportes)
                    </span>
                  </div>

                  {Object.entries(groupedReports[year])
                    .sort((a, b) => b[0].localeCompare(a[0])) // Sort months descending
                    .map(([periodKey, { label, reports: periodReports }]) => (
                      <Card key={periodKey}>
                        <CardHeader
                          className="cursor-pointer hover:bg-accent transition-colors"
                          onClick={() => togglePeriod(periodKey)}
                        >
                          <CardTitle className="text-lg flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              {expandedPeriods.has(periodKey) ? (
                                <ChevronDown className="h-5 w-5" />
                              ) : (
                                <ChevronRight className="h-5 w-5" />
                              )}
                              <span>{label}</span>
                            </div>
                            <Badge variant="default">{periodReports.length} reportes</Badge>
                          </CardTitle>
                        </CardHeader>
                        {expandedPeriods.has(periodKey) && (
                          <CardContent>
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Cliente</TableHead>
                                  <TableHead>Proyecto</TableHead>
                                  <TableHead>Consultor</TableHead>
                                  <TableHead>Actividades</TableHead>
                                  <TableHead>Horas</TableHead>
                                  <TableHead>Estado</TableHead>
                                  <TableHead className="text-right">Acciones</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {periodReports.map((report) => (
                                  <TableRow key={report.id}>
                                    <TableCell>{report.client.name}</TableCell>
                                    <TableCell>{report.project.name}</TableCell>
                                    <TableCell>{report.consultant.name}</TableCell>
                                    <TableCell>{report._count.activities}</TableCell>
                                    <TableCell>{report.totalHours.toFixed(2)}</TableCell>
                                    <TableCell>
                                      <Badge role="status" variant={report.status === "PUBLISHED" ? "success" : "warning"}>
                                        {report.status === "PUBLISHED" ? "Publicado" : "Borrador"}
                                      </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <div className="flex justify-end gap-2">
                                        <Link href={`/dashboard/reports/${report.id}`}>
                                          <Button variant="ghost" size="sm" aria-label="Ver reporte" title="Ver reporte">
                                            <Eye className="h-4 w-4 text-blue-600" />
                                          </Button>
                                        </Link>
                                        {canDeleteReport(report) && (
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => openDeleteDialog(report)}
                                            aria-label="Eliminar reporte"
                                            title="Eliminar reporte"
                                          >
                                            <Trash2 className="h-4 w-4 text-red-600" />
                                          </Button>
                                        )}
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </CardContent>
                        )}
                      </Card>
                    ))}
                </div>
              ))}

              {/* Pagination */}
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={totalCount}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(newLimit) => {
                  setItemsPerPage(newLimit)
                  setCurrentPage(1) // Reset to page 1 when changing items per page
                }}
              />
            </div>
          )}
        </>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar Reporte</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas eliminar este reporte? Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          {reportToDelete && (
            <div className="py-4 space-y-2">
              <p className="text-sm"><strong>Cliente:</strong> {reportToDelete.client.name}</p>
              <p className="text-sm"><strong>Proyecto:</strong> {reportToDelete.project.name}</p>
              <p className="text-sm"><strong>Periodo:</strong> {reportToDelete.period}</p>
              <p className="text-sm"><strong>Consultor:</strong> {reportToDelete.consultant.name}</p>
              <p className="text-sm"><strong>Estado:</strong> {reportToDelete.status === "PUBLISHED" ? "Publicado" : "Borrador"}</p>
              <p className="text-sm"><strong>Actividades:</strong> {reportToDelete._count.activities}</p>
              <p className="text-sm"><strong>Horas totales:</strong> {reportToDelete.totalHours.toFixed(2)}</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDeleteReport}>
              Eliminar Permanentemente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
