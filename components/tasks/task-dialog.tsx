"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { Calendar as CalendarComponent } from "@/components/ui/calendar"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { sileo } from "sileo"
import { Loader2, AlertCircle, Calendar, ChevronsUpDown, Check } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { generateNextWbsCode, validateWbsCode, validateSubtaskDates } from "@/lib/wbs-utils"
import { format } from "date-fns"
import { parseDate } from "@/lib/time-utils"
import { cn } from "@/lib/utils"

type TaskStatus = "TODO" | "IN_PROGRESS" | "BLOCKED" | "REVIEW" | "DONE" | "CANCELLED"
type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT"

type Task = {
  id: string
  name: string
  description: string | null
  wbsCode: string | null
  status: TaskStatus
  priority: TaskPriority
  startDate: string | null
  endDate: string | null
  progress: number
  assignee?: {
    id: string
    name: string
    email: string
  } | null
  assigneeId?: string | null
  requestedBy?: {
    id: string
    name: string
    email: string | null
  } | null
  requestedById?: string | null
  parentTaskId: string | null
}

type User = {
  id: string
  name: string
  email: string
}

type ParentTask = {
  id: string
  name: string
  wbsCode?: string | null
  startDate?: string | null
  endDate?: string | null
}

type TaskDialogProps = {
  projectId: string
  task?: Task | null
  parentTask?: ParentTask | null
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  hasChildren?: boolean
}

type ClientContact = {
  id: string
  name: string
  email: string | null
}

