"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Breadcrumb } from "@/components/breadcrumb"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Plus, Eye, ChevronDown, ChevronRight, FileText, Trash2, FileCheck, RotateCcw, ArrowUpDown, ArrowUp, ArrowDown, Download, Search } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { LoadingSpinner } from "@/components/loading-spinner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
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
import { AdvancedFilterDialog, ActiveFilterBadges, type AdvancedFilters } from "@/components/reports/advanced-filter-dialog"
import { ReportListSkeleton } from "@/components/reports/report-list-skeleton"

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
  const { can, scopeFor } = usePermissions()
  const [reports, setReports] = useState<Report[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [expandedPeriods, setExpandedPeriods] = useState<Set<string>>(new Set())
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [reportToDelete, setReportToDelete] = useState<Report | null>(null)
  const [isBulkDeleteDialogOpen, setIsBulkDeleteDialogOpen] = useState(false)

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(20)
  const [totalCount, setTotalCount] = useState(0)
  const [totalPages, setTotalPages] = useState(0)

  // Advanced filters state
  const [advancedFilters, setAdvancedFilters] = useState<AdvancedFilters>({
    status: "ALL"
  })

  // Bulk actions state
  const [selectedReportIds, setSelectedReportIds] = useState<Set<string>>(new Set())
  const [isBulkActionInProgress, setIsBulkActionInProgress] = useState(false)

  // Sorting state
  const [sortField, setSortField] = useState<string>("date")
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc")

  // Status summary counts
  const [statusCounts, setStatusCounts] = useState<{ total: number; drafts: number; published: number } | null>(null)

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
        sortField,
        sortDirection,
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
      if (advancedFilters.consultantIds && advancedFilters.consultantIds.length > 0) {
        params.append("consultantIds", advancedFilters.consultantIds.join(","))
      }
      if (advancedFilters.clientIds && advancedFilters.clientIds.length > 0) {
        params.append("clientIds", advancedFilters.clientIds.join(","))
      }
      if (advancedFilters.projectIds && advancedFilters.projectIds.length > 0) {
        params.append("projectIds", advancedFilters.projectIds.join(","))
      }

      const response = await fetch(`/api/reports?${params.toString()}`)
      if (!response.ok) {
        throw new Error("Failed to load reports")
      }
      const data = await response.json()

      setReports(data.reports)
      setTotalCount(data.pagination.totalCount)
      setTotalPages(data.pagination.totalPages)

      // Update status summary counts from API response
      if (data.statusCounts) {
        setStatusCounts(data.statusCounts)
      }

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
    } else if (filterKey === "consultantIds") {
      delete newFilters.consultantIds
    } else if (filterKey === "clientIds") {
      delete newFilters.clientIds
    } else if (filterKey === "projectIds") {
      delete newFilters.projectIds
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

  const toggleYear = (year: string) => {
    const yearPeriods = Object.keys(groupedReports[year])
    const allExpanded = yearPeriods.every(p => expandedPeriods.has(p))
    
    const newSet = new Set(expandedPeriods)
    if (allExpanded) {
      // Collapse all periods of this year
      yearPeriods.forEach(p => newSet.delete(p))
    } else {
      // Expand all periods of this year
      yearPeriods.forEach(p => newSet.add(p))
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
        sileo.error({ title: error.error || "Error al eliminar el reporte" })
        return
      }

      sileo.success({ title: "Reporte eliminado exitosamente" })
      setIsDeleteDialogOpen(false)
      setReportToDelete(null)
      fetchReports()
    } catch (error) {
      console.error("Error deleting report:", error)
      sileo.error({ title: "Ocurrió un error al eliminar el reporte" })
    }
  }

  const canDeleteReport = (report: Report) => {
    if (!can("reports", "delete")) return false
    // ALL scope can delete any report (API enforces published report permission)
    if (scopeFor("reports", "delete") === "ALL") return true
    // OWN scope can only delete drafts (API enforces ownership)
    return report.status === "DRAFT"
  }

  // Sorting
  const handleSort = (field: string) => {
    if (sortField === field) {
      // Toggle direction if same field
      setSortDirection(sortDirection === "asc" ? "desc" : "asc")
    } else {
      // Set new field with default desc direction
      setSortField(field)
      setSortDirection("desc")
    }
  }

  const SortableHeader = ({ field, children }: { field: string; children: React.ReactNode }) => {
    const isActive = sortField === field
    return (
      <TableHead
        className="cursor-pointer select-none hover:bg-accent/50 transition-colors"
        onClick={() => handleSort(field)}
      >
        <div className="flex items-center gap-2">
          {children}
          {isActive ? (
            sortDirection === "asc" ? (
              <ArrowUp className="h-4 w-4" />
            ) : (
              <ArrowDown className="h-4 w-4" />
            )
          ) : (
            <ArrowUpDown className="h-4 w-4 opacity-50" />
          )}
        </div>
      </TableHead>
    )
  }

  // Bulk actions
  const toggleReportSelection = (reportId: string) => {
    const newSet = new Set(selectedReportIds)
    if (newSet.has(reportId)) {
      newSet.delete(reportId)
    } else {
      newSet.add(reportId)
    }
    setSelectedReportIds(newSet)
  }

  const toggleSelectPeriodReports = (periodReports: Report[]) => {
    const periodReportIds = periodReports.map(r => r.id)
    const allSelected = periodReportIds.every(id => selectedReportIds.has(id))
    
    const newSet = new Set(selectedReportIds)
    if (allSelected) {
      // Deselect all reports from this period
      periodReportIds.forEach(id => newSet.delete(id))
    } else {
      // Select all reports from this period
      periodReportIds.forEach(id => newSet.add(id))
    }
    setSelectedReportIds(newSet)
  }

  const toggleSelectYearReports = (year: string) => {
    const yearReports = Object.values(groupedReports[year]).flatMap(period => period.reports)
    const yearReportIds = yearReports.map(r => r.id)
    const allSelected = yearReportIds.every(id => selectedReportIds.has(id))
    
    const newSet = new Set(selectedReportIds)
    if (allSelected) {
      // Deselect all reports from this year
      yearReportIds.forEach(id => newSet.delete(id))
    } else {
      // Select all reports from this year
      yearReportIds.forEach(id => newSet.add(id))
    }
    setSelectedReportIds(newSet)
  }

  const handleBulkAction = async (action: "publish" | "unpublish" | "delete" | "download") => {
    if (selectedReportIds.size === 0) return

    // Show confirmation dialog for delete action
    if (action === "delete") {
      setIsBulkDeleteDialogOpen(true)
      return
    }

    const actionLabels = {
      publish: "publicar",
      unpublish: "despublicar",
      delete: "eliminar",
      download: "descargar"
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
        sileo.error({ title: error.error || `Error al ${actionLabels[action]} reportes` })
        return
      }

      const result = await response.json()
      sileo.success({ title: result.message })
      setSelectedReportIds(new Set())
      fetchReports()
    } catch (error) {
      console.error(`Error performing bulk ${action}:`, error)
      sileo.error({ title: `Ocurrió un error al ${actionLabels[action]} reportes` })
    } finally {
      setIsBulkActionInProgress(false)
    }
  }

  const confirmBulkDelete = async () => {
    if (selectedReportIds.size === 0) return

    setIsBulkActionInProgress(true)
    setIsBulkDeleteDialogOpen(false)

    try {
      const response = await fetch("/api/reports/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportIds: Array.from(selectedReportIds),
          action: "delete",
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        sileo.error({ title: error.error || "Error al eliminar reportes" })
        return
      }

      const result = await response.json()
      sileo.success({ title: result.message })
      setSelectedReportIds(new Set())
      fetchReports()
    } catch (error) {
      console.error("Error performing bulk delete:", error)
      sileo.error({ title: "Ocurrió un error al eliminar reportes" })
    } finally {
      setIsBulkActionInProgress(false)
    }
  }

  const handleBulkDownload = async (reportIds: string[]) => {
    if (reportIds.length === 0) return

    setIsBulkActionInProgress(true)
    try {
      // Filter only published reports for download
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
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reportIds: reportsToDownload.map(r => r.id)
        }),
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
      // Check if report is published
      const report = reports.find(r => r.id === reportId)
      if (report && report.status !== "PUBLISHED") {
        sileo.error({ title: 'Solo se pueden descargar reportes publicados' })
        return
      }

      const response = await fetch(`/api/reports/${reportId}/download`)
      if (response.ok) {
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

        sileo.success({ title: 'Reporte descargado exitosamente' })
      } else {
        const error = await response.json()
        sileo.error({ title: error.error || 'Error al descargar el reporte' })
      }
    } catch (error) {
      console.error('Error downloading report:', error)
      sileo.error({ title: 'Ocurrió un error al descargar el reporte' })
    }
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Reportes Mensuales" }]} />
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Reportes Mensuales</h1>
          <p className="text-muted-foreground mt-2">Crear y administrar reportes de actividades</p>
        </div>
        <Link href="/dashboard/reports/new" className="w-full sm:w-auto">
          <Button className="w-full sm:w-auto">
            <Plus className="mr-2 h-4 w-4" />
            Nuevo Reporte
          </Button>
        </Link>
      </div>

      {/* Quick Status Summary Cards */}
      {statusCounts && (
        <div className="grid grid-cols-3 gap-3">
          <button
            onClick={() => setAdvancedFilters({ ...advancedFilters, status: "ALL" })}
            className={`p-3 rounded-lg border text-left transition-all ${
              advancedFilters.status === "ALL"
                ? "border-primary bg-primary/5 shadow-sm"
                : "border-border hover:border-muted-foreground hover:bg-accent/50"
            }`}
          >
            <div className="text-2xl font-bold">{statusCounts.total}</div>
            <div className="text-xs text-muted-foreground mt-0.5">Total de reportes</div>
          </button>
          <button
            onClick={() => setAdvancedFilters({ ...advancedFilters, status: "DRAFT" })}
            className={`p-3 rounded-lg border text-left transition-all ${
              advancedFilters.status === "DRAFT"
                ? "border-amber-500 bg-amber-50 dark:bg-amber-900/20 shadow-sm"
                : "border-border hover:border-amber-400 hover:bg-amber-50/50 dark:hover:bg-amber-900/10"
            }`}
          >
            <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">{statusCounts.drafts}</div>
            <div className="text-xs text-muted-foreground mt-0.5">Borradores pendientes</div>
          </button>
          <button
            onClick={() => setAdvancedFilters({ ...advancedFilters, status: "PUBLISHED" })}
            className={`p-3 rounded-lg border text-left transition-all ${
              advancedFilters.status === "PUBLISHED"
                ? "border-green-500 bg-green-50 dark:bg-green-900/20 shadow-sm"
                : "border-border hover:border-green-400 hover:bg-green-50/50 dark:hover:bg-green-900/10"
            }`}
          >
            <div className="text-2xl font-bold text-green-600 dark:text-green-400">{statusCounts.published}</div>
            <div className="text-xs text-muted-foreground mt-0.5">Publicados</div>
          </button>
        </div>
      )}

      {error && (
        <div className="text-center py-12">
          <p className="text-destructive mb-4">{error}</p>
          <Button onClick={fetchReports}>Reintentar</Button>
        </div>
      )}

      {!error && isLoading && <ReportListSkeleton />}

      {!error && !isLoading && (
        <>
          {/* Search, Status Tabs and Filter UI */}
          <div className="space-y-3 mb-6">
            {/* Status Quick Tabs */}
            <div className="flex gap-1 bg-muted p-1 rounded-lg w-full sm:w-auto sm:inline-flex">
              {[
                { value: "ALL", label: "Todos" },
                { value: "DRAFT", label: "Borradores" },
                { value: "PUBLISHED", label: "Publicados" },
              ].map((tab) => (
                <button
                  key={tab.value}
                  onClick={() => {
                    setAdvancedFilters({ ...advancedFilters, status: tab.value })
                    setCurrentPage(1)
                  }}
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-sm font-medium transition-all flex-1 sm:flex-none justify-center ${
                    advancedFilters.status === tab.value
                      ? "bg-background shadow-sm text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                  {statusCounts && (
                    <span className={`text-xs rounded-full px-1.5 py-0.5 font-normal ${
                      advancedFilters.status === tab.value
                        ? tab.value === "DRAFT"
                          ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400"
                          : tab.value === "PUBLISHED"
                          ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400"
                          : "bg-muted text-muted-foreground"
                        : "bg-background/60 text-muted-foreground"
                    }`}>
                      {tab.value === "ALL" ? statusCounts.total : tab.value === "DRAFT" ? statusCounts.drafts : statusCounts.published}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Search and Advanced Filters */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 sm:max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <Input
                  placeholder="Buscar por cliente, proyecto o consultor..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9"
                />
              </div>
              <div className="flex gap-2">
                <AdvancedFilterDialog
                  filters={advancedFilters}
                  onFiltersChange={handleFiltersChange}
                  onClearFilters={handleClearAllFilters}
                />
                {(searchTerm || advancedFilters.status !== "ALL" || advancedFilters.startMonth || advancedFilters.startYear || advancedFilters.endMonth || advancedFilters.endYear || (advancedFilters.consultantIds && advancedFilters.consultantIds.length > 0) || (advancedFilters.clientIds && advancedFilters.clientIds.length > 0)) && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleClearAllFilters}
                  >
                    Limpiar todo
                  </Button>
                )}
              </div>
            </div>

            {/* Active Filter Badges */}
            <ActiveFilterBadges
              filters={advancedFilters}
              onRemoveFilter={handleRemoveFilter}
            />
          </div>

          {/* Bulk Actions Toolbar */}
          {selectedReportIds.size > 0 && (
            <Card className="border-l-4 border-l-primary bg-muted/50 shadow-sm">
              <CardContent className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 p-3 sm:py-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-blue-100 dark:bg-blue-900/50 rounded-md">
                      <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-blue-900 dark:text-blue-100">
                        {selectedReportIds.size} reporte{selectedReportIds.size > 1 ? 's' : ''} seleccionado{selectedReportIds.size > 1 ? 's' : ''}
                      </div>
                      <div className="text-xs text-blue-600 dark:text-blue-400">
                        Elige una acción para aplicar
                      </div>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedReportIds(new Set())}
                    className="bg-white dark:bg-gray-800"
                  >
                    Cancelar selección
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => handleBulkAction("publish")}
                    disabled={isBulkActionInProgress}
                    className="flex-1 sm:flex-none"
                  >
                    <FileCheck className="h-4 w-4 mr-2" />
                    Publicar
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleBulkAction("download")}
                    disabled={isBulkActionInProgress}
                    className="flex-1 sm:flex-none bg-white dark:bg-gray-800"
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Descargar
                  </Button>
                  {can("reports", "unpublish") && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleBulkAction("unpublish")}
                      disabled={isBulkActionInProgress}
                      className="flex-1 sm:flex-none"
                    >
                      <RotateCcw className="h-4 w-4 mr-2" />
                      Despublicar
                    </Button>
                  )}
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleBulkAction("delete")}
                    disabled={isBulkActionInProgress}
                    className="flex-1 sm:flex-none"
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Eliminar
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Grouped Reports View */}
          {totalCount === 0 && !searchTerm && advancedFilters.status === "ALL" && !advancedFilters.startMonth && !advancedFilters.startYear && !advancedFilters.endMonth && !advancedFilters.endYear && (!advancedFilters.consultantIds || advancedFilters.consultantIds.length === 0) && (!advancedFilters.clientIds || advancedFilters.clientIds.length === 0) ? (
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
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-16">
                <div className="rounded-full bg-muted p-6 mb-4">
                  <FileText className="h-12 w-12 text-muted-foreground" />
                </div>
                <h3 className="text-lg font-semibold mb-2">No se encontraron reportes</h3>
                <p className="text-muted-foreground text-center max-w-md mb-6">
                  No hay reportes que coincidan con los filtros aplicados. Intenta ajustar los criterios de búsqueda.
                </p>
                <Button variant="outline" onClick={handleClearAllFilters}>
                  Limpiar Filtros
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-6">
              {sortedYears.map(year => {
                const yearPeriods = Object.keys(groupedReports[year])
                const allExpanded = yearPeriods.every(p => expandedPeriods.has(p))
                const yearReports = Object.values(groupedReports[year]).flatMap(period => period.reports)
                const yearReportIds = yearReports.map(r => r.id)
                const allYearSelected = yearReportIds.every(id => selectedReportIds.has(id))
                
                return (
                  <div key={year} className="space-y-4">
                    <div className="flex items-center gap-3 p-4 bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-900/50 dark:to-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700">
                      <Checkbox
                        checked={yearReportIds.length > 0 && allYearSelected}
                        onChange={() => toggleSelectYearReports(year)}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Seleccionar todos los reportes de ${year}`}
                      />
                      <div 
                        className="flex items-center gap-3 flex-1 cursor-pointer hover:opacity-80 transition-opacity"
                        onClick={() => toggleYear(year)}
                      >
                        <div className="p-2 bg-white dark:bg-slate-800 rounded-md shadow-sm">
                          {allExpanded ? (
                            <ChevronDown className="h-5 w-5 text-slate-600 dark:text-slate-400" />
                          ) : (
                            <ChevronRight className="h-5 w-5 text-slate-600 dark:text-slate-400" />
                          )}
                        </div>
                        <div className="p-2 bg-white dark:bg-slate-800 rounded-md shadow-sm">
                          <FileText className="h-5 w-5 text-slate-600 dark:text-slate-400" />
                        </div>
                        <div>
                          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{year}</h2>
                          <span className="text-sm text-slate-600 dark:text-slate-400">
                            {yearReports.length} reportes en total
                          </span>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleBulkDownload(yearReportIds)
                        }}
                        title="Descargar todos los reportes del año"
                      >
                        <Download className="h-4 w-4 mr-2" />
                        Descargar Año
                      </Button>
                    </div>

                  {Object.entries(groupedReports[year])
                    .sort((a, b) => b[0].localeCompare(a[0])) // Sort months descending
                    .map(([periodKey, { label, reports: periodReports }]) => {
                      const periodReportIds = periodReports.map(r => r.id)
                      const allPeriodSelected = periodReportIds.every(id => selectedReportIds.has(id))
                      
                      return (
                        <Card key={periodKey} className="transition-all duration-200 hover:shadow-md">
                          <CardHeader className="hover:bg-accent/50 transition-all duration-200 p-3 sm:p-6">
                            <CardTitle className="text-base sm:text-lg">
                              {/* Desktop Layout */}
                              <div className="hidden sm:flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                  <Checkbox
                                    checked={periodReportIds.length > 0 && allPeriodSelected}
                                    onChange={() => toggleSelectPeriodReports(periodReports)}
                                    onClick={(e) => e.stopPropagation()}
                                    aria-label={`Seleccionar todos los reportes de ${label}`}
                                  />
                                  <div
                                    className="flex items-center gap-3 cursor-pointer flex-1"
                                    onClick={() => togglePeriod(periodKey)}
                                  >
                                    <div className="p-1.5 rounded-md bg-primary/10">
                                      {expandedPeriods.has(periodKey) ? (
                                        <ChevronDown className="h-5 w-5" />
                                      ) : (
                                        <ChevronRight className="h-5 w-5" />
                                      )}
                                    </div>
                                    <span className="font-semibold">{label}</span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleBulkDownload(periodReportIds)
                                    }}
                                    title="Descargar reportes del mes"
                                  >
                                    <Download className="h-4 w-4" />
                                  </Button>
                                  <Badge variant="info" className="px-3 py-1">
                                    {periodReports.length} reporte{periodReports.length !== 1 ? 's' : ''}
                                  </Badge>
                                </div>
                              </div>

                              {/* Mobile Layout */}
                              <div className="sm:hidden space-y-3">
                                <div className="flex items-center justify-between">
                                  <div
                                    className="flex items-center gap-2 cursor-pointer flex-1"
                                    onClick={() => togglePeriod(periodKey)}
                                  >
                                    <div className="p-1 rounded-md bg-primary/10">
                                      {expandedPeriods.has(periodKey) ? (
                                        <ChevronDown className="h-5 w-5" />
                                      ) : (
                                        <ChevronRight className="h-5 w-5" />
                                      )}
                                    </div>
                                    <span className="font-semibold">{label}</span>
                                  </div>
                                  <Badge variant="info" className="px-2 py-1 text-xs">
                                    {periodReports.length} reporte{periodReports.length !== 1 ? 's' : ''}
                                  </Badge>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Checkbox
                                    checked={periodReportIds.length > 0 && allPeriodSelected}
                                    onChange={() => toggleSelectPeriodReports(periodReports)}
                                    onClick={(e) => e.stopPropagation()}
                                    aria-label={`Seleccionar todos los reportes de ${label}`}
                                  />
                                  <span className="text-xs text-muted-foreground">Seleccionar todos</span>
                                  <div className="flex-1" />
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleBulkDownload(periodReportIds)
                                    }}
                                    title="Descargar reportes del mes"
                                    className="h-8"
                                  >
                                    <Download className="h-4 w-4 mr-1" />
                                    Descargar
                                  </Button>
                                </div>
                              </div>
                            </CardTitle>
                          </CardHeader>
                        {expandedPeriods.has(periodKey) && (
                          <CardContent>
                            {/* Desktop Table View */}
                            <div className="hidden md:block">
                              <Table>
                                <TableHeader>
                                  <TableRow>
                                    <TableHead className="w-12">
                                      <Checkbox
                                        checked={periodReportIds.length > 0 && allPeriodSelected}
                                        onChange={() => toggleSelectPeriodReports(periodReports)}
                                        aria-label={`Seleccionar todos los reportes de ${label}`}
                                      />
                                    </TableHead>
                                    <SortableHeader field="client">Cliente</SortableHeader>
                                    <TableHead>Proyecto</TableHead>
                                    <SortableHeader field="consultant">Consultor</SortableHeader>
                                    <TableHead>Actividades</TableHead>
                                    <SortableHeader field="hours">Horas</SortableHeader>
                                    <SortableHeader field="status">Estado</SortableHeader>
                                    <TableHead className="text-right">Acciones</TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {periodReports.map((report) => (
                                    <TableRow 
                                      key={report.id} 
                                      className="cursor-pointer transition-colors hover:bg-accent/50"
                                      onClick={() => router.push(`/dashboard/reports/${report.id}`)}
                                    >
                                      <TableCell onClick={(e) => e.stopPropagation()}>
                                        <Checkbox
                                          checked={selectedReportIds.has(report.id)}
                                          onChange={() => toggleReportSelection(report.id)}
                                          aria-label={`Seleccionar reporte de ${report.client.name}`}
                                        />
                                      </TableCell>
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
                                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                                        <div className="flex justify-end gap-2">
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => handleDownloadSingleReport(report.id)}
                                            aria-label={report.status === "PUBLISHED" ? "Descargar reporte" : "Solo se pueden descargar reportes publicados"}
                                            title={report.status === "PUBLISHED" ? "Descargar reporte" : "Solo se pueden descargar reportes publicados"}
                                            disabled={report.status !== "PUBLISHED"}
                                          >
                                            <Download className={`h-4 w-4 ${report.status === "PUBLISHED" ? "text-green-600" : "text-muted-foreground"}`} />
                                          </Button>
                                          {canDeleteReport(report) && (
                                            <Button
                                              variant="ghost"
                                              size="sm"
                                              onClick={() => openDeleteDialog(report)}
                                              aria-label="Eliminar reporte"
                                              title="Eliminar reporte"
                                            >
                                              <Trash2 className="h-4 w-4 text-destructive" />
                                            </Button>
                                          )}
                                        </div>
                                      </TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </div>

                            {/* Mobile Card View */}
                            <div className="md:hidden space-y-3">
                              {periodReports.map((report) => (
                                <Card
                                  key={report.id}
                                  className="transition-all hover:shadow-md overflow-hidden"
                                >
                                  <CardContent className="p-0">
                                    {/* Header Section */}
                                    <div className="flex items-center justify-between p-3 bg-muted/30 border-b">
                                      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                        <Checkbox
                                          checked={selectedReportIds.has(report.id)}
                                          onChange={() => toggleReportSelection(report.id)}
                                          aria-label={`Seleccionar reporte de ${report.client.name}`}
                                        />
                                        <Badge variant={report.status === "PUBLISHED" ? "success" : "warning"}>
                                          {report.status === "PUBLISHED" ? (
                                            <>
                                              <FileCheck className="h-3 w-3 mr-1" />
                                              Publicado
                                            </>
                                          ) : (
                                            "Borrador"
                                          )}
                                        </Badge>
                                      </div>
                                      <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-8 w-8 p-0 hover:bg-green-100 dark:hover:bg-green-900/20"
                                          onClick={() => handleDownloadSingleReport(report.id)}
                                          aria-label="Descargar reporte"
                                          title="Descargar reporte"
                                        >
                                          <Download className="h-4 w-4" />
                                        </Button>
                                        {canDeleteReport(report) && (
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-8 w-8 p-0 hover:bg-red-100 dark:hover:bg-red-900/20"
                                            onClick={() => openDeleteDialog(report)}
                                            aria-label="Eliminar reporte"
                                            title="Eliminar reporte"
                                          >
                                            <Trash2 className="h-4 w-4" />
                                          </Button>
                                        )}
                                      </div>
                                    </div>

                                    {/* Content Section - Clickable */}
                                    <div
                                      className="p-4 space-y-3 cursor-pointer active:bg-muted/50"
                                      onClick={() => router.push(`/dashboard/reports/${report.id}`)}
                                    >
                                      {/* Client */}
                                      <div>
                                        <div className="text-xs text-muted-foreground mb-1">Cliente</div>
                                        <div className="font-semibold text-base">{report.client.name}</div>
                                      </div>

                                      {/* Project and Consultant */}
                                      <div className="grid grid-cols-2 gap-3">
                                        <div>
                                          <div className="text-xs text-muted-foreground mb-1">Proyecto</div>
                                          <div className="font-medium text-sm truncate">{report.project.name}</div>
                                        </div>
                                        <div>
                                          <div className="text-xs text-muted-foreground mb-1">Consultor</div>
                                          <div className="font-medium text-sm truncate">{report.consultant.name}</div>
                                        </div>
                                      </div>

                                      {/* Stats */}
                                      <div className="flex gap-3 pt-3 border-t">
                                        <div className="flex-1">
                                          <div className="text-xs text-muted-foreground mb-1">Actividades</div>
                                          <div className="font-bold text-2xl">{report._count.activities}</div>
                                        </div>
                                        <div className="flex-1">
                                          <div className="text-xs text-muted-foreground mb-1">Horas</div>
                                          <div className="font-bold text-2xl">{report.totalHours.toFixed(2)}</div>
                                        </div>
                                      </div>
                                    </div>
                                  </CardContent>
                                </Card>
                              ))}
                            </div>
                          </CardContent>
                        )}
                      </Card>
                    )}
                  )}
                </div>
                )
              })}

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

      {/* Bulk Delete Confirmation Dialog */}
      <Dialog open={isBulkDeleteDialogOpen} onOpenChange={setIsBulkDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar Reportes Seleccionados</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de que deseas eliminar {selectedReportIds.size} reporte{selectedReportIds.size !== 1 ? 's' : ''}? Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <div className="bg-destructive/10 border border-destructive/20 rounded-md p-4">
              <div className="flex items-start gap-3">
                <Trash2 className="h-5 w-5 text-destructive flex-shrink-0 mt-0.5" />
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-destructive">Advertencia</p>
                  <p className="text-sm text-muted-foreground">
                    Se eliminarán permanentemente <strong>{selectedReportIds.size}</strong> reporte{selectedReportIds.size !== 1 ? 's' : ''} junto con todas sus actividades asociadas.
                  </p>
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsBulkDeleteDialogOpen(false)}
              disabled={isBulkActionInProgress}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={confirmBulkDelete}
              disabled={isBulkActionInProgress}
            >
              {isBulkActionInProgress ? "Eliminando..." : "Eliminar Permanentemente"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
