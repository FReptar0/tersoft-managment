"use client"

import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { MoreVertical, Trash2, FolderOpen, Building2 } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useRouter } from "next/navigation"

type ProjectCardProps = {
  project: {
    id: string
    name: string
    description?: string | null
    client: {
      id: string
      name: string
    }
    stats: {
      totalTasks: number
      completedTasks: number
      completionPercentage: number
    }
    _count: {
      monthlyReports: number
    }
  }
  onDelete?: (projectId: string) => void
  canDelete?: boolean
}

export function ProjectCard({ project, onDelete, canDelete }: ProjectCardProps) {
  const router = useRouter()

  return (
    <Card className="hover:shadow-lg transition-shadow cursor-pointer group flex flex-col h-full">
      <CardHeader className="pb-3" onClick={() => router.push(`/dashboard/projects/${project.id}`)}>
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <CardTitle className="text-lg group-hover:text-primary transition-colors">
              {project.name}
            </CardTitle>
            <CardDescription className="mt-1 text-xs flex items-center gap-1">
              <Building2 className="h-3 w-3" />
              {project.client.name}
            </CardDescription>
          </div>

          {canDelete && onDelete && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation()
                    onDelete(project.id)
                  }}
                  className="text-destructive"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Eliminar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </CardHeader>

      <CardContent className="pb-3 flex-1 flex flex-col" onClick={() => router.push(`/dashboard/projects/${project.id}`)}>
        {/* Description - fixed height area */}
        <div className="mb-4 min-h-[2.5rem]">
          {project.description && (
            <p className="text-sm text-muted-foreground line-clamp-2" title={project.description}>
              {project.description}
            </p>
          )}
        </div>

        {/* Task Stats */}
        <div className="space-y-2 mt-auto">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Tareas</span>
            <span className="font-medium">
              {project.stats.completedTasks} / {project.stats.totalTasks}
            </span>
          </div>
          <Progress value={project.stats.completionPercentage} className="h-2" />
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{project.stats.completionPercentage}% completado</span>
            <span>{project._count.monthlyReports} reportes</span>
          </div>
        </div>
      </CardContent>

      <CardFooter className="pt-3 border-t mt-auto" onClick={() => router.push(`/dashboard/projects/${project.id}`)}>
        <Button variant="ghost" size="sm" className="w-full">
          <FolderOpen className="h-4 w-4 mr-2" />
          Ver Proyecto
        </Button>
      </CardFooter>
    </Card>
  )
}
