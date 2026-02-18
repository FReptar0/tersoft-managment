"use client"

import { useState } from "react"
import { ChevronDown, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ProjectCard } from "./project-card"

type ProjectsGroupedByClientProps = {
  projects: Array<{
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
  }>
  onDelete?: (projectId: string) => void
  canDelete?: boolean
}

export function ProjectsGroupedByClient({
  projects,
  onDelete,
  canDelete,
}: ProjectsGroupedByClientProps) {
  // Group projects by client
  const groupedProjects = projects.reduce(
    (acc, project) => {
      const clientId = project.client.id
      if (!acc[clientId]) {
        acc[clientId] = {
          client: project.client,
          projects: [],
        }
      }
      acc[clientId].projects.push(project)
      return acc
    },
    {} as Record<string, { client: any; projects: any[] }>
  )

  const clientGroups = Object.values(groupedProjects)

  // Track which client sections are expanded
  const [expandedClients, setExpandedClients] = useState<Set<string>>(
    new Set(clientGroups.map((g) => g.client.id)) // All expanded by default
  )

  const toggleClient = (clientId: string) => {
    const newExpanded = new Set(expandedClients)
    if (newExpanded.has(clientId)) {
      newExpanded.delete(clientId)
    } else {
      newExpanded.add(clientId)
    }
    setExpandedClients(newExpanded)
  }

  return (
    <div className="space-y-6">
      {clientGroups.map(({ client, projects: clientProjects }) => {
        const isExpanded = expandedClients.has(client.id)

        return (
          <div key={client.id} className="space-y-4">
            {/* Client Header */}
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => toggleClient(client.id)}
                className="p-0 h-auto hover:bg-transparent"
              >
                {isExpanded ? (
                  <ChevronDown className="h-5 w-5" />
                ) : (
                  <ChevronRight className="h-5 w-5" />
                )}
              </Button>

              <h2
                className="text-xl font-semibold cursor-pointer hover:text-primary transition-colors"
                onClick={() => toggleClient(client.id)}
              >
                {client.name}
              </h2>

              <Badge variant="default">
                {clientProjects.length}{" "}
                {clientProjects.length === 1 ? "proyecto" : "proyectos"}
              </Badge>
            </div>

            {/* Projects Grid */}
            {isExpanded && (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 sm:ml-8">
                {clientProjects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    onDelete={onDelete}
                    canDelete={canDelete}
                  />
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
