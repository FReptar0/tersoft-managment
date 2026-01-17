"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { LoadingSpinner } from "@/components/loading-spinner"
import { Breadcrumb } from "@/components/breadcrumb"
import {
  ArrowLeft,
  TrendingUp,
  CheckSquare,
  Clock,
  AlertCircle,
  FileText,
} from "lucide-react"
import { toast } from "sonner"
import { ProjectStats } from "@/components/projects/project-stats"
import { TeamWorkload } from "@/components/projects/team-workload"
import { TaskDetailPanel } from "@/components/tasks/task-detail-panel"

type Task = {
  id: string
  name: string
  description: string | null
  wbsCode: string | null
  status: "TODO" | "IN_PROGRESS" | "BLOCKED" | "REVIEW" | "DONE" | "CANCELLED"
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT"
  progress: number
  startDate: string | null
  endDate: string | null
  completedAt: string | null
  parentTaskId: string | null
  assignee: {
    id: string
    name: string
    email: string
  } | null
  client: {
    id: string
    name: string
    type: string
  } | null
  contact: {
    id: string
    name: string
    email: string | null
  } | null
  requestedBy: {
    id: string
    name: string
    email: string | null
  } | null
  creator: {
    id: string
    name: string
    email: string
  }
  parentTask: {
    id: string
    name: string
    wbsCode: string | null
  } | null
  project: {
    id: string
    name: string
    client: {
      id: string
      name: string
    }
  }
  _count: {
    subtasks: number
  }
  dependencies?: Array<{
    id: string
    predecessorId: string
    dependencyType: string
    lagDays: number
    predecessor: {
      id: string
      name: string
      wbsCode: string | null
      startDate: string | null
      endDate: string | null
    }
  }>
  dependents?: Array<{
    id: string
    dependentId: string
    dependencyType: string
    lagDays: number
    dependent: {
      id: string
      name: string
      wbsCode: string | null
      startDate: string | null
      endDate: string | null
    }
  }>
  createdAt?: string
  updatedAt?: string
}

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
  const [tasks, setTasks] = useState<Task[]>([])
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [isTaskPanelOpen, setIsTaskPanelOpen] = useState(false)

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

  // Fetch all tasks for the project
  useEffect(() => {
    const fetchTasks = async () => {
      try {
        const response = await fetch(`/api/projects/${projectId}/tasks`)
        if (!response.ok) {
          throw new Error("Failed to fetch tasks")
        }
        const data = await response.json()
        const tasksList = Array.isArray(data) ? data : (data.tasks || [])
        console.log("Fetched tasks:", tasksList.length, tasksList.map((t: Task) => ({ id: t.id, name: t.name })))
        setTasks(tasksList)
      } catch (error) {
        console.error("Error fetching tasks:", error)
        toast.error("Error al cargar las tareas")
      }
    }

    if (projectId) {
      fetchTasks()
    }
  }, [projectId])

  // Handle opening task detail panel
  const handleTaskClick = (taskId: string) => {
    const task = tasks.find((t) => t.id === taskId)
    if (task) {
      setSelectedTask(task)
      setIsTaskPanelOpen(true)
    } else {
      console.error("Task not found:", taskId, "Available tasks:", tasks.map(t => t.id))
      toast.error("No se pudo cargar la tarea")
    }
  }

  // Handle navigating to another task from within the panel
  const handleTaskNavigate = (task: Task) => {
    setSelectedTask(task)
  }

  // Handle task updates
  const handleTaskUpdate = async () => {
    try {
      // Refetch tasks
      const tasksResponse = await fetch(`/api/projects/${projectId}/tasks`)
      if (tasksResponse.ok) {
        const tasksData = await tasksResponse.json()
        setTasks(Array.isArray(tasksData) ? tasksData : [])

        // Update selected task if it still exists
        if (selectedTask) {
          const updatedTask = tasksData.find((t: Task) => t.id === selectedTask.id)
          if (updatedTask) {
            setSelectedTask(updatedTask)
          }
        }
      }

      // Refetch stats
      const statsResponse = await fetch(`/api/projects/${projectId}/stats`)
      if (statsResponse.ok) {
        const statsData = await statsResponse.json()
        setStats(statsData)
      }
    } catch (error) {
      console.error("Error updating data:", error)
    }
  }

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
      {/* Header with Action Buttons */}
      <div className="flex flex-col gap-4">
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
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{project.name}</h1>
          {project.description && (
            <p className="text-muted-foreground">{project.description}</p>
          )}
          <p className="text-sm text-muted-foreground">
            Cliente: <span className="font-medium">{project.client.name}</span>
          </p>
        </div>

        {/* Primary Actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
          <Button
            size="lg"
            onClick={() => router.push(`/dashboard/projects/${projectId}/tasks`)}
            className="w-full sm:w-auto"
          >
            <CheckSquare className="mr-2 h-5 w-5" />
            Gestionar Tareas
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={() => router.push(`/dashboard/projects/${projectId}/reports`)}
            className="w-full sm:w-auto"
          >
            <FileText className="mr-2 h-5 w-5" />
            Ver Informes
          </Button>
        </div>
      </div>

      {/* Dashboard Content */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <LoadingSpinner />
        </div>
      ) : stats ? (
        <div className="space-y-6">
          {/* Statistics Cards */}
          <ProjectStats stats={stats} />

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
                      <button
                        key={task.id}
                        onClick={() => handleTaskClick(task.id)}
                        className="w-full flex items-start justify-between border-b pb-2 last:border-0 hover:bg-accent/50 p-2 -mx-2 rounded transition-colors cursor-pointer text-left"
                      >
                        <div className="space-y-1">
                          <p className="font-medium text-sm hover:text-primary transition-colors">
                            {task.name}
                          </p>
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
                      </button>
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
                      <button
                        key={task.id}
                        onClick={() => handleTaskClick(task.id)}
                        className="w-full flex items-start justify-between border-b pb-2 last:border-0 hover:bg-accent/50 p-2 -mx-2 rounded transition-colors cursor-pointer text-left"
                      >
                        <div className="space-y-1">
                          <p className="font-medium text-sm hover:text-primary transition-colors">
                            {task.name}
                          </p>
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
                      </button>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : (
        <Card>
          <CardContent className="py-12">
            <p className="text-center text-muted-foreground">
              No hay datos de estadísticas disponibles para este proyecto
            </p>
          </CardContent>
        </Card>
      )}

      {/* Task Detail Panel */}
      <TaskDetailPanel
        task={selectedTask}
        tasks={tasks}
        isOpen={isTaskPanelOpen}
        onClose={() => setIsTaskPanelOpen(false)}
        onUpdate={handleTaskUpdate}
        projectId={projectId}
        onTaskNavigate={handleTaskNavigate}
      />
    </div>
  )
}
