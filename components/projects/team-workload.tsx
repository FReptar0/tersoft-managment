import { useState, useEffect, useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Users, ChevronDown, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"

type TaskForWorkload = {
  id: string
  name: string
  wbsCode: string | null
  status: "TODO" | "IN_PROGRESS" | "BLOCKED" | "REVIEW" | "DONE" | "CANCELLED"
  parentTaskId: string | null
  assignee: {
    id: string
    name: string
  } | null
  parentTask: {
    id: string
    name: string
    wbsCode: string | null
  } | null
  _count: {
    subtasks: number
  }
}

type TeamWorkloadProps = {
  workload: {
    userId: string
    userName: string
    totalTasks: number
    completedTasks: number
    inProgressTasks: number
    blockedTasks: number
  }[]
  tasks?: TaskForWorkload[]
  currentUserId?: string
  onMemberClick?: (userId: string, userName: string) => void
  onTaskClick?: (taskId: string) => void
}

const STATUS_DOT_COLORS: Record<string, string> = {
  TODO: "bg-gray-400",
  IN_PROGRESS: "bg-blue-500",
  BLOCKED: "bg-red-500",
  REVIEW: "bg-yellow-500",
  DONE: "bg-green-500",
  CANCELLED: "bg-gray-400",
}

const STATUS_ORDER: Record<string, number> = {
  BLOCKED: 0,
  IN_PROGRESS: 1,
  REVIEW: 2,
  TODO: 3,
  DONE: 4,
  CANCELLED: 5,
}

export function TeamWorkload({
  workload,
  tasks = [],
  currentUserId,
  onMemberClick,
  onTaskClick,
}: TeamWorkloadProps) {
  const [expandedMembers, setExpandedMembers] = useState<Set<string>>(new Set())

  // Auto-expand current user on mount
  useEffect(() => {
    if (currentUserId) {
      setExpandedMembers((prev) => new Set(prev).add(currentUserId))
    }
  }, [currentUserId])

  // Group tasks by assignee ID
  const tasksByAssignee = useMemo(() => {
    const map = new Map<string, TaskForWorkload[]>()
    for (const task of tasks) {
      if (!task.assignee) continue
      const key = task.assignee.id
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(task)
    }
    // Sort each member's tasks: active statuses first, then by wbsCode
    for (const [, memberTasks] of map) {
      memberTasks.sort((a, b) => {
        const statusDiff = (STATUS_ORDER[a.status] ?? 99) - (STATUS_ORDER[b.status] ?? 99)
        if (statusDiff !== 0) return statusDiff
        return (a.wbsCode ?? "").localeCompare(b.wbsCode ?? "", undefined, { numeric: true })
      })
    }
    return map
  }, [tasks])

  const toggleMember = (userId: string) => {
    setExpandedMembers((prev) => {
      const next = new Set(prev)
      if (next.has(userId)) {
        next.delete(userId)
      } else {
        next.add(userId)
      }
      return next
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="h-5 w-5" />
          Carga de trabajo del equipo
        </CardTitle>
      </CardHeader>
      <CardContent>
        {workload.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay tareas asignadas aún</p>
        ) : (
          <div className="space-y-1">
            {workload.map((member) => {
              const completionPercentage =
                member.totalTasks > 0
                  ? Math.round((member.completedTasks / member.totalTasks) * 100)
                  : 0
              const isExpanded = expandedMembers.has(member.userId)
              const memberTasks = tasksByAssignee.get(member.userId) ?? []
              const hasTasks = memberTasks.length > 0

              return (
                <div key={member.userId}>
                  {/* Collapsed header row */}
                  <button
                    onClick={() => {
                      if (hasTasks) {
                        toggleMember(member.userId)
                      } else if (onMemberClick) {
                        onMemberClick(member.userId, member.userName)
                      }
                    }}
                    className="w-full flex items-center gap-2 py-1.5 px-1 -mx-1 rounded hover:bg-accent/50 transition-colors cursor-pointer text-left"
                  >
                    {hasTasks ? (
                      isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      )
                    ) : (
                      <span className="w-3.5 shrink-0" />
                    )}
                    <span className="font-medium text-sm truncate">{member.userName}</span>
                    <Badge variant="default" className="text-xs shrink-0">
                      {member.totalTasks}
                    </Badge>
                    <span className="ml-auto text-xs text-muted-foreground shrink-0">
                      {completionPercentage}%
                    </span>
                  </button>

                  {/* Thin progress bar */}
                  <div className="ml-[22px] mr-1 mb-1">
                    <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full transition-all"
                        style={{ width: `${completionPercentage}%` }}
                      />
                    </div>
                  </div>

                  {/* Expanded task list */}
                  {isExpanded && hasTasks && (
                    <div className="ml-[22px] mb-2 space-y-0.5">
                      {memberTasks.map((task) => {
                        const isDone = task.status === "DONE" || task.status === "CANCELLED"
                        return (
                          <button
                            key={task.id}
                            onClick={(e) => {
                              e.stopPropagation()
                              onTaskClick?.(task.id)
                            }}
                            className="w-full flex items-center gap-1.5 py-1 px-1.5 -mx-1 rounded text-left text-xs hover:bg-accent/50 transition-colors cursor-pointer group"
                          >
                            {/* Status dot */}
                            <span
                              className={cn(
                                "h-2 w-2 rounded-full shrink-0",
                                STATUS_DOT_COLORS[task.status] ?? "bg-gray-400"
                              )}
                            />
                            {/* WBS code */}
                            {task.wbsCode && (
                              <span className="text-muted-foreground font-mono shrink-0">
                                {task.wbsCode}
                              </span>
                            )}
                            {/* Task name */}
                            <span
                              className={cn(
                                "truncate",
                                isDone && "line-through text-muted-foreground"
                              )}
                            >
                              {task.name}
                            </span>
                            {/* Parent context for subtasks */}
                            {task.parentTask && (
                              <span className="text-muted-foreground shrink-0 hidden group-hover:inline">
                                {"← "}
                                {task.parentTask.wbsCode ?? task.parentTask.name}
                              </span>
                            )}
                            {/* Subtask count */}
                            {task._count.subtasks > 0 && (
                              <Badge variant="info" className="text-[10px] px-1 py-0 h-4 shrink-0">
                                +{task._count.subtasks}
                              </Badge>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
