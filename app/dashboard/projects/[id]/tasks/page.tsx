"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { LoadingSpinner } from "@/components/loading-spinner"
import { Breadcrumb } from "@/components/breadcrumb"
import { TaskDialog } from "@/components/tasks/task-dialog"
import { WBSImportDialog } from "@/components/tasks/wbs-import-dialog"
import { TaskListView } from "@/components/tasks/task-list-view"
import { TaskKanbanView } from "@/components/tasks/task-kanban-view"
import { TaskGanttView } from "@/components/tasks/task-gantt-view"
import {
  ArrowLeft,
  Plus,
  Upload,
  List,
  Columns,
  BarChart3,
  Download,
  FileText,
  FileSpreadsheet,
  FileDown,
} from "lucide-react"
import { sileo } from "sileo"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { exportToCSV, exportToXLSX, exportToPDF } from "@/lib/task-export"

type TaskStatus = "TODO" | "IN_PROGRESS" | "BLOCKED" | "REVIEW" | "DONE" | "CANCELLED"
type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT"

type Task = {
  id: string
  name: string
  description: string | null
  wbsCode: string | null
  status: TaskStatus
  priority: TaskPriority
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
}

type Project = {
  id: string
  name: string
  client: {
    id: string
    name: string
  }
}

export default function TasksPage() {
  const params = useParams()
  const router = useRouter()
  const searchParams = useSearchParams()
  const projectId = params.id as string

  const [project, setProject] = useState<Project | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [currentView, setCurrentView] = useState<"list" | "kanban" | "gantt">(
    (searchParams.get("view") as "list" | "kanban" | "gantt") || "list"
  )
  const [criticalPathData, setCriticalPathData] = useState<any | null>(null)

  // Dialog states
  const [isTaskDialogOpen, setIsTaskDialogOpen] = useState(false)
  const [isWBSImportDialogOpen, setIsWBSImportDialogOpen] = useState(false)
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [parentTaskForNew, setParentTaskForNew] = useState<{
    id: string
    name: string
    wbsCode?: string | null
    startDate?: string | null
    endDate?: string | null
  } | null>(null)

  // Fetch project details
  useEffect(() => {
    const fetchProject = async () => {
      try {
        const response = await fetch(`/api/projects/${projectId}`)
        if (!response.ok) throw new Error("Failed to fetch project")
        const data = await response.json()
        setProject(data)
      } catch (error) {
        console.error("Error fetching project:", error)
        sileo.error({ title: "Failed to load project details" })
      }
    }

    fetchProject()
  }, [projectId])

  // Fetch tasks
  const fetchTasks = async (silent = false) => {
    try {
      if (!silent) {
        setIsLoading(true)
      }
      const response = await fetch(`/api/projects/${projectId}/tasks`)
      if (!response.ok) throw new Error("Failed to fetch tasks")
      const data = await response.json()
      setTasks(data.tasks)
    } catch (error) {
      console.error("Error fetching tasks:", error)
      if (!silent) {
        sileo.error({ title: "Failed to load tasks" })
      }
    } finally {
      if (!silent) {
        setIsLoading(false)
      }
    }
  }

  // Fetch critical path
  const fetchCriticalPath = async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}/critical-path`)
      if (response.ok) {
        const data = await response.json()
        setCriticalPathData(data)
      } else {
        // If critical path calculation fails, just don't show it
        setCriticalPathData(null)
      }
    } catch (error) {
      console.error("Error fetching critical path:", error)
      // Silently fail - critical path is optional enhancement
      setCriticalPathData(null)
    }
  }

  useEffect(() => {
    fetchTasks()
  }, [projectId])

  // Fetch critical path when tasks change
  useEffect(() => {
    if (tasks.length > 0) {
      fetchCriticalPath()
    }
  }, [tasks, projectId])

  // Update URL when view changes
  useEffect(() => {
    const url = new URL(window.location.href)
    url.searchParams.set("view", currentView)
    window.history.replaceState({}, "", url.toString())
  }, [currentView])

  const handleCreateTask = () => {
    setSelectedTask(null)
    setParentTaskForNew(null)
    setIsTaskDialogOpen(true)
  }

  const handleEditTask = (task: Task) => {
    setSelectedTask(task)
    setParentTaskForNew(null)
    setIsTaskDialogOpen(true)
  }

  const handleCreateSubtask = (parentTask: Task) => {
    setSelectedTask(null)
    setParentTaskForNew({
      id: parentTask.id,
      name: parentTask.name,
      wbsCode: parentTask.wbsCode,
      startDate: parentTask.startDate,
      endDate: parentTask.endDate,
    })
    setIsTaskDialogOpen(true)
  }

  // Optimistic task operations
  const handleTaskCreate = async (newTask: Task) => {
    // Add to local state immediately
    setTasks((prevTasks) => [...prevTasks, newTask])
  }

  const handleTaskUpdate = async (updatedTask: Task) => {
    // Update in local state immediately
    setTasks((prevTasks) =>
      prevTasks.map((t) => (t.id === updatedTask.id ? updatedTask : t))
    )
  }

  const handleTaskStatusUpdate = async (taskId: string, newStatus: Task["status"]) => {
    // Store original tasks for revert on error
    const originalTasks = tasks

    // Update in local state immediately
    setTasks((prevTasks) =>
      prevTasks.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t))
    )

    // Update server in background
    try {
      const response = await fetch(`/api/projects/${projectId}/tasks`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, status: newStatus }),
      })

      if (!response.ok) {
        setTasks(originalTasks)
        throw new Error("Failed to update task status")
      }

      // Silently fetch fresh data to get cascading updates (parent progress, children status changes, etc.)
      // Use silent mode to avoid interrupting workflow with loading states
      fetchTasks(true)
    } catch (error) {
      console.error("Error updating task:", error)
      sileo.error({ title: "Error al actualizar el estado de la tarea" })
    }
  }

  const handleDeleteTask = async (taskId: string) => {
    // Store original tasks for revert on error
    const originalTasks = tasks

    // Remove from local state immediately (including descendants)
    setTasks((prevTasks) => {
      const tasksToRemove = new Set<string>()

      const collectDescendants = (id: string) => {
        tasksToRemove.add(id)
        prevTasks
          .filter((t) => t.parentTaskId === id)
          .forEach((child) => collectDescendants(child.id))
      }

      collectDescendants(taskId)
      return prevTasks.filter((t) => !tasksToRemove.has(t.id))
    })

    // Delete on server in background
    try {
      const response = await fetch(`/api/projects/${projectId}/tasks?taskId=${taskId}`, {
        method: "DELETE",
      })

      if (!response.ok) {
        setTasks(originalTasks)
        throw new Error("Failed to delete task")
      }

      sileo.success({ title: "Tarea eliminada exitosamente" })
    } catch (error) {
      console.error("Error deleting task:", error)
      sileo.error({ title: "Error al eliminar la tarea" })
    }
  }

  const handleTaskSuccess = () => {
    fetchTasks()
  }

  const handleTaskSilentRefresh = async () => {
    await fetchTasks(true)
  }

  const handleExport = async (format: "csv" | "xlsx" | "pdf") => {
    if (tasks.length === 0) {
      sileo.error({ title: "No hay tareas para exportar" })
      return
    }

    try {
      const projectName = project?.name || "Proyecto"
      const clientName = project?.client.name || "Cliente"

      switch (format) {
        case "csv":
          exportToCSV(tasks, projectName)
          sileo.success({ title: "Plan de trabajo exportado como CSV" })
          break
        case "xlsx":
          exportToXLSX(tasks, projectName, clientName)
          sileo.success({ title: "Plan de trabajo exportado como Excel" })
          break
        case "pdf":
          await exportToPDF(tasks, projectName, clientName)
          sileo.success({ title: "Plan de trabajo exportado como PDF" })
          break
      }
    } catch (error) {
      console.error("Error exporting tasks:", error)
      sileo.error({ title: "Error al exportar el plan de trabajo" })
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
    { label: "Projects", href: "/dashboard/projects" },
    { label: project.client.name, href: `/dashboard/projects?clientId=${project.client.id}` },
    { label: project.name, href: `/dashboard/projects/${projectId}` },
    { label: "Tasks" },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <div className="space-y-1">
          <Breadcrumb items={breadcrumbItems} />
          <div className="flex items-center gap-4">
            <Link href={`/dashboard/projects/${projectId}`}>
              <Button variant="ghost" size="sm">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Volver al proyecto
              </Button>
            </Link>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Gestión de Tareas</h1>
          <p className="text-muted-foreground">{project.name}</p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="w-full sm:w-auto">
                <Download className="mr-2 h-4 w-4" />
                Exportar
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => handleExport("pdf")}>
                <FileText className="mr-2 h-4 w-4" />
                Exportar como PDF
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport("xlsx")}>
                <FileSpreadsheet className="mr-2 h-4 w-4" />
                Exportar como Excel
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport("csv")}>
                <FileDown className="mr-2 h-4 w-4" />
                Exportar como CSV
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" onClick={() => setIsWBSImportDialogOpen(true)} className="w-full sm:w-auto">
            <Upload className="mr-2 h-4 w-4" />
            Importar WBS
          </Button>
          <Button onClick={handleCreateTask} className="w-full sm:w-auto">
            <Plus className="mr-2 h-4 w-4" />
            Nueva Tarea
          </Button>
        </div>
      </div>

      {/* Cambiador de vista */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4">
        <Tabs value={currentView} onValueChange={(v) => setCurrentView(v as any)}>
          <TabsList>
            <TabsTrigger value="list">
              <List className="mr-2 h-4 w-4" />
              Lista
            </TabsTrigger>
            <TabsTrigger value="kanban">
              <Columns className="mr-2 h-4 w-4" />
              Kanban
            </TabsTrigger>
            <TabsTrigger value="gantt">
              <BarChart3 className="mr-2 h-4 w-4" />
              Gantt
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="text-sm text-muted-foreground">
          {tasks.length} {tasks.length === 1 ? "tarea" : "tareas"}
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <Card>
          <CardContent className="py-12">
            <div className="flex items-center justify-center">
              <LoadingSpinner />
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          {currentView === "list" && (
            <TaskListView
              tasks={tasks}
              projectId={projectId}
              onEditTask={handleEditTask}
              onDeleteTask={handleDeleteTask}
              onCreateSubtask={handleCreateSubtask}
              onTaskUpdate={handleTaskSilentRefresh}
              onTaskStatusUpdate={handleTaskStatusUpdate}
              criticalPathData={criticalPathData}
            />
          )}

          {currentView === "kanban" && (
            <TaskKanbanView
              tasks={tasks}
              projectId={projectId}
              onEditTask={handleEditTask}
              onDeleteTask={handleDeleteTask}
              onTaskUpdate={handleTaskSilentRefresh}
              onTaskStatusUpdate={handleTaskStatusUpdate}
            />
          )}

          {currentView === "gantt" && (
            <TaskGanttView
              tasks={tasks}
              setTasks={setTasks}
              projectId={projectId}
              onTaskUpdate={handleTaskSilentRefresh}
              criticalPathData={criticalPathData}
            />
          )}
        </>
      )}

      {/* Task Dialog */}
      <TaskDialog
        projectId={projectId}
        task={selectedTask}
        parentTask={parentTaskForNew}
        isOpen={isTaskDialogOpen}
        onClose={() => {
          setIsTaskDialogOpen(false)
          setSelectedTask(null)
          setParentTaskForNew(null)
        }}
        onSuccess={handleTaskSuccess}
        hasChildren={selectedTask ? (selectedTask._count?.subtasks || 0) > 0 : false}
      />

      {/* WBS Import Dialog */}
      <WBSImportDialog
        projectId={projectId}
        isOpen={isWBSImportDialogOpen}
        onClose={() => setIsWBSImportDialogOpen(false)}
        onSuccess={handleTaskSuccess}
      />

    </div>
  )
}
