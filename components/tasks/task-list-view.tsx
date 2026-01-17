"use client"

import React, { useState } from "react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { TaskStatusBadge } from "./task-status-badge"
import { TaskPriorityBadge } from "./task-priority-badge"
import { TaskDetailPanel } from "./task-detail-panel"
import { AddToReportDialog } from "./add-to-report-dialog"
import { TaskReportBadge } from "./task-report-badge"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import {
  ChevronRight,
  ChevronDown,
  MoreVertical,
  Edit,
  Trash2,
  Plus,
  GripVertical,
  AlertTriangle,
  FileText,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { format } from "date-fns"
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core"
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { toast } from "sonner"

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

type CriticalPathData = {
  criticalPath: string[]
  taskMetrics: Record<
    string,
    {
      earlyStart: string
      earlyFinish: string
      lateStart: string
      lateFinish: string
      slack: number
      isCritical: boolean
    }
  >
  projectDuration: number
  projectStartDate: string
  projectEndDate: string
}

type TaskListViewProps = {
  tasks: Task[]
  projectId: string
  onEditTask?: (task: Task) => void
  onDeleteTask?: (taskId: string) => Promise<void>
  onCreateSubtask?: (parentTask: Task) => void
  onTaskUpdate: () => void
  onTaskStatusUpdate?: (taskId: string, newStatus: TaskStatus) => Promise<void>
  criticalPathData?: CriticalPathData | null
  // CLIENT mode props
  readOnly?: boolean
  showCriticalPath?: boolean
  showDragHandles?: boolean
  clientMode?: boolean
  onTaskClick?: (task: Task) => void
}

export function TaskListView({
  tasks,
  projectId,
  onEditTask,
  onDeleteTask,
  onCreateSubtask,
  onTaskUpdate,
  onTaskStatusUpdate,
  criticalPathData,
  readOnly = false,
  showCriticalPath = true,
  showDragHandles = true,
  clientMode = false,
  onTaskClick,
}: TaskListViewProps) {
  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(new Set())
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [isAddToReportDialogOpen, setIsAddToReportDialogOpen] = useState(false)
  const [taskToAddToReport, setTaskToAddToReport] = useState<Task | null>(null)

  const handleDeleteTaskClick = async (taskId: string) => {
    if (!onDeleteTask) return

    // Close detail panel if the deleted task is selected
    if (selectedTask?.id === taskId) {
      setSelectedTask(null)
    }

    // Call parent's delete handler (handles optimistic update)
    await onDeleteTask(taskId)
  }

  const handleTaskClick = (task: Task) => {
    if (clientMode && onTaskClick) {
      onTaskClick(task)
    } else {
      setSelectedTask(task)
    }
  }

  // Sensors for drag and drop
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  // Handle drag end
  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event

    if (!over || active.id === over.id) {
      return
    }

    // Find the tasks being dragged
    const activeTask = tasks.find((t) => t.id === active.id)
    const overTask = tasks.find((t) => t.id === over.id)

    if (!activeTask || !overTask) {
      return
    }

    // Only allow reordering within same parent
    if (activeTask.parentTaskId !== overTask.parentTaskId) {
      toast.error("No se pueden mover tareas entre diferentes niveles padre")
      return
    }

    // Get all tasks at this level
    const parentId = activeTask.parentTaskId
    const siblingTasks = tasks.filter((t) => t.parentTaskId === parentId)
    const siblingIds = siblingTasks.map((t) => t.id)

    const oldIndex = siblingIds.indexOf(active.id as string)
    const newIndex = siblingIds.indexOf(over.id as string)

    // Reorder siblings
    const reorderedIds = arrayMove(siblingIds, oldIndex, newIndex)

    // Calculate new WBS codes based on parent
    const parentTask = parentId ? tasks.find((t) => t.id === parentId) : null
    const parentWbs = parentTask?.wbsCode || ""

    // Build a map of old WBS codes to new WBS codes for updating children
    const wbsCodeMap = new Map<string, string>()
    reorderedIds.forEach((id, index) => {
      const task = tasks.find((t) => t.id === id)
      if (task?.wbsCode) {
        const newWbsNumber = index + 1
        const newWbsCode = parentWbs ? `${parentWbs}.${newWbsNumber}` : `${newWbsNumber}`
        wbsCodeMap.set(task.wbsCode, newWbsCode)
      }
    })

    // Function to update WBS code recursively for all descendants
    const updateDescendantWbsCodes = (taskId: string, newParentWbs: string) => {
      const children = tasks.filter((t) => t.parentTaskId === taskId)
      const updates: Array<{ id: string; wbsCode: string }> = []

      children.forEach((child, index) => {
        const newWbsCode = `${newParentWbs}.${index + 1}`
        updates.push({ id: child.id, wbsCode: newWbsCode })
        // Recursively update descendants
        updates.push(...updateDescendantWbsCodes(child.id, newWbsCode))
      })

      return updates
    }

    // Collect all updates (siblings + their descendants)
    const allUpdates: Array<{ id: string; order: number; wbsCode: string }> = []

    reorderedIds.forEach((id, index) => {
      const newWbsNumber = index + 1
      const newWbsCode = parentWbs ? `${parentWbs}.${newWbsNumber}` : `${newWbsNumber}`

      // Update the task itself
      allUpdates.push({
        id,
        order: index,
        wbsCode: newWbsCode,
      })

      // Update all its descendants
      const descendantUpdates = updateDescendantWbsCodes(id, newWbsCode)
      descendantUpdates.forEach((desc) => {
        const task = tasks.find((t) => t.id === desc.id)
        allUpdates.push({
          id: desc.id,
          order: task?.order || 0,
          wbsCode: desc.wbsCode,
        })
      })
    })

    // Update order and WBS codes in database
    try {
      const orderUpdates = allUpdates

      const response = await fetch(`/api/projects/${projectId}/tasks/reorder`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updates: orderUpdates }),
      })

      if (!response.ok) {
        throw new Error("Failed to reorder tasks")
      }

      toast.success("Tareas reordenadas exitosamente")
      // Refresh tasks from server to get updated order and WBS codes
      onTaskUpdate()
    } catch (error) {
      console.error("Error reordering tasks:", error)
      toast.error("Error al reordenar tareas")
    }
  }

  /**
   * Sorts WBS codes in hierarchical order (1, 1.1, 1.1.1, 1.2, 2, 2.1, etc.)
   */
  const compareWbsCodes = (a: string | null, b: string | null): number => {
    if (!a && !b) return 0
    if (!a) return 1
    if (!b) return -1

    const aParts = a.split(".").map(Number)
    const bParts = b.split(".").map(Number)

    const maxLength = Math.max(aParts.length, bParts.length)

    for (let i = 0; i < maxLength; i++) {
      const aVal = aParts[i] || 0
      const bVal = bParts[i] || 0

      if (aVal !== bVal) {
        return aVal - bVal
      }
    }

    return 0
  }

  // Organize tasks into hierarchy
  const rootTasks = tasks.filter((t) => !t.parentTaskId)
  const taskMap = new Map(tasks.map((t) => [t.id, t]))

  const toggleExpand = (taskId: string) => {
    const newExpanded = new Set(expandedTasks)
    if (newExpanded.has(taskId)) {
      newExpanded.delete(taskId)
    } else {
      newExpanded.add(taskId)
    }
    setExpandedTasks(newExpanded)
  }

  const getTaskChildren = (parentId: string): Task[] => {
    return tasks.filter((t) => t.parentTaskId === parentId)
  }

  // Format dependencies for display (e.g., "1.1 (FS), 1.2 (SS)")
  const formatDependencies = (task: Task): string => {
    if (!task.dependencies || task.dependencies.length === 0) {
      return "-"
    }

    const dependencyTypeAbbr: Record<string, string> = {
      FINISH_TO_START: "FS",
      START_TO_START: "SS",
      FINISH_TO_FINISH: "FF",
      START_TO_FINISH: "SF",
    }

    return task.dependencies
      .map((dep: any) => {
        const wbs = dep.predecessor?.wbsCode || dep.predecessor?.name || dep.predecessorId
        const type = dependencyTypeAbbr[dep.dependencyType] || dep.dependencyType
        const lag = dep.lagDays > 0 ? `+${dep.lagDays}d` : ""
        return `${wbs} (${type}${lag})`
      })
      .join(", ")
  }

  // Sortable Row Component with nested children support
  const SortableTaskRow = ({ task, level }: { task: Task; level: number }) => {
    const {
      attributes,
      listeners,
      setNodeRef,
      transform,
      transition,
      isDragging,
    } = useSortable({ id: task.id })

    const style = {
      transform: CSS.Transform.toString(transform),
      transition,
      opacity: isDragging ? 0.5 : 1,
    }

    const hasChildren = task._count.subtasks > 0
    const isExpanded = expandedTasks.has(task.id)
    const children = isExpanded ? getTaskChildren(task.id).sort((a, b) => compareWbsCodes(a.wbsCode, b.wbsCode)) : []
    const childrenIds = children.map((c) => c.id)

    return (
      <React.Fragment key={task.id}>
        <TableRow
          ref={setNodeRef}
          style={style}
          className="hover:bg-muted/50 cursor-pointer"
          onClick={() => handleTaskClick(task)}
        >
          {/* Drag Handle + WBS Code + Task Name with Expand/Collapse */}
          <TableCell className="font-medium">
            <div className="flex items-center gap-2" style={{ paddingLeft: `${level * 24}px` }}>
              {/* Drag Handle */}
              {showDragHandles && (
                <div
                  {...attributes}
                  {...listeners}
                  onClick={(e) => e.stopPropagation()}
                  className="cursor-grab active:cursor-grabbing"
                >
                  <GripVertical className="h-4 w-4 text-muted-foreground" />
                </div>
              )}

              {hasChildren ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleExpand(task.id)
                  }}
                >
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </Button>
              ) : (
                <div className="w-6" />
              )}
              <div className="flex items-center gap-2">
                {task.wbsCode && (
                  <span className="text-xs text-muted-foreground">
                    {task.wbsCode}
                  </span>
                )}
                <span>{task.name}</span>
              </div>
            </div>
          </TableCell>

          {/* Assignee */}
          <TableCell>
            {task.assignee ? (
              <span className="text-sm">{task.assignee.name}</span>
            ) : task.client ? (
              <span className="text-sm">
                {task.contact
                  ? `${task.client.name} - ${task.contact.name}`
                  : task.client.name}
              </span>
            ) : (
              <span className="text-sm text-muted-foreground">Sin asignar</span>
            )}
          </TableCell>

          {/* Status */}
          <TableCell>
            <div className="flex items-center gap-2 flex-wrap">
              <TaskStatusBadge status={task.status} />
              {showCriticalPath && criticalPathData?.taskMetrics[task.id]?.isCritical && (
                <Badge variant="error" className="text-xs">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  Crítica
                </Badge>
              )}
            </div>
          </TableCell>

          {/* Reportes */}
          <TableCell>
            <TaskReportBadge taskId={task.id} />
          </TableCell>

          {/* Priority */}
          <TableCell>
            <TaskPriorityBadge priority={task.priority} />
          </TableCell>

          {/* Progress */}
          <TableCell>
            <div className="flex items-center gap-2">
              <Progress value={task.progress} className="w-20 h-2" />
              <span className="text-xs text-muted-foreground w-8">
                {task.progress}%
              </span>
            </div>
          </TableCell>

          {/* Fecha de inicio */}
          <TableCell className="text-sm text-muted-foreground">
            {task.startDate ? format(new Date(task.startDate), "MMM d, yyyy") : "-"}
          </TableCell>

          {/* Fecha de cierre */}
          <TableCell className="text-sm text-muted-foreground">
            {task.endDate ? format(new Date(task.endDate), "MMM d, yyyy") : "-"}
          </TableCell>

          {/* Slack/Float */}
          {showCriticalPath && (
            <TableCell>
              {criticalPathData?.taskMetrics[task.id] ? (
                <span
                  className={
                    criticalPathData.taskMetrics[task.id].slack === 0
                      ? "text-sm font-semibold text-destructive"
                      : "text-sm text-muted-foreground"
                  }
                >
                  {criticalPathData.taskMetrics[task.id].slack} días
                </span>
              ) : (
                <span className="text-sm text-muted-foreground">-</span>
              )}
            </TableCell>
          )}

          {/* Predecessors/Dependencies */}
          <TableCell className="text-sm text-muted-foreground max-w-[200px]">
            <div className="truncate" title={formatDependencies(task)}>
              {formatDependencies(task)}
            </div>
          </TableCell>

          {/* Actions */}
          {!clientMode && (
            <TableCell onClick={(e) => e.stopPropagation()}>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onEditTask?.(task); }}>
                    <Edit className="mr-2 h-4 w-4" />
                    Editar
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onCreateSubtask?.(task); }}>
                    <Plus className="mr-2 h-4 w-4" />
                    Agregar Subtarea
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setTaskToAddToReport(task); setIsAddToReportDialogOpen(true); }}>
                    <FileText className="mr-2 h-4 w-4" />
                    Agregar al Reporte
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={(e) => { e.stopPropagation(); handleDeleteTaskClick(task.id); }}
                    className="text-destructive"
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Eliminar
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </TableCell>
          )}
        </TableRow>

        {/* Render children recursively with their own SortableContext */}
        {isExpanded && children.length > 0 && (
          <SortableContext items={childrenIds} strategy={verticalListSortingStrategy}>
            {children.map((child) => (
              <SortableTaskRow key={child.id} task={child} level={level + 1} />
            ))}
          </SortableContext>
        )}
      </React.Fragment>
    )
  }

  const renderTask = (task: Task, level: number = 0): React.ReactElement => {
    const hasChildren = task._count.subtasks > 0
    const isExpanded = expandedTasks.has(task.id)
    const children = isExpanded ? getTaskChildren(task.id).sort((a, b) => compareWbsCodes(a.wbsCode, b.wbsCode)) : []

    return (
      <React.Fragment key={task.id}>
        <TableRow
          className="hover:bg-muted/50 cursor-pointer"
          onClick={() => handleTaskClick(task)}
        >
          {/* WBS Code + Task Name with Expand/Collapse */}
          <TableCell className="font-medium">
            <div className="flex items-center gap-2" style={{ paddingLeft: `${level * 24}px` }}>
              {hasChildren ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleExpand(task.id)
                  }}
                >
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </Button>
              ) : (
                <div className="w-6" />
              )}
              <div className="flex items-center gap-2">
                {task.wbsCode && (
                  <span className="text-xs text-muted-foreground">
                    {task.wbsCode}
                  </span>
                )}
                <span>{task.name}</span>
              </div>
            </div>
          </TableCell>

          {/* Assignee */}
          <TableCell>
            {task.assignee ? (
              <span className="text-sm">{task.assignee.name}</span>
            ) : task.client ? (
              <span className="text-sm">
                {task.contact
                  ? `${task.client.name} - ${task.contact.name}`
                  : task.client.name}
              </span>
            ) : (
              <span className="text-sm text-muted-foreground">Sin asignar</span>
            )}
          </TableCell>

          {/* Status */}
          <TableCell>
            <div className="flex items-center gap-2 flex-wrap">
              <TaskStatusBadge status={task.status} />
              {showCriticalPath && criticalPathData?.taskMetrics[task.id]?.isCritical && (
                <Badge variant="error" className="text-xs">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  Crítica
                </Badge>
              )}
            </div>
          </TableCell>

          {/* Reportes */}
          <TableCell>
            <TaskReportBadge taskId={task.id} />
          </TableCell>

          {/* Priority */}
          <TableCell>
            <TaskPriorityBadge priority={task.priority} />
          </TableCell>

          {/* Progress */}
          <TableCell>
            <div className="flex items-center gap-2">
              <Progress value={task.progress} className="w-20 h-2" />
              <span className="text-xs text-muted-foreground w-8">
                {task.progress}%
              </span>
            </div>
          </TableCell>

          {/* Fecha de inicio */}
          <TableCell className="text-sm text-muted-foreground">
            {task.startDate ? format(new Date(task.startDate), "MMM d, yyyy") : "-"}
          </TableCell>

          {/* Fecha de cierre */}
          <TableCell className="text-sm text-muted-foreground">
            {task.endDate ? format(new Date(task.endDate), "MMM d, yyyy") : "-"}
          </TableCell>

          {/* Slack/Float */}
          {showCriticalPath && (
            <TableCell>
              {criticalPathData?.taskMetrics[task.id] ? (
                <span
                  className={
                    criticalPathData.taskMetrics[task.id].slack === 0
                      ? "text-sm font-semibold text-destructive"
                      : "text-sm text-muted-foreground"
                  }
                >
                  {criticalPathData.taskMetrics[task.id].slack} días
                </span>
              ) : (
                <span className="text-sm text-muted-foreground">-</span>
              )}
            </TableCell>
          )}

          {/* Predecessors/Dependencies */}
          <TableCell className="text-sm text-muted-foreground max-w-[200px]">
            <div className="truncate" title={formatDependencies(task)}>
              {formatDependencies(task)}
            </div>
          </TableCell>

          {/* Actions */}
          <TableCell onClick={(e) => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onEditTask?.(task); }}>
                  <Edit className="mr-2 h-4 w-4" />
                  Editar
                </DropdownMenuItem>
                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onCreateSubtask?.(task); }}>
                  <Plus className="mr-2 h-4 w-4" />
                  Agregar Subtarea
                </DropdownMenuItem>
                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setTaskToAddToReport(task); setIsAddToReportDialogOpen(true); }}>
                  <FileText className="mr-2 h-4 w-4" />
                  Agregar al Reporte
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={(e) => { e.stopPropagation(); handleDeleteTaskClick(task.id); }}
                  className="text-destructive"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Eliminar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </TableCell>
        </TableRow>

        {/* Render children recursively */}
        {isExpanded && children.map((child) => renderTask(child, level + 1))}
      </React.Fragment>
    )
  }

  if (tasks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <p className="text-muted-foreground">No hay tareas aún</p>
        <p className="text-sm text-muted-foreground mt-1">
          Crea una nueva tarea o importa desde un archivo CSV de WBS
        </p>
      </div>
    )
  }

  // Sort root tasks by WBS code for hierarchical ordering (1, 2, 3, etc.)
  const sortedRootTasks = rootTasks.sort((a, b) => compareWbsCodes(a.wbsCode, b.wbsCode))
  const rootTaskIds = sortedRootTasks.map((t) => t.id)

  return (
    <>
      {/* Desktop Table View */}
      <div className="hidden md:block border rounded-lg">
        {readOnly ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tarea</TableHead>
                <TableHead>Asignado</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Reportes</TableHead>
                <TableHead>Prioridad</TableHead>
                <TableHead>Progreso</TableHead>
                <TableHead>Fecha Inicio</TableHead>
                <TableHead>Fecha Fin</TableHead>
                {showCriticalPath && <TableHead>Holgura</TableHead>}
                <TableHead>Predecesoras</TableHead>
                {!clientMode && <TableHead className="w-12"></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedRootTasks.map((task) => renderTask(task, 0))}
            </TableBody>
          </Table>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tarea</TableHead>
                  <TableHead>Asignado</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Reportes</TableHead>
                  <TableHead>Prioridad</TableHead>
                  <TableHead>Progreso</TableHead>
                  <TableHead>Fecha Inicio</TableHead>
                  <TableHead>Fecha Fin</TableHead>
                  {showCriticalPath && <TableHead>Holgura</TableHead>}
                  <TableHead>Predecesoras</TableHead>
                  {!clientMode && <TableHead className="w-12"></TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                <SortableContext items={rootTaskIds} strategy={verticalListSortingStrategy}>
                  {sortedRootTasks.map((task) => (
                    <SortableTaskRow key={task.id} task={task} level={0} />
                  ))}
                </SortableContext>
              </TableBody>
            </Table>
          </DndContext>
        )}
      </div>

      {/* Mobile Card View */}
      <div className="md:hidden space-y-3">
        {sortedRootTasks.map((task) => (
          <MobileTaskCard
            key={task.id}
            task={task}
            level={0}
            tasks={tasks}
            expandedTasks={expandedTasks}
            toggleExpand={toggleExpand}
            getTaskChildren={getTaskChildren}
            compareWbsCodes={compareWbsCodes}
            onSelectTask={clientMode && onTaskClick ? onTaskClick : setSelectedTask}
            onEditTask={onEditTask}
            onCreateSubtask={onCreateSubtask}
            onDeleteTask={handleDeleteTaskClick}
            setTaskToAddToReport={setTaskToAddToReport}
            setIsAddToReportDialogOpen={setIsAddToReportDialogOpen}
            criticalPathData={criticalPathData}
            showCriticalPath={showCriticalPath}
            clientMode={clientMode}
          />
        ))}
      </div>

      {/* Task Detail Panel - Only for internal users */}
      {!clientMode && (
        <TaskDetailPanel
          task={selectedTask}
          tasks={tasks}
          isOpen={selectedTask !== null}
          onClose={() => setSelectedTask(null)}
          onUpdate={onTaskUpdate}
          onDelete={handleDeleteTaskClick}
          projectId={projectId}
          onTaskNavigate={(task) => setSelectedTask(task)}
        />
      )}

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

// Mobile Task Card Component
const MobileTaskCard = ({
  task,
  level,
  tasks,
  expandedTasks,
  toggleExpand,
  getTaskChildren,
  compareWbsCodes,
  onSelectTask,
  onEditTask,
  onCreateSubtask,
  onDeleteTask,
  setTaskToAddToReport,
  setIsAddToReportDialogOpen,
  criticalPathData,
  showCriticalPath = true,
  clientMode = false,
}: {
  task: Task
  level: number
  tasks: Task[]
  expandedTasks: Set<string>
  toggleExpand: (taskId: string) => void
  getTaskChildren: (parentId: string) => Task[]
  compareWbsCodes: (a: string | null, b: string | null) => number
  onSelectTask: (task: Task) => void
  onEditTask?: (task: Task) => void
  onCreateSubtask?: (task: Task) => void
  onDeleteTask?: (taskId: string) => Promise<void>
  setTaskToAddToReport: (task: Task) => void
  setIsAddToReportDialogOpen: (open: boolean) => void
  criticalPathData?: CriticalPathData | null
  showCriticalPath?: boolean
  clientMode?: boolean
}) => {
  const hasChildren = task._count.subtasks > 0
  const isExpanded = expandedTasks.has(task.id)
  const children = isExpanded ? getTaskChildren(task.id).sort((a, b) => compareWbsCodes(a.wbsCode, b.wbsCode)) : []

  return (
    <>
      <Card
        className="p-4 cursor-pointer hover:bg-muted/50 active:bg-muted"
        onClick={() => onSelectTask(task)}
        style={{ marginLeft: `${level * 16}px` }}
      >
        <div className="space-y-3">
          {/* Header with expand/collapse and name */}
          <div className="flex items-start gap-2">
            {hasChildren && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0 flex-shrink-0"
                onClick={(e) => {
                  e.stopPropagation()
                  toggleExpand(task.id)
                }}
              >
                {isExpanded ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </Button>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                {task.wbsCode && (
                  <span className="text-xs text-muted-foreground font-mono">
                    {task.wbsCode}
                  </span>
                )}
                {showCriticalPath && criticalPathData?.taskMetrics[task.id]?.isCritical && (
                  <Badge variant="error" className="text-xs">
                    <AlertTriangle className="h-3 w-3 mr-1" />
                    Crítica
                  </Badge>
                )}
              </div>
              <h3 className="font-semibold text-base mt-1">{task.name}</h3>
            </div>
          </div>

          {/* Assignee */}
          <div className="text-sm">
            <span className="text-muted-foreground">Asignado: </span>
            {task.assignee ? (
              <span>{task.assignee.name}</span>
            ) : task.client ? (
              <span>
                {task.contact
                  ? `${task.client.name} - ${task.contact.name}`
                  : task.client.name}
              </span>
            ) : (
              <span className="text-muted-foreground">Sin asignar</span>
            )}
          </div>

          {/* Status and Priority */}
          <div className="flex items-center gap-2 flex-wrap">
            <TaskStatusBadge status={task.status} />
            <TaskPriorityBadge priority={task.priority} />
          </div>

          {/* Reportes */}
          <div className="mt-2">
            <TaskReportBadge taskId={task.id} />
          </div>

          {/* Progress */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Progreso</span>
              <span className="font-semibold">{task.progress}%</span>
            </div>
            <Progress value={task.progress} className="h-2" />
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <span className="text-muted-foreground block text-xs">Inicio</span>
              <span className="font-medium">
                {task.startDate ? format(new Date(task.startDate), "MMM d, yyyy") : "-"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block text-xs">Fin</span>
              <span className="font-medium">
                {task.endDate ? format(new Date(task.endDate), "MMM d, yyyy") : "-"}
              </span>
            </div>
          </div>

          {/* Slack if available */}
          {showCriticalPath && criticalPathData?.taskMetrics[task.id] && (
            <div className="text-sm">
              <span className="text-muted-foreground">Holgura: </span>
              <span
                className={
                  criticalPathData.taskMetrics[task.id].slack === 0
                    ? "font-semibold text-destructive"
                    : ""
                }
              >
                {criticalPathData.taskMetrics[task.id].slack} días
              </span>
            </div>
          )}

          {/* Actions */}
          {!clientMode && (
            <div className="flex items-center justify-end gap-2 pt-2 border-t flex-wrap">
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation()
                  onEditTask?.(task)
                }}
              >
                <Edit className="h-4 w-4 mr-2" />
                Editar
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation()
                  setTaskToAddToReport(task)
                  setIsAddToReportDialogOpen(true)
                }}
              >
                <FileText className="h-4 w-4 mr-2" />
                Reporte
              </Button>
              {hasChildren && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation()
                    onCreateSubtask?.(task)
                  }}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Subtarea
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation()
                  onDeleteTask?.(task.id)
                }}
                className="text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </Card>

      {/* Render children recursively */}
      {isExpanded && children.map((child) => (
        <MobileTaskCard
          key={child.id}
          task={child}
          level={level + 1}
          tasks={tasks}
          expandedTasks={expandedTasks}
          toggleExpand={toggleExpand}
          getTaskChildren={getTaskChildren}
          compareWbsCodes={compareWbsCodes}
          onSelectTask={onSelectTask}
          onEditTask={onEditTask}
          onCreateSubtask={onCreateSubtask}
          onDeleteTask={onDeleteTask}
          setTaskToAddToReport={setTaskToAddToReport}
          setIsAddToReportDialogOpen={setIsAddToReportDialogOpen}
          criticalPathData={criticalPathData}
          showCriticalPath={showCriticalPath}
          clientMode={clientMode}
        />
      ))}
    </>
  )
}