export function TaskDialog({
  projectId,
  task,
  parentTask,
  isOpen,
  onClose,
  onSuccess,
  hasChildren = false,
}: TaskDialogProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [users, setUsers] = useState<User[]>([])
  const [allTasks, setAllTasks] = useState<Task[]>([])
  const [clientContacts, setClientContacts] = useState<ClientContact[]>([])
  const [dateError, setDateError] = useState<string | null>(null)
  const [assigneePopoverOpen, setAssigneePopoverOpen] = useState(false)
  const [requestedByPopoverOpen, setRequestedByPopoverOpen] = useState(false)
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    status: "TODO" as TaskStatus,
    priority: "MEDIUM" as TaskPriority,
    startDate: "",
    endDate: "",
    progress: 0,
    assigneeId: "",
    requestedById: "",
    parentTaskId: parentTask?.id || "",
  })

  // Fetch users for assignment dropdown
  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const response = await fetch("/api/users/assignable")
        if (response.ok) {
          const data = await response.json()
          // API returns array directly, not wrapped in object
          setUsers(Array.isArray(data) ? data : [])
        }
      } catch (error) {
        console.error("Error fetching users:", error)
      }
    }

    if (isOpen) {
      fetchUsers()
    }
  }, [isOpen])

  // Fetch all tasks for WBS code generation
  useEffect(() => {
    const fetchTasks = async () => {
      try {
        const response = await fetch(`/api/projects/${projectId}/tasks`)
        if (response.ok) {
          const data = await response.json()
          setAllTasks(data.tasks || [])
        }
      } catch (error) {
        console.error("Error fetching tasks:", error)
      }
    }

    if (isOpen) {
      fetchTasks()
    }
  }, [isOpen, projectId])

  // Fetch project and client contacts
  useEffect(() => {
    const fetchProjectAndContacts = async () => {
      try {
        // Fetch project to get client info
        const projectResponse = await fetch(`/api/projects/${projectId}`)
        if (projectResponse.ok) {
          const projectData = await projectResponse.json()
          const clientId = projectData.project?.clientId

          if (clientId) {
            // Fetch client's contacts
            const contactsResponse = await fetch(`/api/clients/${clientId}/contacts`)
            if (contactsResponse.ok) {
              const contactsData = await contactsResponse.json()
              setClientContacts(Array.isArray(contactsData) ? contactsData : contactsData.contacts || [])
            }
          }
        }
      } catch (error) {
        console.error("Error fetching project and contacts:", error)
      }
    }

    if (isOpen) {
      fetchProjectAndContacts()
    }
  }, [isOpen, projectId])

  // Validate subtask dates against parent dates
  useEffect(() => {
    if (parentTask && (formData.startDate || formData.endDate)) {
      const subtaskStart = formData.startDate ? new Date(formData.startDate) : null
      const subtaskEnd = formData.endDate ? new Date(formData.endDate) : null
      const parentStart = parentTask.startDate ? new Date(parentTask.startDate) : null
      const parentEnd = parentTask.endDate ? new Date(parentTask.endDate) : null

      const error = validateSubtaskDates(subtaskStart, subtaskEnd, parentStart, parentEnd)
      setDateError(error)
    } else {
      setDateError(null)
    }
  }, [formData.startDate, formData.endDate, parentTask])

  // Populate form when editing a task
  useEffect(() => {
    if (task) {
      setFormData({
        name: task.name || "",
        description: task.description || "",
        status: task.status || "TODO",
        priority: task.priority || "MEDIUM",
        startDate: task.startDate ? task.startDate.split("T")[0] : "",
        endDate: task.endDate ? task.endDate.split("T")[0] : "",
        progress: task.progress || 0,
        assigneeId: task.assigneeId || task.assignee?.id || "",
        requestedById: task.requestedById || task.requestedBy?.id || "",
        parentTaskId: task.parentTaskId || "",
      })
    } else {
      // Reset form for new task
      setFormData({
        name: "",
        description: "",
        status: "TODO",
        priority: "MEDIUM",
        startDate: "",
        endDate: "",
        progress: 0,
        assigneeId: "",
        requestedById: "",
        parentTaskId: parentTask?.id || "",
      })
    }
  }, [task, parentTask, isOpen])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validate before submitting
    if (dateError) {
      sileo.error({ title: "Por favor corrige el error de validación de fechas" })
      return
    }

    setIsLoading(true)

    try {
      if (task) {
        // Update existing task
        const response = await fetch(`/api/projects/${projectId}/tasks`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            taskId: task.id,
            ...formData,
            assigneeId: formData.assigneeId || null,
            requestedById: formData.requestedById || null,
            parentTaskId: formData.parentTaskId || null,
            startDate: formData.startDate || null,
            endDate: formData.endDate || null,
          }),
        })

        if (!response.ok) {
          const error = await response.json()
          throw new Error(error.error || "Failed to update task")
        }

        sileo.success({ title: "Tarea actualizada exitosamente" })
      } else {
        // Create new task
        const response = await fetch(`/api/projects/${projectId}/tasks`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...formData,
            assigneeId: formData.assigneeId || null,
            requestedById: formData.requestedById || null,
            parentTaskId: formData.parentTaskId || null,
            startDate: formData.startDate || null,
            endDate: formData.endDate || null,
          }),
        })

        if (!response.ok) {
          const error = await response.json()
          throw new Error(error.error || "Failed to create task")
        }

        sileo.success({ title: "Tarea creada exitosamente" })
      }

      onSuccess()
      onClose()
    } catch (error) {
      console.error("Error saving task:", error)
      sileo.error({ title: error instanceof Error ? error.message : "Error al guardar la tarea" })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{task ? "Editar Tarea" : "Crear Nueva Tarea"}</DialogTitle>
          <DialogDescription>
            {task ? "Actualiza los detalles de la tarea a continuación" : "Completa los detalles de la tarea a continuación"}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Task Name */}
          <div className="space-y-2">
            <Label htmlFor="name">Nombre de la Tarea *</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Ingresa el nombre de la tarea"
              required
            />
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="description">Descripción</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Ingresa la descripción de la tarea"
              rows={3}
            />
          </div>

          {/* Status and Priority */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="status">Estado</Label>
              <Select
                value={formData.status}
                onValueChange={(value) =>
                  setFormData({ ...formData, status: value as TaskStatus })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="TODO">Por Hacer</SelectItem>
                  <SelectItem value="IN_PROGRESS">En Progreso</SelectItem>
                  <SelectItem value="BLOCKED">Bloqueada</SelectItem>
                  <SelectItem value="REVIEW">En Revisión</SelectItem>
                  <SelectItem value="DONE">Completada</SelectItem>
                  <SelectItem value="CANCELLED">Cancelada</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="priority">Prioridad</Label>
              <Select
                value={formData.priority}
                onValueChange={(value) =>
                  setFormData({ ...formData, priority: value as TaskPriority })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="LOW">Baja</SelectItem>
                  <SelectItem value="MEDIUM">Media</SelectItem>
                  <SelectItem value="HIGH">Alta</SelectItem>
                  <SelectItem value="URGENT">Urgente</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Dates */}
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="startDate">Fecha de Inicio</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !formData.startDate && "text-muted-foreground",
                        dateError && "border-destructive"
                      )}
                    >
                      <Calendar className="mr-2 h-4 w-4" />
                      {formData.startDate ? (
                        format(parseDate(formData.startDate)!, "PPP")
                      ) : (
                        <span>Seleccionar fecha</span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <CalendarComponent
                      mode="single"
                      selected={parseDate(formData.startDate)}
                      onSelect={(date) => {
                        const newStartDate = date ? format(date, "yyyy-MM-dd") : ""
                        // If new start date is after current end date, clear end date
                        if (newStartDate && formData.endDate && newStartDate > formData.endDate) {
                          setFormData({
                            ...formData,
                            startDate: newStartDate,
                            endDate: ""
                          })
                        } else {
                          setFormData({
                            ...formData,
                            startDate: newStartDate
                          })
                        }
                      }}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-2">
                <Label htmlFor="endDate">Fecha de cierre</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !formData.endDate && "text-muted-foreground",
                        dateError && "border-destructive"
                      )}
                    >
                      <Calendar className="mr-2 h-4 w-4" />
                      {formData.endDate ? (
                        format(parseDate(formData.endDate)!, "PPP")
                      ) : (
                        <span>Seleccionar fecha</span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <CalendarComponent
                      mode="single"
                      selected={parseDate(formData.endDate)}
                      onSelect={(date) => {
                        setFormData({
                          ...formData,
                          endDate: date ? format(date, "yyyy-MM-dd") : ""
                        })
                      }}
                      disabled={(date) => {
                        // Disable dates before start date
                        if (formData.startDate) {
                          const startDate = parseDate(formData.startDate)
                          if (startDate) {
                            const startOfStartDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate())
                            const compareDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())
                            return compareDate < startOfStartDate
                          }
                        }
                        return false
                      }}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>
            {dateError && (
              <Alert variant="error" className="py-2 items-start">
                <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                <AlertDescription className="text-xs ml-2">{dateError}</AlertDescription>
              </Alert>
            )}
            {parentTask && (parentTask.startDate || parentTask.endDate) && !dateError && (
              <p className="text-xs text-muted-foreground">
                Fechas de la tarea padre: {parentTask.startDate ? parseDate(parentTask.startDate)!.toLocaleDateString('es-ES') : "Sin inicio"} - {parentTask.endDate ? parseDate(parentTask.endDate)!.toLocaleDateString('es-ES') : "Sin fin"}
              </p>
            )}
          </div>

          {/* Assignee and Progress */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="assigneeId">Asignado a</Label>
              <Popover open={assigneePopoverOpen} onOpenChange={setAssigneePopoverOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={assigneePopoverOpen}
                    className="w-full justify-between font-normal"
                  >
                    {formData.assigneeId
                      ? users.find((user) => user.id === formData.assigneeId)?.name || "Seleccionar responsable"
                      : "Sin asignar"}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[250px] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Buscar usuario..." />
                    <CommandList>
                      <CommandEmpty>No se encontraron usuarios.</CommandEmpty>
                      <CommandGroup>
                        <CommandItem
                          value="sin-asignar"
                          onSelect={() => {
                            setFormData({ ...formData, assigneeId: "" })
                            setAssigneePopoverOpen(false)
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              !formData.assigneeId ? "opacity-100" : "opacity-0"
                            )}
                          />
                          Sin asignar
                        </CommandItem>
                        {users.map((user) => (
                          <CommandItem
                            key={user.id}
                            value={user.name}
                            onSelect={() => {
                              setFormData({ ...formData, assigneeId: user.id })
                              setAssigneePopoverOpen(false)
                            }}
                          >
                            <Check
                              className={cn(
                                "mr-2 h-4 w-4",
                                formData.assigneeId === user.id ? "opacity-100" : "opacity-0"
                              )}
                            />
                            {user.name}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-2">
              <Label htmlFor="progress">Progreso (%)</Label>
              <Input
                id="progress"
                type="number"
                min="0"
                max="100"
                value={formData.progress}
                onChange={(e) =>
                  setFormData({ ...formData, progress: parseInt(e.target.value) || 0 })
                }
                disabled={hasChildren}
                className={hasChildren ? "bg-muted cursor-not-allowed" : ""}
              />
              {hasChildren && (
                <p className="text-xs text-muted-foreground">
                  El progreso se calcula automáticamente basado en las subtareas
                </p>
              )}
            </div>
          </div>

          {/* Requested By */}
          {clientContacts.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="requestedById">Solicitado Por</Label>
              <Popover open={requestedByPopoverOpen} onOpenChange={setRequestedByPopoverOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={requestedByPopoverOpen}
                    className="w-full justify-between font-normal"
                  >
                    {formData.requestedById
                      ? clientContacts.find((contact) => contact.id === formData.requestedById)?.name || "Seleccionar contacto"
                      : "Ninguno"}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[300px] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Buscar contacto..." />
                    <CommandList>
                      <CommandEmpty>No se encontraron contactos.</CommandEmpty>
                      <CommandGroup>
                        <CommandItem
                          value="ninguno"
                          onSelect={() => {
                            setFormData({ ...formData, requestedById: "" })
                            setRequestedByPopoverOpen(false)
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              !formData.requestedById ? "opacity-100" : "opacity-0"
                            )}
                          />
                          Ninguno
                        </CommandItem>
                        {clientContacts.map((contact) => (
                          <CommandItem
                            key={contact.id}
                            value={contact.name}
                            onSelect={() => {
                              setFormData({ ...formData, requestedById: contact.id })
                              setRequestedByPopoverOpen(false)
                            }}
                          >
                            <Check
                              className={cn(
                                "mr-2 h-4 w-4",
                                formData.requestedById === contact.id ? "opacity-100" : "opacity-0"
                              )}
                            />
                            {contact.name}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <p className="text-xs text-muted-foreground">
                Selecciona el contacto del cliente que solicitó esta tarea
              </p>
            </div>
          )}

          {parentTask && (
            <div className="rounded-lg bg-muted p-3 text-sm">
              <p className="font-medium">Tarea Padre:</p>
              <p className="text-muted-foreground">{parentTask.name}</p>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Guardando...
                </>
              ) : task ? (
                "Actualizar Tarea"
              ) : (
                "Crear Tarea"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
