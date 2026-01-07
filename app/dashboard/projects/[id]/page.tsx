"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import Link from "next/link"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { LoadingSpinner } from "@/components/loading-spinner"
import { Breadcrumb } from "@/components/breadcrumb"
import {
  ArrowLeft,
  Upload,
  Plus,
  TrendingUp,
  CheckSquare,
  Clock,
  AlertCircle,
  Users,
  BarChart3,
} from "lucide-react"
import { toast } from "sonner"
import { ProjectStats } from "@/components/projects/project-stats"
import { TeamWorkload } from "@/components/projects/team-workload"

type Project = {
  id: string
  name: string
  description: string | null
  startDate: string | null
  endDate: string | null
  client: {
    id: string
    name: string
    type: string
  }
}

type ProjectStatsData = {
  project: {
    id: string
    name: string
    client: {
      id: string
      name: string
    }
    startDate: string | null
    endDate: string | null
  }
  summary: {
    totalTasks: number
    completedTasks: number
    inProgressTasks: number
    blockedTasks: number
    completionPercentage: number
    averageProgress: number
    unassignedTasks: number
  }
  statusBreakdown: {
    TODO: number
    IN_PROGRESS: number
    BLOCKED: number
    REVIEW: number
    DONE: number
    CANCELLED: number
  }
  priorityBreakdown: {
    LOW: number
    MEDIUM: number
    HIGH: number
    URGENT: number
  }
  timeline: {
    status: "on_track" | "delayed" | "ahead" | "no_timeline"
    details: {
      projectStart: string
      projectEnd: string
      expectedProgress: number
      actualProgress: number
      progressDifference: number
    } | null
  }
  teamWorkload: {
    userId: string
    userName: string
    totalTasks: number
    completedTasks: number
    inProgressTasks: number
    blockedTasks: number
  }[]
  upcomingDeadlines: any[]
  overdueTasks: any[]
}

