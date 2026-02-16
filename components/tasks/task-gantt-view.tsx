"use client"

import { useMemo, useState, useEffect, useRef, useContext } from "react"
import {
  GanttProvider,
  GanttTimeline,
  GanttHeader,
  GanttSidebar,
  GanttSidebarGroup,
  GanttSidebarItem,
  GanttFeatureList,
  GanttFeatureListGroup,
  GanttFeatureRow,
  GanttToday,
  type GanttFeature,
  type GanttStatus,
} from "@/components/ui/shadcn-io/gantt"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { TaskDetailPanel } from "./task-detail-panel"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { X, Filter, Calendar, Clock } from "lucide-react"
import { sileo } from "sileo"
import { TaskStatusBadge } from "./task-status-badge"
import { TaskPriorityBadge } from "./task-priority-badge"
import { format, differenceInDays } from "date-fns"
import { parseDate } from "@/lib/time-utils"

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

type TaskGanttViewProps = {
  tasks: Task[]
  setTasks: React.Dispatch<React.SetStateAction<Task[]>>
  projectId: string
  onTaskUpdate: () => Promise<void>
  criticalPathData?: CriticalPathData | null
}

// Define status colors matching the app theme
const STATUS_COLORS: Record<TaskStatus, GanttStatus> = {
  TODO: { id: "TODO", name: "To Do", color: "#94a3b8" },
  IN_PROGRESS: { id: "IN_PROGRESS", name: "In Progress", color: "#3b82f6" },
  BLOCKED: { id: "BLOCKED", name: "Blocked", color: "#ef4444" },
  REVIEW: { id: "REVIEW", name: "Review", color: "#f59e0b" },
  DONE: { id: "DONE", name: "Done", color: "#10b981" },
  CANCELLED: { id: "CANCELLED", name: "Cancelled", color: "#6b7280" },
}

/**
 * Sorts WBS codes in hierarchical order (1, 1.1, 1.1.1, 1.2, 2, 2.1, etc.)
 */
