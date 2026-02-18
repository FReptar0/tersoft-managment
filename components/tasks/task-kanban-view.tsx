"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Button } from "@/components/ui/button"
import { TaskStatusBadge } from "./task-status-badge"
import { TaskPriorityBadge } from "./task-priority-badge"
import { TaskDetailPanel } from "./task-detail-panel"
import { AddToReportDialog } from "./add-to-report-dialog"
import { TaskReportBadge } from "./task-report-badge"
import { Calendar, User, MoreVertical, Edit, Trash2, Plus, FileText } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragEndEvent,
  DragOverEvent,
  useDroppable,
} from "@dnd-kit/core"
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { format } from "date-fns"
import { sileo } from "sileo"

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

type TaskKanbanViewProps = {
  tasks: Task[]
  projectId: string
  onEditTask: (task: Task) => void
  onDeleteTask: (taskId: string) => Promise<void>
  onTaskUpdate: () => void
  onTaskStatusUpdate: (taskId: string, newStatus: TaskStatus) => Promise<void>
}

const COLUMNS: { id: TaskStatus; label: string }[] = [
  { id: "TODO", label: "To Do" },
  { id: "IN_PROGRESS", label: "In Progress" },
  { id: "BLOCKED", label: "Blocked" },
  { id: "REVIEW", label: "Review" },
  { id: "DONE", label: "Done" },
]

