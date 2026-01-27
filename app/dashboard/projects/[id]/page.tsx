"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { LoadingSpinner } from "@/components/loading-spinner"
import { Breadcrumb } from "@/components/breadcrumb"
import {
  ArrowLeft,
  TrendingUp,
  CheckSquare,
  Clock,
  AlertCircle,
  FileText,
  Edit2,
  Rocket,
  Lock,
} from "lucide-react"
import { toast } from "sonner"
import { ProjectStats } from "@/components/projects/project-stats"
import { TeamWorkload } from "@/components/projects/team-workload"
import { TaskDetailPanel } from "@/components/tasks/task-detail-panel"
import { ProjectEditDialog } from "@/components/projects/project-edit-dialog"
import { ProjectCompletionDialog } from "@/components/project-completion-dialog"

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

type ProjectType = "INTERNAL" | "IMPLEMENTATION" | null
type ProjectStatus = "DRAFT" | "ACTIVE" | "COMPLETED" | "CANCELLED"

type Project = {
  id: string
  name: string
  description: string | null
  startDate: string | null
  endDate: string | null
  realFinishDate: string | null
  type: ProjectType
  status: ProjectStatus
  responsibleId: string | null
  client: {
    id: string
    name: string
    type: string
  }
  responsible?: {
    id: string
    name: string
    email: string
  } | null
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
  const [isPublishing, setIsPublishing] = useState(false)
  const [showCompletionDialog, setShowCompletionDialog] = useState(false)
  const [suggestedFinishDate, setSuggestedFinishDate] = useState<Date | null>(null)

  // Fetch project details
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

  useEffect(() => {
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

  // Handle project publish
  const handlePublish = async () => {
    if (!project) return

    if (isPublishing) return

    setIsPublishing(true)

    try {
      const res = await fetch(`/api/projects/${projectId}/publish`, {
        method: "POST",
      })

      const data = await res.json()

      if (res.ok) {
        toast.success(data.message || "Proyecto publicado exitosamente")
        await fetchProject()
      } else {
        // Show validation errors
        if (data.errors && data.errors.length > 0) {
          toast.error(data.error || "No se puede publicar el proyecto")
          data.errors.forEach((error: string) => {
            toast.error(error)
          })
        } else {
          toast.error(data.error || "Error al publicar proyecto")
        }
      }
    } catch (error) {
      console.error("Error publishing project:", error)
      toast.error("Error al publicar proyecto")
    } finally {
      setIsPublishing(false)
    }
  }

  // Handle project update
  const handleProjectUpdate = async () => {
    await fetchProject()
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

  const isLocked = project.type === "IMPLEMENTATION" && project.status === "ACTIVE"
  const isAdmin = ["SUPERADMIN", "ADMIN", "SUPERVISOR"].includes(session?.user?.role || "")
  // Everyone can edit dates before publication, only admins can edit other fields
  const canEdit = true
  const canPublish =
    project.type === "IMPLEMENTATION" &&
    project.status === "DRAFT" &&
    isAdmin

  return (
    <div className="space-y-6">
      {/* Lock Warning Alert */}
      {isLocked && (
        <Alert variant="default" className="border-yellow-500 bg-yellow-50">
          <Lock className="h-4 w-4" />
          <AlertTitle>Proyecto Publicado y Bloqueado</AlertTitle>
          <AlertDescription>
            Este proyecto está publicado. Las fechas de las tareas no pueden ser modificadas y el estado DONE no puede ser revertido.
          </AlertDescription>
        </Alert>
      )}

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

          {/* Project Title and Badges */}
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{project.name}</h1>
                {project.status && (
                  <Badge variant={
                    project.status === "ACTIVE" ? "success" :
                    project.status === "COMPLETED" ? "default" :
                    project.status === "CANCELLED" ? "error" :
                    "warning"
                  }>
                    {project.status === "DRAFT" && "Borrador"}
                    {project.status === "ACTIVE" && "Activo"}
                    {project.status === "COMPLETED" && "Completado"}
                    {project.status === "CANCELLED" && "Cancelado"}
                  </Badge>
                )}
                {project.type && (
                  <Badge variant="info">
                    {project.type === "INTERNAL" ? "Interno" : "Implementación"}
                  </Badge>
                )}
              </div>

              {project.description && (
                <p className="text-muted-foreground">{project.description}</p>
              )}

              <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                <p>
                  Cliente: <span className="font-medium">{project.client.name}</span>
                </p>
                {project.responsible && (
                  <p>
                    Responsable: <span className="font-medium">{project.responsible.name}</span>
                  </p>
                )}
                {project.startDate && (
                  <p>
                    Fecha de inicio: <span className="font-medium">
                      {new Date(project.startDate).toLocaleDateString("es-ES")}
                    </span>
                  </p>
                )}
                {project.endDate && (
                  <p>
                    Fecha de fin: <span className="font-medium">
                      {new Date(project.endDate).toLocaleDateString("es-ES")}
                    </span>
                  </p>
                )}
                {project.realFinishDate && (
                  <p>
                    Fecha real de finalización: <span className="font-medium">
                      {new Date(project.realFinishDate).toLocaleDateString("es-ES")}
                    </span>
                  </p>
                )}
              </div>
            </div>

            {/* Edit and Publish Buttons */}
            <div className="flex gap-2">
              <ProjectEditDialog
                project={project}
                onUpdate={handleProjectUpdate}
                isAdmin={isAdmin}
                trigger={
                  <Button variant="outline" size="sm">
                    <Edit2 className="h-4 w-4 mr-2" />
                    Editar
                  </Button>
                }
              />

              {/* Publish Button */}
              {canPublish && (
                <Button
                  onClick={handlePublish}
                  disabled={isPublishing}
                  size="sm"
                  className="bg-green-600 hover:bg-green-700"
                >
                  <Rocket className="h-4 w-4 mr-2" />
                  {isPublishing ? "Publicando..." : "Publicar Proyecto"}
                </Button>
              )}
            </div>
          </div>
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

      {/* Project Completion Dialog */}
      {suggestedFinishDate && (
        <ProjectCompletionDialog
          projectId={projectId}
          suggestedDate={suggestedFinishDate}
          open={showCompletionDialog}
          onOpenChange={setShowCompletionDialog}
          onConfirm={async () => {
            await fetchProject()
            setSuggestedFinishDate(null)
          }}
        />
      )}
    </div>
  )
}
