"use client"

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Download, FileText, ArrowUpDown, Calendar as CalendarIcon, FileBarChart } from "lucide-react"
import Link from "next/link"
import * as XLSX from "xlsx"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { format } from "date-fns"
import type { DateRange } from "react-day-picker"
import { Skeleton } from "@/components/ui/skeleton"

interface Report {
  id: string
  period: string
  month: number
  year: number
  status: string
  totalHours: number
  project: {
    id: string
    name: string
  }
  consultant: {
    id: string
    name: string
  }
  pdfPath: string | null
}

export default function ClientReportsPage() {
  const [reports, setReports] = useState<Report[]>([])
  const [loading, setLoading] = useState(true)
  const [projectFilter, setProjectFilter] = useState("all")
  const [sortBy, setSortBy] = useState("date-desc")
  const [dateRange, setDateRange] = useState<DateRange | undefined>()

  useEffect(() => {
    fetchReports()
  }, [])

  const fetchReports = async () => {
    try {
      const response = await fetch("/api/reports")
      if (response.ok) {
        const data = await response.json()
        setReports(data.reports || [])
      }
    } catch (error) {
      console.error("Error fetching reports:", error)
    } finally {
      setLoading(false)
    }
  }

  const exportReportsToCSV = () => {
    const exportData = reports.map((report) => ({
      "Project": report.project.name,
      "Period": report.period,
      "Total Hours": report.totalHours.toFixed(2),
      "Consultant": report.consultant.name,
      "Status": report.status,
    }))

    const worksheet = XLSX.utils.json_to_sheet(exportData)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, "Reports")

    const fileName = `reports-${new Date().toISOString().split("T")[0]}.csv`
    XLSX.writeFile(workbook, fileName, { bookType: "csv" })
  }

  // Get unique projects for filter
  const projects = Array.from(
    new Map(reports.map((r) => [r.project.id, r.project])).values()
  )

  // Filter and sort reports
  const filteredAndSortedReports = reports
    .filter((r) => projectFilter === "all" || r.project.id === projectFilter)
    .filter((r) => {
      if (!dateRange?.from) return true
      const reportDate = new Date(r.year, r.month - 1)
      return (
        reportDate >= dateRange.from &&
        (!dateRange.to || reportDate <= dateRange.to)
      )
    })
    .sort((a, b) => {
      switch (sortBy) {
        case "date-desc":
          return b.year - a.year || b.month - a.month
        case "date-asc":
          return a.year - b.year || a.month - b.month
        case "hours-desc":
          return b.totalHours - a.totalHours
        case "hours-asc":
          return a.totalHours - b.totalHours
        default:
          return 0
      }
    })

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-start">
          <div>
            <Skeleton className="h-10 w-64 mb-2" />
            <Skeleton className="h-5 w-80" />
          </div>
          <Skeleton className="h-10 w-32" />
        </div>

        <div className="flex gap-4 items-center flex-wrap">
          <Skeleton className="h-10 w-[200px]" />
          <Skeleton className="h-10 w-[240px]" />
          <Skeleton className="h-10 w-[180px]" />
        </div>

        <div className="space-y-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="p-6">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <Skeleton className="h-6 w-48" />
                    <Skeleton className="h-6 w-20" />
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {[1, 2, 3, 4].map((j) => (
                      <div key={j}>
                        <Skeleton className="h-4 w-20 mb-1" />
                        <Skeleton className="h-5 w-24" />
                      </div>
                    ))}
                  </div>
                </div>
                <Skeleton className="h-9 w-32" />
              </div>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3">
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold break-words">Monthly Reports</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">
            View and download your project reports
          </p>
        </div>
        {reports.length > 0 && (
          <Button variant="outline" onClick={exportReportsToCSV} className="w-full sm:w-auto flex-shrink-0">
            <Download className="h-4 w-4 mr-2" />
            <span className="hidden sm:inline">Export Reports</span>
            <span className="sm:hidden">Export</span>
          </Button>
        )}
      </div>

      {reports.length === 0 ? (
        <Card>
          <div className="p-12 text-center">
            <FileBarChart className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-semibold mb-2">No reports yet</h3>
            <p className="text-sm text-muted-foreground">
              Monthly reports will appear here once they are published
            </p>
          </div>
        </Card>
      ) : (
        <>
          {/* Filter Controls */}
          <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-stretch sm:items-center">
            <Select value={projectFilter} onValueChange={setProjectFilter}>
              <SelectTrigger className="w-full sm:w-[200px]">
                <SelectValue placeholder="All Projects" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Projects</SelectItem>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full sm:w-[240px] justify-start text-left font-normal">
                  <CalendarIcon className="mr-2 h-4 w-4 flex-shrink-0" />
                  <span className="truncate">
                    {dateRange?.from ? (
                      dateRange.to ? (
                        <>
                          {format(dateRange.from, "MMM yyyy")} -{" "}
                          {format(dateRange.to, "MMM yyyy")}
                        </>
                      ) : (
                        format(dateRange.from, "MMM yyyy")
                      )
                    ) : (
                      "Date Range"
                    )}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="range"
                  selected={dateRange}
                  onSelect={setDateRange}
                  numberOfMonths={2}
                  className="hidden sm:block"
                />
                <Calendar
                  mode="range"
                  selected={dateRange}
                  onSelect={setDateRange}
                  numberOfMonths={1}
                  className="sm:hidden"
                />
              </PopoverContent>
            </Popover>

            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <ArrowUpDown className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date-desc">Newest First</SelectItem>
                <SelectItem value="date-asc">Oldest First</SelectItem>
                <SelectItem value="hours-desc">Most Hours</SelectItem>
                <SelectItem value="hours-asc">Least Hours</SelectItem>
              </SelectContent>
            </Select>

            {(projectFilter !== "all" || dateRange || sortBy !== "date-desc") && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full sm:w-auto"
                onClick={() => {
                  setProjectFilter("all")
                  setDateRange(undefined)
                  setSortBy("date-desc")
                }}
              >
                Clear Filters
              </Button>
            )}
          </div>

          <div>
            {filteredAndSortedReports.length === 0 ? (
              <Card>
                <div className="p-12 text-center">
                  <FileText className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
                  <h3 className="text-lg font-semibold mb-2">No reports found</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Try adjusting your filters or date range
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setProjectFilter("all")
                      setDateRange(undefined)
                      setSortBy("date-desc")
                    }}
                  >
                    Clear All Filters
                  </Button>
                </div>
              </Card>
            ) : (
              filteredAndSortedReports.map(report => (
            <Link key={report.id} href={`/dashboard/client-portal/reports/${report.id}`} className="block mb-4">
              <Card className="p-4 sm:p-6 hover:border-primary transition-colors cursor-pointer">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-0">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2 flex-wrap">
                      <h3 className="font-semibold text-base sm:text-lg line-clamp-1">{report.project.name}</h3>
                      <Badge variant={report.status === "PUBLISHED" ? "success" : "warning"}>
                        {report.status}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 text-sm">
                      <div>
                        <span className="text-muted-foreground text-xs">Period</span>
                        <p className="font-medium">{report.period}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground text-xs">Total Hours</span>
                        <p className="font-medium">{report.totalHours.toFixed(2)}h</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground text-xs">Consultant</span>
                        <p className="font-medium truncate">{report.consultant.name}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground text-xs">Status</span>
                        <p className="font-medium capitalize">{report.status.toLowerCase()}</p>
                      </div>
                    </div>
                  </div>
                  {report.pdfPath && report.status === "PUBLISHED" && (
                    <Button
                      variant="outline"
                      size="sm"
                      asChild
                      onClick={(e) => e.stopPropagation()}
                      className="w-full sm:w-auto sm:ml-4 flex-shrink-0"
                    >
                      <a href={report.pdfPath} download>
                        <Download className="h-4 w-4 mr-2" />
                        <span className="hidden sm:inline">Download PDF</span>
                        <span className="sm:hidden">Download</span>
                      </a>
                    </Button>
                  )}
                </div>
              </Card>
            </Link>
              ))
            )}
          </div>
        </>
      )}
    </div>
  )
}
