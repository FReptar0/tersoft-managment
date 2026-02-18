"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { usePermissions } from "@/lib/hooks/use-permissions"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { LoadingSpinner } from "@/components/loading-spinner"
import { Breadcrumb } from "@/components/breadcrumb"
import {
  Building2,
  User,
  Calendar,
  CheckSquare,
  Clock,
  AlertCircle,
  FileText,
  Edit2,
  Rocket,
  Lock,
  Plus,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { sileo } from "sileo"
import { ProjectStats } from "@/components/projects/project-stats"
import { TeamWorkload } from "@/components/projects/team-workload"
import { TaskDetailPanel } from "@/components/tasks/task-detail-panel"
import { ProjectEditDialog } from "@/components/projects/project-edit-dialog"
import { ProjectCompletionDialog } from "@/components/project-completion-dialog"
import { TaskDialog } from "@/components/tasks/task-dialog"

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
  const { can, session } = usePermissions()
  const currentUserId = session?.user?.id

  const [project, setProject] = useState<Project | null>(null)
  const [stats, setStats] = useState<ProjectStatsData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [tasks, setTasks] = useState<Task[]>([])
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [isTaskPanelOpen, setIsTaskPanelOpen] = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)
  const [showCompletionDialog, setShowCompletionDialog] = useState(false)
  const [suggestedFinishDate, setSuggestedFinishDate] = useState<Date | null>(null)
  const [isNewTaskDialogOpen, setIsNewTaskDialogOpen] = useState(false)
  const [overduePage, setOverduePage] = useState(0)
  const [deadlinePage, setDeadlinePage] = useState(0)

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
      sileo.error({ title: "Failed to load project details" })
    }
  }

  useEffect(() => {
    fetchProject()
  }, [projectId])

  // Fetch project statistics
  const fetchStats = async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}/stats`)
      if (response.ok) {
        const data = await response.json()
        setStats(data)
      }
    } catch (error) {
      console.error("Error fetching stats:", error)
    }
  }

  useEffect(() => {
    const load = async () => {
      setIsLoading(true)
      try {
        await fetchStats()
      } catch (error) {
        console.error("Error fetching stats:", error)
        sileo.error({ title: "Failed to load project statistics" })
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [projectId])

  // Fetch all tasks for the project
  const fetchTasks = async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}/tasks`)
      if (!response.ok) {
        throw new Error("Failed to fetch tasks")
      }
      const data = await response.json()
      const tasksList = Array.isArray(data) ? data : (data.tasks || [])
      setTasks(tasksList)
    } catch (error) {
      console.error("Error fetching tasks:", error)
      sileo.error({ title: "Error al cargar las tareas" })
    }
  }

  useEffect(() => {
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
      sileo.error({ title: "No se pudo cargar la tarea" })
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
      await fetchStats()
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
        sileo.success({ title: data.message || "Proyecto publicado exitosamente" })
        await fetchProject()
      } else {
        // Show validation errors
        if (data.errors && data.errors.length > 0) {
          sileo.error({ title: data.error || "No se puede publicar el proyecto" })
          data.errors.forEach((error: string) => {
            sileo.error({ title: error })
          })
        } else {
          sileo.error({ title: data.error || "Error al publicar proyecto" })
        }
      }
    } catch (error) {
      console.error("Error publishing project:", error)
      sileo.error({ title: "Error al publicar proyecto" })
    } finally {
      setIsPublishing(false)
    }
  }

  // Handle project update
  const handleProjectUpdate = async () => {
    await fetchProject()
  }

  // Handle new task creation success
  const handleNewTaskSuccess = async () => {
    setIsNewTaskDialogOpen(false)
    await fetchTasks()
    await fetchStats()
  }

  // Navigate to tasks page filtered by status
  const handleStatusClick = (status: string) => {
    if (status === "ALL") {
      router.push(`/dashboard/projects/${projectId}/tasks?view=kanban`)
    } else {
      router.push(`/dashboard/projects/${projectId}/tasks?view=kanban`)
    }
  }

  // Navigate to tasks page filtered by member
  const handleMemberClick = (userId: string, userName: string) => {
    router.push(`/dashboard/projects/${projectId}/tasks?view=list`)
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
  const canPublish =
    project.type === "IMPLEMENTATION" &&
    project.status === "DRAFT" &&
    can("projects", "publish")

  const getTimelineBadgeVariant = (): "default" | "success" | "error" | "info" => {
    if (!stats) return "default"
    switch (stats.timeline.status) {
      case "ahead": return "info"
      case "on_track": return "success"
      case "delayed": return "error"
      default: return "default"
    }
  }

  const getTimelineLabel = () => {
    if (!stats) return "Sin cronograma"
    switch (stats.timeline.status) {
      case "ahead": return "Adelantado"
      case "on_track": return "En tiempo"
      case "delayed": return "Retrasado"
      default: return "Sin cronograma"
    }
  }

  return (
    <div className="space-y-4">
      {/* Breadcrumb */}
      <Breadcrumb items={breadcrumbItems} />

      {/* Compact Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2 flex-1 min-w-0">
          {/* Title + Badges */}
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight truncate">{project.name}</h1>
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
            {isLocked && (
              <Badge variant="warning" className="gap-1">
                <Lock className="h-3 w-3" />
                Bloqueado
              </Badge>
            )}
          </div>

          {project.description && (
            <p className="text-sm text-muted-foreground line-clamp-2">{project.description}</p>
          )}

          {/* Metadata chips - horizontal row */}
          <div className="flex items-center gap-4 flex-wrap text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5" />
              {project.client.name}
            </span>
            {project.responsible && (
              <span className="flex items-center gap-1.5">
                <User className="h-3.5 w-3.5" />
                {project.responsible.name}
              </span>
            )}
            {(project.startDate || project.endDate) && (
              <span className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                {project.startDate && new Date(project.startDate).toLocaleDateString("es-ES")}
                {project.startDate && project.endDate && " — "}
                {project.endDate && new Date(project.endDate).toLocaleDateString("es-ES")}
              </span>
            )}
          </div>
        </div>

        {/* Icon actions */}
        <div className="flex items-center gap-2 shrink-0">
          <ProjectEditDialog
            project={project}
            onUpdate={handleProjectUpdate}
            trigger={
              <Button variant="outline" size="icon">
                <Edit2 className="h-4 w-4" />
              </Button>
            }
          />
          {canPublish && (
            <Button
              onClick={handlePublish}
              disabled={isPublishing}
              size="sm"
              className="bg-green-600 hover:bg-green-700"
            >
              <Rocket className="h-4 w-4 mr-2" />
              {isPublishing ? "Publicando..." : "Publicar"}
            </Button>
          )}
        </div>
      </div>

      {/* Dashboard Content */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <LoadingSpinner />
        </div>
      ) : stats ? (
        <div className="grid gap-6 md:grid-cols-3">
          {/* Left Column: Stats + Deadlines/Overdue */}
          <div className="md:col-span-2 space-y-6">
            {/* Statistics Cards */}
            <ProjectStats stats={stats} onStatusClick={handleStatusClick} />

            {/* Upcoming Deadlines & Overdue Tasks */}
            <div className="grid gap-6 md:grid-cols-2">
              {/* Upcoming Deadlines */}
              {(() => {
                const PAGE_SIZE = 3
                const totalPages = Math.ceil(stats.upcomingDeadlines.length / PAGE_SIZE)
                const paged = stats.upcomingDeadlines.slice(
                  deadlinePage * PAGE_SIZE,
                  (deadlinePage + 1) * PAGE_SIZE
                )
                return (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Clock className="h-4 w-4" />
                        Fechas Límite Próximas
                        {stats.upcomingDeadlines.length > 0 && (
                          <Badge variant="info" className="text-xs ml-auto">
                            {stats.upcomingDeadlines.length}
                          </Badge>
                        )}
                      </CardTitle>
                      <CardDescription>Próximos 7 días</CardDescription>
                    </CardHeader>
                    <CardContent>
                      {stats.upcomingDeadlines.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          No hay fechas límite próximas
                        </p>
                      ) : (
                        <div className="flex flex-col">
                          <div className="space-y-2 min-h-[168px]">
                            {paged.map((task) => (
                              <button
                                key={task.id}
                                onClick={() => handleTaskClick(task.id)}
                                className="w-full flex items-start justify-between border-b pb-2 last:border-0 hover:bg-accent/50 p-2 -mx-2 rounded transition-colors cursor-pointer text-left"
                              >
                                <div className="space-y-0.5 min-w-0 flex-1">
                                  <p className="font-medium text-sm truncate" title={task.name}>{task.name}</p>
                                  {task.assignee && (
                                    <p className="text-xs text-muted-foreground truncate" title={task.assignee.name}>
                                      {task.assignee.name}
                                    </p>
                                  )}
                                </div>
                                <span className="text-xs font-medium ml-2 shrink-0">
                                  {new Date(task.endDate).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}
                                </span>
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center justify-between pt-2 mt-auto border-t">
                            <button
                              onClick={() => setDeadlinePage((p) => Math.max(0, p - 1))}
                              disabled={deadlinePage === 0}
                              className="p-1 rounded hover:bg-accent/50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                              <ChevronLeft className="h-4 w-4" />
                            </button>
                            <span className="text-xs text-muted-foreground">
                              {deadlinePage + 1} / {totalPages}
                            </span>
                            <button
                              onClick={() => setDeadlinePage((p) => Math.min(totalPages - 1, p + 1))}
                              disabled={deadlinePage >= totalPages - 1}
                              className="p-1 rounded hover:bg-accent/50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })()}

              {/* Overdue Tasks */}
              {(() => {
                const PAGE_SIZE = 3
                const totalPages = Math.ceil(stats.overdueTasks.length / PAGE_SIZE)
                const paged = stats.overdueTasks.slice(
                  overduePage * PAGE_SIZE,
                  (overduePage + 1) * PAGE_SIZE
                )
                return (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="flex items-center gap-2 text-base">
                        <AlertCircle className="h-4 w-4 text-destructive" />
                        Tareas Atrasadas
                        {stats.overdueTasks.length > 0 && (
                          <Badge variant="error" className="text-xs ml-auto">
                            {stats.overdueTasks.length}
                          </Badge>
                        )}
                      </CardTitle>
                      <CardDescription>Pasadas su fecha límite</CardDescription>
                    </CardHeader>
                    <CardContent>
                      {stats.overdueTasks.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          No hay tareas atrasadas
                        </p>
                      ) : (
                        <div className="flex flex-col">
                          <div className="space-y-2 min-h-[168px]">
                            {paged.map((task) => (
                              <button
                                key={task.id}
                                onClick={() => handleTaskClick(task.id)}
                                className="w-full flex items-start justify-between border-b pb-2 last:border-0 hover:bg-destructive/10 p-2 -mx-2 rounded transition-colors cursor-pointer text-left"
                              >
                                <div className="space-y-0.5 min-w-0 flex-1">
                                  <p className="font-medium text-sm truncate" title={task.name}>{task.name}</p>
                                  {task.assignee && (
                                    <p className="text-xs text-muted-foreground truncate" title={task.assignee.name}>
                                      {task.assignee.name}
                                    </p>
                                  )}
                                </div>
                                <span className="text-xs font-medium text-destructive ml-2 shrink-0">
                                  {new Date(task.endDate).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}
                                </span>
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center justify-between pt-2 mt-auto border-t">
                            <button
                              onClick={() => setOverduePage((p) => Math.max(0, p - 1))}
                              disabled={overduePage === 0}
                              className="p-1 rounded hover:bg-accent/50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                              <ChevronLeft className="h-4 w-4" />
                            </button>
                            <span className="text-xs text-muted-foreground">
                              {overduePage + 1} / {totalPages}
                            </span>
                            <button
                              onClick={() => setOverduePage((p) => Math.min(totalPages - 1, p + 1))}
                              disabled={overduePage >= totalPages - 1}
                              className="p-1 rounded hover:bg-accent/50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })()}
            </div>
          </div>

          {/* Right Sidebar */}
          <div className="space-y-6">
            {/* Quick Actions */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Acciones Rápidas</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <Button
                  variant="default"
                  className="w-full justify-start"
                  onClick={() => router.push(`/dashboard/projects/${projectId}/tasks`)}
                >
                  <CheckSquare className="h-4 w-4 mr-2" />
                  Gestionar Tareas
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => setIsNewTaskDialogOpen(true)}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Nueva Tarea
                </Button>
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => router.push(`/dashboard/projects/${projectId}/reports`)}
                >
                  <FileText className="h-4 w-4 mr-2" />
                  Ver Informes
                </Button>
              </CardContent>
            </Card>

            {/* Team Workload */}
            {stats.teamWorkload.length > 0 && (
              <TeamWorkload
                workload={stats.teamWorkload}
                tasks={tasks}
                currentUserId={currentUserId}
                onMemberClick={handleMemberClick}
                onTaskClick={handleTaskClick}
              />
            )}

            {/* Project Info */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Información del Proyecto</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 text-sm">
                  {project.responsible && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Responsable</span>
                      <span className="font-medium">{project.responsible.name}</span>
                    </div>
                  )}
                  {project.startDate && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Inicio</span>
                      <span className="font-medium">
                        {new Date(project.startDate).toLocaleDateString("es-ES")}
                      </span>
                    </div>
                  )}
                  {project.endDate && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Fin planificado</span>
                      <span className="font-medium">
                        {new Date(project.endDate).toLocaleDateString("es-ES")}
                      </span>
                    </div>
                  )}
                  {project.realFinishDate && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Fin real</span>
                      <span className="font-medium">
                        {new Date(project.realFinishDate).toLocaleDateString("es-ES")}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">Cronograma</span>
                    <Badge variant={getTimelineBadgeVariant()}>
                      {getTimelineLabel()}
                    </Badge>
                  </div>
                </div>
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

      {/* New Task Dialog */}
      <TaskDialog
        projectId={projectId}
        isOpen={isNewTaskDialogOpen}
        onClose={() => setIsNewTaskDialogOpen(false)}
        onSuccess={handleNewTaskSuccess}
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
