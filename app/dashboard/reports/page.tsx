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
  const [statusFilter, setStatusFilter] = useState<string>("ALL")
  const [expandedPeriods, setExpandedPeriods] = useState<Set<string>>(new Set())
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [reportToDelete, setReportToDelete] = useState<Report | null>(null)

  const fetchReports = async () => {
    setIsLoading(true)
    setError(null)
    try {
      const response = await fetch("/api/reports")
      if (!response.ok) {
        throw new Error("Failed to load reports")
      }
      const data = await response.json()
      setReports(data)

      // Expand all periods by default
      const allPeriodKeys = new Set<string>()
      data.forEach((report: Report) => {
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

  useEffect(() => {
    fetchReports()
  }, [])

  // Filter reports
  const filteredReports = reports.filter(report => {
    const matchesSearch =
      report.client.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      report.project.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      report.consultant.name.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesStatus =
      statusFilter === "ALL" ||
      report.status === statusFilter

    return matchesSearch && matchesStatus
  })

  // Group reports by year and month
  const groupedReports = filteredReports.reduce((acc, report) => {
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
          <div className="flex gap-4 mb-6">
            <Input
              placeholder="Buscar por cliente, proyecto o consultor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="max-w-sm"
            />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Estado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Todos</SelectItem>
                <SelectItem value="PUBLISHED">Publicados</SelectItem>
                <SelectItem value="DRAFT">Borradores</SelectItem>
              </SelectContent>
            </Select>
            {(searchTerm || statusFilter !== "ALL") && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchTerm("")
                  setStatusFilter("ALL")
                }}
              >
                Limpiar filtros
              </Button>
            )}
          </div>

          {/* Grouped Reports View */}
          {reports.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No hay reportes"
              description="Crea tu primer reporte mensual para comenzar a registrar actividades y generar documentación."
              action={{
                label: "Nuevo Reporte",
                onClick: () => router.push("/dashboard/reports/new")
              }}
            />
          ) : filteredReports.length === 0 ? (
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
                                      <Badge variant={report.status === "PUBLISHED" ? "success" : "warning"}>
                                        {report.status === "PUBLISHED" ? "Publicado" : "Borrador"}
                                      </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <div className="flex justify-end gap-2">
                                        <Link href={`/dashboard/reports/${report.id}`}>
                                          <Button variant="ghost" size="sm" title="Ver reporte">
                                            <Eye className="h-4 w-4 text-blue-600" />
                                          </Button>
                                        </Link>
                                        {canDeleteReport(report) && (
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => openDeleteDialog(report)}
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
