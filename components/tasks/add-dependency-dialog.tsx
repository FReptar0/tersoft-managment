"use client"

import { useState } from "react"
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
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type Task = {
  id: string
  name: string
  wbsCode: string | null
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

export function AddDependencyDialog({
  task,
  allTasks,
  isOpen,
  onClose,
  onAdd,
}: AddDependencyDialogProps) {
  const [predecessorId, setPredecessorId] = useState("")
  const [dependencyType, setDependencyType] = useState("FINISH_TO_START")
  const [lagDays, setLagDays] = useState(0)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Filter out tasks that can't be predecessors
  const availablePredecessors = allTasks.filter(
    (t) =>
      t.id !== task.id && // Can't depend on self
      !task.dependencies?.some((d) => d.predecessorId === t.id) // Not already a predecessor
  )

  const handleSubmit = async () => {
    if (!predecessorId) return

    setIsSubmitting(true)
    try {
      await onAdd({
        predecessorId,
        dependentId: task.id,
        dependencyType,
        lagDays,
      })
      onClose()
      // Reset form
      setPredecessorId("")
      setDependencyType("FINISH_TO_START")
      setLagDays(0)
    } catch (error) {
      console.error("Error adding dependency:", error)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Agregar Dependencia</DialogTitle>
          <DialogDescription>
            Selecciona la tarea predecesora de &quot;{task.name}&quot;
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="predecessor">Tarea Predecesora *</Label>
            <Select value={predecessorId} onValueChange={setPredecessorId}>
              <SelectTrigger id="predecessor">
                <SelectValue placeholder="Seleccionar tarea" />
              </SelectTrigger>
              <SelectContent>
                {availablePredecessors.length === 0 ? (
                  <div className="p-2 text-sm text-muted-foreground">
                    No hay tareas disponibles
                  </div>
                ) : (
                  availablePredecessors.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.wbsCode ? `${t.wbsCode} - ` : ""}
                      {t.name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="dependency-type">Tipo de Dependencia</Label>
            <Select value={dependencyType} onValueChange={setDependencyType}>
              <SelectTrigger id="dependency-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="FINISH_TO_START">
                  <div>
                    <div className="font-medium">Fin a Inicio (FS)</div>
                    <div className="text-xs text-muted-foreground">
                      La más común - Esta tarea inicia cuando la predecesora termina
                    </div>
                  </div>
                </SelectItem>
                <SelectItem value="START_TO_START">
                  <div>
                    <div className="font-medium">Inicio a Inicio (SS)</div>
                    <div className="text-xs text-muted-foreground">
                      Ambas tareas inician al mismo tiempo
                    </div>
                  </div>
                </SelectItem>
                <SelectItem value="FINISH_TO_FINISH">
                  <div>
                    <div className="font-medium">Fin a Fin (FF)</div>
                    <div className="text-xs text-muted-foreground">
                      Ambas tareas terminan al mismo tiempo
                    </div>
                  </div>
                </SelectItem>
                <SelectItem value="START_TO_FINISH">
                  <div>
                    <div className="font-medium">Inicio a Fin (SF)</div>
                    <div className="text-xs text-muted-foreground">
                      Poco común - Esta tarea termina cuando la predecesora inicia
                    </div>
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
              onChange={(e) => setLagDays(parseInt(e.target.value) || 0)}
              min={0}
              placeholder="0"
            />
            <p className="text-xs text-muted-foreground">
              Días de espera después de que se cumpla la condición de la dependencia
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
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
