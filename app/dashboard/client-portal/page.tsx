"use client"

import { useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { FolderKanban, FileText, Clock, AlertCircle, CheckCircle2, ListTodo, TrendingUp, Calendar } from "lucide-react"
import Link from "next/link"
import { format } from "date-fns"
import { Skeleton } from "@/components/ui/skeleton"

interface Project {
  id: string
  name: string
  description: string | null
  _count: {
    monthlyReports: number
  }
}

interface DashboardStats {
  totalProjects: number
  activeProjects: number
  totalReports: number
  totalHours: number
  tasksInProgress: number
  tasksCompleted: number
  totalTasks: number
  upcomingDeadlines: Array<{
    id: string
    name: string
    wbsCode: string | null
    status: string
    priority: string
    endDate: string | null
    daysUntilDue: number
    projectId: string
    projectName: string
    assignee: {
      id: string
      name: string
    } | null
  }>
}

export default function ClientPortalDashboard() {
  const { data: session } = useSession()
  const [projects, setProjects] = useState<Project[]>([])
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [statsLoading, setStatsLoading] = useState(true)

  useEffect(() => {
    fetchProjects()
    fetchStats()
  }, [])

  const fetchProjects = async () => {
    try {
      const response = await fetch("/api/projects")
      if (response.ok) {
        const data = await response.json()
        setProjects(data)
      }
    } catch (error) {
      console.error("Error fetching projects:", error)
    } finally {
      setLoading(false)
    }
  }

  const fetchStats = async () => {
    try {
      const response = await fetch("/api/dashboard/stats")
      if (response.ok) {
        const data = await response.json()
        setStats(data)
      }
    } catch (error) {
      console.error("Error fetching stats:", error)
    } finally {
      setStatsLoading(false)
    }
  }

  const getPriorityBadgeVariant = (priority: string) => {
    switch (priority) {
      case "URGENT":
      case "HIGH":
        return "error"
      case "MEDIUM":
        return "warning"
      case "LOW":
        return "default"
      default:
        return "default"
    }
  }

  if (loading || statsLoading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-10 w-64 mb-2" />
          <Skeleton className="h-5 w-96" />
        </div>

        {/* Skeleton for metrics cards */}
        <div className="grid gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-4" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-16 mb-1" />
                <Skeleton className="h-3 w-20" />
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Skeleton for projects */}
        <div>
          <Skeleton className="h-8 w-48 mb-4" />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Card key={i}>
                <CardHeader>
                  <Skeleton className="h-6 w-3/4" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-4 w-full mb-2" />
                  <Skeleton className="h-4 w-5/6 mb-4" />
                  <Skeleton className="h-6 w-16" />
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold break-words">
          Welcome back, {session?.user?.name}!
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground mt-2">
          Here&apos;s your project overview
        </p>
      </div>

      {/* Row 1: Key Metrics */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Projects</CardTitle>
            <FolderKanban className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.activeProjects || 0}</div>
            <p className="text-xs text-muted-foreground">
              of {stats?.totalProjects || 0} total
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tasks In Progress</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.tasksInProgress || 0}</div>
            <p className="text-xs text-muted-foreground">
              {stats?.tasksCompleted || 0} completed
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Hours</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.totalHours.toFixed(1) || 0}h</div>
            <p className="text-xs text-muted-foreground">
              Across {stats?.totalReports || 0} reports
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Upcoming Deadlines</CardTitle>
            <AlertCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.upcomingDeadlines.length || 0}</div>
            <p className="text-xs text-muted-foreground">
              Next 7 days
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Upcoming Deadlines */}
      {stats && stats.upcomingDeadlines.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Upcoming Deadlines</CardTitle>
            <CardDescription>Tasks due in the next 7 days</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats.upcomingDeadlines.map((task) => (
                <Link
                  key={task.id}
                  href={`/dashboard/client-portal/projects/${task.projectId}`}
                  className="block"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between border-l-2 border-warning pl-3 py-2 hover:bg-muted/50 transition-colors rounded-r gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        {task.wbsCode && (
                          <Badge variant="default" className="font-mono text-xs">
                            {task.wbsCode}
                          </Badge>
                        )}
                        <Badge variant={getPriorityBadgeVariant(task.priority)}>
                          {task.priority}
                        </Badge>
                      </div>
                      <p className="font-medium line-clamp-2 sm:truncate" title={task.name}>{task.name}</p>
                      <p className="text-sm text-muted-foreground truncate" title={task.projectName}>{task.projectName}</p>
                    </div>
                    <div className="flex sm:flex-col items-center sm:items-end gap-2 sm:gap-1 sm:text-right sm:ml-4 flex-shrink-0">
                      <Badge variant="warning" className="text-xs">
                        {task.endDate && format(new Date(task.endDate), "MMM d")}
                      </Badge>
                      <p className="text-xs text-muted-foreground">
                        {task.daysUntilDue === 0 ? "Today" :
                         task.daysUntilDue === 1 ? "Tomorrow" :
                         `${task.daysUntilDue} days`}
                      </p>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Row 3: Recent Projects */}
      <div>
        <h2 className="text-2xl font-bold mb-4">Your Projects</h2>
        {projects.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-muted-foreground">
              No projects available yet
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {projects.slice(0, 6).map(project => (
              <Link key={project.id} href={`/dashboard/client-portal/projects/${project.id}`}>
                <Card className="hover:border-primary transition-colors cursor-pointer">
                  <CardHeader>
                    <CardTitle className="line-clamp-1">{project.name}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground line-clamp-2 mb-4">
                      {project.description || "No description"}
                    </p>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Reports</span>
                      <Badge variant="info">{project._count.monthlyReports}</Badge>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
        {projects.length > 6 && (
          <div className="mt-4 text-center">
            <Link
              href="/dashboard/client-portal/projects"
              className="text-sm text-primary hover:underline"
            >
              View all projects →
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
