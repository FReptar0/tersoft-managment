import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import {
  CheckSquare,
  TrendingUp,
  Clock,
  AlertCircle,
  Users,
  Target,
} from "lucide-react"

type ProjectStatsProps = {
  stats: {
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
  }
}

export function ProjectStats({ stats }: ProjectStatsProps) {
  const { summary, statusBreakdown, timeline } = stats

  const getTimelineColor = () => {
    switch (timeline.status) {
      case "ahead":
        return "text-blue-500"
      case "on_track":
        return "text-green-500"
      case "delayed":
        return "text-red-500"
      default:
        return "text-muted-foreground"
    }
  }

  const getTimelineLabel = () => {
    switch (timeline.status) {
      case "ahead":
        return "Ahead of Schedule"
      case "on_track":
        return "On Track"
      case "delayed":
        return "Delayed"
      default:
        return "No Timeline Set"
    }
  }

  const getTimelineBadgeVariant = (): "default" | "success" | "error" | "info" => {
    switch (timeline.status) {
      case "ahead":
        return "info"
      case "on_track":
        return "success"
      case "delayed":
        return "error"
      default:
        return "default"
    }
  }

  return (
    <>
      {/* Top Row: 4 Metric Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {/* Total Tasks */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Tasks</CardTitle>
            <CheckSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.totalTasks}</div>
            <p className="text-xs text-muted-foreground">
              {summary.completedTasks} completed ({summary.completionPercentage}%)
            </p>
            <Progress value={summary.completionPercentage} className="mt-2" />
          </CardContent>
        </Card>

        {/* Overall Progress */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Overall Progress</CardTitle>
            <Target className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.averageProgress}%</div>
            <p className="text-xs text-muted-foreground">
              Average task completion
            </p>
            <Progress value={summary.averageProgress} className="mt-2" />
          </CardContent>
        </Card>

        {/* Timeline Status */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Timeline</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${getTimelineColor()}`}>
              {getTimelineLabel()}
            </div>
            {timeline.details ? (
              <p className="text-xs text-muted-foreground">
                Expected: {timeline.details.expectedProgress}% | Actual:{" "}
                {timeline.details.actualProgress}%
              </p>
            ) : (
              <p className="text-xs text-muted-foreground uppercase">
                NO TIMELINE
              </p>
            )}
          </CardContent>
        </Card>

        {/* Active Tasks */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Tasks</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.inProgressTasks}</div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground mt-2">
              <span className="flex items-center gap-1">
                <AlertCircle className="h-3 w-3 text-red-500" />
                {summary.blockedTasks} blocked
              </span>
              <span className="flex items-center gap-1">
                <Users className="h-3 w-3 text-yellow-500" />
                {summary.unassignedTasks} unassigned
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Second Row: Status Breakdown (Full Width) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">Task Status Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-8 md:grid-cols-6">
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-1">To Do</div>
              <div className="text-2xl font-bold">{statusBreakdown.TODO}</div>
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-1">In Progress</div>
              <div className="text-2xl font-bold text-blue-500">
                {statusBreakdown.IN_PROGRESS}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-1">Review</div>
              <div className="text-2xl font-bold text-yellow-500">
                {statusBreakdown.REVIEW}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-1">Done</div>
              <div className="text-2xl font-bold text-green-500">
                {statusBreakdown.DONE}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-1">Blocked</div>
              <div className="text-2xl font-bold text-red-500">
                {statusBreakdown.BLOCKED}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-1">Cancelled</div>
              <div className="text-2xl font-bold text-gray-500">
                {statusBreakdown.CANCELLED}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </>
  )
}
