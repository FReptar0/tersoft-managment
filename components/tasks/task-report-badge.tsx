"use client"

import { useEffect, useState, useCallback } from "react"
import { Badge } from "@/components/ui/badge"
import { FileText, ExternalLink, Loader2 } from "lucide-react"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Button } from "@/components/ui/button"
import { useRouter } from "next/navigation"

type TaskReportBadgeProps = {
  taskId: string
  // If true, loads data immediately on mount. If false (default), loads on demand when opened
  preload?: boolean
}

export function TaskReportBadge({ taskId, preload = false }: TaskReportBadgeProps) {
  const router = useRouter()
  const [reportData, setReportData] = useState<{
    count: number
    reports: Array<{ reportId: string; period: string; client: string; project: string; month: number; year: number }>
  } | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [hasFetched, setHasFetched] = useState(false)
  const [isOpen, setIsOpen] = useState(false)

  const fetchReportData = useCallback(async () => {
    if (hasFetched || isLoading) return
    
    setIsLoading(true)
    try {
      const response = await fetch(`/api/tasks/${taskId}/reports`)
      if (response.ok) {
        const data = await response.json()
        setReportData(data)
      }
    } catch (error) {
      console.error("Error fetching task report count:", error)
    } finally {
      setIsLoading(false)
      setHasFetched(true)
    }
  }, [taskId, hasFetched, isLoading])

  // Only preload if explicitly requested (for detail panel)
  useEffect(() => {
    if (preload && !hasFetched) {
      fetchReportData()
    }
  }, [preload, hasFetched, fetchReportData])

  // Fetch on open if not already loaded
  const handleOpenChange = (open: boolean) => {
    setIsOpen(open)
    if (open && !hasFetched) {
      fetchReportData()
    }
  }

  // Show loading state or badge based on data
  const renderBadgeContent = () => {
    if (isLoading) {
      return (
        <Badge variant="default" className="gap-1 cursor-pointer">
          <Loader2 className="h-3 w-3 animate-spin" />
          Cargando...
        </Badge>
      )
    }

    if (!reportData || reportData.count === 0) {
      return (
        <Badge variant="default" className="gap-1 cursor-pointer hover:bg-primary/80">
          <FileText className="h-3 w-3" />
          Ver reportes
        </Badge>
      )
    }

    return (
      <Badge variant="info" className="gap-1 cursor-pointer hover:bg-blue-600">
        <FileText className="h-3 w-3" />
        En {reportData.count} {reportData.count === 1 ? "reporte" : "reportes"}
      </Badge>
    )
  }

  const handleReportClick = (reportId: string) => {
    setIsOpen(false)
    router.push(`/dashboard/reports/${reportId}`)
  }

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        {renderBadgeContent()}
      </PopoverTrigger>
      <PopoverContent className="w-80" align="start">
        <div className="space-y-3">
          {isLoading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              <span className="ml-2 text-sm text-muted-foreground">Cargando reportes...</span>
            </div>
          ) : !reportData || reportData.count === 0 ? (
            <div className="text-center py-4">
              <FileText className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">Esta tarea no está en ningún reporte</p>
            </div>
          ) : (
            <>
              <div>
                <h4 className="font-semibold text-sm">Tus reportes con esta tarea</h4>
                <p className="text-xs text-muted-foreground">Haz clic para abrir</p>
              </div>
              <div className="space-y-2 max-h-[300px] overflow-y-auto">
                {reportData.reports.map((report) => (
                  <Button
                    key={report.reportId}
                    variant="outline"
                    className="w-full justify-between text-left h-auto py-2"
                    onClick={() => handleReportClick(report.reportId)}
                  >
                    <div className="flex flex-col items-start gap-1">
                      <span className="font-medium text-sm">{report.period}</span>
                      <span className="text-xs text-muted-foreground">{report.project}</span>
                    </div>
                    <ExternalLink className="h-4 w-4 text-muted-foreground" />
                  </Button>
                ))}
              </div>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
