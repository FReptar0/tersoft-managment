import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import { Users } from "lucide-react"

type TeamWorkloadProps = {
  workload: {
    userId: string
    userName: string
    totalTasks: number
    completedTasks: number
    inProgressTasks: number
    blockedTasks: number
  }[]
}

export function TeamWorkload({ workload }: TeamWorkloadProps) {
  // Find max tasks for normalization
  const maxTasks = Math.max(...workload.map((w) => w.totalTasks), 1)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="h-5 w-5" />
          Carga de trabajo del equipo
        </CardTitle>
        <CardDescription>Distribución de tareas entre los miembros del equipo</CardDescription>
      </CardHeader>
      <CardContent>
        {workload.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay tareas asignadas aún</p>
        ) : (
          <div className="space-y-4">
            {workload.map((member) => {
              const completionPercentage =
                member.totalTasks > 0
                  ? Math.round((member.completedTasks / member.totalTasks) * 100)
                  : 0
              const workloadPercentage = (member.totalTasks / maxTasks) * 100

              return (
                <div key={member.userId} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{member.userName}</span>
                      <Badge variant="default" className="text-xs">
                        {member.totalTasks} tareas
                      </Badge>
                    </div>
                    <span className="text-sm text-muted-foreground">
                      {completionPercentage}% completado
                    </span>
                  </div>

                  {/* Workload bar (normalized to max tasks) */}
                  <div className="relative">
                    <Progress value={workloadPercentage} className="h-8" />
                    <div className="absolute inset-0 flex items-center px-2 text-xs font-medium text-white">
                      <div className="flex items-center gap-3">
                        <span className="bg-green-600/80 px-1.5 py-0.5 rounded">
                          ✓ {member.completedTasks}
                        </span>
                        {member.inProgressTasks > 0 && (
                          <span className="bg-blue-600/80 px-1.5 py-0.5 rounded">
                            ↻ {member.inProgressTasks}
                          </span>
                        )}
                        {member.blockedTasks > 0 && (
                          <span className="bg-red-600/80 px-1.5 py-0.5 rounded">
                            ! {member.blockedTasks}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Stats breakdown */}
                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span>{member.completedTasks} completadas</span>
                    <span>{member.inProgressTasks} en progreso</span>
                    {member.blockedTasks > 0 && (
                      <span className="text-red-500">{member.blockedTasks} bloqueadas</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
