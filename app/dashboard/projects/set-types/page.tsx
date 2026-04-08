"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { sileo } from "sileo"
import { Loader2 } from "lucide-react"

interface ProjectToUpdate {
  id: string
  name: string
  clientName: string
  type: "INTERNAL" | "IMPLEMENTATION" | null
}

export default function SetProjectTypesPage() {
  const [projects, setProjects] = useState<ProjectToUpdate[]>([])
  const [updates, setUpdates] = useState<Map<string, "INTERNAL" | "IMPLEMENTATION">>(new Map())
  const [loading, setLoading] = useState(false)
  const [fetching, setFetching] = useState(true)

  useEffect(() => {
    fetchProjectsWithoutType()
  }, [])

  async function fetchProjectsWithoutType() {
    try {
      const res = await fetch("/api/projects?typeIsNull=true")
      const data = await res.json()
      setProjects(data.projects || [])
    } catch (error) {
      sileo.error({ title: "Error al cargar proyectos" })
    } finally {
      setFetching(false)
    }
  }

  function handleTypeChange(projectId: string, type: "INTERNAL" | "IMPLEMENTATION") {
    setUpdates(prev => new Map(prev).set(projectId, type))
  }

  async function handleSave() {
    setLoading(true)
    const updateArray = Array.from(updates.entries()).map(([projectId, type]) => ({
      projectId,
      type
    }))

    try {
      const res = await fetch("/api/projects/bulk-set-type", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updates: updateArray })
      })

      if (res.ok) {
        const data = await res.json()
        sileo.success({ title: data.message })
        await fetchProjectsWithoutType()
        setUpdates(new Map())
      } else {
        sileo.error({ title: "Error al actualizar proyectos" })
      }
    } catch (error) {
      sileo.error({ title: "Error al actualizar proyectos" })
    } finally {
      setLoading(false)
    }
  }

  if (fetching) {
    return (
      <div className="container py-8">
        <div className="flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </div>
    )
  }

  return (
    <div className="container py-8">
      <Card>
        <CardHeader>
          <CardTitle>Establecer Tipos de Proyecto (Migración)</CardTitle>
          <CardDescription>
            {projects.length === 0
              ? "Todos los proyectos tienen tipo asignado"
              : `${projects.length} proyecto(s) necesitan selección de tipo`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {projects.length === 0 ? (
            <p className="text-muted-foreground">No hay proyectos sin tipo</p>
          ) : (
            <>
              <div className="space-y-4">
                {projects.map((project) => (
                  <div key={project.id} className="flex items-center gap-4 border-b pb-4">
                    <div className="flex-1">
                      <p className="font-medium">{project.name}</p>
                      <p className="text-sm text-muted-foreground">{project.clientName}</p>
                    </div>
                    <Select
                      value={updates.get(project.id) || ""}
                      onValueChange={(value) =>
                        handleTypeChange(project.id, value as "INTERNAL" | "IMPLEMENTATION")
                      }
                    >
                      <SelectTrigger className="w-[200px]">
                        <SelectValue placeholder="Seleccionar tipo..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="INTERNAL">Interno</SelectItem>
                        <SelectItem value="IMPLEMENTATION">Implementación</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>

              <Button
                onClick={handleSave}
                disabled={updates.size === 0 || loading}
                className="mt-4"
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Guardar {updates.size} Actualizacion{updates.size !== 1 ? "es" : ""}
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
