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
import { Plus, Eye, ChevronDown, ChevronRight, Trash2, Download, ArrowLeft } from "lucide-react"
import Link from "next/link"
import { useRouter, useParams } from "next/navigation"
import { LoadingSpinner } from "@/components/loading-spinner"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { EmptyState } from "@/components/empty-state"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { sileo } from "sileo"
import { usePermissions } from "@/lib/hooks/use-permissions"
import { Pagination } from "@/components/pagination"
import { useDebounce } from "@/lib/hooks/use-debounce"
import { Breadcrumb } from "@/components/breadcrumb"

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

type Project = {
  id: string
  name: string
  description: string | null
  client: {
    id: string
    name: string
    type: string
  }
}

export default function ProjectReportsPage() {
  const router = useRouter()
  const params = useParams()
  const projectId = params.id as string
  const { can } = usePermissions()
  
  const [project, setProject] = useState<Project | null>(null)
  const [reports, setReports] = useState<Report[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [expandedYears, setExpandedYears] = useState<Set<string>>(new Set())
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [reportToDelete, setReportToDelete] = useState<Report | null>(null)

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(20)
  const [totalCount, setTotalCount] = useState(0)
  const [totalPages, setTotalPages] = useState(0)

  // Filters (simplified for project view)
  const [statusFilter, setStatusFilter] = useState<string>("ALL")

  // Bulk actions state
  const [selectedReportIds, setSelectedReportIds] = useState<Set<string>>(new Set())
  const [isBulkActionInProgress, setIsBulkActionInProgress] = useState(false)

  const debouncedSearch = useDebounce(searchTerm, 500)

  // Fetch project details
  useEffect(() => {
    const fetchProject = async () => {
      try {
        const response = await fetch(`/api/projects/${projectId}`)
        if (!response.ok) throw new Error("Failed to load project")
        const data = await response.json()
        setProject(data)
      } catch (error) {
        console.error("Error fetching project:", error)
        sileo.error({ title: "Error al cargar el proyecto" })
      }
    }
    fetchProject()
  }, [projectId])

  const fetchReports = async () => {
    setIsLoading(true)
    try {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: itemsPerPage.toString(),
        search: debouncedSearch,
        status: statusFilter,
        projectIds: projectId,
        sortField: "date",
        sortDirection: "desc",
      })

      const response = await fetch(`/api/reports?${params.toString()}`)
      if (!response.ok) throw new Error("Failed to load reports")
      
      const data = await response.json()
      setReports(data.reports)
      setTotalCount(data.pagination.totalCount)
      setTotalPages(data.pagination.totalPages)

      // Expand all years by default
      const allYears = new Set<string>(data.reports.map((r: Report) => r.year.toString()))
      setExpandedYears(allYears)
    } catch (error) {
      console.error("Error fetching reports:", error)
      sileo.error({ title: "Error al cargar los reportes" })
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (projectId) {
      fetchReports()
    }
  }, [currentPage, itemsPerPage, debouncedSearch, statusFilter, projectId])

  useEffect(() => {
    if (currentPage !== 1) setCurrentPage(1)
  }, [debouncedSearch, statusFilter])

  // Group reports by year and month
  const groupedReports = reports.reduce((acc, report) => {
    const year = report.year.toString()
    const monthName = new Date(report.year, report.month - 1).toLocaleString('es-ES', { month: 'long' })
    const monthKey = `${year}-${String(report.month).padStart(2, '0')}`
    
    if (!acc[year]) {
      acc[year] = {}
    }
    if (!acc[year][monthKey]) {
      acc[year][monthKey] = {
        monthName,
        month: report.month,
        reports: []
      }
    }
    acc[year][monthKey].reports.push(report)
    return acc
  }, {} as Record<string, Record<string, { monthName: string; month: number; reports: Report[] }>>)

  const toggleYear = (year: string) => {
    const newExpanded = new Set(expandedYears)
    if (newExpanded.has(year)) {
      newExpanded.delete(year)
    } else {
      newExpanded.add(year)
    }
    setExpandedYears(newExpanded)
  }

  const toggleSelectYearReports = (year: string) => {
    const yearReports = Object.values(groupedReports[year] || {}).flatMap(p => p.reports)
    const yearReportIds = yearReports.map(r => r.id)
    const allSelected = yearReportIds.every(id => selectedReportIds.has(id))
    
    const newSelected = new Set(selectedReportIds)
    if (allSelected) {
      yearReportIds.forEach(id => newSelected.delete(id))
    } else {
      yearReportIds.forEach(id => newSelected.add(id))
    }
    setSelectedReportIds(newSelected)
  }

  const toggleSelectPeriodReports = (periodReports: Report[]) => {
    const periodIds = periodReports.map(r => r.id)
    const allSelected = periodIds.every(id => selectedReportIds.has(id))
    
    const newSelected = new Set(selectedReportIds)
    if (allSelected) {
      periodIds.forEach(id => newSelected.delete(id))
    } else {
      periodIds.forEach(id => newSelected.add(id))
    }
    setSelectedReportIds(newSelected)
  }

  const toggleReportSelection = (reportId: string) => {
    const newSelected = new Set(selectedReportIds)
    if (newSelected.has(reportId)) {
      newSelected.delete(reportId)
    } else {
      newSelected.add(reportId)
    }
    setSelectedReportIds(newSelected)
  }

  const handleDelete = async () => {
    if (!reportToDelete) return

    try {
      const response = await fetch(`/api/reports/${reportToDelete.id}`, {
        method: "DELETE",
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "Failed to delete report")
      }

      sileo.success({ title: "Reporte eliminado exitosamente" })
      fetchReports()
      setIsDeleteDialogOpen(false)
      setReportToDelete(null)
    } catch (error: any) {
      console.error("Error deleting report:", error)
      sileo.error({ title: error.message || "Error al eliminar el reporte" })
    }
  }

  const handleBulkDownload = async (reportIds: string[]) => {
    if (reportIds.length === 0) return

    setIsBulkActionInProgress(true)
    try {
      const reportsToDownload = reports.filter(r => 
        reportIds.includes(r.id) && r.status === "PUBLISHED"
      )
      
      const draftReports = reportIds.length - reportsToDownload.length

      if (reportsToDownload.length === 0) {
        sileo.error({ title: 'Solo se pueden descargar reportes publicados' })
        setIsBulkActionInProgress(false)
        return
      }

      if (draftReports > 0) {
        sileo.warning({ title: `${draftReports} reporte${draftReports > 1 ? 's no publicados fueron' : ' no publicado fue'} omitido${draftReports > 1 ? 's' : ''}` })
      }

      const reportCount = reportsToDownload.length

      // Download reports (single PDF or ZIP depending on client/month groups)
      const response = await fetch('/api/reports/bulk/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportIds: reportsToDownload.map(r => r.id) }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Error al generar la descarga')
      }

      // Check if response is PDF or ZIP based on Content-Type
      const contentType = response.headers.get('Content-Type')
      const isPDF = contentType === 'application/pdf'

      // Show appropriate loading message
      if (isPDF) {
        sileo.info({ title: `Generando PDF combinado con ${reportCount} reporte${reportCount > 1 ? 's' : ''}...` })
      } else {
        sileo.info({ title: `Generando archivo ZIP...` })
      }

      // Download the file (PDF or ZIP)
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url

      // Get filename from Content-Disposition header
      const contentDisposition = response.headers.get('Content-Disposition')
      const filenameMatch = contentDisposition?.match(/filename="(.+)"/)
      const filename = filenameMatch ? filenameMatch[1] : (isPDF ? 'reporte.pdf' : 'reportes.zip')

      a.download = filename
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)

      sileo.success({ title: `${reportCount} reporte${reportCount > 1 ? 's descargados' : ' descargado'} exitosamente` })
      setSelectedReportIds(new Set())
    } catch (error) {
      console.error('Error downloading reports:', error)
      sileo.error({ title: 'Ocurrió un error al descargar los reportes' })
    } finally {
      setIsBulkActionInProgress(false)
    }
  }

  const handleDownloadSingleReport = async (reportId: string) => {
    try {
      const report = reports.find(r => r.id === reportId)
      if (!report) return

      if (report.status !== "PUBLISHED") {
        sileo.error({ title: "Solo se pueden descargar reportes publicados" })
        return
      }

      const response = await fetch(`/api/reports/${reportId}/download`)
      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "Error al descargar el reporte")
      }

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      
      const contentDisposition = response.headers.get('Content-Disposition')
      const filenameMatch = contentDisposition?.match(/filename="(.+)"/)
      const filename = filenameMatch ? filenameMatch[1] : `reporte-${reportId}.pdf`
      
      a.download = filename
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)

      sileo.success({ title: "Reporte descargado exitosamente" })
    } catch (error: any) {
      console.error("Error downloading report:", error)
      sileo.error({ title: error.message || "Error al descargar el reporte" })
    }
  }

  const handleBulkAction = async (action: "publish" | "unpublish" | "delete" | "download") => {
    if (selectedReportIds.size === 0) {
      sileo.error({ title: "Por favor selecciona al menos un reporte" })
      return
    }

    if (action === "download") {
      await handleBulkDownload(Array.from(selectedReportIds))
      return
    }

    setIsBulkActionInProgress(true)
    try {
      const response = await fetch("/api/reports/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportIds: Array.from(selectedReportIds),
          action,
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || `Failed to ${action} reports`)
      }

      const result = await response.json()
      sileo.success({ title: result.message })
      
      setSelectedReportIds(new Set())
      fetchReports()
    } catch (error: any) {
      console.error(`Error ${action}ing reports:`, error)
      sileo.error({ title: error.message || `Error al ${action === "publish" ? "publicar" : action === "unpublish" ? "despublicar" : "eliminar"} los reportes` })
    } finally {
      setIsBulkActionInProgress(false)
    }
  }

  if (isLoading && !project) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner />
      </div>
    )
  }

  const canPublish = can("reports", "publish")
  const canDeletePublished = can("reports", "delete_published")

  return (
    <div className="space-y-6">
      {project && (
        <Breadcrumb
          items={[
            { label: "Proyectos", href: "/dashboard/projects" },
            { label: project.name, href: `/dashboard/projects/${project.id}` },
            { label: "Reportes" },
          ]}
        />
      )}

      <div className="space-y-3">
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight break-words">Reportes</h1>
          {project && (
            <p className="text-sm sm:text-base text-muted-foreground mt-1 line-clamp-2">
              {project.name} - {project.client.name}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => router.push("/dashboard/projects")} size="sm">
            <ArrowLeft className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Volver</span>
          </Button>
          <Button onClick={() => router.push(`/dashboard/reports/new?projectId=${projectId}`)} size="sm">
            <Plus className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Nuevo</span>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 sm:items-end">
        <div className="flex-1">
          <Input
            placeholder="Buscar por consultor..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="w-full sm:w-48">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Estado" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos</SelectItem>
              <SelectItem value="DRAFT">Borrador</SelectItem>
              <SelectItem value="PUBLISHED">Publicado</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Bulk Actions */}
      {selectedReportIds.size > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-3 bg-blue-50 dark:bg-blue-950/20 rounded-lg border border-blue-200 dark:border-blue-800">
          <span className="text-sm font-medium">
            {selectedReportIds.size} reporte{selectedReportIds.size > 1 ? 's' : ''} seleccionado{selectedReportIds.size > 1 ? 's' : ''}
          </span>
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleBulkAction("download")}
              disabled={isBulkActionInProgress}
              className="flex-1 sm:flex-none"
            >
              <Download className="h-4 w-4 mr-1" />
              Descargar
            </Button>
            {canPublish && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleBulkAction("publish")}
                  disabled={isBulkActionInProgress}
                  className="flex-1 sm:flex-none"
                >
                  Publicar
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleBulkAction("unpublish")}
                  disabled={isBulkActionInProgress}
                  className="flex-1 sm:flex-none"
                >
                  Despublicar
                </Button>
              </>
            )}
            <Button
              size="sm"
              variant="destructive"
              onClick={() => handleBulkAction("delete")}
              disabled={isBulkActionInProgress}
              className="w-full sm:w-auto"
            >
              <Trash2 className="h-4 w-4 mr-1" />
              Eliminar
            </Button>
          </div>
        </div>
      )}

      {/* Reports List */}
      {isLoading ? (
        <div className="flex items-center justify-center min-h-[200px]">
          <LoadingSpinner />
        </div>
      ) : reports.length === 0 ? (
        <EmptyState
          icon={Download}
          title="No hay reportes"
          description="No se encontraron reportes para este proyecto. Crea uno nuevo para comenzar."
        />
      ) : (
        <div className="space-y-4">
          {Object.keys(groupedReports).sort((a, b) => parseInt(b) - parseInt(a)).map(year => {
            const isYearExpanded = expandedYears.has(year)
            const yearReports = Object.values(groupedReports[year]).flatMap(p => p.reports)
            const yearReportIds = yearReports.map(r => r.id)
            const allYearSelected = yearReportIds.length > 0 && yearReportIds.every(id => selectedReportIds.has(id))

            return (
              <div key={year} className="border rounded-lg overflow-hidden">
                <div className="flex items-center gap-2 sm:gap-3 p-3 sm:p-4 bg-muted/50 cursor-pointer hover:bg-muted" onClick={() => toggleYear(year)}>
                  <Checkbox
                    checked={allYearSelected}
                    onChange={(e) => {
                      e.stopPropagation()
                      toggleSelectYearReports(year)
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
                  {isYearExpanded ? <ChevronDown className="h-4 w-4 sm:h-5 sm:w-5" /> : <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5" />}
                  <h3 className="text-base sm:text-lg font-semibold flex-1">{year}</h3>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleBulkDownload(yearReportIds)
                    }}
                    disabled={isBulkActionInProgress}
                    className="flex-shrink-0"
                  >
                    <Download className="h-4 w-4 sm:mr-1" />
                    <span className="hidden sm:inline">Descargar Año</span>
                  </Button>
                </div>

                {isYearExpanded && (
                  <div className="divide-y">
                    {Object.keys(groupedReports[year])
                      .sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))
                      .map(periodKey => {
                        const period = groupedReports[year][periodKey]
                        const periodReportIds = period.reports.map(r => r.id)
                        const allPeriodSelected = periodReportIds.every(id => selectedReportIds.has(id))

                        return (
                          <div key={periodKey} className="p-3 sm:p-4">
                            <div className="flex items-center gap-2 sm:gap-3 mb-3">
                              <Checkbox
                                checked={allPeriodSelected}
                                onChange={() => toggleSelectPeriodReports(period.reports)}
                              />
                              <h4 className="font-medium text-sm capitalize flex-1">{period.monthName} {year}</h4>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleBulkDownload(periodReportIds)}
                                disabled={isBulkActionInProgress}
                                className="flex-shrink-0"
                              >
                                <Download className="h-4 w-4 sm:mr-1" />
                                <span className="hidden sm:inline">Descargar Mes</span>
                              </Button>
                            </div>

                            <div className="ml-6 sm:ml-9 space-y-2">
                              {period.reports.map(report => (
                                <div
                                  key={report.id}
                                  className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-2 sm:p-3 bg-card border rounded-lg hover:bg-accent/50 transition-colors cursor-pointer"
                                  onClick={() => router.push(`/dashboard/reports/${report.id}`)}
                                >
                                  <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
                                    <div onClick={(e) => e.stopPropagation()} className="flex-shrink-0">
                                      <Checkbox
                                        checked={selectedReportIds.has(report.id)}
                                        onChange={() => toggleReportSelection(report.id)}
                                      />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-medium text-sm sm:text-base truncate">{report.consultant.name}</span>
                                        <Badge variant={report.status === "PUBLISHED" ? "success" : "warning"} className="text-xs">
                                          {report.status === "PUBLISHED" ? "Publicado" : "Borrador"}
                                        </Badge>
                                      </div>
                                      <p className="text-xs sm:text-sm text-muted-foreground">
                                        {report._count.activities} actividades • {report.totalHours.toFixed(2)} horas
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 sm:gap-2 ml-8 sm:ml-0" onClick={(e) => e.stopPropagation()}>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => handleDownloadSingleReport(report.id)}
                                      disabled={report.status !== "PUBLISHED"}
                                      className="h-8 w-8 p-0 sm:h-9 sm:w-9"
                                    >
                                      <Download className="h-4 w-4" />
                                    </Button>
                                    {can("reports", "delete") && (
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => {
                                          setReportToDelete(report)
                                          setIsDeleteDialogOpen(true)
                                        }}
                                        className="h-8 w-8 p-0 sm:h-9 sm:w-9"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )
                      })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {totalPages > 1 && (
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalCount}
          onPageChange={setCurrentPage}
          itemsPerPage={itemsPerPage}
          onItemsPerPageChange={(value) => {
            setItemsPerPage(value)
            setCurrentPage(1)
          }}
        />
      )}

      {/* Delete Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar Reporte</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas eliminar este reporte? Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