function TaskCard({
  task,
  onClick,
  onAddToReport,
}: {
  task: Task
  onClick: () => void
  onAddToReport: (task: Task) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: task.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <div ref={setNodeRef} style={style} {...attributes}>
      <Card className="mb-3 hover:shadow-md transition-shadow cursor-pointer" onClick={onClick}>
        <CardContent className="p-4 space-y-3">
          {/* Header */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <div className="cursor-move" {...listeners} onClick={(e) => e.stopPropagation()}>
                {task.wbsCode && (
                  <Badge variant="default" className="mb-2 text-xs">
                    {task.wbsCode}
                  </Badge>
                )}
                <h4 className="font-medium text-sm leading-tight">{task.name}</h4>
              </div>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                <Button variant="ghost" size="sm" className="h-6 w-6 p-0">
                  <MoreVertical className="h-3 w-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onAddToReport(task); }}>
                  <FileText className="mr-2 h-3 w-3" />
                  Agregar al Reporte
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Description (truncated) */}
          {task.description && (
            <p className="text-xs text-muted-foreground line-clamp-2" title={task.description}>
              {task.description}
            </p>
          )}

          {/* Priority and Report Badge */}
          <div className="flex items-center gap-2 flex-wrap">
            <TaskPriorityBadge priority={task.priority} />
            <TaskReportBadge taskId={task.id} />
          </div>

          {/* Progress Bar */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Progress</span>
              <span className="font-medium">{task.progress}%</span>
            </div>
            <Progress value={task.progress} className="h-1.5" />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t">
            {task.assignee ? (
              <div className="flex items-center gap-1">
                <User className="h-3 w-3" />
                <span className="truncate">{task.assignee.name}</span>
              </div>
            ) : task.client ? (
              <div className="flex items-center gap-1">
                <User className="h-3 w-3" />
                <span className="truncate">
                  {task.contact
                    ? `${task.client.name} - ${task.contact.name}`
                    : task.client.name}
                </span>
              </div>
            ) : (
              <span>Sin asignar</span>
            )}
            {task.endDate && (
              <div className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                <span>{format(new Date(task.endDate), "MMM d")}</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function DroppableColumn({
  columnId,
  children
}: {
  columnId: TaskStatus
  children: React.ReactNode
}) {
  const { setNodeRef } = useDroppable({
    id: columnId,
  })

  return (
    <div ref={setNodeRef} className="min-h-[200px]">
      {children}
    </div>
  )
}

export function TaskKanbanView({
  tasks,
  projectId,
  onEditTask,
  onDeleteTask,
  onTaskUpdate,
  onTaskStatusUpdate,
}: TaskKanbanViewProps) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [isDetailPanelOpen, setIsDetailPanelOpen] = useState(false)
  const [isAddToReportDialogOpen, setIsAddToReportDialogOpen] = useState(false)
  const [taskToAddToReport, setTaskToAddToReport] = useState<Task | null>(null)

  const handleTaskClick = (task: Task) => {
    setSelectedTask(task)
    setIsDetailPanelOpen(true)
  }

  const handleTaskNavigate = (task: Task) => {
    setSelectedTask(task)
  }

  const handleDetailPanelClose = () => {
    setIsDetailPanelOpen(false)
    setSelectedTask(null)
  }

  const handleDetailPanelUpdate = () => {
    onTaskUpdate()
  }

  const handleDeleteTaskClick = async (taskId: string) => {
    // Close the detail panel
    setIsDetailPanelOpen(false)
    setSelectedTask(null)

    // Call parent's delete handler (handles optimistic update)
    await onDeleteTask(taskId)
  }

  const handleAddToReport = (task: Task) => {
    setTaskToAddToReport(task)
    setIsAddToReportDialogOpen(true)
  }

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor)
  )

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string)
  }

  const handleDragOver = (event: DragOverEvent) => {
    const { over } = event
    setOverId(over ? (over.id as string) : null)
  }

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    setActiveId(null)
    setOverId(null)

    if (!over) return

    const taskId = active.id as string
    let newStatus: TaskStatus

    // Check if we dropped on a column or on another task
    const droppedOnTask = tasks.find((t) => t.id === over.id)
    if (droppedOnTask) {
      // Dropped on another task - use that task's status
      newStatus = droppedOnTask.status
    } else {
      // Dropped on a column directly
      newStatus = over.id as TaskStatus
    }

    const task = tasks.find((t) => t.id === taskId)
    if (!task || task.status === newStatus) return

    console.log("Kanban drag: taskId", taskId, "newStatus", newStatus)

    // Call parent's status update handler (handles optimistic update)
    await onTaskStatusUpdate(taskId, newStatus)
  }

  const getTasksForColumn = (status: TaskStatus) => {
    return tasks.filter((t) => t.status === status)
  }

  const activeTask = activeId ? tasks.find((t) => t.id === activeId) : null

  return (
    <>
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {COLUMNS.map((column) => {
          const columnTasks = getTasksForColumn(column.id)

          return (
            <div key={column.id} className="flex flex-col">
              <Card className="flex-1">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium flex items-center justify-between">
                    <span>{column.label}</span>
                    <Badge variant="default" className="ml-2">
                      {columnTasks.length}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <DroppableColumn columnId={column.id}>
                    <SortableContext
                      items={columnTasks.map((t) => t.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      {columnTasks.length === 0 ? (
                        <div className="flex items-center justify-center h-32 text-sm text-muted-foreground">
                          Sin tareas
                        </div>
                      ) : (
                        columnTasks.map((task) => (
                          <TaskCard
                            key={task.id}
                            task={task}
                            onClick={() => handleTaskClick(task)}
                            onAddToReport={handleAddToReport}
                          />
                        ))
                      )}
                    </SortableContext>
                  </DroppableColumn>
                </CardContent>
              </Card>
            </div>
          )
        })}
      </div>

      <DragOverlay>
        {activeTask && (
          <Card className="w-[300px] cursor-grabbing shadow-lg">
            <CardContent className="p-4">
              <h4 className="font-medium text-sm">{activeTask.name}</h4>
            </CardContent>
          </Card>
        )}
      </DragOverlay>
    </DndContext>

    <TaskDetailPanel
      task={selectedTask}
      tasks={tasks}
      isOpen={isDetailPanelOpen}
      onClose={handleDetailPanelClose}
      onUpdate={handleDetailPanelUpdate}
      onDelete={handleDeleteTaskClick}
      projectId={projectId}
      onTaskNavigate={handleTaskNavigate}
    />

    {/* Add to Report Dialog */}
    {taskToAddToReport && (
      <AddToReportDialog
        task={taskToAddToReport}
        isOpen={isAddToReportDialogOpen}
        onClose={() => {
          setIsAddToReportDialogOpen(false)
          setTaskToAddToReport(null)
        }}
        onSuccess={() => {
          onTaskUpdate()
        }}
      />
    )}
  </>
  )
}
