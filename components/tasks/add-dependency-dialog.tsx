"use client"

import { useState, useMemo } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Check, ChevronsUpDown, Search, Filter } from "lucide-react"
import { cn } from "@/lib/utils"

type Task = {
  id: string
  name: string
  wbsCode: string | null
  status?: string
  dependencies?: Array<{
    id: string
    predecessorId: string
  }>
}

type AddDependencyDialogProps = {
  task: Task
  allTasks: Task[]
  isOpen: boolean
  onClose: () => void
  onAdd: (dependencyData: {
    predecessorId: string
    dependentId: string
    dependencyType: string
    lagDays: number
  }) => Promise<void>
}

type GroupBy = "none" | "wbs" | "status"
type StatusFilter = "all" | "PENDING" | "IN_PROGRESS" | "COMPLETED" | "BLOCKED"

const statusLabels: Record<string, string> = {
  PENDING: "Pendiente",
  IN_PROGRESS: "En Progreso",
  COMPLETED: "Completada",
  BLOCKED: "Bloqueada",
}

export function AddDependencyDialog({
  task,
  allTasks,
  isOpen,
  onClose,
  onAdd,
}: AddDependencyDialogProps) {
  const [predecessorId, setPredecessorId] = useState("")
  const [dependencyType, setDependencyType] = useState("FINISH_TO_START")
  const [lagDays, setLagDays] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [groupBy, setGroupBy] = useState<GroupBy>("none")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")

  // Filter out tasks that can't be predecessors
  const availablePredecessors = useMemo(() => {
    return allTasks.filter(
      (t) =>
        t.id !== task.id && // Can't depend on self
        !task.dependencies?.some((d) => d.predecessorId === t.id) // Not already a predecessor
    )
  }, [allTasks, task.id, task.dependencies])

  // Apply status filter
  const filteredByStatus = useMemo(() => {
    if (statusFilter === "all") return availablePredecessors
    return availablePredecessors.filter((t) => t.status === statusFilter)
  }, [availablePredecessors, statusFilter])

  // Apply search filter
  const filteredTasks = useMemo(() => {
    if (!searchQuery.trim()) return filteredByStatus
    const query = searchQuery.toLowerCase()
    return filteredByStatus.filter(
      (t) =>
        t.name.toLowerCase().includes(query) ||
        (t.wbsCode && t.wbsCode.toLowerCase().includes(query))
    )
  }, [filteredByStatus, searchQuery])

  // Group tasks
  const groupedTasks = useMemo(() => {
    if (groupBy === "none") {
      return { "Todas las tareas": filteredTasks }
    }

    if (groupBy === "status") {
      const groups: Record<string, Task[]> = {}
      filteredTasks.forEach((t) => {
        const status = t.status || "SIN_ESTADO"
        const label = statusLabels[status] || status
        if (!groups[label]) groups[label] = []
        groups[label].push(t)
      })
      return groups
    }

    // Group by WBS prefix (first level)
    const groups: Record<string, Task[]> = {}
    filteredTasks.forEach((t) => {
      let groupKey = "Sin WBS"
      if (t.wbsCode) {
        const parts = t.wbsCode.split(".")
        groupKey = parts.length > 1 ? `${parts[0]}.${parts[1]}` : parts[0]
      }
      if (!groups[groupKey]) groups[groupKey] = []
      groups[groupKey].push(t)
    })

    // Sort groups by WBS code
    const sortedGroups: Record<string, Task[]> = {}
    Object.keys(groups)
      .sort((a, b) => {
        if (a === "Sin WBS") return 1
        if (b === "Sin WBS") return -1
        return a.localeCompare(b, undefined, { numeric: true })
      })
      .forEach((key) => {
        sortedGroups[key] = groups[key].sort((a, b) => {
          if (!a.wbsCode && !b.wbsCode) return a.name.localeCompare(b.name)
          if (!a.wbsCode) return 1
          if (!b.wbsCode) return -1
          return a.wbsCode.localeCompare(b.wbsCode, undefined, { numeric: true })
        })
      })

    return sortedGroups
  }, [filteredTasks, groupBy])

  const selectedTask = availablePredecessors.find((t) => t.id === predecessorId)

  const handleSubmit = async () => {
    if (!predecessorId) return

    setIsSubmitting(true)
    try {
      await onAdd({
        predecessorId,
        dependentId: task.id,
        dependencyType,
        lagDays: parseInt(lagDays) || 0,
      })
      onClose()
      // Reset form
      setPredecessorId("")
      setDependencyType("FINISH_TO_START")
      setLagDays("")
      setSearchQuery("")
      setStatusFilter("all")
    } catch (error) {
      console.error("Error adding dependency:", error)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleClose = () => {
    onClose()
    setSearchQuery("")
    setSearchOpen(false)
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[550px]">
        <DialogHeader>
          <DialogTitle>Agregar Dependencia</DialogTitle>
          <DialogDescription>
            Selecciona la tarea predecesora de &quot;{task.name}&quot;
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="predecessor">Tarea Predecesora *</Label>
            
            {/* Filters Row */}
            <div className="grid grid-cols-2 gap-2 mb-2">
              <Select value={groupBy} onValueChange={(v) => setGroupBy(v as GroupBy)}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Agrupar por" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin agrupar</SelectItem>
                  <SelectItem value="wbs">Por WBS</SelectItem>
                  <SelectItem value="status">Por Estado</SelectItem>
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
                <SelectTrigger className="w-full">
                  <Filter className="h-4 w-4 mr-2 shrink-0" />
                  <SelectValue placeholder="Filtrar" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los estados</SelectItem>
                  <SelectItem value="PENDING">Pendiente</SelectItem>
                  <SelectItem value="IN_PROGRESS">En Progreso</SelectItem>
                  <SelectItem value="COMPLETED">Completada</SelectItem>
                  <SelectItem value="BLOCKED">Bloqueada</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Searchable Task Selector */}
            <Popover open={searchOpen} onOpenChange={setSearchOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  aria-expanded={searchOpen}
                  className="w-full justify-between font-normal"
                >
                  {selectedTask ? (
                    <span className="truncate">
                      {selectedTask.wbsCode ? `${selectedTask.wbsCode} - ` : ""}
                      {selectedTask.name}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Buscar y seleccionar tarea...</span>
                  )}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[calc(100vw-3rem)] sm:w-[500px] p-0" align="start">
                <Command shouldFilter={false}>
                  <CommandInput
                    placeholder="Buscar por nombre o código WBS..."
                    value={searchQuery}
                    onValueChange={setSearchQuery}
                  />
                  <CommandList className="max-h-[300px]">
                    <CommandEmpty>
                      <div className="py-6 text-center text-sm">
                        <Search className="mx-auto h-6 w-6 text-muted-foreground mb-2" />
                        <p className="text-muted-foreground">No se encontraron tareas</p>
                        {statusFilter !== "all" && (
                          <Button
                            variant="link"
                            size="sm"
                            onClick={() => setStatusFilter("all")}
                            className="mt-1"
                          >
                            Limpiar filtros
                          </Button>
                        )}
                      </div>
                    </CommandEmpty>
                    {Object.entries(groupedTasks).map(([group, tasks]) => (
                      <CommandGroup key={group} heading={group}>
                        {tasks.map((t) => (
                          <CommandItem
                            key={t.id}
                            value={t.id}
                            onSelect={() => {
                              setPredecessorId(t.id)
                              setSearchOpen(false)
                            }}
                            className="flex items-center justify-between"
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <Check
                                className={cn(
                                  "h-4 w-4 shrink-0",
                                  predecessorId === t.id ? "opacity-100" : "opacity-0"
                                )}
                              />
                              <span className="truncate">
                                {t.wbsCode && (
                                  <span className="text-muted-foreground font-mono text-xs mr-2">
                                    {t.wbsCode}
                                  </span>
                                )}
                                {t.name}
                              </span>
                            </div>
                            {t.status && (
                              <Badge
                                variant={
                                  t.status === "COMPLETED" ? "success" :
                                  t.status === "IN_PROGRESS" ? "info" :
                                  t.status === "PENDING" ? "warning" :
                                  t.status === "BLOCKED" ? "error" : "default"
                                }
                                className="ml-2 shrink-0"
                              >
                                {statusLabels[t.status] || t.status}
                              </Badge>
                            )}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    ))}
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            
            <p className="text-xs text-muted-foreground">
              {filteredTasks.length} de {availablePredecessors.length} tareas disponibles
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="dependency-type">Tipo de Dependencia</Label>
            <Select value={dependencyType} onValueChange={setDependencyType}>
              <SelectTrigger id="dependency-type" className="w-full !h-11 py-3">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-w-[calc(100vw-3rem)] sm:max-w-none">
                <SelectItem value="FINISH_TO_START" textValue="Fin a Inicio (FS)">
                  <div className="flex flex-col">
                    <span className="font-medium">Fin a Inicio (FS)</span>
                    <span className="text-xs text-muted-foreground">
                      La más común - Inicia cuando la predecesora termina
                    </span>
                  </div>
                </SelectItem>
                <SelectItem value="START_TO_START" textValue="Inicio a Inicio (SS)">
                  <div className="flex flex-col">
                    <span className="font-medium">Inicio a Inicio (SS)</span>
                    <span className="text-xs text-muted-foreground">
                      Ambas tareas inician al mismo tiempo
                    </span>
                  </div>
                </SelectItem>
                <SelectItem value="FINISH_TO_FINISH" textValue="Fin a Fin (FF)">
                  <div className="flex flex-col">
                    <span className="font-medium">Fin a Fin (FF)</span>
                    <span className="text-xs text-muted-foreground">
                      Ambas tareas terminan al mismo tiempo
                    </span>
                  </div>
                </SelectItem>
                <SelectItem value="START_TO_FINISH" textValue="Inicio a Fin (SF)">
                  <div className="flex flex-col">
                    <span className="font-medium">Inicio a Fin (SF)</span>
                    <span className="text-xs text-muted-foreground">
                      Poco común - Termina cuando la predecesora inicia
                    </span>
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="lag-days">Retraso (días)</Label>
            <Input
              id="lag-days"
              type="number"
              value={lagDays}
              onChange={(e) => setLagDays(e.target.value)}
              min={0}
              placeholder="0"
            />
            <p className="text-xs text-muted-foreground">
              Días de espera después de que se cumpla la condición de la dependencia
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button onClick={handleSubmit} disabled={!predecessorId || isSubmitting}>
            {isSubmitting ? "Agregando..." : "Agregar Dependencia"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
