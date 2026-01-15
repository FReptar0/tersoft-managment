"use client"

import { useEffect, useState, useMemo } from "react"
import { useParams, useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ArrowLeft, Download, Calendar, Clock, User, TrendingUp, BarChart3 } from "lucide-react"
import Link from "next/link"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import * as XLSX from "xlsx"
import { Skeleton } from "@/components/ui/skeleton"

interface Activity {
  id: string
  day: number
  hours: number
  description: string
}

interface Report {
  id: string
  period: string
  month: number
  year: number
  status: string
  totalHours: number
  pdfPath: string | null
  project: {
    id: string
    name: string
    description: string | null
  }
  consultant: {
    id: string
    name: string
    email: string
  }
  client: {
    id: string
    name: string
  }
  activities: Activity[]
}

export default function ClientReportDetailPage() {
  const params = useParams()
  const router = useRouter()
  const [report, setReport] = useState<Report | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchReport()
  }, [params.id])

  const fetchReport = async () => {
    try {
      const response = await fetch(`/api/reports/${params.id}`)
      if (response.ok) {
        const data = await response.json()
        setReport(data)
      } else if (response.status === 403) {
        alert("You don't have access to this report")
        router.push("/dashboard/client-portal/reports")
      }
    } catch (error) {
      console.error("Error fetching report:", error)
    } finally {
      setLoading(false)
    }
  }

  // Group activities by day
  const activitiesByDay = useMemo(() => {
    if (!report) return {}
    return report.activities.reduce((acc, activity) => {
      if (!acc[activity.day]) {
        acc[activity.day] = []
      }
      acc[activity.day].push(activity)
      return acc
    }, {} as Record<number, Activity[]>)
  }, [report])

  // Prepare chart data
  const chartData = useMemo(() => {
    return Object.entries(activitiesByDay)
      .map(([day, activities]) => ({
        day: `Day ${day}`,
        hours: activities.reduce((sum, a) => sum + a.hours, 0),
      }))
      .sort((a, b) => {
        const dayA = parseInt(a.day.replace("Day ", ""))
        const dayB = parseInt(b.day.replace("Day ", ""))
        return dayA - dayB
      })
  }, [activitiesByDay])

  // Calculate weekly stats
  const weeklyStats = useMemo(() => {
    if (!report) return { avgHoursPerDay: 0, maxDay: { day: "N/A", hours: 0 }, totalDays: 0 }
    const totalDays = Object.keys(activitiesByDay).length
    const avgHoursPerDay = totalDays > 0 ? report.totalHours / totalDays : 0
    const maxDay = chartData.reduce(
      (max, curr) => (curr.hours > max.hours ? curr : max),
      chartData[0] || { day: "N/A", hours: 0 }
    )
    return { avgHoursPerDay, maxDay, totalDays }
  }, [activitiesByDay, report, chartData])

  const exportActivitiesToExcel = () => {
    if (!report) return
    const exportData = report.activities.map((activity) => ({
      "Day": activity.day,
      "Hours": activity.hours,
      "Description": activity.description,
    }))

    const worksheet = XLSX.utils.json_to_sheet(exportData)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, "Activities")

    const fileName = `${report.project.name}-${report.period}-activities.xlsx`
    XLSX.writeFile(workbook, fileName)
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-9 w-20" />
        </div>

        <div className="flex items-start justify-between">
          <div>
            <Skeleton className="h-10 w-80 mb-2" />
            <Skeleton className="h-5 w-64" />
          </div>
          <div className="flex gap-2 items-center">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-9 w-40" />
            <Skeleton className="h-9 w-40" />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-5 w-24 mb-2" />
                <Skeleton className="h-4 w-16" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-24" />
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-48 mb-2" />
            <Skeleton className="h-4 w-64" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-64 w-full" />
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-5 w-32" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-16 mb-1" />
                <Skeleton className="h-3 w-24" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  if (!report) {
    return (
      <div className="text-center py-12">
        <p>Report not found</p>
        <Link href="/dashboard/client-portal/reports">
          <Button variant="outline" className="mt-4">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Reports
          </Button>
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard/client-portal/reports">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
        </Link>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold break-words">{report.project.name}</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">Monthly Report - {report.period}</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center flex-shrink-0">
          <Badge variant={report.status === "PUBLISHED" ? "success" : "warning"} className="self-start sm:self-center">
            {report.status}
          </Badge>
          {report.activities.length > 0 && (
            <Button variant="outline" size="sm" onClick={exportActivitiesToExcel} className="w-full sm:w-auto">
              <Download className="h-4 w-4 mr-2" />
              <span className="hidden sm:inline">Export Activities</span>
              <span className="sm:hidden">Export</span>
            </Button>
          )}
          {report.pdfPath && report.status === "PUBLISHED" && (
            <Button variant="outline" size="sm" asChild className="w-full sm:w-auto">
              <a href={report.pdfPath} download>
                <Download className="h-4 w-4 mr-2" />
                <span className="hidden sm:inline">Download PDF</span>
                <span className="sm:hidden">PDF</span>
              </a>
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Hours</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{report.totalHours.toFixed(2)}h</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Period</CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{report.period}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Consultant</CardTitle>
            <User className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-lg font-bold">{report.consultant.name}</div>
          </CardContent>
        </Card>
      </div>

      {/* Hours Chart */}
      {chartData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Daily Hours Breakdown
            </CardTitle>
            <CardDescription>Hours logged per day in this reporting period</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis
                  dataKey="day"
                  className="text-xs"
                  tick={{ fill: 'hsl(var(--muted-foreground))' }}
                />
                <YAxis
                  label={{
                    value: 'Hours',
                    angle: -90,
                    position: 'insideLeft',
                    style: { fill: 'hsl(var(--muted-foreground))' }
                  }}
                  tick={{ fill: 'hsl(var(--muted-foreground))' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--background))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '6px'
                  }}
                  labelStyle={{ color: 'hsl(var(--foreground))' }}
                />
                <Bar dataKey="hours" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Weekly Stats Summary */}
      {weeklyStats.totalDays > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
                Average Daily Hours
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{weeklyStats.avgHoursPerDay.toFixed(1)}h</div>
              <p className="text-xs text-muted-foreground mt-1">Per working day</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-muted-foreground" />
                Peak Day
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{weeklyStats.maxDay?.day || "N/A"}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {weeklyStats.maxDay?.hours.toFixed(1)}h logged
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                Days Worked
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{weeklyStats.totalDays}</div>
              <p className="text-xs text-muted-foreground mt-1">In this period</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Activities Detail */}
      <Card>
        <CardHeader>
          <CardTitle>Activities Detail</CardTitle>
          <CardDescription>Complete breakdown of all activities by day</CardDescription>
        </CardHeader>
        <CardContent>
          {report.activities.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">No activities recorded</p>
          ) : (
            <div className="space-y-6">
              {Object.entries(activitiesByDay)
                .sort(([dayA], [dayB]) => Number(dayA) - Number(dayB))
                .map(([day, activities]) => (
                  <div key={day} className="border-l-2 border-primary pl-3 sm:pl-4">
                    <div className="flex items-center gap-2 mb-3 flex-wrap">
                      <span className="font-semibold text-base sm:text-lg">Day {day}</span>
                      <Badge variant="default">
                        {activities.reduce((sum, a) => sum + a.hours, 0).toFixed(1)}h
                      </Badge>
                    </div>
                    <div className="space-y-2 sm:space-y-3">
                      {activities.map((activity) => (
                        <div key={activity.id} className="bg-muted/50 p-2 sm:p-3 rounded-lg">
                          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                            <p className="text-sm flex-1">{activity.description}</p>
                            <span className="text-sm font-medium text-muted-foreground whitespace-nowrap">
                              {activity.hours.toFixed(1)}h
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