function compareWbsCodes(a: string | null, b: string | null): number {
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

/**
 * Component that automatically scrolls to the first task when the Gantt view loads
 * Only runs once on initial mount, not on subsequent updates
 */
function AutoScrollToFirstTask({ feature }: { feature: GanttFeature | null }) {
  const hasScrolledRef = useRef(false)

  useEffect(() => {
    // Only scroll once on initial mount
    if (!feature || hasScrolledRef.current) {
      return
    }

    // Small delay to ensure the Gantt has initialized and centered itself
    const timer = setTimeout(() => {
      const ganttContainer = document.querySelector('.gantt') as HTMLElement | null

      if (ganttContainer) {
        // Get the current centered position
        const currentScrollLeft = ganttContainer.scrollLeft

        // Shift it to the left by about 300px to show more context before tasks
        const adjustedScrollPosition = Math.max(0, currentScrollLeft - 300)

        // Set scroll position
        ganttContainer.scrollLeft = adjustedScrollPosition

        // Mark as scrolled so it doesn't run again
        hasScrolledRef.current = true
      }
    }, 100) // Much faster - happens almost immediately after initialization

    return () => clearTimeout(timer)
  }, [feature])

  return null
}

export function TaskGanttView({
  tasks,
  setTasks,
  projectId,
  onTaskUpdate,
  criticalPathData,
}: TaskGanttViewProps) {
  const [statusFilter, setStatusFilter] = useState<string>("ALL")
  const [assigneeFilter, setAssigneeFilter] = useState<string>("ALL")
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [ganttVersion, setGanttVersion] = useState(0)
  const remountTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (remountTimeoutRef.current) {
        clearTimeout(remountTimeoutRef.current)
      }
    }
  }, [])

  // Get unique assignees for filter
  const assignees = useMemo(() => {
    const uniqueAssignees = new Map<string, { id: string; name: string }>()
    tasks.forEach((task) => {
      if (task.assignee) {
        uniqueAssignees.set(task.assignee.id, task.assignee)
      }
    })
    return Array.from(uniqueAssignees.values())
  }, [tasks])

  // Filter and convert tasks to Gantt features
  const features: GanttFeature[] = useMemo(() => {
    console.log(`[Gantt] Computing features from ${tasks.length} tasks`)

    const result = tasks
      .filter((task) => {
        // Must have dates
        if (!task.startDate || !task.endDate) {
          console.log(`[Gantt] Filtering out task ${task.wbsCode} - ${task.name}: missing dates`)
          return false
        }

        // Apply status filter
        if (statusFilter !== "ALL" && task.status !== statusFilter) {
          console.log(`[Gantt] Filtering out task ${task.wbsCode} - ${task.name}: status filter`)
          return false
        }

        // Apply assignee filter
        if (assigneeFilter !== "ALL") {
          if (assigneeFilter === "UNASSIGNED" && task.assignee) {
            console.log(`[Gantt] Filtering out task ${task.wbsCode} - ${task.name}: assignee filter (assigned)`)
            return false
          }
          if (assigneeFilter !== "UNASSIGNED" && task.assignee?.id !== assigneeFilter) {
            console.log(`[Gantt] Filtering out task ${task.wbsCode} - ${task.name}: assignee filter (not matching)`)
            return false
          }
        }

        return true
      })
      .map((task) => {
        // Check if task is on critical path
        const isCritical = criticalPathData?.taskMetrics[task.id]?.isCritical || false

        return {
          id: task.id,
          name: task.wbsCode ? `${task.wbsCode} - ${task.name}` : task.name,
          startAt: parseDate(task.startDate)!,
          endAt: parseDate(task.endDate)!,
          // Use red color for critical tasks, otherwise use status color
          status: isCritical
            ? { id: "CRITICAL", name: "Critical", color: "#ef4444" }
            : STATUS_COLORS[task.status],
          lane: task.parentTaskId || undefined,
        }
      })

    console.log(`[Gantt] Features computed: ${result.length} features from ${tasks.length} tasks`)
    console.log(`[Gantt] Task IDs in features:`, result.map(f => f.name))
    return result
  }, [tasks, statusFilter, assigneeFilter, criticalPathData])

  // Sort tasks by WBS code for proper hierarchical ordering
  const sortedTasks = useMemo(() => {
    return [...tasks].sort((a, b) => compareWbsCodes(a.wbsCode, b.wbsCode))
  }, [tasks])

  // Build a single flat list of features in WBS order (no grouping by parent)
  const orderedFeatures = useMemo(() => {
    // Simply sort all features by their WBS code
    return [...features].sort((a, b) => {
      const taskA = tasks.find(t => t.id === a.id)
      const taskB = tasks.find(t => t.id === b.id)
      return compareWbsCodes(taskA?.wbsCode || null, taskB?.wbsCode || null)
    })
  }, [features, tasks])

  // Key that changes after successful sync to force remount with fresh data
  // Includes version counter that increments after server updates complete
  const ganttKey = useMemo(() => {
    return `v${ganttVersion}-${features.map(f => f.id).sort().join(',')}`
  }, [ganttVersion, features])

  // Calculate the earliest start date to focus the timeline
  const earliestStartDate = useMemo(() => {
    if (features.length === 0) return new Date()
    return features.reduce((earliest, feature) => {
      return feature.startAt < earliest ? feature.startAt : earliest
    }, features[0].startAt)
  }, [features])

  // Calculate dependency lines for SVG overlay
  const dependencyLines = useMemo(() => {
    if (!criticalPathData) return []

    const lines: Array<{
      id: string
      predecessorId: string
      dependentId: string
      isCritical: boolean
    }> = []

    // Iterate through filtered tasks only (those shown in Gantt)
    const visibleTaskIds = new Set(features.map((f) => f.id))

    tasks.forEach((task) => {
      // Only process tasks that are visible in the Gantt
      if (!visibleTaskIds.has(task.id)) return

      task.dependencies?.forEach((dep) => {
        // Only show arrow if predecessor is also visible
        if (!visibleTaskIds.has(dep.predecessorId)) return

        const predIsCritical = criticalPathData.taskMetrics[dep.predecessorId]?.isCritical || false
        const depIsCritical = criticalPathData.taskMetrics[task.id]?.isCritical || false

        // Arrow is critical if both tasks are on critical path
        const isCritical = predIsCritical && depIsCritical

        lines.push({
          id: `${dep.predecessorId}-${task.id}`,
          predecessorId: dep.predecessorId,
          dependentId: task.id,
          isCritical,
        })
      })
    })

    return lines
  }, [tasks, features, criticalPathData])

  // Handle task selection - open detail panel
  const handleSelectTask = (id: string) => {
    const task = tasks.find((t) => t.id === id)
    if (task) {
      setSelectedTask(task)
    }
  }

  // Handle task deletion from detail panel
  const handleDeleteTask = async (taskId: string) => {
    // Close detail panel if the deleted task is selected
    if (selectedTask?.id === taskId) {
      setSelectedTask(null)
    }

    try {
      const response = await fetch(`/api/projects/${projectId}/tasks?taskId=${taskId}`, {
        method: "DELETE",
      })

      if (!response.ok) {
        throw new Error("Failed to delete task")
      }

      sileo.success({ title: "Tarea eliminada exitosamente" })
      onTaskUpdate()
    } catch (error) {
      console.error("Error deleting task:", error)
      sileo.error({ title: "Error al eliminar la tarea" })
    }
  }

  // Handle date changes from dragging with optimistic updates + guaranteed real-time sync
  const handleDateChange = async (id: string, startAt: Date, endAt: Date | null) => {
    if (!endAt) return

    // Store original tasks for revert on error
    const originalTasks = tasks

    // Find the dragged task
    const draggedTask = tasks.find(t => t.id === id)
    if (!draggedTask) return

    // STEP 1: Optimistic update - just the dragged task for instant feedback
    setTasks((prevTasks) =>
      prevTasks.map((t) =>
        t.id === id
          ? {
              ...t,
              startDate: startAt.toISOString(),
              endDate: endAt.toISOString(),
            }
          : t
      )
    )

    try {
      console.log(`[Gantt] Updating task ${id} to ${startAt.toISOString()} - ${endAt.toISOString()}`)

      // STEP 2: Update server (will handle recursive cascading)
      const response = await fetch(`/api/projects/${projectId}/tasks`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: id,
          startDate: startAt.toISOString(),
          endDate: endAt.toISOString(),
        }),
      })

      if (!response.ok) {
        console.error(`[Gantt] Server error:`, response.status)
        // Revert on error
        setTasks(originalTasks)
        throw new Error("Failed to update task dates")
      }

      const result = await response.json()
      console.log(`[Gantt] Server response:`, result)

      // STEP 3: Fetch fresh data with all cascading changes
      console.log(`[Gantt] Fetching fresh data...`)
      await onTaskUpdate()
      console.log(`[Gantt] Refresh complete`)

      // STEP 4: Force remount to show all cascading updates in real-time
      // Clear any pending remount from previous drags
      if (remountTimeoutRef.current) {
        clearTimeout(remountTimeoutRef.current)
      }

      // Small delay to debounce rapid drags, then remount
      remountTimeoutRef.current = setTimeout(() => {
        console.log(`[Gantt] Remounting to show cascading updates`)
        setGanttVersion(v => v + 1)
      }, 100)
    } catch (error) {
      console.error("Error updating task dates:", error)
      sileo.error({ title: "Error al actualizar las fechas de la tarea" })
      // Revert to original state
      setTasks(originalTasks)
    }
  }

  // Clear all filters
  const clearFilters = () => {
    setStatusFilter("ALL")
    setAssigneeFilter("ALL")
  }

  const hasActiveFilters = statusFilter !== "ALL" || assigneeFilter !== "ALL"

  if (features.length === 0 && !hasActiveFilters) {
    return (
      <div className="flex items-center justify-center py-12 text-center border rounded-lg">
        <div className="space-y-2">
          <p className="text-muted-foreground">No hay tareas con fechas definidas</p>
          <p className="text-sm text-muted-foreground">
            Asigna fechas de inicio y fin a las tareas para verlas en el diagrama de Gantt
          </p>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="space-y-4">
        {/* Filters */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 p-4 border rounded-lg bg-muted/30">
          <Filter className="h-4 w-4 text-muted-foreground hidden sm:block" />
          <div className="flex-1 flex flex-col sm:flex-row items-stretch gap-3 sm:gap-4">
            <div className="space-y-1 flex-1">
              <Label className="text-xs">Estado</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full sm:w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Todos los estados</SelectItem>
                  <SelectItem value="TODO">Por Hacer</SelectItem>
                  <SelectItem value="IN_PROGRESS">En Progreso</SelectItem>
                  <SelectItem value="BLOCKED">Bloqueado</SelectItem>
                  <SelectItem value="REVIEW">Revisión</SelectItem>
                  <SelectItem value="DONE">Hecho</SelectItem>
                  <SelectItem value="CANCELLED">Cancelado</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1 flex-1">
              <Label className="text-xs">Asignado a</Label>
              <Select value={assigneeFilter} onValueChange={setAssigneeFilter}>
                <SelectTrigger className="w-full sm:w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Todos</SelectItem>
                  <SelectItem value="UNASSIGNED">Sin asignar</SelectItem>
                  {assignees.map((assignee) => (
                    <SelectItem key={assignee.id} value={assignee.id}>
                      {assignee.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {hasActiveFilters && (
            <Button
              variant="outline"
              size="sm"
              onClick={clearFilters}
              className="gap-2 w-full sm:w-auto"
            >
              <X className="h-4 w-4" />
              Limpiar filtros
            </Button>
          )}
        </div>

        {/* Desktop Gantt Chart */}
        {features.length === 0 ? (
          <div className="flex items-center justify-center py-12 text-center border rounded-lg">
            <div className="space-y-2">
              <p className="text-muted-foreground">No hay tareas que coincidan con los filtros</p>
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Limpiar filtros
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="hidden md:block h-[600px] border rounded-lg overflow-hidden">
              <GanttProvider key={ganttKey} range="monthly" zoom={100}>
                <AutoScrollToFirstTask feature={orderedFeatures[0] || null} />
                <GanttSidebar>
                  {orderedFeatures.map((feature) => (
                    <GanttSidebarItem
                      key={feature.id}
                      feature={feature}
                      onSelectItem={handleSelectTask}
                    />
                  ))}
                </GanttSidebar>

                <GanttTimeline>
                  <GanttHeader />
                  <GanttFeatureList>
                    {orderedFeatures.map((feature) => (
                      <GanttFeatureRow
                        key={feature.id}
                        features={[feature]}
                        onMove={handleDateChange}
                      />
                    ))}
                  </GanttFeatureList>
                  <GanttToday />
                </GanttTimeline>
              </GanttProvider>
            </div>

            {/* Mobile Timeline View */}
            <div className="md:hidden space-y-3">
              {sortedTasks
                .filter((task) => features.some((f) => f.id === task.id))
                .map((task) => {
                  const isCritical = criticalPathData?.taskMetrics[task.id]?.isCritical || false
                  const duration = task.startDate && task.endDate
                    ? differenceInDays(parseDate(task.endDate)!, parseDate(task.startDate)!)
                    : 0

                  return (
                    <Card
                      key={task.id}
                      className="p-4 cursor-pointer hover:bg-muted/50 active:bg-muted"
                      onClick={() => handleSelectTask(task.id)}
                    >
                      <div className="space-y-3">
                        {/* Header */}
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            {task.wbsCode && (
                              <span className="text-xs text-muted-foreground font-mono">
                                {task.wbsCode}
                              </span>
                            )}
                            {isCritical && (
                              <Badge variant="error" className="text-xs">
                                Crítica
                              </Badge>
                            )}
                          </div>
                          <h3 className="font-semibold text-base">{task.name}</h3>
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

                        {/* Timeline */}
                        <div className="space-y-2 pt-2 border-t">
                          <div className="flex items-center gap-2 text-sm">
                            <Calendar className="h-4 w-4 text-muted-foreground" />
                            <div className="flex-1">
                              <div className="flex items-center justify-between">
                                <span className="text-muted-foreground">Inicio:</span>
                                <span className="font-medium">
                                  {task.startDate && parseDate(task.startDate) ? format(parseDate(task.startDate)!, "MMM d, yyyy") : "-"}
                                </span>
                              </div>
                              <div className="flex items-center justify-between mt-1">
                                <span className="text-muted-foreground">Fin:</span>
                                <span className="font-medium">
                                  {task.endDate && parseDate(task.endDate) ? format(parseDate(task.endDate)!, "MMM d, yyyy") : "-"}
                                </span>
                              </div>
                            </div>
                          </div>
                          {duration > 0 && (
                            <div className="flex items-center gap-2 text-sm">
                              <Clock className="h-4 w-4 text-muted-foreground" />
                              <span className="text-muted-foreground">
                                Duración: <span className="font-medium">{duration} día{duration !== 1 ? 's' : ''}</span>
                              </span>
                            </div>
                          )}
                          {criticalPathData?.taskMetrics[task.id] && (
                            <div className="text-sm">
                              <span className="text-muted-foreground">Holgura: </span>
                              <span
                                className={
                                  criticalPathData.taskMetrics[task.id].slack === 0
                                    ? "font-semibold text-destructive"
                                    : ""
                                }
                              >
                                {criticalPathData.taskMetrics[task.id].slack} día{criticalPathData.taskMetrics[task.id].slack !== 1 ? 's' : ''}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </Card>
                  )
                })}
            </div>
          </>
        )}
      </div>

      {/* Task Detail Panel */}
      <TaskDetailPanel
        task={selectedTask}
        tasks={tasks}
        isOpen={selectedTask !== null}
        onClose={() => setSelectedTask(null)}
        onUpdate={onTaskUpdate}
        onDelete={handleDeleteTask}
        projectId={projectId}
        onTaskNavigate={(task) => setSelectedTask(task)}
      />
    </>
  )
}
