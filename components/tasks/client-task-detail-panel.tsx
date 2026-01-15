"use client"

import React, { useState, useEffect } from "react"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { TaskStatusBadge } from "./task-status-badge"
import { TaskPriorityBadge } from "./task-priority-badge"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Calendar,
  Clock,
  User,
  Hash,
  Link2,
  ChevronRight,
  FileText,
} from "lucide-react"
import { format } from "date-fns"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"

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

type Subtask = {
  id: string
  name: string
  wbsCode: string | null
  status: TaskStatus
  priority: TaskPriority
  progress: number
  assignee: {
    id: string
    name: string
  } | null
}

type ClientTaskDetailPanelProps = {
  task: Task | null
  isOpen: boolean
  onClose: () => void
  projectId: string
}

export function ClientTaskDetailPanel({
  task,
  isOpen,
  onClose,
  projectId,
}: ClientTaskDetailPanelProps) {
  const [subtasks, setSubtasks] = useState<Subtask[]>([])
  const [loadingSubtasks, setLoadingSubtasks] = useState(false)

  useEffect(() => {
    if (task && task._count.subtasks > 0) {
      fetchSubtasks()
    } else {
      setSubtasks([])
    }
  }, [task?.id])

  const fetchSubtasks = async () => {
    if (!task) return

    setLoadingSubtasks(true)
    try {
      const response = await fetch(
        `/api/projects/${projectId}/tasks?parentTaskId=${task.id}`
      )
      if (response.ok) {
        const data = await response.json()
        setSubtasks(data.tasks || [])
      }
    } catch (error) {
      console.error("Error fetching subtasks:", error)
    } finally {
      setLoadingSubtasks(false)
    }
  }

  const getDependencyTypeLabel = (type: string): string => {
    const labels: Record<string, string> = {
      FINISH_TO_START: "FS",
      START_TO_START: "SS",
      FINISH_TO_FINISH: "FF",
      START_TO_FINISH: "SF",
    }
    return labels[type] || type
  }

  if (!task) return null

  return (
    <Sheet open={isOpen} onOpenChange={onClose}>
      <SheetContent side="right" className="w-full sm:w-[600px] overflow-hidden flex flex-col p-0">
        <SheetHeader className="px-6 py-4 border-b">
          <div className="flex items-start gap-3">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-2">
                {task.wbsCode && (
                  <Badge variant="default" className="font-mono">
                    {task.wbsCode}
                  </Badge>
                )}
                <TaskStatusBadge status={task.status} />
                <TaskPriorityBadge priority={task.priority} />
              </div>
              <SheetTitle className="text-xl">{task.name}</SheetTitle>
            </div>
          </div>
        </SheetHeader>

        <ScrollArea className="flex-1 px-6">
          <div className="space-y-6 py-6">
            {/* Description */}
            {task.description && (
              <div className="space-y-2">
                <Label className="text-sm font-semibold flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  Description
                </Label>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                  {task.description}
                </p>
              </div>
            )}

            {/* Overview Grid */}
            <div className="grid grid-cols-2 gap-4">
              {/* Progress */}
              <div className="space-y-2 col-span-2">
                <Label className="text-sm font-semibold flex items-center gap-2">
                  <Hash className="h-4 w-4" />
                  Progress
                </Label>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Progress value={task.progress} className="flex-1 mr-3" />
                    <span className="text-sm font-medium">{task.progress}%</span>
                  </div>
                </div>
              </div>

              {/* Assignee */}
              <div className="space-y-2">
                <Label className="text-sm font-semibold flex items-center gap-2">
                  <User className="h-4 w-4" />
                  Assignee
                </Label>
                <p className="text-sm">
                  {task.assignee ? (
                    <span>{task.assignee.name}</span>
                  ) : task.client ? (
                    <span>
                      {task.contact
                        ? `${task.client.name} - ${task.contact.name}`
                        : task.client.name}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Unassigned</span>
                  )}
                </p>
              </div>

              {/* Creator */}
              <div className="space-y-2">
                <Label className="text-sm font-semibold">Created By</Label>
                <p className="text-sm">{task.creator.name}</p>
              </div>

              {/* Start Date */}
              <div className="space-y-2">
                <Label className="text-sm font-semibold flex items-center gap-2">
                  <Calendar className="h-4 w-4" />
                  Start Date
                </Label>
                <p className="text-sm">
                  {task.startDate
                    ? format(new Date(task.startDate), "MMM d, yyyy")
                    : "Not set"}
                </p>
              </div>

              {/* End Date */}
              <div className="space-y-2">
                <Label className="text-sm font-semibold flex items-center gap-2">
                  <Clock className="h-4 w-4" />
                  End Date
                </Label>
                <p className="text-sm">
                  {task.endDate
                    ? format(new Date(task.endDate), "MMM d, yyyy")
                    : "Not set"}
                </p>
              </div>
            </div>

            <Separator />

            {/* Parent Task */}
            {task.parentTask && (
              <>
                <div className="space-y-2">
                  <Label className="text-sm font-semibold flex items-center gap-2">
                    <ChevronRight className="h-4 w-4" />
                    Parent Task
                  </Label>
                  <Badge variant="default" className="font-mono">
                    {task.parentTask.wbsCode} - {task.parentTask.name}
                  </Badge>
                </div>
                <Separator />
              </>
            )}

            {/* Dependencies */}
            {task.dependencies && task.dependencies.length > 0 && (
              <>
                <div className="space-y-3">
                  <Label className="text-sm font-semibold flex items-center gap-2">
                    <Link2 className="h-4 w-4" />
                    Dependencies ({task.dependencies.length})
                  </Label>
                  <div className="space-y-2">
                    {task.dependencies.map((dep) => (
                      <Card key={dep.id}>
                        <CardContent className="p-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-1 min-w-0">
                              <Badge variant="default" className="font-mono flex-shrink-0">
                                {dep.predecessor.wbsCode || dep.predecessorId.slice(0, 8)}
                              </Badge>
                              <span className="text-sm truncate">
                                {dep.predecessor.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <Badge variant="default">
                                {getDependencyTypeLabel(dep.dependencyType)}
                              </Badge>
                              {dep.lagDays !== 0 && (
                                <Badge variant="default">
                                  {dep.lagDays > 0 ? "+" : ""}
                                  {dep.lagDays}d
                                </Badge>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
                <Separator />
              </>
            )}

            {/* Subtasks */}
            {task._count.subtasks > 0 && (
              <div className="space-y-3">
                <Label className="text-sm font-semibold flex items-center gap-2">
                  <ChevronRight className="h-4 w-4" />
                  Subtasks ({task._count.subtasks})
                </Label>
                {loadingSubtasks ? (
                  <p className="text-sm text-muted-foreground">Loading subtasks...</p>
                ) : (
                  <div className="space-y-2">
                    {subtasks.map((subtask) => (
                      <Card key={subtask.id}>
                        <CardContent className="p-3">
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              {subtask.wbsCode && (
                                <Badge variant="default" className="font-mono text-xs">
                                  {subtask.wbsCode}
                                </Badge>
                              )}
                              <span className="text-sm font-medium flex-1">
                                {subtask.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <TaskStatusBadge status={subtask.status} />
                              <TaskPriorityBadge priority={subtask.priority} />
                              {subtask.assignee && (
                                <span className="text-xs text-muted-foreground">
                                  {subtask.assignee.name}
                                </span>
                              )}
                            </div>
                            {subtask.progress > 0 && (
                              <div className="flex items-center gap-2">
                                <Progress value={subtask.progress} className="h-1 flex-1" />
                                <span className="text-xs text-muted-foreground">
                                  {subtask.progress}%
                                </span>
                              </div>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  )
}
