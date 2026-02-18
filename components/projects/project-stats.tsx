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
  onStatusClick?: (status: string) => void
}

export function ProjectStats({ stats, onStatusClick }: ProjectStatsProps) {
  const { summary, statusBreakdown, timeline } = stats

  const getTimelineColor = () => {
    switch (timeline.status) {
      case "ahead":
        return "text-primary"
      case "on_track":
        return "text-green-500"
      case "delayed":
        return "text-destructive"
      default:
        return "text-muted-foreground"
    }
  }

  const getTimelineLabel = () => {
    switch (timeline.status) {
      case "ahead":
        return "Adelantado"
      case "on_track":
        return "En Tiempo"
      case "delayed":
        return "Retrasado"
      default:
        return "Sin Cronograma"
    }
  }

  const clickable = onStatusClick
    ? "cursor-pointer hover:bg-accent/50 transition-colors"
    : ""

  return (
    <>
      {/* Top Row: 4 Metric Cards */}
      <div className="grid gap-4 grid-cols-2">
        {/* Total Tasks */}
        <Card
          className={clickable}
          onClick={() => onStatusClick?.("ALL")}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total de Tareas</CardTitle>
            <CheckSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.totalTasks}</div>
            <p className="text-xs text-muted-foreground">
              {summary.completedTasks} completadas ({summary.completionPercentage}%)
            </p>
            <Progress
              value={summary.completionPercentage}
              className="mt-2"
              indicatorClassName={
                summary.completionPercentage >= 70
                  ? "bg-green-500"
                  : summary.completionPercentage >= 30
                  ? "bg-yellow-500"
                  : "bg-destructive"
              }
            />
          </CardContent>
        </Card>

        {/* Overall Progress */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Progreso General</CardTitle>
            <Target className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.averageProgress}%</div>
            <p className="text-xs text-muted-foreground">
              Promedio de completado
            </p>
            <Progress
              value={summary.averageProgress}
              className="mt-2"
              indicatorClassName={
                summary.averageProgress >= 70
                  ? "bg-green-500"
                  : summary.averageProgress >= 30
                  ? "bg-yellow-500"
                  : "bg-destructive"
              }
            />
          </CardContent>
        </Card>

        {/* Timeline Status */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Cronograma</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${getTimelineColor()}`}>
              {getTimelineLabel()}
            </div>
            {timeline.details ? (
              <p className="text-xs text-muted-foreground">
                Esperado: {timeline.details.expectedProgress}% | Real:{" "}
                {timeline.details.actualProgress}%
              </p>
            ) : (
              <p className="text-xs text-muted-foreground uppercase">
                Sin cronograma
              </p>
            )}
          </CardContent>
        </Card>

        {/* Active Tasks */}
        <Card
          className={clickable}
          onClick={() => onStatusClick?.("IN_PROGRESS")}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tareas Activas</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.inProgressTasks}</div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground mt-2">
              <button
                className={onStatusClick ? "flex items-center gap-1 hover:text-destructive transition-colors" : "flex items-center gap-1"}
                onClick={(e) => {
                  if (onStatusClick) {
                    e.stopPropagation()
                    onStatusClick("BLOCKED")
                  }
                }}
              >
                <AlertCircle className="h-3 w-3 text-destructive" />
                {summary.blockedTasks} bloqueadas
              </button>
              <span className="flex items-center gap-1">
                <Users className="h-3 w-3 text-yellow-500" />
                {summary.unassignedTasks} sin asignar
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Second Row: Status Breakdown (Full Width) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">Desglose por Estado</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-3 md:grid-cols-6 md:gap-6">
            {([
              { key: "TODO", label: "Por Hacer", color: "" },
              { key: "IN_PROGRESS", label: "En Progreso", color: "text-blue-500" },
              { key: "REVIEW", label: "Revisión", color: "text-yellow-500" },
              { key: "DONE", label: "Completado", color: "text-green-500" },
              { key: "BLOCKED", label: "Bloqueado", color: "text-destructive" },
              { key: "CANCELLED", label: "Cancelado", color: "text-muted-foreground" },
            ] as const).map(({ key, label, color }) => (
              <button
                key={key}
                className={`text-left ${onStatusClick ? "hover:bg-accent/50 rounded-md p-2 -m-2 transition-colors cursor-pointer" : ""}`}
                onClick={() => onStatusClick?.(key)}
                disabled={!onStatusClick}
              >
                <div className="text-xs font-medium text-muted-foreground mb-1">{label}</div>
                <div className={`text-2xl font-bold ${color}`}>
                  {statusBreakdown[key]}
                </div>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>
    </>
  )
}