export default function ProjectDashboardPage() {
  const params = useParams()
  const router = useRouter()
  const projectId = params.id as string
  const { data: session } = useSession()

  const [project, setProject] = useState<Project | null>(null)
  const [stats, setStats] = useState<ProjectStatsData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [activeTab, setActiveTab] = useState("overview")

  // Fetch project details
  useEffect(() => {
    const fetchProject = async () => {
      try {
        const response = await fetch(`/api/projects/${projectId}`)
        if (!response.ok) {
          throw new Error("Failed to fetch project")
        }
        const data = await response.json()
        setProject(data)
      } catch (error) {
        console.error("Error fetching project:", error)
        toast.error("Failed to load project details")
      }
    }

    fetchProject()
  }, [projectId])

  // Fetch project statistics
  useEffect(() => {
    const fetchStats = async () => {
      try {
        setIsLoading(true)
        const response = await fetch(`/api/projects/${projectId}/stats`)
        if (!response.ok) {
          throw new Error("Failed to fetch statistics")
        }
        const data = await response.json()
        setStats(data)
      } catch (error) {
        console.error("Error fetching stats:", error)
        toast.error("Failed to load project statistics")
      } finally {
        setIsLoading(false)
      }
    }

    fetchStats()
  }, [projectId])

  if (!project) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <LoadingSpinner />
      </div>
    )
  }

  const breadcrumbItems = [
    { label: "Proyectos", href: "/dashboard/projects" },
    { label: project.client.name, href: `/dashboard/projects?clientId=${project.client.id}` },
    { label: project.name },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <Breadcrumb items={breadcrumbItems} />
          <div className="flex items-center gap-4">
            <Link href="/dashboard/projects">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Volver a Proyectos
              </Button>
            </Link>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">{project.name}</h1>
          {project.description && (
            <p className="text-muted-foreground">{project.description}</p>
          )}
          <p className="text-sm text-muted-foreground">
            Cliente: <span className="font-medium">{project.client.name}</span>
          </p>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList>
          <TabsTrigger value="overview">
            <BarChart3 className="mr-2 h-4 w-4" />
            Resumen
          </TabsTrigger>
          <TabsTrigger value="tasks">
            <CheckSquare className="mr-2 h-4 w-4" />
            Tareas
          </TabsTrigger>
          <TabsTrigger value="reports">
            <TrendingUp className="mr-2 h-4 w-4" />
            Informes
          </TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <LoadingSpinner />
            </div>
          ) : stats ? (
            <>
              {/* Statistics Cards */}
              <ProjectStats stats={stats} />

              {/* Quick Actions */}
              <Card>
                <CardHeader>
                  <CardTitle>Acciones Rápidas</CardTitle>
                  <CardDescription>
                    Gestionar tareas y configuración del proyecto
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex gap-3">
                  <Button onClick={() => setActiveTab("tasks")}>
                    <Plus className="mr-2 h-4 w-4" />
                    Crear Tarea
                  </Button>
                  <Button variant="outline" onClick={() => setActiveTab("tasks")}>
                    <Upload className="mr-2 h-4 w-4" />
                    Importar WBS
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => router.push(`/dashboard/projects/${projectId}/reports`)}
                  >
                    <TrendingUp className="mr-2 h-4 w-4" />
                    Ver Informes
                  </Button>
                </CardContent>
              </Card>

              {/* Team Workload */}
              {stats.teamWorkload.length > 0 && (
                <TeamWorkload workload={stats.teamWorkload} />
              )}

              {/* Upcoming Deadlines & Overdue Tasks */}
              <div className="grid gap-6 md:grid-cols-2">
                {/* Upcoming Deadlines */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Clock className="h-5 w-5" />
                      Fechas Límite Próximas
                    </CardTitle>
                    <CardDescription>
                      Tareas con fechas límite en los próximos 7 días
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {stats.upcomingDeadlines.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No hay fechas límite próximas
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {stats.upcomingDeadlines.slice(0, 5).map((task) => (
                          <div
                            key={task.id}
                            className="flex items-start justify-between border-b pb-2 last:border-0"
                          >
                            <div className="space-y-1">
                              <p className="font-medium text-sm">{task.name}</p>
                              {task.wbsCode && (
                                <p className="text-xs text-muted-foreground">
                                  {task.wbsCode}
                                </p>
                              )}
                              {task.assignee && (
                                <p className="text-xs text-muted-foreground">
                                  Asignado a: {task.assignee.name}
                                </p>
                              )}
                            </div>
                            <div className="text-right">
                              <p className="text-xs font-medium">
                                {new Date(task.endDate).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Overdue Tasks */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <AlertCircle className="h-5 w-5 text-destructive" />
                      Tareas Atrasadas
                    </CardTitle>
                    <CardDescription>Tareas pasadas su fecha límite</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {stats.overdueTasks.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No hay tareas atrasadas
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {stats.overdueTasks.slice(0, 5).map((task) => (
                          <div
                            key={task.id}
                            className="flex items-start justify-between border-b pb-2 last:border-0"
                          >
                            <div className="space-y-1">
                              <p className="font-medium text-sm">{task.name}</p>
                              {task.wbsCode && (
                                <p className="text-xs text-muted-foreground">
                                  {task.wbsCode}
                                </p>
                              )}
                              {task.assignee && (
                                <p className="text-xs text-muted-foreground">
                                  Asignado a: {task.assignee.name}
                                </p>
                              )}
                            </div>
                            <div className="text-right">
                              <p className="text-xs font-medium text-destructive">
                                {new Date(task.endDate).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          ) : (
            <Card>
              <CardContent className="py-12">
                <p className="text-center text-muted-foreground">
                  No hay datos de estadísticas disponibles para este proyecto
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Tasks Tab */}
        <TabsContent value="tasks">
          <Card>
            <CardContent className="py-12">
              <div className="text-center space-y-4">
                <CheckSquare className="mx-auto h-12 w-12 text-muted-foreground" />
                <div>
                  <h3 className="font-semibold text-lg">Gestión de Tareas</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Interfaz de gestión de tareas próximamente
                  </p>
                </div>
                <Button onClick={() => router.push(`/dashboard/projects/${projectId}/tasks`)}>
                  Ir a Tareas
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Reports Tab */}
        <TabsContent value="reports">
          <Card>
            <CardContent className="py-12">
              <div className="text-center space-y-4">
                <TrendingUp className="mx-auto h-12 w-12 text-muted-foreground" />
                <div>
                  <h3 className="font-semibold text-lg">Informes Mensuales</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Ver informes de consultores para este proyecto
                  </p>
                </div>
                <Button onClick={() => router.push(`/dashboard/projects/${projectId}/reports`)}>
                  Ver Informes
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
