"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { FileText, ArrowLeft, CheckCircle2, Clock, ListTodo, Download, Search, ClipboardList } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TaskListView } from "@/components/tasks/task-list-view"
import { ClientTaskDetailPanel } from "@/components/tasks/client-task-detail-panel"
import * as XLSX from "xlsx"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"

type TaskStatus = "TODO" | "IN_PROGRESS" | "BLOCKED" | "REVIEW" | "DONE" | "CANCELLED"
type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT"

interface Task {
  id: string
  name: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  progress: number
  startDate: string | null
  endDate: string | null
  completedAt: string | null
  wbsCode: string | null
  parentTaskId: string | null
  order?: number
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
}

interface Project {
  id: string
  name: string
  description: string | null
  client: {
    name: string
  }
}

export default function ClientProjectDetailPage() {
  const params = useParams()
  const projectId = params.id as string
  const [project, setProject] = useState<Project | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [tasksLoading, setTasksLoading] = useState(true)
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [taskSearch, setTaskSearch] = useState("")
  const [taskStatusFilter, setTaskStatusFilter] = useState("all")
  const [taskPriorityFilter, setTaskPriorityFilter] = useState("all")

  useEffect(() => {
    if (projectId) {
      fetchProject()
      fetchTasks()
    }
  }, [projectId])

  const exportTasksToExcel = () => {
    const exportData = tasks.map((task) => ({
      "WBS Code": task.wbsCode || "",
      "Task Name": task.name,
      "Description": task.description || "",
      "Status": task.status,
      "Priority": task.priority,
      "Progress": `${task.progress}%`,
      "Assignee": task.assignee?.name || task.client?.name || "Unassigned",
      "Start Date": task.startDate || "",
      "End Date": task.endDate || "",
      "Dependencies": task.dependencies?.map((d) => d.predecessor.wbsCode || d.predecessorId).join(", ") || "",
    }))

    const worksheet = XLSX.utils.json_to_sheet(exportData)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, "Tasks")

    const fileName = `${project?.name || "Project"}-tasks-${new Date().toISOString().split("T")[0]}.xlsx`
    XLSX.writeFile(workbook, fileName)
  }

  const filteredTasks = tasks
    .filter((t) => taskStatusFilter === "all" || t.status === taskStatusFilter)
    .filter((t) => taskPriorityFilter === "all" || t.priority === taskPriorityFilter)
    .filter((t) =>
      taskSearch === "" ||
      t.name.toLowerCase().includes(taskSearch.toLowerCase()) ||
      t.wbsCode?.toLowerCase().includes(taskSearch.toLowerCase()) ||
      t.description?.toLowerCase().includes(taskSearch.toLowerCase())
    )

  const fetchProject = async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}`)
      if (response.ok) {
        const data = await response.json()
        setProject(data)
      }
    } catch (error) {
      console.error("Error fetching project:", error)
    } finally {
      setLoading(false)
    }
  }

  const fetchTasks = async () => {
    try {
      const response = await fetch(`/api/projects/${projectId}/tasks`)
      if (response.ok) {
        const data = await response.json()
        setTasks(data.tasks || [])
      }
    } catch (error) {
      console.error("Error fetching tasks:", error)
    } finally {
      setTasksLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-8 w-32 mb-4" />
          <div className="flex items-center justify-between">
            <div>
              <Skeleton className="h-10 w-64 mb-2" />
              <Skeleton className="h-5 w-48" />
            </div>
            <Skeleton className="h-10 w-32" />
          </div>
        </div>

        <Skeleton className="h-10 w-full" />

        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-5 w-24 mb-2" />
                <Skeleton className="h-4 w-16" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-48" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-20 w-full" />
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <p className="text-muted-foreground mb-4">Project not found</p>
        <Button asChild variant="outline">
          <Link href="/dashboard/client-portal/projects">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Projects
          </Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="mb-4">
          <Link href="/dashboard/client-portal/projects">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Projects
          </Link>
        </Button>
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold break-words">{project.name}</h1>
            <p className="text-sm sm:text-base text-muted-foreground mt-1 truncate">{project.client.name}</p>
          </div>
          {tasks.length > 0 && (
            <Button variant="outline" onClick={exportTasksToExcel} className="w-full sm:w-auto flex-shrink-0">
              <Download className="h-4 w-4 mr-2" />
              <span className="hidden sm:inline">Export Tasks</span>
              <span className="sm:hidden">Export</span>
            </Button>
          )}
        </div>
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="w-full grid grid-cols-3 sm:w-auto sm:inline-flex">
          <TabsTrigger value="overview" className="text-xs sm:text-sm">Overview</TabsTrigger>
          <TabsTrigger value="tasks" className="text-xs sm:text-sm">Tasks ({tasks.length})</TabsTrigger>
          <TabsTrigger value="reports" className="text-xs sm:text-sm">Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Project Description</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">
                {project.description || "No description provided"}
              </p>
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Tasks</CardTitle>
                <ListTodo className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{tasks.length}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">In Progress</CardTitle>
                <Clock className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {tasks.filter((t) => t.status === "IN_PROGRESS").length}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Completed</CardTitle>
                <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {tasks.filter((t) => t.status === "DONE").length}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="tasks" className="space-y-4">
          {tasksLoading ? (
            <div className="text-center py-8">Loading tasks...</div>
          ) : (
            <>
              {/* Filter Controls */}
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 sm:items-center">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search tasks..."
                    value={taskSearch}
                    onChange={(e) => setTaskSearch(e.target.value)}
                    className="pl-10"
                  />
                </div>

                <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-stretch sm:items-center">
                  <Select value={taskStatusFilter} onValueChange={setTaskStatusFilter}>
                    <SelectTrigger className="w-full sm:w-[180px]">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="TODO">Not Started</SelectItem>
                      <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                      <SelectItem value="REVIEW">In Review</SelectItem>
                      <SelectItem value="DONE">Completed</SelectItem>
                      <SelectItem value="BLOCKED">Blocked</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={taskPriorityFilter} onValueChange={setTaskPriorityFilter}>
                    <SelectTrigger className="w-full sm:w-[180px]">
                      <SelectValue placeholder="Priority" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Priority</SelectItem>
                      <SelectItem value="URGENT">Urgent</SelectItem>
                      <SelectItem value="HIGH">High</SelectItem>
                      <SelectItem value="MEDIUM">Medium</SelectItem>
                      <SelectItem value="LOW">Low</SelectItem>
                    </SelectContent>
                  </Select>

                  {(taskSearch || taskStatusFilter !== "all" || taskPriorityFilter !== "all") && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full sm:w-auto"
                      onClick={() => {
                        setTaskSearch("")
                        setTaskStatusFilter("all")
                        setTaskPriorityFilter("all")
                      }}
                    >
                      Clear Filters
                    </Button>
                  )}
                </div>
              </div>

              <TaskListView
                tasks={filteredTasks}
                projectId={projectId}
                onTaskUpdate={fetchTasks}
                readOnly={true}
                showCriticalPath={false}
                showDragHandles={false}
                clientMode={true}
                onTaskClick={(task) => setSelectedTask(task)}
              />
            </>
          )}
        </TabsContent>

        <TabsContent value="reports">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Project Reports
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                View all reports related to this project
              </p>
              <Button asChild>
                <Link href="/dashboard/client-portal/reports">View Reports</Link>
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Client Task Detail Panel */}
      <ClientTaskDetailPanel
        task={selectedTask}
        isOpen={selectedTask !== null}
        onClose={() => setSelectedTask(null)}
        projectId={projectId}
      />
    </div>
  )
}
