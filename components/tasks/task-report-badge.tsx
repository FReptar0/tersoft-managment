"use client"

import { useEffect, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { FileText, ExternalLink } from "lucide-react"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Button } from "@/components/ui/button"
import { useRouter } from "next/navigation"

type TaskReportBadgeProps = {
  taskId: string
}

export function TaskReportBadge({ taskId }: TaskReportBadgeProps) {
  const router = useRouter()
  const [reportData, setReportData] = useState<{
    count: number
    reports: Array<{ reportId: string; period: string; client: string; project: string; month: number; year: number }>
  } | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [hasFetched, setHasFetched] = useState(false)
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    // Only fetch once per taskId
    if (hasFetched) return

    const fetchReportCount = async () => {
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
    }

    fetchReportCount()
  }, [taskId, hasFetched])

  if (isLoading || !reportData || reportData.count === 0) {
    return null
  }

  const handleReportClick = (reportId: string) => {
    setIsOpen(false)
    router.push(`/dashboard/reports/${reportId}`)
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Badge variant="info" className="gap-1 cursor-pointer hover:bg-blue-600">
          <FileText className="h-3 w-3" />
          En {reportData.count} {reportData.count === 1 ? "reporte" : "reportes"}
        </Badge>
      </PopoverTrigger>
      <PopoverContent className="w-80" align="start">
        <div className="space-y-3">
          <div>
            <h4 className="font-semibold text-sm">Tus reportes con esta tarea</h4>
            <p className="text-xs text-muted-foreground">Haz clic para abrir</p>
          </div>
          <div className="space-y-2">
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
        </div>
      </PopoverContent>
    </Popover>
  )
}
